"""Admin-only team management: create, edit, deactivate with handover, delete and reset password."""
from __future__ import annotations

import datetime as dt
import re
from typing import Any

from ..core.config import DbSettings
from ..core.database import db_transaction
from ..core.errors import ApiError
from ..core.security import hash_password
from ..domain.rules import VALID_ROLES, is_super_admin, validate_email_format
from .workspace_store import _read_workspace_on_cursor, next_revision, rebuild_reporting_lines


def _clean_manager_ids(cur: Any, target_id: str | None, manager_ids: list[str] | None, role: str) -> str | None:
    """Validate the chosen direct managers. Returns the column value, or None to fall back to the old name text."""
    if manager_ids is None:
        return None
    ids = [str(i) for i in dict.fromkeys(manager_ids) if str(i).strip()]
    if not ids:
        return ""
    if role == "Admin":
        raise ApiError("Akun Admin tidak masuk struktur tim, jadi tidak punya atasan.", 400, field="managerIds")
    cur.execute("SELECT id, name, role, is_active, manager_ids, reports_to FROM users")
    rows = {r["id"]: r for r in cur.fetchall()}
    for mid in ids:
        m = rows.get(mid)
        if not m:
            raise ApiError("Atasan yang dipilih tidak ditemukan.", 400, field="managerIds")
        if mid == target_id:
            raise ApiError("Seseorang tidak bisa menjadi atasan dirinya sendiri.", 400, field="managerIds")
        if m["role"] == "Admin":
            raise ApiError("Admin sistem tidak bisa dipilih sebagai atasan.", 400, field="managerIds")
        if not m["is_active"]:
            raise ApiError(f"{m['name']} sudah nonaktif, tidak bisa dipilih sebagai atasan.", 400, field="managerIds")
    if target_id:
        # No loops: a manager may not sit anywhere below the person in the reporting line.
        parents = {
            uid: [p for p in str(r["manager_ids"] or "").split(",") if p] for uid, r in rows.items()
        }
        below, frontier = set(), [target_id]
        while frontier:
            current = frontier.pop()
            for uid, ps in parents.items():
                if current in ps and uid not in below:
                    below.add(uid)
                    frontier.append(uid)
        for mid in ids:
            if mid in below:
                raise ApiError(
                    f"{rows[mid]['name']} adalah bawahan (langsung atau tidak langsung) dari akun ini, jadi tidak bisa menjadi atasannya.",
                    400,
                    field="managerIds",
                )
    return ",".join(ids)

def create_user_account(
    actor: dict[str, Any],
    name: str,
    username: str,
    password: str,
    role: str,
    site: str,
    email: str = "",
    title: str = "",
    channel: str = "",
    reports_to: str = "",
    manager_ids: list[str] | None = None,
    settings: DbSettings | None = None,
) -> dict[str, Any]:
    if not is_super_admin(actor):
        raise ApiError("Hanya akun Administrator (admin) yang dapat menambah atau mengelola akun tim.", 403)
    clean_name = name.strip()
    clean_username = username.strip().lower()
    clean_site = site.strip()
    if not clean_name or not clean_site:
        raise ApiError("Nama dan lokasi/site PIC wajib diisi.", 400)
    if not re.match(r"^[a-z0-9._-]{3,40}$", clean_username):
        raise ApiError("Username harus 3–40 karakter (huruf kecil, angka, titik, garis bawah, atau strip).", 400)
    clean_email = validate_email_format(email if email.strip() else f"{clean_username}@momentum.ops")
    if role not in VALID_ROLES:
        raise ApiError("Role tidak valid.", 400)
    if len(password) < 8:
        raise ApiError("Password awal minimal 8 karakter.", 400)

    pw_hash = hash_password(password)
    base_id = f"pic-{re.sub(r'[^a-z0-9-]+', '-', clean_username).strip('-')}"

    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM users WHERE username = %s", (clean_username,))
            if cur.fetchone():
                raise ApiError(f'Username "{clean_username}" sudah digunakan.', 409, field="username")
            cur.execute("SELECT id FROM users WHERE LOWER(email) = %s", (clean_email,))
            if cur.fetchone():
                raise ApiError(f'Email "{clean_email}" sudah digunakan.', 409, field="email")

            new_id = base_id
            suffix = 2
            while True:
                cur.execute("SELECT id FROM users WHERE id = %s", (new_id,))
                if not cur.fetchone():
                    break
                new_id = f"{base_id}-{suffix}"
                suffix += 1

            cur.execute("SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order FROM users")
            next_order = int(cur.fetchone()["next_order"])
            effective_title = title.strip() or role
            managers_value = _clean_manager_ids(cur, None, manager_ids, role)
            cur.execute(
                """
                INSERT INTO users (id, username, email, password_hash, name, title, role, channel, site, reports_to, manager_ids, is_active, sort_order)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 1, %s)
                """,
                (
                    new_id,
                    clean_username,
                    clean_email,
                    pw_hash,
                    clean_name,
                    effective_title,
                    role,
                    channel.strip(),
                    clean_site,
                    reports_to.strip(),
                    managers_value,
                    next_order,
                ),
            )
            rebuild_reporting_lines(cur)
            next_revision(cur)
            ws = _read_workspace_on_cursor(cur)
            return {"createdId": new_id, "workspace": ws}


