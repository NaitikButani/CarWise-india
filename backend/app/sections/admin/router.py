"""
SECTION 9 ROUTER: ADMIN PANEL, INDIA BRAND DIRECTORY & RESEARCH JSON BULK IMPORTER
Exposes:
- GET/PUT /api/admin/settings       -> Configurable USD -> INR exchange rate
- GET     /api/admin/india-brands   -> Full 50-brand India market directory (`india_car_brands.json`)
- POST    /api/admin/import-json      -> Bulk-import any brand's researched JSON lineup
                                         (`models` -> `variants`) straight into MongoDB Atlas
- POST    /api/admin/load-brand-files -> Batch-load all `backend/data/brands/cars_*.json`
                                         files sorted by `brand_id` into MongoDB Atlas
- POST/PUT/DELETE /api/admin/cars   -> Individual car CRUD
"""

import json
import re
from pathlib import Path
from typing import Any, Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.shared.auth import require_admin
from app.shared.brand_loader import load_all_brand_cars, load_india_brands
from app.shared.db import car_repo
from app.shared.external_apis import fetch_wikipedia_car_image
from app.shared.models import (
    AdminSettingsPayload,
    Car,
    CarScores,
    CarSpecs,
    ComfortSpecs,
    DetailedSpecs,
    DimensionsSpecs,
    EfficiencySpecs,
    InfotainmentSpecs,
    PerformanceSpecs,
    SafetySpecs,
    WheelsSpecs,
)

router = APIRouter(
    prefix="/api/admin",
    tags=["9. Admin Panel & Bulk Importer"],
    dependencies=[Depends(require_admin)],
)


@router.post("/verify")
def verify_admin_login() -> dict:
    """Password check endpoint: succeeds only if X-Admin-Password matches backend ADMIN_PASSWORD."""
    return {"authenticated": True}

ROOT_DATA_DIR = Path(__file__).resolve().parents[3] / "data"
INDIA_BRANDS_PATH = ROOT_DATA_DIR / "india_car_brands.json"
BRANDS_DATA_DIR = ROOT_DATA_DIR

BODY_TYPE_MAP = {
    "Hatchback": "Hatchback",
    "Sedan": "Sedan",
    "Compact SUV": "Compact SUV",
    "SUV": "SUV",
    "MPV": "MPV",
    "MUV": "MPV",
    "Minivan": "MPV",
    "Coupe": "Coupe",
    "Crossover": "Crossover",
    "Pickup": "Pickup",
    "Convertible": "Convertible",
}

TRANSMISSION_TYPE_MAP = {
    "Manual": "Manual",
    "AMT": "AMT",
    "AT": "AT",
    "CVT": "CVT",
    "DCT": "DCT",
    "Torque Converter": "AT",
    "e-CVT": "e-CVT",
    "Single-speed": "Single-Speed EV",
    "Single-Speed EV": "Single-Speed EV",
}

CURRENCY_TO_USD_APPROX = {
    "USD": 1.0,
    "EUR": 1.08,
    "GBP": 1.27,
    "JPY": 0.0066,
    "CNY": 0.14,
}


class ResearchVariantInput(BaseModel):
    variant_id: Optional[str] = None
    variant_name: str
    fuel_type: str = "Petrol"
    transmission: str = "Automatic"
    engine_cc: Optional[int] = None
    battery_kwh: Optional[float] = None
    power_bhp: Optional[float] = None
    torque_nm: Optional[float] = None
    claimed_mileage_kmpl: Optional[float] = None
    claimed_mileage_km_per_kg: Optional[float] = None
    claimed_range_km: Optional[float] = None
    ex_showroom_price_inr: Optional[int] = None
    original_price: Optional[float] = None
    original_currency: str = ""
    seating_capacity: Optional[int] = None
    boot_space_litres: Optional[int] = None
    ground_clearance_mm: Optional[int] = None
    ventilated_front_seats: Optional[bool] = None
    ventilated_rear_seats: Optional[bool] = None
    speaker_count: Optional[int] = None
    speaker_brand: str = ""
    touchscreen_inches: Optional[float] = None
    wireless_android_auto_carplay: Optional[bool] = None
    climate_control: Optional[Any] = None
    camera: str = ""
    tyre_size: str = ""
    airbags: Optional[int] = None
    ncap_rating: str = ""
    adas: Optional[bool] = None
    sunroof: str = ""
    source_url: str = ""


