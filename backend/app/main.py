"""Purpose: Assemble the CarWise FastAPI application and register API routes.
Libraries: FastAPI serves the API; CORSMiddleware permits the local React dev server.
Data flow: browser -> CORS middleware -> versioned routers -> database service.
Customize: register additional routers here and configure allowed origins in backend/.env.
"""
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import get_settings
from app.core.database import close_database_connection
from app.routers import cars, health

settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Release the shared MongoDB client cleanly when the API process stops."""
    yield
    close_database_connection()


app = FastAPI(title=settings.app_name, version="2.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "OPTIONS"],
    allow_headers=["*"],
)
app.include_router(health.router, prefix=settings.api_v1_prefix)
app.include_router(cars.router, prefix=settings.api_v1_prefix)


@app.get("/")
def root() -> dict[str, str]:
    """Provide a simple root response for quick local verification."""
    return {"message": "CarWise India API", "docs": "/docs", "version": "2.0.0"}
