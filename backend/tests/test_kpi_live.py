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


def test_prev_cutoff_same_date_last_period():
    import datetime as dt
    from backend.app.services.kpi_sources import prev_cutoff

    d = dt.date
    # PraNPC Des 2026 (6 Des - 5 Jan), bayar terakhir 17 Des -> periode lalu s/d 17 Nov.
    assert prev_cutoff(d(2026, 12, 6), d(2027, 1, 5), d(2026, 11, 6), d(2026, 12, 5), d(2026, 12, 17), d(2026, 12, 18)) == d(2026, 11, 17)
    # Tgl 1-5 Jan masih periode Des: 3 Jan -> 3 Des.
    assert prev_cutoff(d(2026, 12, 6), d(2027, 1, 5), d(2026, 11, 6), d(2026, 12, 5), d(2027, 1, 3), d(2027, 1, 4)) == d(2026, 12, 3)
    # Akhir bulan dijepit: 31 Mar -> 28 Feb (Mobile, bulan kalender).
    assert prev_cutoff(d(2027, 3, 1), d(2027, 3, 31), d(2027, 2, 1), d(2027, 2, 28), d(2027, 3, 31), d(2027, 3, 31)) == d(2027, 2, 28)
    # Periode sudah tutup -> periode lalu penuh; belum ada bayar -> tidak ada pembanding.
    assert prev_cutoff(d(2026, 11, 6), d(2026, 12, 5), d(2026, 10, 6), d(2026, 11, 5), d(2026, 12, 5), d(2026, 12, 18)) == d(2026, 11, 5)
    assert prev_cutoff(d(2026, 12, 6), d(2027, 1, 5), d(2026, 11, 6), d(2026, 12, 5), None, d(2026, 12, 8)) is None


def test_compute_snapshots_target_and_prev():
    from backend.app.services.kpi_sources import SOURCES, compute_snapshots

    rows = [
        {"region": "R1", "branch": "A", "wo": 100, "paid": 10, "unpaid": 90, "contacted": 30,
         "prev_wo": 100, "prev_paid": 12, "target_ssl": 30},
        {"region": "R1", "branch": "B", "wo": 300, "paid": 30, "unpaid": 270, "contacted": 90,
         "prev_wo": 200, "prev_paid": 10},  # tanpa target branch
    ]
    snaps = {(s["kpi_key"], s["scope"]): s for s in compute_snapshots(SOURCES["pranpc"], rows)}
    a = snaps[("pranpc.rr", "branch:A")]
    assert (a["value"], a["prev_value"], a["target_value"]) == (10.0, 12.0, 30.0)
    assert snaps[("pranpc.rr", "branch:B")]["target_value"] is None
    # Area: Target SSL dibagi seluruh Total SND (KAMUS PraNPC), prev = 22 / 300.
    area = snaps[("pranpc.rr", "area")]
    assert (area["value"], area["prev_value"], area["target_value"]) == (10.0, 7.33, 7.5)
    assert snaps[("pranpc.contacted", "area")]["target_value"] is None
