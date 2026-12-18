"""Runs workspace commands safely: one locked MySQL transaction per command."""
from __future__ import annotations

import copy
import logging
from typing import Any

from ..core.config import DbSettings
from ..core.database import db_transaction
from ..core.errors import ApiError
from ..domain.commands import apply_command
from ..domain.notifications import events_for_command
from ..domain.rules import validate_workspace_payload
from .attachment_service import delete_stored_files
from .kpi_sources import resolve_evaluation_from_kpi
from .push_service import notify
from .workspace_store import _persist_workspace_records, _read_workspace_on_cursor, next_revision, now_iso


def run_command(
    command_type: str,
    payload: dict[str, Any],
    actor: dict[str, Any],
    settings: DbSettings | None = None,
) -> dict[str, Any]:
    """Apply one command to the latest workspace and return ``{"result": ..., "workspace": ...}``.

    ``SELECT ... FOR UPDATE`` on workspace_meta serialises writers, so concurrent PICs never
    overwrite each other: every command is applied on top of whatever was saved before it.
    """
    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM workspace_meta WHERE id = 1 FOR UPDATE")
            if not cur.fetchone():
                raise ApiError("Workspace belum diinisialisasi di database MySQL.", 500)

            workspace = _read_workspace_on_cursor(cur)
            # Always use the role stored in the database, never what the browser claims.
            db_actor = next((u for u in workspace["users"] if u["id"] == actor["id"]), None)
            if not db_actor or not db_actor.get("isActive", True):
                raise ApiError("Akun Anda tidak aktif. Hubungi Administrator Sistem.", 403)

            if command_type == "evaluation.add":
                # Angka aktual "dari sistem" diisi server dari snapshot KPI, bukan dari browser.
                resolve_evaluation_from_kpi(cur, workspace, payload)
            else:
                payload.pop("actualSource", None)

            now = now_iso()
            before = {k: copy.deepcopy(workspace.get(k, [])) for k in ("issues", "actions")}
            result = apply_command(workspace, command_type, payload, db_actor, now)
            validate_workspace_payload(workspace)

            revision = next_revision(cur)
            removed_files = _persist_workspace_records(cur, workspace, revision)
            fresh = _read_workspace_on_cursor(cur)
    # Only after COMMIT: remove evidence files of deleted evaluations/issues/attachments.
    delete_stored_files(removed_files)
    # Notifikasi push ke HP orang terkait (di latar, tidak pernah menggagalkan perintah).
    try:
        notify(events_for_command(command_type, payload, result or {}, before, fresh, db_actor))
    except Exception:  # pragma: no cover
        logging.getLogger("momentum.push").exception("Gagal menyusun notifikasi push")
    return {"result": result, "workspace": fresh}
