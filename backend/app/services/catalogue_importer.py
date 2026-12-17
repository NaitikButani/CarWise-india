"""Purpose: Validate and normalize the original CarWise JSON catalogue for V2.
Libraries: Python standard library (json, zipfile, hashlib, dataclasses, typing).
Algorithms: Stable source IDs, relationship validation, deterministic media IDs, and
    idempotent upserts performed by the CLI; no delete/drop operation is defined here.
Data flow: Original ZIP -> parsed source records -> validation -> normalized collections.
Customize: Update COLLECTION_NAMES and builders when the V2 schema changes.
"""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from hashlib import sha256
from pathlib import PurePosixPath
from typing import Any
from zipfile import ZipFile

COLLECTION_NAMES = (
    "brands", "models", "variants", "colours", "specifications", "features",
    "media", "prices", "sources", "legacy_brands", "legacy_models",
    "legacy_variants", "legacy_colours",
)


@dataclass
class CatalogueBundle:
    """Validated documents grouped by destination collection."""
    documents: dict[str, list[dict[str, Any]]] = field(
        default_factory=lambda: {name: [] for name in COLLECTION_NAMES}
    )
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    source_files: list[str] = field(default_factory=list)

    @property
    def counts(self) -> dict[str, int]:
        """Return normalized and archive record counts."""
        return {name: len(rows) for name, rows in self.documents.items()}

    @property
    def valid(self) -> bool:
        """Only structurally valid bundles may be written."""
        return not self.errors


def _read_json(archive: ZipFile, member: str) -> dict[str, Any]:
    """Read one JSON object from the supplied ZIP."""
    value = json.loads(archive.read(member).decode("utf-8-sig"))
    if not isinstance(value, dict):
        raise ValueError(f"Expected JSON object in {member}")
    return value


def _meta(source_file: str, source_id: str) -> dict[str, str]:
    """Keep source provenance alongside every imported document."""
    return {"source_file": source_file, "source_id": source_id, "source_version": "phase1-json"}


def _source_id(url: str) -> str:
    """Use a deterministic hash for a source URL."""
    return sha256(url.strip().encode("utf-8")).hexdigest()[:24]


