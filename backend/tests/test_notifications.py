"""Aturan notifikasi push (fungsi murni) dan pendaftaran HP."""
from __future__ import annotations

import json

from backend.app.domain.notifications import daily_summary, events_for_command
from backend.app.services import push_service, workspace_service

USERS = [
    {"id": "om", "name": "Jolly", "role": "OM", "isActive": True},
    {"id": "spv", "name": "Harry", "role": "SPV", "isActive": True, "managerIds": ["om"]},
    {"id": "tl", "name": "Apul", "role": "TL", "isActive": True, "managerIds": ["spv"]},
    {"id": "off", "name": "Nonaktif", "role": "TL", "isActive": False, "managerIds": ["spv"]},
]
ISSUE = {"id": "ISS-1", "title": "Contact rate turun", "owner": "spv", "reviewer": "om", "status": "active"}
ACTION = {"id": "ACT-1", "issue": "ISS-1", "title": "Coaching agent", "pic": "tl", "status": "doing", "due": "2026-12-20", "checklist": []}


def ws(issues=None, actions=None):
    return {"users": USERS, "issues": issues or [ISSUE], "actions": actions or [ACTION]}


def test_new_issue_notifies_the_owner_but_never_the_actor():
    before = {"issues": [], "actions": []}
    notes = events_for_command("issue.save", {}, {"issueId": "ISS-1"}, before, ws(), USERS[0])
    assert notes == [{"userIds": ["spv"], "title": "Issue baru untuk Anda", "body": "ISS-1 · Contact rate turun — dari Jolly", "url": "/issue/ISS-1", "kind": "issue_assigned"}]
    # Owner who creates their own issue gets nothing.
    assert events_for_command("issue.save", {}, {"issueId": "ISS-1"}, before, ws(), USERS[1]) == []


def test_blocker_goes_to_owner_reviewer_and_the_pics_manager():
    blocked = {**ACTION, "status": "blocked", "blocker": "Data vendor belum masuk"}
    notes = events_for_command("action.status", {"actionId": "ACT-1"}, {}, ws(), ws(actions=[blocked]), USERS[2])
    assert len(notes) == 1
    assert notes[0]["userIds"] == ["spv", "om"]  # owner, reviewer; manager (spv) not duplicated
    assert notes[0]["url"] == "/task/ACT-1" and "Data vendor" in notes[0]["body"]


def test_new_action_notifies_pic_and_due_change_is_separate():
    notes = events_for_command("action.save", {}, {"actionId": "ACT-1"}, {"issues": [ISSUE], "actions": []}, ws(), USERS[1])
    assert notes[0]["userIds"] == ["tl"] and notes[0]["kind"] == "action_assigned"
    later = {**ACTION, "due": "2026-12-27"}
    notes = events_for_command("action.save", {}, {"actionId": "ACT-1"}, ws(), ws(actions=[later]), USERS[1])
    assert notes[0]["kind"] == "action_due_changed" and "2026-12-27" in notes[0]["body"]


def test_extension_request_and_decision_round_trip():
    asked = {**ACTION, "extension": {"due": "2026-12-30", "reason": "cuti", "by": "tl"}}
    notes = events_for_command("action.extend_request", {"actionId": "ACT-1"}, {}, ws(), ws(actions=[asked]), USERS[2])
    assert notes[0]["userIds"] == ["spv"]
    decided = {**ACTION, "due": "2026-12-30"}
    notes = events_for_command("action.extend_decide", {"actionId": "ACT-1"}, {"approved": True}, ws(actions=[asked]), ws(actions=[decided]), USERS[1])
    assert notes[0]["userIds"] == ["tl"] and notes[0]["title"] == "Perpanjangan disetujui"


def test_close_request_and_inactive_users_are_skipped():
    notes = events_for_command("evaluation.add", {"issueId": "ISS-1", "decision": "request"}, {}, ws(), ws(), USERS[1])
    assert notes[0]["userIds"] == ["om"]
    assert events_for_command("evaluation.add", {"issueId": "ISS-1", "decision": "continue"}, {}, ws(), ws(), USERS[1]) == []
    to_inactive = {**ACTION, "pic": "off"}
    assert events_for_command("action.save", {}, {"actionId": "ACT-1"}, {"issues": [ISSUE], "actions": []}, ws(actions=[to_inactive]), USERS[1]) == []


def test_daily_summary_wording():
    mine = [{"kind": "overdue", "severity": 0}, {"kind": "eval_due", "severity": 1}, {"kind": "eval_due", "severity": 2}]
    summary = daily_summary(mine, [{"kind": "blocked", "severity": 0}])
    assert summary["title"] == "Tugas hari ini — ada yang terlambat"
    assert summary["body"] == "1 terlambat · 2 evaluasi jatuh tempo · 1 eskalasi tim"
    assert daily_summary([], []) is None


def test_fcm_message_shape_matches_expo():
    msg = push_service.build_message("tok", {"title": "T", "body": "B", "url": "/task/ACT-1", "kind": "x"})["message"]
    assert msg["token"] == "tok" and msg["data"]["channelId"] == "default"
    assert msg["data"]["title"] == "T" and msg["data"]["message"] == "B"
    assert json.loads(msg["data"]["body"]) == {"url": "/task/ACT-1", "kind": "x"}


def test_device_registration_and_command_hook(login, monkeypatch):
    sent = []
    monkeypatch.setattr(workspace_service, "notify", lambda notes: sent.extend(notes))
    client = login("apul")
    me = client.get("/api/auth/me").json()["user"]["id"]

    assert client.post("/api/push/register", json={"token": "fcm-token-123"}).status_code == 200
    assert client.get("/api/push/status").json()["devices"] == 1
    # Re-registering the same token does not duplicate it.
    client.post("/api/push/register", json={"token": "fcm-token-123"})
    assert client.get("/api/push/status").json()["devices"] == 1
    assert client.post("/api/push/register", json={"token": ""}).status_code == 400

    ws_ = client.get("/api/workspace").json()["workspace"]
    issue = next(i for i in ws_["issues"] if i["owner"] == me and i["status"] not in ("closed",) and i.get("reviewer") not in (None, me))
    assert client.post("/api/workspace/commands", json={"type": "note.add", "payload": {"issueId": issue["id"], "text": "Cek data besok"}}).status_code == 200
    assert sent and issue["reviewer"] in sent[0]["userIds"] and me not in sent[0]["userIds"]

    assert client.post("/api/push/unregister", json={"token": "fcm-token-123"}).status_code == 200
    assert client.get("/api/push/status").json()["devices"] == 0
