"""Data operasional live: tarik KPI agregat dari tiga sistem collection (read-only).

Sumber (masing-masing database MySQL terpisah, dikonfigurasi di .env.local):
  * PraNPC  (dashboard HH / monitoring-pranpc) -> tabel ``db_collection``
  * Mobile  (dashboard-mobile)                 -> tabel ``coll_mobile_fact``
  * C3MR    (monitoring_call)                  -> tabel ``c3mr_data_serah``

Prinsip:
  * Hanya SELECT agregat (COUNT/SUM per region & branch). Tidak ada data pelanggan
    (nama, nomor, alamat) yang dibaca atau disimpan.
  * Satu query ringan per sumber per penarikan, dengan batas waktu eksekusi, karena
    database sumber adalah database produksi yang juga melayani dashboard.
  * Hasil disimpan sebagai snapshot di ``kpi_snapshots``; aplikasi membaca dari snapshot,
    bukan langsung dari sumber. Kalau sumber down, angka terakhir tetap tampil (dengan label waktu).
  * Satu sumber gagal tidak menggagalkan sumber lain.
"""
from __future__ import annotations

import datetime as dt
import json
import logging
import threading
from dataclasses import dataclass
from typing import Any, Callable
from urllib.parse import unquote, urlparse

import pymysql
from pymysql.cursors import DictCursor

from ..core.config import DbSettings, get_bool_setting, get_setting, utc_offset_hours
from ..core.database import db_transaction
from ..core.errors import ApiError

log = logging.getLogger("momentum.kpi")

PULL_ROLES = ("Admin", "OM", "Analyst")
QUERY_TIMEOUT_MS = 20_000
HISTORY_POINTS = 48


# --------------------------------------------------------------------------- katalog


@dataclass(frozen=True)
class Kpi:
    key: str
    source: str
    label: str
    unit: str
    direction: str  # "up" = makin besar makin baik, "down" = makin kecil makin baik
    kind: str  # "rate" = numerator/denominator x 100, "sum" = jumlah numerator
    numerator: str
    denominator: str | None
    description: str
    scale: float = 1.0  # pembagi tampilan (mis. Rupiah -> juta)
    # Pembanding "bulan lalu, tanggal sama": kolom hasil Source.prev_query (opsional).
    prev_numerator: str | None = None
    prev_denominator: str | None = None
    # Target resmi: rasio kolom (mis. target_ssl / wo) atau angka tetap (mis. 30%). Opsional.
    target_numerator: str | None = None
    target_denominator: str | None = None
    target_fixed: float | None = None


@dataclass(frozen=True)
class Source:
    id: str
    label: str
    env_url: str
    system: str
    query: Callable[[dict[str, Any]], tuple[str, tuple]]
    period_query: Callable[[dict[str, Any]], tuple[str, tuple]]
    freshness_sql: str
    format_period: Callable[[Any], str]
    # Query periode sebelumnya s/d tanggal setara -> baris (region, branch, prev_*). Opsional.
    prev_query: Callable[[dict[str, Any]], tuple[str, tuple] | None] | None = None
    # Query target per BRANCH (kolom branch + kolom target). Digabung ke baris lewat nama branch.
    target_query: Callable[[dict[str, Any]], tuple[str, tuple]] | None = None


