"""Purpose: Run a safe dry-run or explicit V2 catalogue import.
Libraries: argparse/json/os (standard library), PyMongo only for --apply.
Algorithms: Validate first, then chunk deterministic UpdateOne($set, upsert=True) operations.
Data flow: ZIP -> validation report -> optional writes to carwise_india_v2.
Customize: TARGET_DATABASE is intentionally fixed to the approved V2 database.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

from app.core.config import get_settings
from app.services.catalogue_importer import COLLECTION_NAMES, load_catalogue_zip

TARGET_DATABASE = "carwise_india_v2"
DEFAULT_BATCH_SIZE = 250


def build_report(bundle: Any, zip_path: str) -> dict[str, Any]:
    """Build a reviewable report without exposing secrets or opening MongoDB."""
    return {
        "status": "valid" if bundle.valid else "blocked",
        "mode": "dry_run",
        "source_zip": Path(zip_path).name,
        "source_files_read": len(bundle.source_files),
        "source_file_names": bundle.source_files,
        "counts": bundle.counts,
        "errors": bundle.errors,
        "warnings": bundle.warnings,
        "write_performed": False,
    }


def write_bundle(bundle: Any, uri: str, database_name: str, batch_size: int) -> dict[str, int]:
    """Upsert records in the V2 database; this function has no delete/drop operation."""
    from pymongo import MongoClient, UpdateOne

    if database_name != TARGET_DATABASE:
        raise ValueError(f"Refusing to write to database '{database_name}'")
    if not uri.startswith(("mongodb+srv://", "mongodb://")):
        raise ValueError("MONGODB_URI must be a valid MongoDB URI")

    client = MongoClient(uri, serverSelectionTimeoutMS=5000)
    try:
        client.admin.command("ping")
        database = client[database_name]
        written: dict[str, int] = {}
        for name in COLLECTION_NAMES:
            documents = bundle.documents[name]
            if not documents:
                written[name] = 0
                continue
            collection = database[name]
            if name == "brands":
                collection.create_index("brand_id", unique=True)
            elif name == "models":
                collection.create_index("model_id", unique=True)
                collection.create_index("brand_id")
            elif name in ("variants", "legacy_variants"):
                collection.create_index("variant_id", unique=True)
                collection.create_index("model_id")
                collection.create_index("brand_id")
            elif name in ("colours", "legacy_colours"):
                collection.create_index("colour_id", unique=True)
                collection.create_index("model_id")
            elif name in ("specifications", "features"):
                collection.create_index("variant_id", unique=True)
            elif name == "prices":
                collection.create_index("variant_id")
                collection.create_index("price_type")
            elif name == "media":
                collection.create_index("model_id")

            # Manufacturer-verified feature/spec/price records must survive a source ZIP re-import.
            protected_ids: set[Any] = set()
            if name in ("features", "specifications", "prices"):
                protected_ids = {
                    row["_id"] for row in collection.find(
                        {"verified_at": {"$exists": True}}, {"_id": 1}
                    )
                }
            write_documents = [doc for doc in documents if doc["_id"] not in protected_ids]

            for offset in range(0, len(write_documents), batch_size):
                chunk = write_documents[offset:offset + batch_size]
                operations = [
                    UpdateOne(
                        {"_id": doc["_id"]},
                        {"$set": {key: value for key, value in doc.items() if key != "_id"}},
                        upsert=True,
                    )
                    for doc in chunk
                ]
                collection.bulk_write(operations, ordered=False)
            written[name] = len(write_documents)
        return written
    finally:
        client.close()


def main() -> int:
    """Dry-run is the default; MongoDB writes require the explicit --apply flag."""
    parser = argparse.ArgumentParser(description="Validate/import the CarWise India V2 catalogue")
    parser.add_argument("--source-zip", required=True, help="Path to the original CarWise project ZIP")
    parser.add_argument("--apply", action="store_true", help="Write to carwise_india_v2")
    parser.add_argument("--batch-size", type=int, default=DEFAULT_BATCH_SIZE)
    args = parser.parse_args()
    if args.batch_size < 1:
        parser.error("--batch-size must be at least 1")

    bundle = load_catalogue_zip(args.source_zip)
    report = build_report(bundle, args.source_zip)
    if not bundle.valid:
        print(json.dumps(report, indent=2, ensure_ascii=False))
        return 2

    if args.apply:
        # Pydantic Settings loads backend/.env using the same config as FastAPI.
        settings = get_settings()
        uri = settings.mongodb_uri.strip()
        database_name = settings.mongodb_database
        if not uri or not database_name:
            report["status"] = "blocked"
            report["errors"].append("Set MONGODB_URI and MONGODB_DATABASE in backend/.env")
            print(json.dumps(report, indent=2, ensure_ascii=False))
            return 2
        try:
            report["written"] = write_bundle(bundle, uri, database_name, args.batch_size)
        except Exception as exc:
            report["status"] = "write_failed"
            report["errors"].append(f"MongoDB write failed: {type(exc).__name__}: {exc}")
            print(json.dumps(report, indent=2, ensure_ascii=False))
            return 3
        report["mode"] = "apply"
        report["write_performed"] = True
        report["status"] = "written"

    print(json.dumps(report, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
