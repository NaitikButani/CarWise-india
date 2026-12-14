"""
SECTION 12A: SWAPPABLE PRICE PROVIDER ADAPTERS (INCLUDING SUREPASS API)
======================================================================
Summary of what this module does:
1. Defines an abstract `BasePriceProvider` interface so you can swap pricing data
   sources via `PRICE_PROVIDER` in `backend/.env` without modifying the rest of the app.
2. Every adapter returns a standardized list of `IncomingPriceRecord` items with:
   `variant_id` (or `brand + model + variant_name`), `ex_showroom_price_inr`,
   `city` (optional), `fetched_at`, and `source`.
3. Included Swappable Adapters:
   - `SurepassPriceProvider`: calls Surepass Car Price Check API (`https://surepass.io/car-price-check-api/`)
     using `SUREPASS_API_TOKEN` & `SUREPASS_CAR_PRICE_URL` from backend `.env`.
   - `LicensedJsonFeedPriceProvider`: calls any licensed REST/JSON price feed using
     `PRICE_PROVIDER_URL` & `PRICE_PROVIDER_API_KEY`.
   - `AutoDevPriceProvider`: example global listing adapter using `AUTODEV_API_KEY`.
   - `ManualImportPriceProvider`: fallback adapter parsing Admin CSV or JSON batches.
"""

from __future__ import annotations

import csv
import io
import json
import urllib.error
import urllib.parse
import urllib.request
from abc import ABC, abstractmethod
from datetime import datetime, timezone
from typing import Any, Optional

from app.shared.config import Settings
from app.shared.models import Car, IncomingPriceRecord


def utc_now_iso() -> str:
    """Return an ISO-8601 UTC timestamp with second precision."""
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def _parse_numeric_price(raw: Any) -> Optional[float]:
    """Parse numeric INR values safely (e.g. '₹12,49,000' -> 1249000.0)."""
    if raw is None or isinstance(raw, bool):
        return None
    if isinstance(raw, (int, float)):
        return float(raw)
    cleaned = str(raw).replace("₹", "").replace(",", "").strip()
    if not cleaned:
        return None
    try:
        return float(cleaned)
    except ValueError:
        return None


# ==============================================================================
# CONCEPT 1: SWAPPABLE PROVIDER INTERFACE
# Any external or manual price source implements `fetch_prices()` cleanly.
# ==============================================================================
class BasePriceProvider(ABC):
    """Abstract contract every car price provider adapter must implement."""

    name: str = "base"

    @abstractmethod
    def fetch_prices(self) -> list[IncomingPriceRecord]:
        """Fetch latest prices from this licensed source or raise on fatal error."""
        raise NotImplementedError


# ==============================================================================
# CONCEPT 2: SUREPASS CAR PRICE CHECK API ADAPTER (`surepass.io`)
# Algorithm:
# 1. Reads `SUREPASS_API_TOKEN`, `SUREPASS_CAR_PRICE_URL`, and `SUREPASS_BATCH_LIMIT`
#    strictly from server `.env` (never placed in frontend code).
# 2. Iterates over the configured batch of catalog variants, sending Bearer auth
#    and vehicle identifiers (`make`, `model`, `variant`, `fuel_type`).
# 3. Extracts ex-showroom INR price from Surepass response structures into
#    standardized `IncomingPriceRecord` items.
# 4. Raises cleanly if `SUREPASS_API_TOKEN` is missing or auth fails (401/403),
#    so `updater.py` keeps all old prices safe and logs the failure.
# ==============================================================================
class SurepassPriceProvider(BasePriceProvider):
    """Official Surepass Car Price Check API adapter (`surepass.io`)."""

    name = "surepass_car_price_api"

    def __init__(self, target_cars: Optional[list[Car]] = None) -> None:
        self.target_cars = target_cars or []

    def fetch_prices(self) -> list[IncomingPriceRecord]:
        cfg = Settings()
        token = cfg.surepass_api_token.strip()
        endpoint = cfg.surepass_car_price_url.strip()
        if not token:
            raise RuntimeError("SUREPASS_API_TOKEN is not configured in backend/.env.")
        if not endpoint:
            raise RuntimeError("SUREPASS_CAR_PRICE_URL is not configured in backend/.env.")

        batch = self.target_cars[: max(1, int(cfg.surepass_batch_limit or 25))]
        if not batch:
            return []

        now = utc_now_iso()
        records: list[IncomingPriceRecord] = []
        headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "CarWiseIndia-PriceUpdater/1.0",
        }

        for car in batch:
            payload = {
                "make": car.brand,
                "brand": car.brand,
                "model": car.model,
                "variant": car.variant,
                "fuel_type": car.fuel_type,
                "manufacturing_year": datetime.now(timezone.utc).year,
            }
            req = urllib.request.Request(
                endpoint,
                data=json.dumps(payload).encode("utf-8"),
                headers=headers,
                method="POST",
            )
            try:
                with urllib.request.urlopen(req, timeout=10.0) as resp:
                    res_json = json.loads(resp.read().decode("utf-8"))
            except urllib.error.HTTPError as err:
                if err.code in (401, 403):
                    raise RuntimeError(
                        f"Surepass API authentication failed (HTTP {err.code}). Verify SUREPASS_API_TOKEN."
                    )
                continue
            except Exception:
                continue

            data_block = res_json.get("data") if isinstance(res_json, dict) else None
            if not isinstance(data_block, dict):
                continue

            pricing = data_block.get("pricing_details") or data_block.get("price_details") or {}
            raw_price = (
                data_block.get("ex_showroom_price_inr")
                if data_block.get("ex_showroom_price_inr") is not None
                else (
                    data_block.get("ex_showroom_price")
                    if data_block.get("ex_showroom_price") is not None
                    else (
                        data_block.get("original_ex_showroom_price")
                        if data_block.get("original_ex_showroom_price") is not None
                        else (
                            pricing.get("original_ex_showroom_price")
                            or pricing.get("ex_showroom_price")
                            or data_block.get("price")
                        )
                    )
                )
            )
            parsed_price = _parse_numeric_price(raw_price)
            if parsed_price is not None:
                records.append(
                    IncomingPriceRecord(
                        variant_id=car.id,
                        brand=str(data_block.get("make") or car.brand).strip(),
                        model=str(data_block.get("model") or car.model).strip(),
                        variant_name=str(data_block.get("variant") or car.variant).strip(),
                        ex_showroom_price_inr=parsed_price,
                        city=data_block.get("city"),
                        fetched_at=now,
                        source=self.name,
                    )
                )
        return records


