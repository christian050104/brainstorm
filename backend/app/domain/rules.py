"""Business rules shared by every service: roles, permissions, validation and closing criteria."""
from __future__ import annotations

import datetime as dt
import math
import re
from typing import Any

from ..core.errors import ApiError

VALID_ROLES = {"Admin", "Management", "OM", "Analyst", "Expert", "IT", "SPV", "Support", "TL", "Agent"}


VALID_ISSUE_STATUS = {"open", "active", "blocked", "review", "closed"}


VALID_ACTION_STATUS = {"todo", "doing", "blocked", "done"}

KNOWN_USERNAMES = {
    "sys-admin": "admin",
    "analyst-jhon": "jhon",
    "om-jolly": "jolly",
    "expert-tri": "tri",
    "it-wawan": "wawan",
    "koord-harry": "harry",
    "koord-azhrina": "azhrina",
    "admin-rahmat": "rahmat",
    "admin-ismail": "ismail",
    "leader-apul": "apul",
    "leader-antra": "antra",
    "leader-ridho": "ridho",
    "leader-ricky": "ricky",
    "leader-hamzah": "hamzah",
    "leader-arif": "arif",
    "leader-chea": "chea",
}


EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def validate_email_format(email: str) -> str:
    clean = email.strip().lower()
    if not clean or len(clean) > 160 or not EMAIL_REGEX.match(clean):
        raise ApiError("Format email tidak valid (contoh: nama@momentum.ops).", 400, field="email")
    return clean


def validate_avatar_data_url(avatar_url: str | None) -> str | None:
    if avatar_url is None:
        return None
    clean = avatar_url.strip()
    if not clean:
        return None
    allowed_prefixes = (
        "data:image/jpeg;base64,",
        "data:image/png;base64,",
        "data:image/webp;base64,",
    )
    if not clean.startswith(allowed_prefixes):
        raise ApiError("Format foto profil harus berupa gambar JPG, PNG, atau WebP.", 400, field="avatarUrl")
    if len(clean) > 700_000:
        raise ApiError("Ukuran foto profil terlalu besar (maksimal ~500 KB setelah kompresi).", 400, field="avatarUrl")
    return clean


def valid_day(val: Any) -> bool:
    if not isinstance(val, str) or not re.match(r"^\d{4}-\d{2}-\d{2}$", val):
        return False
    try:
        parsed = dt.date.fromisoformat(val)
        return parsed.isoformat() == val
    except ValueError:
        return False


def derive_username(user_obj: dict[str, Any], taken: set[str]) -> str:
    explicit = str(user_obj.get("username") or "").strip().lower()
    if explicit and re.match(r"^[a-z0-9._-]{3,40}$", explicit) and explicit not in taken:
        return explicit
    uid_val = str(user_obj.get("id") or "")
    if uid_val in KNOWN_USERNAMES and KNOWN_USERNAMES[uid_val] not in taken:
        return KNOWN_USERNAMES[uid_val]
    raw_name = str(user_obj.get("name") or "user").lower()
    base = re.sub(r"[^a-z0-9]+", "", raw_name.split()[0]) or "pic"
    if len(base) < 3:
        base = re.sub(r"[^a-z0-9]+", "", raw_name) or "picuser"
    candidate = base[:32]
    suffix = 2
    while candidate in taken:
        candidate = f"{base[:28]}{suffix}"
        suffix += 1
    return candidate


def is_super_admin(user: dict[str, Any]) -> bool:
    return user.get("role") == "Admin"


def is_admin_role(user: dict[str, Any]) -> bool:
    # Analyst is a data monitor: sees everything and may comment, but does not manage other people's issues.
    return user.get("role") in ("Admin", "OM", "Management")


# Issues are created by the OM (assigning anyone who reports directly to them) or a Koordinator (SPV, assigning their
# own team). The creator automatically becomes the close reviewer. Mirrors frontend/src/lib/domain/opsEngine.js.
ISSUE_CREATOR_ROLES = ("OM", "SPV")


def can_create_issue(actor: dict[str, Any]) -> bool:
    return actor.get("role") in ISSUE_CREATOR_ROLES


def reports_to_names(text: Any) -> list[str]:
    parts = re.split(r"\s*(?:/|&|,|\bdan\b)\s*", str(text or ""), flags=re.IGNORECASE)
    return [p.strip().lower() for p in parts if p.strip()]


