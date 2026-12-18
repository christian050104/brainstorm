"""Automatic daily reminder digest per PIC (email), plus a small in-process scheduler.

Every scheduled day at ``REMINDER_TIME`` (WIB) each active user receives one message containing:
  * "Perlu tindakan Anda" – reminders where they are the PIC/owner/reviewer, and
  * "Pantau tim Anda"     – overdue/blocked/stale work escalated to them as SPV/TL/OM.

Runs are recorded in ``reminder_runs`` / ``reminder_deliveries``. The unique (run_date, run_kind)
key means the daily digest is sent at most once per day, even after restarts. When the server was
off at the scheduled time it catches up as soon as it starts again the same day.
"""
from __future__ import annotations

import datetime as dt
import html
import logging
import secrets
import threading
from typing import Any

import pymysql

from ..core.config import DbSettings, get_bool_setting, get_setting, local_today, utc_offset_hours
from ..core.database import db_transaction
from ..core.errors import ApiError
from ..domain.reminders import generate_reminders, reminders_for_user
from ..domain.notifications import daily_summary
from .notifier import SUPPORTED_CHANNELS, make_notifier, smtp_configured
from .push_service import notify as notify_push
from .workspace_store import now_iso, read_workspace

log = logging.getLogger("momentum.reminders")

PLACEHOLDER_EMAIL_DOMAIN = "momentum.ops"
DAY_NAMES = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]
MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"]
MANAGER_ROLES = ("Admin", "OM")


# --------------------------------------------------------------------------- settings


def automation_settings() -> dict[str, Any]:
    raw_time = get_setting("REMINDER_TIME", "07:30")
    try:
        hour, minute = (int(x) for x in raw_time.split(":", 1))
        if not (0 <= hour < 24 and 0 <= minute < 60):
            raise ValueError
    except ValueError:
        hour, minute, raw_time = 7, 30, "07:30"
    days: list[int] = []
    for part in get_setting("REMINDER_DAYS", "1,2,3,4,5,6").split(","):
        part = part.strip()
        if part.isdigit() and 1 <= int(part) <= 7:
            days.append(int(part))
    return {
        "enabled": get_bool_setting("REMINDER_ENABLED", False),
        "time": f"{hour:02d}:{minute:02d}",
        "hour": hour,
        "minute": minute,
        "days": sorted(set(days)) or [1, 2, 3, 4, 5, 6],
        "channel": get_setting("REMINDER_CHANNEL", "email").lower(),
        "testRecipient": get_setting("REMINDER_TEST_RECIPIENT", ""),
        "baseUrl": get_setting("APP_BASE_URL", "http://localhost:3000").rstrip("/"),
    }


def local_now() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=utc_offset_hours())


def format_day_id(day: str) -> str:
    d = dt.date.fromisoformat(day[:10])
    return f"{DAY_NAMES[d.weekday()]}, {d.day} {MONTHS[d.month - 1]} {d.year}"


def has_real_email(user: dict[str, Any]) -> bool:
    email = str(user.get("email") or "").strip().lower()
    return bool(email) and "@" in email and not email.endswith("@" + PLACEHOLDER_EMAIL_DOMAIN)


# --------------------------------------------------------------------------- message


