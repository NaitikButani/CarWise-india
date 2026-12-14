"""
SECTION 12C: AUTOMATIC PRICE UPDATE ORCHESTRATOR & SAFETY GUARDRAILS
====================================================================
Summary of what this module does:
Executes one complete price-update cycle safely:
1. Calls the active `BasePriceProvider` adapter (`surepass`, `json_feed`, `autodev`, or
   `ManualImportPriceProvider` fallback).
   - If the provider throws an error or returns 0 rows, ALL existing prices stay
     untouched and the failure/empty event is recorded in `price_update_runs`.
2. Matches incoming prices via `VariantMatcher` (`variant_id` first, then normalized
   `brand + model + variant_name`). Unmatched rows go to `price_unmatched`.
3. Safety checks before changing any price:
   - Invalid (`0`, `null`, negative) price -> skip & put in `price_review_queue`.
   - Price difference > ±15% -> do NOT apply automatically; put in `price_review_queue`.
   - Unchanged price -> increment `skipped_count`.
4. Valid changes within ±15% call `car_repo.apply_variant_price_update(...)`, appending
   to `price_history` and recalculating `price_min` / `price_max` automatically.
5. Logs full run metrics (`checked`, `updated`, `skipped`, `flagged`, `unmatched`).
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from app.sections.price_updates.matcher import VariantMatcher
from app.sections.price_updates.providers import BasePriceProvider, get_price_provider
from app.shared.db import car_repo
from app.shared.external_apis import _make_image_id
from app.shared.models import (
    IncomingPriceRecord,
    PriceReviewItem,
    PriceUnmatchedRecord,
    PriceUpdateRunLog,
)

MAX_AUTO_CHANGE_RATIO = 0.15  # ±15% safety threshold


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def run_price_update_pipeline(
    provider: Optional[BasePriceProvider] = None,
    provider_name: Optional[str] = None,
) -> dict:
    """
    Execute one guarded price-update run and return run summary + review/unmatched lists.
    """
    ran_at = _utc_now_iso()
    run_id = _make_image_id(f"run:{ran_at}:{provider_name or 'default'}")
    cars = car_repo.get_all_cars()
    distinct_models = sorted({(c.brand, c.model) for c in cars})

    try:
        active_provider = provider or get_price_provider(
            provider_name,
            global_models=distinct_models,
            target_cars=cars,
        )
        incoming_rows: list[IncomingPriceRecord] = active_provider.fetch_prices()
    except Exception as exc:
        run_log = PriceUpdateRunLog(
            run_id=run_id,
            ran_at=ran_at,
            provider=provider.name if provider else (provider_name or "configured"),
            status="failed",
            error_message=f"Provider fetch failed (all existing prices preserved): {exc}",
        )
        car_repo.record_price_run(run_log, [], [])
        return {"run": run_log, "updated": [], "flagged": [], "unmatched": []}

    # Empty feed protection: never blank out existing prices
    if not incoming_rows:
        run_log = PriceUpdateRunLog(
            run_id=run_id,
            ran_at=ran_at,
            provider=active_provider.name,
            status="empty",
            error_message="Provider returned 0 rows (all existing prices preserved).",
        )
        car_repo.record_price_run(run_log, [], [])
        return {"run": run_log, "updated": [], "flagged": [], "unmatched": []}

    matcher = VariantMatcher(cars)
    updated_records = []
    review_items: list[PriceReviewItem] = []
    unmatched_items: list[PriceUnmatchedRecord] = []
    skipped_count = 0

    for row in incoming_rows:
        matched_car = matcher.match(row)
        if not matched_car:
            unmatched_items.append(
                PriceUnmatchedRecord(
                    unmatched_id=_make_image_id(
                        f"unmatched:{run_id}:{row.variant_id}:{row.brand}:{row.model}:{row.variant_name}"
                    ),
                    run_id=run_id,
                    raw_variant_id=row.variant_id,
                    raw_brand=row.brand,
                    raw_model=row.model,
                    raw_variant=row.variant_name,
                    incoming_price=row.ex_showroom_price_inr,
                    city=row.city,
                    source=row.source,
                    fetched_at=row.fetched_at,
                )
            )
            continue

        old_price = int(matched_car.ex_showroom_inr)
        raw_new = row.ex_showroom_price_inr

        # Safety check 1: reject 0 / null / negative price
        if raw_new is None or raw_new <= 0:
            review_items.append(
                PriceReviewItem(
                    review_id=_make_image_id(f"rev:{matched_car.id}:{raw_new}:{row.source}"),
                    run_id=run_id,
                    variant_id=matched_car.id,
                    model_id=matched_car.model_id,
                    brand=matched_car.brand,
                    model=matched_car.model,
                    variant_name=matched_car.variant,
                    current_price=old_price,
                    proposed_price=raw_new,
                    diff_percent=None,
                    reason="Invalid price (0, null, or negative)",
                    source=row.source,
                    city=row.city,
                    fetched_at=row.fetched_at,
                    status="pending",
                )
            )
            continue

        new_price = int(round(raw_new))
        if new_price == old_price:
            skipped_count += 1
            continue

        # Safety check 2: flag > ±15% difference for manual Admin approval
        diff_ratio = abs(new_price - old_price) / max(old_price, 1)
        diff_pct = round(((new_price - old_price) / max(old_price, 1)) * 100.0, 2)
        if old_price > 0 and diff_ratio > MAX_AUTO_CHANGE_RATIO:
            review_items.append(
                PriceReviewItem(
                    review_id=_make_image_id(f"rev:{matched_car.id}:{new_price}:{row.source}"),
                    run_id=run_id,
                    variant_id=matched_car.id,
                    model_id=matched_car.model_id,
                    brand=matched_car.brand,
                    model=matched_car.model,
                    variant_name=matched_car.variant,
                    current_price=old_price,
                    proposed_price=float(new_price),
                    diff_percent=diff_pct,
                    reason=f"Price changed by {diff_pct:+.1f}% (exceeds ±15% safety threshold)",
                    source=row.source,
                    city=row.city,
                    fetched_at=row.fetched_at,
                    status="pending",
                )
            )
            continue

        hist = car_repo.apply_variant_price_update(
            variant_id=matched_car.id,
            new_price_inr=new_price,
            source=row.source,
            changed_at=row.fetched_at,
        )
        if hist:
            updated_records.append(hist)

    status = "success" if not (review_items or unmatched_items) else "partial"
    run_log = PriceUpdateRunLog(
        run_id=run_id,
        ran_at=ran_at,
        provider=active_provider.name,
        status=status,
        checked_count=len(incoming_rows),
        updated_count=len(updated_records),
        skipped_count=skipped_count,
        flagged_count=len(review_items),
        unmatched_count=len(unmatched_items),
        error_message=None,
    )
    car_repo.record_price_run(run_log, review_items, unmatched_items)
    return {
        "run": run_log,
        "updated": updated_records,
        "flagged": review_items,
        "unmatched": unmatched_items,
    }

