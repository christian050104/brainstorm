import Pagination, { usePagination } from '@/components/ui/Pagination';
import React, { useState } from 'react';
import { CalendarCheck, CheckCircle2, TrendingUp } from 'lucide-react';
import {
  canManageIssue,
  computeEvaluationHealth,
  computeIssueProgress,
  findUser,
  hasMeasurableTarget,
  isEvaluationDue,
  isTargetMet,
} from '@/lib/domain/opsEngine';
import { formatKpiNumber, kpiValue } from '@/lib/domain/kpiLive';
import { CadenceBadge, DualProgressBar, DueBadge, IssueStatusBadge, PriorityBadge } from '@/components/ui/Badge';

const RHYTHM_GUIDES = [
  {
    cadence: 1,
    title: 'Harian · 10–15 menit',
    agenda: ['Cek checklist yang jatuh tempo hari ini & kemarin.', 'Angkat blocker mendadak (tools, data, absensi).'],
  },
  {
    cadence: 7,
    title: 'Mingguan · 30–45 menit',
    agenda: ['Bandingkan angka aktual dengan baseline & minggu lalu.', 'Putuskan: lanjutkan atau revisi action.'],
  },
  {
    cadence: 14,
    title: '2 Mingguan · 45–60 menit',
    agenda: ['Tinjau dampak ke KPI secara menyeluruh & eskalasi yang perlu.', 'Verifikasi bukti dan setujui pengajuan close.'],
  },
];

/** Nilai Data Live terbaru untuk issue yang terhubung ke KPI, plus apakah sudah memenuhi target. */
function liveFor(issue, kpi) {
  if (!issue.kpiKey) return null;
  const v = kpiValue(kpi, issue.kpiKey, issue.kpiScope);
  if (!v || !Number.isFinite(v.value)) return null;
  const unit = kpi?.catalog?.find((k) => k.key === issue.kpiKey)?.unit;
  return { text: formatKpiNumber(v.value, unit), met: hasMeasurableTarget(issue) ? isTargetMet(issue, { actual: v.value }) : null };
}

