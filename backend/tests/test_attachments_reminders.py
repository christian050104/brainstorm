"""Evidence attachments and the automatic daily reminder digest."""
from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

import pytest

from backend.app.core.config import PROJECT_ROOT, local_today, upload_dir
from backend.app.core.database import db_transaction

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
PDF = b"%PDF-1.4\n%test\n"


def cmd(client, type_, **payload):
    return client.post("/api/workspace/commands", json={"type": type_, "payload": payload})


def upload(client, issue_id, eval_id, name, data):
    return client.post(
        "/api/attachments",
        params={"issueId": issue_id, "evaluationId": eval_id, "name": name},
        content=data,
        headers={"content-type": "application/octet-stream"},
    )


def _issue_with_evaluation(owner_client, creator_client):
    """The OM (creator_client) assigns the issue to Koordinator Harry (owner_client), who records the evaluation."""
    fields = {
        "title": "Bukti lampiran: kepatuhan visit lokasi B",
        "category": "SDM & Kapasitas",
        "location": "Lokasi B",
        "sourceType": "data_tools",
        "sourceDetail": "Dashboard visit",
        "rootCause": "Kapasitas / Pemenuhan SDM",
        "owner": "koord-harry",
        "evidence": "Visit 70%",
        "metric": "Kepatuhan visit",
        "unit": "%",
        "baseline": 70,
        "target": 90,
        "direction": "up",
        "due": "2099-02-28",
        "cadence": 7,
        "nextReview": "2099-02-07",
        "impact": 4,
        "urgency": 4,
        "readiness": 3,
        "effort": 2,
        "closeCriteria": "Visit >= 90% dua minggu",
    }
    res = cmd(creator_client, "issue.save", fields=fields)
    assert res.status_code == 200, res.text
    issue_id = res.json()["result"]["issueId"]
    res = cmd(
        owner_client,
        "evaluation.add",
        issueId=issue_id,
        actual=75,
        observation="Naik 5 poin",
        evidence="Foto rekap visit",
        decision="continue",
        nextReview="2099-02-14",
    )
    assert res.status_code == 200, res.text
    return issue_id, res.json()["result"]["evaluationId"]


# --------------------------------------------------------------------------- attachments


def test_evidence_upload_download_and_permissions(login):
    harry, tri = login("harry"), login("tri")
    issue_id, eval_id = _issue_with_evaluation(harry, login("jolly"))

    ok = upload(harry, issue_id, eval_id, "rekap visit.png", PNG)
    assert ok.status_code == 200, ok.text
    att = ok.json()["attachment"]
    assert att["fileName"] == "rekap visit.png" and att["mimeType"] == "image/png"

    ws = harry.get("/api/workspace").json()["workspace"]
    assert any(a["id"] == att["id"] and a["evaluation"] == eval_id for a in ws["attachments"])
    assert any("Lampiran bukti ditambahkan" in lg["text"] for lg in ws["logs"] if lg["issue"] == issue_id)

    got = tri.get(att["url"])  # everyone logged in may view evidence
    assert got.status_code == 200
    assert got.content == PNG
    assert got.headers["content-type"] == "image/png"
    assert got.headers["content-disposition"].startswith("inline")
    assert got.headers["x-content-type-options"] == "nosniff"
    assert tri.get(att["url"], params={"download": 1}).headers["content-disposition"].startswith("attachment")

    # Rejected: dangerous type, disguised content, too large, unrelated user
    assert upload(harry, issue_id, eval_id, "x.html", b"<script>alert(1)</script>").status_code == 400
    assert upload(harry, issue_id, eval_id, "x.svg", b"<svg/>").status_code == 400
    assert upload(harry, issue_id, eval_id, "fake.pdf", b"MZ\x90\x00 not a pdf").status_code == 400
    assert upload(harry, issue_id, eval_id, "big.pdf", PDF + b"0" * (10 * 1024 * 1024)).status_code == 413
    assert upload(tri, issue_id, eval_id, "x.pdf", PDF).status_code == 403
    assert upload(harry, issue_id, "EVA-NOPE", "x.pdf", PDF).status_code == 404

    # The reviewer of the issue verifies the close, so they may not add or remove evidence (separation of duties)
    ws = harry.get("/api/workspace").json()["workspace"]
    reviewer_id = next(i for i in ws["issues"] if i["id"] == issue_id)["reviewer"]
    reviewer_name = {u["id"]: u["username"] for u in ws["users"]}[reviewer_id]
    reviewer = login(reviewer_name)
    res = upload(reviewer, issue_id, eval_id, "x.pdf", PDF)
    assert res.status_code == 403 and "pemeriksa" in res.json()["error"].lower()
    assert cmd(reviewer, "attachment.delete", attachmentId=att["id"]).status_code == 403
    assert reviewer.get(att["url"]).status_code == 200  # but may still view it

    # Delete: unrelated user cannot, uploader can, and the file disappears from disk
    stored = next(upload_dir().rglob(f"{att['id']}.png"))
    assert cmd(tri, "attachment.delete", attachmentId=att["id"]).status_code == 403
    assert cmd(harry, "attachment.delete", attachmentId=att["id"]).status_code == 200
    assert not stored.exists()
    assert harry.get(att["url"]).status_code == 404


