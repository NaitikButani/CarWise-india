"""
Purpose: Refresh V2 showroom visibility, manufacturer media and verified variant data.
Libraries: argparse/json/pathlib/datetime for manifest handling; PyMongo for safe updates;
    app.core.config and app.core.database for the existing V2 Atlas connection.
Algorithm: Validate manifest -> verify target database -> mark all models/variants pending
    -> apply curated showroom models and verified variant/spec/feature/price records
    -> upsert official media.
Data flow: official_showroom_catalogue.json -> validation -> carwise_india_v2 collections.
Safety: dry-run is the default; --apply is required; database name is locked to V2;
    this script never deletes or drops records and never touches the original database.
Customize: Add model/variant records only after checking current Indian manufacturer pages.
    Use explicit null for a feature that the official source does not confirm.
"""
from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from pymongo import ReplaceOne, UpdateOne
from pymongo.errors import PyMongoError

from app.core.config import get_settings
from app.core.database import get_client

ALLOWED_MEDIA_SOURCES = {"manufacturer", "official", "manufacturer_website"}
MANIFEST_PATH = Path("data/official_showroom_catalogue.json")


def load_manifest(path: Path) -> dict[str, Any]:
    """Validate model, variant and official-media records before any database access."""
    payload = json.loads(path.read_text(encoding="utf-8"))
    models = payload.get("models")
    variants = payload.get("variants", [])
    media = payload.get("media", [])
    if not isinstance(models, list) or not models:
        raise ValueError("Manifest must contain a non-empty models array.")

    model_ids = [item.get("id") for item in models]
    if any(not isinstance(value, str) or not value for value in model_ids):
        raise ValueError("Every verified model must have a non-empty id.")
    if len(model_ids) != len(set(model_ids)):
        raise ValueError("Manifest contains duplicate model IDs.")
    for item in models:
        if not item.get("source_url", "").startswith("https://"):
            raise ValueError("Every verified model needs an official HTTPS source_url.")

    variant_ids = [item.get("id") for item in variants]
    if len(variant_ids) != len(set(variant_ids)):
        raise ValueError("Manifest contains duplicate variant IDs.")
    for item in variants:
        if item.get("model_id") not in set(model_ids):
            raise ValueError("Variant references a model outside the verified showroom manifest.")
        if not item.get("source_url", "").startswith("https://"):
            raise ValueError("Every verified variant needs an official HTTPS source_url.")
        if not isinstance(item.get("features"), dict) or not isinstance(item.get("specifications"), dict):
            raise ValueError("Verified variants need feature and specification objects.")
        if item.get("price") is not None and (not isinstance(item["price"], (int, float)) or item["price"] <= 0):
            raise ValueError("A verified ex-showroom price must be a positive number when supplied.")

    for item in media:
        if item.get("model_id") not in set(model_ids):
            raise ValueError("Media references a model outside the verified showroom manifest.")
        if item.get("source") not in ALLOWED_MEDIA_SOURCES:
            raise ValueError("Media source must be an approved official manufacturer source.")
        if not item.get("url", "").startswith("https://") or not item.get("source_url", "").startswith("https://"):
            raise ValueError("Official media requires HTTPS image and source URLs.")
    return payload


def build_plan(payload: dict[str, Any], verified_at: str) -> dict[str, list[dict[str, Any]]]:
    """Build model, variant, feature, specification, price and media writes."""
    plan: dict[str, list[dict[str, Any]]] = {
        "models": [],
        "variants": [],
        "features": [],
        "specifications": [],
        "prices": [],
        "media": [],
    }
    for item in payload["models"]:
        plan["models"].append({
            "_id": item["id"],
            "showroom_status": "available",
            "showroom_source_url": item["source_url"],
            "showroom_verified_at": verified_at,
        })

    for item in payload.get("variants", []):
        variant_id = item["id"]
        source_url = item["source_url"]
        plan["variants"].append({
            "_id": variant_id,
            "variant_id": variant_id,
            "model_id": item["model_id"],
            "brand_id": item["brand_id"],
            "name": item["name"],
            "fuel_type": item["fuel_type"],
            "transmission": item["transmission"],
            "variant_verification_status": "verified",
            "source_url": source_url,
            "specifications_verified_at": verified_at,
            "features_verified_at": verified_at,
            "price_verified_at": verified_at if item.get("price") is not None else None,
        })
        plan["features"].append({
            "variant_id": variant_id,
            "groups": item["features"],
            "source_url": source_url,
            "verified_at": verified_at,
        })
        plan["specifications"].append({
            "variant_id": variant_id,
            "values": item["specifications"],
            "source_url": source_url,
            "verified_at": verified_at,
        })
        if item.get("price") is not None:
            plan["prices"].append({
                "variant_id": variant_id,
                "amount": item["price"],
                "price_type": "ex_showroom",
                "currency": "INR",
                "source_url": source_url,
                "verified_at": verified_at,
            })

    for item in payload.get("media", []):
        plan["media"].append({
            "_id": item["model_id"] + ":official:" + item["id"],
            "media_id": item["id"],
            "model_id": item["model_id"],
            "brand_id": item["brand_id"],
            "url": item["url"],
            "category": item["category"],
            "title": item["title"],
            "source": item["source"],
            "source_url": item["source_url"],
            "verified": True,
            "verified_at": verified_at,
        })
    return plan



