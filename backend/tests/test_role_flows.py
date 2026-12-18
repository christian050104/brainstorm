"""Skenario alur kerja lengkap per peran (database test).

Satu issue dibawa dari awal sampai Closed oleh orang-orang yang berbeda, lalu setiap aksi
yang TIDAK boleh dilakukan peran tertentu dicoba dan harus ditolak dengan pesan yang jelas.
Jalankan dengan `pytest backend/tests/test_role_flows.py -s` untuk melihat laporan langkahnya.
"""
from __future__ import annotations

import datetime as dt

from backend.app.core.config import local_today

REPORT: list[str] = []


def _day(offset: int) -> str:
    return (dt.date.fromisoformat(local_today()) + dt.timedelta(days=offset)).isoformat()


def cmd(client, type_, payload):
    return client.post("/api/workspace/commands", json={"type": type_, "payload": payload})


def step(who: str, what: str, res, expect: int, expect_text: str | None = None):
    body = res.json() if res.headers.get("content-type", "").startswith("application/json") else {}
    msg = body.get("error") or body.get("message") or body.get("detail") or ""
    ok = res.status_code == expect and (expect_text is None or expect_text.lower() in str(msg).lower())
    REPORT.append(f"{'OK  ' if ok else 'GAGAL'} [{who:8}] {what} -> {res.status_code}" + (f" · {msg}" if msg and res.status_code >= 400 else ""))
    assert ok, f"{who}: {what} -> {res.status_code} {body}"
    return body.get("result", body) if isinstance(body, dict) else body


ISSUE_FIELDS = {
    "title": "Permintaan SDM lokasi A tidak ditindaklanjuti",
    "category": "SDM",
    "location": "Medan - Lokasi A",
    "sourceType": "Data",
    "rootCause": "Permintaan tidak punya PIC dan tidak ada pengingat",
    "evidence": "Permintaan 3 agent belum terpenuhi 14 hari",
    "metric": "Agent terpenuhi",
    "unit": "agent",
    "closeCriteria": "3 agent aktif dan bukti absensi",
    "owner": "koord-harry",
    "baseline": 0,
    "target": 3,
    "direction": "up",
    "cadence": 7,
    "impact": 4,
    "urgency": 4,
    "readiness": 3,
    "effort": 2,
}


def _issue_payload(**over):
    fields = {**ISSUE_FIELDS, "due": _day(20), "nextReview": _day(7), **over}
    return {"fields": fields}


