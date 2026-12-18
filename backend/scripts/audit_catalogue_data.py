"""
Read-only audit of CarWise V2 catalogue detail coverage.

Run from backend/: python -m scripts.audit_catalogue_data
This script never modifies MongoDB. It writes a JSON report locally so missing
fields can be researched and imported in reviewable batches.
"""
from __future__ import annotations

import argparse
import json
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from app.core.config import get_settings
from app.core.database import get_client
from scripts.refresh_showroom_catalogue import build_legacy_variant_values

SPEC_FIELDS = (
    "engine_cc", "battery_kwh", "power_ps", "power_bhp", "torque_nm",
    "claimed_mileage_kmpl", "claimed_mileage_km_per_kg", "claimed_range_km",
    "seating_capacity", "boot_space_litres", "ground_clearance_mm",
    "length_mm", "width_mm", "height_mm", "wheelbase_mm", "tyre_size",
)
FEATURE_GROUPS = ("safety", "comfort", "infotainment", "interior", "exterior", "convenience")


def nonempty(value: Any) -> bool:
    return value is not None and value != "" and value != [] and value != {}


def main() -> int:
    parser = argparse.ArgumentParser(description="Audit missing CarWise catalogue details (read-only).")
    parser.add_argument(
        "--output",
        default="reports/catalogue_data_audit.json",
        help="Report path relative to backend/ (default: reports/catalogue_data_audit.json).",
    )
    args = parser.parse_args()

    settings = get_settings()
    if settings.mongodb_database != "carwise_india_v2":
        print(json.dumps({
            "status": "blocked",
            "error": "Expected MONGODB_DATABASE=carwise_india_v2. No database access performed.",
        }, indent=2))
        return 2

    client = get_client()
    if client is None:
        print(json.dumps({"status": "blocked", "error": "MongoDB is not configured."}, indent=2))
        return 2

    try:
        client.admin.command("ping")
        db = client["carwise_india_v2"]
        models = {str(row["_id"]): row for row in db["models"].find({})}
        variants = list(db["variants"].find({}))
        rows: list[dict[str, Any]] = []
        spec_missing = Counter()
        feature_missing = Counter()

        for variant in variants:
            variant_id = str(variant.get("_id") or variant.get("variant_id") or "")
            model_id = str(variant.get("model_id") or "")
            model = models.get(model_id, {})
            spec_doc = db["specifications"].find_one({"variant_id": variant_id}) or {}
            feature_doc = db["features"].find_one({"variant_id": variant_id}) or {}
            price_doc = db["prices"].find_one({"variant_id": variant_id, "price_type": "ex_showroom"}) or {}
            legacy = db["legacy_variants"].find_one({
                "$or": [{"variant_id": variant_id}, {"_id": variant_id}]
            }) or {}
            legacy_document = legacy.get("document") or legacy.get("data") or legacy.get("raw") or legacy
            legacy_specs, legacy_features = build_legacy_variant_values(legacy_document) if isinstance(legacy_document, dict) else ({}, {})

            current_specs = spec_doc.get("values") or {}
            merged_specs = {**legacy_specs, **current_specs}
            current_features = feature_doc.get("groups") or {}
            merged_features = {**legacy_features, **current_features}

            missing_specs = [key for key in SPEC_FIELDS if not nonempty(merged_specs.get(key))]
            missing_groups = [key for key in FEATURE_GROUPS if not nonempty(merged_features.get(key))]
            for key in missing_specs:
                spec_missing[key] += 1
            for key in missing_groups:
                feature_missing[key] += 1

            price = price_doc.get("amount", variant.get("price"))
            rows.append({
                "model_id": model_id,
                "brand": model.get("brand_name") or model.get("brand") or variant.get("brand_name"),
                "model": model.get("name") or model.get("model_name"),
                "variant_id": variant_id,
                "variant": variant.get("name") or variant.get("variant_name"),
                "fuel_type": variant.get("fuel_type"),
                "transmission": variant.get("transmission"),
                "showroom_status": model.get("showroom_status"),
                "variant_verification_status": variant.get("variant_verification_status", "unverified"),
                "specification_source_status": spec_doc.get("source_status", "verified" if spec_doc.get("verified_at") else "missing_or_legacy"),
                "feature_source_status": feature_doc.get("source_status", "verified" if feature_doc.get("verified_at") else "missing_or_legacy"),
                "missing_specifications": missing_specs,
                "missing_feature_groups": missing_groups,
                "specifications_present": sorted(key for key, value in merged_specs.items() if nonempty(value)),
                "feature_groups_present": sorted(key for key, value in merged_features.items() if nonempty(value)),
                "price_present": nonempty(price),
                "price_verified": bool(price_doc.get("verified_at")),
                "source_url": spec_doc.get("source_url") or feature_doc.get("source_url") or variant.get("source_url"),
            })

        rows.sort(key=lambda item: (item.get("brand") or "", item.get("model") or "", item.get("variant") or ""))
        available_models = sum(1 for model in models.values() if model.get("showroom_status") == "available")
        summary = {
            "status": "complete",
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "database": "carwise_india_v2",
            "models_total": len(models),
            "models_available": available_models,
            "variants_total": len(rows),
            "variants_verified": sum(1 for row in rows if row["variant_verification_status"] == "verified"),
            "variants_with_price": sum(1 for row in rows if row["price_present"]),
            "variants_with_verified_price": sum(1 for row in rows if row["price_verified"]),
            "variants_missing_any_specification": sum(1 for row in rows if row["missing_specifications"]),
            "variants_missing_any_feature_group": sum(1 for row in rows if row["missing_feature_groups"]),
            "missing_specification_field_counts": dict(spec_missing),
            "missing_feature_group_counts": dict(feature_missing),
            "records": rows,
        }

        output = Path(args.output)
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")
        print(json.dumps({key: value for key, value in summary.items() if key != "records"}, indent=2))
        print(f"Detailed report: {output.resolve()}")
        return 0
    except Exception as exc:
        print(json.dumps({
            "status": "error",
            "error": str(exc),
            "write_performed": False,
        }, indent=2))
        return 1
    finally:
        client.close()


if __name__ == "__main__":
    raise SystemExit(main())
