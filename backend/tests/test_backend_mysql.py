from __future__ import annotations

from fastapi.testclient import TestClient

from backend.app.main import app

from .conftest import TEST_PASSWORD


def cmd(client, type_, **payload):
    return client.post("/api/workspace/commands", json={"type": type_, "payload": payload})


def find(items, item_id):
    return next(x for x in items if x["id"] == item_id)


# --------------------------------------------------------------------------- auth


def test_health_and_unauthenticated_protection():
    with TestClient(app) as client:
        body = client.get("/api/health").json()
        assert body["ok"] is True and body["usersCount"] >= 15 and body["issuesCount"] >= 60
        assert client.get("/api/workspace").status_code == 401
        assert client.get("/api/workspace/revision").status_code == 401
        assert cmd(client, "checklist.toggle", actionId="ACT-001", checkId="x", done=True).status_code == 401


def test_login_reports_which_field_is_wrong():
    with TestClient(app) as client:
        bad_format = client.post("/api/auth/login", json={"email": "jhon@momentum", "password": TEST_PASSWORD})
        assert bad_format.status_code == 400 and bad_format.json()["field"] == "email"

        unknown = client.post("/api/auth/login", json={"email": "tidak-ada@momentum.ops", "password": TEST_PASSWORD})
        assert unknown.status_code == 404 and unknown.json()["field"] == "email"

        wrong_pw = client.post("/api/auth/login", json={"email": "jhon@momentum.ops", "password": "salah-sekali"})
        assert wrong_pw.status_code == 401 and wrong_pw.json()["field"] == "password"

        empty_pw = client.post("/api/auth/login", json={"email": "jhon@momentum.ops", "password": ""})
        assert empty_pw.status_code == 400 and empty_pw.json()["field"] == "password"

        ok = client.post("/api/auth/login", json={"email": "JHON@momentum.ops", "password": TEST_PASSWORD})
        assert ok.status_code == 200 and ok.json()["user"]["id"] == "analyst-jhon"
        # The browser never sees the token in the body (cookie only).
        assert "token" not in ok.json()


def test_mobile_app_gets_a_bearer_token():
    with TestClient(app) as client:
        res = client.post("/api/auth/login", json={"email": "jhon@momentum.ops", "password": TEST_PASSWORD, "client": "mobile"})
        assert res.status_code == 200
        token = res.json()["token"]
    # A fresh client without cookies works with the Bearer token alone, as the Android app does.
    with TestClient(app) as phone:
        me = phone.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert me.status_code == 200 and me.json()["user"]["id"] == "analyst-jhon"
        assert phone.get("/api/workspace", headers={"Authorization": f"Bearer {token}"}).status_code == 200
        assert phone.get("/api/auth/me").status_code == 401


def test_session_lifecycle_and_password_change(login):
    client = login("tri")
    assert client.get("/api/auth/me").json()["user"]["id"] == "expert-tri"
    ws = client.get("/api/workspace").json()["workspace"]
    assert len(ws["issues"]) >= 60 and all("password_hash" not in u for u in ws["users"])

    wrong = client.post("/api/auth/change-password", json={"currentPassword": "nope-nope", "newPassword": "Another#2026"})
    assert wrong.status_code == 400 and wrong.json()["field"] == "currentPassword"
    assert client.post("/api/auth/change-password", json={"currentPassword": TEST_PASSWORD, "newPassword": "Another#2026"}).status_code == 200
    assert client.post("/api/auth/change-password", json={"currentPassword": "Another#2026", "newPassword": TEST_PASSWORD}).status_code == 200

    assert client.post("/api/auth/logout").status_code == 200
    assert client.get("/api/auth/me").status_code == 401