def test_deleting_issue_removes_its_evidence_files(login):
    harry, jolly = login("harry"), login("jolly")
    issue_id, eval_id = _issue_with_evaluation(harry, jolly)
    att = upload(harry, issue_id, eval_id, "notulen.pdf", PDF).json()["attachment"]
    stored = next(upload_dir().rglob(f"{att['id']}.pdf"))

    assert cmd(login("jhon"), "issue.delete", issueId=issue_id, reason="x").status_code == 403  # Analyst tidak menghapus
    res = cmd(jolly, "issue.delete", issueId=issue_id, reason="Duplikat issue lain")
    assert res.status_code == 200, res.text
    assert all(a["id"] != att["id"] for a in res.json()["workspace"]["attachments"])
    assert not stored.exists()


# --------------------------------------------------------------------------- reminder rules


@pytest.mark.skipif(shutil.which("node") is None, reason="Node.js tidak tersedia")
def test_python_reminder_rules_match_the_frontend(tmp_path):
    """The email digest must contain exactly what the app shows (opsEngine.js generateReminders)."""
    from backend.app.domain.reminders import generate_reminders
    from backend.app.services.workspace_store import read_workspace

    ws = read_workspace()
    today = local_today()
    engine = tmp_path / "opsEngine.mjs"
    shutil.copy(PROJECT_ROOT / "frontend" / "src" / "lib" / "domain" / "opsEngine.js", engine)
    (tmp_path / "input.json").write_text(json.dumps({"ws": ws, "today": today}), encoding="utf-8")
    script = tmp_path / "run.mjs"
    script.write_text(
        "import { readFileSync } from 'node:fs';\n"
        "import { generateReminders } from './opsEngine.mjs';\n"
        "const { ws, today } = JSON.parse(readFileSync(new URL('./input.json', import.meta.url), 'utf8'));\n"
        "process.stdout.write(JSON.stringify(generateReminders(ws, today)));\n",
        encoding="utf-8",
    )
    out = subprocess.run(["node", str(script)], capture_output=True, text=True, encoding="utf-8", check=True)
    js = json.loads(out.stdout)
    py = generate_reminders(ws, today)

    keys = ["id", "kind", "severity", "badge", "issueId", "actionId", "picId", "escalateTo", "due", "priority",
            "quadrant", "headline", "detail"]
    assert len(js) > 0
    assert [{k: r.get(k) for k in keys} for r in py] == [{k: r.get(k) for k in keys} for r in js]


# --------------------------------------------------------------------------- daily digest