KPIS: list[Kpi] = [
    Kpi("pranpc.rr", "pranpc", "% Paid PraNPC (RR)", "%", "up", "rate", "paid", "wo",
        "SND berstatus bayar PAID dibagi seluruh SND serah periode aktif (siklus tgl 6 s/d 5).",
        prev_numerator="prev_paid", prev_denominator="prev_wo",
        target_numerator="target_ssl", target_denominator="wo"),
    Kpi("pranpc.contacted", "pranpc", "% Contacted PraNPC", "%", "up", "rate", "contacted", "wo",
        "SND dengan Status_Caring = Contacted dibagi seluruh SND serah."),
    Kpi("pranpc.unpaid", "pranpc", "SND belum bayar (PraNPC)", "SND", "down", "sum", "unpaid", None,
        "Jumlah SND serah yang belum berstatus PAID."),
    Kpi("mobile.rr", "mobile", "%RR Mobile (rupiah)", "%", "up", "rate", "diakui", "osb",
        "Paid Amount (dibayar_diakui: cicilan ikut, dibatasi setinggi tagihan, nol bila kena adjustment) "
        "dibagi Outstanding (osbalance). Target 30% dari Outstanding, sama dengan dashboard mobile.",
        prev_numerator="prev_diakui", prev_denominator="prev_osb", target_fixed=30.0),
    Kpi("mobile.paid", "mobile", "% Paid Collection Mobile", "%", "up", "rate", "paid", "total",
        "Pelanggan is_paid = 1 dibagi seluruh pelanggan serah mobile periode aktif (Paid Rate, cacah MSISDN).",
        prev_numerator="prev_paid", prev_denominator="prev_total"),
    Kpi("mobile.contacted", "mobile", "% Contacted Mobile", "%", "up", "rate", "contacted", "total",
        "Pelanggan is_contacted = 1 dibagi seluruh pelanggan serah mobile."),
    Kpi("mobile.visit", "mobile", "% Pelanggan dikunjungi (Visit)", "%", "up", "rate", "visited", "total",
        "Pelanggan dengan kunjungan lapangan (visit = 1) dibagi seluruh pelanggan serah mobile."),
    Kpi("c3mr.fr_paid", "c3mr", "% Paid C3MR First Reminder", "%", "up", "rate", "fr_paid", "fr_total",
        "SND First Reminder yang sudah bayar dibagi seluruh SND serah First Reminder (periode C3MR terakhir)."),
    Kpi("c3mr.sr_paid", "c3mr", "% Paid C3MR Second Reminder", "%", "up", "rate", "sr_paid", "sr_total",
        "SND Second Reminder yang sudah bayar dibagi seluruh SND serah Second Reminder."),
    Kpi("c3mr.sr_contacted", "c3mr", "% Contacted C3MR Second Reminder", "%", "up", "rate", "sr_contacted", "sr_total",
        "SND Second Reminder dengan status_caring = Contacted dibagi seluruh SND serah Second Reminder."),
    Kpi("c3mr.sr_unpaid", "c3mr", "SND SR belum bayar (calon PraNPC)", "SND", "down", "sum", "sr_unpaid", None,
        "SND Second Reminder yang belum bayar: kalau tetap tidak bayar, turun ke PraNPC."),
    Kpi("c3mr.sr_outstanding", "c3mr", "Tagihan SR belum bayar", "Rp juta", "down", "sum", "sr_outstanding", None,
        "Jumlah bill_amount_1 SND Second Reminder yang belum bayar, dalam juta Rupiah.", scale=1_000_000),
]
KPI_BY_KEY = {k.key: k for k in KPIS}


def _active_period_start(today: dt.date) -> dt.date:
    """Siklus PraNPC: tanggal 1-5 masih ikut periode bulan sebelumnya."""
    first = today.replace(day=1)
    if today.day <= 5:
        first = (first - dt.timedelta(days=1)).replace(day=1)
    return first


def _pranpc_query(ctx: dict[str, Any]) -> tuple[str, tuple]:
    return (
        f"""
        SELECT /*+ MAX_EXECUTION_TIME({QUERY_TIMEOUT_MS}) */
          COALESCE(NULLIF(TRIM(`REGION`), ''), '(tanpa region)') AS region,
          COALESCE(NULLIF(TRIM(`BRANCH`), ''), '(tanpa branch)') AS branch,
          COUNT(*) AS wo,
          SUM(UPPER(TRIM(COALESCE(`status bayar`, ''))) = 'PAID') AS paid,
          SUM(UPPER(TRIM(COALESCE(`status bayar`, ''))) <> 'PAID') AS unpaid,
          SUM(UPPER(TRIM(COALESCE(`Status_Caring`, ''))) = 'CONTACTED') AS contacted
        FROM db_collection
        WHERE `Periode` = %s
        GROUP BY 1, 2
        """,
        (ctx["period"],),
    )


def _mobile_query(ctx: dict[str, Any]) -> tuple[str, tuple]:
    return (
        f"""
        SELECT /*+ MAX_EXECUTION_TIME({QUERY_TIMEOUT_MS}) */
          COALESCE(NULLIF(TRIM(regional), ''), '(tanpa region)') AS region,
          COALESCE(NULLIF(TRIM(branch_final), ''), '(tanpa branch)') AS branch,
          COUNT(*) AS total,
          SUM(COALESCE(is_paid, 0) = 1) AS paid,
          SUM(COALESCE(is_contacted, 0) = 1) AS contacted,
          SUM(COALESCE(visit, 0) = 1) AS visited,
          SUM(COALESCE(dibayar_diakui, 0)) AS diakui,
          SUM(COALESCE(osbalance, 0)) AS osb
        FROM coll_mobile_fact
        WHERE periode = %s
        GROUP BY 1, 2
        """,
        (ctx["period"],),
    )