export default function CadenceEvaluationView({ state, actor, today, kpi = null, onOpenIssue, onEvaluate }) {
  const [selectedRhythm, setSelectedRhythm] = useState(null); // null | 1 | 7 | 14

  const evalHealth = computeEvaluationHealth(state, today);
  const activeIssues = state.issues.filter((i) => i.status !== 'closed');
  const mineIssues = activeIssues.filter((i) => canManageIssue(i, actor));
  const dueIssues = mineIssues.filter((i) => isEvaluationDue(i, today));
  // Admin-level roles manage every issue, so "mine" and "all" are the same list for them.
  const hasTeamScope = mineIssues.length < activeIssues.length;
  // Opens on what needs doing: the same issues the sidebar badge counts.
  const [scope, setScope] = useState(() => (dueIssues.length ? 'due' : 'mine')); // 'due' | 'mine' | 'all'
  const effectiveScope = scope === 'all' && !hasTeamScope ? 'mine' : scope;
  const scopeIssues = effectiveScope === 'due' ? dueIssues : effectiveScope === 'all' ? activeIssues : mineIssues;
  const scopeOptions = [
    ['due', `Perlu dievaluasi (${dueIssues.length})`],
    ['mine', hasTeamScope ? `Semua issue saya (${mineIssues.length})` : `Semua jadwal (${mineIssues.length})`],
    ...(hasTeamScope ? [['all', `Seluruh tim (${activeIssues.length})`]] : []),
  ];

  const listIssues = scopeIssues
    .filter((i) => !selectedRhythm || i.cadence === selectedRhythm)
    .sort((a, b) => a.nextReview.localeCompare(b.nextReview));

  const pagination = usePagination(listIssues, `${selectedRhythm}:${effectiveScope}`);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Evaluasi Berkala</h1>
        <p className="text-sm text-slate-600 mt-1 max-w-3xl">
          Catat angka terbaru setiap issue sesuai ritmenya. Checklist selesai belum berarti issue close — target harus terbukti tercapai.
        </p>
      </div>

      {/* Ringkasan jadwal; kartu ritme sekaligus jadi filter */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4">
          <div className="text-xs font-bold uppercase text-indigo-800">Jadwal Tepat Waktu</div>
          <div className="mt-2 text-3xl font-extrabold text-indigo-950">{evalHealth.consistencyPct}%</div>
          <p className="mt-1 text-xs text-indigo-800">
            {evalHealth.onScheduleCount} dari {evalHealth.activeTotal} issue berjalan belum lewat jadwal
          </p>
        </div>

        {evalHealth.byCadence.map((c) => {
          const active = selectedRhythm === c.cadence;
          return (
            <button
              key={c.cadence}
              type="button"
              aria-pressed={active}
              title={active ? 'Klik lagi untuk tampilkan semua ritme' : 'Tampilkan ritme ini saja'}
              onClick={() => setSelectedRhythm(active ? null : c.cadence)}
              className={`text-left rounded-xl border p-4 transition ${
                active ? 'border-indigo-500 bg-white ring-2 ring-indigo-500/20' : 'border-slate-200 bg-white hover:border-indigo-300'
              }`}
            >
              <div className="flex items-center justify-between">
                <CadenceBadge cadence={c.cadence} />
                <span className="text-lg font-extrabold text-slate-900">{c.total} Issue</span>
              </div>
              <div className="mt-2 text-xs text-slate-600">
                {c.overdue > 0 ? <span className="font-bold text-rose-700">{c.overdue} terlambat</span> : <span className="font-semibold text-emerald-700">0 terlambat</span>} ·{' '}
                {c.dueSoon} jatuh tempo dekat
              </div>
            </button>
          );
        })}
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <CalendarCheck className="h-4 w-4 text-indigo-600" />
            Antrean Evaluasi ({listIssues.length} Issue)
            {effectiveScope !== 'due' && (
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${dueIssues.length ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>
                {dueIssues.length ? `${dueIssues.length} perlu dievaluasi` : 'semua tepat waktu'}
              </span>
            )}
          </h2>
          <div role="group" aria-label="Cakupan daftar evaluasi" className="inline-flex flex-wrap rounded-lg border border-slate-300 bg-white p-1 text-xs font-semibold gap-1 no-print">
            {scopeOptions.map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={effectiveScope === k}
                onClick={() => setScope(k)}
                className={`rounded-md px-3 py-1.5 transition ${effectiveScope === k ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {listIssues.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            {effectiveScope === 'due' && !selectedRhythm ? 'Semua evaluasi Anda tepat waktu. Tidak ada yang perlu dicatat hari ini.' : 'Tidak ada jadwal evaluasi pada filter ini.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-3">Jadwal</th>
                  <th className="py-2.5 px-2">Issue</th>
                  <th className="py-2.5 px-2">Pemilik</th>
                  <th className="py-2.5 px-2">Progres</th>
                  <th className="py-2.5 pl-2">Tindak Lanjut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagination.rows.map((issue) => {
                  const prog = computeIssueProgress(state, issue.id);
                  const manage = canManageIssue(issue, actor) && !['review', 'closed'].includes(issue.status);
                  const live = liveFor(issue, kpi);
                  return (
                    <tr key={issue.id} className="hover:bg-slate-50 transition">
                      <td className="py-3.5 pr-3 align-top whitespace-nowrap space-y-1">
                        <div>
                          <DueBadge dateStr={issue.nextReview} done={issue.status === 'closed'} today={today} />
                        </div>
                        <div>
                          <CadenceBadge cadence={issue.cadence} />
                        </div>
                      </td>
                      <td className="py-3.5 px-2 align-top max-w-xs">
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className="font-mono font-bold text-slate-500">{issue.id}</span>
                          <PriorityBadge issue={issue} />
                          <IssueStatusBadge status={issue.status} />
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenIssue(issue.id)}
                          className="text-left font-bold text-sm text-slate-900 hover:text-indigo-700 hover:underline leading-snug"
                        >
                          {issue.title}
                        </button>
                        <div className="text-[11px] text-slate-500 mt-0.5">{issue.location}</div>
                      </td>
                      <td className="py-3.5 px-2 align-top whitespace-nowrap font-semibold text-slate-800">{findUser(state.users, issue.owner).name}</td>
                      <td className="py-3.5 px-2 align-top">
                        <DualProgressBar progress={prog} issue={issue} />
                        {live && (
                          <div className={`mt-1 text-[11px] font-semibold ${live.met ? 'text-emerald-700' : 'text-teal-800'}`}>
                            Data Live: {live.text}
                            {live.met ? ' ✓ target tercapai' : ''}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 pl-2 align-top whitespace-nowrap no-print">
                        {issue.status === 'review' ? (
                          <button
                            type="button"
                            onClick={() => onOpenIssue(issue.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Periksa Close
                          </button>
                        ) : manage ? (
                          <button
                            type="button"
                            onClick={() => onEvaluate(issue.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
                          >
                            <TrendingUp className="h-3.5 w-3.5" /> Catat Evaluasi
                          </button>
                        ) : (
                          <button type="button" onClick={() => onOpenIssue(issue.id)} className="text-xs font-semibold text-teal-700 hover:underline">
                            Buka Detail →
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination {...pagination} />
      </section>

      <details className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs no-print">
        <summary className="cursor-pointer text-sm font-bold text-slate-800">Panduan ritme evaluasi</summary>
        <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {RHYTHM_GUIDES.map((g) => (
            <div key={g.cadence}>
              <div className="flex items-center gap-2">
                <CadenceBadge cadence={g.cadence} />
                <span className="text-xs font-bold text-slate-800">{g.title}</span>
              </div>
              <ul className="mt-2 space-y-1 text-xs text-slate-600 list-disc pl-4">
                {g.agenda.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}
