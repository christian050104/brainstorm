"""Reads the workspace from MySQL and writes it back inside a locked transaction."""
from __future__ import annotations

import datetime as dt
import hashlib
from typing import Any

import pymysql

from ..core.config import DbSettings
from ..core.database import db_transaction
from ..core.errors import ApiError
from ..domain.rules import EMAIL_REGEX, derive_username, validate_avatar_data_url



def _num_out(value):
    """DB DOUBLE (nullable) -> int when whole, float otherwise, None when empty."""
    if value is None:
        return None
    number = float(value)
    return int(number) if number.is_integer() else number


def _num_in(value):
    """Workspace number (nullable) -> float for the DB, None when empty."""
    if value is None or value == "":
        return None
    return float(value)


def _ids_out(value):
    """manager_ids column -> list of IDs; None when not converted from the old name text yet."""
    if value is None:
        return None
    return [v for v in str(value).split(",") if v]


def _ids_in(value):
    return None if value is None else ",".join(value)


def _int_or_none(value):
    """Optional score (readiness/effort) -> int, or None when not assessed."""
    if value is None or value == "":
        return None
    return int(value)


def now_iso() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def public_avatar_url(user_id: str, avatar_data: str | None) -> str | None:
    """Photos are served by GET /api/users/{id}/avatar so the workspace payload stays small.

    The short hash changes whenever the photo changes, which busts the browser cache.
    """
    if not avatar_data:
        return None
    version = hashlib.sha1(avatar_data.encode("utf-8")).hexdigest()[:10]
    return f"/api/users/{user_id}/avatar?v={version}"


def next_revision(cur: pymysql.cursors.DictCursor) -> str:
    """Bump workspace_meta.updated_on_server_at (monotonic) and return the new revision."""
    cur.execute("SELECT updated_on_server_at FROM workspace_meta WHERE id = 1")
    row = cur.fetchone()
    now_utc = dt.datetime.now(dt.timezone.utc)
    current = row["updated_on_server_at"] if row else None
    if current:
        try:
            prev = dt.datetime.fromisoformat(str(current).replace("Z", "+00:00"))
            if now_utc <= prev:
                now_utc = prev + dt.timedelta(milliseconds=1)
        except ValueError:
            pass
    rev = now_utc.isoformat(timespec="milliseconds").replace("+00:00", "Z")
    cur.execute("UPDATE workspace_meta SET updated_on_server_at = %s WHERE id = 1", (rev,))
    return rev


def read_revision(settings: DbSettings | None = None) -> str | None:
    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT updated_on_server_at FROM workspace_meta WHERE id = 1")
            row = cur.fetchone()
            return row["updated_on_server_at"] if row else None


def read_user_avatar(user_id: str, settings: DbSettings | None = None) -> str | None:
    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT avatar_url FROM users WHERE id = %s", (user_id,))
            row = cur.fetchone()
            return row["avatar_url"] if row else None

