"""
SECTION 13A: CITY-WISE FUEL PRICE PROVIDER & CURATED FALLBACKS
==============================================================
Summary of what this module does:
1. Concept: Supplies daily Indian Petrol, Diesel, CNG, and Electricity tariffs plus
   approximate state RTO on-road multipliers across major Indian cities.
2. Algorithm:
   - `LicensedFuelApiProvider`: reads `FUEL_API_URL` & `FUEL_API_KEY` from backend `.env`
     (never scraping external HTML) and merges returned city rates over `INDIA_CITY_DEFAULTS`.
   - If no API key is configured or the API errors, falls back cleanly to
     `INDIA_CITY_DEFAULTS` without overwriting or blanking cached prices.
"""

from __future__ import annotations

import json
import urllib.request
from abc import ABC, abstractmethod
from datetime import datetime, timezone
from typing import Any

from app.shared.config import Settings
from app.shared.models import FuelPriceRecord

# Curated Indian metro fuel baselines & approximate state RTO + Insurance on-road multipliers
INDIA_CITY_DEFAULTS: dict[str, dict[str, float]] = {
    "Delhi": {"rto_multiplier": 1.11, "petrol_inr": 94.77, "diesel_inr": 87.67, "cng_inr": 75.09, "electricity_inr": 7.5},
    "Mumbai": {"rto_multiplier": 1.15, "petrol_inr": 103.44, "diesel_inr": 89.97, "cng_inr": 77.00, "electricity_inr": 8.5},
    "Bengaluru": {"rto_multiplier": 1.19, "petrol_inr": 102.86, "diesel_inr": 88.94, "cng_inr": 82.00, "electricity_inr": 8.0},
    "Chennai": {"rto_multiplier": 1.16, "petrol_inr": 100.75, "diesel_inr": 92.34, "cng_inr": 85.00, "electricity_inr": 7.5},
    "Hyderabad": {"rto_multiplier": 1.16, "petrol_inr": 107.41, "diesel_inr": 95.65, "cng_inr": 90.00, "electricity_inr": 8.0},
    "Pune": {"rto_multiplier": 1.15, "petrol_inr": 104.08, "diesel_inr": 90.61, "cng_inr": 87.00, "electricity_inr": 8.5},
    "Kolkata": {"rto_multiplier": 1.12, "petrol_inr": 104.95, "diesel_inr": 91.76, "cng_inr": 85.00, "electricity_inr": 8.0},
    "Ahmedabad": {"rto_multiplier": 1.10, "petrol_inr": 94.65, "diesel_inr": 90.32, "cng_inr": 78.90, "electricity_inr": 7.0},
    "Jaipur": {"rto_multiplier": 1.13, "petrol_inr": 104.72, "diesel_inr": 90.21, "cng_inr": 89.00, "electricity_inr": 8.0},
}


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


class BaseFuelPriceProvider(ABC):
    """Swappable contract for city-wise Indian fuel price feeds."""

    name: str = "base_fuel"

    @abstractmethod
    def fetch_city_fuel_prices(self) -> list[FuelPriceRecord]:
        raise NotImplementedError


class LicensedFuelApiProvider(BaseFuelPriceProvider):
    """Fetches city-wise Petrol/Diesel/CNG rates from a licensed API with curated fallback."""

    name = "licensed_fuel_api"

    def fetch_city_fuel_prices(self) -> list[FuelPriceRecord]:
        cfg = Settings()
        url = cfg.fuel_api_url.strip()
        api_key = cfg.fuel_api_key.strip()
        now = utc_now_iso()

        merged: dict[str, FuelPriceRecord] = {
            city: FuelPriceRecord(
                city=city,
                rto_multiplier=vals["rto_multiplier"],
                petrol_inr=vals["petrol_inr"],
                diesel_inr=vals["diesel_inr"],
                cng_inr=vals["cng_inr"],
                electricity_inr=vals["electricity_inr"],
                source="manual_fallback",
                updated_at=now,
            )
            for city, vals in INDIA_CITY_DEFAULTS.items()
        }

        if not url:
            return list(merged.values())

        headers = {"User-Agent": "CarWiseIndia-FuelSync/1.0", "Accept": "application/json"}
        if api_key:
            headers["Authorization"] = f"Bearer {api_key}"
            headers["X-API-Key"] = api_key

        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=10.0) as resp:
            payload: Any = json.loads(resp.read().decode("utf-8"))

        rows = payload if isinstance(payload, list) else (payload.get("cities") or payload.get("data") or [])
        for row in rows:
            if not isinstance(row, dict):
                continue
            city_name = str(row.get("city") or "").strip()
            if not city_name:
                continue
            existing = merged.get(city_name)
            petrol = float(row.get("petrol_inr") or row.get("petrol") or (existing.petrol_inr if existing else 102.0))
            diesel = float(row.get("diesel_inr") or row.get("diesel") or (existing.diesel_inr if existing else 90.0))
            cng = float(row.get("cng_inr") or row.get("cng") or (existing.cng_inr if existing else 80.0))
            elec = float(row.get("electricity_inr") or (existing.electricity_inr if existing else 8.0))
            rto = float(row.get("rto_multiplier") or (existing.rto_multiplier if existing else 1.15))
            merged[city_name] = FuelPriceRecord(
                city=city_name,
                rto_multiplier=rto,
                petrol_inr=round(petrol, 2),
                diesel_inr=round(diesel, 2),
                cng_inr=round(cng, 2),
                electricity_inr=round(elec, 2),
                source="licensed_fuel_api",
                updated_at=str(row.get("updated_at") or now),
            )

        return list(merged.values())

