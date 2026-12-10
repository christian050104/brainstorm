"""Evidence files (photos, PDFs, spreadsheets) attached to evaluations.

Files live on disk under ``upload_dir()`` (default ``storage/uploads``); MySQL keeps the metadata.
Only file types on the allow-list are accepted and their first bytes must match the extension, so
nobody can upload HTML/SVG/scripts that would run in the browser.
"""
from __future__ import annotations

import hashlib
import mimetypes
import re
import secrets
import unicodedata
from pathlib import Path
from typing import Any

from ..core.config import DbSettings, upload_dir
from ..core.database import db_transaction
from ..core.errors import ApiError
from ..domain.rules import can_manage_issue
from .workspace_store import next_revision, now_iso

MAX_FILE_BYTES = 10 * 1024 * 1024
MAX_FILES_PER_EVALUATION = 10

# extension -> (mime type, check on the first bytes)
_ZIP = (b"PK\x03\x04",)
_OLE = (b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1",)
ALLOWED_TYPES: dict[str, tuple[str, tuple[bytes, ...] | None]] = {
    ".jpg": ("image/jpeg", (b"\xff\xd8\xff",)),
    ".jpeg": ("image/jpeg", (b"\xff\xd8\xff",)),
    ".png": ("image/png", (b"\x89PNG\r\n\x1a\n",)),
    ".webp": ("image/webp", None),  # checked separately (RIFF....WEBP)
    ".pdf": ("application/pdf", (b"%PDF-",)),
    ".xlsx": ("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", _ZIP),
    ".docx": ("application/vnd.openxmlformats-officedocument.wordprocessingml.document", _ZIP),
    ".pptx": ("application/vnd.openxmlformats-officedocument.presentationml.presentation", _ZIP),
    ".xls": ("application/vnd.ms-excel", _OLE),
    ".doc": ("application/msword", _OLE),
    ".csv": ("text/csv", None),
    ".txt": ("text/plain", None),
}
INLINE_TYPES = {"image/jpeg", "image/png", "image/webp", "application/pdf"}
ACCEPT_LABEL = "JPG, PNG, WEBP, PDF, XLSX, XLS, CSV, DOCX, DOC, PPTX, TXT"


def _clean_file_name(raw: str) -> str:
    name = unicodedata.normalize("NFC", str(raw or "")).replace("\\", "/").split("/")[-1]
    name = re.sub(r"[\x00-\x1f\x7f\"<>|:*?]", "", name).strip().strip(".")
    if len(name) > 200:
        stem, dot, ext = name.rpartition(".")
        name = (stem[: 200 - len(ext) - 1] + "." + ext) if dot and len(ext) <= 10 else name[:200]
    return name


def _check_content(ext: str, data: bytes) -> None:
    mime, signatures = ALLOWED_TYPES[ext]
    if ext == ".webp":
        ok = data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    elif signatures is not None:
        ok = any(data.startswith(sig) for sig in signatures)
    else:  # text files: must be readable text, not a disguised binary
        ok = b"\x00" not in data[:4096]
        if ok:
            try:
                data[:4096].decode("utf-8")
            except UnicodeDecodeError:
                try:
                    data[:4096].decode("cp1252")
                except UnicodeDecodeError:
                    ok = False
    if not ok:
        raise ApiError(f"Isi file tidak sesuai dengan jenisnya ({mime}). Pastikan file tidak rusak.", 400, field="file")


def _resolve_storage_path(storage_key: str) -> Path:
    base = upload_dir().resolve()
    path = (base / storage_key).resolve()
    if base not in path.parents:
        raise ApiError("Lokasi file lampiran tidak valid.", 400)
    return path


def delete_stored_files(storage_keys: list[str]) -> None:
    """Remove files whose metadata rows were deleted (called after the transaction commits)."""
    for key in storage_keys:
        try:
            _resolve_storage_path(key).unlink(missing_ok=True)
        except (OSError, ApiError):
            pass


def save_attachment(
    *,
    actor: dict[str, Any],
    issue_id: str,
    evaluation_id: str,
    file_name: str,
    data: bytes,
    settings: DbSettings | None = None,
) -> dict[str, Any]:
    name = _clean_file_name(file_name)
    ext = Path(name).suffix.lower()
    if not name or ext not in ALLOWED_TYPES:
        raise ApiError(f"Jenis file tidak didukung. Gunakan: {ACCEPT_LABEL}.", 400, field="file")
    if not data:
        raise ApiError("File kosong tidak dapat diunggah.", 400, field="file")
    if len(data) > MAX_FILE_BYTES:
        raise ApiError(f"Ukuran file maksimal {MAX_FILE_BYTES // (1024 * 1024)} MB.", 413, field="file")
    _check_content(ext, data)
    mime = ALLOWED_TYPES[ext][0]

    att_id = f"ATT-{secrets.token_hex(6).upper()}"
    now = now_iso()
    storage_key = f"{now[:4]}/{now[5:7]}/{att_id}{ext}"
    target = _resolve_storage_path(storage_key)
    written = False

    try:
        with db_transaction(settings) as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT id FROM workspace_meta WHERE id = 1 FOR UPDATE")
                cur.execute("SELECT id, role, is_active FROM users WHERE id = %s", (actor["id"],))
                db_actor = cur.fetchone()
                if not db_actor or not db_actor["is_active"]:
                    raise ApiError("Akun Anda tidak aktif. Hubungi Administrator Sistem.", 403)
                cur.execute("SELECT id, owner_id, reviewer_id, status FROM issues WHERE id = %s", (issue_id,))
                issue = cur.fetchone()
                if not issue:
                    raise ApiError("Issue tidak ditemukan.", 404)
                if issue["status"] == "closed":
                    raise ApiError("Issue sudah Closed; lampiran tidak dapat ditambah.", 409)
                cur.execute("SELECT id FROM evaluations WHERE id = %s AND issue_id = %s", (evaluation_id, issue_id))
                if not cur.fetchone():
                    raise ApiError("Evaluasi tidak ditemukan pada issue ini.", 404)
                cur.execute("SELECT 1 FROM actions WHERE issue_id = %s AND pic_id = %s LIMIT 1", (issue_id, actor["id"]))
                is_pic = cur.fetchone() is not None
                actor_view = {"id": db_actor["id"], "role": db_actor["role"]}
                if issue["reviewer_id"] == actor["id"]:
                    raise ApiError(
                        "Anda adalah pemeriksa close issue ini, sehingga tidak dapat menambah lampiran bukti (pemisahan tugas). Anda tetap dapat melihat dan menilai buktinya.",
                        403,
                    )
                if not (is_pic or can_manage_issue({"owner": issue["owner_id"]}, actor_view)):
                    raise ApiError("Lampiran hanya dapat ditambahkan oleh pengelola issue atau PIC action-nya.", 403)
                cur.execute("SELECT COUNT(*) AS n FROM attachments WHERE evaluation_id = %s", (evaluation_id,))
                if cur.fetchone()["n"] >= MAX_FILES_PER_EVALUATION:
                    raise ApiError(f"Maksimal {MAX_FILES_PER_EVALUATION} lampiran per evaluasi.", 400, field="file")

                target.parent.mkdir(parents=True, exist_ok=True)
                tmp = target.with_suffix(target.suffix + ".part")
                tmp.write_bytes(data)
                tmp.replace(target)
                written = True

                cur.execute(
                    """
                    INSERT INTO attachments (id, issue_id, evaluation_id, file_name, mime_type, size_bytes, sha256,
                                             storage_key, uploaded_by, uploaded_at)
                    VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
                    """,
                    (att_id, issue_id, evaluation_id, name, mime, len(data), hashlib.sha256(data).hexdigest(),
                     storage_key, actor["id"], now),
                )
                cur.execute(
                    """
                    INSERT INTO audit_logs (id, issue_id, actor_id, log_text, logged_at, sort_order)
                    SELECT %s, %s, %s, %s, %s, COALESCE(MAX(sort_order), -1) + 1 FROM audit_logs
                    """,
                    (f"LOG-{secrets.token_hex(5).upper()}", issue_id, actor["id"],
                     f"Lampiran bukti ditambahkan ke evaluasi {evaluation_id}: {name}.", now),
                )
                next_revision(cur)
    except Exception:
        if written:
            target.unlink(missing_ok=True)
        raise

    return {
        "id": att_id,
        "issue": issue_id,
        "evaluation": evaluation_id,
        "fileName": name,
        "mimeType": mime,
        "size": len(data),
        "uploadedBy": actor["id"],
        "uploadedAt": now,
        "url": f"/api/attachments/{att_id}",
    }


def open_attachment(attachment_id: str, settings: DbSettings | None = None) -> tuple[Path, dict[str, Any]]:
    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM attachments WHERE id = %s", (attachment_id,))
            row = cur.fetchone()
    if not row:
        raise ApiError("Lampiran tidak ditemukan.", 404)
    path = _resolve_storage_path(row["storage_key"])
    if not path.is_file():
        raise ApiError("File lampiran tidak ditemukan di penyimpanan server.", 404)
    return path, row


def guess_mime(file_name: str) -> str:
    ext = Path(file_name).suffix.lower()
    if ext in ALLOWED_TYPES:
        return ALLOWED_TYPES[ext][0]
    return mimetypes.guess_type(file_name)[0] or "application/octet-stream"
