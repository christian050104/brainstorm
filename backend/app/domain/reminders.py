"""Server-side reminder rules: a faithful port of ``generateReminders`` in
``frontend/src/lib/domain/opsEngine.js`` so automatic daily digests contain exactly what users see
in the app. ``backend/tests/test_reminders.py`` checks both implementations give the same result.
"""
from __future__ import annotations

import datetime as dt
from typing import Any

CADENCE_LABELS = {1: "Daily", 7: "Weekly", 14: "Biweekly"}
PRIO_RANK = {"P1": 0, "P2": 1, "P3": 2}


def _date(day: str) -> dt.date:
    return dt.date.fromisoformat(str(day)[:10])


def day_diff(day_a: str, day_b: str) -> int:
    return (_date(day_a) - _date(day_b)).days


def shift_day(day: str, offset: int) -> str:
    return (_date(day) + dt.timedelta(days=offset)).isoformat()


def issue_priority(issue: dict[str, Any]) -> str:
    impact, urgency = issue.get("impact") or 0, issue.get("urgency") or 0
    if impact >= 4 and urgency >= 4:
        return "P1"
    if impact >= 3 or urgency >= 4:
        return "P2"
    return "P3"


def action_quadrant_label(action: dict[str, Any]) -> str:
    """Same labels as ACTION_QUADRANTS in the frontend (opsEngine.js)."""
    impact = action.get("impactLevel")
    effort = action.get("effortLevel")
    if impact not in ("high", "medium", "low") or effort not in ("high", "medium", "low"):
        return "Belum Dinilai"
    if impact == "high" and effort in ("low", "medium"):
        return "Kerjakan Dulu"
    if impact == "high" and effort == "high":
        return "Proyek Besar"
    if impact == "medium" and effort in ("low", "medium"):
        return "Rutin"
    return "Tinjau Ulang"


def _fmt_num(value: Any) -> str:
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value)


