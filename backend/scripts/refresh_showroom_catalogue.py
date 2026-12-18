"""
Purpose: Refresh the V2 showroom visibility flags and add manufacturer-verified media.
Libraries: argparse/json/pathlib/datetime for manifest handling; PyMongo for safe updates;
    app.core.config and app.core.database for the existing V2 Atlas connection.
Algorithm: Validate manifest IDs -> verify the target database -> mark all models unverified
    -> mark only curated official-lineup models available -> upsert official media.
Data flow: official_showroom_catalogue.json -> validation -> carwise_india_v2.models/media.
Safety: dry-run is the default; --apply is required; database name is locked to V2;
    this script never deletes or drops records and never touches the original database.
Customize: Add model IDs and official source URLs to the manifest after checking each
    manufacturer's current Indian website. Add photo records only from official media pages.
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
    """Load and structurally validate the curated showroom manifest."""
    payload = json.loads(path.read_text(encoding="utf-8"))
    models = payload.get("models")
    media = payload.get("media", [])
    if not isinstance(models, list) or not models:
        raise ValueError("Manifest must contain a non-empty models array.")
    ids = [item.get("id") for item in models]
    if any(not isinstance(value, str) or not value for value in ids):
        raise ValueError("Every verified model must have a non-empty id.")
    if len(ids) != len(set(ids)):
        raise ValueError("Manifest contains duplicate model IDs.")
    for item in models:
        if not item.get("source_url", "").startswith("https://"):
            raise ValueError("Every verified model needs an official HTTPS source_url.")
    for item in media:
        if item.get("model_id") not in set(ids):
            raise ValueError("Media references a model that is not in the verified lineup.")
        if item.get("source") not in ALLOWED_MEDIA_SOURCES:
            raise ValueError("Media source must be an approved official manufacturer source.")
        if not item.get("url", "").startswith("https://") or not item.get("source_url", "").startswith("https://"):
            raise ValueError("Official media requires HTTPS image and source URLs.")
    return payload


def build_plan(payload: dict[str, Any], verified_at: str) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Build the exact model and media changes without opening MongoDB."""
    model_updates = [
        {
            "_id": item["id"],
            "showroom_status": "available",
            "showroom_source_url": item["source_url"],
            "showroom_verified_at": verified_at,
        }
        for item in payload["models"]
    ]
    media_documents = []
    for item in payload.get("media", []):
        media_documents.append({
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
    return model_updates, media_documents


def main() -> int:
    """Run a dry-run by default; --apply performs guarded upserts and updates."""
    parser = argparse.ArgumentParser(description="Refresh official CarWise V2 showroom records.")
    parser.add_argument("--manifest", default=str(MANIFEST_PATH), help="Path relative to backend/.")
    parser.add_argument("--apply", action="store_true", help="Apply changes to carwise_india_v2.")
    args = parser.parse_args()

    try:
        payload = load_manifest(Path(args.manifest))
        verified_at = datetime.now(timezone.utc).isoformat()
        model_updates, media_documents = build_plan(payload, verified_at)
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        print(json.dumps({"status": "invalid", "error": str(exc)}, indent=2))
        return 2

    summary = {
        "status": "valid",
        "mode": "apply" if args.apply else "dry-run",
        "verified_models": len(model_updates),
        "official_media": len(media_documents),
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
        ids = [item["_id"] for item in model_updates]
        existing_count = database["models"].count_documents({"_id": {"$in": ids}})
        if existing_count != len(ids):
            print(json.dumps({
                "status": "blocked",
                "error": "One or more manifest model IDs do not exist in the V2 models collection.",
                "expected": len(ids),
                "found": existing_count,
                "write_performed": False,
            }, indent=2))
            return 2

        # Unverified models remain in the database for history but are hidden by the public API.
        database["models"].update_many({}, {"$set": {"showroom_status": "unverified"}})
        model_result = database["models"].bulk_write([
            UpdateOne({"_id": item["_id"]}, {"$set": {
                "showroom_status": item["showroom_status"],
                "showroom_source_url": item["showroom_source_url"],
                "showroom_verified_at": item["showroom_verified_at"],
            }})
            for item in model_updates
        ], ordered=True)

        media_result = None
        if media_documents:
            media_result = database["media"].bulk_write([
                ReplaceOne({"_id": item["_id"]}, item, upsert=True)
                for item in media_documents
            ], ordered=True)

        summary.update({
            "status": "written",
            "write_performed": True,
            "models_marked_unverified": database["models"].count_documents({"showroom_status": "unverified"}),
            "models_marked_available": model_result.modified_count + model_result.matched_count,
            "official_media_upserted": (media_result.upserted_count + media_result.modified_count) if media_result else 0,
        })
        print(json.dumps(summary, indent=2))
        return 0
    except PyMongoError as exc:
        print(json.dumps({"status": "error", "error": str(exc), "write_performed": "partial writes may have occurred"}, indent=2))
        return 1
    finally:
        client.close()


if __name__ == "__main__":
    raise SystemExit(main())