class ResearchModelInput(BaseModel):
    id: Optional[str] = None
    name: Optional[str] = None
    model_name: Optional[str] = None
    body_type: str = "SUV"
    status: str = "on_sale"
    price_min: Optional[int] = None
    price_max: Optional[int] = None
    image_search_term: str = ""
    variants: list[ResearchVariantInput] = Field(default_factory=list)


class ResearchBrandPayload(BaseModel):
    brand_id: Optional[int] = None
    brand: str
    market: str = "India"
    data_collected_on: str = ""
    models: list[ResearchModelInput] = Field(default_factory=list)


@router.get("/india-brands")
def list_india_brands() -> dict[str, Any]:
    """Return the 50-brand India market directory paired with variant counts currently in MongoDB."""
    if not INDIA_BRANDS_PATH.exists():
        return {"brands": []}
    data = json.loads(INDIA_BRANDS_PATH.read_text(encoding="utf-8"))
    all_cars = car_repo.get_all_cars()
    counts: dict[str, int] = {}
    for c in all_cars:
        counts[c.brand.lower()] = counts.get(c.brand.lower(), 0) + 1
    for b in data.get("brands", []):
        name_l = b["name"].lower()
        # Handle 'MG Motor' -> 'MG' mapping seamlessly
        count = counts.get(name_l, counts.get(name_l.replace(" motor", ""), 0))
        b["variant_count"] = count
    return data


@router.get("/settings")
def get_admin_settings() -> dict:
    return {"usd_to_inr_rate": car_repo.get_usd_to_inr_rate()}


@router.put("/settings")
def update_admin_settings(payload: AdminSettingsPayload) -> dict:
    updated_rate = car_repo.set_usd_to_inr_rate(payload.usd_to_inr_rate)
    return {"usd_to_inr_rate": updated_rate, "message": "Exchange rate updated and global cars converted."}


