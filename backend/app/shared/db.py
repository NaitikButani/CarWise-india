"""
MONGODB REPOSITORY, AUTO-SEEDER & ADMIN CRUD LAYER
Connects to MongoDB Atlas / local MongoDB using PyMongo.
- Upserts Indian + Global converted cars cleanly on startup using a single bulk_write.
- Stores configurable USD -> INR exchange rate in MongoDB `settings` collection.
- Provides Admin CRUD (`upsert_car`, `delete_car`) and external photo sync.
"""

from datetime import datetime, timedelta, timezone
import threading
from typing import Optional
from pymongo import MongoClient, UpdateOne

from app.shared.config import Settings
from app.shared.brand_loader import (
    load_all_brand_cars,
    load_upcoming_launches,
    load_verification_logs,
)
from app.shared.external_apis import (
    _make_image_id,
    fetch_autodev_listings,
    fetch_carsxe_images,
    fetch_google_places_dealership_photos,
    fetch_wikimedia_gallery,
    fetch_wikipedia_car_image,
    fetch_youtube_walkaround_photos,
)
from app.sections.fuel_prices.provider import INDIA_CITY_DEFAULTS, LicensedFuelApiProvider
from app.shared.models import (
    Car,
    CityOnRoadPriceRow,
    FuelPriceRecord,
    GalleryPhoto,
    PriceHistoryRecord,
    PriceReviewItem,
    PriceUnmatchedRecord,
    PriceUpdateRunLog,
    ShowroomImageRecord,
    UpcomingLaunchRecord,
    VerificationLogRecord,
)


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