def _c3mr_query(ctx: dict[str, Any]) -> tuple[str, tuple]:
    # monitoring_call.c3mr_data_serah: satu baris = satu SND per (periode, reminder_type).
    # Semua kolom di bawah ada di index ix_data_serah_periode_reminder_cover, jadi query ini
    # hanya membaca index (±9 dtk untuk ±600 ribu baris satu periode).
    area_filter, params = "", [ctx["period"]]
    if ctx.get("area"):
        area_filter = "AND g_area = %s"
        params.append(ctx["area"])
    return (
        f"""
        SELECT /*+ MAX_EXECUTION_TIME({QUERY_TIMEOUT_MS}) */
          COALESCE(NULLIF(TRIM(g_region), ''), '(tanpa region)') AS region,
          COALESCE(NULLIF(TRIM(g_branch), ''), '(tanpa branch)') AS branch,
          SUM(reminder_type = 'First Reminder') AS fr_total,
          SUM(reminder_type = 'First Reminder' AND is_paid = 1) AS fr_paid,
          SUM(reminder_type = 'Second Reminder') AS sr_total,
          SUM(reminder_type = 'Second Reminder' AND is_paid = 1) AS sr_paid,
          SUM(reminder_type = 'Second Reminder' AND COALESCE(is_paid, 0) <> 1) AS sr_unpaid,
          SUM(reminder_type = 'Second Reminder' AND status_caring = 'Contacted') AS sr_contacted,
          SUM(CASE WHEN reminder_type = 'Second Reminder' AND COALESCE(is_paid, 0) <> 1
                   THEN COALESCE(bill_amount_1_num, 0) ELSE 0 END) AS sr_outstanding
        FROM c3mr_data_serah
        WHERE periode = %s {area_filter}
        GROUP BY 1, 2
        """,
        tuple(params),
    )


def _to_date(value: Any) -> dt.date | None:
    if value is None:
        return None
    if isinstance(value, dt.datetime):
        return value.date()
    if isinstance(value, dt.date):
        return value
    try:
        return dt.date.fromisoformat(str(value)[:10])
    except ValueError:
        return None


