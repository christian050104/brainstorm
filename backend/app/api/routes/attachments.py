"""Evidence attachments: upload (raw file body) and download."""
from __future__ import annotations

from typing import Any
from urllib.parse import quote

from fastapi import APIRouter, Depends, Request
from fastapi.responses import FileResponse

from ...core.errors import ApiError
from ...services.attachment_service import INLINE_TYPES, MAX_FILE_BYTES, open_attachment, save_attachment
from ..deps import require_user

router = APIRouter(prefix="/api/attachments", tags=["attachments"])


async def _read_limited_body(request: Request) -> bytes:
    declared = request.headers.get("content-length")
    if declared and declared.isdigit() and int(declared) > MAX_FILE_BYTES:
        raise ApiError(f"Ukuran file maksimal {MAX_FILE_BYTES // (1024 * 1024)} MB.", 413, field="file")
    chunks: list[bytes] = []
    total = 0
    async for chunk in request.stream():
        total += len(chunk)
        if total > MAX_FILE_BYTES:
            raise ApiError(f"Ukuran file maksimal {MAX_FILE_BYTES // (1024 * 1024)} MB.", 413, field="file")
        chunks.append(chunk)
    return b"".join(chunks)


@router.post("")
async def upload_attachment(
    request: Request,
    issueId: str,
    evaluationId: str,
    name: str,
    user: dict[str, Any] = Depends(require_user),
) -> dict[str, Any]:
    """Body = the file bytes. Query: issueId, evaluationId, name (original file name)."""
    data = await _read_limited_body(request)
    attachment = save_attachment(actor=user, issue_id=issueId, evaluation_id=evaluationId, file_name=name, data=data)
    return {"ok": True, "attachment": attachment}


@router.get("/{attachment_id}")
def download_attachment(attachment_id: str, download: int = 0, _user: dict[str, Any] = Depends(require_user)) -> FileResponse:
    path, row = open_attachment(attachment_id)
    mime = row["mime_type"]
    disposition = "inline" if (mime in INLINE_TYPES and not download) else "attachment"
    ascii_name = row["file_name"].encode("ascii", "ignore").decode() or "lampiran"
    ascii_name = ascii_name.replace('"', "")
    return FileResponse(
        path,
        media_type=mime,
        headers={
            "Content-Disposition": f"{disposition}; filename=\"{ascii_name}\"; filename*=UTF-8''{quote(row['file_name'])}",
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, max-age=86400, immutable",
        },
    )
