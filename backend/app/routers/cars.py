"""
Purpose: Expose read-only car search from the normalized CarWise India V2 catalogue.
Libraries: FastAPI validates query parameters; PyMongo runs MongoDB aggregation pipelines.
Algorithm: join models to brands, variants, prices and media; apply optional search/fuel
filters; sort by price or model name; return a bounded page plus a total count.
Data flow: React -> /api/v1/cars/catalogue -> MongoDB V2 collections -> card-shaped JSON.
Safety/customization: this router performs reads only. Collection names and sort options
are explicit below; add new card fields in the final $project stage.
"""
from typing import Any
import re

from fastapi import APIRouter, HTTPException, Query
from pymongo.errors import PyMongoError

from app.core.config import get_settings
from app.core.database import get_cars_collection, get_client

router = APIRouter(prefix="/cars", tags=["Cars"])

# The old flat endpoint remains available for compatibility during the transition.
SORT_FIELDS = {"price_asc": ("price", 1), "price_desc": ("price", -1), "name_asc": ("model", 1)}


def build_catalogue_filter(search: str | None, fuel: str | None) -> dict[str, Any]:
    """Build a safe case-insensitive filter for the legacy flat cars collection."""
    clauses: list[dict[str, Any]] = []
    if search and search.strip():
        pattern = re.escape(search.strip())
        clauses.append({"$or": [{"make": {"$regex": pattern, "$options": "i"}},
                                {"brand": {"$regex": pattern, "$options": "i"}},
                                {"model": {"$regex": pattern, "$options": "i"}},
                                {"variant": {"$regex": pattern, "$options": "i"}}]})
    if fuel and fuel.strip():
        clauses.append({"fuel": {"$regex": f"^{re.escape(fuel.strip())}$", "$options": "i"}})
    if not clauses:
        return {}
    return clauses[0] if len(clauses) == 1 else {"$and": clauses}


@router.get("")
def list_cars(
    search: str | None = Query(default=None, max_length=80),
    fuel: str | None = Query(default=None, max_length=30),
    sort: str = Query(default="name_asc"),
    limit: int = Query(default=24, ge=1, le=100),
    skip: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    """Return a page of legacy flat car records for backward compatibility."""
    if sort not in SORT_FIELDS:
        raise HTTPException(status_code=400, detail="Unsupported sort option.")
    try:
        collection = get_cars_collection()
        query = build_catalogue_filter(search, fuel)
        total = collection.count_documents(query)
        sort_field, sort_direction = SORT_FIELDS[sort]
        documents = list(collection.find(query).sort(sort_field, sort_direction).skip(skip).limit(limit))
        for document in documents:
            document["_id"] = str(document.get("_id", ""))
        return {"items": documents, "total": total, "limit": limit, "skip": skip}
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except PyMongoError as exc:
        raise HTTPException(status_code=503, detail="Unable to read the legacy car catalogue.") from exc


@router.get("/catalogue")
def list_normalized_catalogue(
    search: str | None = Query(default=None, max_length=80),
    fuel: str | None = Query(default=None, max_length=30),
    sort: str = Query(default="name_asc"),
    limit: int = Query(default=500, ge=1, le=500),
    skip: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    """Join normalized V2 collections into one card record per available variant."""
    if sort not in SORT_FIELDS:
        raise HTTPException(status_code=400, detail="Unsupported sort option.")

    client = get_client()
    if client is None:
        raise HTTPException(status_code=503, detail="MongoDB is not configured.")
    database = client[get_settings().mongodb_database]

    pipeline: list[dict[str, Any]] = [
        {"$lookup": {
            "from": "brands",
            "let": {"brand_key": {"$toString": "$brand_id"}},
            "pipeline": [{"$match": {"$expr": {"$eq": ["$_id", "$$brand_key"]}}}],
            "as": "brand_record",
        }},
        {"$lookup": {"from": "variants", "localField": "model_id", "foreignField": "model_id", "as": "variant_record"}},
        {"$unwind": "$variant_record"},
        {"$lookup": {"from": "prices", "localField": "variant_record.variant_id", "foreignField": "variant_id", "as": "price_records"}},
        # MongoDB does not promise lookup array order. Put the model's primary image first
        # so the card never accidentally displays an unrelated gallery photo.
        {"$lookup": {
            "from": "media",
            "localField": "model_id",
            "foreignField": "model_id",
            "pipeline": [
                {"$addFields": {"_display_priority": {"$cond": [{"$eq": ["$category", "primary"]}, 0, 1]}}},
                {"$sort": {"_display_priority": 1, "_id": 1}},
            ],
            "as": "media_records",
        }},
        {"$addFields": {
            "brand_label": {"$ifNull": [
                {"$arrayElemAt": ["$brand_record.name", 0]},
                {"$ifNull": [{"$arrayElemAt": ["$brand_record.brand_name", 0]}, "Unknown brand"]},
            ]},
            "price_value": {"$ifNull": [{"$arrayElemAt": ["$price_records.amount", 0]}, "$price_min_inr"]},
            # Prefer the image URL stored directly on this model; use its sorted primary
            # media record only as a fallback, then the first available gallery image.
            "image_value": {"$ifNull": [
                "$image_url",
                {"$arrayElemAt": ["$media_records.url", 0]},
            ]},
        }},
    ]

    if search and search.strip():
        pattern = re.escape(search.strip())
        pipeline.append({"$match": {"$or": [
            {"brand_label": {"$regex": pattern, "$options": "i"}},
            {"name": {"$regex": pattern, "$options": "i"}},
            {"body_type": {"$regex": pattern, "$options": "i"}},
        ]}})
    if fuel and fuel.strip():
        pipeline.append({"$match": {"variant_record.fuel_type": {"$regex": f"^{re.escape(fuel.strip())}$", "$options": "i"}}})

    sort_field, sort_direction = SORT_FIELDS[sort]
    mongo_sort_field = "price_value" if sort_field == "price" else "name"
    pipeline.extend([
        {"$sort": {mongo_sort_field: sort_direction, "name": 1}},
        {"$facet": {
            "items": [
                {"$skip": skip},
                {"$limit": limit},
                {"$project": {
                    "_id": {"$concat": ["$model_id", "-", "$variant_record.variant_id"]},
                    "brand": "$brand_label",
                    "model": "$name",
                    "variant": "$variant_record.name",
                    "bodyType": "$body_type",
                    "fuel": "$variant_record.fuel_type",
                    "transmission": "$variant_record.transmission",
                    "price": "$price_value",
                    "image": "$image_value",
                    "tag": "$body_type",
                }},
            ],
            "total": [{"$count": "count"}],
        }},
    ])

    try:
        result = list(database["models"].aggregate(pipeline, allowDiskUse=True))
        facet = result[0] if result else {"items": [], "total": []}
        total_rows = facet.get("total", [])
        total = total_rows[0]["count"] if total_rows else 0
        return {"items": facet.get("items", []), "total": total, "limit": limit, "skip": skip}
    except PyMongoError as exc:
        raise HTTPException(status_code=503, detail="Unable to read the V2 car catalogue.") from exc