def _shift_month(first: dt.date, delta: int) -> dt.date:
    index = first.year * 12 + first.month - 1 + delta
    return dt.date(index // 12, index % 12 + 1, 1)


def _same_day_prev_month(day: dt.date) -> dt.date:
    """Tanggal yang sama sebulan sebelumnya, dijepit ke akhir bulan (31 Mar -> 28/29 Feb)."""
    first_prev = _shift_month(day.replace(day=1), -1)
    last_prev = day.replace(day=1) - dt.timedelta(days=1)
    return first_prev.replace(day=min(day.day, last_prev.day))


def prev_cutoff(cur_start: dt.date, cur_end: dt.date, prev_start: dt.date, prev_end: dt.date,
                as_of: dt.date | None, today: dt.date) -> dt.date | None:
    """Batas tanggal bayar periode lalu untuk pembanding "tgl sama" (port _equivalent_prev_index PraNPC).

    Periode berjalan sudah tutup -> bandingkan dengan periode lalu penuh. Selama berjalan, titik acuannya
    tanggal bayar terakhir yang sudah masuk (data bayar biasanya H-1), dijepit ke hari ini.
    """
    if today > cur_end:
        return prev_end
    if as_of is None:
        return None
    ref = min(as_of, today)
    if ref < cur_start:
        return None
    return min(_same_day_prev_month(ref), prev_end)


def _pranpc_prev_query(ctx: dict[str, Any]) -> tuple[str, tuple] | None:
    first = _to_date(ctx["period"]).replace(day=1)
    cur_start, cur_end = first.replace(day=6), _shift_month(first, 1).replace(day=5)
    prev_first = _shift_month(first, -1)
    prev_start, prev_end = prev_first.replace(day=6), first.replace(day=5)
    cutoff = prev_cutoff(cur_start, cur_end, prev_start, prev_end, _to_date(ctx.get("as_of")), ctx["today"])
    if cutoff is None:
        return None
    ctx["prev_cutoff"] = cutoff
    return (
        f"""
        SELECT /*+ MAX_EXECUTION_TIME({QUERY_TIMEOUT_MS}) */
          COALESCE(NULLIF(TRIM(`REGION`), ''), '(tanpa region)') AS region,
          COALESCE(NULLIF(TRIM(`BRANCH`), ''), '(tanpa branch)') AS branch,
          COUNT(*) AS prev_wo,
          SUM(UPPER(TRIM(COALESCE(`status bayar`, ''))) = 'PAID'
              AND DATE(`Tgl Bayar`) BETWEEN %s AND %s) AS prev_paid
        FROM db_collection
        WHERE `Periode` = %s
        GROUP BY 1, 2
        """,
        (prev_start.isoformat(), cutoff.isoformat(), prev_first.isoformat()),
    )


def _pranpc_target_query(ctx: dict[str, Any]) -> tuple[str, tuple]:
    first = _to_date(ctx["period"]).replace(day=1)
    return (
        """SELECT UPPER(TRIM(`BRANCH`)) AS branch, SUM(`Target_SSL`) AS target_ssl
           FROM target_pranpc_branch WHERE `Periode` = %s GROUP BY 1""",
        (first.isoformat(),),
    )


def _mobile_prev_query(ctx: dict[str, Any]) -> tuple[str, tuple] | None:
    first = _to_date(ctx["period"]).replace(day=1)
    cur_end = _shift_month(first, 1) - dt.timedelta(days=1)
    prev_first = _shift_month(first, -1)
    prev_end = first - dt.timedelta(days=1)
    cutoff = prev_cutoff(first, cur_end, prev_first, prev_end, _to_date(ctx.get("as_of")), ctx["today"])
    if cutoff is None:
        return None
    ctx["prev_cutoff"] = cutoff
    return (
        f"""
        SELECT /*+ MAX_EXECUTION_TIME({QUERY_TIMEOUT_MS}) */
          COALESCE(NULLIF(TRIM(regional), ''), '(tanpa region)') AS region,
          COALESCE(NULLIF(TRIM(branch_final), ''), '(tanpa branch)') AS branch,
          COUNT(*) AS prev_total,
          SUM(COALESCE(is_paid, 0) = 1 AND tgl_bayar <= %s) AS prev_paid,
          SUM(CASE WHEN tgl_bayar <= %s THEN COALESCE(dibayar_diakui, 0) ELSE 0 END) AS prev_diakui,
          SUM(COALESCE(osbalance, 0)) AS prev_osb
        FROM coll_mobile_fact
        WHERE periode = %s
        GROUP BY 1, 2
        """,
        (cutoff.isoformat(), cutoff.isoformat(), prev_first.isoformat()),
    )


def _first_value(row: dict[str, Any] | None) -> Any:
    return next(iter(row.values())) if row else None


SOURCES: dict[str, Source] = {
    "pranpc": Source(
        id="pranpc",
        label="PraNPC",
        env_url="SOURCE_PRANPC_URL",
        system="monitoring-pranpc · db_collection",
        query=_pranpc_query,
        period_query=lambda ctx: (
            "SELECT MAX(`Periode`) FROM db_collection WHERE `Periode` <= %s",
            (ctx["active_start"].isoformat(),),
        ),
        freshness_sql="SELECT MAX(`Tgl Bayar`) FROM db_collection WHERE `Periode` = %s",
        format_period=lambda p: str(p)[:7],
        prev_query=_pranpc_prev_query,
        target_query=_pranpc_target_query,
    ),
    "mobile": Source(
        id="mobile",
        label="Collection Mobile",
        env_url="SOURCE_MOBILE_URL",
        system="dashboard-mobile · coll_mobile_fact",
        query=_mobile_query,
        # Mobile memakai bulan kalender (tgl 1 s/d akhir bulan), bukan siklus 6-5 PraNPC.
        period_query=lambda ctx: (
            "SELECT MAX(periode) FROM coll_mobile_fact WHERE periode <= %s",
            (ctx["month_start"].isoformat(),),
        ),
        freshness_sql="SELECT MAX(tgl_bayar) FROM coll_mobile_fact WHERE periode = %s",
        format_period=lambda p: str(p)[:7],
        prev_query=_mobile_prev_query,
    ),
    "c3mr": Source(
        id="c3mr",
        label="C3MR",
        env_url="SOURCE_C3MR_URL",
        system="monitoring_call · c3mr_data_serah",
        query=_c3mr_query,
        period_query=lambda ctx: (
            "SELECT MAX(periode) FROM c3mr_data_serah WHERE periode <= %s",
            (ctx["month_start"].isoformat(),),
        ),
        # MAX(payment_date) di tabel 8 juta baris butuh ±12 dtk; waktu impor terakhir cukup sebagai
        # penanda kesegaran dan hanya membaca tabel kecil c3mr_import_job.
        freshness_sql="SELECT MAX(finished_at) FROM c3mr_import_job WHERE status = 'done' AND periode >= %s",
        format_period=lambda p: str(p)[:7],
    ),
}


# --------------------------------------------------------------------------- koneksi sumber


def source_settings(source: Source) -> DbSettings | None:
    url = get_setting(source.env_url, "")
    if not url:
        return None
    parsed = urlparse(url)
    if parsed.scheme not in ("mysql", "mysql+pymysql"):
        raise RuntimeError(f"{source.env_url}: skema {parsed.scheme} tidak didukung (pakai mysql://).")
    return DbSettings(
        host=parsed.hostname or "127.0.0.1",
        port=int(parsed.port or 3306),
        user=unquote(parsed.username or ""),
        password=unquote(parsed.password or ""),
        database=unquote((parsed.path or "/").lstrip("/")),
    )


def _open_source(cfg: DbSettings) -> pymysql.connections.Connection:
    conn = pymysql.connect(
        host=cfg.host,
        port=cfg.port,
        user=cfg.user,
        password=cfg.password,
        database=cfg.database,
        charset="utf8mb4",
        cursorclass=DictCursor,
        autocommit=True,
        connect_timeout=10,
        read_timeout=60,
    )
    with conn.cursor() as cur:
        # Pengaman tambahan di sisi sesi; izin user DB tetap harus SELECT saja.
        cur.execute("SET SESSION TRANSACTION READ ONLY")
    return conn


def _local_today() -> dt.date:
    return (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=utc_offset_hours())).date()