def generate_reminders(ws: dict[str, Any], today: str) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    for issue in (i for i in ws["issues"] if i["status"] != "closed"):
        prio = issue_priority(issue)
        actions = [a for a in ws["actions"] if a["issue"] == issue["id"]]
        cadence = int(issue.get("cadence") or 7)
        cadence_label = CADENCE_LABELS.get(cadence)

        def watchers(pic_id: str | None, _issue: dict[str, Any] = issue) -> list[str]:
            out: list[str] = []
            for uid in (_issue.get("owner"), _issue.get("reviewer")):
                if uid and uid != pic_id and uid not in out:
                    out.append(uid)
            return out

        base = {"issueId": issue["id"], "issueTitle": issue["title"], "priority": prio}

        if issue["status"] == "open" and not actions:
            age = day_diff(today, issue["createdAt"]) if issue.get("createdAt") else 0
            items.append({
                **base,
                "id": f"REM-NOACT-{issue['id']}",
                "kind": "no_action",
                "severity": 1 if age >= 2 else 2,
                "badge": "Belum Ada Action",
                "actionId": None,
                "picId": issue.get("owner"),
                "escalateTo": watchers(issue.get("owner")) if age >= 3 else [],
                "due": (issue.get("createdAt") or today)[:10],
                "quadrant": "Pemetaan",
                "headline": f"Tentukan action untuk: {issue['title']}",
                "detail": (
                    f"Issue sudah dipetakan{f' {age} hari lalu' if age else ''} tetapi belum ada action improvement & PIC. "
                    "Tanpa action, issue ini mudah terlupa."
                ),
            })

        for action in actions:
            if action["status"] == "done":
                continue
            open_checks = [c for c in action.get("checklist", []) if not c.get("done")]
            quad = action_quadrant_label(action)
            a_base = {**base, "actionId": action["id"], "picId": action["pic"], "quadrant": quad}

            if action["due"] < today:
                late = day_diff(today, action["due"])
                first = open_checks[0]["text"] if open_checks else "Update status"
                items.append({
                    **a_base,
                    "id": f"REM-OVER-{action['id']}",
                    "kind": "overdue",
                    "severity": 0,
                    "badge": f"Terlambat H+{late}",
                    "escalateTo": watchers(action["pic"]),
                    "due": action["due"],
                    "headline": action["title"],
                    "detail": f'{len(open_checks)} checklist belum close (misal: "{first}"). Segera konfirmasi progres atau eskalasi.',
                })
            elif action["due"] <= shift_day(today, 2):
                left = day_diff(action["due"], today)
                items.append({
                    **a_base,
                    "id": f"REM-SOON-{action['id']}",
                    "kind": "due_soon",
                    "severity": 1,
                    "badge": "Jatuh Tempo Hari Ini" if left == 0 else f"H-{left} Tenggat",
                    "escalateTo": [],
                    "due": action["due"],
                    "headline": action["title"],
                    "detail": f"Tenggat {'hari ini' if left == 0 else f'{left} hari lagi'}; sisa {len(open_checks)} checklist terbuka.",
                })

            ext = action.get("extension")
            if ext:
                decider = issue.get("owner") if issue.get("owner") != ext.get("by") else issue.get("reviewer")
                items.append({
                    **a_base,
                    "id": f"REM-EXT-{action['id']}",
                    "kind": "extension_request",
                    "severity": 1,
                    "badge": "Perpanjangan Menunggu Keputusan",
                    "picId": decider,
                    "requesterId": ext.get("by"),
                    "escalateTo": [],
                    "due": action["due"],
                    "headline": f"Perpanjangan tenggat: {action['title']}",
                    "detail": f"Diajukan {action['due']} → {ext.get('due')}. Alasan: {ext.get('reason')}",
                })

            if action["status"] == "blocked":
                items.append({
                    **a_base,
                    "id": f"REM-BLK-{action['id']}",
                    "kind": "blocked",
                    "severity": 0,
                    "badge": "Terhambat / Eskalasi",
                    "escalateTo": watchers(action["pic"]),
                    "due": action["due"],
                    "headline": f"Kendala pada {action['title']}",
                    "detail": f'Blocker: "{action.get("blocker") or "Belum dirinci"}". Perlu tindak lanjut / bantuan SPV atau OM.',
                })

            stale = day_diff(today, action["updatedAt"])
            if stale >= cadence:
                items.append({
                    **a_base,
                    "id": f"REM-STALE-{action['id']}",
                    "kind": "stale_update",
                    "severity": 2,
                    "badge": f"Belum Update {stale} Hari",
                    "escalateTo": watchers(action["pic"]) if stale >= cadence * 2
                    else [u for u in [issue.get("owner")] if u != action["pic"]],
                    "due": action["updatedAt"][:10],
                    "headline": action["title"],
                    "detail": (
                        f"Melewati ritme update {cadence_label or 'berkala'} ({cadence} hari). "
                        "Jangan sampai kehilangan momentum."
                    ),
                })

        if issue["status"] != "review" and issue["nextReview"] <= today:
            late_eval = day_diff(today, issue["nextReview"])
            sign = "≥" if issue.get("direction") == "up" else "≤"
            items.append({
                **base,
                "id": f"REM-EVAL-{issue['id']}",
                "kind": "eval_due",
                "severity": 1 if late_eval > 0 else 2,
                "badge": f"Evaluasi Terlambat H+{late_eval}" if late_eval > 0 else "Jadwal Evaluasi Hari Ini",
                "actionId": None,
                "picId": issue.get("owner"),
                "escalateTo": watchers(issue.get("owner")) if late_eval > 0 else [],
                "due": issue["nextReview"],
                "quadrant": cadence_label or "Weekly",
                "headline": f"Evaluasi {cadence_label or ''}: {issue['title']}",
                "detail": (
                    f'Ukur aktual "{issue.get("metric") or "indikator hasil"}" terhadap target {sign} {_fmt_num(issue.get("target"))} '
                    f"{issue.get('unit') or ''}".rstrip() + " dan putuskan langkah lanjut."
                    if issue.get("target") not in (None, "") and issue.get("direction") in ("up", "down")
                    else "Catat perkembangan & bukti hasil action, lalu putuskan langkah lanjut."
                ),
            })

        if issue["status"] == "review":
            items.append({
                **base,
                "id": f"REM-CLOSE-{issue['id']}",
                "kind": "approval_waiting",
                "severity": 1,
                "badge": "Menunggu Approval Close",
                "actionId": None,
                "picId": issue.get("reviewer"),
                "escalateTo": [],
                "due": issue.get("due"),
                "quadrant": "Verifikasi",
                "headline": f"Verifikasi penutupan: {issue['title']}",
                "detail": "Seluruh checklist & target telah diajukan close. Mohon review bukti hasil sebelum ditutup resmi.",
            })

    items.sort(key=lambda r: (r["severity"], PRIO_RANK.get(r["priority"], 9), r["due"] or ""))
    return items


def reminders_for_user(reminders: list[dict[str, Any]], user_id: str) -> dict[str, list[dict[str, Any]]]:
    mine = [r for r in reminders if r["picId"] == user_id]
    team = [r for r in reminders if r["picId"] != user_id and user_id in (r.get("escalateTo") or [])]
    return {"mine": mine, "team": team}
