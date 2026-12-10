from __future__ import annotations

from typing import Any

from fastapi import APIRouter

from ...services.workspace_store import read_workspace

router = APIRouter(tags=["health"])


@router.get("/api/health")
def health_check() -> dict[str, Any]:
    ws = read_workspace()
    return {"ok": True, "engine": "python-fastapi-mysql", "usersCount": len(ws["users"]), "issuesCount": len(ws["issues"])}
