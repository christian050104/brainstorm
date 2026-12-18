'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Database, Lightbulb, Link2, RefreshCw, XCircle } from 'lucide-react';
import {
  findKpi,
  formatKpiNumber,
  formatPp,
  formatShortDate,
  vsPrevMonth,
  formatPulledAt,
  kpiValue,
  liveVsTarget,
  minutesSince,
  scopeLabel,
  scopeOptions,
  trendOf,
} from '@/lib/domain/kpiLive';
import { activeCandidates, findIssueCandidates, sourceLabel } from '@/lib/domain/issueCandidates';

const DISMISS_KEY = 'momentum:kpi-candidates-dismissed';
const CANDIDATE_PREVIEW = 5;

/** Saran issue dari Data Live. Sistem hanya menyarankan; pembuatan issue tetap keputusan OM/Koordinator. */
function IssueCandidates({ kpi, issues, onCreateIssue }) {
  const [dismissed, setDismissed] = useState({});
  const [showAll, setShowAll] = useState(false);
  useEffect(() => {
    try { setDismissed(JSON.parse(window.localStorage.getItem(DISMISS_KEY) || '{}')); } catch { setDismissed({}); }
  }, []);
  const all = useMemo(() => findIssueCandidates(kpi, issues), [kpi, issues]);
  const list = activeCandidates(all, dismissed);
  const hidden = all.length - list.length;
  const dismiss = (c) => {
    const next = { ...dismissed, [c.id]: c.period };
    setDismissed(next);
    try { window.localStorage.setItem(DISMISS_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  };
  const restore = () => {
    setDismissed({});
    try { window.localStorage.removeItem(DISMISS_KEY); } catch { /* storage unavailable */ }
  };
  const rows = showAll ? list : list.slice(0, CANDIDATE_PREVIEW);
  return (
    <section aria-label="Kandidat issue" className="rounded-xl border border-amber-200 bg-amber-50/50 p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
            <Lightbulb className="h-4 w-4 text-amber-600" /> Kandidat Issue ({list.length})
          </h3>
          <p className="mt-0.5 text-[11px] text-slate-600">
            KPI yang memburuk ≥ 10% dibanding bulan lalu pada tanggal yang sama dan belum punya issue aktif. Selisih ke target ditampilkan sebagai keterangan. Paling parah di atas.
          </p>
        </div>
        {hidden > 0 && (
          <button type="button" onClick={restore} className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 hover:underline">
            {hidden} diabaikan · tampilkan lagi
          </button>
        )}
      </div>
      {list.length === 0 ? (
        <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
          Tidak ada kandidat baru. Semua KPI yang bermasalah sudah punya issue, atau masih dalam batas wajar.
        </p>
      ) : (
        <>
          <ul className="mt-3 divide-y divide-amber-100 rounded-lg border border-amber-100 bg-white">
            {rows.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900">
                    {c.label} · {scopeLabel(c.scope)}{' '}
                    <span className="font-normal text-slate-500">({sourceLabel(kpi, c.source)})</span>
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="font-bold text-slate-800">{formatKpiNumber(c.value, c.unit)}</span>
                    {c.reasons.map((r) => (
                      <span key={r.kind} className={`rounded-full px-2 py-0.5 font-semibold ${r.kind === 'target' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-900'}`}>
                        {r.text}
                      </span>
                    ))}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button type="button" onClick={() => dismiss(c)} aria-label={`Abaikan ${c.title}`} title="Sembunyikan sampai data bulan berikutnya" className="text-[11px] font-semibold text-slate-500 hover:text-slate-800">
                    Abaikan
                  </button>
                  {onCreateIssue && (
                    <button type="button" onClick={() => onCreateIssue(c.key, c.scope)} aria-label={`Buat issue ${c.title}`} className="rounded-md bg-teal-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-teal-700">
                      + Buat issue
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {list.length > CANDIDATE_PREVIEW && (
            <button type="button" onClick={() => setShowAll(!showAll)} className="mt-2 text-[11px] font-semibold text-teal-700 hover:underline">
              {showAll ? 'Tampilkan 5 teratas saja' : `Tampilkan semua (${list.length})`}
            </button>
          )}
        </>
      )}
    </section>
  );
}

const SOURCE_TONE = {
  ok: { cls: 'border-emerald-200 bg-emerald-50 text-emerald-800', icon: CheckCircle2, text: 'Terhubung' },
  error: { cls: 'border-rose-200 bg-rose-50 text-rose-800', icon: XCircle, text: 'Gagal ditarik' },
  empty: { cls: 'border-amber-200 bg-amber-50 text-amber-800', icon: AlertTriangle, text: 'Data periode kosong' },
  off: { cls: 'border-slate-200 bg-slate-50 text-slate-600', icon: Database, text: 'Belum dikonfigurasi' },
  pending: { cls: 'border-slate-200 bg-slate-50 text-slate-600', icon: Database, text: 'Menunggu penarikan pertama' },
};

function Sparkline({ points, direction }) {
  const values = (points || []).map((p) => p.value).filter((v) => Number.isFinite(v));
  if (values.length < 2) return <div className="h-8 text-[10px] text-slate-400 flex items-end">Riwayat terkumpul tiap penarikan</div>;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const w = 120;
  const h = 32;
  const step = w / (values.length - 1);
  const d = values.map((v, i) => `${(i * step).toFixed(1)},${(h - 2 - ((v - min) / span) * (h - 4)).toFixed(1)}`).join(' ');
  const rising = values[values.length - 1] >= values[0];
  const good = direction === 'down' ? !rising : rising;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-8 w-[120px]" aria-hidden="true">
      <polyline points={d} fill="none" strokeWidth="2" className={good ? 'stroke-emerald-500' : 'stroke-rose-500'} />
    </svg>
  );
}

const isFiniteNum = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));

export default function LiveKpiView({ kpiFeed, state, onOpenIssue, onCreateIssue, onToast }) {
  const { kpi, error, pulling, pullNow } = kpiFeed;
  const [scope, setScope] = useState('area');
  const [selectedKey, setSelectedKey] = useState(null);

  const linkedIssues = useMemo(
    () => (state?.issues || []).filter((i) => i.kpiKey && i.status !== 'closed'),
    [state?.issues]
  );

  const allScopes = useMemo(() => {
    if (!kpi) return ['area'];
    const set = new Set(['area']);
    for (const k of kpi.catalog) for (const s of scopeOptions(kpi, k.key)) set.add(s);
    const order = (s) => (s === 'area' ? 0 : s.startsWith('region:') ? 1 : 2);
    return [...set].sort((a, b) => order(a) - order(b) || a.localeCompare(b));
  }, [kpi]);

  if (!kpi) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        {error ? `Data live belum bisa dimuat: ${error}` : 'Memuat data operasional live…'}
      </div>
    );
  }

  const handlePull = async () => {
    try {
      const result = await pullNow();
      const failed = Object.entries(result?.sources || {}).filter(([, d]) => d.status === 'error');
      onToast?.(
        failed.length
          ? `Data ditarik sebagian: ${failed.map(([id]) => id).join(', ')} gagal.`
          : `Data terbaru berhasil ditarik (${result?.snapshots || 0} nilai KPI).`
      );
    } catch (err) {
      onToast?.(`Penarikan gagal: ${err.message}`);
    }
  };

  const age = minutesSince(kpi.lastSuccessAt);
  const selected = selectedKey ? findKpi(kpi, selectedKey) : null;
  const bySource = kpi.sources.map((s) => ({ ...s, kpis: kpi.catalog.filter((k) => k.source === s.id) }));

  const breakdown = selected
    ? scopeOptions(kpi, selected.key)
        .filter((s) => s !== 'area')
        .map((s) => ({ scope: s, ...kpiValue(kpi, selected.key, s) }))
        .map((r) => ({ ...r, gap: isFiniteNum(r.targetValue) && isFiniteNum(r.value) ? Number(r.value) - Number(r.targetValue) : null }))
        // Ada target: urut selisih terhadap target (paling jauh di atas). Tanpa target: urut nilai.
        .sort((a, b) => {
          const key = (r) => (r.gap !== null ? r.gap : Number(r.value ?? 0));
          return selected.direction === 'down' ? key(b) - key(a) : key(a) - key(b);
        })
    : [];
  const maxBreakdown = Math.max(1, ...breakdown.map((r) => Math.max(Number(r.value) || 0, Number(r.targetValue) || 0)));
  const hasTarget = breakdown.some((r) => isFiniteNum(r.targetValue));

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
              <Activity className="h-5 w-5 text-teal-600" /> Data Operasional Live
            </h2>
            <p className="mt-1 max-w-3xl text-xs text-slate-500">
              KPI agregat ditarik otomatis (read-only) dari PraNPC, Collection Mobile, dan C3MR setiap {kpi.intervalMinutes} menit.
              Tanpa data pribadi pelanggan. Issue yang dihubungkan ke KPI di sini bisa mengisi angka evaluasi langsung dari sistem.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs font-semibold text-slate-600">
              Cakupan{' '}
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value)}
                className="ml-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                {allScopes.map((s) => (
                  <option key={s} value={s}>
                    {scopeLabel(s)}
                  </option>
                ))}
              </select>
            </label>
            {kpi.canPull && (
              <button
                type="button"
                onClick={handlePull}
                disabled={pulling}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-700 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${pulling ? 'animate-spin' : ''}`} />
                {pulling ? 'Menarik data…' : 'Tarik data sekarang'}
              </button>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600">
          <span>
            Penarikan berhasil terakhir: <strong>{formatPulledAt(kpi.lastSuccessAt)}</strong>
            {age !== null && ` (${age < 1 ? 'baru saja' : `${age} menit lalu`})`}
          </span>
          {kpi.enabled ? (
            <span>Berikutnya otomatis sekitar <strong>{formatPulledAt(kpi.nextRunAt)}</strong></span>
          ) : (
            <span className="text-amber-700">Penarikan otomatis nonaktif (SOURCE_*_URL / KPI_PULL_ENABLED).</span>
          )}
        </div>
        {kpi.stale && (
          <div role="alert" className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Angka di bawah mungkin sudah lama: penarikan terakhir yang berhasil lebih dari {kpi.intervalMinutes * 2} menit lalu.
            Periksa status sumber di bawah.
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-2 md:grid-cols-3">
          {kpi.sources.map((s) => {
            const tone = SOURCE_TONE[s.status] || SOURCE_TONE.pending;
            const Icon = tone.icon;
            return (
              <div key={s.id} className={`rounded-lg border px-3 py-2 text-xs ${tone.cls}`}>
                <div className="flex items-center gap-1.5 font-bold">
                  <Icon className="h-3.5 w-3.5" /> {s.label} · {tone.text}
                </div>
                <div className="mt-0.5 text-[11px] opacity-80">{s.system}</div>
                {s.status === 'ok' && (
                  <div className="mt-0.5 text-[11px]">
                    Periode {s.period} · {s.rowCount} baris agregat · {s.elapsedMs} ms
                    {s.dataAsOf && <> · data sumber per {String(s.dataAsOf).replace('T', ' ').slice(0, 16)}</>}
                  </div>
                )}
                {s.error && s.status !== 'ok' && <div className="mt-0.5 break-words text-[11px]">{s.error}</div>}
              </div>
            );
          })}
        </div>
      </section>

      <IssueCandidates kpi={kpi} issues={state?.issues || []} onCreateIssue={onCreateIssue} />

      {bySource.map((src) => (
        <section key={src.id}>
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">{src.label}</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {src.kpis.map((k) => {
              const v = kpiValue(kpi, k.key, scope);
              const history = kpi.history?.[k.key] || [];
              const trend = scope === 'area' ? trendOf(history, k.direction) : null;
              const linked = linkedIssues.filter((i) => i.kpiKey === k.key).length;
              const mom = v ? vsPrevMonth(v.value, v.prevValue, k.direction) : null;
              const cutoff = formatShortDate(kpi.sources?.find((s) => s.id === k.source)?.prevCutoff);
              const active = selectedKey === k.key;
              return (
                <div
                  key={k.key}
                  className={`flex flex-col rounded-xl border bg-white shadow-xs transition hover:border-teal-400 ${
                    active ? 'border-teal-500 ring-2 ring-teal-100' : 'border-slate-200'
                  }`}
                >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedKey(active ? null : k.key);
                    if (!active) setTimeout(() => document.getElementById('kpi-breakdown')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
                  }}
                  title={k.description}
                  className="flex-1 p-4 pb-2 text-left"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-600">{k.label}</span>
                    <span className="shrink-0 text-[10px] text-slate-400">{k.direction === 'up' ? '↑ makin tinggi makin baik' : '↓ makin rendah makin baik'}</span>
                  </div>
                  <div className="mt-2 flex items-end justify-between gap-2">
                    <div>
                      <div className="text-2xl font-extrabold text-slate-900">{v ? formatKpiNumber(v.value, k.unit) : '—'}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {v
                          ? v.denominator
                            ? `${Number(v.numerator).toLocaleString('id-ID')} dari ${Number(v.denominator).toLocaleString('id-ID')} · periode ${v.period}`
                            : `periode ${v.period}`
                          : `Tidak ada data untuk ${scopeLabel(scope)}`}
                      </div>
                      {mom && (
                        <div className="mt-0.5 text-[11px] text-slate-500" title="Periode lalu dihitung sampai tanggal yang setara dengan tanggal bayar terakhir periode ini">
                          bln lalu {formatKpiNumber(mom.prev, k.unit)}{cutoff ? ` (s/d ${cutoff})` : ''} ·{' '}
                          <span className={`font-bold ${mom.good === null ? 'text-slate-600' : mom.good ? 'text-emerald-700' : 'text-rose-700'}`}>
                            {formatPp(mom.delta)}
                          </span>
                        </div>
                      )}
                      {v && isFiniteNum(v.targetValue) && (
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          target {formatKpiNumber(v.targetValue, k.unit)} ·{' '}
                          {(k.direction === 'down' ? v.value <= v.targetValue : v.value >= v.targetValue) ? (
                            <span className="font-bold text-emerald-700">tercapai</span>
                          ) : (
                            <span className="font-bold text-rose-700">kurang {formatPp(Math.abs(v.value - v.targetValue)).slice(1)}</span>
                          )}
                        </div>
                      )}
                      {trend && trend.delta !== 0 && (
                        <div className={`mt-0.5 text-[11px] font-bold ${trend.good ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {trend.delta > 0 ? '▲' : '▼'} {Math.abs(trend.delta).toLocaleString('id-ID')} sejak penarikan sebelumnya
                        </div>
                      )}
                    </div>
                    {scope === 'area' && <Sparkline points={history} direction={k.direction} />}
                  </div>
                  {linked > 0 && (
                    <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                      <Link2 className="h-3 w-3" /> {linked} issue terhubung
                    </div>
                  )}
                </button>
                <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-4 py-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedKey(active ? null : k.key);
                      if (!active) setTimeout(() => document.getElementById('kpi-breakdown')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
                    }}
                    className="text-[11px] font-semibold text-slate-500 hover:text-teal-700"
                  >
                    {active ? 'Tutup rincian' : 'Lihat per region & branch'}
                  </button>
                  {onCreateIssue && (
                    <button
                      type="button"
                      onClick={() => onCreateIssue(k.key, scope || 'area')}
                      title={`Buat issue untuk ${k.label} ${scopeLabel(scope)} — form terisi dari data sistem`}
                      className="rounded-md border border-teal-300 bg-white px-2 py-1 text-[11px] font-bold text-teal-800 hover:bg-teal-50"
                    >
                      + Buat issue
                    </button>
                  )}
                </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}

      {selected && (
        <section id="kpi-breakdown" className="scroll-mt-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h3 className="text-sm font-extrabold text-slate-900">
            {selected.label} per region & branch{' '}
            <span className="font-normal text-slate-500">· {hasTarget ? 'paling jauh dari target di atas, garis hitam = target' : 'terburuk di atas'}</span>
          </h3>
          <div className="mt-0.5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] text-slate-500">{selected.description}</p>
            {onCreateIssue && (
              <button
                type="button"
                onClick={() => onCreateIssue(selected.key, 'area')}
                className="rounded-md border border-teal-300 bg-white px-2 py-1 text-[11px] font-bold text-teal-800 hover:bg-teal-50"
              >
                + Buat issue (seluruh area)
              </button>
            )}
          </div>
          <div className="mt-3 max-h-[420px] overflow-y-auto">
            <table className="w-full text-xs">
              <tbody>
                {breakdown.map((r) => (
                  <tr key={r.scope} className="border-t border-slate-100">
                    <td className="py-1.5 pr-3 whitespace-nowrap font-semibold text-slate-700">{scopeLabel(r.scope)}</td>
                    <td className="w-full py-1.5 pr-3">
                      <div className="relative h-2 rounded-full bg-slate-100">
                        <div
                          className={`h-2 rounded-full ${r.gap !== null && (selected.direction === 'down' ? r.gap > 0 : r.gap < 0) ? 'bg-rose-400' : 'bg-teal-500'}`}
                          style={{ width: `${Math.max(2, ((Number(r.value) || 0) / maxBreakdown) * 100)}%` }}
                        />
                        {isFiniteNum(r.targetValue) && (
                          <div
                            className="absolute -top-1 h-4 w-0.5 bg-slate-800"
                            style={{ left: `${(Number(r.targetValue) / maxBreakdown) * 100}%` }}
                            title={`Target ${formatKpiNumber(r.targetValue, selected.unit)}`}
                          />
                        )}
                      </div>
                    </td>
                    <td className="py-1.5 text-right whitespace-nowrap font-bold text-slate-900">{formatKpiNumber(r.value, selected.unit)}</td>
                    {hasTarget && (
                      <td className="py-1.5 pl-3 text-right whitespace-nowrap text-slate-500">
                        {isFiniteNum(r.targetValue) ? (
                          <>
                            target {formatKpiNumber(r.targetValue, selected.unit)}{' '}
                            <span className={`font-bold ${(selected.direction === 'down' ? r.gap <= 0 : r.gap >= 0) ? 'text-emerald-700' : 'text-rose-700'}`}>
                              ({formatPp(r.gap)})
                            </span>
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                    )}
                    {onCreateIssue && (
                      <td className="py-1.5 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => onCreateIssue(selected.key, r.scope)}
                          title={`Buat issue untuk ${selected.label} ${scopeLabel(r.scope)} — form terisi dari data sistem`}
                          className="whitespace-nowrap rounded-md border border-slate-300 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 hover:border-teal-400 hover:bg-teal-50 hover:text-teal-800"
                        >
                          + Issue
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
          <Link2 className="h-4 w-4 text-indigo-600" /> Issue yang dipantau dengan data sistem
        </h3>
        {linkedIssues.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">
            Belum ada issue yang terhubung. Saat mencatat atau mengubah issue, pilih <strong>Sumber data otomatis</strong> di bagian
            indikator hasil terukur.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-1.5 pr-3">Issue</th>
                  <th className="py-1.5 pr-3">KPI · cakupan</th>
                  <th className="py-1.5 pr-3 text-right">Baseline</th>
                  <th className="py-1.5 pr-3 text-right">Target</th>
                  <th className="py-1.5 pr-3 text-right">Live</th>
                  <th className="py-1.5">Status</th>
                </tr>
              </thead>
              <tbody>
                {linkedIssues.map((i) => {
                  const k = findKpi(kpi, i.kpiKey);
                  const v = kpiValue(kpi, i.kpiKey, i.kpiScope);
                  const pos = liveVsTarget(i, v?.value);
                  return (
                    <tr key={i.id} className="border-t border-slate-100">
                      <td className="py-1.5 pr-3">
                        <button type="button" onClick={() => onOpenIssue?.(i.id)} className="text-left font-semibold text-teal-700 hover:underline">
                          {i.id}
                        </button>{' '}
                        <span className="text-slate-700">{i.title}</span>
                      </td>
                      <td className="py-1.5 pr-3 whitespace-nowrap text-slate-600">
                        {k?.label || i.kpiKey} · {scopeLabel(i.kpiScope)}
                      </td>
                      <td className="py-1.5 pr-3 text-right">{i.baseline ?? '—'}</td>
                      <td className="py-1.5 pr-3 text-right">{i.target ?? '—'}</td>
                      <td className="py-1.5 pr-3 text-right font-bold">{v ? formatKpiNumber(v.value, k?.unit) : '—'}</td>
                      <td className="py-1.5 whitespace-nowrap">
                        {pos ? (
                          <span className={`font-bold ${pos.met ? 'text-emerald-700' : 'text-amber-700'}`}>
                            {pos.met ? 'Target tercapai' : `Kurang ${Math.abs(pos.gap).toLocaleString('id-ID')}`}
                          </span>
                        ) : (
                          <span className="text-slate-400">Tanpa target</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
