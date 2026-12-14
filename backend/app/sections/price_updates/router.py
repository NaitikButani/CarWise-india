"""
SECTION 12D: PRICE UPDATES, HISTORY & ADMIN REVIEW ROUTER
=========================================================
Summary of endpoints:
- GET  /api/price-updates/history/{variant_id}       -> Public chronological history for charts
- GET  /api/price-updates/status                     -> Admin dashboard (runs, review queue, unmatched, log)
- POST /api/price-updates/run                        -> Trigger provider update (Admin OR Cron Secret)
- POST /api/price-updates/import                     -> Manual CSV/JSON fallback import (Admin only)
- POST /api/price-updates/review/{review_id}/approve -> Approve flagged >15% price change (Admin)
- POST /api/price-updates/review/{review_id}/reject  -> Reject flagged price change (Admin)
"""

from typing import Literal, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.sections.price_updates.providers import ManualImportPriceProvider
from app.sections.price_updates.updater import run_price_update_pipeline
from app.shared.auth import require_admin, require_admin_or_cron
from app.shared.config import Settings
from app.shared.db import car_repo

router = APIRouter(prefix="/api/price-updates", tags=["12. Automatic Price Updates & History"])


class RunPriceUpdatePayload(BaseModel):
    provider: Optional[str] = None


class ManualImportPayload(BaseModel):
    raw_text: str
    format: Literal["auto", "csv", "json"] = "auto"


@router.get("/history/{variant_id}")
def get_variant_price_history(variant_id: str) -> dict:
    """Return current price, last updated date, and full immutable price history for charts."""
    car = car_repo.get_car_by_id(variant_id)
    if not car:
        raise HTTPException(status_code=404, detail=f"Variant '{variant_id}' not found.")
    history = car_repo.get_price_history(variant_id)
    return {
        "variant_id": car.id,
        "brand": car.brand,
        "model": car.model,
        "variant": car.variant,
        "current_price_inr": car.ex_showroom_inr,
        "price_updated_at": car.price_updated_at,
        "recent_price_change_inr": car.recent_price_change_inr,
        "recent_price_change_percent": car.recent_price_change_percent,
        "history": history,
    }


@router.get("/status")
def get_price_updates_admin_status(_: str = Depends(require_admin)) -> dict:
    """Admin-only overview of last run, pending review items, unmatched rows, and change logs."""
    cfg = Settings()
    dashboard = car_repo.get_price_admin_dashboard()
    dashboard["active_provider"] = cfg.price_provider
    dashboard["surepass_configured"] = bool(cfg.surepass_api_token.strip())
    dashboard["provider_url_configured"] = bool(cfg.price_provider_url.strip())
    dashboard["autodev_configured"] = bool(cfg.autodev_api_key.strip())
    return dashboard


@router.post("/run")
def trigger_price_update(
    payload: Optional[RunPriceUpdatePayload] = None,
    _: str = Depends(require_admin_or_cron),
) -> dict:
    """Run automated price update via configured swappable provider (Admin or GitHub Actions Cron)."""
    chosen_provider = payload.provider if payload else None
    return run_price_update_pipeline(provider_name=chosen_provider)


@router.post("/import")
def manual_import_prices(
    payload: ManualImportPayload,
    _: str = Depends(require_admin),
) -> dict:
    """Fallback adapter: import CSV or JSON prices cleanly through full matching & safety checks."""
    if not payload.raw_text.strip():
        raise HTTPException(status_code=400, detail="Please paste CSV or JSON price data.")
    provider = ManualImportPriceProvider(raw_text=payload.raw_text, fmt=payload.format)
    return run_price_update_pipeline(provider=provider)


@router.post("/review/{review_id}/approve")
def approve_flagged_price(review_id: str, _: str = Depends(require_admin)) -> dict:
    """Admin approves a >15% price change so it applies & records in price_history."""
    try:
        item = car_repo.resolve_review_item(review_id, approve=True)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not item:
        raise HTTPException(status_code=404, detail=f"Review item '{review_id}' not found.")
    return {"status": "approved", "item": item}


@router.post("/review/{review_id}/reject")
def reject_flagged_price(review_id: str, _: str = Depends(require_admin)) -> dict:
    """Admin rejects a flagged price so the existing car price remains unchanged."""
    item = car_repo.resolve_review_item(review_id, approve=False)
    if not item:
        raise HTTPException(status_code=404, detail=f"Review item '{review_id}' not found.")
    return {"status": "rejected", "item": item}

