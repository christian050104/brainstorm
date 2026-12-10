"""Delivery channels for automatic reminders.

* ``email`` – SMTP (office mail server or Gmail with an App Password).
* ``log``   – dry run: nothing is sent, every message is only recorded in reminder_deliveries.

WhatsApp (Meta WhatsApp Business Cloud API) can be added later as another channel with the same
``send(recipient, subject, text, html)`` shape once the business number and templates are approved.
"""
from __future__ import annotations

import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formataddr, make_msgid

from ..core.config import get_setting
from ..core.errors import ApiError

SUPPORTED_CHANNELS = ("email", "log")


def smtp_settings() -> dict[str, str]:
    return {
        "host": get_setting("SMTP_HOST"),
        "port": get_setting("SMTP_PORT", "587"),
        "user": get_setting("SMTP_USER"),
        "password": get_setting("SMTP_PASSWORD"),
        "from": get_setting("SMTP_FROM") or get_setting("SMTP_USER"),
        "security": get_setting("SMTP_SECURITY", "starttls").lower(),
    }


def smtp_configured() -> bool:
    cfg = smtp_settings()
    return bool(cfg["host"] and cfg["from"])


class LogNotifier:
    channel = "log"

    def __enter__(self) -> "LogNotifier":
        return self

    def __exit__(self, *_exc: object) -> None:
        return None

    def send(self, recipient: str, subject: str, text: str, html: str | None = None) -> None:
        return None


class EmailNotifier:
    """Keeps one SMTP connection open for a whole run."""

    channel = "email"

    def __init__(self) -> None:
        self.cfg = smtp_settings()
        if not smtp_configured():
            raise ApiError("SMTP belum dikonfigurasi. Isi SMTP_HOST dan SMTP_FROM di .env.local.", 503)
        self.server: smtplib.SMTP | None = None

    def __enter__(self) -> "EmailNotifier":
        cfg = self.cfg
        port = int(cfg["port"] or 587)
        try:
            if cfg["security"] == "ssl":
                self.server = smtplib.SMTP_SSL(cfg["host"], port, timeout=30, context=ssl.create_default_context())
            else:
                self.server = smtplib.SMTP(cfg["host"], port, timeout=30)
                if cfg["security"] == "starttls":
                    self.server.starttls(context=ssl.create_default_context())
            if cfg["user"]:
                self.server.login(cfg["user"], cfg["password"])
        except (OSError, smtplib.SMTPException) as exc:
            raise ApiError(f"Tidak dapat terhubung ke server email: {exc}", 502) from exc
        return self

    def __exit__(self, *_exc: object) -> None:
        if self.server is not None:
            try:
                self.server.quit()
            except (OSError, smtplib.SMTPException):
                pass

    def send(self, recipient: str, subject: str, text: str, html: str | None = None) -> None:
        assert self.server is not None, "use EmailNotifier as a context manager"
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = formataddr(("Momentum Ops", self.cfg["from"]))
        msg["To"] = recipient
        msg["Message-ID"] = make_msgid(domain=(self.cfg["from"].split("@")[-1] or "momentum.ops"))
        msg.set_content(text)
        if html:
            msg.add_alternative(html, subtype="html")
        self.server.send_message(msg)


def make_notifier(channel: str) -> LogNotifier | EmailNotifier:
    if channel == "email":
        return EmailNotifier()
    if channel == "log":
        return LogNotifier()
    raise ApiError(f'Kanal pengingat "{channel}" belum didukung. Gunakan: {", ".join(SUPPORTED_CHANNELS)}.', 400)
