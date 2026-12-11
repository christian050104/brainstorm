import Pagination, { usePagination } from '@/components/ui/Pagination';
import React, { useState } from 'react';
import { CalendarCheck, CheckCircle2, Clock, TrendingUp } from 'lucide-react';
import {
  CADENCE_OPTIONS,
  canManageIssue,
  computeEvaluationHealth,
  computeIssueProgress,
  findUser,
  isEvaluationDue,
} from '@/lib/domain/opsEngine';
import {
  CadenceBadge,
  DualProgressBar,
  DueBadge,
  IssueStatusBadge,
  PriorityBadge,
} from '@/components/ui/Badge';

export default function CadenceEvaluationView({
  state,
  actor,
  today,
  onOpenIssue,
  onEvaluate,
}) {
  const [selectedRhythm, setSelectedRhythm] = useState('all'); // 'all' | 'daily' | 'weekly' | 'biweekly'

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

  const horizonIssues = scopeIssues
    .filter((i) => {
      if (selectedRhythm === 'daily') {
        return i.cadence === 1;
      }
      if (selectedRhythm === 'weekly') {
        return i.cadence === 7;
      }
      if (selectedRhythm === 'biweekly') {
        return i.cadence === 14;
      }
      return true;
    })
    .sort((a, b) => a.nextReview.localeCompare(b.nextReview));

  const pagination = usePagination(horizonIssues, `${selectedRhythm}:${effectiveScope}`);

  const rhythmGuides = [
    {
      key: 'daily',
      cadence: 1,
      title: 'Daily Check-in (Harian)',
      audience: 'Team Leader (TL) & Agent / PIC',
      duration: '10–15 Menit Pagi/Sore',
      agenda: [
        'Cek checklist action yang jatuh tempo hari ini & kemarin.',
        'Identifikasi blocker mendadak di lapangan (tools, data, absensi).',
        'Pastikan disiplin eksekusi harian (misal pencatatan tanggal PTP).',
      ],
    },
    {
      key: 'weekly',
      cadence: 7,
      title: 'Weekly Evaluation (Mingguan)',
      audience: 'Supervisor (SPV) & Team Leader',
      duration: '30–45 Menit Mingguan',
      agenda: [
        'Ukur perubahan angka aktual indikator dibanding baseline & minggu lalu.',
        'Evaluasi apakah action efektif: Lanjutkan atau Revisi/Tambah Action.',
        'Kawal pemenuhan lintas fungsi (misal SLA kandidat SDM ke HR).',
      ],
    },
    {
      key: 'biweekly',
      cadence: 14,
      title: 'Biweekly Strategic Review (2 Mingguan)',
      audience: 'Operation Manager (Bang Jolly) & SPV',
      duration: '45–60 Menit Dua Mingguan',
      agenda: [
        'Review dampak improvement terhadap KPI Collection secara menyeluruh.',
        'Putuskan eskalasi manajemen (IT/HR/Klien) untuk issue yang terhambat.',
        'Verifikasi bukti hasil & setujui pengajuan Close pada issue yang tuntas.',
      ],
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">
            Solusi Pain Point #3 · Menjaga Jadwal Evaluasi Terkendali
          </span>
          <h1 className="text-2xl font-bold text-slate-900 mt-0.5">
            Evaluasi Berkala: Daily, Weekly &amp; Biweekly
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-3xl">
            Evaluasi dijadwalkan secara disiplin agar setiap action diukur dampaknya terhadap baseline &amp; target —
            menyelesaikan checklist saja tidak otomatis menutup issue sebelum target terbukti tercapai.
          </p>
        </div>

        {/* Rhythm Selector */}
        <div className="inline-flex flex-wrap rounded-lg border border-slate-300 bg-white p-1 text-xs font-semibold gap-1 no-print">
          {[
            ['all', 'Semua Ritme'],
            ['daily', 'Daily (TL/PIC)'],
            ['weekly', 'Weekly (SPV)'],
            ['biweekly', 'Biweekly (OM)'],
          ].map(([k, label]) => (
            <button
              key={k}
              onClick={() => setSelectedRhythm(k)}
              className={`rounded-md px-3 py-1.5 transition ${
                selectedRhythm === k ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <p className="text-xs text-slate-500">Persentase dihitung dari issue berjalan yang jadwalnya belum terlambat; bukan ukuran kepatuhan historis. Issue menunggu verifikasi dipantau terpisah.</p>
      {/* Evaluation schedule health */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4">
          <div className="text-xs font-bold uppercase text-indigo-800">Jadwal Evaluasi Terkendali</div>
          <div className="mt-2 text-3xl font-extrabold text-indigo-950">{evalHealth.consistencyPct}%</div>
          <p className="mt-1 text-xs text-indigo-800">
            {evalHealth.onScheduleCount} dari {evalHealth.activeTotal} issue berjalan belum melewati jadwal
          </p>
        </div>

        {evalHealth.byCadence.map((c) => (
          <button
            key={c.cadence}
            onClick={() => setSelectedRhythm(c.key)}
            className={`text-left rounded-xl border p-4 transition ${
              selectedRhythm === c.key
                ? 'border-indigo-500 bg-white ring-2 ring-indigo-500/20'
                : 'border-slate-200 bg-white hover:border-indigo-300'
            }`}
          >
            <div className="flex items-center justify-between">
              <CadenceBadge cadence={c.cadence} />
              <span className="text-lg font-extrabold text-slate-900">{c.total} Issue</span>
            </div>
            <div className="mt-2 text-xs text-slate-600">
              {c.overdue > 0 ? (
                <span className="font-bold text-rose-700">{c.overdue} evaluasi terlambat</span>
              ) : (
                <span className="font-semibold text-emerald-700">0 terlambat</span>
              )}{' '}
              · {c.dueSoon} jatuh tempo dekat
            </div>
            <div className="mt-1 text-[11px] text-slate-500">{c.full}</div>
          </button>
        ))}
      </div>

      {/* Scheduled Evaluation Table */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <CalendarCheck className="h-4 w-4 text-indigo-600" />
              Daftar Antrean Evaluasi &amp; Verifikasi Hasil ({horizonIssues.length} Issue)
              {effectiveScope !== 'due' && (
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${dueIssues.length ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}`}>
                  {dueIssues.length ? `${dueIssues.length} perlu dievaluasi` : 'semua tepat waktu'}
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-500">
              Diurutkan dari jadwal paling awal, jadi yang terlambat selalu di atas.
            </p>
          </div>
          <div
            role="group"
            aria-label="Cakupan daftar evaluasi"
            className="inline-flex flex-wrap rounded-lg border border-slate-300 bg-white p-1 text-xs font-semibold gap-1 no-print"
          >
            {scopeOptions.map(([k, label]) => (
              <button
                key={k}
                type="button"
                aria-pressed={effectiveScope === k}
                onClick={() => setScope(k)}
                className={`rounded-md px-3 py-1.5 transition ${
                  effectiveScope === k ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {horizonIssues.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            {effectiveScope === 'due' && selectedRhythm === 'all'
              ? 'Semua evaluasi Anda tepat waktu. Tidak ada yang perlu dicatat hari ini.'
              : 'Tidak ada jadwal evaluasi pada filter ini.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-3">Jadwal Evaluasi</th>
                  <th className="py-2.5 px-2">Issue &amp; Lokasi</th>
                  <th className="py-2.5 px-2">PIC Pemilik &amp; Pemeriksa</th>
                  <th className="py-2.5 px-2">Progres Checklist vs Indikator</th>
                  <th className="py-2.5 pl-2">Status &amp; Tindak Lanjut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pagination.rows.map((issue) => {
                  const prog = computeIssueProgress(state, issue.id);
                  const manage = canManageIssue(issue, actor) && !['review', 'closed'].includes(issue.status);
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
                        </div>
                        <button
                          onClick={() => onOpenIssue(issue.id)}
                          className="text-left font-bold text-sm text-slate-900 hover:text-indigo-700 hover:underline leading-snug"
                        >
                          {issue.title}
                        </button>
                        <div className="text-[11px] text-slate-500 mt-0.5">{issue.location}</div>
                      </td>
                      <td className="py-3.5 px-2 align-top whitespace-nowrap">
                        <div className="font-semibold text-slate-800">
                          Pemilik: {findUser(state.users, issue.owner).name}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Pemeriksa: {findUser(state.users, issue.reviewer).name}
                        </div>
                      </td>
                      <td className="py-3.5 px-2 align-top">
                        <DualProgressBar progress={prog} issue={issue} />
                      </td>
                      <td className="py-3.5 pl-2 align-top space-y-2 whitespace-nowrap">
                        <div>
                          <IssueStatusBadge status={issue.status} />
                        </div>
                        <div className="no-print">
                          {issue.status === 'review' ? (
                            <button
                              onClick={() => onOpenIssue(issue.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-700"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Periksa Close
                            </button>
                          ) : manage ? (
                            <button
                              onClick={() => onEvaluate(issue.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
                            >
                              <TrendingUp className="h-3.5 w-3.5" /> Catat Evaluasi
                            </button>
                          ) : (
                            <button
                              onClick={() => onOpenIssue(issue.id)}
                              className="text-xs font-semibold text-teal-700 hover:underline"
                            >
                              Buka Detail →
                            </button>
                          )}
                        </div>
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

      {/* Playbook Panduan Ritme Review */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {rhythmGuides.map((g) => (
          <div key={g.key} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <CadenceBadge cadence={g.cadence} />
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                <Clock className="h-3 w-3" /> {g.duration}
              </span>
            </div>
            <h3 className="mt-2.5 text-sm font-bold text-slate-900">{g.title}</h3>
            <p className="text-xs font-semibold text-teal-700 mt-0.5">{g.audience}</p>
            <ul className="mt-3 space-y-1.5 text-xs text-slate-600 list-disc pl-4">
              {g.agenda.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