def _merge_rows(rows: list[dict[str, Any]], extra: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Gabungkan kolom pembanding ke baris (region, branch) yang sama; baris baru tetap dipakai."""
    index = {(r["region"], r["branch"]): r for r in rows}
    for r in extra:
        key = (r["region"], r["branch"])
        if key in index:
            index[key].update({k: v for k, v in r.items() if k not in ("region", "branch")})
        else:
            index[key] = dict(r)
            rows.append(index[key])
    return rows


def fetch_source(source: Source, today: dt.date | None = None) -> dict[str, Any]:
    """Jalankan query agregat satu sumber. Mengembalikan baris per (region, branch)."""
    cfg = source_settings(source)
    if cfg is None:
        return {"status": "off", "error": f"{source.env_url} belum diisi di .env.local."}
    day = today or _local_today()
    ctx: dict[str, Any] = {"active_start": _active_period_start(day), "month_start": day.replace(day=1), "today": day}
    if source.id == "c3mr":
        ctx["area"] = get_setting("SOURCE_C3MR_AREA", "")
    started = dt.datetime.now(dt.timezone.utc)
    conn = _open_source(cfg)
    try:
        with conn.cursor() as cur:
            sql, params = source.period_query(ctx)
            cur.execute(sql, params)
            period = _first_value(cur.fetchone())
            if period is None:
                return {"status": "empty", "error": "Belum ada data periode aktif di sumber."}
            ctx["period"] = period
            sql, params = source.query(ctx)
            cur.execute(sql, params)
            rows = [dict(r) for r in cur.fetchall()]
            cur.execute(source.freshness_sql, (period,))
            as_of = _first_value(cur.fetchone())
            ctx["as_of"] = as_of
            prev = source.prev_query(ctx) if source.prev_query else None
            if prev:
                cur.execute(*prev)
                rows = _merge_rows(rows, [dict(r) for r in cur.fetchall()])
            if source.target_query:
                cur.execute(*source.target_query(ctx))
                targets = {str(r["branch"]).strip().upper(): r for r in cur.fetchall()}
                for row in rows:
                    t = targets.get(str(row["branch"]).strip().upper())
                    if t:
                        row.update({k: v for k, v in t.items() if k != "branch"})
    finally:
        conn.close()
    return {
        "status": "ok",
        "period": source.format_period(period),
        "rows": rows,
        "dataAsOf": as_of.isoformat() if hasattr(as_of, "isoformat") else (str(as_of) if as_of else None),
        "prevCutoff": ctx["prev_cutoff"].isoformat() if ctx.get("prev_cutoff") else None,
        "elapsedMs": int((dt.datetime.now(dt.timezone.utc) - started).total_seconds() * 1000),
    }


# --------------------------------------------------------------------------- hitung KPI per cakupan


def scope_label(scope: str) -> str:
    if scope == "area":
        return "Seluruh area"
    kind, _, name = scope.partition(":")
    return f"{'Region' if kind == 'region' else 'Branch'} {name}"


def compute_snapshots(source: Source, rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Gulung baris region×branch menjadi nilai KPI untuk cakupan area, tiap region, dan tiap branch."""
    buckets: dict[str, dict[str, float]] = {}

    def add(scope: str, row: dict[str, Any]) -> None:
        acc = buckets.setdefault(scope, {})
        for field, value in row.items():
            if field in ("region", "branch"):
                continue
            acc[field] = acc.get(field, 0.0) + float(value or 0)

    for row in rows:
        add("area", row)
        add(f"region:{row['region']}", row)
        add(f"branch:{row['branch']}", row)

    out = []
    for kpi in (k for k in KPIS if k.source == source.id):
        for scope, acc in buckets.items():
            num = acc.get(kpi.numerator, 0.0)
            if kpi.kind == "rate":
                den = acc.get(kpi.denominator or "", 0.0)
                value = round(num / den * 100, 2) if den else None
            else:
                den = None
                value = round(num / kpi.scale, 2)
            prev_value = None
            if kpi.prev_numerator and kpi.prev_denominator:
                prev_den = acc.get(kpi.prev_denominator, 0.0)
                if prev_den:
                    prev_value = round(acc.get(kpi.prev_numerator, 0.0) / prev_den * 100, 2)
            target_value = kpi.target_fixed
            if kpi.target_numerator and kpi.target_denominator:
                t_den = acc.get(kpi.target_denominator, 0.0)
                t_num = acc.get(kpi.target_numerator, 0.0)
                target_value = round(t_num / t_den * 100, 2) if t_den and t_num else None
            out.append({"kpi_key": kpi.key, "scope": scope, "value": value, "numerator": num,
                        "denominator": den, "prev_value": prev_value, "target_value": target_value})
    return out


# --------------------------------------------------------------------------- penarikan


_pull_lock = threading.Lock()


def _now_utc() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)


