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

OFFICIAL_MEDIA_SOURCES = {"manufacturer", "official", "manufacturer_website"}
LEGACY_SPEC_FIELDS = (
    "engine_cc", "battery_kwh", "power_bhp", "power_ps", "torque_nm",
    "claimed_mileage_kmpl", "claimed_mileage_km_per_kg", "claimed_range_km",
    "seating_capacity", "boot_space_litres", "ground_clearance_mm", "tyre_size",
)
LEGACY_FEATURE_FIELDS = {
    "safety": ("airbags", "ncap_rating", "adas", "adas_level_2", "abs", "esc", "camera"),
    "comfort": ("sunroof", "panoramic_sunroof", "panoramic_glass_roof",
                "ventilated_front_seats", "ventilated_rear_seats", "climate_control",
                "rear_ac_vents", "powered_seats"),
    "infotainment": ("speaker_count", "speaker_brand", "touchscreen_inches",
                     "wireless_android_auto_carplay"),
}


def _legacy_variant_values(record: dict[str, Any] | None) -> tuple[dict[str, Any], dict[str, Any]]:
    """Read legacy values whether stored flat or under document/data/raw."""
    if not record:
        return {}, {}
    merged: dict[str, Any] = {}
    for candidate in (record, record.get("document"), record.get("data"), record.get("raw")):
        if isinstance(candidate, dict):
            merged.update(candidate)
    for key in ("specifications", "specs", "technical_specifications"):
        nested = merged.get(key)
        if isinstance(nested, dict):
            merged.update(nested)
    specs = {key: merged[key] for key in LEGACY_SPEC_FIELDS if merged.get(key) not in (None, "")}
    features: dict[str, dict[str, Any]] = {}
    nested_features = merged.get("features") or merged.get("feature_groups")
    if isinstance(nested_features, dict):
        features = {str(group): dict(values) for group, values in nested_features.items()
                    if isinstance(values, dict)}
    for group, keys in LEGACY_FEATURE_FIELDS.items():
        values = {key: merged[key] for key in keys if merged.get(key) not in (None, "")}
        if values:
            features.setdefault(group, {}).update(values)
    return specs, features


def _is_official_media(record: dict[str, Any]) -> bool:
    return record.get("verified") is True or record.get("source") in OFFICIAL_MEDIA_SOURCES