def compose_digest(user: dict[str, Any], ws: dict[str, Any], today: str, base_url: str) -> dict[str, Any] | None:
    """Build the message for one user, or None when there is nothing for them today."""
    split = reminders_for_user(generate_reminders(ws, today), user["id"])
    mine, team = split["mine"], split["team"]
    if not mine and not team:
        return None
    names = {u["id"]: u["name"] for u in ws["users"]}
    first_name = (user.get("name") or "").split(" ")[0] or user.get("name") or ""
    day_label = format_day_id(today)

    parts = []
    if mine:
        parts.append(f"{len(mine)} perlu tindakan Anda")
    if team:
        parts.append(f"{len(team)} eskalasi tim")
    subject = f"[Momentum Ops] {' · '.join(parts)} — {day_label}"

    def line(item: dict[str, Any], with_pic: bool) -> str:
        who = f" · PIC {names.get(item['picId'], item['picId'])}" if with_pic else ""
        return f"- [{item['badge']}] {item['headline']} ({item['issueId']}{who})\n  {item['detail']}"

    text_lines = [
        f"Halo {first_name},",
        "",
        f"Ringkasan pengingat Momentum Ops untuk {day_label}.",
        "",
    ]
    if mine:
        text_lines += [f"PERLU TINDAKAN ANDA ({len(mine)})", *[line(i, False) for i in mine], ""]
    if team:
        text_lines += [
            f"PANTAU TIM ANDA ({len(team)})",
            "Pekerjaan anggota tim pada issue yang Anda pegang/periksa yang terlambat, terhambat, atau lama tidak diperbarui:",
            *[line(i, True) for i in team],
            "",
        ]
    text_lines += [
        f"Buka aplikasi: {base_url}",
        "",
        "Pesan otomatis dari Momentum Ops. Perbarui checklist di aplikasi agar pengingat ini berkurang.",
    ]

    def rows(items: list[dict[str, Any]], with_pic: bool) -> str:
        out = []
        for i in items:
            color = "#be123c" if i["severity"] == 0 else ("#b45309" if i["severity"] == 1 else "#4338ca")
            who = f" · PIC {html.escape(names.get(i['picId'], i['picId'] or ''))}" if with_pic else ""
            out.append(
                "<tr><td style=\"padding:8px 10px;border-bottom:1px solid #e2e8f0;vertical-align:top\">"
                f"<span style=\"display:inline-block;font-size:11px;font-weight:700;color:{color}\">{html.escape(i['badge'])}</span><br>"
                f"<strong style=\"color:#0f172a\">{html.escape(i['headline'])}</strong><br>"
                f"<span style=\"font-size:12px;color:#475569\">{html.escape(i['issueId'])} · {html.escape(i['issueTitle'])}{who}</span><br>"
                f"<span style=\"font-size:12px;color:#334155\">{html.escape(i['detail'])}</span></td></tr>"
            )
        return "".join(out)

    section = (
        "<h3 style=\"margin:18px 0 6px;font-size:14px;color:#0f172a\">{title}</h3>{note}"
        "<table style=\"width:100%;border-collapse:collapse;font-family:Arial,sans-serif;font-size:13px\">{rows}</table>"
    )
    html_body = (
        "<div style=\"font-family:Arial,sans-serif;max-width:640px;color:#0f172a\">"
        f"<p>Halo {html.escape(first_name)},</p>"
        f"<p>Ringkasan pengingat <strong>Momentum Ops</strong> untuk <strong>{html.escape(day_label)}</strong>.</p>"
        + (section.format(title=f"Perlu tindakan Anda ({len(mine)})", note="", rows=rows(mine, False)) if mine else "")
        + (
            section.format(
                title=f"Pantau tim Anda ({len(team)})",
                note="<p style=\"font-size:12px;color:#475569;margin:0 0 6px\">Pekerjaan tim yang terlambat, terhambat, atau lama tidak diperbarui.</p>",
                rows=rows(team, True),
            )
            if team
            else ""
        )
        + f"<p style=\"margin-top:18px\"><a href=\"{html.escape(base_url)}\" style=\"background:#0d9488;color:#fff;padding:9px 14px;"
        "border-radius:8px;text-decoration:none;font-weight:700\">Buka Momentum Ops</a></p>"
        "<p style=\"font-size:11px;color:#64748b\">Pesan otomatis. Perbarui checklist di aplikasi agar pengingat ini berkurang.</p></div>"
    )
    return {
        "subject": subject,
        "text": "\n".join(text_lines),
        "html": html_body,
        "mineCount": len(mine),
        "teamCount": len(team),
    }


# --------------------------------------------------------------------------- runs


