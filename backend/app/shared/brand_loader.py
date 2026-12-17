"""
AUTOMATIC JSON BRAND CATALOG LOADER (/data/india_car_brands.json + /data/cars_[brand_id].json)
Loops automatically over every brand in `/data/india_car_brands.json`, loads each
`/data/cars_<brand_id>.json`, flattens every model and every variant, links each
variant's available colours via `available_in_variants`, and preserves null -> None.
"""

import json
import re
from pathlib import Path
from typing import Any, Optional

from app.shared.external_apis import _make_image_id
from app.shared.models import (
    BodyType,
    Car,
    CarColour,
    CarScores,
    CarSpecs,
    CatalogStatus,
    ComfortSpecs,
    DetailedSpecs,
    DimensionsSpecs,
    EfficiencySpecs,
    FuelType,
    GalleryPhoto,
    InfotainmentSpecs,
    OfficialSource,
    PerformanceSpecs,
    SafetySpecs,
    UpcomingLaunchRecord,
    VerificationLogRecord,
    WarrantySpecs,
    WheelsSpecs,
)

# Root `/data` directory: c:\Users\naiti\OneDrive\Desktop\cars website\data
ROOT_DATA_DIR = Path(__file__).resolve().parents[3] / "data"
INDIA_BRANDS_JSON = ROOT_DATA_DIR / "india_car_brands.json"
UPCOMING_LAUNCHES_JSON = ROOT_DATA_DIR / "upcoming_launches.json"
VERIFICATION_LOGS_JSON = ROOT_DATA_DIR / "data_verification_logs.json"

