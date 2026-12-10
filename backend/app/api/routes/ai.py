from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from ...services.ai_service import polish_reminder
from ..deps import require_user

router = APIRouter(prefix="/api/ai", tags=["ai"])


class PolishPayload(BaseModel):
    text: str


@router.post("/reminder-polish")
def reminder_polish(payload: PolishPayload, _user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    return {"ok": True, "text": polish_reminder(payload.text)}