def test_profile_photo_is_served_separately_and_kept_when_unchanged(login):
    tiny_png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
    client = login("wawan")
    res = client.patch("/api/auth/profile", json={"name": "Wawan Uji", "email": "wawan@momentum.ops", "avatarUrl": tiny_png})
    assert res.status_code == 200
    served = res.json()["user"]["avatarUrl"]
    assert served.startswith("/api/users/it-wawan/avatar?v=")
    # The workspace never carries the raw image any more (keeps every sync small).
    me = find(res.json()["workspace"]["users"], "it-wawan")
    assert me["avatarUrl"] == served

    img = client.get(served)
    assert img.status_code == 200 and img.headers["content-type"] == "image/png" and img.content[:4] == b"\x89PNG"

    # Saving the profile again with the served URL keeps the photo.
    again = client.patch("/api/auth/profile", json={"name": "Wawan", "email": "wawan@momentum.ops", "avatarUrl": served})
    assert again.json()["user"]["avatarUrl"] == served

    taken = client.patch("/api/auth/profile", json={"name": "Wawan", "email": "jolly@momentum.ops", "avatarUrl": None})
    assert taken.status_code == 409 and taken.json()["field"] == "email"
    bad = client.patch("/api/auth/profile", json={"name": "Wawan", "email": "wawan@momentum.ops", "avatarUrl": "data:text/html;base64,PGgxPg=="})
    assert bad.status_code == 400

    removed = client.patch("/api/auth/profile", json={"name": "Wawan", "email": "wawan@momentum.ops", "avatarUrl": None})
    assert removed.json()["user"]["avatarUrl"] is None


# --------------------------------------------------------------------------- security


def test_whole_workspace_overwrite_is_gone_and_roles_cannot_be_escalated(login):
    tl = login("apul")
    ws = tl.get("/api/workspace").json()["workspace"]
    for u in ws["users"]:
        if u["id"] == "leader-apul":
            u["role"] = "Admin"
    # The old "PUT the whole workspace" endpoint no longer exists.
    assert tl.put("/api/workspace", json={"workspace": ws}).status_code == 405
    assert tl.get("/api/auth/me").json()["user"]["role"] == "TL"

    assert cmd(tl, "workspace.replace", mode="clean").status_code == 403
    assert tl.post("/api/users", json={"name": "X", "username": "xx.yy", "password": "Password#123", "role": "Agent", "site": "Medan"}).status_code == 403
    assert cmd(tl, "issue.delete", issueId="ISS-002", reason="coba").status_code == 403


def test_pic_can_only_update_own_actions(login):
    tl = login("apul")  # leader-apul is PIC of ACT-001; ACT-005 belongs to it-wawan on an issue apul does not own
    other = find(tl.get("/api/workspace").json()["workspace"]["actions"], "ACT-005")
    denied = cmd(tl, "checklist.toggle", actionId="ACT-005", checkId=other["checklist"][1]["id"], done=True)
    assert denied.status_code == 403

    own = find(tl.get("/api/workspace").json()["workspace"]["actions"], "ACT-001")
    open_item = next(c for c in own["checklist"] if not c["done"])
    ok = cmd(tl, "checklist.toggle", actionId="ACT-001", checkId=open_item["id"], done=True)
    assert ok.status_code == 200
    saved = find(ok.json()["workspace"]["actions"], "ACT-001")
    assert find(saved["checklist"], open_item["id"])["done"] is True
    log = ok.json()["workspace"]["logs"][-1]
    assert log["actor"] == "leader-apul" and "Checklist selesai" in log["text"]

    # A PIC may not hand their action to somebody else.
    fields = {**saved, "pic": "leader-hamzah"}
    moved = cmd(tl, "action.save", issueId="ISS-001", actionId="ACT-001", fields=fields, reason="pindah")
    assert moved.status_code == 403


def test_two_people_saving_at_the_same_time_do_not_overwrite_each_other(login):
    apul, azhrina = login("apul"), login("azhrina")
    ws = apul.get("/api/workspace").json()["workspace"]
    a4 = find(ws["actions"], "ACT-004")  # leader-apul
    a2 = find(ws["actions"], "ACT-002")  # koord-azhrina
    item4 = next(c for c in a4["checklist"] if not c["done"])
    item2 = next(c for c in a2["checklist"] if not c["done"])

    # Both opened the app on the same revision; neither needs to "Sync" first.
    assert cmd(apul, "checklist.toggle", actionId="ACT-004", checkId=item4["id"], done=True).status_code == 200
    res = cmd(azhrina, "checklist.toggle", actionId="ACT-002", checkId=item2["id"], done=True)
    assert res.status_code == 200
    final = res.json()["workspace"]
    assert find(find(final["actions"], "ACT-004")["checklist"], item4["id"])["done"] is True
    assert find(find(final["actions"], "ACT-002")["checklist"], item2["id"])["done"] is True

    rev = apul.get("/api/workspace/revision").json()["revision"]
    assert rev == final["updatedOnServerAt"]


# --------------------------------------------------------------------------- full flow