class CarRepository:
    """
    Abstraction over MongoDB collections (`cars`, `car_live_prices`, `price_history`,
    `price_review_queue`, `price_unmatched`, `price_update_runs`, `fuel_prices`,
    `car_showroom_images`, `settings`) with full offline fallback.
    """

    def __init__(self) -> None:
        self._client: Optional[MongoClient] = None
        self._db_connected: bool = False
        self._last_error: Optional[str] = None
        self._connect_lock = threading.Lock()
        self._usd_to_inr_rate: float = Settings().usd_to_inr_rate
        self._fallback_cars: list[Car] = load_all_brand_cars()
        self._fallback_showroom_images: list[ShowroomImageRecord] = self._build_seed_showroom_images(
            self._fallback_cars
        )
        self._fallback_upcoming: list[UpcomingLaunchRecord] = load_upcoming_launches()
        self._fallback_verification_logs: list[VerificationLogRecord] = load_verification_logs()
        # Offline fallback stores for Price History, Safety Review Queue, Unmatched, Runs & Fuel Prices
        self._fallback_live_prices: dict[str, dict] = {}
        self._fallback_price_history: list[PriceHistoryRecord] = []
        self._fallback_review_queue: list[PriceReviewItem] = []
        self._fallback_unmatched: list[PriceUnmatchedRecord] = []
        self._fallback_runs: list[PriceUpdateRunLog] = []
        now_iso = _utc_now_iso()
        self._fallback_fuel_prices: dict[str, FuelPriceRecord] = {
            city: FuelPriceRecord(
                city=city,
                rto_multiplier=vals["rto_multiplier"],
                petrol_inr=vals["petrol_inr"],
                diesel_inr=vals["diesel_inr"],
                cng_inr=vals["cng_inr"],
                electricity_inr=vals["electricity_inr"],
                source="manual_fallback",
                updated_at=now_iso,
            )
            for city, vals in INDIA_CITY_DEFAULTS.items()
        }

    @staticmethod
    def _model_key(brand: str, model: str, model_id: Optional[str] = None) -> str:
        """Consistent lookup key linking variants of the same model to shared showroom/interior galleries."""
        if model_id and model_id.strip():
            return model_id.strip().lower()
        return f"{brand.strip().lower()}::{model.strip().lower()}"

    def _build_seed_showroom_images(self, cars: list[Car]) -> list[ShowroomImageRecord]:
        """Extract unique gallery & hero photos per car model so `car_showroom_images` starts populated."""
        records: list[ShowroomImageRecord] = []
        seen_ids: set[str] = set()
        for car in cars:
            m_id = car.model_id or f"{car.brand}-{car.model}".lower().replace(" ", "-")
            photos = list(car.gallery or [])
            if not photos and car.image_url:
                photos = [
                    GalleryPhoto(
                        image_id=_make_image_id(f"hero:{car.image_url.split('?')[0]}"),
                        image_url=car.image_url,
                        category="exterior",
                        title=f"{car.brand} {car.model} Exterior",
                        source=car.photo_source or "brand_json",
                        verified=True,
                    )
                ]
            for photo in photos:
                rec_id = f"{m_id}__{photo.image_id}"
                if rec_id in seen_ids:
                    continue
                seen_ids.add(rec_id)
                records.append(
                    ShowroomImageRecord(
                        image_id=rec_id,
                        brand=car.brand,
                        model=car.model,
                        model_id=m_id,
                        category=photo.category,
                        title=photo.title or f"{car.brand} {car.model}",
                        image_url=photo.image_url,
                        source=photo.source,
                        verified=photo.verified,
                        deleted=False,
                    )
                )
        return records

    def connect_and_seed(self) -> None:
        """
        Connect to MongoDB Atlas (5s timeout), load stored USD->INR rate, and sync
        all structured `/data/cars_<brand_id>.json` models & variants cleanly.
        """
        with self._connect_lock:
            if self._db_connected:
                return
            try:
                fresh_settings = Settings()
                client = MongoClient(fresh_settings.mongodb_uri, serverSelectionTimeoutMS=5000)
                client.admin.command("ping")
                self._client = client
                self._db_connected = True
                self._last_error = None

                db = self._client[fresh_settings.mongodb_db_name]
                settings_doc = db["settings"].find_one({"key": "global"}, {"_id": 0})
                if settings_doc and settings_doc.get("usd_to_inr_rate"):
                    self._usd_to_inr_rate = float(settings_doc["usd_to_inr_rate"])
                else:
                    db["settings"].update_one(
                        {"key": "global"},
                        {"$set": {"key": "global", "usd_to_inr_rate": self._usd_to_inr_rate}},
                        upsert=True,
                    )

                collection = db["cars"]
                collection.create_index("id", unique=True)

                brand_cars = load_all_brand_cars()
                self._fallback_cars = brand_cars
                self.sync_brand_json_cars(brand_cars)
            except Exception as exc:
                self._client = None
                self._db_connected = False
                self._last_error = f"{type(exc).__name__}: {exc}"
                print(f"[MongoDB connection warning] {self._last_error}")

    def sync_brand_json_cars(self, brand_cars: Optional[list[Car]] = None) -> dict:
        """
        Upsert every `/data/cars_*.json` variant while preserving any newer automated
        or admin-approved live prices from `car_live_prices`, and seed `car_showroom_images`
        plus city `fuel_prices` cleanly.
        """
        cars = brand_cars if brand_cars is not None else load_all_brand_cars()
        self._fallback_cars = cars
        valid_ids = [c.id for c in cars]
        if not (self._db_connected and self._client is not None):
            return {"synced_count": len(cars), "removed_stale": 0}

        db = self._client[Settings().mongodb_db_name]
        collection = db["cars"]

        # Preserve previously updated live prices so server restarts never revert prices to old JSON
        live_coll = db["car_live_prices"]
        live_coll.create_index("variant_id", unique=True)
        live_map = {
            doc["variant_id"]: doc
            for doc in live_coll.find({}, {"_id": 0})
            if doc.get("variant_id")
        }
        for car in cars:
            override = live_map.get(car.id)
            if override and override.get("ex_showroom_inr"):
                ex_inr = int(override["ex_showroom_inr"])
                car.ex_showroom_inr = ex_inr
                car.on_road_estimate_inr = int(override.get("on_road_estimate_inr") or round(ex_inr * 1.15))
                car.annual_insurance_inr = int(override.get("annual_insurance_inr") or round(ex_inr * 0.022))
                car.price_updated_at = override.get("price_updated_at")
                car.price_source = override.get("price_source")

        self._recompute_model_price_bounds(cars)

        operations = [
            UpdateOne({"id": car.id}, {"$set": car.model_dump()}, upsert=True)
            for car in cars
        ]
        if operations:
            collection.bulk_write(operations, ordered=False)

        del_res = collection.delete_many({"id": {"$nin": valid_ids}})

        # Sync Flowchart `upcoming_launches` & `data_verification_logs` collections
        upcoming_items = load_upcoming_launches()
        self._fallback_upcoming = upcoming_items
        db["upcoming_launches"].create_index("launch_id", unique=True)
        valid_launch_ids = [u.launch_id for u in upcoming_items]
        if upcoming_items:
            db["upcoming_launches"].bulk_write(
                [UpdateOne({"launch_id": u.launch_id}, {"$set": u.model_dump()}, upsert=True) for u in upcoming_items],
                ordered=False,
            )
        db["upcoming_launches"].delete_many({"launch_id": {"$nin": valid_launch_ids}})

        verif_logs = load_verification_logs()
        self._fallback_verification_logs = verif_logs
        db["data_verification_logs"].create_index("log_id", unique=True)
        valid_log_ids = [v.log_id for v in verif_logs]
        if verif_logs:
            db["data_verification_logs"].bulk_write(
                [UpdateOne({"log_id": v.log_id}, {"$set": v.model_dump()}, upsert=True) for v in verif_logs],
                ordered=False,
            )
        db["data_verification_logs"].delete_many({"log_id": {"$nin": valid_log_ids}})

        # Ensure indexes exist on price tracking & fuel collections
        db["price_history"].create_index("variant_id")
        db["price_history"].create_index("changed_at")
        db["price_review_queue"].create_index("review_id", unique=True)
        db["price_update_runs"].create_index("ran_at")
        db["fuel_prices"].create_index("city", unique=True)

        # Seed default city fuel prices only if missing (`$setOnInsert`)
        fuel_ops = [
            UpdateOne({"city": rec.city}, {"$setOnInsert": rec.model_dump()}, upsert=True)
            for rec in self._fallback_fuel_prices.values()
        ]
        if fuel_ops:
            db["fuel_prices"].bulk_write(fuel_ops, ordered=False)

        # Also seed `car_showroom_images` using $setOnInsert so admin deletions/verifications persist
        showroom_coll = db["car_showroom_images"]
        showroom_coll.create_index("image_id", unique=True)
        showroom_coll.create_index("model_id")
        seed_records = self._build_seed_showroom_images(cars)
        self._fallback_showroom_images = seed_records
        if seed_records:
            showroom_ops = [
                UpdateOne({"image_id": rec.image_id}, {"$setOnInsert": rec.model_dump()}, upsert=True)
                for rec in seed_records
            ]
            showroom_coll.bulk_write(showroom_ops, ordered=False)

        return {"synced_count": len(cars), "removed_stale": int(del_res.deleted_count)}

    def get_usd_to_inr_rate(self) -> float:
        return self._usd_to_inr_rate

    def set_usd_to_inr_rate(self, new_rate: float) -> float:
        """
        Update the USD -> INR exchange rate and re-convert all `sold_in_india == False`
        cars that have an `international_price_usd`.
        """
        self._usd_to_inr_rate = float(new_rate)
        if self._db_connected and self._client is not None:
            db = self._client[Settings().mongodb_db_name]
            db["settings"].update_one(
                {"key": "global"},
                {"$set": {"key": "global", "usd_to_inr_rate": self._usd_to_inr_rate}},
                upsert=True,
            )
            global_cars = list(db["cars"].find({"sold_in_india": False}, {"_id": 0}))
            ops = []
            for doc in global_cars:
                usd = doc.get("international_price_usd")
                if usd:
                    ex_inr = int(round(usd * self._usd_to_inr_rate))
                    on_road_inr = int(round(ex_inr * 1.12))
                    ops.append(
                        UpdateOne(
                            {"id": doc["id"]},
                            {"$set": {"ex_showroom_inr": ex_inr, "on_road_estimate_inr": on_road_inr}},
                        )
                    )
            if ops:
                db["cars"].bulk_write(ops, ordered=False)
        else:
            for car in self._fallback_cars:
                if not car.sold_in_india and car.international_price_usd:
                    car.ex_showroom_inr = int(round(car.international_price_usd * self._usd_to_inr_rate))
                    car.on_road_estimate_inr = int(round(car.ex_showroom_inr * 1.12))
        return self._usd_to_inr_rate

    def upsert_car(self, car: Car) -> Car:
        """Admin action: insert a new car/variant or update an existing one by ID."""
        if not car.sold_in_india and car.international_price_usd:
            car.ex_showroom_inr = int(round(car.international_price_usd * self._usd_to_inr_rate))
            car.on_road_estimate_inr = int(round(car.ex_showroom_inr * 1.12))
            car.price_label = "Not sold in India – converted price"
        elif car.sold_in_india:
            car.price_label = "Ex-Showroom (India)"

        doc = car.model_dump()
        if self._db_connected and self._client is not None:
            collection = self._client[Settings().mongodb_db_name]["cars"]
            collection.update_one({"id": car.id}, {"$set": doc}, upsert=True)
        else:
            idx = next((i for i, existing in enumerate(self._fallback_cars) if existing.id == car.id), None)
            if idx is not None:
                self._fallback_cars[idx] = car
            else:
                self._fallback_cars.append(car)
        return car

    def delete_car(self, car_id: str) -> bool:
        """Admin action: delete a car variant from MongoDB (or fallback memory)."""
        if self._db_connected and self._client is not None:
            collection = self._client[Settings().mongodb_db_name]["cars"]
            res = collection.delete_one({"id": car_id})
            return res.deleted_count > 0
        before = len(self._fallback_cars)
        self._fallback_cars = [c for c in self._fallback_cars if c.id != car_id]
        return len(self._fallback_cars) < before

    def sync_real_photos(self, force: bool = False) -> dict:
        """
        Enrich missing car photos via CarsXE / Auto.dev (if API keys are set) or
        free Wikipedia lookup, never reusing photos across unrelated models.
        """
        cars = self.get_all_cars()
        updated_count = 0
        sources_used: dict[str, int] = {}

        for car in cars:
            if not force and car.photo_source not in ("seed", "none"):
                continue

            new_url: Optional[str] = None
            source_name = car.photo_source

            carsxe_urls = fetch_carsxe_images(car.brand, car.model)
            if carsxe_urls:
                new_url = carsxe_urls[0]
                source_name = "carsxe"

            if not new_url:
                autodev_records = fetch_autodev_listings(car.brand, car.model, limit=1)
                if autodev_records:
                    rec = autodev_records[0]
                    retail = rec.get("retailListing") or {}
                    candidate = retail.get("primaryImage") or (rec.get("photoUrls") or [None])[0]
                    if candidate:
                        new_url = candidate
                        source_name = "autodev"

            if not new_url and car.wikipedia_title:
                wiki_url = fetch_wikipedia_car_image(car.wikipedia_title)
                if wiki_url:
                    new_url = wiki_url
                    source_name = "wikimedia"

            if new_url:
                car.image_url = new_url
                car.photo_source = source_name
                updated_count += 1
                sources_used[source_name] = sources_used.get(source_name, 0) + 1

                if self._db_connected and self._client is not None:
                    collection = self._client[Settings().mongodb_db_name]["cars"]
                    collection.update_one(
                        {"id": car.id},
                        {"$set": {"image_url": new_url, "photo_source": source_name}},
                    )
                else:
                    for idx, fallback in enumerate(self._fallback_cars):
                        if fallback.id == car.id:
                            self._fallback_cars[idx] = car
                            break

        return {"updated": updated_count, "sources": sources_used}

    def bulk_insert_if_missing(self, cars: list[Car]) -> int:
        """
        Insert new Car records cleanly without overwriting any existing detailed Indian
        or user-edited models, using one MongoDB bulk_write round-trip.
        """
        if not cars:
            return 0
        if self._db_connected and self._client is not None:
            collection = self._client[Settings().mongodb_db_name]["cars"]
            ops = [
                UpdateOne({"id": c.id}, {"$setOnInsert": c.model_dump()}, upsert=True)
                for c in cars
            ]
            res = collection.bulk_write(ops, ordered=False)
            return int(res.upserted_count)
        existing_ids = {c.id for c in self._fallback_cars}
        added = 0
        for c in cars:
            if c.id not in existing_ids:
                self._fallback_cars.append(c)
                existing_ids.add(c.id)
                added += 1
        return added

    def update_car_photo(self, car_id: str, image_url: Optional[str], photo_source: str) -> None:
        """Persist on-demand Wikipedia photo resolution (or mark as checked) in MongoDB."""
        if self._db_connected and self._client is not None:
            collection = self._client[Settings().mongodb_db_name]["cars"]
            collection.update_one(
                {"id": car_id},
                {"$set": {"image_url": image_url, "photo_source": photo_source}},
            )
        else:
            for c in self._fallback_cars:
                if c.id == car_id:
                    c.image_url = image_url
                    c.photo_source = photo_source
                    break

    @property
    def is_connected(self) -> bool:
        return self._db_connected

    @property
    def last_error(self) -> Optional[str]:
        return self._last_error

    def _get_active_galleries_map(self, model_id: Optional[str] = None) -> dict[str, list[GalleryPhoto]]:
        """
        Load verified, non-deleted photos from `car_showroom_images` grouped by model_id.
        Ordering prioritizes `brand_json`/hero exterior first, then `exterior`, `interior`,
        `showroom` (YouTube walkarounds), `dealership` (Google Places), and `details`.
        """
        category_rank = {"exterior": 1, "interior": 2, "showroom": 3, "dealership": 4, "details": 5}
        if self._db_connected and self._client is not None:
            coll = self._client[Settings().mongodb_db_name]["car_showroom_images"]
            query: dict = {"deleted": {"$ne": True}, "verified": {"$ne": False}}
            if model_id:
                query["model_id"] = model_id
            docs = list(coll.find(query, {"_id": 0}))
            records = [ShowroomImageRecord(**d) for d in docs]
        else:
            records = [
                r
                for r in self._fallback_showroom_images
                if not r.deleted and r.verified and (not model_id or r.model_id == model_id)
            ]

        grouped: dict[str, list[tuple[int, GalleryPhoto]]] = {}
        for rec in records:
            m_key = self._model_key(rec.brand, rec.model, rec.model_id)
            rank = 0 if rec.source == "brand_json" else category_rank.get(rec.category, 6)
            grouped.setdefault(m_key, []).append(
                (
                    rank,
                    GalleryPhoto(
                        image_id=rec.image_id,
                        image_url=rec.image_url,
                        category=rec.category,
                        title=rec.title,
                        source=rec.source,
                        verified=rec.verified,
                    ),
                )
            )

        out: dict[str, list[GalleryPhoto]] = {}
        for m_key, items in grouped.items():
            items.sort(key=lambda pair: pair[0])
            out[m_key] = [pair[1] for pair in items]
        return out

    def _attach_gallery(self, car: Car, galleries_map: dict[str, list[GalleryPhoto]]) -> Car:
        """Merge active `car_showroom_images` photos onto a Car without mutating source docs."""
        m_key = self._model_key(car.brand, car.model, car.model_id)
        active = galleries_map.get(m_key)
        if active is not None and len(active) > 0:
            car.gallery = active
            if not car.image_url:
                car.image_url = active[0].image_url
        elif not car.gallery and car.image_url:
            car.gallery = [
                GalleryPhoto(
                    image_id=_make_image_id(f"hero:{car.image_url.split('?')[0]}"),
                    image_url=car.image_url,
                    category="exterior",
                    title=f"{car.brand} {car.model} Exterior",
                    source=car.photo_source or "brand_json",
                    verified=True,
                )
            ]
        return car

    def list_showroom_images(
        self,
        brand: Optional[str] = None,
        model_id: Optional[str] = None,
        source: Optional[str] = None,
        include_deleted: bool = False,
    ) -> list[ShowroomImageRecord]:
        """Return cached showroom/interior/dealership photos for the Admin moderation console."""
        if self._db_connected and self._client is not None:
            coll = self._client[Settings().mongodb_db_name]["car_showroom_images"]
            query: dict = {}
            if not include_deleted:
                query["deleted"] = {"$ne": True}
            if brand and brand != "All":
                query["brand"] = brand
            if model_id:
                query["model_id"] = model_id
            if source and source != "All":
                query["source"] = source
            docs = list(coll.find(query, {"_id": 0}))
            return [ShowroomImageRecord(**d) for d in docs]

        items = self._fallback_showroom_images
        if not include_deleted:
            items = [i for i in items if not i.deleted]
        if brand and brand != "All":
            items = [i for i in items if i.brand.lower() == brand.lower()]
        if model_id:
            items = [i for i in items if i.model_id == model_id]
        if source and source != "All":
            items = [i for i in items if i.source == source]
        return list(items)

    def add_showroom_image(self, record: ShowroomImageRecord) -> ShowroomImageRecord:
        """Admin action: manually attach a showroom/interior photo URL to a car model."""
        if self._db_connected and self._client is not None:
            coll = self._client[Settings().mongodb_db_name]["car_showroom_images"]
            coll.update_one({"image_id": record.image_id}, {"$set": record.model_dump()}, upsert=True)
        else:
            idx = next((i for i, r in enumerate(self._fallback_showroom_images) if r.image_id == record.image_id), None)
            if idx is not None:
                self._fallback_showroom_images[idx] = record
            else:
                self._fallback_showroom_images.append(record)
        return record

    def moderate_showroom_image(
        self,
        image_id: str,
        verified: Optional[bool] = None,
        category: Optional[str] = None,
        deleted: Optional[bool] = None,
    ) -> Optional[ShowroomImageRecord]:
        """Toggle verification status, category, or soft-delete distracting thumbnails."""
        updates: dict = {}
        if verified is not None:
            updates["verified"] = verified
        if category is not None:
            updates["category"] = category
        if deleted is not None:
            updates["deleted"] = deleted

        if self._db_connected and self._client is not None:
            coll = self._client[Settings().mongodb_db_name]["car_showroom_images"]
            if updates:
                coll.update_one({"image_id": image_id}, {"$set": updates})
            doc = coll.find_one({"image_id": image_id}, {"_id": 0})
            return ShowroomImageRecord(**doc) if doc else None

        for rec in self._fallback_showroom_images:
            if rec.image_id == image_id:
                if verified is not None:
                    rec.verified = verified
                if category is not None:
                    rec.category = category  # type: ignore[assignment]
                if deleted is not None:
                    rec.deleted = deleted
                return rec
        return None

    def sync_showroom_pipeline(
        self,
        sources: list[str],
        city: Optional[str] = None,
        limit_models: int = 25,
        brand_filter: Optional[str] = None,
    ) -> dict:
        """
        Run the cached Showroom / Interior / Dealership Photo Pipeline on demand:
        - Queries selected sources (`wikimedia`, `youtube`, `places`)
        - Preserves any `deleted: True` thumbnails moderated out by admin
        - Stores new records in `car_showroom_images`
        """
        cfg = Settings()
        target_city = (city or cfg.showroom_city or "Mumbai").strip()
        youtube_ok = bool(cfg.youtube_api_key.strip())
        places_ok = bool(cfg.google_places_api_key.strip())

        all_cars = self.get_all_cars()
        distinct_models: list[tuple[str, str, str]] = []
        seen_models: set[str] = set()
        for c in all_cars:
            if brand_filter and brand_filter != "All" and c.brand.lower() != brand_filter.lower():
                continue
            m_id = c.model_id or f"{c.brand}-{c.model}".lower().replace(" ", "-")
            if m_id not in seen_models:
                seen_models.add(m_id)
                distinct_models.append((c.brand, c.model, m_id))

        if limit_models > 0:
            distinct_models = distinct_models[:limit_models]

        existing_records = self.list_showroom_images(include_deleted=True)
        suppressed_ids = {r.image_id for r in existing_records if r.deleted}

        new_records: list[ShowroomImageRecord] = []
        places_cache: dict[str, list[dict]] = {}
        sources_counts: dict[str, int] = {}

        for brand_name, model_name, m_id in distinct_models:
            fetched: list[dict] = []
            if "wikimedia" in sources:
                fetched.extend(fetch_wikimedia_gallery(brand_name, model_name, max_total=8))
            if "youtube" in sources and youtube_ok:
                fetched.extend(
                    fetch_youtube_walkaround_photos(
                        brand_name,
                        model_name,
                        query_suffix="showroom walkaround",
                        category="showroom",
                        source="youtube_walkaround",
                        max_results=3,
                    )
                )
                fetched.extend(
                    fetch_youtube_walkaround_photos(
                        brand_name,
                        model_name,
                        query_suffix="interior dashboard review",
                        category="interior",
                        source="youtube_interior",
                        max_results=2,
                    )
                )
            if "places" in sources and places_ok:
                pkey = f"{brand_name.lower()}::{target_city.lower()}"
                if pkey not in places_cache:
                    places_cache[pkey] = fetch_google_places_dealership_photos(
                        brand_name, city=target_city, max_photos=2
                    )
                fetched.extend(places_cache[pkey])

            for item in fetched:
                full_id = f"{m_id}__{item['image_id']}"
                if full_id in suppressed_ids:
                    continue
                rec = ShowroomImageRecord(
                    image_id=full_id,
                    brand=brand_name,
                    model=model_name,
                    model_id=m_id,
                    category=item.get("category", "exterior"),
                    title=item.get("title", f"{brand_name} {model_name}"),
                    image_url=item["image_url"],
                    source=item.get("source", "wikimedia"),
                    verified=True,
                    deleted=False,
                )
                new_records.append(rec)
                sources_counts[rec.source] = sources_counts.get(rec.source, 0) + 1

        inserted_count = 0
        if new_records:
            if self._db_connected and self._client is not None:
                coll = self._client[cfg.mongodb_db_name]["car_showroom_images"]
                ops = [
                    UpdateOne({"image_id": r.image_id}, {"$setOnInsert": r.model_dump()}, upsert=True)
                    for r in new_records
                ]
                res = coll.bulk_write(ops, ordered=False)
                inserted_count = int(res.upserted_count)
            else:
                existing_ids = {r.image_id for r in self._fallback_showroom_images}
                for r in new_records:
                    if r.image_id not in existing_ids:
                        self._fallback_showroom_images.append(r)
                        existing_ids.add(r.image_id)
                        inserted_count += 1

        return {
            "models_processed": len(distinct_models),
            "photos_discovered": len(new_records),
            "photos_inserted": inserted_count,
            "sources_counts": sources_counts,
            "youtube_configured": youtube_ok,
            "places_configured": places_ok,
            "city": target_city,
        }

    # ==========================================================================
    # AUTOMATIC PRICE UPDATES, PRICE HISTORY, SAFETY REVIEW QUEUE & FUEL PRICES
    # ==========================================================================

    @staticmethod
    def _recompute_model_price_bounds(cars: list[Car]) -> None:
        """Recalculate `price_min_inr` and `price_max_inr` across all variants of each model."""
        bounds: dict[str, list[int]] = {}
        for c in cars:
            if c.ex_showroom_inr > 0:
                m_key = CarRepository._model_key(c.brand, c.model, c.model_id)
                bounds.setdefault(m_key, []).append(c.ex_showroom_inr)
        for c in cars:
            m_key = CarRepository._model_key(c.brand, c.model, c.model_id)
            vals = bounds.get(m_key)
            if vals:
                c.price_min_inr = min(vals)
                c.price_max_inr = max(vals)

    def _get_recent_30d_changes_map(self) -> dict[str, PriceHistoryRecord]:
        """Return each variant's most recent price change within the past 30 days."""
        cutoff = (datetime.now(timezone.utc) - timedelta(days=30)).isoformat()
        if self._db_connected and self._client is not None:
            coll = self._client[Settings().mongodb_db_name]["price_history"]
            docs = list(coll.find({"changed_at": {"$gte": cutoff}}, {"_id": 0}).sort("changed_at", -1))
            records = [PriceHistoryRecord(**d) for d in docs]
        else:
            records = sorted(
                [r for r in self._fallback_price_history if r.changed_at >= cutoff],
                key=lambda r: r.changed_at,
                reverse=True,
            )

        out: dict[str, PriceHistoryRecord] = {}
        for rec in records:
            if rec.variant_id not in out:
                out[rec.variant_id] = rec
        return out

    def apply_variant_price_update(
        self,
        variant_id: str,
        new_price_inr: int,
        source: str,
        changed_at: Optional[str] = None,
    ) -> Optional[PriceHistoryRecord]:
        """
        Update one variant's ex-showroom price safely:
        1. Append immutable entry to `price_history` (never overwrite old prices).
        2. Recalculate `on_road_estimate_inr` and `annual_insurance_inr`.
        3. Persist in `car_live_prices` + `cars` and recalculate model `price_min` / `price_max`.
        """
        car = self.get_car_by_id(variant_id)
        if not car or new_price_inr <= 0:
            return None

        old_price = int(car.ex_showroom_inr)
        new_price = int(new_price_inr)
        ts = changed_at or _utc_now_iso()
        change_amount = new_price - old_price
        change_pct = round(((change_amount / old_price) * 100.0), 2) if old_price > 0 else 0.0

        history_rec = PriceHistoryRecord(
            history_id=_make_image_id(f"hist:{variant_id}:{ts}:{new_price}"),
            variant_id=car.id,
            model_id=car.model_id,
            brand=car.brand,
            model=car.model,
            variant_name=car.variant,
            old_price=old_price,
            new_price=new_price,
            change_amount=change_amount,
            change_percent=change_pct,
            changed_at=ts,
            source=source,
        )

        new_on_road = int(round(new_price * 1.15))
        new_ins = int(round(new_price * 0.022))

        if self._db_connected and self._client is not None:
            db = self._client[Settings().mongodb_db_name]
            db["price_history"].insert_one(history_rec.model_dump())
            live_payload = {
                "variant_id": car.id,
                "model_id": car.model_id,
                "ex_showroom_inr": new_price,
                "on_road_estimate_inr": new_on_road,
                "annual_insurance_inr": new_ins,
                "price_updated_at": ts,
                "price_source": source,
            }
            db["car_live_prices"].update_one({"variant_id": car.id}, {"$set": live_payload}, upsert=True)
            db["cars"].update_one(
                {"id": car.id},
                {
                    "$set": {
                        "ex_showroom_inr": new_price,
                        "on_road_estimate_inr": new_on_road,
                        "annual_insurance_inr": new_ins,
                        "price_updated_at": ts,
                        "price_source": source,
                    }
                },
            )
            sibling_docs = list(
                db["cars"].find(
                    {"brand": car.brand, "model": car.model},
                    {"_id": 0, "id": 1, "ex_showroom_inr": 1},
                )
            )
            prices = [int(d["ex_showroom_inr"]) for d in sibling_docs if d.get("ex_showroom_inr", 0) > 0]
            if prices:
                db["cars"].update_many(
                    {"brand": car.brand, "model": car.model},
                    {"$set": {"price_min_inr": min(prices), "price_max_inr": max(prices)}},
                )
        else:
            self._fallback_price_history.append(history_rec)
            self._fallback_live_prices[car.id] = {
                "ex_showroom_inr": new_price,
                "on_road_estimate_inr": new_on_road,
                "annual_insurance_inr": new_ins,
                "price_updated_at": ts,
                "price_source": source,
            }
            for item in self._fallback_cars:
                if item.id == car.id:
                    item.ex_showroom_inr = new_price
                    item.on_road_estimate_inr = new_on_road
                    item.annual_insurance_inr = new_ins
                    item.price_updated_at = ts
                    item.price_source = source
            self._recompute_model_price_bounds(self._fallback_cars)

        return history_rec

    def get_price_history(self, variant_id: str) -> list[PriceHistoryRecord]:
        """Return chronological price change history for one variant."""
        if self._db_connected and self._client is not None:
            coll = self._client[Settings().mongodb_db_name]["price_history"]
            docs = list(coll.find({"variant_id": variant_id}, {"_id": 0}).sort("changed_at", 1))
            return [PriceHistoryRecord(**d) for d in docs]
        return sorted(
            [r for r in self._fallback_price_history if r.variant_id == variant_id],
            key=lambda r: r.changed_at,
        )

    def record_price_run(
        self,
        run_log: PriceUpdateRunLog,
        review_items: list[PriceReviewItem],
        unmatched_items: list[PriceUnmatchedRecord],
    ) -> None:
        """Persist run summary, pending review items (>15% / invalid), and unmatched cars."""
        if self._db_connected and self._client is not None:
            db = self._client[Settings().mongodb_db_name]
            db["price_update_runs"].insert_one(run_log.model_dump())
            if review_items:
                ops = [
                    UpdateOne({"review_id": r.review_id}, {"$set": r.model_dump()}, upsert=True)
                    for r in review_items
                ]
                db["price_review_queue"].bulk_write(ops, ordered=False)
            if unmatched_items:
                db["price_unmatched"].insert_many([u.model_dump() for u in unmatched_items])
        else:
            self._fallback_runs.insert(0, run_log)
            existing_rev_ids = {r.review_id for r in self._fallback_review_queue}
            for rev in review_items:
                if rev.review_id not in existing_rev_ids:
                    self._fallback_review_queue.insert(0, rev)
            self._fallback_unmatched = unmatched_items + self._fallback_unmatched

    def get_price_admin_dashboard(self) -> dict:
        """Load pending review items, unmatched cars, run logs, and recent price history."""
        if self._db_connected and self._client is not None:
            db = self._client[Settings().mongodb_db_name]
            runs = [
                PriceUpdateRunLog(**d)
                for d in db["price_update_runs"].find({}, {"_id": 0}).sort("ran_at", -1).limit(15)
            ]
            pending = [
                PriceReviewItem(**d)
                for d in db["price_review_queue"].find({"status": "pending"}, {"_id": 0}).sort("fetched_at", -1)
            ]
            unmatched = [
                PriceUnmatchedRecord(**d)
                for d in db["price_unmatched"].find({}, {"_id": 0}).sort("fetched_at", -1).limit(50)
            ]
            history = [
                PriceHistoryRecord(**d)
                for d in db["price_history"].find({}, {"_id": 0}).sort("changed_at", -1).limit(50)
            ]
        else:
            runs = self._fallback_runs[:15]
            pending = [r for r in self._fallback_review_queue if r.status == "pending"]
            unmatched = self._fallback_unmatched[:50]
            history = sorted(self._fallback_price_history, key=lambda h: h.changed_at, reverse=True)[:50]

        return {
            "last_run": runs[0] if runs else None,
            "runs": runs,
            "pending_reviews": pending,
            "unmatched": unmatched,
            "history": history,
        }

    def resolve_review_item(self, review_id: str, approve: bool) -> Optional[PriceReviewItem]:
        """Admin action: Approve (>15% change gets applied & logged) or Reject (keep old price)."""
        item: Optional[PriceReviewItem] = None
        if self._db_connected and self._client is not None:
            coll = self._client[Settings().mongodb_db_name]["price_review_queue"]
            doc = coll.find_one({"review_id": review_id}, {"_id": 0})
            if doc:
                item = PriceReviewItem(**doc)
        else:
            item = next((r for r in self._fallback_review_queue if r.review_id == review_id), None)

        if not item:
            return None

        if approve:
            if not item.proposed_price or item.proposed_price <= 0:
                raise ValueError("Cannot approve a zero, negative, or null price.")
            self.apply_variant_price_update(
                variant_id=item.variant_id,
                new_price_inr=int(round(item.proposed_price)),
                source=f"{item.source} (approved)",
            )
            item.status = "approved"
        else:
            item.status = "rejected"
        item.resolved_at = _utc_now_iso()

        if self._db_connected and self._client is not None:
            coll = self._client[Settings().mongodb_db_name]["price_review_queue"]
            coll.update_one(
                {"review_id": review_id},
                {"$set": {"status": item.status, "resolved_at": item.resolved_at}},
            )
        return item

    def get_upcoming_launches(self) -> list[UpcomingLaunchRecord]:
        """Return the separated Upcoming Launches watchlist (`confirmed` vs `reported`)."""
        if self._db_connected and self._client is not None:
            docs = list(self._client[Settings().mongodb_db_name]["upcoming_launches"].find({}, {"_id": 0}))
            if docs:
                return [UpcomingLaunchRecord(**d) for d in docs]
        return list(self._fallback_upcoming)

    def get_verification_logs(
        self, brand: Optional[str] = None, model_id: Optional[str] = None
    ) -> list[VerificationLogRecord]:
        """Return `data_verification_logs` records (optionally filtered by brand or model_id)."""
        if self._db_connected and self._client is not None:
            query: dict = {}
            if brand:
                query["brand"] = brand
            if model_id:
                query["model_id"] = model_id
            docs = list(self._client[Settings().mongodb_db_name]["data_verification_logs"].find(query, {"_id": 0}))
            if docs or query:
                return [VerificationLogRecord(**d) for d in docs]
        items = self._fallback_verification_logs
        if brand:
            items = [i for i in items if i.brand.lower() == brand.lower()]
        if model_id:
            items = [i for i in items if i.model_id == model_id]
        return list(items)

    def get_city_on_road_prices(self, car: Car) -> list[CityOnRoadPriceRow]:
        """
        Compute city-by-city estimated on-road breakdown (`city_on_road_prices` flowchart block)
        separating Ex-Showroom, approx. RTO Road Tax, and Insurance. Returns TBA if unpriced.
        """
        ex_inr = int(car.ex_showroom_inr or 0)
        cities = self.get_fuel_prices()
        rows: list[CityOnRoadPriceRow] = []
        for c in cities:
            mult = float(c.rto_multiplier or 1.15)
            rto_pct = round((mult - 1.0) * 100.0, 1)
            if ex_inr <= 0:
                rows.append(
                    CityOnRoadPriceRow(
                        city=c.city,
                        rto_multiplier=mult,
                        rto_percent=rto_pct,
                        price_status="tba_seed",
                    )
                )
            else:
                total = int(round(ex_inr * mult))
                ins = int(round(ex_inr * 0.022))
                rto_tax = max(total - ex_inr - ins, 0)
                rows.append(
                    CityOnRoadPriceRow(
                        city=c.city,
                        rto_multiplier=mult,
                        rto_percent=rto_pct,
                        ex_showroom_inr=ex_inr,
                        rto_road_tax_inr=rto_tax,
                        insurance_inr=ins,
                        total_on_road_inr=total,
                        price_status=car.price_status,
                    )
                )
        return rows

    def get_fuel_prices(self) -> list[FuelPriceRecord]:
        """Return city-wise Petrol, Diesel, CNG, and EV tariff rates."""
        if self._db_connected and self._client is not None:
            docs = list(self._client[Settings().mongodb_db_name]["fuel_prices"].find({}, {"_id": 0}))
            if docs:
                return sorted([FuelPriceRecord(**d) for d in docs], key=lambda f: f.city)
        return sorted(self._fallback_fuel_prices.values(), key=lambda f: f.city)

    def sync_fuel_prices(self, manual_overrides: Optional[dict] = None) -> dict:
        """
        Fetch latest city fuel prices from LicensedFuelApiProvider (or apply manual fallback/override)
        and cache in MongoDB `fuel_prices`. Never blanks out rates if API fails.
        """
        error_msg: Optional[str] = None
        try:
            records = LicensedFuelApiProvider().fetch_city_fuel_prices()
        except Exception as exc:
            error_msg = f"Fuel API error (kept fallback/cached prices): {exc}"
            records = list(self._fallback_fuel_prices.values())

        if manual_overrides and isinstance(manual_overrides, dict):
            city = str(manual_overrides.get("city") or "").strip()
            if city:
                existing = next((r for r in records if r.city.lower() == city.lower()), None)
                now = _utc_now_iso()
                updated_rec = FuelPriceRecord(
                    city=existing.city if existing else city,
                    rto_multiplier=float(manual_overrides.get("rto_multiplier") or (existing.rto_multiplier if existing else 1.15)),
                    petrol_inr=float(manual_overrides.get("petrol_inr") or (existing.petrol_inr if existing else 102.0)),
                    diesel_inr=float(manual_overrides.get("diesel_inr") or (existing.diesel_inr if existing else 90.0)),
                    cng_inr=float(manual_overrides.get("cng_inr") or (existing.cng_inr if existing else 80.0)),
                    electricity_inr=float(manual_overrides.get("electricity_inr") or (existing.electricity_inr if existing else 8.0)),
                    source="admin_manual",
                    updated_at=now,
                )
                records = [r for r in records if r.city.lower() != updated_rec.city.lower()] + [updated_rec]

        if self._db_connected and self._client is not None:
            coll = self._client[Settings().mongodb_db_name]["fuel_prices"]
            ops = [UpdateOne({"city": r.city}, {"$set": r.model_dump()}, upsert=True) for r in records]
            if ops:
                coll.bulk_write(ops, ordered=False)
        else:
            for r in records:
                self._fallback_fuel_prices[r.city] = r

        return {"updated_cities": len(records), "error": error_msg, "fuel_prices": records}

    def get_all_cars(self) -> list[Car]:
        galleries_map = self._get_active_galleries_map()
        recent_changes = self._get_recent_30d_changes_map()
        if self._db_connected and self._client is not None:
            collection = self._client[Settings().mongodb_db_name]["cars"]
            docs = list(collection.find({}, {"_id": 0}))
            cars = [self._attach_gallery(Car(**doc), galleries_map) for doc in docs]
        else:
            cars = [self._attach_gallery(car.model_copy(deep=True), galleries_map) for car in self._fallback_cars]

        self._recompute_model_price_bounds(cars)
        for car in cars:
            rec = recent_changes.get(car.id)
            if rec:
                car.recent_price_change_inr = rec.change_amount
                car.recent_price_change_percent = rec.change_percent
        return cars

    def get_car_by_id(self, car_id: str) -> Optional[Car]:
        all_cars = self.get_all_cars()
        return next((car for car in all_cars if car.id == car_id), None)

    def get_cars_by_ids(self, car_ids: list[str]) -> list[Car]:
        cars_by_id = {car.id: car for car in self.get_all_cars() if car.id in car_ids}
        return [cars_by_id[cid] for cid in car_ids if cid in cars_by_id]


car_repo = CarRepository()
