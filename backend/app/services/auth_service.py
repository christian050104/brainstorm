"""Login, sessions and self-service profile (name, email, photo, password)."""
from __future__ import annotations

import datetime as dt
from typing import Any

from ..core.config import DbSettings, SESSION_TTL_HOURS
from ..core.database import db_transaction
from ..core.errors import ApiError
from ..core.security import create_session_token, hash_password, hash_session_token, verify_password
from ..domain.rules import EMAIL_REGEX, validate_avatar_data_url, validate_email_format
from .workspace_store import _read_workspace_on_cursor, next_revision, public_avatar_url

def authenticate_user(
    identifier: str,
    password: str,
    ip_address: str = "",
    user_agent: str = "",
    settings: DbSettings | None = None,
) -> tuple[str, dict[str, Any]]:
    clean_id = identifier.strip().lower()
    if not clean_id:
        raise ApiError("Email wajib diisi.", 400, field="email")

    is_email_input = "@" in clean_id
    if is_email_input and not EMAIL_REGEX.match(clean_id):
        raise ApiError("Format email tidak valid. Contoh penulisan: jhon@momentum.ops", 400, field="email")

    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            if is_email_input:
                cur.execute(
                    """
                    SELECT id, username, email, password_hash, name, title, role, channel, site, reports_to, avatar_url, is_active
                    FROM users
                    WHERE LOWER(email) = %s
                    """,
                    (clean_id,),
                )
            else:
                cur.execute(
                    """
                    SELECT id, username, email, password_hash, name, title, role, channel, site, reports_to, avatar_url, is_active
                    FROM users
                    WHERE LOWER(email) = %s OR LOWER(username) = %s
                    """,
                    (clean_id, clean_id),
                )
            user_row = cur.fetchone()

            if not user_row:
                if is_email_input:
                    raise ApiError(
                        f'Email "{clean_id}" tidak terdaftar di sistem. Periksa kembali alamat email Anda.',
                        404,
                        field="email",
                    )
                raise ApiError(
                    f'Email atau username "{clean_id}" tidak ditemukan di sistem.',
                    404,
                    field="email",
                )

            if not user_row["is_active"]:
                raise ApiError(
                    "Akun dengan email ini sedang dinonaktifkan. Hubungi Administrator Sistem.",
                    403,
                    field="email",
                )

            if not password:
                raise ApiError("Password wajib diisi.", 400, field="password")

            if not verify_password(password, user_row["password_hash"]):
                raise ApiError(
                    "Password yang Anda masukkan salah. Silakan coba lagi.",
                    401,
                    field="password",
                )

            raw_token, token_hash = create_session_token()
            now = dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)
            expires = now + dt.timedelta(hours=SESSION_TTL_HOURS)

            cur.execute("DELETE FROM auth_sessions WHERE expires_at < %s", (now,))
            cur.execute(
                """
                INSERT INTO auth_sessions (token_hash, user_id, created_at, expires_at, last_seen_at, ip_address, user_agent)
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                """,
                (token_hash, user_row["id"], now, expires, now, ip_address[:64], user_agent[:255]),
            )

            profile = {
                "id": user_row["id"],
                "username": user_row["username"],
                "email": user_row["email"],
                "name": user_row["name"],
                "title": user_row["title"],
                "role": user_row["role"],
                "channel": user_row["channel"],
                "site": user_row["site"],
                "reportsTo": user_row["reports_to"],
                "avatarUrl": public_avatar_url(user_row["id"], user_row["avatar_url"]),
            }
            return raw_token, profile