def pull_now(trigger: str = "manual", triggered_by: str | None = None, settings: DbSettings | None = None) -> dict[str, Any]:
    """Tarik semua sumber sekali, simpan snapshot. Satu penarikan pada satu waktu."""
    if not _pull_lock.acquire(blocking=False):
        raise ApiError("Penarikan data sedang berjalan. Coba lagi sebentar lagi.", 409)
    try:
        started = _now_utc()
        with db_transaction(settings) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "INSERT INTO kpi_pull_runs (started_at, trigger_kind, triggered_by, status) VALUES (%s,%s,%s,'running')",
                    (started, trigger, triggered_by),
                )
                run_id = cur.lastrowid

        detail: dict[str, Any] = {}
        snapshots: list[tuple] = []
        for source in SOURCES.values():
            try:
                result = fetch_source(source)
            except Exception as exc:  # sumber down / kredensial salah / query timeout
                log.warning("KPI source %s gagal: %s", source.id, exc)
                result = {"status": "error", "error": f"{type(exc).__name__}: {exc}"[:400]}
            rows = result.pop("rows", None)
            if result["status"] == "ok":
                computed = compute_snapshots(source, rows or [])
                result["rowCount"] = len(rows or [])
                result["kpiValues"] = len(computed)
                snapshots += [
                    (run_id, started, s["kpi_key"], s["scope"], result["period"], s["value"], s["numerator"],
                     s["denominator"], s.get("prev_value"), s.get("target_value"))
                    for s in computed
                ]
            detail[source.id] = result

        statuses = {d["status"] for d in detail.values()}
        status = "ok" if statuses <= {"ok", "off"} and "ok" in statuses else ("partial" if "ok" in statuses else "failed")
        retention_days = int(get_setting("KPI_RETENTION_DAYS", "90") or 90)
        with db_transaction(settings) as conn:
            with conn.cursor() as cur:
                if snapshots:
                    cur.executemany(
                        """INSERT INTO kpi_snapshots
                           (run_id, pulled_at, kpi_key, scope, period, value, numerator, denominator,
                            prev_value, target_value)
                           VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
                        snapshots,
                    )
                cur.execute(
                    "UPDATE kpi_pull_runs SET finished_at=%s, status=%s, detail_json=%s WHERE id=%s",
                    (_now_utc(), status, json.dumps(detail, ensure_ascii=False, default=str), run_id),
                )
                cur.execute("DELETE FROM kpi_snapshots WHERE pulled_at < %s", (started - dt.timedelta(days=retention_days),))
                cur.execute("DELETE FROM kpi_pull_runs WHERE started_at < %s", (started - dt.timedelta(days=retention_days),))
        return {"runId": run_id, "status": status, "sources": detail, "snapshots": len(snapshots)}
    finally:
        _pull_lock.release()


def ensure_can_pull(actor: dict[str, Any]) -> None:
    if actor.get("role") not in PULL_ROLES:
        raise ApiError("Hanya Admin, OM, atau Analyst yang dapat menarik data sekarang.", 403)


# --------------------------------------------------------------------------- baca snapshot


def _iso(value: Any) -> str | None:
    if value is None:
        return None
    return value.replace(tzinfo=dt.timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def pull_interval_minutes() -> int:
    try:
        return max(5, int(get_setting("KPI_PULL_MINUTES", "60")))
    except ValueError:
        return 60


def pull_enabled() -> bool:
    return get_bool_setting("KPI_PULL_ENABLED", True) and any(get_setting(s.env_url, "") for s in SOURCES.values())


def latest_snapshot(cur: Any, kpi_key: str, scope: str) -> dict[str, Any] | None:
    cur.execute(
        """SELECT value, period, pulled_at FROM kpi_snapshots
           WHERE kpi_key=%s AND scope=%s ORDER BY pulled_at DESC, id DESC LIMIT 1""",
        (kpi_key, scope),
    )
    return cur.fetchone()


def describe_source_value(kpi: Kpi, scope: str, snap: dict[str, Any]) -> str:
    pulled = snap["pulled_at"].replace(tzinfo=dt.timezone.utc) + dt.timedelta(hours=utc_offset_hours())
    return (
        f"Otomatis dari {SOURCES[kpi.source].label} · {kpi.label} · {scope_label(scope)} · "
        f"periode {snap['period']} · ditarik {pulled:%d-%m-%Y %H:%M} WIB"
    )[:255]


def kpi_overview(actor: dict[str, Any], settings: DbSettings | None = None) -> dict[str, Any]:
    with db_transaction(settings) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT * FROM kpi_pull_runs ORDER BY id DESC LIMIT 1")
            last_run = cur.fetchone()
            cur.execute("SELECT * FROM kpi_pull_runs WHERE status IN ('ok','partial') ORDER BY id DESC LIMIT 1")
            last_good = cur.fetchone()
            # Nilai terbaru per KPI: dari penarikan terakhir yang berhasil untuk sumber KPI itu.
            cur.execute(
                """SELECT s.kpi_key, s.scope, s.period, s.value, s.numerator, s.denominator, s.prev_value, s.target_value, s.pulled_at
                   FROM kpi_snapshots s
                   JOIN (SELECT kpi_key, MAX(run_id) AS run_id FROM kpi_snapshots GROUP BY kpi_key) m
                     ON m.kpi_key = s.kpi_key AND m.run_id = s.run_id"""
            )
            latest_rows = cur.fetchall()
            cur.execute(
                """SELECT kpi_key, pulled_at, value FROM (
                     SELECT kpi_key, pulled_at, value,
                            ROW_NUMBER() OVER (PARTITION BY kpi_key ORDER BY pulled_at DESC, id DESC) AS rn
                     FROM kpi_snapshots WHERE scope = 'area') t
                   WHERE rn <= %s ORDER BY kpi_key, pulled_at""",
                (HISTORY_POINTS,),
            )
            history_rows = cur.fetchall()

    values: dict[str, dict[str, Any]] = {}
    for r in latest_rows:
        values.setdefault(r["kpi_key"], {})[r["scope"]] = {
            "value": r["value"],
            "numerator": r["numerator"],
            "denominator": r["denominator"],
            "prevValue": r["prev_value"],
            "targetValue": r["target_value"],
            "period": r["period"],
            "pulledAt": _iso(r["pulled_at"]),
        }
    history: dict[str, list[dict[str, Any]]] = {}
    for r in history_rows:
        history.setdefault(r["kpi_key"], []).append({"at": _iso(r["pulled_at"]), "value": r["value"]})

    run_detail = json.loads(last_run["detail_json"]) if last_run and last_run.get("detail_json") else {}
    interval = pull_interval_minutes()
    sources = []
    for s in SOURCES.values():
        d = run_detail.get(s.id, {})
        sources.append(
            {
                "id": s.id,
                "label": s.label,
                "system": s.system,
                "configured": bool(get_setting(s.env_url, "")),
                "status": d.get("status") or ("off" if not get_setting(s.env_url, "") else "pending"),
                "error": d.get("error"),
                "period": d.get("period"),
                "dataAsOf": d.get("dataAsOf"),
                "prevCutoff": d.get("prevCutoff"),
                "rowCount": d.get("rowCount"),
                "elapsedMs": d.get("elapsedMs"),
            }
        )
    last_good_at = last_good["started_at"] if last_good else None
    stale = bool(last_good_at is None or (_now_utc() - last_good_at) > dt.timedelta(minutes=interval * 2))
    next_run = None
    if pull_enabled():
        base = last_run["started_at"] if last_run else _now_utc()
        next_run = _iso(base + dt.timedelta(minutes=interval))
    return {
        "catalog": [
            {
                "key": k.key,
                "source": k.source,
                "sourceLabel": SOURCES[k.source].label,
                "label": k.label,
                "unit": k.unit,
                "direction": k.direction,
                "description": k.description,
            }
            for k in KPIS
        ],
        "sources": sources,
        "values": values,
        "history": history,
        "lastRun": (
            {
                "id": last_run["id"],
                "startedAt": _iso(last_run["started_at"]),
                "finishedAt": _iso(last_run["finished_at"]),
                "status": last_run["status"],
                "trigger": last_run["trigger_kind"],
            }
            if last_run
            else None
        ),
        "lastSuccessAt": _iso(last_good_at),
        "stale": stale,
        "enabled": pull_enabled(),
        "intervalMinutes": interval,
        "nextRunAt": next_run,
        "canPull": actor.get("role") in PULL_ROLES,
    }


# --------------------------------------------------------------------------- evaluasi otomatis


def resolve_evaluation_from_kpi(cur: Any, workspace: dict[str, Any], payload: dict[str, Any]) -> None:
    """Bila form evaluasi meminta nilai sistem, server sendiri yang mengisi angka aktual dari snapshot.

    Angka dari browser diabaikan, jadi nilai yang tercatat pasti sama dengan data sistem saat itu,
    dan tetap terkunci walaupun sumber berubah sesudahnya.
    """
    if not payload.get("fromKpi"):
        return
    issue = next((i for i in workspace["issues"] if i["id"] == str(payload.get("issueId") or "")), None)
    if not issue or not issue.get("kpiKey"):
        raise ApiError("Issue ini belum terhubung ke data sistem.", 400, field="actual")
    kpi = KPI_BY_KEY.get(issue["kpiKey"])
    if not kpi:
        raise ApiError("KPI yang terhubung ke issue ini sudah tidak tersedia.", 400, field="actual")
    scope = issue.get("kpiScope") or "area"
    snap = latest_snapshot(cur, kpi.key, scope)
    if not snap or snap["value"] is None:
        raise ApiError("Belum ada nilai dari sistem untuk KPI ini. Tarik data dulu atau isi angka manual.", 400, field="actual")
    payload["actual"] = snap["value"]
    payload["actualSource"] = describe_source_value(kpi, scope, snap)


def validate_issue_kpi(payload: dict[str, Any]) -> tuple[str | None, str | None]:
    key = str(payload.get("kpiKey") or "").strip()
    if not key:
        return None, None
    if key not in KPI_BY_KEY:
        raise ApiError("Sumber data otomatis tidak dikenal.", 400, field="kpiKey")
    scope = str(payload.get("kpiScope") or "area").strip()
    if scope != "area" and not (scope.startswith("region:") or scope.startswith("branch:")):
        raise ApiError("Cakupan data otomatis tidak valid.", 400, field="kpiScope")
    return key, scope[:160]


# --------------------------------------------------------------------------- penjadwal


class KpiScheduler:
    """Thread kecil: tarik data setiap KPI_PULL_MINUTES (default 60), juga sekali saat server baru menyala."""

    def __init__(self, check_seconds: float = 60.0) -> None:
        self.check_seconds = check_seconds
        self._stop = threading.Event()
        self._thread: threading.Thread | None = None

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self._thread = threading.Thread(target=self._loop, name="kpi-puller", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()

    def _loop(self) -> None:
        self._stop.wait(5)  # beri waktu server selesai start
        while not self._stop.is_set():
            try:
                self.tick()
            except Exception:  # jangan sampai thread mati
                log.exception("KPI scheduler tick gagal")
            self._stop.wait(self.check_seconds)

    def tick(self) -> dict[str, Any] | None:
        if not pull_enabled():
            return None
        with db_transaction() as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT MAX(started_at) AS last FROM kpi_pull_runs")
                last = (cur.fetchone() or {}).get("last")
        if last and _now_utc() - last < dt.timedelta(minutes=pull_interval_minutes()):
            return None
        try:
            return pull_now("auto")
        except ApiError:
            return None


kpi_scheduler = KpiScheduler()


def start_kpi_scheduler() -> None:
    if get_bool_setting("MOMENTUM_DISABLE_SCHEDULER", False):
        return
    kpi_scheduler.start()
