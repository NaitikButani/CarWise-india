"""
EXTERNAL CAR DATA & PHOTO API CONNECTORS
Supports 3 data/photo sources using Python's built-in urllib (no extra pip packages):
1. CarsXE API (optional, uses CARSXE_API_KEY from .env for specs + images)
2. Auto.dev API (optional, uses AUTODEV_API_KEY from .env for listings + photos)
3. Free Zero-Key Public APIs:
   - Wikipedia / Wikimedia Commons REST API for real model-specific car photos
   - NHTSA vPIC API for global make/model reference lookup
"""

import json
import urllib.parse
import urllib.request
from typing import Any, Optional

from app.shared.config import Settings


def _get_json(url: str, headers: Optional[dict[str, str]] = None, timeout: float = 4.0) -> Optional[dict[str, Any]]:
    """Helper to fetch JSON safely with a short timeout so slow APIs never hang the app."""
    req_headers = {"User-Agent": "CarWiseIndia/1.0 (Educational Car Finder)", **(headers or {})}
    request = urllib.request.Request(url, headers=req_headers)
    try:
        with urllib.request.urlopen(request, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception:
        return None


def fetch_wikipedia_car_image(page_title: str) -> Optional[str]:
    """
    Free Zero-Key Photo Lookup:
    Uses Wikipedia's Action API with redirect resolution to fetch an 800px
    real photo for the requested car model (e.g. 'Tata Nexon', 'Škoda Kylaq').
    """
    if not page_title:
        return None
    params = urllib.parse.urlencode(
        {
            "action": "query",
            "redirects": "1",
            "prop": "pageimages",
            "piprop": "thumbnail",
            "pithumbsize": "960",
            "format": "json",
            "titles": page_title,
        }
    )
    data = _get_json(f"https://en.wikipedia.org/w/api.php?{params}")
    if not data:
        return None
    pages = data.get("query", {}).get("pages", {})
    for page in pages.values():
        src = (page.get("thumbnail") or {}).get("source")
        if src:
            return src
    return None


def fetch_carsxe_images(make: str, model: str, year: Optional[int] = None) -> list[str]:
    """
    CarsXE Images API Connector:
    Activates automatically when CARSXE_API_KEY is set in backend/.env.
    """
    api_key = Settings().carsxe_api_key.strip()
    if not api_key:
        return []
    params = {"key": api_key, "make": make, "model": model}
    if year:
        params["year"] = str(year)
    url = f"https://api.carsxe.com/images?{urllib.parse.urlencode(params)}"
    data = _get_json(url)
    if not data or not isinstance(data.get("images"), list):
        return []
    return [img.get("link") for img in data["images"] if img.get("link")]


def fetch_autodev_listings(make: str, model: str, limit: int = 5) -> list[dict[str, Any]]:
    """
    Auto.dev Listings & Photos API Connector:
    Calls https://api.auto.dev/listings with Bearer token auth when AUTODEV_API_KEY
    is set in backend/.env.
    """
    api_key = Settings().autodev_api_key.strip()
    if not api_key:
        return []
    params = {"vehicle.make": make, "vehicle.model": model, "limit": str(limit)}
    url = f"https://api.auto.dev/listings?{urllib.parse.urlencode(params)}"
    data = _get_json(url, headers={"Authorization": f"Bearer {api_key}"})
    if not data:
        return []
    records = data.get("data") or data.get("records") or []
    return records if isinstance(records, list) else []


_NHTSA_MAKES_CACHE: list[str] = []


def _format_make_name(raw: str) -> str:
    """Keep short acronyms uppercase (BMW, BYD, MG) and title-case longer brand names."""
    cleaned = raw.strip()
    if len(cleaned) <= 3 or cleaned.upper() in {"BMW", "BYD", "GMC", "RAM", "KIA"}:
        return cleaned.upper()
    return "-".join(part.capitalize() for part in cleaned.split("-")) if "-" in cleaned else cleaned.title()


def fetch_nhtsa_all_car_makes() -> list[str]:
    """
    Free Zero-Key NHTSA vPIC Global Passenger & SUV/MPV Makes API:
    Combines 'car' and 'mpv' (SUV/crossover) vehicle types and caches the sorted
    brand list in memory so browsing worldwide manufacturers is instant.
    """
    global _NHTSA_MAKES_CACHE
    if _NHTSA_MAKES_CACHE:
        return _NHTSA_MAKES_CACHE

    seen: dict[str, str] = {}
    for vtype in ("car", "mpv"):
        data = _get_json(f"https://vpic.nhtsa.dot.gov/api/vehicles/GetMakesForVehicleType/{vtype}?format=json", timeout=8.0)
        for item in (data or {}).get("Results", []):
            name = (item.get("MakeName") or "").strip()
            if name:
                key = name.lower()
                if key not in seen:
                    seen[key] = _format_make_name(name)

    _NHTSA_MAKES_CACHE = sorted(seen.values(), key=str.lower)
    return _NHTSA_MAKES_CACHE


def fetch_nhtsa_models_for_make(make: str) -> list[str]:
    """
    Free Zero-Key NHTSA vPIC API:
    Returns all unique, sorted model names worldwide for a manufacturer.
    """
    encoded_make = urllib.parse.quote(make.strip())
    data = _get_json(
        f"https://vpic.nhtsa.dot.gov/api/vehicles/GetModelsForMake/{encoded_make}?format=json",
        timeout=8.0,
    )
    if not data or not isinstance(data.get("Results"), list):
        return []
    models = sorted({item["Model_Name"].strip() for item in data["Results"] if item.get("Model_Name")})
    return models
