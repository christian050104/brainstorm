"""Automatic reminder digest: status, preview, test send, and "send today's digest now" (Admin/OM)."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from ...services.reminder_service import (
    automation_status,
    ensure_manager,
    preview_digest,
    run_deliveries,
    send_test,
    send_today_now,
)
from ..deps import require_user

router = APIRouter(prefix="/api/reminders/automation", tags=["reminders"])


class TestSendPayload(BaseModel):
    userId: str


@router.get("")
def get_status(user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    ensure_manager(user)
    return {"ok": True, **automation_status()}


@router.get("/runs/{run_id}")
def get_run(run_id: int, user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    ensure_manager(user)
    return {"ok": True, "deliveries": run_deliveries(run_id)}


@router.get("/preview")
def get_preview(userId: str, user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    ensure_manager(user)
    return {"ok": True, **preview_digest(userId)}


@router.post("/test")
def post_test(payload: TestSendPayload, user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    return {"ok": True, **send_test(user, payload.userId)}


@router.post("/run-today")
def post_run_today(user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    return {"ok": True, **send_today_now(user)}
