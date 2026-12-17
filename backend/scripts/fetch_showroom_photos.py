r"""
BATCH SHOWROOM, INTERIOR & DEALERSHIP PHOTO INGESTION SCRIPT
Implements the full pipeline described for Indian cars:
  Master Car List (`/data/india_car_brands.json` + `/data/cars_*.json`)
    -> Python Batch Fetcher (YouTube Data API v3 + Google Places API + Wikimedia Commons)
    -> Writes verified `gallery` arrays into `/data/cars_*.json` (optional `--write-json`)
    -> Upserts metadata into MongoDB `car_showroom_images` collection (`$setOnInsert`
       so admin-deleted thumbnails are never overwritten/restored automatically).

Usage examples (run from `backend/` or workspace root):
  backend\.venv\Scripts\python.exe backend\scripts\fetch_showroom_photos.py --mode wikimedia --write-json
  backend\.venv\Scripts\python.exe backend\scripts\fetch_showroom_photos.py --mode all --limit 40 --city Mumbai
"""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
ROOT_DIR = BACKEND_DIR.parent
DATA_DIR = ROOT_DIR / "data"

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.shared.config import Settings  # noqa: E402
from app.shared.external_apis import (  # noqa: E402
    _make_image_id,
    fetch_google_places_dealership_photos,
    fetch_wikimedia_gallery,
    fetch_youtube_walkaround_photos,
)


def _fetch_for_model(
    brand: str,
    model_doc: dict,
    mode: str,
    city: str,
    use_youtube: bool,
    use_places: bool,
    places_cache: dict[str, list[dict]],
) -> list[dict]:
    """Collect verified exterior, interior, showroom walkaround, and dealership photos for one car model."""
    model_name = str(model_doc.get("name") or "").strip()
    existing_hero = (model_doc.get("image_url") or "").strip()

    gallery: list[dict] = []
    seen_urls: set[str] = set()

    def add_photo(item: dict) -> None:
        url = (item.get("image_url") or "").strip()
        if not url:
            return
        base_url = url.split("?")[0]
        if base_url in seen_urls:
            return
        seen_urls.add(base_url)
        gallery.append(item)

    # Preserve existing verified exterior hero image first so primary card photo never shifts unexpectedly
    if existing_hero:
        add_photo(
            {
                "image_id": _make_image_id(f"hero:{existing_hero.split('?')[0]}"),
                "image_url": existing_hero,
                "category": "exterior",
                "title": f"{brand} {model_name} Exterior",
                "source": "brand_json",
                "verified": True,
            }
        )

    # 1. Free Wikimedia Commons + Wikipedia multi-angle & interior photos
    if mode in ("all", "wikimedia"):
        for item in fetch_wikimedia_gallery(brand, model_name, max_total=8):
            add_photo(item)

    # 2. YouTube Data API v3: "<Brand> <Model> showroom walkaround" & "interior review"
    if mode in ("all", "youtube") and use_youtube:
        for item in fetch_youtube_walkaround_photos(
            brand,
            model_name,
            query_suffix="showroom walkaround",
            category="showroom",
            source="youtube_walkaround",
            max_results=3,
        ):
            add_photo(item)
        for item in fetch_youtube_walkaround_photos(
            brand,
            model_name,
            query_suffix="interior dashboard review",
            category="interior",
            source="youtube_interior",
            max_results=2,
        ):
            add_photo(item)

    # 3. Google Places API (New): "{Brand} showroom {City}" (cached per brand to save API quota)
    if mode in ("all", "places") and use_places:
        brand_key = f"{brand.lower()}::{city.lower()}"
        if brand_key not in places_cache:
            places_cache[brand_key] = fetch_google_places_dealership_photos(brand, city=city, max_photos=2)
        for item in places_cache[brand_key]:
            add_photo(item)

    return gallery