def _merge_feature_groups(fallback: dict[str, Any], preferred: dict[str, Any]) -> dict[str, Any]:
    """Merge provisional legacy fields with curated fields; curated values take precedence."""
    merged = {group: dict(values) for group, values in fallback.items() if isinstance(values, dict)}
    for group, values in preferred.items():
        if isinstance(values, dict):
            merged.setdefault(group, {}).update(values)
    return merged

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
    """Join verified official-showroom models to their imported variant records.

    Model visibility comes from showroom_status, not the legacy on_sale flag. Variant
    specifications/features may still be awaiting their own manufacturer verification.
    """
    if sort not in SORT_FIELDS:
        raise HTTPException(status_code=400, detail="Unsupported sort option.")

    client = get_client()
    if client is None:
        raise HTTPException(status_code=503, detail="MongoDB is not configured.")
    database_name = get_settings().mongodb_database
    if database_name != "carwise_india_v2":
        raise HTTPException(status_code=503, detail="V2 catalogue is locked to carwise_india_v2. Check backend/.env.")
    database = client[database_name]

    pipeline: list[dict[str, Any]] = [
        {"$match": {"showroom_status": "available"}},
        {"$lookup": {
            "from": "brands",
            "let": {"brand_key": {"$toString": "$brand_id"}},
            "pipeline": [{"$match": {"$expr": {"$eq": ["$_id", "$$brand_key"]}}}],
            "as": "brand_record",
        }},
        {"$lookup": {"from": "variants", "localField": "model_id", "foreignField": "model_id", "as": "variant_record"}},
        {"$addFields": {"verified_variant_records": {"$filter": {
            "input": "$variant_record", "as": "variant",
            "cond": {"$eq": ["$$variant.variant_verification_status", "verified"]},
        }}}},
        {"$addFields": {"variant_record": {"$cond": [
            {"$gt": [{"$size": "$verified_variant_records"}, 0]},
            "$verified_variant_records", "$variant_record",
        ]}}},
        {"$unset": "verified_variant_records"},
        {"$unwind": "$variant_record"},
        {"$lookup": {
            "from": "prices", "localField": "variant_record.variant_id", "foreignField": "variant_id",
            "pipeline": [{"$match": {"price_type": "ex_showroom"}}], "as": "price_records",
        }},
        {"$lookup": {
            "from": "specifications", "localField": "variant_record.variant_id",
            "foreignField": "variant_id", "as": "specification_records",
        }},
        # MongoDB does not promise lookup array order. Put the model's primary image first
        # so the card never accidentally displays an unrelated gallery photo.
        {"$lookup": {
            "from": "media",
            "localField": "model_id",
            "foreignField": "model_id",
            "pipeline": [
                {"$match": {"url": {"$type": "string", "$ne": ""}}},
                {"$addFields": {
                    "_official_priority": {"$cond": [
                        {"$or": [
                            {"$eq": ["$verified", True]},
                            {"$in": ["$source", ["manufacturer", "official", "manufacturer_website"]]},
                        ]}, 0, 1,
                    ]},
                    "_category_priority": {"$cond": [
                        {"$in": ["$category", ["primary", "exterior"]]}, 0, 1,
                    ]},
                }},
                {"$sort": {"_official_priority": 1, "_category_priority": 1, "_id": 1}},
            ],
            "as": "media_records",
        }},
        {"$addFields": {
            "brand_label": {"$ifNull": [
                {"$arrayElemAt": ["$brand_record.name", 0]},
                {"$ifNull": [{"$arrayElemAt": ["$brand_record.brand_name", 0]}, "Unknown brand"]},
            ]},
            "price_value": {"$ifNull": [{"$arrayElemAt": ["$price_records.amount", 0]}, "$price_min_inr"]},
            # Prefer official manufacturer media, then use a labelled reference fallback.
            "image_value": {"$arrayElemAt": ["$media_records.url", 0]},
            "image_source_value": {"$arrayElemAt": ["$media_records.source", 0]},
            "image_official_value": {"$eq": [{"$arrayElemAt": ["$media_records._official_priority", 0]}, 0]},
            "specification_value": {"$ifNull": [{"$arrayElemAt": ["$specification_records.values", 0]}, {}]},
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
                    "modelId": "$model_id",
                    "variantId": "$variant_record.variant_id",
            "variantVerified": {"$eq": ["$variant_record.variant_verification_status", "verified"]},
                    "priceVerified": {"$gt": [{"$size": "$price_records"}, 0]},
                    "brand": "$brand_label",
                    "model": "$name",
                    "variant": "$variant_record.name",
                    "bodyType": "$body_type",
                    "fuel": "$variant_record.fuel_type",
                    "transmission": "$variant_record.transmission",
                    "price": "$price_value",
                    "image": "$image_value",
                    "imageSource": "$image_source_value",
                    "imageOfficial": "$image_official_value",
                    "mileage": {"$ifNull": ["$specification_value.claimed_mileage_kmpl", "$specification_value.claimed_mileage_km_per_kg"]},
                    "mileageUnit": {"$cond": [{"$ne": ["$specification_value.claimed_mileage_km_per_kg", None]}, "km/kg", "km/l"]},
                    "sourceDataStatus": {"$ifNull": [{"$arrayElemAt": ["$specification_records.source_status", 0]}, "legacy_unverified"]},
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



@router.get("/catalogue/{model_id}/{variant_id}")
def get_catalogue_car_details(model_id: str, variant_id: str) -> dict[str, Any]:
    """
    Return the related read-only V2 records for one model/variant detail view.
    Data flow: React detail panel -> this endpoint -> model, brand, variant,
    specifications, features, colours, prices and media collections.
    """
    client = get_client()
    if client is None:
        raise HTTPException(status_code=503, detail="MongoDB is not configured.")
    database_name = get_settings().mongodb_database
    if database_name != "carwise_india_v2":
        raise HTTPException(status_code=503, detail="V2 catalogue is locked to carwise_india_v2. Check backend/.env.")
    database = client[database_name]

    try:
        model = database["models"].find_one({"_id": model_id, "showroom_status": "available"})
        variant = database["variants"].find_one({"_id": variant_id, "model_id": model_id})
        if model is None or variant is None:
            raise HTTPException(status_code=404, detail="Car model or variant was not found.")

        brand = database["brands"].find_one({"_id": str(model.get("brand_id"))}) or {}
        specifications = database["specifications"].find_one({"variant_id": variant_id}) or {}
        features = database["features"].find_one({"variant_id": variant_id}) or {}
        legacy_variant = database["legacy_variants"].find_one({
            "$or": [{"variant_id": variant_id}, {"_id": variant_id}]
        }) or {}
        legacy_specs, legacy_features = _legacy_variant_values(legacy_variant)
        specification_values = {**legacy_specs, **(specifications.get("values") or {})}
        feature_values = _merge_feature_groups(legacy_features, features.get("groups") or {})
        all_model_variants = list(database["variants"].find({"model_id": model_id}).sort("name", 1))
        verified_model_variants = [item for item in all_model_variants if item.get("variant_verification_status") == "verified"]
        model_variants = verified_model_variants or all_model_variants
        if verified_model_variants and variant_id not in {item.get("variant_id") for item in verified_model_variants}:
            raise HTTPException(status_code=404, detail="This variant has not been verified for the current showroom catalogue.")
        variant_ids = [item.get("variant_id") for item in model_variants]
        spec_records = {item["variant_id"]: item for item in database["specifications"].find({"variant_id": {"$in": variant_ids}})}
        feature_records = {item["variant_id"]: item for item in database["features"].find({"variant_id": {"$in": variant_ids}})}
        legacy_records = list(database["legacy_variants"].find({"$or": [
            {"variant_id": {"$in": variant_ids}}, {"_id": {"$in": variant_ids}}
        ]}))
        legacy_by_id = {item.get("variant_id") or str(item.get("_id")): item for item in legacy_records}
        all_specs: dict[str, dict[str, Any]] = {}
        all_features: dict[str, dict[str, Any]] = {}
        for current_id in variant_ids:
            legacy_spec_values, legacy_feature_values = _legacy_variant_values(legacy_by_id.get(current_id))
            all_specs[current_id] = {**legacy_spec_values, **((spec_records.get(current_id) or {}).get("values") or {})}
            all_features[current_id] = _merge_feature_groups(
                legacy_feature_values, (feature_records.get(current_id) or {}).get("groups") or {}
            )
        all_prices = {item["variant_id"]: item for item in database["prices"].find({"variant_id": {"$in": variant_ids}, "price_type": "ex_showroom"})}
        colours = list(database["colours"].find({
            "model_id": model_id,
            "available_in_variants": variant_id,
        }))
        prices = list(database["prices"].find({"variant_id": variant_id, "price_type": "ex_showroom"}))
        media = list(database["media"].find({"model_id": model_id, "url": {"$type": "string", "$ne": ""}}).sort(
            [("category", 1), ("_id", 1)]
        ))

        # Return only JSON-safe public catalogue fields; internal Mongo IDs and
        # source bookkeeping are intentionally excluded from the detail payload.
        return {
            "brand": brand.get("name") or brand.get("brand_name") or "Unknown brand",
            "model": model.get("name"),
            "body_type": model.get("body_type"),
            "showroom_source_url": model.get("showroom_source_url"),
            "showroom_verified_at": model.get("showroom_verified_at"),
            "variant": {
                "id": variant_id,
                "name": variant.get("name"),
                "fuel_type": variant.get("fuel_type"),
                "transmission": variant.get("transmission"),
                "specifications_verified": bool(variant.get("specifications_verified_at") or specifications.get("verified_at")),
                "features_verified": bool(variant.get("features_verified_at") or features.get("verified_at")),
                "price_verified": bool(prices and (prices[0].get("verified_at") or prices[0].get("source_url"))),
            },
            "price": prices[0].get("amount") if prices else model.get("price_min_inr"),
            "price_verified": bool(prices and (prices[0].get("verified_at") or prices[0].get("source_url"))),
            "specifications": specification_values,
            "features": feature_values,
            "variants": [{
                "id": item.get("variant_id"), "name": item.get("name"),
                "fuel_type": item.get("fuel_type"), "transmission": item.get("transmission"),
                "price": (all_prices.get(item.get("variant_id")) or {}).get("amount"),
                "specifications": all_specs.get(item.get("variant_id"), {}),
                "features": all_features.get(item.get("variant_id"), {}),
                "specifications_verified": bool(item.get("specifications_verified_at") or (spec_records.get(item.get("variant_id")) or {}).get("verified_at")),
                "features_verified": bool(item.get("features_verified_at") or (feature_records.get(item.get("variant_id")) or {}).get("verified_at")),
                "price_verified": bool((all_prices.get(item.get("variant_id")) or {}).get("verified_at") or (all_prices.get(item.get("variant_id")) or {}).get("source_url")),
            } for item in model_variants],
            "colours": [
                {"name": colour.get("name") or colour.get("colour_name"), "hex": colour.get("hex_code") or colour.get("hex")}
                for colour in colours
            ],
            "media": [
                {"url": item.get("url"), "category": item.get("category"), "title": item.get("title"),
                 "source": item.get("source"),
                 "official": _is_official_media(item),
                 "label": "Official manufacturer media" if _is_official_media(item) else "Reference image — not verified as official"}
                for item in media if item.get("url")
            ],
        }
    except HTTPException:
        raise
    except PyMongoError as exc:
        raise HTTPException(status_code=503, detail="Unable to read car details from the V2 catalogue.") from exc