def load_catalogue_zip(zip_path: str) -> CatalogueBundle:
    """Parse and validate the ZIP without opening a database connection."""
    result = CatalogueBundle()
    try:
        archive = ZipFile(zip_path)
    except (OSError, ValueError) as exc:
        result.errors.append(f"Cannot open source ZIP: {exc}")
        return result

    with archive:
        members = archive.namelist()
        brand_paths = [p for p in members if p.endswith("/data/india_car_brands.json") or p == "data/india_car_brands.json"]
        if len(brand_paths) != 1:
            result.errors.append(f"Expected exactly one data/india_car_brands.json; found {len(brand_paths)}")
            return result

        brand_path = brand_paths[0]
        result.source_files.append(brand_path)
        try:
            payload = _read_json(archive, brand_path)
        except Exception as exc:
            result.errors.append(str(exc))
            return result

        brands = payload.get("brands")
        if not isinstance(brands, list):
            result.errors.append("Brand JSON must contain a brands array")
            return result

        seen_brands, seen_models, seen_variants, seen_colours = set(), set(), set(), set()
        expected_variants: set[str] = set()
        colour_links: list[tuple[str, list[str]]] = []
        sources: dict[str, dict[str, Any]] = {}

        for brand in brands:
            brand_id = brand.get("id")
            if not isinstance(brand_id, int) or brand_id in seen_brands:
                result.errors.append(f"Invalid or duplicate brand id: {brand_id}")
                continue
            seen_brands.add(brand_id)
            bid = str(brand_id)
            result.documents["brands"].append({
                "_id": bid, "brand_id": brand_id, **brand,
                "market": payload.get("market", "India"),
                "_source": _meta(brand_path, bid),
            })
            result.documents["legacy_brands"].append({
                "_id": bid, "brand_id": brand_id, "document": brand,
                "_source": _meta(brand_path, bid),
            })

            member = str(PurePosixPath(brand_path).parent / f"cars_{brand_id}.json")
            if member not in members:
                result.errors.append(f"Missing brand catalogue file: {member}")
                continue
            result.source_files.append(member)
            try:
                catalogue = _read_json(archive, member)
            except Exception as exc:
                result.errors.append(str(exc))
                continue
            if catalogue.get("brand_id") != brand_id:
                result.errors.append(f"Brand ID mismatch in {member}")
            models = catalogue.get("models", [])
            if not isinstance(models, list):
                result.errors.append(f"models must be an array in {member}")
                continue

            for model in models:
                mid = model.get("id")
                if not isinstance(mid, str) or not mid or mid in seen_models:
                    result.errors.append(f"Invalid or duplicate model id: {mid}")
                    continue
                seen_models.add(mid)
                variants, colours, gallery = model.get("variants", []), model.get("colours", []), model.get("gallery", [])
                if not all(isinstance(x, list) for x in (variants, colours, gallery)):
                    result.errors.append(f"Invalid variants/colours/gallery array in {mid}")
                    continue

                result.documents["models"].append({
                    "_id": mid, "model_id": mid, "brand_id": brand_id,
                    "name": model.get("name"), "body_type": model.get("body_type"),
                    "status": model.get("status"), "price_min_inr": model.get("price_min"),
                    "price_max_inr": model.get("price_max"), "image_url": model.get("image_url"),
                    "variant_ids": [v.get("variant_id") for v in variants if v.get("variant_id")],
                    "colour_ids": [c.get("colour_id") for c in colours if c.get("colour_id")],
                    "_source": _meta(member, mid),
                })
                result.documents["legacy_models"].append({
                    "_id": mid, "model_id": mid, "brand_id": brand_id,
                    "document": model, "_source": _meta(member, mid),
                })

                for variant in variants:
                    vid = variant.get("variant_id")
                    if not isinstance(vid, str) or not vid or vid in seen_variants:
                        result.errors.append(f"Invalid or duplicate variant id in {mid}: {vid}")
                        continue
                    seen_variants.add(vid)
                    expected_variants.add(vid)
                    result.documents["variants"].append({
                        "_id": vid, "variant_id": vid, "model_id": mid, "brand_id": brand_id,
                        "name": variant.get("variant_name"), "fuel_type": variant.get("fuel_type"),
                        "transmission": variant.get("transmission"), "_source": _meta(member, vid),
                    })
                    result.documents["legacy_variants"].append({
                        "_id": vid, "variant_id": vid, "model_id": mid, "brand_id": brand_id,
                        "document": variant, "_source": _meta(member, vid),
                    })
                    specs, features = variant.get("specs"), variant.get("features")
                    if isinstance(specs, dict) and specs:
                        result.documents["specifications"].append({
                            "_id": vid, "variant_id": vid, "model_id": mid, "brand_id": brand_id,
                            "values": specs, "_source": _meta(member, vid),
                        })
                    if isinstance(features, dict) and features:
                        result.documents["features"].append({
                            "_id": vid, "variant_id": vid, "model_id": mid, "brand_id": brand_id,
                            "groups": features, "_source": _meta(member, vid),
                        })
                    price = variant.get("ex_showroom_price_inr")
                    if price is not None:
                        result.documents["prices"].append({
                            "_id": f"{vid}:ex_showroom", "price_id": f"{vid}:ex_showroom",
                            "variant_id": vid, "model_id": mid, "brand_id": brand_id,
                            "market": "India", "currency": "INR", "price_type": "ex_showroom",
                            "amount": price, "is_estimate": False,
                            "source_url": variant.get("source_url") or None,
                            "_source": _meta(member, vid),
                        })
                    url = (variant.get("source_url") or "").strip()
                    if url:
                        sid = _source_id(url)
                        record = sources.setdefault(sid, {
                            "_id": sid, "source_id": sid, "url": url,
                            "source_type": "manufacturer_or_catalogue",
                            "variant_ids": [], "model_ids": [], "brand_ids": [],
                        })
                        record["variant_ids"].append(vid)
                        record["model_ids"].append(mid)
                        record["brand_ids"].append(brand_id)

                for colour in colours:
                    cid = colour.get("colour_id")
                    if not isinstance(cid, str) or not cid or cid in seen_colours:
                        result.errors.append(f"Invalid or duplicate colour id in {mid}: {cid}")
                        continue
                    seen_colours.add(cid)
                    compatible = colour.get("available_in_variants", [])
                    if not isinstance(compatible, list):
                        result.errors.append(f"Invalid compatible-variant list in {cid}")
                        compatible = []
                    colour_links.append((cid, compatible))
                    result.documents["colours"].append({
                        "_id": cid, "colour_id": cid, "model_id": mid, "brand_id": brand_id,
                        **colour, "_source": _meta(member, cid),
                    })
                    result.documents["legacy_colours"].append({
                        "_id": cid, "colour_id": cid, "model_id": mid, "brand_id": brand_id,
                        "document": colour, "_source": _meta(member, cid),
                    })

                # Scope media identity to its model because source gallery IDs can repeat across models.
                media_items = []
                if model.get("image_url"):
                    media_items.append({
                        "image_id": "primary", "image_url": model["image_url"],
                        "category": "primary", "title": model.get("name"),
                        "source": "model_image", "verified": None,
                    })
                media_items.extend(gallery)
                for index, media in enumerate(media_items):
                    url = media.get("image_url") if isinstance(media, dict) else None
                    if not url:
                        result.warnings.append(f"Model {mid} has a gallery item without image_url")
                        continue
                    image_id = str(media.get("image_id") or f"gallery-{index}")
                    scoped_id = f"{mid}:{image_id}"
                    result.documents["media"].append({
                        "_id": scoped_id, "media_id": image_id, "model_id": mid,
                        "brand_id": brand_id, "url": url, "category": media.get("category"),
                        "title": media.get("title"), "source": media.get("source"),
                        "verified": media.get("verified"), "_source": _meta(member, scoped_id),
                    })

        result.documents["sources"] = list(sources.values())
        for colour_id, compatible in colour_links:
            unknown = sorted(set(compatible) - expected_variants)
            if unknown:
                result.errors.append(f"Colour {colour_id} references unknown variants: {', '.join(unknown[:5])}")
        media_ids = [doc["_id"] for doc in result.documents["media"]]
        if len(media_ids) != len(set(media_ids)):
            result.errors.append("Duplicate model-scoped media IDs found")
        for source in result.documents["sources"]:
            for key in ("variant_ids", "model_ids", "brand_ids"):
                source[key] = sorted(set(source[key]))

    return result
