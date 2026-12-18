"""Siapa yang perlu diberi tahu (notifikasi push) setelah sebuah perintah workspace berhasil.

Fungsi murni: hanya membaca keadaan sebelum/sesudah perintah, tidak mengirim apa pun.
Pelaku perintah tidak pernah menerima notifikasi atas tindakannya sendiri.
Setiap notifikasi membawa ``url`` rute aplikasi mobile (mis. ``/task/ACT-001``) untuk dibuka saat diketuk.
"""
from __future__ import annotations

from typing import Any

from .rules import manager_ids_of


def _by_id(items: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    return {item["id"]: item for item in items}


def _short(text: Any, limit: int = 140) -> str:
    text = " ".join(str(text or "").split())
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def _note(user_ids: list[str | None], title: str, body: str, url: str, kind: str) -> dict[str, Any]:
    return {"userIds": [u for u in user_ids if u], "title": title, "body": _short(body, 180), "url": url, "kind": kind}


def events_for_command(
    command_type: str,
    payload: dict[str, Any],
    result: dict[str, Any],
    before: dict[str, Any],
    after: dict[str, Any],
    actor: dict[str, Any],
) -> list[dict[str, Any]]:
    """Daftar notifikasi ``{userIds, title, body, url, kind}`` untuk satu perintah yang sudah tersimpan."""
    users = _by_id(after.get("users", []))
    issues_before, issues_after = _by_id(before.get("issues", [])), _by_id(after.get("issues", []))
    actions_before, actions_after = _by_id(before.get("actions", [])), _by_id(after.get("actions", []))
    name = lambda uid: (users.get(uid) or {}).get("name") or "Seseorang"  # noqa: E731
    actor_name = actor.get("name") or name(actor.get("id"))
    out: list[dict[str, Any]] = []

    def issue_url(iid: str) -> str:
        return f"/issue/{iid}"

    def task_url(aid: str) -> str:
        return f"/task/{aid}"

    if command_type == "issue.save":
        iid = result.get("issueId")
        issue = issues_after.get(iid)
        if issue:
            old = issues_before.get(iid)
            if old is None:
                out.append(_note([issue["owner"]], "Issue baru untuk Anda", f"{iid} · {issue['title']} — dari {actor_name}", issue_url(iid), "issue_assigned"))
            elif old.get("owner") != issue.get("owner"):
                out.append(_note([issue["owner"]], "Issue dialihkan ke Anda", f"{iid} · {issue['title']} — oleh {actor_name}", issue_url(iid), "issue_assigned"))

    elif command_type == "action.save":
        aid = result.get("actionId")
        action = actions_after.get(aid)
        if action:
            old = actions_before.get(aid)
            issue = issues_after.get(action["issue"]) or {}
            if old is None or old.get("pic") != action.get("pic"):
                out.append(_note([action["pic"]], "Action baru untuk Anda", f"{action['title']} · {issue.get('id', '')} — tenggat {action.get('due', '-')}", task_url(aid), "action_assigned"))
            elif old.get("due") != action.get("due"):
                out.append(_note([action["pic"]], "Tenggat action diubah", f"{action['title']}: {old.get('due')} → {action.get('due')}", task_url(aid), "action_due_changed"))

    elif command_type == "action.status":
        aid = str(payload.get("actionId") or "")
        old, action = actions_before.get(aid), actions_after.get(aid)
        if old and action:
            issue = issues_after.get(action["issue"]) or {}
            pic = users.get(action["pic"]) or {}
            if action["status"] == "blocked" and old.get("status") != "blocked":
                # Pelaksana issue, pemeriksa, dan atasan langsung PIC ikut tahu agar bisa membantu.
                watchers = [issue.get("owner"), issue.get("reviewer"), *manager_ids_of(pic, after.get("users", []))]
                out.append(_note(watchers, "Kendala dilaporkan", f"{name(action['pic'])} · {action['title']}: {action.get('blocker') or 'belum dirinci'}", task_url(aid), "action_blocked"))
            elif action["status"] == "done" and old.get("status") != "done":
                out.append(_note([issue.get("owner")], "Action selesai", f"{name(action['pic'])} menyelesaikan {action['title']} ({issue.get('id', '')})", issue_url(issue.get("id", "")), "action_done"))

    elif command_type == "action.extend_request":
        aid = str(payload.get("actionId") or "")
        action = actions_after.get(aid)
        if action and action.get("extension"):
            issue = issues_after.get(action["issue"]) or {}
            requester = action["extension"].get("by")
            approver = issue.get("owner") if issue.get("owner") != requester else issue.get("reviewer")
            out.append(_note([approver], "Permintaan perpanjangan tenggat", f"{name(requester)} · {action['title']}: {action['due']} → {action['extension'].get('due')}", task_url(aid), "extension_request"))

    elif command_type == "action.extend_decide":
        aid = str(payload.get("actionId") or "")
        old, action = actions_before.get(aid), actions_after.get(aid)
        if old and action and old.get("extension"):
            requester = old["extension"].get("by")
            if result.get("approved"):
                out.append(_note([requester, action.get("pic")], "Perpanjangan disetujui", f"{action['title']}: tenggat baru {action['due']}", task_url(aid), "extension_decided"))
            else:
                out.append(_note([requester, action.get("pic")], "Perpanjangan ditolak", f"{action['title']}: {payload.get('note') or ''}", task_url(aid), "extension_decided"))

    elif command_type == "evaluation.add" and payload.get("decision") == "request":
        iid = str(payload.get("issueId") or "")
        issue = issues_after.get(iid)
        if issue:
            out.append(_note([issue.get("reviewer")], "Pengajuan close menunggu verifikasi", f"{iid} · {issue['title']} — diajukan {actor_name}", issue_url(iid), "close_requested"))

    elif command_type == "issue.decide":
        iid = str(payload.get("issueId") or "")
        old, issue = issues_before.get(iid), issues_after.get(iid)
        if old and issue:
            kind = payload.get("kind")
            requester = (old.get("closure") or {}).get("requestedBy")
            note = payload.get("note") or ""
            if kind == "approve":
                out.append(_note([issue.get("owner"), requester], "Issue resmi closed", f"{iid} · {issue['title']} — {note}", issue_url(iid), "close_decided"))
            elif kind == "reject":
                out.append(_note([issue.get("owner"), requester], "Pengajuan close dikembalikan", f"{iid} · {note}", issue_url(iid), "close_decided"))
            elif kind == "reopen":
                pics = [a["pic"] for a in after.get("actions", []) if a["issue"] == iid]
                out.append(_note([issue.get("owner"), *pics], "Issue dibuka kembali", f"{iid} · {issue['title']} — {note}", issue_url(iid), "issue_reopened"))

    elif command_type == "note.add":
        iid = str(payload.get("issueId") or "")
        issue = issues_after.get(iid)
        if issue:
            pics = [a["pic"] for a in after.get("actions", []) if a["issue"] == iid]
            out.append(_note([issue.get("owner"), issue.get("reviewer"), *pics], f"Catatan baru · {iid}", f"{actor_name}: {payload.get('text') or ''}", issue_url(iid), "note_added"))

    active = {uid for uid, u in users.items() if u.get("isActive", True)}
    cleaned = []
    for item in out:
        ids = []
        for uid in item["userIds"]:
            if uid != actor.get("id") and uid in active and uid not in ids:
                ids.append(uid)
        if ids:
            cleaned.append({**item, "userIds": ids})
    return cleaned


def daily_summary(mine: list[dict[str, Any]], team: list[dict[str, Any]]) -> dict[str, Any] | None:
    """Ringkasan pagi untuk satu orang dari reminder (aturan sama dengan web). None bila tidak ada apa pun."""
    if not mine and not team:
        return None
    count = lambda kinds: sum(1 for r in mine if r["kind"] in kinds)  # noqa: E731
    parts = [
        (count({"overdue"}), "terlambat"),
        (count({"blocked"}), "terhambat"),
        (count({"due_soon"}), "tenggat dekat"),
        (count({"eval_due"}), "evaluasi jatuh tempo"),
        (count({"approval_waiting", "extension_request"}), "menunggu keputusan Anda"),
        (count({"no_action", "stale_update"}), "perlu dilengkapi"),
    ]
    text = " · ".join(f"{n} {label}" for n, label in parts if n)
    if team:
        text = f"{text} · {len(team)} eskalasi tim" if text else f"{len(team)} eskalasi tim perlu dipantau"
    urgent = any(r["severity"] == 0 for r in mine)
    return {"title": "Tugas hari ini" + (" — ada yang terlambat" if urgent else ""), "body": text, "url": "/", "kind": "daily_digest"}
