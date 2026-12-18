"""Data operasional live: hitung KPI per cakupan, snapshot, issue terhubung, dan evaluasi dari data sistem.

Sumber asli (PraNPC/Mobile/C3MR) tidak disentuh: fetch_source diganti data palsu.
"""
from __future__ import annotations

import datetime as dt

import pytest

from backend.app.core.config import local_today
from backend.app.services import kpi_sources


def _day(offset: int) -> str:
    return (dt.date.fromisoformat(local_today()) + dt.timedelta(days=offset)).isoformat()


FAKE_ROWS = {
    "pranpc": [
        {"region": "SUMBAGUT", "branch": "MEDAN", "wo": 100, "paid": 40, "unpaid": 60, "contacted": 70},
        {"region": "SUMBAGUT", "branch": "BANDA ACEH", "wo": 50, "paid": 10, "unpaid": 40, "contacted": 20},
        {"region": "SUMBAGSEL", "branch": "PALEMBANG", "wo": 50, "paid": 30, "unpaid": 20, "contacted": 30},
    ],
    "mobile": [{"region": "SUMBAGUT", "branch": "MEDAN", "total": 10, "paid": 5, "contacted": 8, "visited": 4}],
}


@pytest.fixture()
def fake_sources(monkeypatch):
    def fake_fetch(source, today=None):
        if source.id == "c3mr":
            raise RuntimeError("koneksi ditolak")
        return {"status": "ok", "period": "2026-12", "rows": [dict(r) for r in FAKE_ROWS[source.id]], "dataAsOf": None, "elapsedMs": 1}

    monkeypatch.setattr(kpi_sources, "fetch_source", fake_fetch)


def test_compute_snapshots_rolls_up_region_and_area():
    snaps = kpi_sources.compute_snapshots(kpi_sources.SOURCES["pranpc"], FAKE_ROWS["pranpc"])
    by = {(s["kpi_key"], s["scope"]): s for s in snaps}
    assert by[("pranpc.rr", "area")]["value"] == 40.0  # 80 / 200
    assert by[("pranpc.rr", "region:SUMBAGUT")]["value"] == pytest.approx(33.33)  # 50 / 150
    assert by[("pranpc.rr", "branch:PALEMBANG")]["value"] == 60.0
    assert by[("pranpc.unpaid", "area")]["value"] == 120.0
    assert by[("pranpc.unpaid", "area")]["denominator"] is None


def test_pull_overview_and_evaluation_from_system(login, fake_sources):
    result = kpi_sources.pull_now("manual", None)
    assert result["status"] == "partial"  # c3mr gagal, dua sumber lain tetap tersimpan
    assert result["sources"]["c3mr"]["status"] == "error"

    jolly, apul = login("jolly"), login("apul")
    ov = jolly.get("/api/kpi").json()
    assert ov["ok"] and ov["canPull"]
    assert ov["values"]["pranpc.rr"]["area"]["value"] == 40.0
    assert {s["id"]: s["status"] for s in ov["sources"]}["c3mr"] == "error"

    # Agent tidak boleh memicu penarikan ke database sumber.
    assert apul.post("/api/kpi/pull").status_code == 403

    fields = {
        "title": "RR PraNPC Medan di bawah target",
        "category": "SDM",
        "location": "Medan",
        "sourceType": "Data",
        "rootCause": "Caring belum merata",
        "evidence": "RR 40% vs target 55%",
        "metric": "% Paid PraNPC (RR) · Branch MEDAN",
        "unit": "%",
        "closeCriteria": "RR >= 55%",
        "owner": "koord-harry",
        "baseline": 40,
        "target": 55,
        "direction": "up",
        "cadence": 7,
        "impact": 4,
        "urgency": 4,
        "readiness": 3,
        "effort": 2,
        "due": _day(20),
        "nextReview": _day(7),
        "kpiKey": "pranpc.rr",
        "kpiScope": "branch:MEDAN",
    }
    bad = jolly.post("/api/workspace/commands", json={"type": "issue.save", "payload": {"fields": {**fields, "kpiKey": "tidak.ada"}}})
    assert bad.status_code == 400 and bad.json()["field"] == "kpiKey"

    res = jolly.post("/api/workspace/commands", json={"type": "issue.save", "payload": {"fields": fields}})
    assert res.status_code == 200, res.text
    iid = res.json()["result"]["issueId"]
    issue = next(i for i in res.json()["workspace"]["issues"] if i["id"] == iid)
    assert issue["kpiKey"] == "pranpc.rr" and issue["kpiScope"] == "branch:MEDAN"

    # Browser mengirim angka palsu 99, tetapi server memakai snapshot sistem (MEDAN = 40%).
    res = jolly.post(
        "/api/workspace/commands",
        json={
            "type": "evaluation.add",
            "payload": {
                "issueId": iid,
                "actual": 99,
                "fromKpi": True,
                "actualSource": "dipalsukan",
                "nextReview": _day(7),
                "observation": "Caring ditambah",
                "evidence": "Data sistem",
                "decision": "continue",
            },
        },
    )
    assert res.status_code == 200, res.text
    ev = next(e for e in res.json()["workspace"]["evaluations"] if e["issue"] == iid)
    assert ev["actual"] == 40.0
    assert ev["actualSource"].startswith("Otomatis dari PraNPC") and "Branch MEDAN" in ev["actualSource"]

    # Tanpa fromKpi, angka manual dipakai dan tidak ada label sumber.
    res = jolly.post(
        "/api/workspace/commands",
        json={
            "type": "evaluation.add",
            "payload": {
                "issueId": iid,
                "actual": 45,
                "actualSource": "dipalsukan",
                "nextReview": _day(7),
                "observation": "Manual",
                "evidence": "Rekap",
                "decision": "continue",
            },
        },
    )
    evs = [e for e in res.json()["workspace"]["evaluations"] if e["issue"] == iid]
    assert evs[-1]["actual"] == 45 and evs[-1]["actualSource"] is None