def _read_workspace_on_cursor(cur: pymysql.cursors.DictCursor) -> dict[str, Any]:
    cur.execute("SELECT * FROM workspace_meta WHERE id = 1")
    meta = cur.fetchone()
    if not meta:
        raise ApiError("Workspace belum diinisialisasi di database MySQL.", 500)

    cur.execute(
        """
        SELECT id, username, email, name, title, role, channel, site, reports_to, manager_ids, avatar_url, is_active
        FROM users
        ORDER BY sort_order ASC, created_at ASC
        """
    )
    users = [
        {
            "id": r["id"],
            "username": r["username"],
            "email": r["email"],
            "name": r["name"],
            "title": r["title"],
            "role": r["role"],
            "channel": r["channel"],
            "site": r["site"],
            "reportsTo": r["reports_to"],
            "managerIds": _ids_out(r.get("manager_ids")),
            "avatarUrl": public_avatar_url(r["id"], r["avatar_url"]),
            "isActive": bool(r["is_active"]),
        }
        for r in cur.fetchall()
    ]

    cur.execute("SELECT * FROM issues ORDER BY sort_order ASC, id ASC")
    issues = []
    for r in cur.fetchall():
        closure = None
        if r["closure_requested_by"]:
            closure = {
                "requestedBy": r["closure_requested_by"],
                "requestedAt": r["closure_requested_at"],
                "evaluation": r["closure_evaluation_id"],
            }
            if r["closure_approved_by"]:
                closure["approvedBy"] = r["closure_approved_by"]
                closure["approvedAt"] = r["closure_approved_at"]
                closure["note"] = r["closure_note"] or ""
        issues.append(
            {
                "id": r["id"],
                "title": r["title"],
                "category": r["category"],
                "location": r["location"],
                "sourceType": r["source_type"],
                "sourceDetail": r["source_detail"],
                "rootCause": r["root_cause"],
                "owner": r["owner_id"],
                "reviewer": r["reviewer_id"],
                "metric": r["metric"] or "",
                "baseline": _num_out(r["baseline"]),
                "target": _num_out(r["target"]),
                "direction": r["direction"] or "",
                "unit": r["unit"] or "",
                "kpiKey": r.get("kpi_key") or None,
                "kpiScope": r.get("kpi_scope") or None,
                "due": r["due_date"],
                "impact": int(r["impact"]),
                "urgency": int(r["urgency"]),
                "readiness": _int_or_none(r["readiness"]),
                "effort": _int_or_none(r["effort"]),
                "region": r.get("region") or None,
                "branch": r.get("branch") or None,
                "channel": r.get("channel") or None,
                "evidence": r["evidence"],
                "closeCriteria": r["close_criteria"],
                "status": r["status"],
                "cadence": int(r["cadence"]),
                "nextReview": r["next_review"],
                "createdAt": r["created_at"],
                "updatedAt": r["updated_at"],
                "closure": closure,
            }
        )

    cur.execute("SELECT * FROM action_checklists ORDER BY sort_order ASC, id ASC")
    checks_by_action: dict[str, list[dict[str, Any]]] = {}
    for c in cur.fetchall():
        item = {
            "id": c["id"],
            "text": c["item_text"],
            "done": bool(c["is_done"]),
        }
        if c.get("done_by"):
            item["doneBy"] = c["done_by"]
        if c.get("done_at"):
            item["doneAt"] = c["done_at"]
        if c.get("note"):
            item["note"] = c["note"]
        checks_by_action.setdefault(c["action_id"], []).append(item)

    cur.execute("SELECT * FROM actions ORDER BY sort_order ASC, id ASC")
    actions = [
        {
            **(
                {"extension": {"due": r["ext_due"], "reason": r.get("ext_reason") or "", "by": r.get("ext_by") or ""}}
                if r.get("ext_due")
                else {}
            ),
            "id": r["id"],
            "issue": r["issue_id"],
            "title": r["title"],
            "pic": r["pic_id"],
            "due": r["due_date"],
            "status": r["status"],
            "impactLevel": r["impact_level"],
            "effortLevel": r["effort_level"],
            "expectedImpact": r["expected_impact"],
            "checklist": checks_by_action.get(r["id"], []),
            "blocker": r["blocker"],
            "nextStep": r["next_step"],
            "updatedAt": r["updated_at"],
        }
        for r in cur.fetchall()
    ]

    cur.execute("SELECT * FROM evaluations ORDER BY sort_order ASC, id ASC")
    evaluations = [
        {
            "id": r["id"],
            "issue": r["issue_id"],
            "actual": _num_out(r["actual_value"]),
            "actualSource": r.get("actual_source") or None,
            "observation": r["observation"],
            "evidence": r["evidence"],
            "decision": r["decision"],
            "nextReview": r["next_review"],
            "actor": r["actor_id"],
            "createdAt": r["created_at"],
        }
        for r in cur.fetchall()
    ]

    cur.execute("SELECT * FROM audit_logs ORDER BY sort_order ASC, id ASC")
    logs = [
        {
            "id": r["id"],
            "issue": r["issue_id"],
            "actor": r["actor_id"],
            "text": r["log_text"],
            "at": r["logged_at"],
        }
        for r in cur.fetchall()
    ]

    cur.execute("SELECT * FROM issue_notes ORDER BY sort_order ASC, id ASC")
    notes = [
        {"id": r["id"], "issue": r["issue_id"], "actor": r["actor_id"], "text": r["note_text"], "at": r["created_at"]}
        for r in cur.fetchall()
    ]

    cur.execute("SELECT * FROM attachments ORDER BY uploaded_at ASC, id ASC")
    attachments = [
        {
            "id": r["id"],
            "issue": r["issue_id"],
            "evaluation": r["evaluation_id"],
            "fileName": r["file_name"],
            "mimeType": r["mime_type"],
            "size": int(r["size_bytes"]),
            "uploadedBy": r["uploaded_by"],
            "uploadedAt": r["uploaded_at"],
            "url": f"/api/attachments/{r['id']}",
        }
        for r in cur.fetchall()
    ]

    return {
        "schema": int(meta["schema_version"]),
        "orgVersion": meta["org_version"],
        "demo": bool(meta["demo"]),
        "workspaceName": meta["workspace_name"],
        "createdAt": meta["created_at"],
        "updatedOnServerAt": meta["updated_on_server_at"],
        "users": users,
        "issues": issues,
        "actions": actions,
        "evaluations": evaluations,
        "logs": logs,
        "notes": notes,
        "attachments": attachments,
    }