BODY_TYPE_MAP: dict[str, BodyType] = {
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

VALID_FUELS: set[str] = {
    "Petrol",
    "Diesel",
    "CNG",
    "EV",
    "Strong Hybrid",
    "Mild Hybrid",
    "Plug-in Hybrid",
    "Hybrid",
    "Multi / TBA",
}

COLOUR_FAMILY_KEYWORDS: list[tuple[str, tuple[str, ...]]] = [
    ("Red", ("red", "crimson", "maroon", "burgundy", "scarlet", "vermilion", "cherry", "ruby", "rosso")),
    ("Blue", ("blue", "navy", "azure", "cyan", "cobalt", "sapphire", "teal", "cerulean", "ocean", "nexa")),
    ("Black", ("black", "noir", "nero", "obsidian", "carbon", "dark", "stealth", "night", "abyss", "midnight")),
    ("White", ("white", "pearl", "arctic", "glacial", "polar", "opal", "pristine", "everest", "bianco", "atlas")),
    ("Grey", ("grey", "gray", "graphite", "granite", "titanium", "titan", "magma", "slate", "selenite", "daytona", "ecotronic")),
    ("Silver", ("silver", "splendid", "platinum", "metallic mist", "artemis")),
    ("Green", ("green", "olive", "emerald", "forest", "khaki", "sage", "seaweed", "allanite", "verde", "mint")),
    ("Brown", ("brown", "bronze", "beige", "nutmeg", "earthen", "chestnut", "copper", "sand", "desert")),
    ("Yellow", ("yellow", "gold", "sunlit", "giallo", "mustard")),
    ("Orange", ("orange", "tangerine", "arancio", "vivid", "vivacious", "novel")),
]


def _classify_hex_fallback(hex_code: str) -> str:
    """Classify hex RGB into standard colour family when name keywords don't match."""
    cleaned = (hex_code or "").strip().lstrip("#")
    if len(cleaned) != 6:
        return "Other"
    try:
        r = int(cleaned[0:2], 16)
        g = int(cleaned[2:4], 16)
        b = int(cleaned[4:6], 16)
    except ValueError:
        return "Other"

    max_c = max(r, g, b)
    min_c = min(r, g, b)
    if max_c < 45:
        return "Black"
    if min_c > 215 and (max_c - min_c) < 25:
        return "White"
    if (max_c - min_c) < 24:
        return "Silver" if max_c > 155 else "Grey"
    if r >= g and r >= b:
        if g > 170 and b < 90:
            return "Yellow"
        if g > 95 and b < 80:
            return "Orange"
        return "Red"
    if g >= r and g >= b:
        return "Green"
    return "Blue"


def get_colour_family(colour_name: str, hex_code: str) -> str:
    """Map a manufacturer paint name + hex code to one of 11 UI filter colour families."""
    lower = (colour_name or "").lower()
    for family, keywords in COLOUR_FAMILY_KEYWORDS:
        if any(kw in lower for kw in keywords):
            return family
    return _classify_hex_fallback(hex_code)


def load_india_brands() -> list[dict[str, Any]]:
    """Read `/data/india_car_brands.json` cleanly."""
    if not INDIA_BRANDS_JSON.exists():
        return []
    raw = json.loads(INDIA_BRANDS_JSON.read_text(encoding="utf-8-sig"))
    return raw.get("brands", [])


def _map_variant_to_car(
    brand_id: int,
    brand_name: str,
    model_doc: dict[str, Any],
    variant_doc: dict[str, Any],
    all_model_colours: list[CarColour],
) -> Car:
    """Convert one nested `(brand, model, variant)` JSON entry into our unified `Car` schema."""
    model_id = str(model_doc.get("id") or "")
    model_name = str(model_doc.get("name") or "").strip()
    variant_id = str(variant_doc.get("variant_id") or "").strip()
    variant_name = str(variant_doc.get("variant_name") or "Standard").strip()

    raw_fuel = str(variant_doc.get("fuel_type") or "Petrol").strip()
    fuel: FuelType = "EV" if raw_fuel == "Electric" else (raw_fuel if raw_fuel in VALID_FUELS else "Petrol")  # type: ignore[assignment]
    is_ev = fuel == "EV"
    is_cng = fuel == "CNG"

    raw_body = str(model_doc.get("body_type") or "SUV").strip()
    body_type: BodyType = BODY_TYPE_MAP.get(raw_body, "SUV")

    raw_status = str(model_doc.get("status") or "on_sale").strip()
    catalog_status: CatalogStatus = "upcoming" if raw_status == "upcoming" else "available"

    ex_inr = int(variant_doc.get("ex_showroom_price_inr") or model_doc.get("price_min") or 0)
    on_road_inr = int(round(ex_inr * 1.15)) if ex_inr > 0 else 0

    specs = variant_doc.get("specs") or {}
    features = variant_doc.get("features") or {}
    safety = features.get("safety") or {}
    comfort = features.get("comfort") or {}
    infotainment = features.get("infotainment") or {}

    engine_cc = specs.get("engine_cc")
    battery_kwh = specs.get("battery_kwh")
    power_bhp = specs.get("power_bhp")
    torque_nm = specs.get("torque_nm")
    claimed_kmpl = specs.get("claimed_mileage_kmpl")
    claimed_range = specs.get("claimed_range_km")
    seating = int(specs.get("seating_capacity") or 5)
    boot_space = specs.get("boot_space_litres")
    ground_clearance = specs.get("ground_clearance_mm")
    tyre_size = (specs.get("tyre_size") or "").strip() or None

    transmission = str(variant_doc.get("transmission") or "Manual").strip()
    t_lower = transmission.lower()
    if t_lower in ("tba", "tbd", "pending", "n/a"):
        trans_cat = "TBA"
    elif is_ev or "single" in t_lower:
        trans_cat = "Single-Speed EV"
    elif "e-cvt" in t_lower:
        trans_cat = "e-CVT"
    elif "cvt" in t_lower:
        trans_cat = "CVT"
    elif "dct" in t_lower or "dsg" in t_lower or "pdk" in t_lower:
        trans_cat = "DCT"
    elif "amt" in t_lower or "ags" in t_lower:
        trans_cat = "AMT"
    elif "manual" in t_lower or t_lower == "mt":
        trans_cat = "Manual"
    else:
        trans_cat = "AT"

    if is_ev:
        mileage_num = float(claimed_range or 350.0)
        eff_unit = "km/charge"
        mileage_disp = f"{int(round(mileage_num))} km/charge" if claimed_range else "N/A"
    elif is_cng:
        mileage_num = float(claimed_kmpl or 26.0)
        eff_unit = "km/kg"
        mileage_disp = f"{claimed_kmpl} km/kg" if claimed_kmpl else "N/A"
    else:
        mileage_num = float(claimed_kmpl or 16.0)
        eff_unit = "km/l"
        mileage_disp = f"{claimed_kmpl} km/l" if claimed_kmpl else "N/A"

    ncap_raw = str(safety.get("ncap_rating") or "").strip()
    ncap_match = re.search(r"(\d(?:\.\d)?)", ncap_raw)
    ncap_num = min(5.0, max(0.0, float(ncap_match.group(1)))) if ncap_match else 0.0

    # Filter model colours strictly by `available_in_variants` for this variant
    variant_colours = [c for c in all_model_colours if variant_id in c.available_in_variants]
    has_matte = any(c.finish == "matte" for c in variant_colours)
    has_dual_tone = any(c.dual_tone for c in variant_colours)
    families = sorted({get_colour_family(c.name, c.hex) for c in variant_colours})

    vent_front = comfort.get("ventilated_front_seats")
    vent_rear = comfort.get("ventilated_rear_seats")
    if vent_front is True and vent_rear is True:
        vent_str = "Front & Rear"
    elif vent_front is True:
        vent_str = "Front"
    elif vent_front is False:
        vent_str = "No"
    else:
        vent_str = None

    cc_val = comfort.get("climate_control")
    climate_str = (
        "Automatic"
        if cc_val is True
        else ("Manual AC" if cc_val is False else (str(cc_val).strip() if cc_val else None))
    )

    carplay = infotainment.get("wireless_android_auto_carplay")
    carplay_str = (
        "Wireless Android Auto & Apple CarPlay"
        if carplay is True
        else ("Wired / No" if carplay is False else None)
    )

    screen_in = infotainment.get("touchscreen_inches")
    rear_ac = comfort.get("rear_ac_vents")
    powered_seats = comfort.get("powered_seats")
    abs_val = safety.get("abs")
    esc_val = safety.get("esc")
    adas_val = safety.get("adas")
    camera_raw = (safety.get("camera") or "").strip() or None
    sunroof_raw = (comfort.get("sunroof") or "").strip() or None
    speaker_brand = (infotainment.get("speaker_brand") or "").strip() or None

    img_raw = (model_doc.get("image_url") or "").strip() or None
    src_url = (variant_doc.get("source_url") or "").strip() or None

    # Build deduplicated multi-photo gallery (supports both flowchart `galleries` & `gallery` keys)
    raw_gallery = model_doc.get("galleries") or model_doc.get("gallery") or []
    gallery_items: list[GalleryPhoto] = []
    seen_gallery_urls: set[str] = set()
    if img_raw:
        seen_gallery_urls.add(img_raw.split("?")[0])
        gallery_items.append(
            GalleryPhoto(
                image_id=_make_image_id(f"hero:{img_raw.split('?')[0]}"),
                image_url=img_raw,
                category="exterior",
                title=f"{brand_name} {model_name} Exterior",
                source="brand_json",
                verified=True,
            )
        )
    for item in raw_gallery:
        g_url = str(item.get("image_url") or "").strip()
        if not g_url:
            continue
        base_url = g_url.split("?")[0]
        if base_url in seen_gallery_urls:
            continue
        seen_gallery_urls.add(base_url)
        gallery_items.append(
            GalleryPhoto(
                image_id=str(item.get("image_id") or _make_image_id(base_url)),
                image_url=g_url,
                category=item.get("category") or "exterior",
                title=str(item.get("title") or f"{brand_name} {model_name}"),
                source=str(item.get("source") or "wikimedia"),
                verified=bool(item.get("verified", True)),
            )
        )

    features_list = [
        x
        for x in [
            sunroof_raw if sunroof_raw and sunroof_raw != "None" else "",
            speaker_brand or "",
            "ADAS" if adas_val else "",
            f'{screen_in}" Touchscreen' if screen_in else "",
            "Ventilated Front Seats" if vent_front else "",
        ]
        if x
    ]

    # Read flowchart model-level metadata (`model_year`, `availability_status`, `launch_date`, `official_sources`, `verification`)
    model_year = int(model_doc.get("model_year") or 2026)
    avail_status = str(
        model_doc.get("availability_status")
        or ("upcoming" if catalog_status == "upcoming" else "Listed as on sale / retail offering — verify live")
    )
    launch_date = str(model_doc.get("launch_date") or ("Upcoming" if catalog_status == "upcoming" else "On Sale (2026)"))
    price_status = str(model_doc.get("price_status") or ("verified" if ex_inr > 0 else "tba_seed"))
    raw_sources = model_doc.get("official_sources") or ([] if not src_url else [{"source_id": "OEM", "source_name": f"{brand_name} India", "url": src_url, "notes": ""}])
    parsed_sources = [OfficialSource(**s) for s in raw_sources if isinstance(s, dict)]
    verif = model_doc.get("verification") or {}
    verif_status = str(verif.get("verification_status") or ("Verified catalog entry" if ex_inr > 0 else "Seed entry — verify model is orderable with brand/dealer before publishing"))
    last_checked = str(verif.get("last_checked") or "2026-12-17")
    verif_notes = str(verif.get("notes") or "")

    return Car(
        id=variant_id,
        brand_id=brand_id,
        model_id=model_id,
        brand=brand_name,
        model=model_name,
        variant=variant_name,
        body_type=body_type,
        fuel_type=fuel,
        seating=seating,
        sold_in_india=True,
        international_price_usd=None,
        price_label="Ex-Showroom (India)",
        ex_showroom_inr=ex_inr,
        on_road_estimate_inr=on_road_inr,
        price_min_inr=int(model_doc.get("price_min") or ex_inr or 0) or None,
        price_max_inr=int(model_doc.get("price_max") or ex_inr or 0) or None,
        annual_insurance_inr=int(round(ex_inr * 0.022)) if ex_inr else 25000,
        annual_maintenance_inr=7000 if is_ev else 15000,
        resale_5yr_percent=54.0,
        resale_10yr_percent=34.0,
        specs=CarSpecs(
            engine=f"{engine_cc}cc {fuel}" if engine_cc else (f"{battery_kwh} kWh EV" if battery_kwh else f"{fuel} Powertrain"),
            power_bhp=float(power_bhp or 0.0),
            torque_nm=float(torque_nm or 0.0),
            transmission=transmission,
            transmission_type=trans_cat,
            mileage_display=mileage_disp,
            mileage_numeric=mileage_num,
            efficiency_unit=eff_unit,  # type: ignore[arg-type]
            battery_kwh=float(battery_kwh) if battery_kwh is not None else None,
            boot_space_litres=int(boot_space or 0),
            ground_clearance_mm=int(ground_clearance or 0),
            airbags=int(safety.get("airbags") or 0),
            ncap_rating=ncap_num,
            ncap_body=ncap_raw or "N/A",
        ),
        detailed_specs=DetailedSpecs(
            dimensions=DimensionsSpecs(
                ground_clearance_mm=ground_clearance,
                boot_space_litres=boot_space,
                fuel_tank_or_battery=f"{battery_kwh} kWh" if battery_kwh else None,
            ),
            performance=PerformanceSpecs(
                engine=f"{engine_cc}cc {fuel}" if engine_cc else None,
                displacement_cc=engine_cc,
                power_bhp=power_bhp,
                torque_nm=torque_nm,
                transmission=transmission,
                transmission_type=trans_cat,
            ),
            efficiency=EfficiencySpecs(
                claimed_mileage=None if is_ev else (mileage_disp if mileage_disp != "N/A" else None),
                ev_range_claimed_km=int(round(claimed_range)) if is_ev and claimed_range else None,
            ),
            comfort=ComfortSpecs(
                ventilated_seats=vent_str,
                power_adjustable_seats="Yes" if powered_seats is True else ("No" if powered_seats is False else None),
                sunroof_type=sunroof_raw,
                climate_control_zones=climate_str,
                rear_ac_vents="Yes" if rear_ac is True else ("No" if rear_ac is False else None),
            ),
            infotainment=InfotainmentSpecs(
                screen_size=f'{screen_in}" Touchscreen' if screen_in else None,
                android_auto_apple_carplay=carplay_str,
                speaker_count=infotainment.get("speaker_count"),
                audio_brand=speaker_brand,
            ),
            wheels=WheelsSpecs(tyre_size=tyre_size),
            safety=SafetySpecs(
                airbags=safety.get("airbags"),
                ncap_rating=ncap_num if ncap_raw else None,
                ncap_body=ncap_raw or None,
                adas_features="Yes" if adas_val is True else ("No" if adas_val is False else None),
                abs_ebd="Yes" if abs_val is True else ("No" if abs_val is False else None),
                esc="Yes" if esc_val is True else ("No" if esc_val is False else None),
                camera_360=camera_raw,
            ),
            warranty=WarrantySpecs(),
        ),
        scores=CarScores(
            safety=round(ncap_num * 2.0, 1) if ncap_num > 0 else 7.5,
            features=8.2 if len(features_list) >= 2 else 7.4,
            space=8.0 if seating >= 6 or (boot_space or 0) >= 380 else 7.5,
            reliability=8.2,
        ),
        features_list=features_list or ["Standard Manufacturer Kit"],
        pros=[f"Verified source ({src_url})"] if src_url else ["Indian Market Specification"],
        cons=["Check with dealer for city-wise RTO & offers"],
        colours=variant_colours,
        available_colours=variant_colours,
        has_matte=has_matte,
        has_dual_tone=has_dual_tone,
        colour_families=families,
        source_url=src_url,
        image_url=img_raw,
        gallery=gallery_items,
        summary=f"{brand_name} {model_name} {variant_name} ({fuel} • {transmission}).",
        catalog_status=catalog_status,
        launch_note=model_doc.get("launch_note") or ("Upcoming" if catalog_status == "upcoming" else None),
        wikipedia_title=f"{brand_name} {model_name}",
        photo_source="brand_json" if img_raw else "none",
        model_year=model_year,
        availability_status=avail_status,
        launch_date=launch_date,
        price_status=price_status,
        official_sources=parsed_sources,
        verification_status=verif_status,
        last_checked=last_checked,
        verification_notes=verif_notes,
    )


def load_all_brand_cars() -> list[Car]:
    """
    Loop automatically over every brand in `/data/india_car_brands.json`,
    open `/data/cars_[brand_id].json`, and return EVERY model and EVERY variant.
    """
    brands = load_india_brands()
    all_cars: list[Car] = []

    for brand_entry in brands:
        brand_id = brand_entry.get("id")
        brand_file = ROOT_DATA_DIR / f"cars_{brand_id}.json"
        if not brand_file.exists():
            continue

        raw = json.loads(brand_file.read_text(encoding="utf-8-sig"))
        brand_name = str(raw.get("brand") or brand_entry.get("name") or "").strip()
        models = raw.get("models") or []

        for model_doc in models:
            parsed_colours = [CarColour(**c) for c in (model_doc.get("colours") or [])]
            variants = model_doc.get("variants") or []
            for variant_doc in variants:
                all_cars.append(
                    _map_variant_to_car(
                        brand_id=int(brand_id),
                        brand_name=brand_name,
                        model_doc=model_doc,
                        variant_doc=variant_doc,
                        all_model_colours=parsed_colours,
                    )
                )

    return all_cars


def load_upcoming_launches() -> list[UpcomingLaunchRecord]:
    """Load separated Upcoming Launches watchlist (`/data/upcoming_launches.json`) matching workbook Sheet 2."""
    if not UPCOMING_LAUNCHES_JSON.exists():
        return []
    raw = json.loads(UPCOMING_LAUNCHES_JSON.read_text(encoding="utf-8-sig"))
    return [UpcomingLaunchRecord(**item) for item in (raw.get("upcoming_launches") or [])]


def load_verification_logs() -> list[VerificationLogRecord]:
    """Load `data_verification_logs` audit records (`/data/data_verification_logs.json`)."""
    if not VERIFICATION_LOGS_JSON.exists():
        return []
    raw = json.loads(VERIFICATION_LOGS_JSON.read_text(encoding="utf-8-sig"))
    return [VerificationLogRecord(**item) for item in (raw.get("logs") or [])]