def resolve_manager_names(text: Any, users: list[dict[str, Any]], self_id: str | None = None) -> list[str]:
    """Old free-text "melapor ke" (names) -> account IDs. Unknown names are dropped."""
    by_name = {str(u.get("name") or "").strip().lower(): u["id"] for u in users}
    ids: list[str] = []
    for name in reports_to_names(text):
        uid = by_name.get(name)
        if uid and uid != self_id and uid not in ids:
            ids.append(uid)
    return ids


def manager_ids_of(user: dict[str, Any], users: list[dict[str, Any]]) -> list[str]:
    """Atasan langsung: stored account IDs; falls back to matching the old name text when not converted yet."""
    ids = user.get("managerIds")
    if isinstance(ids, list):
        return ids
    return resolve_manager_names(user.get("reportsTo"), users, user.get("id"))


def direct_reports(users: list[dict[str, Any]], manager: dict[str, Any] | None) -> list[dict[str, Any]]:
    if not manager or not manager.get("id"):
        return []
    return [
        u for u in users
        if u.get("id") != manager.get("id")
        and u.get("isActive", True) is not False
        and u.get("role") != "Admin"
        and manager["id"] in manager_ids_of(u, users)
    ]


def can_manage_issue(issue: dict[str, Any], actor: dict[str, Any]) -> bool:
    return is_admin_role(actor) or issue.get("owner") == actor.get("id")


def can_approve_close(issue: dict[str, Any], actor: dict[str, Any]) -> bool:
    return actor.get("role") in ("Admin", "OM", "Management") or issue.get("reviewer") == actor.get("id")


def can_edit_action(issue: dict[str, Any], action: dict[str, Any], actor: dict[str, Any]) -> bool:
    return can_manage_issue(issue, actor) or action.get("pic") == actor.get("id")