def test_full_lifecycle_and_permissions(login):
    jolly, harry, rahmat, apul = login("jolly"), login("harry"), login("rahmat"), login("apul")
    jhon, admin = login("jhon"), login("admin")

    # 1. Pemetaan issue: hanya OM dan Koordinator yang membuat issue; pembuat otomatis menjadi pemeriksa close.
    step("apul", "TL membuat issue baru", cmd(apul, "issue.save", _issue_payload(owner="leader-apul")), 403, "Operation Manager atau Koordinator")
    step("jhon", "Analyst membuat issue baru", cmd(jhon, "issue.save", _issue_payload()), 403, "Operation Manager atau Koordinator")
    step("admin", "Admin membuat issue baru", cmd(admin, "issue.save", _issue_payload()), 403, "Operation Manager atau Koordinator")
    body = step("jolly", "OM menugaskan issue SDM ke Koordinator Harry", cmd(jolly, "issue.save", _issue_payload()), 200)
    iid = body["issueId"]
    ws = jolly.get("/api/workspace").json()["workspace"]
    assert next(i for i in ws["issues"] if i["id"] == iid)["reviewer"] == "om-jolly", "pembuat issue harus menjadi pemeriksa"
    step("jolly", "OM menugaskan ke Expert (bawahan langsung OM)", cmd(jolly, "issue.save", _issue_payload(owner="expert-tri")), 200)
    step("jolly", "OM menugaskan langsung ke TL (bukan bawahan langsung)", cmd(jolly, "issue.save", _issue_payload(owner="leader-apul")), 400, "bawahan langsung")
    step("jolly", "OM menugaskan dirinya sendiri", cmd(jolly, "issue.save", _issue_payload(owner="om-jolly")), 400, "berbeda")
    body = step("harry", "Koordinator membuat issue turunan untuk TL timnya", cmd(harry, "issue.save", _issue_payload(owner="leader-apul")), 200)
    apul_issue = body["issueId"]
    step("harry", "Koordinator menugaskan TL tim Koordinator lain", cmd(harry, "issue.save", _issue_payload(owner="leader-arif")), 400, "bawahan langsung")
    step("jolly", "target = baseline ditolak", cmd(jolly, "issue.save", _issue_payload(target=0)), 400, "target")
    step("jolly", "judul kosong ditolak", cmd(jolly, "issue.save", _issue_payload(title="")), 400, "wajib")

    # 2. Edit & hapus issue
    step("rahmat", "Support (bukan owner) edit issue Harry", cmd(rahmat, "issue.save", {**_issue_payload(), "issueId": iid, "reason": "x"}), 403)
    step("harry", "owner edit issue tanpa alasan ditolak", cmd(harry, "issue.save", {**_issue_payload(), "issueId": iid}), 400, "alasan")
    step("harry", "owner edit issue dengan alasan", cmd(harry, "issue.save", {**_issue_payload(), "issueId": iid, "reason": "rapikan target"}), 200)
    step("rahmat", "Support hapus issue", cmd(rahmat, "issue.delete", {"issueId": apul_issue, "reason": "x"}), 403)
    step("harry", "SPV hapus issue", cmd(harry, "issue.delete", {"issueId": apul_issue, "reason": "x"}), 403)
    step("jhon", "Analyst memberi catatan data di issue orang lain", cmd(jhon, "note.add", {"issueId": apul_issue, "text": "Angka contacted turun 3 pp minggu ini"}), 200)
    step("jhon", "Analyst hapus issue", cmd(jhon, "issue.delete", {"issueId": apul_issue, "reason": "duplikat"}), 403, "OM atau Admin")
    step("jhon", "Analyst mengubah issue orang lain", cmd(jhon, "issue.save", {**_issue_payload(), "issueId": iid, "reason": "x"}), 403)
    step("jolly", "OM hapus issue tanpa alasan", cmd(jolly, "issue.delete", {"issueId": apul_issue}), 400, "alasan")
    step("jolly", "OM hapus issue (dengan alasan)", cmd(jolly, "issue.delete", {"issueId": apul_issue, "reason": "duplikat"}), 200)

    # 3. Action improvement
    action_fields = {
        "title": "Kirim ulang permintaan SDM ke HC",
        "pic": "admin-rahmat",
        "due": _day(5),
        "status": "todo",
        "impactLevel": "high",
        "effortLevel": "low",
        "nextStep": "Siapkan form permintaan",
        "checklist": [{"text": "Form permintaan terkirim"}, {"text": "HC konfirmasi terima"}],
    }
    step("rahmat", "PIC non-manager menambah action", cmd(rahmat, "action.save", {"issueId": iid, "fields": action_fields}), 403)
    step("harry", "action tanpa checklist ditolak", cmd(harry, "action.save", {"issueId": iid, "fields": {**action_fields, "checklist": []}}), 400, "checklist")
    no_impact = {k: v for k, v in action_fields.items() if k != "impactLevel"}
    no_effort = {k: v for k, v in action_fields.items() if k != "effortLevel"}
    step("harry", "action baru tanpa dampak ditolak", cmd(harry, "action.save", {"issueId": iid, "fields": no_impact}), 400, "dampak")
    step("harry", "action baru tanpa usaha ditolak", cmd(harry, "action.save", {"issueId": iid, "fields": no_effort}), 400, "usaha")
    body = step("harry", "owner menambah action untuk Rahmat", cmd(harry, "action.save", {"issueId": iid, "fields": action_fields}), 200)
    aid = body["actionId"]

    ws = harry.get("/api/workspace").json()["workspace"]
    action = next(a for a in ws["actions"] if a["id"] == aid)
    c1, c2 = action["checklist"][0]["id"], action["checklist"][1]["id"]

    # 3b. Menilai ulang dampak/usaha dari kartu Matriks Prioritas (payload sama dengan yang dikirim UI)
    rate = {
        "title": action["title"], "pic": action["pic"], "due": action["due"], "status": action["status"],
        "expectedImpact": action["expectedImpact"], "blocker": action.get("blocker") or "",
        "nextStep": action["nextStep"], "checklist": action["checklist"],
    }
    reason = "Penilaian ulang dampak dan usaha dari Matriks Prioritas."
    step("apul", "TL lain tidak boleh menilai ulang action Rahmat", cmd(apul, "action.save", {"issueId": iid, "actionId": aid, "fields": {**rate, "impactLevel": "low", "effortLevel": "low"}, "reason": reason}), 403)
    step("rahmat", "PIC menilai ulang action sendiri", cmd(rahmat, "action.save", {"issueId": iid, "actionId": aid, "fields": {**rate, "impactLevel": "medium", "effortLevel": "high"}, "reason": reason}), 200)
    ws = harry.get("/api/workspace").json()["workspace"]
    rated = next(a for a in ws["actions"] if a["id"] == aid)
    assert (rated["impactLevel"], rated["effortLevel"]) == ("medium", "high"), "penilaian baru harus tersimpan"
    assert [c["text"] for c in rated["checklist"]] == [c["text"] for c in action["checklist"]], "checklist tidak boleh berubah"
    REPORT.append("OK   [sistem  ] penilaian ulang tersimpan tanpa mengubah checklist")

    # 4. PIC bekerja
    step("apul", "TL lain mencentang checklist milik Rahmat", cmd(apul, "checklist.toggle", {"actionId": aid, "checkId": c1, "done": True}), 403)
    step("apul", "TL lain mengubah status action Rahmat", cmd(apul, "action.status", {"actionId": aid, "status": "doing"}), 403)
    step("rahmat", "PIC mencentang checklist 1", cmd(rahmat, "checklist.toggle", {"actionId": aid, "checkId": c1, "done": True, "note": "Tiket HC-101"}), 200)
    ws = harry.get("/api/workspace").json()["workspace"]
    item = next(c for a in ws["actions"] if a["id"] == aid for c in a["checklist"] if c["id"] == c1)
    assert item["doneBy"], "siapa yang mencentang harus tercatat"
    assert item["doneAt"] and item["note"] == "Tiket HC-101", "waktu dan catatan harus tersimpan"
    REPORT.append("OK   [sistem  ] centang checklist mencatat siapa, kapan, dan catatan")
    step("rahmat", "status Terhambat tanpa kendala ditolak", cmd(rahmat, "action.status", {"actionId": aid, "status": "blocked"}), 400, "kendala")
    step("rahmat", "status Terhambat + kendala", cmd(rahmat, "action.status", {"actionId": aid, "status": "blocked", "blocker": "HC belum merespons"}), 200)
    ws = harry.get("/api/workspace").json()["workspace"]
    assert next(i for i in ws["issues"] if i["id"] == iid)["status"] == "blocked", "issue harus ikut Terhambat"
    REPORT.append("OK   [sistem  ] status issue otomatis ikut Terhambat saat ada action terhambat")
    step("rahmat", "tandai Selesai padahal checklist belum lengkap", cmd(rahmat, "action.status", {"actionId": aid, "status": "done"}), 400, "checklist")
    step("rahmat", "PIC memindahkan PIC ke orang lain", cmd(rahmat, "action.save", {"issueId": iid, "actionId": aid, "reason": "x", "fields": {**action_fields, "pic": "leader-apul", "status": "doing", "checklist": action["checklist"]}}), 403)
    step("rahmat", "PIC menambah langkah checklist", cmd(rahmat, "checklist.add", {"actionId": aid, "text": "Catat nomor tiket HC"}), 200)
    step("rahmat", "langkah checklist kembar ditolak", cmd(rahmat, "checklist.add", {"actionId": aid, "text": "catat nomor tiket hc"}), 409)

    # 4b. Perpanjangan tenggat
    due = next(a for a in ws["actions"] if a["id"] == aid)["due"]
    later = (dt.date.fromisoformat(due) + dt.timedelta(days=5)).isoformat()
    step("rahmat", "perpanjangan dengan tanggal lebih awal ditolak", cmd(rahmat, "action.extend_request", {"actionId": aid, "newDue": due, "reason": "x"}), 400, "lebih lambat")
    step("rahmat", "perpanjangan tanpa alasan ditolak", cmd(rahmat, "action.extend_request", {"actionId": aid, "newDue": later}), 400, "wajib")
    step("apul", "TL lain mengajukan perpanjangan action Rahmat", cmd(apul, "action.extend_request", {"actionId": aid, "newDue": later, "reason": "x"}), 403)
    step("rahmat", "PIC mengajukan perpanjangan", cmd(rahmat, "action.extend_request", {"actionId": aid, "newDue": later, "reason": "Menunggu respons HC"}), 200)
    step("rahmat", "PIC menyetujui perpanjangannya sendiri", cmd(rahmat, "action.extend_decide", {"actionId": aid, "approve": True}), 403)
    step("apul", "TL lain memutuskan perpanjangan", cmd(apul, "action.extend_decide", {"actionId": aid, "approve": True}), 403)
    step("harry", "penolakan tanpa alasan ditolak", cmd(harry, "action.extend_decide", {"actionId": aid, "approve": False}), 400, "alasan")
    step("harry", "owner menyetujui perpanjangan", cmd(harry, "action.extend_decide", {"actionId": aid, "approve": True}), 200)
    ws = harry.get("/api/workspace").json()["workspace"]
    moved = next(a for a in ws["actions"] if a["id"] == aid)
    assert moved["due"] == later and "extension" not in moved, "tenggat harus berpindah dan permintaan hilang"
    REPORT.append("OK   [sistem  ] perpanjangan disetujui memindahkan tenggat")
    step("harry", "persetujuan tanpa permintaan ditolak", cmd(harry, "action.extend_decide", {"actionId": aid, "approve": True}), 400, "tidak ada")

    # 4c. Catatan diskusi
    step("apul", "TL yang tidak terlibat menulis catatan", cmd(apul, "note.add", {"issueId": iid, "text": "halo"}), 403)
    step("rahmat", "catatan kosong ditolak", cmd(rahmat, "note.add", {"issueId": iid, "text": "  "}), 400, "wajib")
    nid = step("rahmat", "PIC action menulis catatan", cmd(rahmat, "note.add", {"issueId": iid, "text": "Sudah telepon HR, menunggu Senin."}), 200)["noteId"]
    ws = harry.get("/api/workspace").json()["workspace"]
    saved = [n for n in ws["notes"] if n["issue"] == iid]
    assert len(saved) == 1 and saved[0]["actor"] == next(a["pic"] for a in ws["actions"] if a["id"] == aid) and "Senin" in saved[0]["text"], "catatan harus tersimpan dengan penulisnya"
    REPORT.append("OK   [sistem  ] catatan diskusi tersimpan dan terbaca pemilik")
    step("apul", "TL lain menghapus catatan orang", cmd(apul, "note.delete", {"noteId": nid}), 403)
    step("harry", "owner menghapus catatan", cmd(harry, "note.delete", {"noteId": nid}), 200)
    step("rahmat", "PIC menulis catatan lagi", cmd(rahmat, "note.add", {"issueId": iid, "text": "Update: HR sudah merespons."}), 200)

    # 5. Evaluasi
    base_eval = {"issueId": iid, "actual": 1, "observation": "1 agent masuk", "evidence": "Absensi 1 agent", "decision": "continue", "nextReview": _day(7)}
    step("rahmat", "PIC mencatat evaluasi", cmd(rahmat, "evaluation.add", base_eval), 403)
    step("harry", "evaluasi dengan jadwal berikutnya hari ini ditolak", cmd(harry, "evaluation.add", {**base_eval, "nextReview": local_today()}), 400, "setelah hari ini")
    step("harry", "evaluasi tanpa bukti ditolak", cmd(harry, "evaluation.add", {**base_eval, "evidence": ""}), 400, "wajib")
    step("harry", "ajukan close padahal action belum selesai", cmd(harry, "evaluation.add", {**base_eval, "decision": "request"}), 400, "100% close")
    body = step("harry", "evaluasi 'lanjutkan' (progres 1 dari 3)", cmd(harry, "evaluation.add", base_eval), 200)
    eval1 = body["evaluationId"]

    # 6. Lampiran bukti
    png = bytes.fromhex("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000001e221bc330000000049454e44ae426082")

    def upload(client, eid):
        return client.post("/api/attachments", params={"issueId": iid, "evaluationId": eid, "name": "bukti.png"}, content=png)

    step("rahmat", "PIC action mengunggah foto bukti", upload(rahmat, eval1), 200)
    step("apul", "orang yang bukan PIC/owner mengunggah bukti", upload(apul, eval1), 403)

    # 7. Selesaikan action lalu ajukan close
    step("rahmat", "PIC centang checklist 2", cmd(rahmat, "checklist.toggle", {"actionId": aid, "checkId": c2, "done": True}), 200)
    ws = harry.get("/api/workspace").json()["workspace"]
    extra = next(a for a in ws["actions"] if a["id"] == aid)["checklist"][-1]["id"]
    step("rahmat", "PIC centang langkah tambahan", cmd(rahmat, "checklist.toggle", {"actionId": aid, "checkId": extra, "done": True}), 200)
    step("rahmat", "PIC tandai action Selesai", cmd(rahmat, "action.status", {"actionId": aid, "status": "done"}), 200)
    step("harry", "ajukan close dengan aktual di bawah target", cmd(harry, "evaluation.add", {**base_eval, "actual": 2, "decision": "request"}), 400, "belum mencapai target")
    body = step("harry", "evaluasi target tercapai + ajukan verifikasi close", cmd(harry, "evaluation.add", {**base_eval, "actual": 3, "evidence": "Absensi 3 agent", "decision": "request"}), 200)
    eval2 = body["evaluationId"]
    step("harry", "owner mengunggah bukti pada evaluasi 2", upload(harry, eval2), 200)

    # 8. Verifikasi close (empat mata)
    step("harry", "perubahan dikunci saat menunggu verifikasi", cmd(harry, "action.status", {"actionId": aid, "status": "doing"}), 409, "dikunci")
    step("harry", "pemohon menyetujui close sendiri", cmd(harry, "issue.decide", {"issueId": iid, "kind": "approve", "note": "ok"}), 403)
    step("rahmat", "PIC menyetujui close", cmd(rahmat, "issue.decide", {"issueId": iid, "kind": "approve", "note": "ok"}), 403)
    step("apul", "TL menyetujui close", cmd(apul, "issue.decide", {"issueId": iid, "kind": "approve", "note": "ok"}), 403)
    step("jolly", "reviewer (OM pembuat) mengembalikan pengajuan (tanpa catatan ditolak)", cmd(jolly, "issue.decide", {"issueId": iid, "kind": "reject"}), 400, "catatan")
    step("jolly", "reviewer (OM pembuat) mengembalikan pengajuan", cmd(jolly, "issue.decide", {"issueId": iid, "kind": "reject", "note": "foto bukti kurang jelas"}), 200)
    ws = harry.get("/api/workspace").json()["workspace"]
    assert next(i for i in ws["issues"] if i["id"] == iid)["status"] in ("active", "blocked")
    body = step("harry", "owner ajukan close lagi", cmd(harry, "evaluation.add", {**base_eval, "actual": 3, "evidence": "Absensi 3 agent + foto", "decision": "request"}), 200)
    step("jolly", "reviewer (OM pembuat) menyetujui close", cmd(jolly, "issue.decide", {"issueId": iid, "kind": "approve", "note": "bukti sah"}), 200)

    # 9. Setelah Closed
    step("harry", "hapus issue Closed", cmd(harry, "issue.delete", {"issueId": iid, "reason": "x"}), 403)
    step("jolly", "OM hapus issue Closed (arsip)", cmd(jolly, "issue.delete", {"issueId": iid, "reason": "x"}), 409, "arsip")
    step("harry", "tambah action pada issue Closed", cmd(harry, "action.save", {"issueId": iid, "fields": action_fields}), 409, "dikunci")
    step("rahmat", "PIC membuka kembali issue", cmd(rahmat, "issue.decide", {"issueId": iid, "kind": "reopen", "note": "x"}), 403)
    step("jolly", "OM membuka kembali issue (Reopen)", cmd(jolly, "issue.decide", {"issueId": iid, "kind": "reopen", "note": "angka turun lagi"}), 200)

    # 10. Log audit
    ws = jolly.get("/api/workspace").json()["workspace"]
    logs = [lg["text"] for lg in ws["logs"] if lg["issue"] == iid]
    assert any("Close disetujui" in t for t in logs) and any("Reopen" in t for t in logs)
    REPORT.append(f"OK   [sistem  ] riwayat audit issue lengkap ({len(logs)} baris)")

    # 11. Pengingat: halaman otomatis hanya untuk Admin/OM
    step("apul", "TL membuka panel pengingat otomatis", apul.get("/api/reminders/automation"), 403)
    step("harry", "SPV membuka panel pengingat otomatis", harry.get("/api/reminders/automation"), 403)
    step("jolly", "OM membuka panel pengingat otomatis", jolly.get("/api/reminders/automation"), 200)
    step("admin", "Admin membuka panel pengingat otomatis", admin.get("/api/reminders/automation"), 200)
    step("jhon", "Analyst membuka panel pengingat otomatis", jhon.get("/api/reminders/automation"), 403)

    # 12. Pengelolaan akun: hanya Admin
    new_user = {"name": "Uji Coba", "username": "ujicoba", "email": "ujicoba@perusahaan.id", "password": "Rahasia#2026", "role": "TL", "site": "Medan", "title": "Leader Uji", "channel": "email"}
    step("jolly", "OM menambah akun", jolly.post("/api/users", json=new_user), 403)
    step("jhon", "Analyst menambah akun", jhon.post("/api/users", json=new_user), 403)
    created = step("admin", "Admin menambah akun", admin.post("/api/users", json=new_user), 200)
    step("admin", "username kembar ditolak", admin.post("/api/users", json=new_user), 409)
    uid = (created.get("user") or {}).get("id") or created.get("userId")
    if uid:
        step("jolly", "OM mereset password akun", jolly.post("/api/users/reset-password", json={"userId": uid, "newPassword": "Baru#Sekali2026"}), 403)
        step("admin", "Admin mereset password akun", admin.post("/api/users/reset-password", json={"userId": uid, "newPassword": "Baru#Sekali2026"}), 200)
        step("admin", "Admin menonaktifkan akun", admin.post(f"/api/users/{uid}/status", json={"isActive": False}), 200)

    # 13. Admin-only: kosongkan/impor workspace
    step("jolly", "OM mengosongkan workspace", cmd(jolly, "workspace.replace", {"mode": "clean"}), 403)
    step("jhon", "Analyst mengosongkan workspace", cmd(jhon, "workspace.replace", {"mode": "clean"}), 403)

    print("\n=== LAPORAN SKENARIO ===")
    for line in REPORT:
        print(line)
    print(f"Total langkah: {len(REPORT)}")


