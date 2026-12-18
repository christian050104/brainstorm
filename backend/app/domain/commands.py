"""Workspace commands: every change a user makes in the app is one command.

The frontend sends ``{"type": "...", "payload": {...}}`` to ``POST /api/workspace/commands``.
The server loads the latest workspace inside a locked transaction, applies the command here,
validates the result and saves it. Because commands are applied to the *latest* data, two PICs
can work at the same time without overwriting each other.

Each command:
  * checks permissions for the logged-in actor (never trusts the browser),
  * stamps ids, timestamps and the actor itself,
  * writes an audit log line, so the history cannot be forged.
"""
from __future__ import annotations

import copy
import datetime as dt
import math
import secrets
from typing import Any, Callable

from ..core.config import local_today
from ..core.errors import ApiError
from .rules import (
    VALID_ACTION_STATUS,
    can_approve_close,
    can_create_issue,
    can_edit_action,
    can_manage_issue,
    direct_reports,
    has_measurable_target,
    get_closing_errors,
    is_super_admin,
    valid_day,
)

LOCKED_STATUSES = ("review", "closed")
IMPACT_LEVELS = ("high", "medium", "low")
EFFORT_LEVELS = ("low", "medium", "high")
EVAL_DECISIONS = ("continue", "change", "request")
MAX_TEXT = 4000


# --------------------------------------------------------------------------- helpers


def _uid(prefix: str) -> str:
    stamp = format(int(dt.datetime.now().timestamp() * 1000), "X")
    return f"{prefix}-{stamp}-{secrets.token_hex(2).upper()}"


def _text(payload: dict[str, Any], key: str, *, required: bool = False, label: str | None = None, max_len: int = MAX_TEXT) -> str:
    value = str(payload.get(key) or "").strip()
    if required and not value:
        raise ApiError(f"{label or key} wajib diisi.", 400, field=key)
    if len(value) > max_len:
        raise ApiError(f"{label or key} terlalu panjang (maksimal {max_len} karakter).", 400, field=key)
    return value


def _number(payload: dict[str, Any], key: str, label: str) -> float | int:
    try:
        value = float(payload.get(key))
    except (TypeError, ValueError):
        raise ApiError(f"{label} harus berupa angka.", 400, field=key)
    if not math.isfinite(value):
        raise ApiError(f"{label} harus berupa angka.", 400, field=key)
    return int(value) if value.is_integer() else value


def _score(payload: dict[str, Any], key: str, label: str) -> int:
    try:
        value = int(payload.get(key))
    except (TypeError, ValueError):
        raise ApiError(f"Skor {label} harus 1–5.", 400, field=key)
    if not 1 <= value <= 5:
        raise ApiError(f"Skor {label} harus 1–5.", 400, field=key)
    return value


def _day(payload: dict[str, Any], key: str, label: str) -> str:
    value = str(payload.get(key) or "")
    if not valid_day(value):
        raise ApiError(f"Tanggal {label} tidak valid.", 400, field=key)
    return value


def _find(items: list[dict[str, Any]], item_id: str, label: str) -> dict[str, Any]:
    for item in items:
        if item["id"] == item_id:
            return item
    raise ApiError(f"{label} tidak ditemukan. Data mungkin sudah diubah pengguna lain; muat ulang halaman.", 404)


def _active_user_ids(ws: dict[str, Any]) -> set[str]:
    return {u["id"] for u in ws["users"] if u.get("isActive", True)}


def _user_name(ws: dict[str, Any], user_id: str) -> str:
    for u in ws["users"]:
        if u["id"] == user_id:
            return u["name"]
    return user_id


def _next_seq_id(items: list[dict[str, Any]], prefix: str) -> str:
    """ISS-061, ACT-051 ... computed from the highest existing number (safe after deletes)."""
    highest = 0
    for item in items:
        parts = str(item["id"]).split("-")
        if len(parts) == 2 and parts[0] == prefix and parts[1].isdigit():
            highest = max(highest, int(parts[1]))
    return f"{prefix}-{highest + 1:03d}"


def _log(ws: dict[str, Any], issue_id: str, actor: dict[str, Any], text: str, now: str) -> None:
    ws["logs"].append({"id": _uid("LOG"), "issue": issue_id, "actor": actor["id"], "text": text, "at": now})


def _refresh_issue_status(ws: dict[str, Any], issue: dict[str, Any]) -> None:
    """Open/active/blocked issues follow their actions: any blocked action => issue blocked."""
    if issue["status"] not in ("open", "active", "blocked"):
        return
    actions = [a for a in ws["actions"] if a["issue"] == issue["id"]]
    if not actions:
        return
    issue["status"] = "blocked" if any(a["status"] == "blocked" for a in actions) else "active"


def _ensure_unlocked(issue: dict[str, Any]) -> None:
    if issue["status"] in LOCKED_STATUSES:
        raise ApiError(f"Issue {issue['id']} sedang diverifikasi atau sudah Closed; perubahan dikunci.", 409)