def _claim_run(kind: str, trigger: str, triggered_by: str | None, channel: str, today: str,
               settings: DbSettings | None) -> int | None:
    try:
        with db_transaction(settings) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO reminder_runs (run_date, run_kind, trigger_source, triggered_by, channel, started_at, status)
                    VALUES (%s, %s, %s, %s, %s, %s, 'running')
                    """,
                    (today, kind, trigger, triggered_by, channel, now_iso()),
                )
                return int(cur.lastrowid)
    except pymysql.err.IntegrityError:
        return None


def _finish_run(run_id: int, status: str, counts: dict[str, int], note: str | None, settings: DbSettings | None) -> None:
    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                UPDATE reminder_runs
                SET finished_at=%s, status=%s, sent_count=%s, skipped_count=%s, failed_count=%s, note=%s
                WHERE id=%s
                """,
                (now_iso(), status, counts["sent"], counts["skipped"], counts["failed"], (note or "")[:500] or None, run_id),
            )


def _release_run(run_id: int, settings: DbSettings | None) -> None:
    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM reminder_runs WHERE id=%s", (run_id,))


def _record_delivery(cur: Any, run_id: int, user_id: str, channel: str, recipient: str, digest: dict[str, Any],
                     status: str, error: str | None) -> None:
    cur.execute(
        """
        INSERT INTO reminder_deliveries (run_id, user_id, channel, recipient, mine_count, team_count, status, error, sent_at)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)
        """,
        (run_id, user_id, channel, recipient[:160], digest["mineCount"], digest["teamCount"], status,
         (error or "")[:500] or None, now_iso()),
    )


def run_digest(
    *,
    kind: str = "daily",
    trigger: str = "schedule",
    triggered_by: str | None = None,
    only_user_id: str | None = None,
    redirect_to: str | None = None,
    today: str | None = None,
    settings: DbSettings | None = None,
) -> dict[str, Any] | None:
    """Send the digest. Returns a summary, or None when this daily run was already done."""
    cfg = automation_settings()
    channel = cfg["channel"]
    if channel not in SUPPORTED_CHANNELS:
        raise ApiError(f'REMINDER_CHANNEL "{channel}" tidak dikenal. Gunakan: {", ".join(SUPPORTED_CHANNELS)}.', 400)
    today = today or local_today()
    redirect_to = redirect_to or cfg["testRecipient"] or None

    notifier = make_notifier(channel)  # fails fast (before claiming the day) if SMTP is not configured
    run_id = _claim_run(kind, trigger, triggered_by, channel, today, settings)
    if run_id is None:
        return None

    counts = {"sent": 0, "skipped": 0, "failed": 0}
    ws = read_workspace(settings)
    users = [u for u in ws["users"] if u.get("isActive", True) and (only_user_id is None or u["id"] == only_user_id)]
    note = None
    try:
        with notifier:
            with db_transaction(settings) as conn:
                with conn.cursor() as cur:
                    for user in users:
                        digest = compose_digest(user, ws, today, cfg["baseUrl"])
                        if digest is None:
                            continue
                        recipient = str(user.get("email") or "")
                        subject = digest["subject"]
                        if redirect_to:
                            subject = f"[UJI untuk {user['name']} <{recipient}>] {subject}"
                            recipient = redirect_to
                        elif not has_real_email(user):
                            counts["skipped"] += 1
                            _record_delivery(cur, run_id, user["id"], channel, recipient, digest, "skipped",
                                             "Email masih alamat bawaan (@momentum.ops). Isi email kerja asli di profil/Manajemen Akun.")
                            continue
                        try:
                            notifier.send(recipient, subject, digest["text"], digest["html"])
                            counts["sent"] += 1
                            _record_delivery(cur, run_id, user["id"], channel, recipient, digest,
                                             "logged" if channel == "log" else "sent", None)
                        except Exception as exc:  # one bad address must not stop the others
                            counts["failed"] += 1
                            _record_delivery(cur, run_id, user["id"], channel, recipient, digest, "failed", str(exc))
    except ApiError as exc:  # e.g. SMTP server unreachable or login rejected
        if not any(counts.values()):
            _release_run(run_id, settings)  # nothing went out: let the day be retried later
        else:
            _finish_run(run_id, "failed", counts, exc.message, settings)
        raise
    if not redirect_to:
        # Ringkasan yang sama juga dikirim sebagai notifikasi push ke HP (bila HP terdaftar).
        all_reminders = generate_reminders(ws, today)
        push_notes = []
        for user in users:
            split = reminders_for_user(all_reminders, user["id"])
            summary = daily_summary(split["mine"], split["team"])
            if summary:
                push_notes.append({**summary, "userIds": [user["id"]]})
        notify_push(push_notes)
    status = "done" if counts["failed"] == 0 else ("partial" if counts["sent"] else "failed")
    _finish_run(run_id, status, counts, note, settings)
    return {"runId": run_id, "date": today, "channel": channel, "status": status, **counts}


