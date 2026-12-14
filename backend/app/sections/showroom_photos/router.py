"""
SHOWROOM, INTERIOR & DEALERSHIP PHOTO PIPELINE + MODERATION ROUTER
Implements the cached photo pipeline backed by MongoDB `car_showroom_images`:
- GET    /api/showroom-images              -> List cached photos + pipeline API status
- POST   /api/showroom-images/sync         -> Batch sync via YouTube Data API v3, Google Places API, and Wikimedia
- POST   /api/showroom-images              -> Admin manual photo upload/URL attach for a model
- PATCH  /api/showroom-images/{image_id}   -> Admin verify/unverify or update category
- DELETE /api/showroom-images/{image_id}   -> Soft-delete distracting thumbnails (prevents re-import)
- GET    /api/showroom-images/places-media -> Secure backend proxy for Google Places photos (hides API key)
"""

import re
import urllib.parse
import urllib.request
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel, Field

from app.shared.auth import require_admin
from app.shared.config import Settings
from app.shared.db import car_repo
from app.shared.external_apis import _make_image_id
from app.shared.models import PhotoCategory, ShowroomImageRecord

router = APIRouter(prefix="/api/showroom-images", tags=["11. Showroom & Interior Photos"])

_PLACES_RESOURCE_RE = re.compile(r"^places/[A-Za-z0-9_-]+/photos/[A-Za-z0-9_-]+$")


class SyncShowroomPayload(BaseModel):
    sources: list[str] = Field(default_factory=lambda: ["wikimedia", "youtube", "places"])
    city: Optional[str] = None
    limit_models: int = Field(default=25, ge=0, le=200)
    brand_filter: Optional[str] = None


class AddShowroomImagePayload(BaseModel):
    brand: str
    model: str
    model_id: str
    image_url: str
    category: PhotoCategory = "interior"
    title: str = ""
    source: str = "admin"


class ModerateShowroomImagePayload(BaseModel):
    verified: Optional[bool] = None
    category: Optional[PhotoCategory] = None
    deleted: Optional[bool] = None


@router.get("")
def get_showroom_images(
    brand: Optional[str] = Query(default=None),
    model_id: Optional[str] = Query(default=None),
    source: Optional[str] = Query(default=None),
    include_deleted: bool = Query(default=False),
) -> dict:
    """Return moderated showroom/interior/dealership images plus Google Cloud API key status."""
    cfg = Settings()
    items = car_repo.list_showroom_images(
        brand=brand,
        model_id=model_id,
        source=source,
        include_deleted=include_deleted,
    )
    return {
        "youtube_configured": bool(cfg.youtube_api_key.strip()),
        "places_configured": bool(cfg.google_places_api_key.strip()),
        "default_city": cfg.showroom_city,
        "count": len(items),
        "items": items,
    }


@router.post("/sync")
def sync_showroom_images(
    payload: SyncShowroomPayload,
    _: str = Depends(require_admin),
) -> dict:
    """Batch-fetch showroom walkaround, interior, and dealership photos and cache in MongoDB."""
    return car_repo.sync_showroom_pipeline(
        sources=payload.sources,
        city=payload.city,
        limit_models=payload.limit_models,
        brand_filter=payload.brand_filter,
    )


@router.post("", response_model=ShowroomImageRecord)
def add_showroom_image(
    payload: AddShowroomImagePayload,
    _: str = Depends(require_admin),
) -> ShowroomImageRecord:
    """Manually attach an interior, showroom, or exterior photo URL to a car model."""
    url = payload.image_url.strip()
    if not (url.startswith("http://") or url.startswith("https://") or url.startswith("/")):
        raise HTTPException(status_code=400, detail="Please enter a valid http(s) image URL.")
    record = ShowroomImageRecord(
        image_id=f"{payload.model_id}__{_make_image_id(f'manual:{url}')}",
        brand=payload.brand.strip(),
        model=payload.model.strip(),
        model_id=payload.model_id.strip(),
        category=payload.category,
        title=payload.title.strip() or f"{payload.brand} {payload.model} {payload.category.title()}",
        image_url=url,
        source=payload.source,
        verified=True,
        deleted=False,
    )
    return car_repo.add_showroom_image(record)


@router.get("/places-media")
def proxy_google_places_media(photo_name: str = Query(..., description="Google Places photo resource name")) -> Response:
    """
    Proxy Google Places API (New) media bytes securely so GOOGLE_PLACES_API_KEY
    stays strictly on the backend.
    """
    if not _PLACES_RESOURCE_RE.match(photo_name.strip()):
        raise HTTPException(status_code=400, detail="Invalid Google Places photo resource name.")

    api_key = Settings().google_places_api_key.strip()
    if not api_key:
        raise HTTPException(status_code=503, detail="GOOGLE_PLACES_API_KEY is not configured.")

    encoded_name = urllib.parse.quote(photo_name.strip(), safe="/")
    media_url = f"https://places.googleapis.com/v1/{encoded_name}/media?maxWidthPx=1200&key={urllib.parse.quote(api_key)}"
    req = urllib.request.Request(media_url, headers={"User-Agent": "CarWiseIndia/2.0"})
    try:
        with urllib.request.urlopen(req, timeout=8.0) as resp:
            content_type = resp.headers.get("Content-Type", "image/jpeg")
            data = resp.read()
            return Response(
                content=data,
                media_type=content_type,
                headers={"Cache-Control": "public, max-age=86400"},
            )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Could not load Places media: {exc}")


@router.patch("/{image_id}", response_model=ShowroomImageRecord)
def moderate_showroom_image(
    image_id: str,
    payload: ModerateShowroomImagePayload,
    _: str = Depends(require_admin),
) -> ShowroomImageRecord:
    """Toggle `verified` / `category` / `deleted` for a cached showroom or YouTube thumbnail."""
    updated = car_repo.moderate_showroom_image(
        image_id=image_id,
        verified=payload.verified,
        category=payload.category,
        deleted=payload.deleted,
    )
    if not updated:
        raise HTTPException(status_code=404, detail=f"Image '{image_id}' not found.")
    return updated


@router.delete("/{image_id}")
def delete_showroom_image(image_id: str, _: str = Depends(require_admin)) -> dict:
    """Soft-delete distracting thumbnails (never wiped back on next batch sync)."""
    updated = car_repo.moderate_showroom_image(image_id=image_id, deleted=True)
    if not updated:
        raise HTTPException(status_code=404, detail=f"Image '{image_id}' not found.")
    return {"deleted": True, "image_id": image_id}
