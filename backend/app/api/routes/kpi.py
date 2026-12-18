"""Data operasional live dari PraNPC, Collection Mobile, dan C3MR (snapshot KPI)."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends

from ...services.kpi_sources import ensure_can_pull, kpi_overview, pull_now
from ..deps import require_user

router = APIRouter(prefix="/api/kpi", tags=["kpi"])


@router.get("")
def get_kpi(user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    return {"ok": True, **kpi_overview(user)}


@router.post("/pull")
def post_pull(user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    ensure_can_pull(user)
    result = pull_now("manual", user["id"])
    return {"ok": True, "result": result, **kpi_overview(user)}
