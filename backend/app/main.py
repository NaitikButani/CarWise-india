"""
MAIN FASTAPI APPLICATION ENTRYPOINT
Process summary:
1. Load every Indian brand catalog automatically from `/data/india_car_brands.json`
   and `/data/cars_[brand_id].json` and sync into MongoDB Atlas.
2. Enable CORS so the React + Vite frontend can call the API smoothly.
3. Mount each section's router independently inside `app/sections/`.
"""

import threading
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.shared.config import settings
from app.shared.db import car_repo
from app.sections.car_comparison.router import router as comparison_router
from app.sections.car_details.router import router as details_router
from app.sections.tco_calculator.router import router as tco_router
from app.sections.petrol_vs_ev.router import router as ev_router
from app.sections.admin.router import router as admin_router
from app.sections.global_directory.router import router as global_directory_router
from app.sections.showroom_photos.router import router as showroom_photos_router
from app.sections.price_updates.router import router as price_updates_router
from app.sections.fuel_prices.router import router as fuel_prices_router


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Startup hook: connect & seed MongoDB Atlas in background so port binds immediately."""
    threading.Thread(target=car_repo.connect_and_seed, daemon=True).start()
    yield


app = FastAPI(
    title="CarWise India API",
    description="Indian car comparison, specifications, colours, 10-year TCO, and Petrol vs EV API.",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount each website section router
app.include_router(comparison_router)
app.include_router(details_router)
app.include_router(tco_router)
app.include_router(ev_router)
app.include_router(admin_router)
app.include_router(global_directory_router)
app.include_router(showroom_photos_router)
app.include_router(price_updates_router)
app.include_router(fuel_prices_router)


@app.get("/api/health")
def health_check() -> dict:
    """Quick health check; if DB is disconnected, re-try with latest .env automatically."""
    if not car_repo.is_connected:
        car_repo.connect_and_seed()
    cars = car_repo.get_all_cars()
    return {
        "status": "ok",
        "db_connected": car_repo.is_connected,
        "db_error": car_repo.last_error,
        "car_count": len(cars),
    }
