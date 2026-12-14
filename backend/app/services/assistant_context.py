"""Compact, text-only digest of the workspace given to the AI assistant.

Contains operational data only (issues, actions, evaluations, people by name/role). Emails, password data, avatar URLs and
attachment contents are never included.
"""
from __future__ import annotations

from typing import Any

from ..domain.reminders import generate_reminders, issue_priority

MAX_ISSUES = 300
MAX_ACTIONS = 600
MAX_LOGS = 400
MAX_EVALS = 400

APP_GUIDE = """PANDUAN APLIKASI (Momentum Ops): alur Issue -> Action Improvement -> Evaluasi -> Close.
Menu: Dashboard Tim (ringkasan), Tugas Saya (pekerjaan pribadi + reminder), Pemetaan Issue (daftar/papan issue, ekspor Excel),
Prioritas Action (matriks dampak x usaha), Checklist per PIC (tugas per orang, ringkasan tim), Evaluasi Berkala (jadwal & catat hasil),
Reminder & Laporan (pesan pengingat WA, laporan Excel, snapshot), Struktur Tim (susunan organisasi), Manajemen Akun (Admin).
Cakupan organisasi berhenti di Operation Manager (OM) sebagai puncak. Issue baru hanya dibuat oleh OM atau Koordinator (SPV):
OM menugaskan pelaksana dari bawahan langsungnya, Koordinator membuat issue turunan untuk timnya; pembuat issue otomatis
menjadi pemeriksa close. Indikator hasil terukur (indikator, baseline, target, satuan, arah target) bersifat opsional;
issue tanpa target terukur dinilai dari penyelesaian action & bukti evaluasi saja.
Aturan: pelaksana (pemilik) issue dan pemeriksa close harus orang berbeda; close hanya jika semua action & checklist selesai, evaluasi terakhir
punya bukti dan (bila issue punya target terukur) target tercapai; pemeriksa tidak boleh menambah/menghapus bukti; PIC dapat mengajukan perpanjangan tenggat
(disetujui manajer, bukan oleh pemohon sendiri). Peran: Admin, OM, Analyst, Expert, IT, SPV, Support, TL, Agent."""


def _cut(value: Any, n: int = 140) -> str:
    text = str(value or "").replace("\n", " ").strip()
    return text if len(text) <= n else text[: n - 1] + "…"