def get_session_user(raw_token: str | None, settings: DbSettings | None = None) -> dict[str, Any] | None:
    if not raw_token:
        return None
    token_hash = hash_session_token(raw_token)
    now = dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)

    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT u.id, u.username, u.email, u.name, u.title, u.role, u.channel, u.site, u.reports_to, u.avatar_url, u.is_active, s.expires_at
                FROM auth_sessions s
                JOIN users u ON u.id = s.user_id
                WHERE s.token_hash = %s
                """,
                (token_hash,),
            )
            row = cur.fetchone()
            if not row:
                return None
            if row["expires_at"] < now or not row["is_active"]:
                cur.execute("DELETE FROM auth_sessions WHERE token_hash = %s", (token_hash,))
                return None

            cur.execute("UPDATE auth_sessions SET last_seen_at = %s WHERE token_hash = %s", (now, token_hash))
            return {
                "id": row["id"],
                "username": row["username"],
                "email": row["email"],
                "name": row["name"],
                "title": row["title"],
                "role": row["role"],
                "channel": row["channel"],
                "site": row["site"],
                "reportsTo": row["reports_to"],
                "avatarUrl": public_avatar_url(row["id"], row["avatar_url"]),
            }


def revoke_all_sessions(settings: DbSettings | None = None) -> int:
    """Log everyone out. Called by the launcher on every system start, so a restart forces a fresh login."""
    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            return cur.execute("DELETE FROM auth_sessions")


def revoke_session(raw_token: str | None, settings: DbSettings | None = None) -> None:
    if not raw_token:
        return
    token_hash = hash_session_token(raw_token)
    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM auth_sessions WHERE token_hash = %s", (token_hash,))


def update_own_profile(
    user_id: str,
    name: str,
    email: str,
    avatar_url: str | None,
    settings: DbSettings | None = None,
) -> dict[str, Any]:
    clean_name = name.strip()
    if not clean_name:
        raise ApiError("Nama lengkap tidak boleh kosong.", 400, field="name")
    clean_email = validate_email_format(email)
    # The browser sends back the served URL (/api/users/..) when the photo was not changed.
    keep_avatar = isinstance(avatar_url, str) and avatar_url.startswith("/api/users/")
    clean_avatar = None if keep_avatar else validate_avatar_data_url(avatar_url)

    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM users WHERE LOWER(email) = %s AND id != %s", (clean_email, user_id))
            if cur.fetchone():
                raise ApiError(f'Email "{clean_email}" sudah digunakan oleh akun lain.', 409, field="email")

            if keep_avatar:
                cur.execute("UPDATE users SET name = %s, email = %s WHERE id = %s", (clean_name, clean_email, user_id))
            else:
                cur.execute(
                    "UPDATE users SET name = %s, email = %s, avatar_url = %s WHERE id = %s",
                    (clean_name, clean_email, clean_avatar, user_id),
                )
            # A renamed manager keeps their team: refresh the displayed "atasan" names.
            from .workspace_store import rebuild_reporting_lines

            rebuild_reporting_lines(cur)
            next_revision(cur)

            cur.execute(
                "SELECT id, username, email, name, title, role, channel, site, reports_to, avatar_url FROM users WHERE id = %s",
                (user_id,),
            )
            r = cur.fetchone()
            ws = _read_workspace_on_cursor(cur)
            return {
                "user": {
                    "id": r["id"],
                    "username": r["username"],
                    "email": r["email"],
                    "name": r["name"],
                    "title": r["title"],
                    "role": r["role"],
                    "channel": r["channel"],
                    "site": r["site"],
                    "reportsTo": r["reports_to"],
                    "avatarUrl": public_avatar_url(r["id"], r["avatar_url"]),
                },
                "workspace": ws,
            }


def change_own_password(
    user_id: str,
    current_password: str,
    new_password: str,
    settings: DbSettings | None = None,
) -> None:
    if len(new_password) < 8:
        raise ApiError("Password baru minimal 8 karakter.", 400, field="newPassword")

    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT password_hash FROM users WHERE id = %s", (user_id,))
            row = cur.fetchone()
            if not row or not verify_password(current_password, row["password_hash"]):
                raise ApiError("Password saat ini tidak sesuai.", 400, field="currentPassword")
            new_hash = hash_password(new_password)
            cur.execute("UPDATE users SET password_hash = %s WHERE id = %s", (new_hash, user_id))
