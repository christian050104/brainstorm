"""Workspace: read everything, poll for changes, and apply one change (command) at a time."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends

from ...services.ai_service import ai_configured
from ...services.workspace_service import run_command
from ...services.workspace_store import read_revision, read_workspace
from ..deps import require_user
from ..schemas import WorkspaceCommand

router = APIRouter(prefix="/api/workspace", tags=["workspace"])


@router.get("")
def get_workspace(user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    return {"ok": True, "workspace": read_workspace(), "currentUser": user, "features": {"aiReminder": ai_configured()}}


@router.get("/revision")
def get_revision(_user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    """Cheap endpoint the browser polls to know whether teammates changed something."""
    return {"ok": True, "revision": read_revision()}


@router.post("/commands")
def post_command(command: WorkspaceCommand, user: dict[str, Any] = Depends(require_user)) -> dict[str, Any]:
    outcome = run_command(command.type, command.payload, user)
    return {"ok": True, **outcome}
