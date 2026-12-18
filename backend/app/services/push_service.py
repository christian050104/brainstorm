"""Notifikasi push ke HP (Firebase Cloud Messaging HTTP v1) untuk aplikasi Momentum Ops Mobile.

* Token HP disimpan di tabel ``push_devices`` (satu akun boleh beberapa HP).
* Kunci service account Firebase dibaca dari file ``FCM_SERVICE_ACCOUNT_FILE``
  (default ``secrets/fcm-service-account.json``; folder ``secrets/`` tidak ikut git).
* Pengiriman berjalan di thread latar, jadi perintah workspace tidak menunggu Firebase.
* Tanpa kunci, semua fungsi kirim menjadi no-op: web & mobile tetap jalan normal.

Format pesan: "notification" FCM biasa (judul + isi, channel ``default``) ditambah "data"
``{"url": "/task/ACT-1", "kind": ...}`` yang dibaca aplikasi saat notifikasi diketuk.
"""
from __future__ import annotations

import base64
import json
import logging
import queue
import threading
import time
from pathlib import Path
from typing import Any

import httpx
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding

from ..core.config import PROJECT_ROOT, DbSettings, get_setting
from ..core.database import db_transaction
from ..core.errors import ApiError

log = logging.getLogger("momentum.push")

TOKEN_URL = "https://oauth2.googleapis.com/token"
SCOPE = "https://www.googleapis.com/auth/firebase.messaging"
CHANNEL_ID = "default"
MAX_TOKEN_LEN = 512


# --------------------------------------------------------------------------- credentials


def service_account_path() -> Path:
    raw = get_setting("FCM_SERVICE_ACCOUNT_FILE", "secrets/fcm-service-account.json")
    path = Path(raw)
    return path if path.is_absolute() else PROJECT_ROOT / path


def load_service_account() -> dict[str, Any] | None:
    path = service_account_path()
    if not path.exists():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        log.warning("File service account FCM tidak bisa dibaca: %s", exc)
        return None
    if not all(data.get(k) for k in ("project_id", "client_email", "private_key")):
        log.warning("File service account FCM tidak lengkap (butuh project_id, client_email, private_key).")
        return None
    return data


def push_configured() -> bool:
    return load_service_account() is not None


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


