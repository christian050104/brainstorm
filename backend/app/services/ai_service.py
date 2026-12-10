"""Optional AI polishing of reminder messages (Gemini).

Set GEMINI_API_KEY (and optionally GEMINI_MODEL) in .env.local on the server to enable it.
The key never reaches the browser. Without a key the app keeps using its built-in templates.
"""
from __future__ import annotations

import json
import os
import urllib.error
import urllib.request

from ..core.config import ENV_LOCAL_PATH, load_dotenv_file
from ..core.errors import ApiError

PROMPT = (
    "Kamu adalah asisten Operation Manager Collection bernama Momentum AI. Rapikan dan pertajam draf "
    "pengingat WhatsApp operasional Bahasa Indonesia berikut agar ringkas, jelas, sopan, berorientasi solusi, "
    "dan menjaga akuntabilitas checklist tiap PIC. Jangan mengubah angka, tanggal, nama, atau ID issue/action. "
    "Pertahankan format tebal WhatsApp (*teks*). Balas hanya dengan pesan finalnya.\n\n"
)


def _setting(name: str, default: str = "") -> str:
    return os.environ.get(name) or load_dotenv_file(ENV_LOCAL_PATH).get(name) or default


def ai_configured() -> bool:
    return bool(_setting("GEMINI_API_KEY"))


def polish_reminder(draft: str) -> str:
    key = _setting("GEMINI_API_KEY")
    if not key:
        raise ApiError("Fitur AI belum diaktifkan. Admin perlu mengisi GEMINI_API_KEY di file .env.local server.", 503)
    text = (draft or "").strip()
    if not text:
        raise ApiError("Draf pesan masih kosong.", 400)
    if len(text) > 6000:
        raise ApiError("Draf pesan terlalu panjang untuk diproses AI (maksimal 6000 karakter).", 400)

    model = _setting("GEMINI_MODEL", "gemini-2.5-flash")
    body = json.dumps({"contents": [{"parts": [{"text": PROMPT + text}]}]}).encode("utf-8")
    req = urllib.request.Request(
        f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
        data=body,
        headers={"Content-Type": "application/json", "x-goog-api-key": key},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=25) as res:
            data = json.loads(res.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        raise ApiError(f"Layanan AI menolak permintaan (HTTP {exc.code}). Periksa API key atau kuota.", 502)
    except (urllib.error.URLError, TimeoutError):
        raise ApiError("Layanan AI tidak dapat dihubungi. Coba lagi nanti; template bawaan tetap bisa dipakai.", 502)

    try:
        generated = data["candidates"][0]["content"]["parts"][0]["text"].strip()
    except (KeyError, IndexError, TypeError):
        generated = ""
    if not generated:
        raise ApiError("AI tidak mengembalikan teks. Gunakan draf bawaan.", 502)
    return generated