def _finite(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return number if math.isfinite(number) else None


def has_measurable_target(issue: dict[str, Any]) -> bool:
    """Indikator hasil terukur is optional: only issues with a numeric target and a direction are measured."""
    return _finite(issue.get("target")) is not None and issue.get("direction") in ("up", "down")


def is_target_met(issue: dict[str, Any], evaluation: dict[str, Any] | None) -> bool:
    if not evaluation or not has_measurable_target(issue):
        return False
    actual = _finite(evaluation.get("actual"))
    if actual is None:
        return False
    target = float(issue["target"])
    return actual >= target if issue["direction"] == "up" else actual <= target


def latest_eval_for_issue(evaluations: list[dict[str, Any]], issue_id: str) -> dict[str, Any] | None:
    subset = [e for e in evaluations if e.get("issue") == issue_id]
    if not subset:
        return None
    subset.sort(key=lambda e: (str(e.get("createdAt") or ""), str(e.get("id") or "")), reverse=True)
    return subset[0]


def get_closing_errors(workspace: dict[str, Any], issue_id: str) -> list[str]:
    issue = next((i for i in workspace["issues"] if i["id"] == issue_id), None)
    if not issue:
        return ["Issue tidak ditemukan."]
    errors: list[str] = []
    actions = [a for a in workspace["actions"] if a["issue"] == issue_id]
    latest_eval = latest_eval_for_issue(workspace["evaluations"], issue_id)
    if not actions:
        errors.append("Tambahkan minimal 1 action improvement beserta PIC.")
    if any(
        a.get("status") != "done"
        or not a.get("checklist")
        or any(not c.get("done") for c in a["checklist"])
        for a in actions
    ):
        errors.append("Seluruh action dan item checklist PIC harus diselesaikan (100% close).")
    if not latest_eval or not str(latest_eval.get("evidence") or "").strip():
        errors.append("Catat evaluasi hasil terbaru lengkap dengan bukti pengukuran.")
    if latest_eval and has_measurable_target(issue) and not is_target_met(issue, latest_eval):
        errors.append("Aktual evaluasi belum mencapai target.")
    return errors


def validate_workspace_payload(candidate: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(candidate, dict) or candidate.get("schema") not in (1, 2):
        raise ApiError("Struktur atau versi workspace tidak valid.", 400)

    for key in ("users", "issues", "actions", "evaluations", "logs"):
        if not isinstance(candidate.get(key), list) or len(candidate[key]) > 10000:
            raise ApiError(f'Koleksi "{key}" tidak valid.', 400)

    users = candidate["users"]
    if not users:
        raise ApiError("Daftar pengguna/PIC tidak boleh kosong.", 400)

    user_ids: set[str] = set()
    for u in users:
        uid_val = str(u.get("id") or "").strip()
        name_val = str(u.get("name") or "").strip()
        role_val = str(u.get("role") or "").strip()
        if not uid_val or uid_val in user_ids or not name_val or role_val not in VALID_ROLES:
            raise ApiError("Identitas atau peran PIC tidak valid/duplikat.", 400)
        user_ids.add(uid_val)

    issue_ids: set[str] = set()
    for i in candidate["issues"]:
        iid = str(i.get("id") or "").strip()
        if not iid or iid in issue_ids:
            raise ApiError("ID issue kosong atau duplikat.", 400)
        issue_ids.add(iid)
        for req_field in ("title", "category", "location", "evidence", "closeCriteria"):
            if not str(i.get(req_field) or "").strip():
                raise ApiError(f'Field issue "{req_field}" wajib diisi.', 400)
        if i.get("status") not in VALID_ISSUE_STATUS:
            raise ApiError(f'Status issue tidak valid: {i.get("status")}', 400)
        if i.get("owner") not in user_ids or i.get("reviewer") not in user_ids:
            raise ApiError(f"PIC pemilik/pemeriksa pada {iid} tidak terdaftar.", 400)
        if i.get("owner") == i.get("reviewer"):
            raise ApiError(f"Pemilik dan pemeriksa {iid} harus berbeda.", 400)
        if i.get("direction") not in ("up", "down", "", None) or int(i.get("cadence") or 0) not in (1, 7, 14):
            raise ApiError(f"Arah target atau ritme evaluasi pada {iid} tidak valid.", 400)
        if not valid_day(i.get("due")) or not valid_day(i.get("nextReview")):
            raise ApiError(f"Format tanggal pada {iid} tidak valid.", 400)
        for num_field in ("baseline", "target"):
            if i.get(num_field) not in (None, "") and _finite(i.get(num_field)) is None:
                raise ApiError(f"Baseline/target pada {iid} harus berupa angka.", 400)

    action_ids: set[str] = set()
    for a in candidate["actions"]:
        aid = str(a.get("id") or "").strip()
        if not aid or aid in action_ids or a.get("issue") not in issue_ids:
            raise ApiError("Action tidak valid atau kehilangan referensi issue.", 400)
        action_ids.add(aid)
        if not str(a.get("title") or "").strip():
            raise ApiError(f"Judul action {aid} wajib diisi.", 400)
        if a.get("pic") not in user_ids:
            raise ApiError(f"PIC pada action {aid} tidak terdaftar.", 400)
        if a.get("status") not in VALID_ACTION_STATUS or not valid_day(a.get("due")):
            raise ApiError(f"Status atau tenggat pada action {aid} tidak valid.", 400)
        checks = a.get("checklist")
        if not isinstance(checks, list) or len(checks) == 0:
            raise ApiError(f"Action {aid} harus memiliki minimal 1 item checklist.", 400)
        cids: set[str] = set()
        for c in checks:
            cid = str(c.get("id") or "").strip()
            if not cid or cid in cids or not str(c.get("text") or "").strip() or not isinstance(c.get("done"), bool):
                raise ApiError(f"Checklist pada {aid} tidak valid atau duplikat.", 400)
            cids.add(cid)
        if a.get("status") == "done" and any(not c.get("done") for c in checks):
            raise ApiError(f"Action {aid} berstatus selesai tetapi masih ada checklist yang belum dicentang.", 400)
        if a.get("status") == "blocked" and not str(a.get("blocker") or "").strip():
            raise ApiError(f"Action {aid} terhambat wajib mencantumkan alasan kendala.", 400)

    eval_ids: set[str] = set()
    for e in candidate["evaluations"]:
        eid = str(e.get("id") or "").strip()
        if not eid or eid in eval_ids or e.get("issue") not in issue_ids:
            raise ApiError("Data evaluasi tidak valid atau duplikat.", 400)
        eval_ids.add(eid)
        if e.get("actual") not in (None, "") and _finite(e.get("actual")) is None:
            raise ApiError("Nilai aktual evaluasi harus berupa angka.", 400)
        if not valid_day(e.get("nextReview")) or e.get("actor") not in user_ids:
            raise ApiError("Tanggal atau pelaku evaluasi tidak valid.", 400)

    for lg in candidate["logs"]:
        if not lg.get("id") or lg.get("issue") not in issue_ids or lg.get("actor") not in user_ids:
            raise ApiError("Data riwayat audit tidak valid.", 400)

    notes = candidate.get("notes", [])
    if not isinstance(notes, list) or len(notes) > 20000:
        raise ApiError('Koleksi "notes" tidak valid.', 400)
    for n in notes:
        if not n.get("id") or n.get("issue") not in issue_ids or n.get("actor") not in user_ids or not str(n.get("text") or "").strip():
            raise ApiError("Data catatan issue tidak valid.", 400)

    return candidate
