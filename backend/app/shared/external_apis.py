"""
EXTERNAL CAR DATA & PHOTO API CONNECTORS
Supports 5 data/photo sources using Python's built-in urllib (no extra pip packages):
1. YouTube Data API v3 (uses YOUTUBE_API_KEY from .env for `<Model> showroom walkaround` & `interior` 1280x720 thumbnails)
2. Google Places API (New) (uses GOOGLE_PLACES_API_KEY from .env for `{Brand} showroom {City}` dealership photos)
3. Free Zero-Key Wikipedia & Wikimedia Commons API (real model-specific exterior + interior + rear/dashboard photos)
4. CarsXE API (optional, uses CARSXE_API_KEY from .env for specs + images)
5. Auto.dev API (optional, uses AUTODEV_API_KEY from .env for listings + photos)
"""

import hashlib
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Optional

from app.shared.config import Settings


def _make_image_id(seed_text: str) -> str:
    """Create a deterministic short ID from a URL or video ID so duplicates never pile up."""
    return hashlib.sha1(seed_text.encode("utf-8")).hexdigest()[:16]


def _get_json(
    url: str,
    headers: Optional[dict[str, str]] = None,
    timeout: float = 8.0,
    method: str = "GET",
    body: Optional[dict[str, Any]] = None,
    retries: int = 2,
) -> Optional[dict[str, Any]]:
    """
    Send GET/POST JSON requests safely with polite retry/backoff on HTTP 429/503
    so Wikimedia/Google APIs do not drop batches during ingestion.
    """
    req_headers = {
        "User-Agent": "CarWiseIndia/2.0 (https://car-wise-india.vercel.app; Indian Car Showcase)",
        **(headers or {}),
    }
    data_bytes = None
    if body is not None:
        data_bytes = json.dumps(body).encode("utf-8")
        req_headers.setdefault("Content-Type", "application/json")

    for attempt in range(retries + 1):
        request = urllib.request.Request(url, data=data_bytes, headers=req_headers, method=method)
        try:
            with urllib.request.urlopen(request, timeout=timeout) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as err:
            if err.code in (429, 503) and attempt < retries:
                retry_after = float(err.headers.get("Retry-After") or (1.5 * (attempt + 1)))
                time.sleep(min(retry_after, 6.0))
                continue
            return None
        except Exception:
            if attempt < retries:
                time.sleep(0.5)
                continue
            return None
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


# ==============================================================================
# REAL INDIAN SHOWROOM, INTERIOR & DEALERSHIP PHOTO CONNECTORS
# Process summary:
# 1. YouTube Data API v3 (`showroom walkaround` & `interior review`) -> 1280x720 thumbnails
# 2. Google Places API (New) (`{Brand} showroom {City}`) -> local Indian dealership photos
# 3. Wikimedia Commons / Wikipedia (`prop=imageinfo`) -> free multi-angle + interior photos
# ==============================================================================

_BAD_FILENAME_KEYWORDS = (
    "logo",
    "emblem",
    "badge",
    "icon",
    "flag",
    "map",
    "diagram",
    "chart",
    "graph",
    "svg",
    "commons-logo",
    "wiki",
    "coat_of_arms",
    "signature",
    "portrait",
    "crash",
    "ncap",
    "patent",
    "factory",
    "assembly",
)

_INTERIOR_KEYWORDS = (
    "interior",
    "cabin",
    "dashboard",
    "cockpit",
    "steering",
    "seats",
    "seat",
    "console",
    "infotainment",
    "boot",
    "trunk",
    "odometer",
    "cluster",
)

_SHOWROOM_KEYWORDS = (
    "showroom",
    "auto expo",
    "salon",
    "motor show",
    "exhibition",
    "display",
    "dealership",
)


def _normalize_search_brand(brand: str) -> list[str]:
    """Expand Indian brand aliases (e.g. Maruti Suzuki -> Suzuki, MG Motor -> MG) for cleaner Wikimedia hits."""
    clean = brand.strip()
    aliases = [clean]
    if clean.lower() == "maruti suzuki":
        aliases.append("Suzuki")
    elif clean.lower() == "mg motor":
        aliases.append("MG")
    return aliases


def _classify_photo_category(title: str) -> str:
    """Classify a photo title/filename into interior, showroom, details, or exterior."""
    lower = (title or "").lower()
    if any(kw in lower for kw in _INTERIOR_KEYWORDS):
        return "interior"
    if any(kw in lower for kw in _SHOWROOM_KEYWORDS):
        return "showroom"
    if any(kw in lower for kw in ("engine", "wheel", "alloy", "headlight", "taillight", "rear")):
        return "details"
    return "exterior"