def test_measurable_indicator_is_optional(login):
    """Indikator hasil terukur (indikator, baseline, target, satuan, arah) boleh dikosongkan."""
    jolly, harry = login("jolly"), login("harry")
    empty = {"metric": "", "unit": "", "baseline": None, "target": None, "direction": ""}
    body = step("jolly", "OM membuat issue tanpa indikator terukur", cmd(jolly, "issue.save", _issue_payload(**empty)), 200)
    iid = body["issueId"]
    issue = next(i for i in jolly.get("/api/workspace").json()["workspace"]["issues"] if i["id"] == iid)
    assert (issue["metric"], issue["unit"], issue["baseline"], issue["target"], issue["direction"]) == ("", "", None, None, "")

    step("jolly", "target tanpa baseline & arah ditolak", cmd(jolly, "issue.save", _issue_payload(**{**empty, "target": 5})), 400, "arah")
    step("jolly", "arah bertentangan dengan baseline → target ditolak", cmd(jolly, "issue.save", _issue_payload(baseline=10, target=5, direction="up")), 400, "arah")
    body = step("jolly", "arah dikosongkan → otomatis dari baseline → target", cmd(jolly, "issue.save", _issue_payload(baseline=10, target=5, direction="")), 200)
    inferred = next(i for i in jolly.get("/api/workspace").json()["workspace"]["issues"] if i["id"] == body["issueId"])
    assert inferred["direction"] == "down"

    base_eval = {"issueId": iid, "observation": "Roster mulai terisi", "evidence": "Rekap roster", "decision": "continue", "nextReview": _day(7)}
    step("harry", "evaluasi tanpa nilai aktual pada issue tanpa target", cmd(harry, "evaluation.add", base_eval), 200)
    ws = jolly.get("/api/workspace").json()["workspace"]
    assert next(e for e in ws["evaluations"] if e["issue"] == iid)["actual"] is None
    step("jolly", "evaluasi tanpa nilai aktual pada issue bertarget ditolak", cmd(jolly, "evaluation.add", {**base_eval, "issueId": body["issueId"]}), 400, "aktual")


