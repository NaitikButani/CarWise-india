"""Purpose: Expose a lightweight service and MongoDB readiness check.
Libraries: FastAPI creates the HTTP route; database helper safely pings MongoDB.
Algorithm: report service alive independently from database readiness.
Customize: add external dependency checks here as the platform grows.
"""
from fastapi import APIRouter
from app.core.database import check_database_connection

router = APIRouter(tags=["Health"])


@router.get("/health")
def health_check() -> dict[str, object]:
    """Return API status and whether MongoDB is configured and reachable."""
    connected = check_database_connection()
    return {"status": "ok", "database": "connected" if connected else "not_ready"}