def _is_valid_car_photo(title: str, width: int, height: int, mime: str, model_tokens: list[str]) -> bool:
    """
    Filter out logos, SVG icons, low-res thumbnails, and unrelated images.
    Requires landscape-ish high-res JPEG/PNG/WebP matching at least one token of the car model.
    """
    if mime not in ("image/jpeg", "image/png", "image/webp"):
        return False
    if width < 550 or height < 320:
        return False
    lower = (title or "").lower()
    if any(bad in lower for bad in _BAD_FILENAME_KEYWORDS):
        return False
    return any(tok in lower for tok in model_tokens if len(tok) >= 2)


def fetch_youtube_walkaround_photos(
    brand: str,
    model: str,
    query_suffix: str = "showroom walkaround",
    category: str = "showroom",
    source: str = "youtube_walkaround",
    max_results: int = 3,
) -> list[dict[str, Any]]:
    """
    YouTube Data API v3 Connector (Official Google API):
    Queries `<Brand> <Model> showroom walkaround` or `<Brand> <Model> interior`,
    extracts each `videoId`, and constructs the 1280x720 `maxresdefault.jpg` URL
    for MongoDB caching (never queried live on frontend page load).
    """
    api_key = Settings().youtube_api_key.strip()
    if not api_key:
        return []

    query = f"{brand.strip()} {model.strip()} {query_suffix}".strip()
    params = urllib.parse.urlencode(
        {
            "part": "snippet",
            "q": query,
            "type": "video",
            "maxResults": str(max_results),
            "relevanceLanguage": "en",
            "regionCode": "IN",
            "key": api_key,
        }
    )
    data = _get_json(f"https://www.googleapis.com/youtube/v3/search?{params}", timeout=8.0)
    if not data or not isinstance(data.get("items"), list):
        return []

    results: list[dict[str, Any]] = []
    for item in data["items"]:
        vid = (item.get("id") or {}).get("videoId")
        snippet = item.get("snippet") or {}
        if not vid:
            continue
        image_url = f"https://img.youtube.com/vi/{vid}/maxresdefault.jpg"
        title = (snippet.get("title") or f"{brand} {model} {query_suffix}").strip()
        results.append(
            {
                "image_id": _make_image_id(f"yt:{vid}"),
                "image_url": image_url,
                "category": category,
                "title": title,
                "source": source,
                "verified": True,
            }
        )
    return results


def fetch_google_places_dealership_photos(
    brand: str,
    city: Optional[str] = None,
    max_photos: int = 3,
) -> list[dict[str, Any]]:
    """
    Google Places API (New) Connector:
    Calls `places:searchText` for `"{Brand} showroom {City}"` to obtain dealership
    photo resource names and maps them through our backend media proxy endpoint
    (`/api/showroom-images/places-media?photo_name=...`) so GOOGLE_PLACES_API_KEY
    is never leaked to client browsers.
    """
    cfg = Settings()
    api_key = cfg.google_places_api_key.strip()
    if not api_key:
        return []

    target_city = (city or cfg.showroom_city or "Mumbai").strip()
    url = "https://places.googleapis.com/v1/places:searchText"
    headers = {
        "X-Goog-Api-Key": api_key,
        "X-Goog-FieldMask": "places.id,places.displayName,places.photos",
    }
    payload = {"textQuery": f"{brand.strip()} car showroom {target_city} India", "maxResultCount": 2}
    data = _get_json(url, headers=headers, timeout=8.0, method="POST", body=payload)
    if not data or not isinstance(data.get("places"), list):
        return []

    results: list[dict[str, Any]] = []
    for place in data["places"]:
        place_name = ((place.get("displayName") or {}).get("text") or f"{brand} Showroom {target_city}").strip()
        for photo in place.get("photos") or []:
            photo_resource = (photo.get("name") or "").strip()
            if not photo_resource:
                continue
            proxy_url = f"/api/showroom-images/places-media?photo_name={urllib.parse.quote(photo_resource, safe='')}"
            results.append(
                {
                    "image_id": _make_image_id(f"places:{photo_resource}"),
                    "image_url": proxy_url,
                    "category": "dealership",
                    "title": f"{place_name} ({target_city})",
                    "source": "google_places",
                    "verified": True,
                }
            )
            if len(results) >= max_photos:
                return results
    return results


def _commons_search_images(query: str, limit: int = 6) -> list[tuple[str, str, int, int, str]]:
    """Search Wikimedia Commons File namespace (`gsrnamespace=6`) and return `(title, url, width, height, mime)`."""
    params = urllib.parse.urlencode(
        {
            "action": "query",
            "generator": "search",
            "gsrnamespace": "6",
            "gsrsearch": query,
            "gsrlimit": str(limit),
            "prop": "imageinfo",
            "iiprop": "url|mime|size",
            "iiurlwidth": "960",
            "format": "json",
        }
    )
    data = _get_json(f"https://commons.wikimedia.org/w/api.php?{params}", timeout=6.0)
    out: list[tuple[str, str, int, int, str]] = []
    for pg in (data or {}).get("query", {}).get("pages", {}).values():
        title = pg.get("title") or ""
        ii = (pg.get("imageinfo") or [{}])[0]
        url = ii.get("thumburl") or ii.get("url") or ""
        if url:
            out.append((title, url, int(ii.get("width") or 0), int(ii.get("height") or 0), ii.get("mime") or ""))
    return out