def test_optional_scores_and_structured_location(login):
    """Kesiapan & usaha boleh kosong; region/branch/kanal tersimpan di samping teks lokasi."""
    jolly = login("jolly")
    over = {"readiness": None, "effort": "", "region": "SUMBAGUT", "branch": "MEDAN", "channel": "OBC Dunning (C3MR)",
            "location": "SUMBAGUT · MEDAN · OBC Dunning (C3MR)"}
    body = step("jolly", "issue tanpa skor kesiapan & usaha", cmd(jolly, "issue.save", _issue_payload(**over)), 200)
    issue = next(i for i in jolly.get("/api/workspace").json()["workspace"]["issues"] if i["id"] == body["issueId"])
    assert (issue["readiness"], issue["effort"]) == (None, None)
    assert (issue["region"], issue["branch"], issue["channel"]) == ("SUMBAGUT", "MEDAN", "OBC Dunning (C3MR)")
    step("jolly", "dampak wajib", cmd(jolly, "issue.save", _issue_payload(impact=None)), 400, "dampak")
    step("jolly", "skor usaha di luar 1-5 ditolak", cmd(jolly, "issue.save", _issue_payload(effort=9)), 400, "usaha")


def test_action_pic_stays_within_issue_executor_team(login):
    """OM -> Koordinator -> TL. An issue for someone without subordinates stops with them."""
    jolly, tri, harry = login("jolly"), login("tri"), login("harry")
    body = step("jolly", "OM menugaskan issue ke Expert", cmd(jolly, "issue.save", _issue_payload(owner="expert-tri")), 200)
    act = {"title": "Review rekaman", "due": _day(5), "status": "todo", "impactLevel": "high", "effortLevel": "low",
           "checklist": [{"id": "c1", "text": "Ambil sampel", "done": False}]}
    step("tri", "Expert menugaskan action ke TL tim lain", cmd(tri, "action.save", {"issueId": body["issueId"], "fields": {**act, "pic": "leader-apul"}}), 400, "bawahan langsung")
    step("tri", "Expert mengerjakan action sendiri", cmd(tri, "action.save", {"issueId": body["issueId"], "fields": {**act, "pic": "expert-tri"}}), 200)
    body = step("jolly", "OM menugaskan issue ke Koordinator", cmd(jolly, "issue.save", _issue_payload(owner="koord-harry")), 200)
    step("harry", "Koordinator membagi action ke TL-nya", cmd(harry, "action.save", {"issueId": body["issueId"], "fields": {**act, "pic": "leader-antra"}}), 200)
    step("harry", "Koordinator membagi action ke TL Koordinator lain", cmd(harry, "action.save", {"issueId": body["issueId"], "fields": {**act, "pic": "leader-hamzah"}}), 400, "bawahan langsung")
    step("jolly", "OM menambah action langsung ke TL di issue Koordinator", cmd(jolly, "action.save", {"issueId": body["issueId"], "fields": {**act, "pic": "leader-ricky"}}), 200)


