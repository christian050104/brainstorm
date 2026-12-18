"""Team accounts (Admin only) and profile photos."""
from __future__ import annotations

import base64
import binascii
from typing import Any

from fastapi import APIRouter, Depends, Response

from ...core.errors import ApiError
from ...services.user_service import (
    admin_reset_user_password,
    create_user_account,
    delete_user_account,
    set_user_active_status,
    update_user_account,
)
from ...services.workspace_store import read_user_avatar
from ..deps import require_user
from ..schemas import CreateUserPayload, DeleteUserPayload, ResetPasswordPayload, UpdateUserPayload, UserStatusPayload

router = APIRouter(prefix="/api/users", tags=["users"])


@router.post("")
def create_pic_user(payload: CreateUserPayload, user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    result = create_user_account(
        actor=user,
        name=payload.name,
        username=payload.username,
        email=payload.email,
        password=payload.password,
        role=payload.role,
        site=payload.site,
        title=payload.title,
        channel=payload.channel,
        reports_to=payload.reportsTo,
        manager_ids=payload.managerIds,
    )
    return {"ok": True, **result}


@router.post("/reset-password")
def reset_pic_password(payload: ResetPasswordPayload, user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    admin_reset_user_password(actor=user, target_user_id=payload.userId, new_password=payload.newPassword)
    return {"ok": True, "message": "Password akun berhasil direset."}


@router.get("/{user_id}/avatar")
def get_avatar(user_id: str, _user: dict[str, Any] = Depends(require_user)) -> Response:
    data_url = read_user_avatar(user_id)
    if not data_url or not data_url.startswith("data:image/") or ";base64," not in data_url:
        raise ApiError("Foto profil tidak ditemukan.", 404)
    header, encoded = data_url.split(",", 1)
    try:
        content = base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError):
        raise ApiError("Foto profil rusak.", 404)
    media_type = header[5:].split(";", 1)[0]
    # URL carries ?v=<hash>, so a long private cache is safe.
    return Response(content=content, media_type=media_type, headers={"Cache-Control": "private, max-age=604800, immutable"})


@router.patch("/{user_id}")
def edit_pic_user(user_id: str, payload: UpdateUserPayload, user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    ws = update_user_account(
        actor=user,
        target_user_id=user_id,
        name=payload.name,
        username=payload.username,
        email=payload.email,
        role=payload.role,
        site=payload.site,
        title=payload.title,
        channel=payload.channel,
        reports_to=payload.reportsTo,
        manager_ids=payload.managerIds,
    )
    return {"ok": True, "workspace": ws}


@router.post("/{user_id}/status")
def toggle_pic_user_status(user_id: str, payload: UserStatusPayload, user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    ws = set_user_active_status(actor=user, target_user_id=user_id, is_active=payload.isActive, handover_to_user_id=payload.handoverToUserId)
    return {"ok": True, "workspace": ws}


@router.post("/{user_id}/delete")
def remove_pic_user(user_id: str, payload: DeleteUserPayload, user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    ws = delete_user_account(actor=user, target_user_id=user_id, transfer_to_user_id=payload.transferToUserId)
    return {"ok": True, "workspace": ws}
