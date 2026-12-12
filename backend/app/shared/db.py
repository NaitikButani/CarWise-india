"""
MONGODB REPOSITORY, AUTO-SEEDER & ADMIN CRUD LAYER
Connects to MongoDB Atlas / local MongoDB using PyMongo.
- Upserts Indian + Global converted cars cleanly on startup using a single bulk_write.
- Stores configurable USD -> INR exchange rate in MongoDB `settings` collection.
- Provides Admin CRUD (`upsert_car`, `delete_car`) and external photo sync.
"""

import threading
from typing import Optional
from pymongo import MongoClient, UpdateOne

from app.shared.config import Settings
from app.shared.brand_loader import load_all_brand_cars
from app.shared.external_apis import (
    fetch_autodev_listings,
    fetch_carsxe_images,
    fetch_wikipedia_car_image,
)
from app.shared.models import Car


class CarRepository:
    """Abstraction over MongoDB `cars` & `settings` collections with offline fallback."""

    def __init__(self) -> None:
        self._client: Optional[MongoClient] = None
        self._db_connected: bool = False
        self._last_error: Optional[str] = None
        self._connect_lock = threading.Lock()
        self._usd_to_inr_rate: float = Settings().usd_to_inr_rate
        self._fallback_cars: list[Car] = load_all_brand_cars()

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
        """Upsert every `/data/cars_*.json` variant and remove stale legacy stubs."""
        cars = brand_cars if brand_cars is not None else load_all_brand_cars()
        self._fallback_cars = cars
        valid_ids = [c.id for c in cars]
        if not (self._db_connected and self._client is not None):
            return {"synced_count": len(cars), "removed_stale": 0}

        collection = self._client[Settings().mongodb_db_name]["cars"]
        operations = [
            UpdateOne({"id": car.id}, {"$set": car.model_dump()}, upsert=True)
            for car in cars
        ]
        if operations:
            collection.bulk_write(operations, ordered=False)

        del_res = collection.delete_many(
            {
                "id": {"$nin": valid_ids},
                "photo_source": {"$ne": "admin"},
            }
        )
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

    def get_all_cars(self) -> list[Car]:
        if self._db_connected and self._client is not None:
            collection = self._client[Settings().mongodb_db_name]["cars"]
            docs = list(collection.find({}, {"_id": 0}))
            return [Car(**doc) for doc in docs]
        return list(self._fallback_cars)

    def get_car_by_id(self, car_id: str) -> Optional[Car]:
        if self._db_connected and self._client is not None:
            collection = self._client[Settings().mongodb_db_name]["cars"]
            doc = collection.find_one({"id": car_id}, {"_id": 0})
            return Car(**doc) if doc else None
        return next((car for car in self._fallback_cars if car.id == car_id), None)

    def get_cars_by_ids(self, car_ids: list[str]) -> list[Car]:
        cars_by_id = {car.id: car for car in self.get_all_cars() if car.id in car_ids}
        return [cars_by_id[cid] for cid in car_ids if cid in cars_by_id]


car_repo = CarRepository()