def read_workspace(settings: DbSettings | None = None) -> dict[str, Any]:
    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            return _read_workspace_on_cursor(cur)


def _persist_workspace_records(
    cur: pymysql.cursors.DictCursor,
    workspace: dict[str, Any],
    new_revision: str,
    default_password_hash: str | None = None,
    sync_users: bool = False,
) -> list[str]:
    """Replace operational records (issues, actions, checklists, evaluations, logs).

    Users are only written when ``sync_users`` is True (first-time seeding). Day-to-day saves never
    touch the users table, so nobody can change roles through a workspace save.

    Returns the storage keys of attachment files that are no longer referenced; the caller deletes
    them from disk once the transaction has committed.
    """
    if sync_users:
        _seed_users(cur, workspace, default_password_hash or "")
    _replace_operational_records(cur, workspace, new_revision)
    return _prune_attachments(cur, workspace)


def _prune_attachments(cur: pymysql.cursors.DictCursor, workspace: dict[str, Any]) -> list[str]:
    """Drop attachment rows whose evaluation no longer exists or that a command removed."""
    eval_ids = {e["id"] for e in workspace["evaluations"]}
    keep_ids = {a["id"] for a in workspace["attachments"]} if isinstance(workspace.get("attachments"), list) else None
    cur.execute("SELECT id, evaluation_id, storage_key FROM attachments")
    doomed = [
        r for r in cur.fetchall()
        if r["evaluation_id"] not in eval_ids or (keep_ids is not None and r["id"] not in keep_ids)
    ]
    if doomed:
        cur.executemany("DELETE FROM attachments WHERE id = %s", [(r["id"],) for r in doomed])
    return [r["storage_key"] for r in doomed]


def _seed_users(cur: pymysql.cursors.DictCursor, workspace: dict[str, Any], default_password_hash: str) -> None:
    cur.execute("SELECT id, username, email, password_hash, is_active FROM users")
    existing_users = {r["id"]: r for r in cur.fetchall()}
    taken_usernames = {r["username"] for r in existing_users.values()}
    taken_emails = {r["email"] for r in existing_users.values() if r.get("email")}

    for idx, u in enumerate(workspace["users"]):
        uid_val = u["id"]
        if uid_val in existing_users:
            cur.execute(
                """
                UPDATE users
                SET name=%s, title=%s, role=%s, channel=%s, site=%s, reports_to=%s, manager_ids=%s, sort_order=%s
                WHERE id=%s
                """,
                (
                    u["name"],
                    u.get("title") or u["role"],
                    u["role"],
                    u.get("channel") or "",
                    u.get("site") or "",
                    u.get("reportsTo") or "",
                    _ids_in(u.get("managerIds")),
                    idx,
                    uid_val,
                ),
            )
        else:
            uname = derive_username(u, taken_usernames)
            taken_usernames.add(uname)
            raw_email = str(u.get("email") or "").strip().lower()
            uemail = raw_email if (raw_email and EMAIL_REGEX.match(raw_email) and raw_email not in taken_emails) else f"{uname}@momentum.ops"
            e_suffix = 2
            while uemail in taken_emails:
                uemail = f"{uname}{e_suffix}@momentum.ops"
                e_suffix += 1
            taken_emails.add(uemail)
            cur.execute(
                """
                INSERT INTO users (id, username, email, password_hash, name, title, role, channel, site, reports_to, avatar_url, is_active, sort_order)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 1, %s)
                """,
                (
                    uid_val,
                    uname,
                    uemail,
                    default_password_hash,
                    u["name"],
                    u.get("title") or u["role"],
                    u["role"],
                    u.get("channel") or "",
                    u.get("site") or "",
                    u.get("reportsTo") or "",
                    validate_avatar_data_url(u.get("avatarUrl")),
                    idx,
                ),
            )



