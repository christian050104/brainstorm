"""Login, logout, current user and self-service profile."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Request, Response

from ...core.config import SESSION_COOKIE_NAME, SESSION_TTL_HOURS
from ...services.auth_service import authenticate_user, change_own_password, revoke_session, update_own_profile
from ..deps import extract_token, require_user
from ..schemas import ChangePasswordPayload, LoginPayload, UpdateOwnProfilePayload

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login")
def login(payload: LoginPayload, request: Request, response: Response) -> dict[str, Any]:
    raw_token, user = authenticate_user(
        identifier=payload.email.strip() or payload.username.strip(),
        password=payload.password,
        ip_address=request.client.host if request.client else "",
        user_agent=request.headers.get("user-agent") or "",
    )
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=raw_token,
        max_age=SESSION_TTL_HOURS * 3600,
        httponly=True,
        samesite="lax",
        path="/",
    )
    body: dict[str, Any] = {"ok": True, "user": user}
    if payload.client == "mobile":
        # Hanya untuk aplikasi mobile (disimpan di penyimpanan aman HP, dikirim sebagai Bearer).
        # Browser tetap memakai cookie httpOnly sehingga token tidak terbaca oleh JavaScript halaman web.
        body["token"] = raw_token
    return body


@router.post("/logout")
def logout(request: Request, response: Response) -> dict[str, Any]:
    revoke_session(extract_token(request))
    response.delete_cookie(key=SESSION_COOKIE_NAME, path="/")
    return {"ok": True}


@router.get("/me")
def current_me(user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    return {"ok": True, "user": user}


@router.patch("/profile")
def patch_own_profile(payload: UpdateOwnProfilePayload, user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    result = update_own_profile(user_id=user["id"], name=payload.name, email=payload.email, avatar_url=payload.avatarUrl)
    return {"ok": True, **result}


@router.post("/change-password")
def change_password(payload: ChangePasswordPayload, user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    change_own_password(user_id=user["id"], current_password=payload.currentPassword, new_password=payload.newPassword)
    return {"ok": True, "message": "Password berhasil diperbarui."}