def build_context(ws: dict[str, Any], today: str, actor: dict[str, Any]) -> str:
    users = {u["id"]: u for u in ws.get("users", [])}

    def name(uid: str | None) -> str:
        u = users.get(uid or "")
        return f"{u['name']} ({u.get('role', '')})" if u else "-"

    lines = [f"Hari ini: {today}. Pengguna yang bertanya: {actor.get('name')} ({actor.get('role')}).", APP_GUIDE]
    lines.append(f"\nORGANISASI: {ws.get('workspaceName', '-')} (versi struktur {ws.get('orgVersion', '-')}).")
    lines.append(f"STRUKTUR TIM ({len(users)} orang; 'melapor ke' = atasan langsung):")
    for u in ws.get("users", []):
        boss = users.get(u.get("reportsTo") or "")
        boss_txt = f"{boss['name']} ({boss.get('title') or boss.get('role')})" if boss else (u.get("reportsTo") or "-")
        state = "" if u.get("isActive", True) else " | NONAKTIF"
        lines.append(
            f"- {u['name']} | jabatan: {u.get('title') or '-'} | peran: {u.get('role')} | channel: {u.get('channel') or '-'} | "
            f"site: {u.get('site') or '-'} | melapor ke: {boss_txt}{state}"
        )
    evals: dict[str, dict[str, Any]] = {}
    for e in sorted(ws.get("evaluations", []), key=lambda x: x.get("createdAt", "")):
        evals[e["issue"]] = e

    issues = ws.get("issues", [])
    lines.append(f"\nISSUE ({len(issues)} total; prioritas P1 tertinggi s/d P3; status: open/active/blocked/review/closed):")
    for i in issues[:MAX_ISSUES]:
        ev = evals.get(i["id"])
        last = (
            f"aktual terakhir {ev.get('actual') if ev.get('actual') is not None else '-'} {i.get('unit') or ''} ({str(ev.get('createdAt', ''))[:10]})"
            if ev
            else "belum ada evaluasi"
        )
        measure = (
            f"indikator {_cut(i.get('metric') or '-', 60)}: baseline {i.get('baseline') if i.get('baseline') is not None else '-'} "
            f"-> target {i.get('target')} {i.get('unit') or ''}"
            if i.get("target") is not None
            else "tanpa target terukur"
        )
        lines.append(
            f"- {i['id']} | {_cut(i['title'])} | prioritas {issue_priority(i)} | {i.get('status')} | {i.get('category')} | {i.get('location')} | "
            f"akar masalah: {i.get('rootCause') or '-'} | pemilik: {name(i.get('owner'))} | pemeriksa: {name(i.get('reviewer'))} | "
            f"tenggat {i.get('due')} | evaluasi berikutnya {i.get('nextReview')} | {measure} | {last}"
        )

    actions = ws.get("actions", [])
    lines.append(f"\nACTION ({len(actions)} total; status: todo/doing/blocked/done):")
    for a in actions[:MAX_ACTIONS]:
        chk = a.get("checklist", [])
        done = sum(1 for c in chk if c.get("done"))
        extra = f" | kendala: {_cut(a['blocker'], 100)}" if a.get("blocker") else ""
        items = "; ".join(
            f"[{'x' if c.get('done') else ' '}] {_cut(c.get('text'), 70)}" + (f" (catatan: {_cut(c['note'], 60)})" if c.get("note") else "")
            for c in chk[:12]
        )
        ext_info = a.get("extension") or {}
        ext_txt = f" | perpanjangan diminta s/d {ext_info.get('due')} ({_cut(ext_info.get('reason'), 80)})" if ext_info else ""
        lines.append(
            f"- {a['id']} | issue {a['issue']} | {_cut(a['title'])} | PIC {name(a.get('pic'))} | {a.get('status')} | "
            f"tenggat {a.get('due')} | checklist {done}/{len(chk)} | dampak {a.get('impactLevel') or '-'} usaha {a.get('effortLevel') or '-'} | "
            f"langkah berikutnya: {_cut(a.get('nextStep'), 100)}{extra}{ext_txt} | checklist: {items or '-'}"
        )

    evs = sorted(ws.get("evaluations", []), key=lambda x: x.get("createdAt", ""), reverse=True)
    lines.append(f"\nEVALUASI HASIL ({len(evs)} total, terbaru dulu):")
    for e in evs[:MAX_EVALS]:
        lines.append(
            f"- {e['id']} | issue {e['issue']} | {str(e.get('createdAt', ''))[:10]} | aktual {e.get('actual')} | keputusan {e.get('decision')} | "
            f"oleh {name(e.get('actor'))} | evaluasi berikutnya {e.get('nextReview')} | catatan: {_cut(e.get('observation'), 220)} | bukti: {_cut(e.get('evidence'), 120)}"
        )

    logs = sorted(ws.get("logs", []), key=lambda x: x.get("at", ""), reverse=True)
    lines.append(f"\nRIWAYAT AKTIVITAS ({len(logs)} total, terbaru dulu):")
    for lg in logs[:MAX_LOGS]:
        lines.append(f"- {str(lg.get('at', ''))[:16]} | issue {lg.get('issue')} | {name(lg.get('actor'))}: {_cut(lg.get('text'), 200)}")

    notes = ws.get("notes", [])
    if notes:
        lines.append(f"\nCATATAN & DISKUSI ({len(notes)}):")
        for n in notes[-150:]:
            lines.append(f"- {str(n.get('at', ''))[:16]} | issue {n.get('issue')} | {name(n.get('actor'))}: {_cut(n.get('text'), 200)}")

    atts = ws.get("attachments", [])
    if atts:
        lines.append(f"\nLAMPIRAN BUKTI ({len(atts)} berkas; hanya nama berkas, isi tidak dibaca):")
        for a_ in atts[:100]:
            lines.append(f"- issue {a_.get('issue')} | evaluasi {a_.get('evaluation')} | {a_.get('fileName')} | oleh {name(a_.get('uploadedBy'))}")

    rems = generate_reminders(ws, today)
    lines.append(f"\nREMINDER AKTIF ({len(rems)}):")
    for r in rems[:80]:
        lines.append(f"- {r.get('issueId')} | {r.get('kind')} | PIC {name(r.get('picId'))} | {_cut(r.get('headline'), 100)}")
    return "\n".join(lines)