def _replace_operational_records(cur: pymysql.cursors.DictCursor, workspace: dict[str, Any], new_revision: str) -> None:
    cur.execute("DELETE FROM audit_logs")
    cur.execute("DELETE FROM issue_notes")
    cur.execute("DELETE FROM evaluations")
    cur.execute("DELETE FROM action_checklists")
    cur.execute("DELETE FROM actions")
    cur.execute("DELETE FROM issues")

    if workspace["issues"]:
        issue_rows = []
        for idx, i in enumerate(workspace["issues"]):
            cl = i.get("closure") or {}
            issue_rows.append(
                (
                    i["id"],
                    i["title"],
                    i["category"],
                    i["location"],
                    i.get("sourceType") or "data_tools",
                    i.get("sourceDetail") or "Data & Observasi Operasional",
                    i.get("rootCause") or "Metode / Alur Kerja Belum Standar",
                    i["owner"],
                    i["reviewer"],
                    i.get("metric") or None,
                    _num_in(i.get("baseline")),
                    _num_in(i.get("target")),
                    i.get("direction") or None,
                    i.get("unit") or None,
                    i["due"],
                    int(i["impact"]),
                    int(i["urgency"]),
                    _int_or_none(i.get("readiness")),
                    _int_or_none(i.get("effort")),
                    i["evidence"],
                    i["closeCriteria"],
                    i["status"],
                    int(i["cadence"]),
                    i["nextReview"],
                    i.get("createdAt") or new_revision,
                    i.get("updatedAt") or new_revision,
                    cl.get("requestedBy"),
                    cl.get("requestedAt"),
                    cl.get("evaluation"),
                    cl.get("approvedBy"),
                    cl.get("approvedAt"),
                    cl.get("note"),
                    i.get("kpiKey") or None,
                    i.get("kpiScope") or None,
                    i.get("region") or None,
                    i.get("branch") or None,
                    i.get("channel") or None,
                    idx,
                )
            )
        cur.executemany(
            """
            INSERT INTO issues (
              id, title, category, location, source_type, source_detail, root_cause,
              owner_id, reviewer_id, metric, baseline, target, direction, unit, due_date,
              impact, urgency, readiness, effort, evidence, close_criteria, status,
              cadence, next_review, created_at, updated_at,
              closure_requested_by, closure_requested_at, closure_evaluation_id,
              closure_approved_by, closure_approved_at, closure_note, kpi_key, kpi_scope,
              region, branch, channel, sort_order
            ) VALUES (
              %s,%s,%s,%s,%s,%s,%s,
              %s,%s,%s,%s,%s,%s,%s,%s,
              %s,%s,%s,%s,%s,%s,%s,
              %s,%s,%s,%s,
              %s,%s,%s,
              %s,%s,%s,%s,%s,
              %s,%s,%s,%s
            )
            """,
            issue_rows,
        )

    if workspace["actions"]:
        action_rows = []
        checklist_rows = []
        for idx, a in enumerate(workspace["actions"]):
            action_rows.append(
                (
                    a["id"],
                    a["issue"],
                    a["title"],
                    a["pic"],
                    a["due"],
                    a["status"],
                    a.get("impactLevel") or "high",
                    a.get("effortLevel") or "medium",
                    a.get("expectedImpact") or "",
                    a.get("blocker") or "",
                    a.get("nextStep") or "",
                    a.get("updatedAt") or new_revision,
                    (a.get("extension") or {}).get("due"),
                    (a.get("extension") or {}).get("reason"),
                    (a.get("extension") or {}).get("by"),
                    idx,
                )
            )
            for c_idx, c in enumerate(a["checklist"]):
                checklist_rows.append((c["id"], a["id"], c["text"], 1 if c["done"] else 0, c.get("doneBy"), c.get("doneAt"), c.get("note"), c_idx))

        cur.executemany(
            """
            INSERT INTO actions (
              id, issue_id, title, pic_id, due_date, status, impact_level, effort_level,
              expected_impact, blocker, next_step, updated_at, ext_due, ext_reason, ext_by, sort_order
            ) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
            """,
            action_rows,
        )
        if checklist_rows:
            cur.executemany(
                """
                INSERT INTO action_checklists (id, action_id, item_text, is_done, done_by, done_at, note, sort_order)
                VALUES (%s,%s,%s,%s,%s,%s,%s,%s)
                """,
                checklist_rows,
            )

    if workspace["evaluations"]:
        eval_rows = [
            (
                e["id"],
                e["issue"],
                _num_in(e.get("actual")),
                e["observation"],
                e["evidence"],
                e["decision"],
                e["nextReview"],
                e["actor"],
                e["createdAt"],
                (e.get("actualSource") or None),
                idx,
            )
            for idx, e in enumerate(workspace["evaluations"])
        ]
        cur.executemany(
            """
            INSERT INTO evaluations (
              id, issue_id, actual_value, observation, evidence, decision, next_review, actor_id, created_at,
              actual_source, sort_order
            ) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
            """,
            eval_rows,
        )

    if workspace["logs"]:
        log_rows = [
            (lg["id"], lg["issue"], lg["actor"], lg["text"], lg["at"], idx)
            for idx, lg in enumerate(workspace["logs"])
        ]
        cur.executemany(
            """
            INSERT INTO audit_logs (id, issue_id, actor_id, log_text, logged_at, sort_order)
            VALUES (%s,%s,%s,%s,%s,%s)
            """,
            log_rows,
        )

    if workspace.get("notes"):
        cur.executemany(
            "INSERT INTO issue_notes (id, issue_id, actor_id, note_text, created_at, sort_order) VALUES (%s,%s,%s,%s,%s,%s)",
            [(n["id"], n["issue"], n["actor"], n["text"], n["at"], idx) for idx, n in enumerate(workspace["notes"])],
        )

    cur.execute(
        """
        INSERT INTO workspace_meta (id, schema_version, org_version, demo, workspace_name, created_at, updated_on_server_at)
        VALUES (1, %s, %s, %s, %s, %s, %s)
        ON DUPLICATE KEY UPDATE
          schema_version=VALUES(schema_version),
          org_version=VALUES(org_version),
          demo=VALUES(demo),
          workspace_name=VALUES(workspace_name),
          updated_on_server_at=VALUES(updated_on_server_at)
        """,
        (
            2,
            workspace.get("orgVersion") or "telkomsel-infomedia-area1-jhon-v1",
            1 if workspace.get("demo") else 0,
            workspace.get("workspaceName") or "Telkomsel Segment 3 × Infomedia — Operation Area 1",
            workspace.get("createdAt") or new_revision,
            new_revision,
        ),
    )