def test_issue_to_action_to_evaluation_to_close(login):
    jhon, apul, jolly, harry = login("jhon"), login("apul"), login("jolly"), login("harry")
    from backend.app.core.config import local_today
    today = local_today()

    # 1. Map the issue (the case study: staffing shortage at location A). Only the OM/Koordinator may create it;
    #    the Analyst is refused, and the OM who creates it becomes the close reviewer.
    issue_fields = {
        "title": "Pemenuhan SDM lokasi A kurang 3 agent",
        "category": "SDM & Kapasitas",
        "location": "Lokasi A",
        "sourceType": "interview_spv",
        "sourceDetail": "Interview SPV mingguan",
        "rootCause": "Kapasitas / Pemenuhan SDM",
        "owner": "koord-harry",
        "reviewer": "om-jolly",
        "evidence": "Roster minggu ini hanya 9 dari 12 agent",
        "metric": "Jumlah agent aktif",
        "unit": "agent",
        "baseline": 9,
        "target": 12,
        "direction": "up",
        "due": "2099-01-31",
        "cadence": 7,
        "nextReview": "2099-01-07",
        "impact": 5,
        "urgency": 5,
        "readiness": 3,
        "effort": 2,
        "closeCriteria": "12 agent aktif selama 1 minggu penuh",
    }
    refused = cmd(jhon, "issue.save", fields=issue_fields)
    assert refused.status_code == 403 and "Operation Manager atau Koordinator" in refused.json()["error"]
    created = cmd(jolly, "issue.save", fields={**issue_fields, "reviewer": "leader-apul"})  # reviewer is ignored
    assert created.status_code == 200, created.text
    issue_id = created.json()["result"]["issueId"]
    assert issue_id.startswith("ISS-")

    # 2. Action with checklist for the TL
    action_fields = {
        "title": "Follow-up permintaan SDM ke HR",
        "pic": "leader-apul",
        "due": "2099-01-10",
        "status": "todo",
        "impactLevel": "high",
        "effortLevel": "low",
        "expectedImpact": "Agent kembali 12",
        "blocker": "",
        "nextStep": "Kirim email ke HR",
        "checklist": [{"text": "Kirim permintaan ke HR"}, {"text": "Konfirmasi jadwal onboarding"}],
    }
    assert cmd(jhon, "action.save", issueId=issue_id, fields=action_fields).status_code == 403  # Analyst hanya memantau
    act = cmd(harry, "action.save", issueId=issue_id, fields=action_fields)
    assert act.status_code == 200, act.text
    action_id = act.json()["result"]["actionId"]
    ws = act.json()["workspace"]
    assert find(ws["issues"], issue_id)["status"] == "active"

    # 3. TL reports a blocker, then finishes the checklist
    blocked = cmd(apul, "action.status", actionId=action_id, status="blocked", blocker="HR belum respon")
    assert blocked.status_code == 200
    assert find(blocked.json()["workspace"]["issues"], issue_id)["status"] == "blocked"
    assert cmd(apul, "action.status", actionId=action_id, status="done").status_code == 400  # checklist not done yet

    checklist = find(blocked.json()["workspace"]["actions"], action_id)["checklist"]
    for item in checklist:
        assert cmd(apul, "checklist.toggle", actionId=action_id, checkId=item["id"], done=True).status_code == 200
    done = cmd(apul, "action.status", actionId=action_id, status="done")
    assert done.status_code == 200
    assert find(done.json()["workspace"]["issues"], issue_id)["status"] == "active"

    # 4. Owner evaluates; target not met yet → cannot request close
    eval_payload = {"issueId": issue_id, "actual": 10, "observation": "2 agent masuk", "evidence": "Roster", "decision": "request", "nextReview": "2099-01-14"}
    assert cmd(harry, "evaluation.add", **eval_payload).status_code == 400
    assert cmd(harry, "evaluation.add", **{**eval_payload, "decision": "continue"}).status_code == 200
    past = cmd(harry, "evaluation.add", **{**eval_payload, "decision": "continue", "nextReview": today})
    assert past.status_code == 400

    req = cmd(harry, "evaluation.add", **{**eval_payload, "actual": 12, "decision": "request"})
    assert req.status_code == 200, req.text
    assert find(req.json()["workspace"]["issues"], issue_id)["status"] == "review"

    # Locked while waiting for verification
    assert cmd(apul, "checklist.add", actionId=action_id, text="Tambahan").status_code == 409

    # 5. Requester cannot approve their own close; reviewer can.
    assert cmd(harry, "issue.decide", issueId=issue_id, kind="approve", note="ok").status_code == 403
    approved = cmd(jolly, "issue.decide", issueId=issue_id, kind="approve", note="Roster terverifikasi")
    assert approved.status_code == 200
    final_issue = find(approved.json()["workspace"]["issues"], issue_id)
    assert final_issue["status"] == "closed" and final_issue["closure"]["approvedBy"] == "om-jolly"

    # 6. Closed issues cannot be deleted; reopen works for the owner.
    admin = login("admin")
    assert cmd(admin, "issue.delete", issueId=issue_id, reason="x").status_code == 409
    assert cmd(harry, "issue.decide", issueId=issue_id, kind="reopen", note="Agent resign lagi").status_code == 200