# ==============================================================================
# CONCEPT 3: LICENSED REST / JSON FEED ADAPTER
# Algorithm:
# Fetches a licensed external JSON feed (`PRICE_PROVIDER_URL` + `PRICE_PROVIDER_API_KEY`)
# and maps items uniformly into `IncomingPriceRecord`. Zero web scraping.
# ==============================================================================
class LicensedJsonFeedPriceProvider(BasePriceProvider):
    """Official licensed JSON feed adapter configured solely via backend environment variables."""

    name = "licensed_json_feed"

    def __init__(self, feed_url: Optional[str] = None, api_key: Optional[str] = None) -> None:
        cfg = Settings()
        self.feed_url = (feed_url if feed_url is not None else cfg.price_provider_url).strip()
        self.api_key = (api_key if api_key is not None else cfg.price_provider_api_key).strip()

    def fetch_prices(self) -> list[IncomingPriceRecord]:
        if not self.feed_url:
            raise RuntimeError("PRICE_PROVIDER_URL is not configured in backend/.env.")

        headers = {"User-Agent": "CarWiseIndia-PriceUpdater/1.0", "Accept": "application/json"}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
            headers["X-API-Key"] = self.api_key

        req = urllib.request.Request(self.feed_url, headers=headers)
        with urllib.request.urlopen(req, timeout=15.0) as resp:
            payload = json.loads(resp.read().decode("utf-8"))

        rows = (
            payload
            if isinstance(payload, list)
            else (payload.get("items") or payload.get("data") or payload.get("prices") or payload.get("records") or [])
        )
        now = utc_now_iso()
        records: list[IncomingPriceRecord] = []
        for row in rows:
            if not isinstance(row, dict):
                continue
            raw_price = (
                row.get("ex_showroom_price_inr")
                if row.get("ex_showroom_price_inr") is not None
                else (row.get("ex_showroom_inr") if row.get("ex_showroom_inr") is not None else row.get("price"))
            )
            records.append(
                IncomingPriceRecord(
                    variant_id=(row.get("variant_id") or row.get("id") or None),
                    brand=str(row.get("brand") or row.get("make") or "").strip(),
                    model=str(row.get("model") or "").strip(),
                    variant_name=str(row.get("variant_name") or row.get("variant") or row.get("trim") or "").strip(),
                    ex_showroom_price_inr=_parse_numeric_price(raw_price),
                    city=(row.get("city") or None),
                    fetched_at=str(row.get("fetched_at") or now),
                    source=self.name,
                )
            )
        return records


