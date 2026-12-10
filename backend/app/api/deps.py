"""Shared FastAPI dependencies."""
from __future__ import annotations

from typing import Any

from fastapi import Request

from ..core.config import SESSION_COOKIE_NAME
from ..core.errors import ApiError
from ..services.auth_service import get_session_user


def extract_token(request: Request) -> str | None:
    cookie_token = request.cookies.get(SESSION_COOKIE_NAME)
    if cookie_token:
        return cookie_token
    auth_header = request.headers.get("authorization") or ""
    if auth_header.lower().startswith("bearer "):
        return auth_header[7:].strip()
    return None


def require_user(request: Request) -> dict[str, Any]:
    """Return the logged-in user or raise 401."""
    user = get_session_user(extract_token(request))
    if not user:
        raise ApiError("Sesi login tidak ditemukan atau telah berakhir. Silakan login kembali.", 401)
    return user