def _set_email(user_id: str, email: str) -> None:
    with db_transaction() as conn:
        with conn.cursor() as cur:
            cur.execute("UPDATE users SET email=%s WHERE id=%s", (email, user_id))


def _busiest_user():
    from backend.app.services.reminder_service import automation_settings, compose_digest
    from backend.app.services.workspace_store import read_workspace

    ws = read_workspace()
    best = None
    for u in ws["users"]:
        d = compose_digest(u, ws, local_today(), automation_settings()["baseUrl"])
        if d and (best is None or d["mineCount"] + d["teamCount"] > best[1]["mineCount"] + best[1]["teamCount"]):
            best = (u, d)
    assert best, "seed data should produce at least one reminder"
    return best


def test_daily_digest_is_sent_once_and_only_managers_can_trigger_it(login):
    jolly, apul = login("jolly"), login("apul")

    assert apul.get("/api/reminders/automation").status_code == 403
    assert apul.post("/api/reminders/automation/run-today").status_code == 403

    first = jolly.post("/api/reminders/automation/run-today")
    assert first.status_code == 200, first.text
    summary = first.json()
    assert summary["channel"] == "log"
    # Seed accounts still use placeholder @momentum.ops addresses: they are skipped, not "sent".
    assert summary["skipped"] > 0 and summary["sent"] == 0

    again = jolly.post("/api/reminders/automation/run-today")
    assert again.status_code == 409

    status = jolly.get("/api/reminders/automation").json()
    assert status["ranToday"] is True
    assert status["usersWithoutEmail"], "accounts with placeholder email are listed for the admin"
    run = status["runs"][0]
    deliveries = jolly.get(f"/api/reminders/automation/runs/{run['id']}").json()["deliveries"]
    assert deliveries and all(d["status"] == "skipped" for d in deliveries)

    user, _digest = _busiest_user()
    preview = jolly.get("/api/reminders/automation/preview", params={"userId": user["id"]}).json()
    assert preview["empty"] is False and preview["subject"].startswith("[Momentum Ops]")


class FakeSMTP:
    sent: list = []
    fail_connect = False

    def __init__(self, host, port, timeout=None):
        if FakeSMTP.fail_connect:
            raise OSError("connection refused")

    def starttls(self, context=None):
        return None

    def login(self, user, password):
        return None

    def send_message(self, msg):
        FakeSMTP.sent.append(msg)

    def quit(self):
        return None


def test_digest_email_reaches_pic_and_escalation_target(monkeypatch):
    from backend.app.services import notifier, reminder_service

    user, digest = _busiest_user()
    _set_email(user["id"], "pic.asli@example.com")
    monkeypatch.setattr(notifier.smtplib, "SMTP", FakeSMTP)
    monkeypatch.setenv("REMINDER_CHANNEL", "email")
    monkeypatch.setenv("SMTP_HOST", "smtp.example.com")
    monkeypatch.setenv("SMTP_FROM", "momentum@example.com")
    FakeSMTP.sent, FakeSMTP.fail_connect = [], False
    try:
        # A different day than the one used by the previous test, so the daily claim is free.
        result = reminder_service.run_digest(kind="daily", trigger="schedule", today="2099-06-15")
        assert result and result["sent"] == 1
        msg = FakeSMTP.sent[0]
        assert msg["To"] == "pic.asli@example.com"
        assert msg["Subject"].startswith("[Momentum Ops]")
        body = msg.get_body(preferencelist=("plain",)).get_content()
        assert "Buka aplikasi:" in body

        # SMTP down: nothing is claimed, so the scheduler can retry later the same day.
        FakeSMTP.fail_connect = True
        with pytest.raises(Exception):
            reminder_service.run_digest(kind="daily", trigger="schedule", today="2099-12-31")
        with db_transaction() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT COUNT(*) AS n FROM reminder_runs WHERE run_date='2099-12-31'")
                assert cur.fetchone()["n"] == 0
    finally:
        _set_email(user["id"], f"{user['username']}@momentum.ops")