def _wikipedia_page_images(page_title: str, limit: int = 50) -> list[tuple[str, str, int, int, str]]:
    """Fetch embedded images directly from the car model's Wikipedia page."""
    params = urllib.parse.urlencode(
        {
            "action": "query",
            "redirects": "1",
            "generator": "images",
            "gimlimit": str(limit),
            "prop": "imageinfo",
            "iiprop": "url|mime|size",
            "iiurlwidth": "960",
            "format": "json",
            "titles": page_title,
        }
    )
    data = _get_json(f"https://en.wikipedia.org/w/api.php?{params}", timeout=6.0)
    out: list[tuple[str, str, int, int, str]] = []
    for pg in (data or {}).get("query", {}).get("pages", {}).values():
        title = pg.get("title") or ""
        ii = (pg.get("imageinfo") or [{}])[0]
        url = ii.get("thumburl") or ii.get("url") or ""
        if url:
            out.append((title, url, int(ii.get("width") or 0), int(ii.get("height") or 0), ii.get("mime") or ""))
    return out


def fetch_wikimedia_gallery(
    brand: str,
    model: str,
    wikipedia_title: Optional[str] = None,
    max_total: int = 7,
) -> list[dict[str, Any]]:
    """
    Free Zero-Key Multi-Angle & Interior Gallery Fetcher:
    Combines Wikipedia article images + Wikimedia Commons interior/exterior search
    so every car model gets real exterior, rear/detail, and cabin/interior photos.
    """
    clean_model = re.sub(r"\s+", " ", model).strip()
    model_tokens = [tok.lower() for tok in re.split(r"[\s\-/]+", clean_model) if len(tok) >= 2]
    brand_aliases = _normalize_search_brand(brand)

    candidates: list[tuple[str, str, int, int, str]] = []
    # 1. Direct Wikipedia article images (richest match for exact model)
    wiki_queries = [wikipedia_title] if wikipedia_title else []
    for b_alias in brand_aliases:
        candidate_title = f"{b_alias} {clean_model}".strip()
        if candidate_title not in wiki_queries:
            wiki_queries.append(candidate_title)

    for wq in wiki_queries[:2]:
        hits = _wikipedia_page_images(wq, limit=50)
        if hits:
            candidates.extend(hits)
            break

    # 2. Dedicated interior / dashboard search on Wikimedia Commons
    primary_alias = brand_aliases[-1] if brand_aliases else brand
    candidates.extend(_commons_search_images(f"{primary_alias} {clean_model} interior", limit=6))
    candidates.extend(_commons_search_images(f"{primary_alias} {clean_model} dashboard", limit=4))
    if len(candidates) < 5:
        candidates.extend(_commons_search_images(f"{primary_alias} {clean_model}", limit=8))

    seen_urls: set[str] = set()
    # Score candidates so recent years + interior shots + showroom shots rank cleanly
    scored: list[tuple[int, str, str, str]] = []
    for title, url, width, height, mime in candidates:
        base_url = url.split("?")[0]
        if base_url in seen_urls:
            continue
        if not _is_valid_car_photo(title, width, height, mime, model_tokens):
            continue
        seen_urls.add(base_url)

        category = _classify_photo_category(title)
        score = 0
        lower = title.lower()
        if category == "interior":
            score += 40
        elif category == "showroom":
            score += 30
        elif category == "details":
            score += 15
        # Prefer newer generation photos (2020-2026) over 1990s/2000s generations
        if re.search(r"202[0-6]", lower):
            score += 35
        elif re.search(r"201[5-9]", lower):
            score += 15
        if any(alias.lower() in lower for alias in brand_aliases):
            score += 10
        clean_title = title.replace("File:", "").rsplit(".", 1)[0].replace("_", " ")
        scored.append((score, category, clean_title, url))

    scored.sort(key=lambda item: item[0], reverse=True)

    # Balance gallery: keep up to 3 interior, 2 showroom/details, and fill remaining with exterior
    buckets: dict[str, list[dict[str, Any]]] = {"interior": [], "showroom": [], "details": [], "exterior": []}
    for _, category, clean_title, url in scored:
        buckets[category].append(
            {
                "image_id": _make_image_id(f"wm:{url.split('?')[0]}"),
                "image_url": url,
                "category": category,
                "title": clean_title,
                "source": "wikimedia",
                "verified": True,
            }
        )

    ordered: list[dict[str, Any]] = []
    ordered.extend(buckets["exterior"][:3])
    ordered.extend(buckets["interior"][:3])
    ordered.extend(buckets["showroom"][:2])
    ordered.extend(buckets["details"][:2])
    return ordered[:max_total]
