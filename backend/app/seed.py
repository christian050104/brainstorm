"""Database setup: run SQL migrations, seed the first workspace from data/workspace.json, ensure the admin account.

Run manually with:  python -m backend.app.seed
"""
from __future__ import annotations

import datetime as dt
import json
import os
import secrets
from pathlib import Path

from .core.config import DbSettings, WORKSPACE_JSON_PATH
from .core.database import apply_sql_migrations, db_transaction
from .core.security import hash_password
from .services.workspace_store import rebuild_reporting_lines
from .domain.rules import KNOWN_USERNAMES, derive_username, validate_workspace_payload
from .services.workspace_store import _persist_workspace_records

LOCAL_CREDS_DIR = Path.home() / ".momentum-ops"
LOCAL_LOGIN_DOC = LOCAL_CREDS_DIR / "login-accounts.md"

SUPER_ADMIN_SEED = {
    "id": "sys-admin",
    "username": "admin",
    "email": "admin@momentum.ops",
    "name": "Administrator Sistem",
    "title": "System Administrator",
    "role": "Admin",
    "channel": "System & Account Management",
    "site": "Area 1 · All System",
    "reportsTo": "Management & Operation Manager",
}


def get_or_create_initial_password() -> str:
    env_pw = os.environ.get("MOMENTUM_INITIAL_PASSWORD", "").strip()
    if len(env_pw) >= 8:
        return env_pw

    pw_file = LOCAL_CREDS_DIR / "app-initial-password.txt"
    if pw_file.exists():
        saved = pw_file.read_text(encoding="utf-8").strip()
        if len(saved) >= 8:
            return saved

    LOCAL_CREDS_DIR.mkdir(parents=True, exist_ok=True)
    generated = f"Momentum#{secrets.token_hex(4)}"
    pw_file.write_text(generated, encoding="utf-8")
    return generated


def write_local_accounts_guide(users: list[dict], initial_password: str) -> None:
    if os.environ.get("MOMENTUM_SKIP_LOGIN_GUIDE"):
        return
    LOCAL_CREDS_DIR.mkdir(parents=True, exist_ok=True)
    taken: set[str] = set()
    lines = [
        "# Akun Login Lokal — Momentum Ops (MySQL 8.4)",
        "",
        "File ini disimpan secara privat di luar repository Git.",
        "Gunakan salah satu akun berikut di halaman Login (`http://localhost:3000/login`):",
        "",
        f"- **Password Awal Lokal (Semua Akun Seed & Admin):** `{initial_password}`",
        "- **Akun Super Admin (`admin`):** memiliki akses penuh ke seluruh modul operasional **serta** menu khusus **Manajemen Akun & Tim** (tambah tim baru, mutasi jabatan/regional, reset password, dan offboarding/pengurangan tim).",
        "- Setelah login, klik **Avatar Profil (bulat)** di pojok kanan atas Navbar untuk mengubah **Foto Profil**, **Email/Nama**, atau **Password**.",
        "",
        "| Email Login | Username | Nama Lengkap | Jabatan | Role Sistem |",
        "|---|---|---|---|---|",
    ]
    # Put admin first in the documentation table for visibility
    ordered = sorted(users, key=lambda x: (0 if x.get("role") == "Admin" else 1))
    for u in ordered:
        uname = u.get("username") or KNOWN_USERNAMES.get(u["id"]) or derive_username(u, taken)
        taken.add(uname)
        uemail = u.get("email") or f"{uname}@momentum.ops"
        lines.append(f"| `{uemail}` | `{uname}` | {u['name']} | {u.get('title') or u['role']} | `{u['role']}` |")

    LOCAL_LOGIN_DOC.write_text("\n".join(lines) + "\n", encoding="utf-8")


def bootstrap_mysql_from_json(settings: DbSettings | None = None) -> dict[str, int | bool | str]:
    applied = apply_sql_migrations(settings)
    initial_pw = get_or_create_initial_password()

    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT COUNT(*) AS cnt FROM users")
            existing_users_count = int(cur.fetchone()["cnt"])

            if existing_users_count > 0:
                # Atasan langsung: convert old name text to account IDs once, keep display names fresh.
                rebuild_reporting_lines(cur)
                # Ensure dedicated Super Admin account ('sys-admin' / username 'admin') exists
                cur.execute("SELECT id FROM users WHERE id = 'sys-admin' OR username = 'admin'")
                admin_added = False
                if not cur.fetchone():
                    cur.execute("SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_ord FROM users")
                    next_ord = int(cur.fetchone()["next_ord"])
                    pw_hash = hash_password(initial_pw)
                    cur.execute(
                        """
                        INSERT INTO users (id, username, email, password_hash, name, title, role, channel, site, reports_to, is_active, sort_order)
                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 1, %s)
                        """,
                        (
                            SUPER_ADMIN_SEED["id"],
                            SUPER_ADMIN_SEED["username"],
                            SUPER_ADMIN_SEED["email"],
                            pw_hash,
                            SUPER_ADMIN_SEED["name"],
                            SUPER_ADMIN_SEED["title"],
                            SUPER_ADMIN_SEED["role"],
                            SUPER_ADMIN_SEED["channel"],
                            SUPER_ADMIN_SEED["site"],
                            SUPER_ADMIN_SEED["reportsTo"],
                            next_ord,
                        ),
                    )
                    now_rev = dt.datetime.now(dt.timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
                    cur.execute("UPDATE workspace_meta SET updated_on_server_at = %s WHERE id = 1", (now_rev,))
                    admin_added = True

                cur.execute("SELECT id, username, email, name, title, role FROM users ORDER BY sort_order ASC")
                all_users = cur.fetchall()
                write_local_accounts_guide(all_users, initial_pw)

                cur.execute("SELECT COUNT(*) AS icnt FROM issues")
                return {
                    "migrated_now": False,
                    "admin_bootstrapped": admin_added,
                    "applied_sql": len(applied),
                    "users": len(all_users),
                    "issues": int(cur.fetchone()["icnt"]),
                }

            if not WORKSPACE_JSON_PATH.exists():
                raise RuntimeError(f"File seed awal tidak ditemukan di {WORKSPACE_JSON_PATH}")

            raw_ws = json.loads(WORKSPACE_JSON_PATH.read_text(encoding="utf-8"))
            if not any(u.get("id") == "sys-admin" for u in raw_ws.get("users", [])):
                raw_ws["users"].append(dict(SUPER_ADMIN_SEED))

            validated = validate_workspace_payload(raw_ws)
            pw_hash = hash_password(initial_pw)
            rev = validated.get("updatedOnServerAt") or dt.datetime.now(dt.timezone.utc).isoformat(
                timespec="milliseconds"
            ).replace("+00:00", "Z")

            _persist_workspace_records(cur, validated, rev, pw_hash, sync_users=True)
            rebuild_reporting_lines(cur)
            write_local_accounts_guide(validated["users"], initial_pw)

            return {
                "migrated_now": True,
                "admin_bootstrapped": True,
                "applied_sql": len(applied),
                "users": len(validated["users"]),
                "issues": len(validated["issues"]),
                "login_guide": str(LOCAL_LOGIN_DOC),
            }


if __name__ == "__main__":
    summary = bootstrap_mysql_from_json()
    print("MySQL bootstrap summary:", json.dumps(summary, indent=2))