# --------------------------------------------------------------------------- issues


ISSUE_TEXT_FIELDS = {
    "title": "Judul issue",
    "category": "Kategori",
    "location": "Lokasi",
    "sourceType": "Sumber temuan",
    "sourceDetail": "Detail sumber",
    "rootCause": "Akar masalah",
    "evidence": "Bukti temuan",
    "metric": "Indikator",
    "unit": "Satuan",
    "closeCriteria": "Kriteria close",
}


# Indikator hasil terukur (metric, unit, baseline, target, direction) is optional.
OPTIONAL_ISSUE_TEXT_FIELDS = ("sourceDetail", "metric", "unit")


def _optional_number(payload: dict[str, Any], key: str, label: str) -> float | int | None:
    raw = payload.get(key)
    if raw is None or (isinstance(raw, str) and not raw.strip()):
        return None
    return _number(payload, key, label)


def _clean_issue_fields(ws: dict[str, Any], payload: dict[str, Any], reviewer: str) -> dict[str, Any]:
    fields: dict[str, Any] = {}
    for key, label in ISSUE_TEXT_FIELDS.items():
        fields[key] = _text(payload, key, required=key not in OPTIONAL_ISSUE_TEXT_FIELDS, label=label)
    fields["sourceDetail"] = fields["sourceDetail"] or "Data & Observasi Operasional"

    active = _active_user_ids(ws)
    owner = str(payload.get("owner") or "")
    if owner not in active:
        raise ApiError("Pelaksana issue tidak ditemukan atau tidak aktif.", 400, field="owner")
    if owner == reviewer:
        raise ApiError("Pelaksana issue dan pemeriksa close harus orang yang berbeda.", 400, field="owner")
    fields["owner"], fields["reviewer"] = owner, reviewer

    baseline = _optional_number(payload, "baseline", "Baseline")
    target = _optional_number(payload, "target", "Target")
    direction = payload.get("direction") or ""
    if direction not in ("", "up", "down"):
        raise ApiError("Arah pencapaian target harus Naik atau Turun.", 400, field="direction")
    if baseline is not None and target is not None:
        if baseline == target:
            raise ApiError("Target harus berbeda dari baseline.", 400, field="target")
        inferred = "up" if target > baseline else "down"
        if direction and direction != inferred:
            raise ApiError(
                "Arah target tidak sesuai: target "
                + ("lebih besar" if inferred == "up" else "lebih kecil")
                + " dari baseline berarti arah "
                + ("Naik." if inferred == "up" else "Turun."),
                400,
                field="direction",
            )
        direction = inferred
    elif target is not None and not direction:
        raise ApiError(
            "Target tanpa baseline: pilih arah pencapaian target (Naik atau Turun) agar target bisa dinilai.",
            400,
            field="direction",
        )
    fields["baseline"], fields["target"], fields["direction"] = baseline, target, direction
    # Sumber data otomatis (opsional): KPI dari PraNPC / Mobile / C3MR + cakupannya.
    from ..services.kpi_sources import validate_issue_kpi

    fields["kpiKey"], fields["kpiScope"] = validate_issue_kpi(payload)

    fields["due"] = _day(payload, "due", "target selesai")
    fields["nextReview"] = _day(payload, "nextReview", "evaluasi berikutnya")
    try:
        cadence = int(payload.get("cadence"))
    except (TypeError, ValueError):
        cadence = 0
    if cadence not in (1, 7, 14):
        raise ApiError("Ritme evaluasi harus Daily, Weekly, atau Biweekly.", 400, field="cadence")
    fields["cadence"] = cadence
    for key, label in (("impact", "dampak"), ("urgency", "urgensi")):
        fields[key] = _score(payload, key, label)
    # Kesiapan & usaha opsional: kosong = belum dinilai.
    for key, label in (("readiness", "kesiapan"), ("effort", "usaha")):
        raw_score = payload.get(key)
        empty = raw_score is None or (isinstance(raw_score, str) and not raw_score.strip())
        fields[key] = None if empty else _score(payload, key, label)
    # Lokasi terstruktur (opsional); "location" tetap teks gabungan yang wajib.
    for key, label in (("region", "Region"), ("branch", "Branch"), ("channel", "Kanal")):
        fields[key] = _text(payload, key, required=False, label=label, max_len=80) or None
    return fields


def _require_assignable_owner(ws: dict[str, Any], assigner_id: str, owner: str) -> None:
    """The executor must report directly to whoever assigns the issue (the OM or a Koordinator)."""
    assigner = next((u for u in ws["users"] if u["id"] == assigner_id), None)
    if not assigner:
        return
    if owner not in {u["id"] for u in direct_reports(ws["users"], assigner)}:
        raise ApiError(
            f"Pelaksana harus bawahan langsung {assigner['name']}. Koordinator dapat membuat issue turunan untuk timnya.",
            400,
            field="owner",
        )


