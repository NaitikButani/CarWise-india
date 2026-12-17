"""
PURPOSE: FastAPI composition root; registers middleware and API routers.
ALGORITHM: CORS middleware handles browser-origin checks; routers are grouped under /api/v1.
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import get_settings
from app.core.database import close_database
from app.routers import cars, health
settings = get_settings()
app = FastAPI(title=settings.app_name, version="2.0.0", description="CarWise India vehicle discovery API.")
app.add_middleware(CORSMiddleware, allow_origins=settings.allowed_origins, allow_credentials=True,
                   allow_methods=["GET","POST","PUT","PATCH","DELETE","OPTIONS"], allow_headers=["*"])
app.include_router(health.router, prefix="/api/v1")
app.include_router(cars.router, prefix="/api/v1")
@app.get("/")
def root() -> dict:
 return {"name":settings.app_name,"version":"2.0.0","docs":"/docs"}
@app.on_event("shutdown")
def shutdown_event() -> None:
 close_database()