def test_closing_rules_without_target():
    from backend.app.domain.rules import get_closing_errors, has_measurable_target, is_target_met

    issue = {"id": "ISS-X", "target": None, "direction": "", "baseline": None}
    action = {"issue": "ISS-X", "status": "done", "checklist": [{"done": True}]}
    evaluation = {"issue": "ISS-X", "actual": None, "evidence": "Foto roster", "createdAt": "2026-12-14T08:00:00Z", "id": "E1"}
    ws = {"issues": [issue], "actions": [action], "evaluations": [evaluation]}
    assert not has_measurable_target(issue)
    assert not is_target_met(issue, evaluation)
    assert get_closing_errors(ws, "ISS-X") == []
    issue.update(target=3, direction="up")
    assert get_closing_errors(ws, "ISS-X") == ["Aktual evaluasi belum mencapai target."]


def _edit_user(admin, uid, **over):
    ws = admin.get("/api/workspace").json()["workspace"]
    u = next(x for x in ws["users"] if x["id"] == uid)
    body = {k: u.get(k) or "" for k in ("name", "username", "email", "role", "site", "title", "channel")}
    return admin.patch(f"/api/users/{uid}", json={**body, **over})


def test_reporting_lines_use_account_ids(login):
    """Atasan dipilih per akun: pindah tim langsung mengubah hak menugaskan, nama boleh berubah, tanpa loop."""
    admin, harry = login("admin"), login("harry")
    ws = admin.get("/api/workspace").json()["workspace"]
    apul = next(u for u in ws["users"] if u["id"] == "leader-apul")
    assert sorted(apul["managerIds"]) == ["koord-azhrina", "koord-harry"], "teks lama harus terkonversi ke ID"

    res = _edit_user(admin, "leader-apul", managerIds=["koord-azhrina"])
    assert res.status_code == 200, res.text
    apul = next(u for u in res.json()["workspace"]["users"] if u["id"] == "leader-apul")
    assert apul["reportsTo"] == "Azhrina N"

    issue = step("jolly", "OM menugaskan issue ke Harry", cmd(login("jolly"), "issue.save", _issue_payload(owner="koord-harry")), 200)
    act = {"title": "Uji", "due": _day(5), "status": "todo", "impactLevel": "high", "effortLevel": "low",
           "checklist": [{"id": "c1", "text": "Langkah", "done": False}]}
    step("harry", "Harry menugaskan Apul setelah Apul pindah tim", cmd(harry, "action.save", {"issueId": issue["issueId"], "fields": {**act, "pic": "leader-apul"}}), 400, "bawahan langsung")

    # Renaming the Koordinator keeps the team attached.
    res = _edit_user(admin, "koord-azhrina", name="Azhrina Nasution", managerIds=["om-jolly"])
    assert res.status_code == 200, res.text
    apul = next(u for u in res.json()["workspace"]["users"] if u["id"] == "leader-apul")
    assert apul["reportsTo"] == "Azhrina Nasution" and apul["managerIds"] == ["koord-azhrina"]

    # No loops and no self-manager.
    assert _edit_user(admin, "koord-azhrina", managerIds=["leader-apul"]).status_code == 400
    assert _edit_user(admin, "leader-apul", managerIds=["leader-apul"]).status_code == 400
    assert _edit_user(admin, "leader-apul", managerIds=["sys-admin"]).status_code == 400
    # Restore for other tests.
    assert _edit_user(admin, "koord-azhrina", name="Azhrina N", managerIds=["om-jolly"]).status_code == 200
    assert _edit_user(admin, "leader-apul", managerIds=["koord-harry", "koord-azhrina"]).status_code == 200