def update_user_account(
    actor: dict[str, Any],
    target_user_id: str,
    name: str,
    username: str,
    role: str,
    site: str,
    email: str = "",
    title: str = "",
    channel: str = "",
    reports_to: str = "",
    manager_ids: list[str] | None = None,
    settings: DbSettings | None = None,
) -> dict[str, Any]:
    if not is_super_admin(actor):
        raise ApiError("Hanya akun Administrator (admin) yang dapat mengubah struktur & akun tim.", 403)
    clean_name = name.strip()
    clean_username = username.strip().lower()
    clean_site = site.strip()
    if not clean_name or not clean_site:
        raise ApiError("Nama dan lokasi/site PIC wajib diisi.", 400)
    if not re.match(r"^[a-z0-9._-]{3,40}$", clean_username):
        raise ApiError("Username harus 3–40 karakter (huruf kecil, angka, titik, garis bawah, atau strip).", 400)
    clean_email = validate_email_format(email if email.strip() else f"{clean_username}@momentum.ops")
    if role not in VALID_ROLES:
        raise ApiError("Role tidak valid.", 400)

    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id, role, is_active FROM users WHERE id = %s FOR UPDATE", (target_user_id,))
            target = cur.fetchone()
            if not target:
                raise ApiError("Akun PIC tidak ditemukan.", 404)

            if target["role"] == "Admin" and role != "Admin" and target["is_active"]:
                cur.execute("SELECT COUNT(*) AS cnt FROM users WHERE role = 'Admin' AND is_active = 1")
                if int(cur.fetchone()["cnt"]) <= 1:
                    raise ApiError("Tidak dapat mengubah role satu-satunya Admin aktif di sistem.", 400)

            cur.execute("SELECT id FROM users WHERE username = %s AND id != %s", (clean_username, target_user_id))
            if cur.fetchone():
                raise ApiError(f'Username "{clean_username}" sudah dipakai akun lain.', 409, field="username")
            cur.execute("SELECT id FROM users WHERE LOWER(email) = %s AND id != %s", (clean_email, target_user_id))
            if cur.fetchone():
                raise ApiError(f'Email "{clean_email}" sudah dipakai akun lain.', 409, field="email")

            effective_title = title.strip() or role
            managers_value = _clean_manager_ids(cur, target_user_id, manager_ids, role)
            if managers_value is None:
                # Old client sent only the name text: re-resolve it to account IDs.
                cur.execute("UPDATE users SET manager_ids = NULL WHERE id = %s", (target_user_id,))
            else:
                cur.execute("UPDATE users SET manager_ids = %s WHERE id = %s", (managers_value, target_user_id))
            cur.execute(
                """
                UPDATE users
                SET name=%s, username=%s, email=%s, role=%s, title=%s, channel=%s, site=%s, reports_to=%s
                WHERE id=%s
                """,
                (
                    clean_name,
                    clean_username,
                    clean_email,
                    role,
                    effective_title,
                    channel.strip(),
                    clean_site,
                    reports_to.strip(),
                    target_user_id,
                ),
            )
            rebuild_reporting_lines(cur)
            next_revision(cur)
            return _read_workspace_on_cursor(cur)


