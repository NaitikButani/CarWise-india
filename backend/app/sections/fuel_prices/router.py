"""
SECTION 13B: CITY-WISE FUEL PRICES & ON-ROAD RTO MULTIPLIER ROUTER
==================================================================
Summary of endpoints:
- GET  /api/fuel-prices      -> Returns Petrol, Diesel, CNG & Electricity rates + RTO multiplier per city
- POST /api/fuel-prices/sync -> Syncs from licensed FUEL_API_URL (or applies manual city fallback/override),
                                protected by Admin Password or Cron Secret.
"""

from typing import Optional
from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel

from app.shared.auth import require_admin_or_cron
from app.shared.config import Settings
from app.shared.db import car_repo

router = APIRouter(prefix="/api/fuel-prices", tags=["13. City Fuel Prices & On-Road Rates"])


class SyncFuelPayload(BaseModel):
    city: Optional[str] = None
    petrol_inr: Optional[float] = None
    diesel_inr: Optional[float] = None
    cng_inr: Optional[float] = None
    electricity_inr: Optional[float] = None
    rto_multiplier: Optional[float] = None


@router.get("")
def get_city_fuel_prices(city: Optional[str] = Query(default=None)) -> dict:
    """Return cached city-wise fuel & electricity rates and `updated_at` timestamp."""
    all_cities = car_repo.get_fuel_prices()
    selected = None
    if city:
        selected = next((c for c in all_cities if c.city.lower() == city.strip().lower()), None)
    if selected is None and all_cities:
        selected = next((c for c in all_cities if c.city.lower() == "mumbai"), all_cities[0])

    return {
        "fuel_api_configured": bool(Settings().fuel_api_url.strip()),
        "selected": selected,
        "cities": all_cities,
    }


@router.post("/sync")
def sync_city_fuel_prices(
    payload: Optional[SyncFuelPayload] = None,
    _: str = Depends(require_admin_or_cron),
) -> dict:
    """Sync city fuel rates from licensed FUEL_API_URL or apply manual fallback override."""
    override_dict = payload.model_dump(exclude_none=True) if payload else None
    return car_repo.sync_fuel_prices(manual_overrides=override_dict if override_dict else None)