def test_test_send_goes_to_the_manager_not_the_pic(login, monkeypatch):
    from backend.app.services import notifier

    jolly = login("jolly")
    user, _ = _busiest_user()
    monkeypatch.setattr(notifier.smtplib, "SMTP", FakeSMTP)
    monkeypatch.setenv("REMINDER_CHANNEL", "email")
    monkeypatch.setenv("SMTP_HOST", "smtp.example.com")
    monkeypatch.setenv("SMTP_FROM", "momentum@example.com")
    FakeSMTP.sent, FakeSMTP.fail_connect = [], False

    # The OM still has a placeholder address: refuse instead of silently losing the test mail.
    assert jolly.post("/api/reminders/automation/test", json={"userId": user["id"]}).status_code == 400

    _set_email("om-jolly", "om.asli@example.com")
    try:
        res = jolly.post("/api/reminders/automation/test", json={"userId": user["id"]})
        assert res.status_code == 200, res.text
        assert [m["To"] for m in FakeSMTP.sent] == ["om.asli@example.com"]
        assert FakeSMTP.sent[0]["Subject"].startswith(f"[UJI untuk {user['name']}")
    finally:
        _set_email("om-jolly", "jolly@momentum.ops")


def test_scheduler_due_rules():
    import datetime as dt

    from backend.app.services.reminder_service import ReminderScheduler

    cfg = {"enabled": True, "hour": 7, "minute": 30, "days": [1, 2, 3, 4, 5, 6]}
    monday_early = dt.datetime(2026, 12, 7, 7, 29)
    monday_on_time = dt.datetime(2026, 12, 7, 7, 30)
    monday_late = dt.datetime(2026, 12, 7, 15, 0)  # server was off at 07:30: catch up
    sunday = dt.datetime(2026, 12, 13, 9, 0)
    assert not ReminderScheduler.is_due(cfg, monday_early)
    assert ReminderScheduler.is_due(cfg, monday_on_time)
    assert ReminderScheduler.is_due(cfg, monday_late)
    assert not ReminderScheduler.is_due(cfg, sunday)
    assert not ReminderScheduler.is_due({**cfg, "enabled": False}, monday_on_time)


def test_ai_assistant_needs_login_key_and_sends_only_scoped_data(login, monkeypatch):
    from backend.app.services import ai_service

    jolly = login("jolly")
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.setattr(ai_service, "_setting", lambda name, default="": default)
    no_key = jolly.post("/api/ai/assistant", json={"messages": [{"role": "user", "text": "halo"}]})
    assert no_key.status_code == 503

    seen = {}

    def fake_call(key, payload):
        seen["payload"] = payload
        return {"candidates": [{"content": {"parts": [{"text": "Ada 3 issue terlambat."}]}}]}

    monkeypatch.setattr(ai_service, "_setting", lambda name, default="": "k" if name == "GEMINI_API_KEY" else default)
    monkeypatch.setattr(ai_service, "_call_gemini", fake_call)
    ok = jolly.post("/api/ai/assistant", json={"messages": [{"role": "user", "text": "Issue apa yang terlambat?"}]})
    assert ok.status_code == 200, ok.text
    assert ok.json()["text"] == "Ada 3 issue terlambat."
    system = seen["payload"]["systemInstruction"]["parts"][0]["text"]
    assert "ISSUE (" in system and "ACTION (" in system
    assert "@" not in system.split("=== DATA ===")[1], "no email addresses are sent to the model"
    assert "password" not in system.lower() and "hash" not in system.lower()

    empty = jolly.post("/api/ai/assistant", json={"messages": [{"role": "assistant", "text": "x"}]})
    assert empty.status_code == 400


def test_revoke_all_sessions_forces_everyone_to_log_in_again(login):
    from backend.app.services.auth_service import revoke_all_sessions

    client = login("jhon")
    assert client.get("/api/workspace").status_code == 200
    assert revoke_all_sessions() >= 1
    assert client.get("/api/workspace").status_code == 401