class _AccessToken:
    """OAuth2 access token Google dari service account (JWT RS256), disimpan sampai hampir kedaluwarsa."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._token = ""
        self._expires = 0.0
        self._key_id = ""

    def get(self, account: dict[str, Any]) -> str:
        with self._lock:
            # Kunci diganti (rotasi) = minta token baru, tanpa perlu restart server.
            key_id = str(account.get("private_key_id") or account["client_email"])
            if self._token and key_id == self._key_id and time.time() < self._expires - 120:
                return self._token
            now = int(time.time())
            header = _b64(json.dumps({"alg": "RS256", "typ": "JWT"}).encode())
            claims = _b64(json.dumps({
                "iss": account["client_email"], "scope": SCOPE, "aud": TOKEN_URL, "iat": now, "exp": now + 3600,
            }).encode())
            key = serialization.load_pem_private_key(account["private_key"].encode(), password=None)
            signature = key.sign(f"{header}.{claims}".encode(), padding.PKCS1v15(), hashes.SHA256())
            assertion = f"{header}.{claims}.{_b64(signature)}"
            res = httpx.post(TOKEN_URL, data={"grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer", "assertion": assertion}, timeout=15)
            if res.status_code != 200:
                raise RuntimeError(f"Token Google ditolak ({res.status_code}).")
            body = res.json()
            self._token = body["access_token"]
            self._expires = time.time() + int(body.get("expires_in", 3600))
            self._key_id = key_id
            return self._token


_access = _AccessToken()


# --------------------------------------------------------------------------- devices


def register_device(user_id: str, token: str, platform: str = "android", settings: DbSettings | None = None) -> None:
    token = str(token or "").strip()
    if not token or len(token) > MAX_TOKEN_LEN:
        raise ApiError("Token perangkat tidak valid.", 400, field="token")
    platform = platform if platform in ("android", "ios") else "android"
    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            # Token yang sama dari akun lain (HP dipakai bergantian) dipindah ke akun yang login sekarang.
            cur.execute(
                "INSERT INTO push_devices (user_id, token, platform) VALUES (%s, %s, %s) "
                "ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), platform = VALUES(platform), "
                "last_seen_at = CURRENT_TIMESTAMP, last_error = NULL",
                (user_id, token, platform),
            )


def unregister_device(user_id: str, token: str, settings: DbSettings | None = None) -> None:
    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM push_devices WHERE token = %s AND user_id = %s", (str(token or "").strip(), user_id))


def device_count(user_id: str, settings: DbSettings | None = None) -> int:
    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT COUNT(*) AS n FROM push_devices WHERE user_id = %s", (user_id,))
            return int(cur.fetchone()["n"])


def _tokens_for(user_ids: list[str], settings: DbSettings | None = None) -> list[tuple[str, str]]:
    if not user_ids:
        return []
    marks = ", ".join(["%s"] * len(user_ids))
    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            cur.execute(f"SELECT user_id, token FROM push_devices WHERE user_id IN ({marks})", tuple(user_ids))
            return [(r["user_id"], r["token"]) for r in cur.fetchall()]


def _mark_token(token: str, error: str | None, remove: bool, settings: DbSettings | None = None) -> None:
    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            if remove:
                cur.execute("DELETE FROM push_devices WHERE token = %s", (token,))
            else:
                cur.execute("UPDATE push_devices SET last_error = %s WHERE token = %s", ((error or "")[:255] or None, token))


# --------------------------------------------------------------------------- sending


def build_message(token: str, note: dict[str, Any]) -> dict[str, Any]:
    # Pesan "notification" biasa: Android menampilkannya sendiri (aplikasi terbuka/tertutup).
    # Pesan data-only tidak ditampilkan oleh expo-notifications versi sekarang.
    return {
        "message": {
            "token": token,
            "notification": {
                "title": str(note.get("title") or "Momentum Ops"),
                "body": str(note.get("body") or ""),
            },
            "android": {
                "priority": "high",
                "notification": {"channel_id": CHANNEL_ID, "color": "#e40920", "sound": "default"},
            },
            "data": {"url": str(note.get("url") or "/"), "kind": str(note.get("kind") or "")},
        }
    }


def send_now(notes: list[dict[str, Any]], settings: DbSettings | None = None) -> dict[str, int]:
    """Kirim langsung (blocking). Mengembalikan jumlah terkirim/gagal/dihapus."""
    counts = {"sent": 0, "failed": 0, "removed": 0}
    account = load_service_account()
    if not account or not notes:
        return counts
    url = f"https://fcm.googleapis.com/v1/projects/{account['project_id']}/messages:send"
    with httpx.Client(timeout=15) as client:
        for note in notes:
            for _uid, token in _tokens_for(note["userIds"], settings):
                try:
                    res = client.post(url, json=build_message(token, note), headers={"Authorization": f"Bearer {_access.get(account)}"})
                except Exception as exc:  # jaringan putus: coba notifikasi berikutnya
                    counts["failed"] += 1
                    log.warning("Kirim push gagal: %s", exc)
                    continue
                if res.status_code == 200:
                    counts["sent"] += 1
                    continue
                text = res.text[:300]
                # Token kedaluwarsa / aplikasi di-uninstall: hapus agar tidak dicoba terus.
                gone = res.status_code == 404 or "UNREGISTERED" in text or ("INVALID_ARGUMENT" in text and "token" in text.lower())
                counts["removed" if gone else "failed"] += 1
                _mark_token(token, f"{res.status_code}: {text}", remove=gone, settings=settings)
    return counts


class _PushWorker:
    """Antrian kirim di latar: perintah workspace selesai tanpa menunggu Firebase."""

    def __init__(self) -> None:
        self._queue: queue.Queue[list[dict[str, Any]]] = queue.Queue()
        self._thread: threading.Thread | None = None
        self._lock = threading.Lock()

    def submit(self, notes: list[dict[str, Any]]) -> None:
        if not notes or not push_configured():
            return
        with self._lock:
            if self._thread is None or not self._thread.is_alive():
                self._thread = threading.Thread(target=self._run, name="momentum-push", daemon=True)
                self._thread.start()
        self._queue.put(notes)

    def _run(self) -> None:
        while True:
            notes = self._queue.get()
            try:
                send_now(notes)
            except Exception:  # pragma: no cover - jangan sampai thread mati
                log.exception("Pengiriman push gagal")


worker = _PushWorker()


def notify(notes: list[dict[str, Any]]) -> None:
    """Antrekan notifikasi untuk dikirim di latar (aman dipanggil walau push belum dikonfigurasi)."""
    try:
        worker.submit(notes)
    except Exception:  # pragma: no cover
        log.exception("Gagal mengantrekan push")