# ==============================================================================
# CONCEPT 4: WORKING EXAMPLE API ADAPTER (Auto.dev API)
# Algorithm:
# Queries `https://api.auto.dev/listings` using `AUTODEV_API_KEY` from `.env` and
# converts USD listing prices to INR using `usd_to_inr_rate`.
# ==============================================================================
class AutoDevPriceProvider(BasePriceProvider):
    """Working example external API adapter using Auto.dev Bearer authentication."""

    name = "autodev_api"

    def __init__(self, target_models: Optional[list[tuple[str, str]]] = None) -> None:
        self.target_models = target_models or []

    def fetch_prices(self) -> list[IncomingPriceRecord]:
        cfg = Settings()
        api_key = cfg.autodev_api_key.strip()
        if not api_key:
            raise RuntimeError("AUTODEV_API_KEY is not configured in backend/.env.")

        now = utc_now_iso()
        records: list[IncomingPriceRecord] = []
        for make, model in self.target_models[:25]:
            params = urllib.parse.urlencode({"vehicle.make": make, "vehicle.model": model, "limit": "5"})
            req = urllib.request.Request(
                f"https://api.auto.dev/listings?{params}",
                headers={"Authorization": f"Bearer {api_key}", "User-Agent": "CarWiseIndia/1.0"},
            )
            with urllib.request.urlopen(req, timeout=8.0) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            listings = data.get("data") or data.get("records") or []
            for item in listings:
                vehicle = item.get("vehicle") or {}
                retail = item.get("retailListing") or {}
                usd_price = _parse_numeric_price(retail.get("price") or item.get("price"))
                inr_price = round(usd_price * cfg.usd_to_inr_rate) if usd_price else None
                records.append(
                    IncomingPriceRecord(
                        variant_id=None,
                        brand=str(vehicle.get("make") or make).strip(),
                        model=str(vehicle.get("model") or model).strip(),
                        variant_name=str(vehicle.get("trim") or "").strip(),
                        ex_showroom_price_inr=inr_price,
                        city=None,
                        fetched_at=now,
                        source=self.name,
                    )
                )
        return records


# ==============================================================================
# CONCEPT 5: MANUAL CSV / JSON FALLBACK ADAPTER
# Algorithm:
# Parses CSV (`variant_id,brand,model,variant_name,ex_showroom_price_inr,city`)
# or JSON arrays pasted/uploaded in the Admin Review page.
# ==============================================================================
class ManualImportPriceProvider(BasePriceProvider):
    """Fallback adapter parsing manual CSV or JSON price batches uploaded by Admin."""

    name = "manual_import"

    def __init__(self, raw_text: str = "", fmt: str = "auto") -> None:
        self.raw_text = raw_text.strip()
        self.fmt = fmt

    def fetch_prices(self) -> list[IncomingPriceRecord]:
        if not self.raw_text:
            return []

        now = utc_now_iso()
        is_json = self.fmt == "json" or (self.fmt == "auto" and self.raw_text[0] in ("{", "["))
        rows: list[dict[str, Any]] = []

        if is_json:
            parsed = json.loads(self.raw_text)
            rows = (
                parsed
                if isinstance(parsed, list)
                else (parsed.get("items") or parsed.get("prices") or parsed.get("data") or [])
            )
        else:
            reader = csv.DictReader(io.StringIO(self.raw_text))
            rows = [dict(r) for r in reader]

        records: list[IncomingPriceRecord] = []
        for row in rows:
            if not isinstance(row, dict):
                continue
            raw_price = (
                row.get("ex_showroom_price_inr")
                if row.get("ex_showroom_price_inr") is not None
                else (row.get("ex_showroom_inr") if row.get("ex_showroom_inr") is not None else row.get("price"))
            )
            records.append(
                IncomingPriceRecord(
                    variant_id=(str(row.get("variant_id") or row.get("id") or "").strip() or None),
                    brand=str(row.get("brand") or "").strip(),
                    model=str(row.get("model") or "").strip(),
                    variant_name=str(row.get("variant_name") or row.get("variant") or "").strip(),
                    ex_showroom_price_inr=_parse_numeric_price(raw_price),
                    city=(str(row.get("city") or "").strip() or None),
                    fetched_at=now,
                    source=self.name,
                )
            )
        return records


def get_price_provider(
    provider_name: Optional[str] = None,
    global_models: Optional[list[tuple[str, str]]] = None,
    target_cars: Optional[list[Car]] = None,
) -> BasePriceProvider:
    """
    Factory resolving the active Price Provider adapter from config (`PRICE_PROVIDER`).
    Swap adapters without changing matcher, safety checks, history, or frontend code.
    """
    selected = (provider_name or Settings().price_provider or "surepass").strip().lower()
    if selected in ("surepass", "surepass_car_price_api"):
        return SurepassPriceProvider(target_cars=target_cars)
    if selected in ("json_feed", "licensed_json_feed", "api"):
        return LicensedJsonFeedPriceProvider()
    if selected in ("autodev", "autodev_api"):
        return AutoDevPriceProvider(target_models=global_models)
    if selected == "manual":
        return ManualImportPriceProvider("")
    raise ValueError(
        f"Unsupported PRICE_PROVIDER '{selected}'. Use 'surepass', 'json_feed', 'autodev', or 'manual'."
    )