def test_reminder_log_and_action_delete(login):
    jhon = login("jhon")
    res = cmd(jhon, "reminder.log", issueIds=["ISS-001", "ISS-001", "NOPE"], targetLabel="Apul")
    assert res.status_code == 200 and res.json()["result"]["logged"] == 1

    assert cmd(jhon, "action.delete", actionId="ACT-006", reason="Duplikat").status_code == 403
    jolly = login("jolly")
    assert cmd(jolly, "action.delete", actionId="ACT-006", reason="").status_code == 400
    deleted = cmd(jolly, "action.delete", actionId="ACT-006", reason="Duplikat")
    assert deleted.status_code == 200
    assert all(a["id"] != "ACT-006" for a in deleted.json()["workspace"]["actions"])


# --------------------------------------------------------------------------- team management


def test_super_admin_full_team_lifecycle(login):
    analyst = login("jhon")
    denied = analyst.post("/api/users", json={"name": "Denied", "username": "denied.test", "password": "Password#123", "role": "TL", "site": "Medan"})
    assert denied.status_code == 403

    admin = login("admin")
    assert admin.post("/api/users/sys-admin/status", json={"isActive": False}).status_code == 400
    assert admin.post("/api/users/sys-admin/delete", json={}).status_code == 400

    create_res = admin.post(
        "/api/users",
        json={
            "name": "Budi Uji Struktur",
            "username": "budi.uji.tmp",
            "password": "InitialPass#123",
            "role": "TL",
            "title": "Leader CTB Sumbagut",
            "channel": "CTB Household",
            "site": "SUMBAGUT · CTB Household",
            "reportsTo": "Harry Kurniawan R",
        },
    )
    assert create_res.status_code == 200
    created_id = create_res.json()["createdId"]

    patch_res = admin.patch(
        f"/api/users/{created_id}",
        json={"name": "Budi Uji Mutasi", "username": "budi.uji.tmp", "role": "SPV", "title": "Koordinator", "channel": "Mobile Visitor", "site": "SUMBAGTENG", "reportsTo": "Jolly"},
    )
    assert patch_res.status_code == 200
    assert find(patch_res.json()["workspace"]["users"], created_id)["role"] == "SPV"

    assert admin.post("/api/users/reset-password", json={"userId": created_id, "newPassword": "NewResetPass#456"}).status_code == 200
    budi = login("budi.uji.tmp", "NewResetPass#456")
    assert budi.get("/api/auth/me").status_code == 200

    assert admin.post(f"/api/users/{created_id}/status", json={"isActive": False, "handoverToUserId": "leader-hamzah"}).status_code == 200
    assert budi.get("/api/auth/me").status_code == 401  # sessions revoked on deactivation
    with TestClient(app) as fresh:
        assert fresh.post("/api/auth/login", json={"username": "budi.uji.tmp", "password": "NewResetPass#456"}).status_code == 403

    del_res = admin.post(f"/api/users/{created_id}/delete", json={})
    assert del_res.status_code == 200
    assert created_id not in [u["id"] for u in del_res.json()["workspace"]["users"]]


def test_admin_can_empty_and_restore_workspace(login):
    admin = login("admin")
    snapshot = admin.get("/api/workspace").json()["workspace"]
    cleaned = cmd(admin, "workspace.replace", mode="clean")
    assert cleaned.status_code == 200 and cleaned.json()["workspace"]["issues"] == []
    restored = cmd(admin, "workspace.replace", mode="import", workspace=snapshot)
    assert restored.status_code == 200, restored.text
    assert len(restored.json()["workspace"]["issues"]) == len(snapshot["issues"])