def cmd_issue_save(ws: dict[str, Any], payload: dict[str, Any], actor: dict[str, Any], now: str) -> dict[str, Any]:
    issue_id = payload.get("issueId")
    raw = payload.get("fields") or {}

    if issue_id:
        issue = _find(ws["issues"], issue_id, "Issue")
        if not can_manage_issue(issue, actor):
            raise ApiError("Anda tidak memiliki akses mengubah pemetaan issue ini.", 403)
        _ensure_unlocked(issue)
        # The reviewer is whoever created/assigned the issue; it never changes on edit.
        fields = _clean_issue_fields(ws, raw, issue["reviewer"])
        if fields["owner"] != issue["owner"]:
            _require_assignable_owner(ws, issue["reviewer"], fields["owner"])
        reason = _text(payload, "reason", required=True, label="Alasan perubahan", max_len=500)
        issue.update(fields)
        issue["updatedAt"] = now
        _log(ws, issue_id, actor, f"Pemetaan issue diperbarui. Alasan: {reason}", now)
        return {"issueId": issue_id}

    if not can_create_issue(actor):
        raise ApiError("Issue baru hanya dapat dibuat oleh Operation Manager atau Koordinator.", 403)
    fields = _clean_issue_fields(ws, raw, actor["id"])
    _require_assignable_owner(ws, actor["id"], fields["owner"])
    new_id = _next_seq_id(ws["issues"], "ISS")
    ws["issues"].insert(
        0,
        {**fields, "id": new_id, "status": "open", "createdAt": now, "updatedAt": now, "closure": None},
    )
    _log(
        ws,
        new_id,
        actor,
        f"Issue baru dipetakan ({fields['location']})"
        + (
            f"; baseline {fields['baseline']} {fields['unit']} → target {fields['target']} {fields['unit']}."
            if fields["target"] is not None
            else "; tanpa target terukur."
        ),
        now,
    )
    return {"issueId": new_id}


def cmd_issue_delete(ws: dict[str, Any], payload: dict[str, Any], actor: dict[str, Any], now: str) -> dict[str, Any]:
    if actor.get("role") not in ("Admin", "OM"):
        raise ApiError("Hanya OM atau Admin yang dapat menghapus issue.", 403)
    issue = _find(ws["issues"], str(payload.get("issueId") or ""), "Issue")
    if issue["status"] == "closed":
        raise ApiError("Issue Closed adalah arsip resmi dan tidak dapat dihapus.", 409)
    _text(payload, "reason", required=True, label="Alasan penghapusan", max_len=500)
    iid = issue["id"]
    ws["issues"] = [i for i in ws["issues"] if i["id"] != iid]
    ws["actions"] = [a for a in ws["actions"] if a["issue"] != iid]
    ws["evaluations"] = [e for e in ws["evaluations"] if e["issue"] != iid]
    ws["logs"] = [lg for lg in ws["logs"] if lg["issue"] != iid]
    ws["notes"] = [n for n in ws.get("notes", []) if n["issue"] != iid]
    return {"deletedIssueId": iid}


# --------------------------------------------------------------------------- actions


def _clean_checklist(raw: Any, existing: list[dict[str, Any]] | None, actor_id: str = "", now: str = "") -> list[dict[str, Any]]:
    if not isinstance(raw, list):
        raise ApiError("Checklist tidak valid.", 400, field="checklist")
    known = {c["id"]: c for c in (existing or [])}
    cleaned: list[dict[str, Any]] = []
    seen_text: set[str] = set()
    seen_id: set[str] = set()
    for item in raw:
        text = str((item or {}).get("text") or "").strip()
        if not text:
            continue
        if len(text) > 500:
            raise ApiError("Item checklist maksimal 500 karakter.", 400, field="checklist")
        if text.lower() in seen_text:
            raise ApiError("Item checklist tidak boleh kembar dalam satu action.", 400, field="checklist")
        cid = str((item or {}).get("id") or "")
        if not cid or cid in seen_id or (cid not in known and not cid.startswith("CHK")):
            cid = _uid("CHK")
        seen_text.add(text.lower())
        seen_id.add(cid)
        done = bool((item or {}).get("done"))
        entry: dict[str, Any] = {"id": cid, "text": text, "done": done}
        before = known.get(cid)
        if done:
            # Keep who/when from the first completion; stamp it when this save is what completed the step.
            if before and before.get("done"):
                for key in ("doneBy", "doneAt", "note"):
                    if before.get(key):
                        entry[key] = before[key]
            else:
                entry["doneBy"], entry["doneAt"] = actor_id, now
        cleaned.append(entry)
    if not cleaned:
        raise ApiError("Tambahkan minimal 1 item checklist untuk PIC.", 400, field="checklist")
    return cleaned


