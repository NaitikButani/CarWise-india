"""
PURPOSE: Liveness/readiness endpoint for deployment diagnostics.
ALGORITHM: Calls MongoDB ping only when configured; reports API status separately from DB status.
"""
from fastapi import APIRouter
from app.core.database import get_database
router = APIRouter(tags=["health"])
@router.get("/health")
def health_check() -> dict:
 database = get_database()
 if database is None: return {"status":"ok","database":"not_configured"}
 try:
  database.command("ping")
  return {"status":"ok","database":"connected"}
 except Exception:
  return {"status":"degraded","database":"unreachable"}