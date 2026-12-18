"""Pendaftaran HP untuk notifikasi push + kirim notifikasi uji ke HP sendiri."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from ...core.errors import ApiError
from ...services.push_service import device_count, push_configured, register_device, send_now, unregister_device
from ..deps import require_user

router = APIRouter(prefix="/api/push", tags=["push"])


class DevicePayload(BaseModel):
    token: str
    platform: str = "android"


@router.post("/register")
def post_register(payload: DevicePayload, user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    register_device(user["id"], payload.token, payload.platform)
    return {"ok": True, "configured": push_configured()}


@router.post("/unregister")
def post_unregister(payload: DevicePayload, user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    unregister_device(user["id"], payload.token)
    return {"ok": True}


@router.get("/status")
def get_status(user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    return {"ok": True, "configured": push_configured(), "devices": device_count(user["id"])}


@router.post("/test")
def post_test(user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    if not push_configured():
        raise ApiError("Notifikasi push belum dikonfigurasi di server (kunci Firebase belum dipasang).", 503)
    counts = send_now([{"userIds": [user["id"]], "title": "Notifikasi uji", "body": "Notifikasi Momentum Ops sudah aktif di HP ini.", "url": "/", "kind": "test"}])
    if not counts["sent"]:
        raise ApiError("Tidak ada HP terdaftar yang berhasil menerima. Buka aplikasi mobile & izinkan notifikasi.", 400)
    return {"ok": True, **counts}