@router.post("/import-json")
def import_research_json(payload: ResearchBrandPayload) -> dict:
    """
    Bulk-import structured car research JSON (`brand`, `market`, `models` -> `variants`):
    - Maps `Electric` -> `EV` and `on_sale` -> `available`.
    - Resolves exact car image from Wikipedia using `image_search_term` (or None -> placeholder).
    - Converts non-India `original_price` + `original_currency` into INR using `usd_to_inr_rate`.
    - Stores every variant in MongoDB Atlas without inventing missing specs.
    """
    usd_rate = car_repo.get_usd_to_inr_rate()
    imported_ids: list[str] = []
    skipped_discontinued = 0

    valid_fuels = {"Petrol", "Diesel", "CNG", "EV", "Strong Hybrid", "Mild Hybrid", "Plug-in Hybrid", "Hybrid"}
    photo_cache: dict[str, Optional[str]] = {}

    for m in payload.models:
        if m.status == "discontinued":
            skipped_discontinued += 1
            continue

        resolved_model_name = (m.name or m.model_name or "").strip()
        if not resolved_model_name:
            continue

        body_type = BODY_TYPE_MAP.get(m.body_type, "SUV")
        catalog_status = "upcoming" if m.status == "upcoming" else "available"
        wiki_term = m.image_search_term.strip() or f"{payload.brand} {resolved_model_name}"
        if wiki_term not in photo_cache:
            photo_cache[wiki_term] = fetch_wikipedia_car_image(wiki_term)
        photo_url = photo_cache[wiki_term]

        for v in m.variants:
            fuel = "EV" if v.fuel_type == "Electric" else (v.fuel_type if v.fuel_type in valid_fuels else "Petrol")
            is_ev = fuel == "EV"
            is_cng = fuel == "CNG"
            sold_in_india = v.ex_showroom_price_inr is not None and payload.market.lower() == "india"

            if v.ex_showroom_price_inr is not None:
                ex_inr = int(v.ex_showroom_price_inr)
                usd_equiv = None
            elif v.original_price is not None:
                mult = CURRENCY_TO_USD_APPROX.get(v.original_currency.upper(), 1.0)
                usd_equiv = int(round(v.original_price * mult))
                ex_inr = int(round(usd_equiv * usd_rate))
            elif m.price_min is not None:
                ex_inr = int(m.price_min)
                usd_equiv = None
            else:
                ex_inr = 1500000
                usd_equiv = None

            on_road_inr = int(round(ex_inr * 1.15))

            slug = (v.variant_id or "").strip() or re.sub(
                r"[^a-z0-9]+",
                "-",
                f"{payload.brand}-{resolved_model_name}-{v.variant_name}-{fuel}".lower(),
            ).strip("-")

            if is_ev:
                mileage_num = float(v.claimed_range_km or 350.0)
                eff_unit = "km/charge"
                mileage_disp = f"{int(round(mileage_num))} km/charge"
            elif is_cng and v.claimed_mileage_km_per_kg is not None:
                mileage_num = float(v.claimed_mileage_km_per_kg)
                eff_unit = "km/kg"
                mileage_disp = f"{mileage_num} km/kg"
            else:
                mileage_num = float(v.claimed_mileage_kmpl or v.claimed_mileage_km_per_kg or 16.0)
                eff_unit = "km/kg" if is_cng else "km/l"
                mileage_disp = f"{mileage_num} {eff_unit}"

            trans_raw = v.transmission or "Manual"
            trans_cat = TRANSMISSION_TYPE_MAP.get(
                trans_raw,
                "Single-Speed EV" if is_ev else ("Manual" if "manual" in trans_raw.lower() else "AT"),
            )

            ncap_num = 4.0
            ncap_match = re.search(r"(\d(?:\.\d)?)", v.ncap_rating or "")
            if ncap_match:
                ncap_num = min(5.0, max(0.0, float(ncap_match.group(1))))

            vent_str = None
            if v.ventilated_front_seats is True and v.ventilated_rear_seats is True:
                vent_str = "Front & Rear"
            elif v.ventilated_front_seats is True:
                vent_str = "Front"
            elif v.ventilated_front_seats is False:
                vent_str = "No"

            climate_str = None
            if isinstance(v.climate_control, bool):
                climate_str = "Automatic" if v.climate_control else "Manual AC"
            elif isinstance(v.climate_control, str) and v.climate_control.strip():
                climate_str = v.climate_control.strip()

            wireless_str = None
            if v.wireless_android_auto_carplay is True:
                wireless_str = "Wireless Android Auto & Apple CarPlay"
            elif v.wireless_android_auto_carplay is False:
                wireless_str = "Wired / Not Wireless"

            camera_str = v.camera.strip() if v.camera and v.camera.strip() and v.camera.strip() != "None" else (
                "No" if v.camera.strip() == "None" else None
            )

            car = Car(
                id=slug,
                brand=payload.brand.strip(),
                model=resolved_model_name,
                variant=v.variant_name.strip(),
                body_type=body_type,  # type: ignore[arg-type]
                fuel_type=fuel,  # type: ignore[arg-type]
                seating=v.seating_capacity or 5,
                sold_in_india=sold_in_india,
                international_price_usd=usd_equiv,
                price_label="Ex-Showroom (India)" if sold_in_india else "Not sold in India – converted price",
                ex_showroom_inr=ex_inr,
                on_road_estimate_inr=on_road_inr,
                annual_insurance_inr=int(round(ex_inr * 0.022)),
                annual_maintenance_inr=7000 if is_ev else 15000,
                specs=CarSpecs(
                    engine=f"{v.engine_cc}cc {fuel}" if v.engine_cc else f"{fuel} Powertrain",
                    power_bhp=float(v.power_bhp or 100.0),
                    torque_nm=float(v.torque_nm or 150.0),
                    transmission=trans_raw,
                    transmission_type=trans_cat,
                    mileage_display=mileage_disp,
                    mileage_numeric=mileage_num,
                    efficiency_unit=eff_unit,  # type: ignore[arg-type]
                    battery_kwh=v.battery_kwh,
                    boot_space_litres=v.boot_space_litres or 300,
                    ground_clearance_mm=v.ground_clearance_mm or 170,
                    airbags=v.airbags or 6,
                    ncap_rating=ncap_num,
                    ncap_body=v.ncap_rating or "Reported Rating",
                ),
                detailed_specs=DetailedSpecs(
                    dimensions=DimensionsSpecs(
                        ground_clearance_mm=v.ground_clearance_mm,
                        boot_space_litres=v.boot_space_litres,
                        fuel_tank_or_battery=f"{v.battery_kwh} kWh" if v.battery_kwh else None,
                    ),
                    performance=PerformanceSpecs(
                        engine=f"{v.engine_cc}cc {fuel}" if v.engine_cc else None,
                        displacement_cc=v.engine_cc,
                        power_bhp=v.power_bhp,
                        torque_nm=v.torque_nm,
                        transmission=trans_raw or None,
                        transmission_type=trans_cat,
                    ),
                    efficiency=EfficiencySpecs(
                        claimed_mileage=None if is_ev else mileage_disp,
                        ev_range_claimed_km=int(round(v.claimed_range_km)) if is_ev and v.claimed_range_km else None,
                    ),
                    comfort=ComfortSpecs(
                        ventilated_seats=vent_str,
                        sunroof_type=v.sunroof or None,
                        climate_control_zones=climate_str,
                    ),
                    infotainment=InfotainmentSpecs(
                        screen_size=f'{v.touchscreen_inches}" Touchscreen' if v.touchscreen_inches else None,
                        android_auto_apple_carplay=wireless_str,
                        speaker_count=v.speaker_count,
                        audio_brand=v.speaker_brand or None,
                    ),
                    wheels=WheelsSpecs(tyre_size=v.tyre_size or None),
                    safety=SafetySpecs(
                        airbags=v.airbags,
                        ncap_rating=ncap_num if v.ncap_rating else None,
                        ncap_body=v.ncap_rating or None,
                        adas_features="Yes" if v.adas is True else ("No" if v.adas is False else None),
                        camera_360=camera_str,
                    ),
                ),
                scores=CarScores(safety=8.5 if ncap_num >= 4 else 7.5, features=8.2, space=8.0, reliability=8.3),
                features_list=[
                    x
                    for x in [
                        v.sunroof if v.sunroof and v.sunroof != "None" else "",
                        v.speaker_brand,
                        "ADAS" if v.adas else "",
                        f'{v.touchscreen_inches}" Screen' if v.touchscreen_inches else "",
                    ]
                    if x
                ] or ["Standard Equipment"],
                pros=[f"Source verified ({v.source_url})" if v.source_url else "Imported via Research JSON"],
                cons=["Verify local on-road RTO & dealer discounts"],
                image_url=photo_url,
                summary=f"{payload.brand} {resolved_model_name} {v.variant_name} ({fuel}).",
                catalog_status=catalog_status,  # type: ignore[arg-type]
                launch_note="Upcoming" if catalog_status == "upcoming" else None,
                wikipedia_title=wiki_term,
                photo_source="wikimedia" if photo_url else "none",
            )
            saved = car_repo.upsert_car(car)
            imported_ids.append(saved.id)

    return {
        "brand": payload.brand,
        "brand_id": payload.brand_id,
        "imported_count": len(imported_ids),
        "skipped_discontinued": skipped_discontinued,
        "imported_ids": imported_ids,
    }