def run_batch(mode: str, limit: int, city: str, write_json: bool, sync_db: bool, workers: int, only_missing: bool = False) -> None:
    cfg = Settings()
    use_youtube = bool(cfg.youtube_api_key.strip())
    use_places = bool(cfg.google_places_api_key.strip())

    print(
        f"[Photo Pipeline] mode={mode} | youtube_key={'SET' if use_youtube else 'MISSING'} "
        f"| places_key={'SET' if use_places else 'MISSING'} | write_json={write_json} | sync_db={sync_db}"
    )

    brands_path = DATA_DIR / "india_car_brands.json"
    brands_data = json.loads(brands_path.read_text(encoding="utf-8-sig"))
    brands = brands_data.get("brands", [])

    # Flatten model tasks from `/data/cars_*.json`
    tasks: list[tuple[Path, dict, int]] = []
    files_data: dict[Path, dict] = {}
    for b in brands:
        bf = DATA_DIR / f"cars_{b['id']}.json"
        if not bf.exists():
            continue
        doc = json.loads(bf.read_text(encoding="utf-8-sig"))
        files_data[bf] = doc
        for idx, m_doc in enumerate(doc.get("models") or []):
            has_gal = len(m_doc.get("galleries") or m_doc.get("gallery") or []) > 0
            if only_missing and has_gal:
                continue
            tasks.append((bf, doc, idx))

    if limit > 0:
        tasks = tasks[:limit]

    places_cache: dict[str, list[dict]] = {}
    all_db_records: list[dict] = []
    updated_models = 0
    total_photos = 0
    interior_models = 0

    def process_one(task: tuple[Path, dict, int]) -> tuple[Path, int, str, str, dict, list[dict]]:
        bf, doc, idx = task
        brand_name = str(doc.get("brand") or "").strip()
        model_doc = doc["models"][idx]
        gallery = _fetch_for_model(
            brand=brand_name,
            model_doc=model_doc,
            mode=mode,
            city=city,
            use_youtube=use_youtube,
            use_places=use_places,
            places_cache=places_cache,
        )
        return bf, idx, brand_name, str(model_doc.get("name") or ""), model_doc, gallery

    # Use sequential execution when Places/YouTube quota is involved, parallel for Wikimedia
    pool_workers = 1 if (use_youtube or use_places) and mode != "wikimedia" else max(1, workers)
    with concurrent.futures.ThreadPoolExecutor(max_workers=pool_workers) as pool:
        for bf, idx, brand_name, model_name, model_doc, gallery in pool.map(process_one, tasks):
            if not gallery:
                continue
            updated_models += 1
            total_photos += len(gallery)
            if any(p.get("category") == "interior" for p in gallery):
                interior_models += 1

            # Merge without dropping any non-wikimedia photos already saved in JSON
            existing_gallery = model_doc.get("galleries") or model_doc.get("gallery") or []
            merged_by_id = {p["image_id"]: p for p in existing_gallery if p.get("image_id")}
            for p in gallery:
                merged_by_id[p["image_id"]] = p
            final_gallery = list(merged_by_id.values())

            model_doc["galleries"] = final_gallery
            if "gallery" in model_doc:
                del model_doc["gallery"]
            if not (model_doc.get("image_url") or "").strip() and final_gallery:
                model_doc["image_url"] = final_gallery[0]["image_url"]

            model_id = str(model_doc.get("id") or f"{brand_name}-{model_name}".lower().replace(" ", "-"))
            for p in final_gallery:
                all_db_records.append(
                    {
                        "image_id": f"{model_id}__{p['image_id']}",
                        "brand": brand_name,
                        "model": model_name,
                        "model_id": model_id,
                        "category": p.get("category", "exterior"),
                        "title": p.get("title", ""),
                        "image_url": p["image_url"],
                        "source": p.get("source", "wikimedia"),
                        "verified": bool(p.get("verified", True)),
                        "deleted": False,
                    }
                )

    if write_json:
        for bf, doc in files_data.items():
            bf.write_text(json.dumps(doc, indent=2, ensure_ascii=False), encoding="utf-8")
        print(f"[JSON Updated] Wrote galleries across {len(files_data)} brand files.")

    if sync_db and all_db_records:
        from pymongo import MongoClient, UpdateOne

        client = MongoClient(cfg.mongodb_uri, serverSelectionTimeoutMS=5000)
        db = client[cfg.mongodb_db_name]
        coll = db["car_showroom_images"]
        coll.create_index("image_id", unique=True)
        ops = [
            UpdateOne({"image_id": rec["image_id"]}, {"$setOnInsert": rec}, upsert=True)
            for rec in all_db_records
        ]
        res = coll.bulk_write(ops, ordered=False)
        print(f"[MongoDB Synced] Upserted {res.upserted_count} new records into `car_showroom_images`.")

    print(
        f"[Done] Processed {len(tasks)} models -> {updated_models} models with galleries "
        f"({total_photos} total photos; {interior_models} models with dedicated interior photos)."
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Batch fetch car showroom, exterior, and interior photos.")
    parser.add_argument("--mode", choices=["all", "wikimedia", "youtube", "places"], default="wikimedia")
    parser.add_argument("--limit", type=int, default=0, help="Max models to process (0 = all)")
    parser.add_argument("--city", type=str, default=Settings().showroom_city)
    parser.add_argument("--write-json", action="store_true", help="Persist `gallery` arrays into /data/cars_*.json")
    parser.add_argument("--sync-db", action="store_true", help="Upsert records into MongoDB `car_showroom_images`")
    parser.add_argument("--workers", type=int, default=2, help="Concurrent workers for Wikimedia fetch (kept low to avoid 429)")
    parser.add_argument("--only-missing", action="store_true", help="Only fetch galleries for models with 0 photos")
    args = parser.parse_args()
    run_batch(args.mode, args.limit, args.city, args.write_json, args.sync_db, args.workers, args.only_missing)
