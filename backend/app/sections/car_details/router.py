"""
SECTION 4 & 7 ROUTER: CAR DETAILS, CATALOG LISTING, COLOUR FILTERS & SHOWCASE
Exposes:
- GET  /api/showcase                   -> New Models and Upcoming Cars
- GET  /api/cars/suggest               -> Fuzzy autocomplete + typo autocorrect for Brands & Models
- GET  /api/cars                       -> Browse/search/filter all Indian cars & variants
                                          including matte, dual-tone, and colour family filters
- POST /api/cars/sync-photos           -> Enrich missing photos via CarsXE / Auto.dev / Wikimedia
- GET  /api/cars/{car_id}              -> Full grouped specs, available colours & pricing
- GET  /api/cars/{car_id}/variants     -> All sibling variants of that car model for live switching
"""

from typing import Optional
from fastapi import APIRouter, HTTPException, Query
from app.shared.brand_loader import load_india_brands
from app.shared.db import car_repo
from app.shared.external_apis import fetch_wikipedia_car_image
from app.shared.models import Car, TCORequest
from app.sections.car_details.search_engine import filter_cars_by_search, suggest_brands_and_cars
from app.sections.tco_calculator.algorithm import calculate_tco

router = APIRouter(prefix="/api", tags=["4. Car Details & Catalog"])


def _fuel_matches(car_fuel: str, filter_fuel: Optional[str]) -> bool:
    """Allow 'Hybrid' filter to match any hybrid variant while keeping exact subtype filtering."""
    if not filter_fuel or filter_fuel == "Any":
        return True
    if filter_fuel == "Hybrid":
        return "Hybrid" in car_fuel
    return car_fuel == filter_fuel


@router.get("/showcase")
def get_home_showcase() -> dict:
    """Return New / Featured Models and Upcoming Cars."""
    all_cars = car_repo.get_all_cars()

    def dedupe_models(items: list[Car]) -> list[Car]:
        seen: set[tuple[str, str]] = set()
        out: list[Car] = []
        for car in items:
            key = (car.brand.lower(), car.model.lower())
            if key not in seen:
                seen.add(key)
                out.append(car)
        return out

    upcoming = dedupe_models([c for c in all_cars if c.catalog_status == "upcoming"])
    on_sale = dedupe_models([c for c in all_cars if c.catalog_status != "upcoming" and c.image_url])
    if not on_sale:
        on_sale = dedupe_models([c for c in all_cars if c.catalog_status != "upcoming"])
    return {
        "new_models": on_sale[:12],
        "upcoming_cars": upcoming[:12],
        "upcoming_launches": car_repo.get_upcoming_launches(),
    }


@router.get("/cars", response_model=list[Car])
def list_cars(
    search: Optional[str] = Query(default=None, description="Search brand, model, variant, fuel, or body"),
    max_budget: Optional[int] = Query(default=None, description="Max ex-showroom / converted budget in INR"),
    fuel_type: Optional[str] = Query(default=None),
    body_type: Optional[str] = Query(default=None),
    brand: Optional[str] = Query(default=None),
    transmission_type: Optional[str] = Query(default=None),
    min_seating: Optional[int] = Query(default=None),
    min_ncap_rating: Optional[float] = Query(default=None),
    sold_in_india: Optional[str] = Query(default=None, description="All, India, or Global"),
    catalog_status: Optional[str] = Query(default=None),
    has_matte: Optional[bool] = Query(default=None, description="Filter variants offering matte paint"),
    has_dual_tone: Optional[bool] = Query(default=None, description="Filter variants offering dual-tone paint"),
    colour_family: Optional[str] = Query(default=None, description="Filter by colour family"),
) -> list[Car]:
    """List every model and every variant from MongoDB/JSON with spec & colour filters."""
    cars = car_repo.get_all_cars()
    if search and search.strip():
        cars = filter_cars_by_search(cars, search)
    if max_budget is not None:
        cars = [c for c in cars if 0 < c.ex_showroom_inr <= max_budget]
    cars = [c for c in cars if _fuel_matches(c.fuel_type, fuel_type)]
    if body_type and body_type != "Any":
        cars = [c for c in cars if c.body_type == body_type]
    if brand and brand != "Any":
        cars = [c for c in cars if c.brand == brand]
    if transmission_type and transmission_type != "Any":
        cars = [c for c in cars if c.specs.transmission_type == transmission_type]
    if min_seating is not None:
        cars = [c for c in cars if c.seating >= min_seating]
    if min_ncap_rating is not None:
        cars = [c for c in cars if c.specs.ncap_rating >= min_ncap_rating]
    if sold_in_india == "India":
        cars = [c for c in cars if c.sold_in_india]
    elif sold_in_india == "Global":
        cars = [c for c in cars if not c.sold_in_india]
    if catalog_status and catalog_status != "All":
        cars = [c for c in cars if c.catalog_status == catalog_status]
    if has_matte is True:
        cars = [c for c in cars if c.has_matte]
    if has_dual_tone is True:
        cars = [c for c in cars if c.has_dual_tone]
    if colour_family and colour_family != "Any":
        cars = [c for c in cars if colour_family in c.colour_families]
    return sorted(cars, key=lambda c: (0 if c.ex_showroom_inr > 0 else 1, c.ex_showroom_inr))


@router.get("/cars/suggest")
def suggest_cars_endpoint(q: str = Query(default="", description="Partial or misspelled brand or car name")) -> dict:
    """
    Fast fuzzy autocomplete + typo autocorrect endpoint returning matching
    Brands and distinct Car Models (declared before `/cars/{car_id}`).
    """
    all_cars = car_repo.get_all_cars()
    return suggest_brands_and_cars(all_cars, q)