def cmd_action_save(ws: dict[str, Any], payload: dict[str, Any], actor: dict[str, Any], now: str) -> dict[str, Any]:
    issue = _find(ws["issues"], str(payload.get("issueId") or ""), "Issue")
    _ensure_unlocked(issue)
    action_id = payload.get("actionId")
    existing = _find(ws["actions"], action_id, "Action") if action_id else None
    if existing and existing["issue"] != issue["id"]:
        raise ApiError("Action tidak termasuk dalam issue ini.", 400)

    if existing:
        if not can_edit_action(issue, existing, actor):
            raise ApiError("Anda hanya dapat memperbarui action milik Anda sendiri.", 403)
    elif not can_manage_issue(issue, actor):
        raise ApiError("Hanya pemilik issue, OM, atau Admin yang dapat menambah action.", 403)

    raw = payload.get("fields") or {}
    title = _text(raw, "title", required=True, label="Judul action", max_len=300)
    pic = str(raw.get("pic") or "")
    if pic not in _active_user_ids(ws):
        raise ApiError("PIC action tidak ditemukan atau tidak aktif.", 400, field="pic")
    # A PIC who is not a manager may update progress but cannot hand the action to someone else.
    if existing and pic != existing["pic"] and not can_manage_issue(issue, actor):
        raise ApiError("Hanya pemilik issue atau manajer yang dapat memindahkan PIC action.", 403)
    # Issue berhenti di pelaksananya: action dikerjakan pelaksana issue sendiri atau bawahan langsungnya.
    if not existing or pic != existing["pic"]:
        owner = next((u for u in ws["users"] if u["id"] == issue["owner"]), None)
        allowed = {issue["owner"]} | {u["id"] for u in direct_reports(ws["users"], owner)}
        if pic not in allowed:
            raise ApiError(
                f"PIC action harus pelaksana issue ({_user_name(ws, issue['owner'])}) atau bawahan langsungnya.",
                400,
                field="pic",
            )
    status = raw.get("status") or "todo"
    if status not in VALID_ACTION_STATUS:
        raise ApiError("Status action tidak valid.", 400, field="status")
    # A new action must be rated explicitly (no silent "medium"); edits keep the stored rating when omitted.
    impact = raw.get("impactLevel") or (existing or {}).get("impactLevel")
    effort = raw.get("effortLevel") or (existing or {}).get("effortLevel")
    if not impact:
        raise ApiError("Pilih estimasi dampak action terlebih dahulu.", 400, field="impactLevel")
    if not effort:
        raise ApiError("Pilih tingkat usaha action terlebih dahulu.", 400, field="effortLevel")
    if impact not in IMPACT_LEVELS or effort not in EFFORT_LEVELS:
        raise ApiError("Level dampak atau usaha tidak valid.", 400)
    checklist = _clean_checklist(raw.get("checklist"), existing["checklist"] if existing else None, actor["id"], now)
    blocker = _text(raw, "blocker", label="Kendala", max_len=1000)
    if status == "blocked" and not blocker:
        raise ApiError("Wajib mengisi detail kendala jika status action Terhambat.", 400, field="blocker")
    if status == "done" and any(not c["done"] for c in checklist):
        raise ApiError("Seluruh checklist harus dicentang sebelum action ditandai Selesai.", 400, field="status")

    fields = {
        "title": title,
        "pic": pic,
        "due": _day(raw, "due", "tenggat action"),
        "status": status,
        "impactLevel": impact,
        "effortLevel": effort,
        "expectedImpact": _text(raw, "expectedImpact", max_len=1000),
        # Kendala hanya relevan selama action Terhambat.
        "blocker": blocker if status == "blocked" else "",
        # Langkah berikutnya opsional: kosong = item checklist pertama yang belum selesai.
        "nextStep": _text(raw, "nextStep", label="Langkah berikutnya", max_len=1000)
        or next((c["text"] for c in checklist if not c["done"]), "Semua checklist selesai, tandai action Selesai."),
        "checklist": checklist,
        "updatedAt": now,
    }

    if existing:
        reason = _text(payload, "reason", required=True, label="Ringkasan update", max_len=500)
        due_changed = fields["due"] != existing.get("due")
        existing.update(fields)
        if due_changed:
            existing.pop("extension", None)  # a manual deadline change supersedes any pending request
        new_id = existing["id"]
        text = f"Action diperbarui ({new_id} · {title}): {reason}"
    else:
        new_id = _next_seq_id(ws["actions"], "ACT")
        ws["actions"].append({**fields, "id": new_id, "issue": issue["id"]})
        text = f'Action baru ditambahkan ({new_id}): "{title}" dengan PIC {_user_name(ws, pic)}.'

    _refresh_issue_status(ws, issue)
    issue["updatedAt"] = now
    _log(ws, issue["id"], actor, text, now)
    return {"actionId": new_id}