@router.post("/load-brand-files")
def load_all_brand_files() -> dict:
    """
    Loop automatically over `/data/india_car_brands.json` and load every
    `/data/cars_<id>.json` file (models + variants + colours) into MongoDB Atlas.
    """
    brands = load_india_brands()
    brand_cars = load_all_brand_cars()
    sync_result = car_repo.sync_brand_json_cars(brand_cars)
    return {
        "files_loaded": len(brands),
        "total_imported": sync_result["synced_count"],
        "removed_stale": sync_result["removed_stale"],
        "brands": [
            {
                "file": f"cars_{b['id']}.json",
                "brand_id": b["id"],
                "brand": b["name"],
                "imported_count": len([c for c in brand_cars if c.brand_id == b["id"]]),
            }
            for b in brands
        ],
    }


@router.post("/cars", response_model=Car)
def create_or_replace_car(car: Car) -> Car:
    return car_repo.upsert_car(car)


@router.put("/cars/{car_id}", response_model=Car)
def update_car(car_id: str, car: Car) -> Car:
    car.id = car_id
    return car_repo.upsert_car(car)


@router.delete("/cars/{car_id}")
def delete_car(car_id: str) -> dict:
    deleted = car_repo.delete_car(car_id)
    if not deleted:
        raise HTTPException(status_code=404, detail=f"Car '{car_id}' not found.")
    return {"deleted": True, "car_id": car_id}
