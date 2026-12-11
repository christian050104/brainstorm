from __future__ import annotations

import time
from collections import defaultdict, deque
from typing import Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from ...core.errors import ApiError
from ...services.ai_service import assistant_reply, polish_reminder
from ...services.assistant_context import build_context
from ...services.workspace_store import read_workspace
from ..deps import require_user

router = APIRouter(prefix="/api/ai", tags=["ai"])

_RATE_WINDOW_SEC = 300
_RATE_MAX = 20
_calls: dict[str, deque] = defaultdict(deque)


class PolishPayload(BaseModel):
    text: str


class ChatMessage(BaseModel):
    role: str
    text: str


class AssistantPayload(BaseModel):
    messages: list[ChatMessage]


@router.post("/reminder-polish")
def reminder_polish(payload: PolishPayload, _user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    return {"ok": True, "text": polish_reminder(payload.text)}


def _check_rate(user_id: str) -> None:
    now = time.monotonic()
    q = _calls[user_id]
    while q and now - q[0] > _RATE_WINDOW_SEC:
        q.popleft()
    if len(q) >= _RATE_MAX:
        raise ApiError("Terlalu banyak pertanyaan. Tunggu beberapa menit lalu coba lagi.", 429)
    q.append(now)


@router.post("/assistant")
def assistant(payload: AssistantPayload, user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    _check_rate(str(user["id"]))
    import datetime as dt

    today = dt.date.today().isoformat()
    context = build_context(read_workspace(), today, user)
    return {"ok": True, "text": assistant_reply(context, [m.model_dump() for m in payload.messages])}