# --------------------------------------------------------------------------- admin API helpers


def ensure_manager(actor: dict[str, Any]) -> None:
    if actor.get("role") not in MANAGER_ROLES:
        raise ApiError("Pengaturan pengingat otomatis hanya untuk Admin dan OM.", 403)


def next_run_at(cfg: dict[str, Any], already_ran_today: bool) -> str | None:
    if not cfg["enabled"]:
        return None
    now = local_now()
    for offset in range(0, 8):
        day = (now + dt.timedelta(days=offset)).date()
        if day.isoweekday() not in cfg["days"]:
            continue
        if offset == 0 and already_ran_today:
            continue
        slot = dt.datetime(day.year, day.month, day.day, cfg["hour"], cfg["minute"])
        if offset == 0 and slot < now.replace(tzinfo=None):
            return f"{day.isoformat()}T{cfg['time']} (segera, susulan hari ini)"
        return f"{day.isoformat()}T{cfg['time']}"
    return None


def automation_status(settings: DbSettings | None = None) -> dict[str, Any]:
    cfg = automation_settings()
    today = local_today()
    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM reminder_runs ORDER BY id DESC LIMIT 10")
            runs = cur.fetchall()
            cur.execute("SELECT 1 FROM reminder_runs WHERE run_date=%s AND run_kind='daily'", (today,))
            ran_today = cur.fetchone() is not None
            cur.execute("SELECT id, name, email, role FROM users WHERE is_active = 1 ORDER BY sort_order, name")
            users = cur.fetchall()
    missing = [{"id": u["id"], "name": u["name"], "email": u["email"]} for u in users if not has_real_email(u)]
    return {
        "enabled": cfg["enabled"],
        "time": cfg["time"],
        "days": cfg["days"],
        "channel": cfg["channel"],
        "smtpConfigured": smtp_configured(),
        "testMode": bool(cfg["testRecipient"]),
        "testRecipient": cfg["testRecipient"],
        "baseUrl": cfg["baseUrl"],
        "today": today,
        "ranToday": ran_today,
        "nextRunAt": next_run_at(cfg, ran_today),
        "usersWithoutEmail": missing,
        "lastError": scheduler.last_error,
        "runs": [
            {
                "id": r["id"],
                "date": r["run_date"],
                "kind": r["run_kind"].split(":")[0],
                "trigger": r["trigger_source"],
                "triggeredBy": r["triggered_by"],
                "channel": r["channel"],
                "startedAt": r["started_at"],
                "finishedAt": r["finished_at"],
                "status": r["status"],
                "sent": r["sent_count"],
                "skipped": r["skipped_count"],
                "failed": r["failed_count"],
                "note": r["note"],
            }
            for r in runs
        ],
    }