def rebuild_reporting_lines(cur: pymysql.cursors.DictCursor) -> int:
    """Keep users.manager_ids (source of truth) and users.reports_to (display names) consistent.

    - manager_ids NULL (not converted yet): resolved once from the old reports_to name text.
    - IDs of deleted accounts or the user themself are dropped.
    - reports_to is rewritten as the managers' current names, so renaming a manager never breaks a team.
    Returns how many rows changed.
    """
    from ..domain.rules import resolve_manager_names

    cur.execute("SELECT id, name, reports_to, manager_ids FROM users")
    rows = cur.fetchall()
    users = [{"id": r["id"], "name": r["name"]} for r in rows]
    names = {r["id"]: r["name"] for r in rows}
    changed = 0
    for r in rows:
        stored = _ids_out(r["manager_ids"])
        ids = stored if stored is not None else resolve_manager_names(r["reports_to"], users, r["id"])
        ids = [i for i in dict.fromkeys(ids) if i in names and i != r["id"]]
        # Keep a descriptive text (e.g. "Management") when no account matches it.
        if ids:
            text = " & ".join(names[i] for i in ids)
        elif stored is None:
            text = r["reports_to"] or ""
        else:
            text = ""
        new_ids = ",".join(ids)
        if new_ids != r["manager_ids"] or text != (r["reports_to"] or ""):
            cur.execute("UPDATE users SET manager_ids = %s, reports_to = %s WHERE id = %s", (new_ids, text, r["id"]))
            changed += 1
    return changed