@router.post("/cars/sync-photos")
def sync_car_photos(force: bool = Query(default=False)) -> dict:
    """
    Trigger photo enrichment using CarsXE / Auto.dev (if API keys are set)
    or free zero-key Wikipedia/Wikimedia Commons lookup, saving URLs in MongoDB.
    """
    return car_repo.sync_real_photos(force=force)


@router.get("/cars/{car_id}", response_model=Car)
def get_car_details(car_id: str) -> Car:
    """
    Return complete grouped specifications, reliability score, pricing, and pros/cons.
    If the record came from batch World API import (`photo_source == 'pending'`),
    lazily resolve its exact Wikipedia photo once and cache it in MongoDB.
    """
    car = car_repo.get_car_by_id(car_id)
    if car is None:
        raise HTTPException(status_code=404, detail=f"Car '{car_id}' not found.")
    if car.photo_source == "pending" and not car.image_url:
        wiki_url = fetch_wikipedia_car_image(car.wikipedia_title or f"{car.brand} {car.model}")
        source = "wikimedia" if wiki_url else "none"
        car.image_url = wiki_url
        car.photo_source = source
        car_repo.update_car_photo(car.id, wiki_url, source)
    return car


@router.get("/cars/{car_id}/variants", response_model=list[Car])
def get_model_variants(car_id: str) -> list[Car]:
    """Return every variant of the selected car model so users can switch variants and colours live."""
    target_car = car_repo.get_car_by_id(car_id)
    if target_car is None:
        raise HTTPException(status_code=404, detail=f"Car '{car_id}' not found.")
    all_cars = car_repo.get_all_cars()
    siblings = [
        c
        for c in all_cars
        if (target_car.model_id and c.model_id == target_car.model_id)
        or (c.brand.lower() == target_car.brand.lower() and c.model.lower() == target_car.model.lower())
    ]
    return sorted(siblings, key=lambda c: (0 if c.ex_showroom_inr > 0 else 1, c.ex_showroom_inr))


@router.get("/cars/{car_id}/flowchart")
def get_car_flowchart_view(car_id: str) -> dict:
    """
    FLOWCHART PRESENTATION ENDPOINT
    Returns one car variant strictly organized by the target Flowchart architecture:
    `brands -> models -> [model_year, availability_status, launch_date, variants -> (...), galleries, official_sources]`
    paired with `price_history`, `city_on_road_prices`, `fuel_prices`, `ownership_costs`,
    `upcoming_launches`, and `data_verification_logs`.
    """
    car = car_repo.get_car_by_id(car_id)
    if car is None:
        raise HTTPException(status_code=404, detail=f"Car '{car_id}' not found.")

    brands = load_india_brands()
    brand_meta = next((b for b in brands if b.get("id") == car.brand_id), None) or {
        "id": car.brand_id,
        "name": car.brand,
        "category": "india_market",
    }

    city_prices = car_repo.get_city_on_road_prices(car)
    fuel_prices = car_repo.get_fuel_prices()
    price_history = car_repo.get_price_history(car.id)
    ownership_costs = calculate_tco(TCORequest(car_id=car.id), car=car) if car.ex_showroom_inr > 0 else None
    brand_upcoming = [
        u for u in car_repo.get_upcoming_launches() if u.brand.lower() == car.brand.lower()
    ]
    verif_logs = car_repo.get_verification_logs(brand=car.brand, model_id=car.model_id)

    return {
        "brands": brand_meta,
        "models": {
            "model_id": car.model_id,
            "name": car.model,
            "body_type": car.body_type,
            "model_year": car.model_year,
            "availability_status": car.availability_status,
            "launch_date": car.launch_date,
            "price_min_inr": car.price_min_inr,
            "price_max_inr": car.price_max_inr,
            "variants": {
                "selected_variant_id": car.id,
                "variant_name": car.variant,
                "engine_motor": {
                    "fuel_type": car.fuel_type,
                    "engine": car.specs.engine,
                    "displacement_cc": car.detailed_specs.performance.displacement_cc,
                    "battery_kwh": car.specs.battery_kwh,
                    "power_bhp": car.specs.power_bhp,
                    "torque_nm": car.specs.torque_nm,
                },
                "transmission": {
                    "transmission": car.specs.transmission,
                    "transmission_type": car.specs.transmission_type,
                },
                "price": {
                    "ex_showroom_inr": car.ex_showroom_inr,
                    "price_label": car.price_label,
                    "price_status": car.price_status,
                    "price_updated_at": car.price_updated_at,
                    "recent_price_change_inr": car.recent_price_change_inr,
                    "recent_price_change_percent": car.recent_price_change_percent,
                },
                "specifications": car.detailed_specs,
                "features": car.features_list,
                "compatible_colours": car.available_colours or car.colours,
            },
            "galleries": car.gallery,
            "official_sources": car.official_sources,
        },
        "price_history": price_history,
        "city_on_road_prices": city_prices,
        "fuel_prices": fuel_prices,
        "ownership_costs": ownership_costs,
        "upcoming_launches": brand_upcoming,
        "data_verification_logs": verif_logs,
    }


@router.get("/upcoming-launches")
def list_upcoming_launches() -> list[dict]:
    """Return all Upcoming / Watchlist models separating confirmed launches from reported estimates."""
    return [u.model_dump() for u in car_repo.get_upcoming_launches()]


@router.get("/verification-logs")
def list_verification_logs(brand: Optional[str] = Query(default=None)) -> list[dict]:
    """Return `data_verification_logs` audit entries across all models."""
    return [v.model_dump() for v in car_repo.get_verification_logs(brand=brand)]