def run_deliveries(run_id: int, settings: DbSettings | None = None) -> list[dict[str, Any]]:
    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT d.*, u.name AS user_name FROM reminder_deliveries d
                LEFT JOIN users u ON u.id = d.user_id
                WHERE d.run_id = %s ORDER BY d.id
                """,
                (run_id,),
            )
            rows = cur.fetchall()
    return [
        {
            "userId": r["user_id"],
            "name": r["user_name"] or r["user_id"],
            "recipient": r["recipient"],
            "mine": r["mine_count"],
            "team": r["team_count"],
            "status": r["status"],
            "error": r["error"],
            "at": r["sent_at"],
        }
        for r in rows
    ]


def preview_digest(user_id: str, settings: DbSettings | None = None) -> dict[str, Any]:
    ws = read_workspace(settings)
    user = next((u for u in ws["users"] if u["id"] == user_id), None)
    if not user:
        raise ApiError("Pengguna tidak ditemukan.", 404)
    digest = compose_digest(user, ws, local_today(), automation_settings()["baseUrl"])
    return {
        "userId": user_id,
        "recipient": user.get("email"),
        "hasRealEmail": has_real_email(user),
        "empty": digest is None,
        "subject": digest["subject"] if digest else None,
        "text": digest["text"] if digest else f"Tidak ada pengingat untuk {user['name']} hari ini.",
    }


def send_test(actor: dict[str, Any], user_id: str, settings: DbSettings | None = None) -> dict[str, Any]:
    """Send one user's digest to the requesting manager's own email (never to the PIC)."""
    ensure_manager(actor)
    cfg = automation_settings()
    if cfg["channel"] == "email" and not has_real_email(actor):
        raise ApiError("Isi email kerja asli di profil Anda terlebih dahulu agar email uji bisa diterima.", 400)
    summary = run_digest(
        kind=f"test:{secrets.token_hex(4)}",
        trigger="test",
        triggered_by=actor["id"],
        only_user_id=user_id,
        redirect_to=actor.get("email"),
        settings=settings,
    )
    return summary or {}


def send_today_now(actor: dict[str, Any], settings: DbSettings | None = None) -> dict[str, Any]:
    ensure_manager(actor)
    summary = run_digest(kind="daily", trigger="manual", triggered_by=actor["id"], settings=settings)
    if summary is None:
        raise ApiError("Pengingat harian hari ini sudah terkirim. Lihat riwayat pengiriman di bawah.", 409)
    return summary


# --------------------------------------------------------------------------- scheduler


class ReminderScheduler:
    """Background thread: checks every 30 s whether today's digest is due."""

    def __init__(self, interval_seconds: float = 30.0) -> None:
        self.interval = interval_seconds
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None
        self._retry_after: dt.datetime | None = None
        self.last_error: str | None = None

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._thread = threading.Thread(target=self._loop, name="momentum-reminders", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=5)

    def _loop(self) -> None:
        while not self._stop.wait(self.interval):
            try:
                self.tick()
            except Exception:  # never let the thread die
                log.exception("Pengingat otomatis gagal dijalankan")

    @staticmethod
    def is_due(cfg: dict[str, Any], now: dt.datetime) -> bool:
        if not cfg["enabled"] or now.isoweekday() not in cfg["days"]:
            return False
        return (now.hour, now.minute) >= (cfg["hour"], cfg["minute"])

    def tick(self) -> dict[str, Any] | None:
        cfg = automation_settings()
        now = local_now()
        if not self.is_due(cfg, now) or (self._retry_after and now < self._retry_after):
            return None
        try:
            result = run_digest(kind="daily", trigger="schedule")
        except ApiError as exc:
            self.last_error = exc.message
            self._retry_after = now + dt.timedelta(minutes=10)
            log.warning("Pengingat harian belum terkirim (dicoba lagi 10 menit): %s", exc.message)
            return None
        self._retry_after = None
        self.last_error = None
        if result:
            log.info("Pengingat harian terkirim: %s", result)
        return result


scheduler = ReminderScheduler()


def start_scheduler() -> None:
    if get_bool_setting("MOMENTUM_DISABLE_SCHEDULER", False):
        return
    scheduler.start()