def cmd_action_delete(ws: dict[str, Any], payload: dict[str, Any], actor: dict[str, Any], now: str) -> dict[str, Any]:
    action = _find(ws["actions"], str(payload.get("actionId") or ""), "Action")
    issue = _find(ws["issues"], action["issue"], "Issue")
    if not can_manage_issue(issue, actor):
        raise ApiError("Hanya pemilik issue, OM, atau Admin yang dapat menghapus action.", 403)
    _ensure_unlocked(issue)
    reason = _text(payload, "reason", required=True, label="Alasan penghapusan", max_len=500)
    ws["actions"] = [a for a in ws["actions"] if a["id"] != action["id"]]
    remaining = [a for a in ws["actions"] if a["issue"] == issue["id"]]
    if not remaining and issue["status"] in ("active", "blocked"):
        issue["status"] = "open"
    else:
        _refresh_issue_status(ws, issue)
    issue["updatedAt"] = now
    _log(ws, issue["id"], actor, f'Action {action["id"]} "{action["title"]}" dihapus. Alasan: {reason}', now)
    return {"deletedActionId": action["id"]}


def _editable_action(ws: dict[str, Any], action_id: str, actor: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
    action = _find(ws["actions"], action_id, "Action")
    issue = _find(ws["issues"], action["issue"], "Issue")
    _ensure_unlocked(issue)
    if not can_edit_action(issue, action, actor):
        raise ApiError("Anda tidak memiliki akses mengubah checklist action ini.", 403)
    return action, issue


def cmd_checklist_toggle(ws: dict[str, Any], payload: dict[str, Any], actor: dict[str, Any], now: str) -> dict[str, Any]:
    action, issue = _editable_action(ws, str(payload.get("actionId") or ""), actor)
    check = _find(action["checklist"], str(payload.get("checkId") or ""), "Item checklist")
    done = bool(payload.get("done"))
    if check["done"] == done:
        return {"unchanged": True}
    check["done"] = done
    if done:
        note = _text(payload, "note", label="Catatan langkah", max_len=300)
        check["doneBy"], check["doneAt"] = actor["id"], now
        if note:
            check["note"] = note
        else:
            check.pop("note", None)
    else:
        for key in ("doneBy", "doneAt", "note"):
            check.pop(key, None)
    if action["status"] == "done" and not done:
        action["status"] = "doing"
    elif action["status"] == "todo" and done:
        action["status"] = "doing"
    action["updatedAt"] = now
    if issue["status"] == "open":
        issue["status"] = "active"
    issue["updatedAt"] = now
    _log(ws, issue["id"], actor, f'Checklist {"selesai (close)" if done else "dibuka kembali"}: "{check["text"]}" ({action["id"]}).', now)
    all_done = all(c["done"] for c in action["checklist"])
    return {"allChecklistDone": all_done, "actionStatus": action["status"]}


def cmd_checklist_add(ws: dict[str, Any], payload: dict[str, Any], actor: dict[str, Any], now: str) -> dict[str, Any]:
    action, issue = _editable_action(ws, str(payload.get("actionId") or ""), actor)
    text = _text(payload, "text", required=True, label="Langkah checklist", max_len=500)
    if any(c["text"].lower() == text.lower() for c in action["checklist"]):
        raise ApiError("Langkah checklist dengan teks tersebut sudah ada.", 409, field="text")
    action["checklist"].append({"id": _uid("CHK"), "text": text, "done": False})
    if action["status"] == "done":
        action["status"] = "doing"
    action["updatedAt"] = now
    issue["updatedAt"] = now
    _log(ws, issue["id"], actor, f'Item checklist baru ditambahkan pada {action["id"]}: "{text}".', now)
    return {}


def cmd_action_status(ws: dict[str, Any], payload: dict[str, Any], actor: dict[str, Any], now: str) -> dict[str, Any]:
    """Quick progress update from the PIC task card: status + blocker + next step, without the full form."""
    action, issue = _editable_action(ws, str(payload.get("actionId") or ""), actor)
    status = payload.get("status")
    if status not in VALID_ACTION_STATUS:
        raise ApiError("Status action tidak valid.", 400, field="status")
    blocker = _text(payload, "blocker", label="Kendala", max_len=1000)
    next_step = _text(payload, "nextStep", label="Langkah berikutnya", max_len=1000) or action.get("nextStep") or ""
    if status == "blocked" and not blocker:
        raise ApiError("Tuliskan kendala agar SPV/OM bisa membantu eskalasi.", 400, field="blocker")
    if status == "done" and any(not c["done"] for c in action["checklist"]):
        raise ApiError("Centang seluruh checklist terlebih dahulu sebelum menandai action Selesai.", 400, field="status")
    previous = action["status"]
    action.update({"status": status, "blocker": blocker if status == "blocked" else "", "nextStep": next_step, "updatedAt": now})
    _refresh_issue_status(ws, issue)
    issue["updatedAt"] = now
    labels = {"todo": "Belum Mulai", "doing": "Sedang Dikerjakan", "blocked": "Terhambat", "done": "Selesai"}
    note = f" Kendala: {blocker}." if status == "blocked" else ""
    _log(ws, issue["id"], actor, f"Status {action['id']} diubah {labels[previous]} → {labels[status]}.{note}", now)
    return {}


def cmd_action_extend_request(ws: dict[str, Any], payload: dict[str, Any], actor: dict[str, Any], now: str) -> dict[str, Any]:
    """The PIC asks for a later deadline; a manager approves or rejects it (the deadline is not changed yet)."""
    action, issue = _editable_action(ws, str(payload.get("actionId") or ""), actor)
    if action["status"] == "done":
        raise ApiError("Action yang sudah selesai tidak perlu perpanjangan tenggat.", 400)
    new_due = _day(payload, "newDue", "tenggat baru")
    if new_due <= action["due"]:
        raise ApiError("Tenggat baru harus lebih lambat dari tenggat saat ini.", 400, field="newDue")
    reason = _text(payload, "reason", required=True, label="Alasan perpanjangan", max_len=500)
    action["extension"] = {"due": new_due, "reason": reason, "by": actor["id"]}
    action["updatedAt"] = now
    issue["updatedAt"] = now
    _log(ws, issue["id"], actor, f"Mengajukan perpanjangan tenggat {action['id']}: {action['due']} → {new_due}. Alasan: {reason}", now)
    return {}


def cmd_action_extend_decide(ws: dict[str, Any], payload: dict[str, Any], actor: dict[str, Any], now: str) -> dict[str, Any]:
    action = _find(ws["actions"], str(payload.get("actionId") or ""), "Action")
    issue = _find(ws["issues"], action["issue"], "Issue")
    _ensure_unlocked(issue)
    if not can_manage_issue(issue, actor):
        raise ApiError("Hanya pemilik issue atau manajer yang dapat memutuskan perpanjangan tenggat.", 403)
    request = action.get("extension")
    if not request:
        raise ApiError("Tidak ada permintaan perpanjangan untuk action ini.", 400)
    if request.get("by") == actor["id"]:
        raise ApiError("Permintaan perpanjangan tidak dapat disetujui oleh pengaju sendiri.", 403)
    approve = bool(payload.get("approve"))
    note = _text(payload, "note", label="Catatan keputusan", max_len=300)
    if not approve and not note:
        raise ApiError("Tuliskan alasan penolakan agar PIC memahami keputusan.", 400, field="note")
    old_due = action["due"]
    if approve:
        action["due"] = request["due"]
    action.pop("extension", None)
    action["updatedAt"] = now
    issue["updatedAt"] = now
    verdict = f"disetujui ({old_due} → {action['due']})" if approve else f"ditolak. Alasan: {note}"
    _log(ws, issue["id"], actor, f"Perpanjangan tenggat {action['id']} {verdict}.", now)
    return {"approved": approve}


# --------------------------------------------------------------------------- discussion notes


def cmd_note_add(ws: dict[str, Any], payload: dict[str, Any], actor: dict[str, Any], now: str) -> dict[str, Any]:
    """A short free-text note on an issue, visible to everyone who can open it. Not part of the audit log."""
    issue = _find(ws["issues"], str(payload.get("issueId") or ""), "Issue")
    involved = (
        can_manage_issue(issue, actor)
        or actor.get("role") == "Analyst"  # Analyst memberi masukan data di issue mana pun lewat catatan
        or issue.get("reviewer") == actor["id"]
        or any(a["issue"] == issue["id"] and a["pic"] == actor["id"] for a in ws["actions"])
    )
    if not involved:
        raise ApiError("Hanya pemilik, pemeriksa, PIC action, atau manajer issue yang dapat menulis catatan.", 403)
    if issue["status"] == "closed":
        raise ApiError("Issue Closed adalah arsip; buka kembali issue untuk menambah catatan.", 409)
    text = _text(payload, "text", required=True, label="Catatan", max_len=1000)
    note_id = _uid("NOTE")
    ws.setdefault("notes", []).append({"id": note_id, "issue": issue["id"], "actor": actor["id"], "text": text, "at": now})
    issue["updatedAt"] = now
    return {"noteId": note_id}


def cmd_note_delete(ws: dict[str, Any], payload: dict[str, Any], actor: dict[str, Any], now: str) -> dict[str, Any]:
    notes = ws.setdefault("notes", [])
    note = _find(notes, str(payload.get("noteId") or ""), "Catatan")
    issue = _find(ws["issues"], note["issue"], "Issue")
    if note["actor"] != actor["id"] and not can_manage_issue(issue, actor):
        raise ApiError("Anda hanya dapat menghapus catatan Anda sendiri.", 403)
    if issue["status"] == "closed":
        raise ApiError("Issue Closed adalah arsip dan catatannya tidak dapat dihapus.", 409)
    ws["notes"] = [n for n in notes if n["id"] != note["id"]]
    return {}


# --------------------------------------------------------------------------- evaluation & closing


def cmd_evaluation_add(ws: dict[str, Any], payload: dict[str, Any], actor: dict[str, Any], now: str) -> dict[str, Any]:
    issue = _find(ws["issues"], str(payload.get("issueId") or ""), "Issue")
    if not can_manage_issue(issue, actor):
        raise ApiError("Evaluasi hanya dapat dicatat oleh pemilik issue, OM, atau Admin.", 403)
    _ensure_unlocked(issue)
    actual = _optional_number(payload, "actual", "Nilai aktual")
    if actual is None and has_measurable_target(issue):
        raise ApiError("Nilai aktual wajib diisi karena issue ini punya target terukur.", 400, field="actual")
    today = local_today()
    next_review = _day(payload, "nextReview", "evaluasi berikutnya")
    if next_review <= today:
        raise ApiError("Jadwal evaluasi berikutnya harus setelah hari ini.", 400, field="nextReview")
    observation = _text(payload, "observation", required=True, label="Catatan pengamatan")
    evidence = _text(payload, "evidence", required=True, label="Bukti pengukuran")
    decision = payload.get("decision")
    if decision not in EVAL_DECISIONS:
        raise ApiError("Keputusan evaluasi tidak valid.", 400, field="decision")

    eval_id = _uid("EVA")
    ws["evaluations"].append(
        {
            "id": eval_id,
            "issue": issue["id"],
            "actual": actual,
            "actualSource": (str(payload.get("actualSource") or "")[:255] or None) if payload.get("fromKpi") else None,
            "observation": observation,
            "evidence": evidence,
            "decision": decision,
            "nextReview": next_review,
            "actor": actor["id"],
            "createdAt": now,
        }
    )
    if decision == "request":
        errors = get_closing_errors(ws, issue["id"])
        if errors:
            raise ApiError(" ".join(errors), 400)
        issue["status"] = "review"
        issue["closure"] = {"requestedBy": actor["id"], "requestedAt": now, "evaluation": eval_id}
    else:
        actions = [a for a in ws["actions"] if a["issue"] == issue["id"]]
        issue["status"] = "blocked" if any(a["status"] == "blocked" for a in actions) else ("active" if actions else issue["status"])
    issue["nextReview"] = next_review
    issue["updatedAt"] = now
    decision_text = {"request": "ajukan verifikasi close", "change": "revisi/tambah action", "continue": "lanjutkan action"}[decision]
    _log(ws, issue["id"], actor, ("Evaluasi dicatat: " + (f"aktual {actual} {issue.get('unit') or ''}".rstrip() + "; " if actual is not None else "") + f"keputusan {decision_text}."), now)
    return {"evaluationId": eval_id}


def cmd_issue_decide(ws: dict[str, Any], payload: dict[str, Any], actor: dict[str, Any], now: str) -> dict[str, Any]:
    issue = _find(ws["issues"], str(payload.get("issueId") or ""), "Issue")
    kind = payload.get("kind")
    note = _text(payload, "note", required=True, label="Catatan keputusan", max_len=1000)
    requested_by = (issue.get("closure") or {}).get("requestedBy")
    today = local_today()

    if kind == "approve":
        if issue["status"] != "review":
            raise ApiError("Issue belum berstatus menunggu verifikasi close.", 409)
        if not can_approve_close(issue, actor):
            raise ApiError("Hanya pemeriksa yang ditunjuk, OM, Management, atau Admin yang dapat menyetujui close.", 403)
        if requested_by == actor["id"]:
            raise ApiError("Pemohon close dan pemberi persetujuan harus orang yang berbeda.", 403)
        errors = get_closing_errors(ws, issue["id"])
        if errors:
            raise ApiError(" ".join(errors), 400)
        issue["status"] = "closed"
        issue["closure"] = {**(issue.get("closure") or {}), "approvedBy": actor["id"], "approvedAt": now, "note": note}
        _log(ws, issue["id"], actor, f"Close disetujui resmi: {note}", now)
    elif kind == "reject":
        if issue["status"] != "review":
            raise ApiError("Issue belum menunggu verifikasi close.", 409)
        if not can_approve_close(issue, actor) or requested_by == actor["id"]:
            raise ApiError("Hanya pemeriksa yang berbeda dari pemohon yang dapat mengembalikan pengajuan.", 403)
        issue.update({"status": "active", "closure": None, "nextReview": today})
        _refresh_issue_status(ws, issue)
        _log(ws, issue["id"], actor, f"Pengajuan close dikembalikan untuk tindak lanjut: {note}", now)
    elif kind == "reopen":
        if issue["status"] != "closed":
            raise ApiError("Hanya issue Closed yang dapat dibuka kembali.", 409)
        if not can_manage_issue(issue, actor):
            raise ApiError("Hanya pemilik issue, OM, atau Admin yang dapat membuka kembali.", 403)
        issue.update({"status": "active", "closure": None, "nextReview": today})
        _refresh_issue_status(ws, issue)
        _log(ws, issue["id"], actor, f"Issue dibuka kembali (Reopen): {note}", now)
    else:
        raise ApiError("Jenis keputusan tidak dikenal.", 400)
    issue["updatedAt"] = now
    return {}


# --------------------------------------------------------------------------- reminders & admin


def cmd_reminder_log(ws: dict[str, Any], payload: dict[str, Any], actor: dict[str, Any], now: str) -> dict[str, Any]:
    issue_ids = payload.get("issueIds")
    if not isinstance(issue_ids, list) or not issue_ids or len(issue_ids) > 200:
        raise ApiError("Daftar issue pengingat tidak valid.", 400)
    target = _text(payload, "targetLabel", required=True, label="Penerima pengingat", max_len=200)
    known = {i["id"] for i in ws["issues"]}
    logged = 0
    for iid in dict.fromkeys(str(x) for x in issue_ids):
        if iid in known:
            _log(ws, iid, actor, f"Pengingat disampaikan kepada {target} oleh {actor['name']}.", now)
            logged += 1
    return {"logged": logged}


def cmd_attachment_delete(ws: dict[str, Any], payload: dict[str, Any], actor: dict[str, Any], now: str) -> dict[str, Any]:
    attachments = ws.setdefault("attachments", [])
    att = _find(attachments, str(payload.get("attachmentId") or ""), "Lampiran")
    issue = _find(ws["issues"], att["issue"], "Issue")
    if issue["status"] == "closed":
        raise ApiError("Issue Closed adalah arsip resmi; lampiran buktinya tidak dapat dihapus.", 409)
    if issue.get("reviewer") == actor["id"]:
        raise ApiError("Pemeriksa close issue ini tidak dapat menghapus lampiran bukti (pemisahan tugas).", 403)
    if att.get("uploadedBy") != actor["id"] and not can_manage_issue(issue, actor):
        raise ApiError("Lampiran hanya dapat dihapus oleh pengunggah atau pengelola issue.", 403)
    ws["attachments"] = [a for a in attachments if a["id"] != att["id"]]
    _log(ws, issue["id"], actor, f"Lampiran bukti dihapus: {att.get('fileName') or att['id']}.", now)
    return {"deletedAttachmentId": att["id"]}


def cmd_workspace_replace(ws: dict[str, Any], payload: dict[str, Any], actor: dict[str, Any], now: str) -> dict[str, Any]:
    """Admin only: import a JSON snapshot, restore the sample data, or start with an empty workspace.

    The team list (users) is never replaced here; accounts are managed in Manajemen Akun & Tim.
    """
    if not is_super_admin(actor):
        raise ApiError("Hanya Admin yang dapat mengimpor, memulihkan, atau mengosongkan workspace.", 403)
    mode = payload.get("mode")
    if mode == "clean":
        ws.update({"issues": [], "actions": [], "evaluations": [], "logs": [], "notes": [], "demo": False})
        return {"mode": mode}
    incoming = payload.get("workspace")
    if mode not in ("import", "sample") or not isinstance(incoming, dict):
        raise ApiError("Mode atau isi workspace tidak valid.", 400)
    for key in ("issues", "actions", "evaluations", "logs"):
        if not isinstance(incoming.get(key), list):
            raise ApiError(f'Koleksi "{key}" pada file tidak valid.', 400)
    ws.update({key: copy.deepcopy(incoming[key]) for key in ("issues", "actions", "evaluations", "logs")})
    ws["notes"] = copy.deepcopy(incoming.get("notes") if isinstance(incoming.get("notes"), list) else [])
    ws["demo"] = mode == "sample"
    return {"mode": mode, "issues": len(ws["issues"])}


COMMANDS: dict[str, Callable[[dict[str, Any], dict[str, Any], dict[str, Any], str], dict[str, Any]]] = {
    "issue.save": cmd_issue_save,
    "issue.delete": cmd_issue_delete,
    "issue.decide": cmd_issue_decide,
    "action.save": cmd_action_save,
    "action.delete": cmd_action_delete,
    "action.status": cmd_action_status,
    "checklist.toggle": cmd_checklist_toggle,
    "checklist.add": cmd_checklist_add,
    "note.add": cmd_note_add,
    "note.delete": cmd_note_delete,
    "action.extend_request": cmd_action_extend_request,
    "action.extend_decide": cmd_action_extend_decide,
    "evaluation.add": cmd_evaluation_add,
    "reminder.log": cmd_reminder_log,
    "attachment.delete": cmd_attachment_delete,
    "workspace.replace": cmd_workspace_replace,
}


def apply_command(ws: dict[str, Any], command_type: str, payload: dict[str, Any], actor: dict[str, Any], now: str) -> dict[str, Any]:
    handler = COMMANDS.get(command_type)
    if not handler:
        raise ApiError(f"Perintah tidak dikenal: {command_type}", 400)
    if not isinstance(payload, dict):
        raise ApiError("Isi perintah tidak valid.", 400)
    return handler(ws, payload, actor, now)
