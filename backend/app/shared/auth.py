"""
SHARED ADMIN & SCHEDULED CRON AUTHENTICATION GUARD
==================================================
Summary of what this module does:
1. Concept: Protects Admin endpoints (Review Queue, Manual Price Import, Catalog Edits,
   Showroom Photo Moderation) and Scheduled Cron endpoints so unauthorized visitors cannot
   alter car prices or settings.
2. Algorithm:
   - `verify_admin_password`: compares the `X-Admin-Password` header against `Settings().admin_password`
     using constant-time `hmac.compare_digest` (prevents timing side-channel leaks).
   - `require_admin`: FastAPI dependency for Admin UI routes.
   - `require_admin_or_cron`: FastAPI dependency allowing either `X-Admin-Password` (manual
     "Run update now" click) OR `X-Cron-Secret` (daily automated GitHub Actions trigger).
"""

import hmac
from typing import Optional
from fastapi import Header, HTTPException

from app.shared.config import Settings


def verify_admin_password(candidate: Optional[str]) -> bool:
    """Constant-time check against server-side ADMIN_PASSWORD from backend/.env."""
    configured = Settings().admin_password.strip()
    if not configured or not candidate:
        return False
    return hmac.compare_digest(candidate.strip(), configured)


def require_admin(x_admin_password: Optional[str] = Header(default=None, alias="X-Admin-Password")) -> str:
    """FastAPI dependency protecting all Admin-only review and catalog endpoints."""
    if not verify_admin_password(x_admin_password):
        raise HTTPException(
            status_code=401,
            detail="Invalid or missing Admin password. Please sign in at /admin.",
        )
    return "admin"


def require_admin_or_cron(
    x_admin_password: Optional[str] = Header(default=None, alias="X-Admin-Password"),
    x_cron_secret: Optional[str] = Header(default=None, alias="X-Cron-Secret"),
) -> str:
    """FastAPI dependency allowing either an authenticated Admin or a valid Cron Secret."""
    if verify_admin_password(x_admin_password):
        return "admin"
    cron_configured = Settings().cron_secret.strip()
    if cron_configured and x_cron_secret and hmac.compare_digest(x_cron_secret.strip(), cron_configured):
        return "cron"
    raise HTTPException(
        status_code=401,
        detail="Unauthorized: provide a valid X-Admin-Password or X-Cron-Secret header.",
    )