def set_user_active_status(
    actor: dict[str, Any],
    target_user_id: str,
    is_active: bool,
    handover_to_user_id: str | None = None,
    settings: DbSettings | None = None,
) -> dict[str, Any]:
    if not is_super_admin(actor):
        raise ApiError("Hanya akun Administrator (admin) yang dapat menonaktifkan atau mengaktifkan akun.", 403)
    if not is_active and target_user_id == actor["id"]:
        raise ApiError("Anda tidak dapat menonaktifkan akun Admin yang sedang digunakan login.", 400)

    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id, name, role, is_active FROM users WHERE id = %s FOR UPDATE", (target_user_id,))
            target = cur.fetchone()
            if not target:
                raise ApiError("Akun PIC tidak ditemukan.", 404)

            if not is_active and target["role"] == "Admin":
                cur.execute("SELECT COUNT(*) AS cnt FROM users WHERE role = 'Admin' AND is_active = 1")
                if int(cur.fetchone()["cnt"]) <= 1:
                    raise ApiError("Tidak dapat menonaktifkan satu-satunya Admin aktif.", 400)

            now_iso = dt.datetime.now(dt.timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")

            if not is_active:
                # Count open responsibilities
                cur.execute(
                    "SELECT id, owner_id, reviewer_id FROM issues WHERE status != 'closed' AND (owner_id = %s OR reviewer_id = %s)",
                    (target_user_id, target_user_id),
                )
                open_issues = cur.fetchall()

                cur.execute(
                    """
                    SELECT a.id, a.issue_id
                    FROM actions a
                    JOIN issues i ON i.id = a.issue_id
                    WHERE a.pic_id = %s AND a.status != 'done' AND i.status != 'closed'
                    """,
                    (target_user_id,),
                )
                open_actions = cur.fetchall()

                if (open_issues or open_actions) and not handover_to_user_id:
                    raise ApiError(
                        "PIC ini masih memegang issue atau action aktif. Pilih PIC Pengganti untuk serah terima tugas terlebih dahulu.",
                        400,
                    )

                if handover_to_user_id:
                    if handover_to_user_id == target_user_id:
                        raise ApiError("PIC pengganti harus berbeda dari akun yang dinonaktifkan.", 400)
                    cur.execute("SELECT id, name, is_active FROM users WHERE id = %s", (handover_to_user_id,))
                    replacement = cur.fetchone()
                    if not replacement or not replacement["is_active"]:
                        raise ApiError("PIC pengganti tidak ditemukan atau tidak aktif.", 400)

                    touched_issues: set[str] = set()
                    # Reassign active actions
                    for act_row in open_actions:
                        cur.execute("UPDATE actions SET pic_id = %s, updated_at = %s WHERE id = %s", (handover_to_user_id, now_iso, act_row["id"]))
                        touched_issues.add(act_row["issue_id"])

                    # Reassign open issue owner/reviewer safely preserving owner != reviewer
                    cur.execute("SELECT id FROM users WHERE role IN ('OM', 'Management', 'Admin') AND is_active = 1 AND id != %s ORDER BY sort_order ASC LIMIT 1", (handover_to_user_id,))
                    fallback_rev_row = cur.fetchone()
                    fallback_reviewer = fallback_rev_row["id"] if fallback_rev_row else actor["id"]

                    for iss_row in open_issues:
                        new_owner = handover_to_user_id if iss_row["owner_id"] == target_user_id else iss_row["owner_id"]
                        new_reviewer = handover_to_user_id if iss_row["reviewer_id"] == target_user_id else iss_row["reviewer_id"]
                        if new_owner == new_reviewer:
                            new_reviewer = fallback_reviewer if fallback_reviewer != new_owner else actor["id"]
                        cur.execute(
                            "UPDATE issues SET owner_id = %s, reviewer_id = %s, updated_at = %s WHERE id = %s",
                            (new_owner, new_reviewer, now_iso, iss_row["id"]),
                        )
                        touched_issues.add(iss_row["id"])

                    if touched_issues:
                        cur.execute("SELECT COALESCE(MAX(sort_order), 0) AS max_ord FROM audit_logs")
                        next_ord = int(cur.fetchone()["max_ord"]) + 1
                        for idx, iss_id in enumerate(sorted(touched_issues)):
                            log_id = f"LOG-HO-{int(dt.datetime.now().timestamp()*1000)}-{idx}"
                            cur.execute(
                                """
                                INSERT INTO audit_logs (id, issue_id, actor_id, log_text, logged_at, sort_order)
                                VALUES (%s, %s, %s, %s, %s, %s)
                                """,
                                (
                                    log_id,
                                    iss_id,
                                    actor["id"],
                                    f"Serah terima tugas PIC dari {target['name']} kepada {replacement['name']} (penyesuaian struktur tim oleh Admin).",
                                    now_iso,
                                    next_ord + idx,
                                ),
                            )

                cur.execute("DELETE FROM auth_sessions WHERE user_id = %s", (target_user_id,))

            cur.execute("UPDATE users SET is_active = %s WHERE id = %s", (1 if is_active else 0, target_user_id))
            next_revision(cur)
            return _read_workspace_on_cursor(cur)


def delete_user_account(
    actor: dict[str, Any],
    target_user_id: str,
    transfer_to_user_id: str | None = None,
    settings: DbSettings | None = None,
) -> dict[str, Any]:
    if not is_super_admin(actor):
        raise ApiError("Hanya akun Administrator (admin) yang dapat menghapus akun dari sistem.", 403)
    if target_user_id == actor["id"]:
        raise ApiError("Anda tidak dapat menghapus akun Admin yang sedang digunakan login.", 400)

    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id, name, role FROM users WHERE id = %s FOR UPDATE", (target_user_id,))
            target = cur.fetchone()
            if not target:
                raise ApiError("Akun PIC tidak ditemukan.", 404)

            if target["role"] == "Admin":
                cur.execute("SELECT COUNT(*) AS cnt FROM users WHERE role = 'Admin' AND is_active = 1 AND id != %s", (target_user_id,))
                if int(cur.fetchone()["cnt"]) == 0:
                    raise ApiError("Tidak dapat menghapus satu-satunya akun Admin aktif.", 400)

            cur.execute("SELECT COUNT(*) AS c FROM issues WHERE owner_id = %s OR reviewer_id = %s OR closure_requested_by = %s OR closure_approved_by = %s", (target_user_id, target_user_id, target_user_id, target_user_id))
            iss_refs = int(cur.fetchone()["c"])
            cur.execute("SELECT COUNT(*) AS c FROM actions WHERE pic_id = %s", (target_user_id,))
            act_refs = int(cur.fetchone()["c"])
            cur.execute("SELECT COUNT(*) AS c FROM evaluations WHERE actor_id = %s", (target_user_id,))
            eval_refs = int(cur.fetchone()["c"])
            cur.execute("SELECT COUNT(*) AS c FROM audit_logs WHERE actor_id = %s", (target_user_id,))
            log_refs = int(cur.fetchone()["c"])

            total_refs = iss_refs + act_refs + eval_refs + log_refs
            if total_refs > 0:
                if not transfer_to_user_id or transfer_to_user_id == target_user_id:
                    raise ApiError(
                        f"Akun ini memiliki {total_refs} keterkaitan data/riwayat. Pilih PIC Pengganti untuk mengalihkan kepemilikan data sebelum dihapus permanen, atau gunakan fitur Nonaktifkan.",
                        400,
                    )
                cur.execute("SELECT id, is_active FROM users WHERE id = %s", (transfer_to_user_id,))
                rep = cur.fetchone()
                if not rep:
                    raise ApiError("PIC pengganti tidak ditemukan.", 400)

                cur.execute("SELECT id FROM users WHERE role IN ('OM', 'Management', 'Admin') AND id NOT IN (%s, %s) LIMIT 1", (target_user_id, transfer_to_user_id))
                alt_row = cur.fetchone()
                alt_reviewer = alt_row["id"] if alt_row else actor["id"]

                cur.execute("SELECT id, owner_id, reviewer_id FROM issues WHERE owner_id = %s OR reviewer_id = %s", (target_user_id, target_user_id))
                for ir in cur.fetchall():
                    no = transfer_to_user_id if ir["owner_id"] == target_user_id else ir["owner_id"]
                    nr = transfer_to_user_id if ir["reviewer_id"] == target_user_id else ir["reviewer_id"]
                    if no == nr:
                        nr = alt_reviewer if alt_reviewer != no else actor["id"]
                    cur.execute("UPDATE issues SET owner_id = %s, reviewer_id = %s WHERE id = %s", (no, nr, ir["id"]))

                cur.execute("UPDATE issues SET closure_requested_by = %s WHERE closure_requested_by = %s", (transfer_to_user_id, target_user_id))
                cur.execute("UPDATE issues SET closure_approved_by = %s WHERE closure_approved_by = %s", (transfer_to_user_id, target_user_id))
                cur.execute("UPDATE actions SET pic_id = %s WHERE pic_id = %s", (transfer_to_user_id, target_user_id))
                cur.execute("UPDATE evaluations SET actor_id = %s WHERE actor_id = %s", (transfer_to_user_id, target_user_id))
                cur.execute("UPDATE audit_logs SET actor_id = %s WHERE actor_id = %s", (transfer_to_user_id, target_user_id))

            cur.execute("DELETE FROM auth_sessions WHERE user_id = %s", (target_user_id,))
            cur.execute("DELETE FROM users WHERE id = %s", (target_user_id,))

            now_iso = dt.datetime.now(dt.timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
            rebuild_reporting_lines(cur)
            next_revision(cur)
            return _read_workspace_on_cursor(cur)


def admin_reset_user_password(
    actor: dict[str, Any],
    target_user_id: str,
    new_password: str,
    settings: DbSettings | None = None,
) -> None:
    if not is_super_admin(actor):
        raise ApiError("Hanya akun Administrator (admin) yang dapat mereset password PIC.", 403)
    if len(new_password) < 8:
        raise ApiError("Password baru minimal 8 karakter.", 400)
    pw_hash = hash_password(new_password)
    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            cur.execute("UPDATE users SET password_hash = %s WHERE id = %s", (pw_hash, target_user_id))
            if cur.rowcount == 0:
                raise ApiError("Akun PIC tidak ditemukan.", 404)
            cur.execute("DELETE FROM auth_sessions WHERE user_id = %s", (target_user_id,))