def build_legacy_variant_values(document: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    """Split imported flat variant fields into provisional technical and feature groups.

    The source ZIP stores specs/features as flat keys, not nested objects. These values
    are useful to display, but retain legacy_unverified provenance until checked against
    a current manufacturer brochure or configurator.
    """
    specification_keys = (
        "engine_cc", "battery_kwh", "power_bhp", "torque_nm",
        "claimed_mileage_kmpl", "claimed_mileage_km_per_kg", "claimed_range_km",
        "seating_capacity", "boot_space_litres", "ground_clearance_mm", "tyre_size",
    )
    merged = dict(document)
    for nested_key in ("specifications", "specs", "technical_specifications"):
        nested = merged.get(nested_key)
        if isinstance(nested, dict):
            merged.update(nested)
    specifications = {
        key: merged.get(key) for key in specification_keys
        if merged.get(key) not in (None, "")
    }
    feature_groups = {
        "safety": ("airbags", "ncap_rating", "adas", "camera"),
        "comfort": ("sunroof", "ventilated_front_seats", "ventilated_rear_seats", "climate_control"),
        "infotainment": ("speaker_count", "speaker_brand", "touchscreen_inches", "wireless_android_auto_carplay"),
    }
    features = {}
    nested_features = merged.get("features") or merged.get("feature_groups")
    if isinstance(nested_features, dict):
        features.update({str(group): dict(values) for group, values in nested_features.items()
                         if isinstance(values, dict)})
    for group, keys in feature_groups.items():
        values = {key: merged.get(key) for key in keys if merged.get(key) not in (None, "")}
        if values:
            features.setdefault(group, {}).update(values)
    return specifications, features


def main() -> int:
    """Run a dry-run by default; --apply performs guarded updates/upserts."""
    parser = argparse.ArgumentParser(description="Refresh official CarWise V2 showroom records.")
    parser.add_argument("--manifest", default=str(MANIFEST_PATH), help="Path relative to backend/.")
    parser.add_argument("--apply", action="store_true", help="Apply changes to carwise_india_v2.")
    args = parser.parse_args()

    try:
        payload = load_manifest(Path(args.manifest))
        verified_at = datetime.now(timezone.utc).isoformat()
        plan = build_plan(payload, verified_at)
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        print(json.dumps({"status": "invalid", "error": str(exc)}, indent=2))
        return 2

    summary = {
        "status": "valid",
        "mode": "apply" if args.apply else "dry-run",
        "verified_models": len(plan["models"]),
        "verified_variants": len(plan["variants"]),
        "verified_feature_sets": len(plan["features"]),
        "verified_specification_sets": len(plan["specifications"]),
        "verified_prices": len(plan["prices"]),
        "official_media": len(plan["media"]),
        "write_performed": False,
    }
    if not args.apply:
        print(json.dumps(summary, indent=2))
        return 0

    settings = get_settings()
    if settings.mongodb_database != "carwise_india_v2":
        print(json.dumps({
            "status": "blocked",
            "error": "MONGODB_DATABASE must be carwise_india_v2. No database writes were performed.",
        }, indent=2))
        return 2

    client = get_client()
    if client is None:
        print(json.dumps({"status": "blocked", "error": "MongoDB is not configured."}, indent=2))
        return 2

    try:
        client.admin.command("ping")
        database = client["carwise_india_v2"]
        model_ids = [item["_id"] for item in plan["models"]]
        existing_count = database["models"].count_documents({"_id": {"$in": model_ids}})
        if existing_count != len(model_ids):
            print(json.dumps({
                "status": "blocked",
                "error": "One or more manifest model IDs do not exist in the V2 models collection.",
                "expected": len(model_ids),
                "found": existing_count,
                "write_performed": False,
            }, indent=2))
            return 2

        # Keep all historic models in place, but hide anything not explicitly verified.
        database["models"].update_many({}, {"$set": {"showroom_status": "unverified"}})
        model_result = database["models"].bulk_write([
            UpdateOne({"_id": item["_id"]}, {"$set": {
                "showroom_status": item["showroom_status"],
                "showroom_source_url": item["showroom_source_url"],
                "showroom_verified_at": item["showroom_verified_at"],
            }})
            for item in plan["models"]
        ], ordered=True)

        # Existing variants remain available as provisional data when a model has no
        # verified variant set. The API prefers verified variants whenever any exist.
        database["variants"].update_many({}, {"$set": {"variant_verification_status": "unverified"}})
        variant_result = None
        if plan["variants"]:
            variant_result = database["variants"].bulk_write([
                UpdateOne({"_id": item["_id"]}, {"$set": {key: value for key, value in item.items() if key != "_id"}}, upsert=True)
                for item in plan["variants"]
            ], ordered=True)

        feature_result = None
        if plan["features"]:
            feature_result = database["features"].bulk_write([
                UpdateOne({"variant_id": item["variant_id"]}, {"$set": {
                    "groups": item["groups"], "source_url": item["source_url"],
                    "verified_at": item["verified_at"],
                }}, upsert=True)
                for item in plan["features"]
            ], ordered=True)

        specification_result = None
        if plan["specifications"]:
            specification_result = database["specifications"].bulk_write([
                UpdateOne({"variant_id": item["variant_id"]}, {"$set": {
                    "values": item["values"], "source_url": item["source_url"],
                    "verified_at": item["verified_at"],
                }}, upsert=True)
                for item in plan["specifications"]
            ], ordered=True)

        price_result = None
        if plan["prices"]:
            price_result = database["prices"].bulk_write([
                UpdateOne({"variant_id": item["variant_id"], "price_type": "ex_showroom"}, {"$set": {
                    "amount": item["amount"], "price_type": item["price_type"],
                    "currency": item["currency"], "source_url": item["source_url"],
                    "verified_at": item["verified_at"],
                }}, upsert=True)
                for item in plan["prices"]
            ], ordered=True)

        media_result = None
        if plan["media"]:
            media_result = database["media"].bulk_write([
                ReplaceOne({"_id": item["_id"]}, item, upsert=True)
                for item in plan["media"]
            ], ordered=True)

        # Backfill flat legacy variant fields into visible provisional records. Verified
        # records from the curated manifest are never overwritten by this legacy pass.
        provisional_specs = 0
        provisional_features = 0
        for legacy in database["legacy_variants"].find({"model_id": {"$in": model_ids}}):
            variant_id = legacy.get("variant_id") or legacy.get("_id")
            document = legacy.get("document") or legacy.get("data") or legacy.get("raw") or legacy
            if not variant_id or not isinstance(document, dict):
                continue
            specs_values, feature_values = build_legacy_variant_values(document)
            if specs_values:
                current = database["specifications"].find_one({"variant_id": variant_id})
                if not current or not current.get("verified_at"):
                    database["specifications"].update_one(
                        {"_id": current["_id"] if current else variant_id},
                        {"$set": {"variant_id": variant_id, "model_id": legacy.get("model_id"),
                                  "values": specs_values, "source_status": "legacy_unverified",
                                  "source_note": "Imported from the original project catalogue; verify against the current manufacturer source."}},
                        upsert=True,
                    )
                    provisional_specs += 1
            if feature_values:
                current = database["features"].find_one({"variant_id": variant_id})
                if not current or not current.get("verified_at"):
                    database["features"].update_one(
                        {"_id": current["_id"] if current else variant_id},
                        {"$set": {"variant_id": variant_id, "model_id": legacy.get("model_id"),
                                  "groups": feature_values, "source_status": "legacy_unverified",
                                  "source_note": "Imported from the original project catalogue; verify against the current manufacturer source."}},
                        upsert=True,
                    )
                    provisional_features += 1

        summary.update({
            "status": "written",
            "write_performed": True,
            "models_marked_available": model_result.matched_count,
            "models_still_unverified": database["models"].count_documents({"showroom_status": "unverified"}),
            "variants_marked_verified": (variant_result.matched_count + variant_result.upserted_count) if variant_result else 0,
            "variants_still_provisional": database["variants"].count_documents({"variant_verification_status": "unverified"}),
            "feature_sets_updated": (feature_result.matched_count + feature_result.upserted_count) if feature_result else 0,
            "legacy_specification_sets_backfilled": provisional_specs,
            "legacy_feature_sets_backfilled": provisional_features,
            "specification_sets_updated": (specification_result.matched_count + specification_result.upserted_count) if specification_result else 0,
            "prices_updated": (price_result.matched_count + price_result.upserted_count) if price_result else 0,
            "official_media_upserted": (media_result.upserted_count + media_result.modified_count) if media_result else 0,
        })
        print(json.dumps(summary, indent=2))
        return 0
    except PyMongoError as exc:
        print(json.dumps({
            "status": "error",
            "error": str(exc),
            "write_performed": "partial writes may have occurred",
        }, indent=2))
        return 1
    finally:
        client.close()


if __name__ == "__main__":
    raise SystemExit(main())
