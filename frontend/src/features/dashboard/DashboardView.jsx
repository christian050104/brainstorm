import Pagination, { usePagination } from '@/components/ui/Pagination';
import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  MapPin,
  Plus,
  Sparkles,
  TrendingUp,
  Users,
  Zap,
} from 'lucide-react';
import {
  classifyActionQuadrant,
  composeAiReminderDraft,
  computeEvaluationHealth,
  computeIssuePriority,
  computeIssueProgress,
  computeIssueScore,
  findUser,
  generateReminders,
  hasMeasurableTarget,
  isTargetMet,
} from '@/lib/domain/opsEngine';
import { buildPicTasks, STALE_DAYS, summarizePicWorkload } from '@/lib/domain/picTasks';
import { formatKpiNumber, kpiValue } from '@/lib/domain/kpiLive';
import {
  CadenceBadge,
  DualProgressBar,
  DueBadge,
  IssueStatusBadge,
  PriorityBadge,
  SourceBadge,
} from '@/components/ui/Badge';

export default function DashboardView({
  state,
  today,
  kpi = null,
  onNavigate,
  onOpenIssue,
  onNewIssue,
  onSelectPicTasks,
  onToast,
}) {
  const activeIssues = state.issues.filter((i) => i.status !== 'closed');
  const closedIssues = state.issues.filter((i) => i.status === 'closed');
  const activeIssueIds = new Set(activeIssues.map((i) => i.id));
  const openActions = state.actions.filter((a) => activeIssueIds.has(a.issue) && a.status !== 'done');
  const overdueActions = openActions.filter((a) => a.due < today);
  const blockedActions = openActions.filter((a) => a.status === 'blocked');
  const quickWinActions = openActions.filter((a) => classifyActionQuadrant(a).key === 'quick_win');

  const evalHealth = computeEvaluationHealth(state, today);
  const reminders = generateReminders(state, today);

  // Hanya PIC yang perlu dibantu (terlambat, terhambat, atau lama tidak update). Rincian lengkap ada di Checklist per PIC.
  const tasks = buildPicTasks(state, today);
  const picsNeedingHelp = [...new Set(tasks.map((t) => t.action.pic))]
    .map((id) => ({ user: findUser(state.users, id), counts: summarizePicWorkload(tasks.filter((t) => t.action.pic === id)) }))
    .filter(({ counts }) => counts.overdue || counts.blocked || counts.stale)
    .sort((a, b) => b.counts.overdue - a.counts.overdue || b.counts.blocked - a.counts.blocked || b.counts.stale - a.counts.stale || a.user.name.localeCompare(b.user.name));

  // Nilai Data Live terbaru per issue yang terhubung ke KPI.
  const liveFor = (issue) => {
    if (!issue.kpiKey) return null;
    const v = kpiValue(kpi, issue.kpiKey, issue.kpiScope);
    if (!v || !Number.isFinite(v.value)) return null;
    const unit = kpi?.catalog?.find((k) => k.key === issue.kpiKey)?.unit;
    return { text: formatKpiNumber(v.value, unit), met: hasMeasurableTarget(issue) && isTargetMet(issue, { actual: v.value }) };
  };
  const liveMet = activeIssues.filter((i) => liveFor(i)?.met).length;

  // Sebaran issue aktif per region (issue lama tanpa region dikelompokkan terpisah).
  const regionRows = Object.entries(
    activeIssues.reduce((acc, i) => {
      const key = i.region || 'Tanpa region';
      acc[key] = acc[key] || { total: 0, p1: 0, late: 0 };
      acc[key].total += 1;
      if (computeIssuePriority(i) === 'P1') acc[key].p1 += 1;
      if (i.due < today) acc[key].late += 1;
      return acc;
    }, {}),
  ).sort((a, b) => b[1].total - a[1].total || a[0].localeCompare(b[0]));

  const stageCounts = [
    {
      key: 'open',
      step: '1. Issue Baru',
      count: state.issues.filter((i) => i.status === 'open').length,
      desc: 'Termapping dari Data/Tools & Interview',
      color: 'border-slate-300 bg-white',
    },
    {
      key: 'active',
      step: '2. Eksekusi Action',
      count: state.issues.filter((i) => i.status === 'active').length,
      desc: 'Checklist dikerjakan PIC masing-masing',
      color: 'border-teal-300 bg-teal-50/50',
    },
    {
      key: 'blocked',
      step: 'Kendala Eksekusi',
      count: state.issues.filter((i) => i.status === 'blocked').length,
      desc: 'Butuh bantuan eskalasi SPV / OM',
      color: 'border-rose-300 bg-rose-50/60',
    },
    {
      key: 'review',
      step: '3. Verifikasi Close',
      count: state.issues.filter((i) => i.status === 'review').length,
      desc: 'Checklist 100% & target tercapai',
      color: 'border-amber-300 bg-amber-50/60',
    },
    {
      key: 'closed',
      step: '4. Tuntas (Closed)',
      count: closedIssues.length,
      desc: 'Disetujui pemeriksa dengan bukti',
      color: 'border-emerald-300 bg-emerald-50/50',
    },
  ];

  const sortedActiveIssues = activeIssues.slice().sort((a, b) => {
    const pa = computeIssuePriority(a);
    const pb = computeIssuePriority(b);
    return pa.localeCompare(pb) || computeIssueScore(b) - computeIssueScore(a) || a.due.localeCompare(b.due);
  });

  const issuePagination = usePagination(sortedActiveIssues);

  const handleCopyMorningBrief = async () => {
    const text = composeAiReminderDraft({ state, targetPicId: 'all', tone: 'collaborative', today });
    try {
      await navigator.clipboard.writeText(text);
      onToast('Rekap briefing & reminder disalin! Siap tempel ke WhatsApp / Teams.');
    } catch {
      onToast('Gagal menyalin otomatis. Buka menu Reminder & Laporan untuk salin manual.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Dashboard Monitoring &amp; Operasional
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-3xl">
            Pantau issue, tanggung jawab PIC, dan hasil improvement Area 1 dalam satu tempat.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 no-print">
          <button
            onClick={handleCopyMorningBrief}
            className="inline-flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-indigo-800 hover:bg-indigo-100 transition"
          >
            <Copy className="h-4 w-4" />
            Salin Rekap WA Pagi
          </button>
          <button
            onClick={() => onNavigate('cadence')}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            <ClipboardCheck className="h-4 w-4" />
            Evaluasi Berkala
          </button>
          {onNewIssue && (
            <button
              onClick={onNewIssue}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm hover:bg-teal-700 transition"
            >
              <Plus className="h-4 w-4" />
              Catat Issue Baru
            </button>
          )}
        </div>
      </div>

      {/* 4 Actionable KPI Cards */}
      <div className="ops-kpis grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          onClick={() => onNavigate('issues')}
          className="text-left rounded-xl border border-slate-200 bg-white p-5 shadow-xs hover:border-teal-400 transition group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Issue Aktif Termapping</span>
            <span className="rounded-lg bg-teal-50 p-2 text-teal-700 group-hover:bg-teal-100">
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900">{activeIssues.length}</span>
            <span className="text-xs font-semibold text-rose-700">
              {activeIssues.filter((i) => computeIssuePriority(i) === 'P1').length} Prioritas P1
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {liveMet > 0 && <span className="font-semibold text-emerald-700">{liveMet} sudah capai target (Data Live) · </span>}
            {closedIssues.length} sudah close
          </p>
        </button>

        <button
          onClick={() => onNavigate('matrix')}
          className="text-left rounded-xl border border-slate-200 bg-white p-5 shadow-xs hover:border-emerald-400 transition group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Action Prioritas &amp; Dampak
            </span>
            <span className="rounded-lg bg-emerald-50 p-2 text-emerald-700 group-hover:bg-emerald-100">
              <Zap className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900">{quickWinActions.length}</span>
            <span className="text-xs font-semibold text-emerald-700">Kerjakan dulu ⚡</span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Dari {openActions.length} action berjalan · fokuskan dampak besar dulu
          </p>
        </button>

        <button
          onClick={() => onNavigate('reminders')}
          className="text-left rounded-xl border border-slate-200 bg-white p-5 shadow-xs hover:border-rose-400 transition group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Terlambat &amp; Terhambat
            </span>
            <span className="rounded-lg bg-rose-50 p-2 text-rose-700 group-hover:bg-rose-100">
              <AlertTriangle className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-rose-600">{overdueActions.length}</span>
            <span className="text-xs font-semibold text-slate-700">+ {blockedActions.length} Terhambat</span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {reminders.length} reminder menunggu tindak lanjut PIC
          </p>
        </button>

        <button
          onClick={() => onNavigate('cadence')}
          className="text-left rounded-xl border border-slate-200 bg-white p-5 shadow-xs hover:border-indigo-400 transition group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Jadwal Evaluasi Terkendali</span>
            <span className="rounded-lg bg-indigo-50 p-2 text-indigo-700 group-hover:bg-indigo-100">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900">{evalHealth.consistencyPct}%</span>
            <span className="text-xs font-semibold text-amber-700">
              {activeIssues.filter((i) => i.status === 'review').length} tunggu close
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {evalHealth.dueTodayCount} jadwal hari ini · {evalHealth.overdueCount} evaluasi terlambat
          </p>
        </button>
      </div>

      {/* End-to-End Lifecycle Pipeline Strip */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Status Issue · Klik untuk melihat tindak lanjut
          </h2>
          <button
            onClick={() => onNavigate('issues')}
            className="text-xs font-semibold text-teal-700 hover:underline inline-flex items-center gap-1"
          >
            Buka Papan &amp; Peta Issue <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {stageCounts.map((st) => (
            <button
              key={st.key}
              onClick={() => onNavigate('issues', { status: st.key })}
              className={`rounded-lg border p-3 text-left transition hover:shadow-sm ${st.color}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">{st.step}</span>
                <span className="text-lg font-extrabold text-slate-900">{st.count}</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-600 leading-snug">{st.desc}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left 8 cols: Priority Issues & PIC Checklist Summary */}
        <div className="xl:col-span-8 space-y-6">
          {/* Active Priority Issues Table */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Issue Aktif per Prioritas</h2>
                <p className="text-xs text-slate-500">P1 di atas, lalu skor tertinggi dan tenggat terdekat.</p>
              </div>
              <button
                onClick={() => onNavigate('issues')}
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                Lihat Semua ({state.issues.length}) →
              </button>
            </div>

            {sortedActiveIssues.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                Belum ada issue aktif. Klik <strong>+ Catat Issue Baru</strong> untuk mulai memetakan masalah operasional.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 pr-3">Issue &amp; Lokasi</th>
                      <th className="py-2.5 px-2">Prioritas</th>
                      <th className="py-2.5 px-2">Pelaksana</th>
                      <th className="py-2.5 px-2">Progres &amp; Data Live</th>
                      <th className="py-2.5 pl-2">Tenggat &amp; Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {issuePagination.rows.map((issue) => {
                      const prog = computeIssueProgress(state, issue.id);
                      const owner = findUser(state.users, issue.owner);
                      const live = liveFor(issue);
                      return (
                        <tr key={issue.id} className="hover:bg-slate-50/80 transition">
                          <td className="py-3.5 pr-3 align-top max-w-xs">
                            <button
                              onClick={() => onOpenIssue(issue.id, sortedActiveIssues.map((x) => x.id))}
                              className="text-left font-bold text-slate-900 hover:text-teal-700 hover:underline text-sm leading-snug"
                            >
                              {issue.title}
                            </button>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                              <span className="font-mono font-semibold text-slate-700">{issue.id}</span>
                              <span>·</span>
                              <span>{issue.location}</span>
                              <SourceBadge sourceType={issue.sourceType} />
                            </div>
                          </td>
                          <td className="py-3.5 px-2 align-top whitespace-nowrap">
                            <PriorityBadge issue={issue} />
                            <div className="mt-1 text-[11px] text-slate-500">{issue.category}</div>
                          </td>
                          <td className="py-3.5 px-2 align-top whitespace-nowrap">
                            <div className="font-semibold text-slate-800">{owner.name}</div>
                            <div className="mt-1">
                              <CadenceBadge cadence={issue.cadence} />
                            </div>
                          </td>
                          <td className="py-3.5 px-2 align-top">
                            <DualProgressBar progress={prog} issue={issue} />
                            {live && (
                              <div className={`mt-1 text-[11px] font-semibold ${live.met ? 'text-emerald-700' : 'text-teal-800'}`}>
                                Data Live {live.text}
                                {hasMeasurableTarget(issue) ? ` · target ${issue.direction === 'down' ? '≤' : '≥'} ${issue.target}` : ''}
                                {live.met ? ' ✓' : ''}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 pl-2 align-top space-y-1.5">
                            <div>
                              <DueBadge dateStr={issue.due} done={issue.status === 'closed'} today={today} />
                            </div>
                            <div>
                              <IssueStatusBadge status={issue.status} />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <Pagination {...issuePagination} />
          </section>

          {/* PIC yang perlu dibantu */}
          <section aria-label="PIC perlu dibantu" className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Users className="h-4 w-4 text-teal-700" />
                  PIC Perlu Dibantu ({picsNeedingHelp.length})
                </h2>
                <p className="text-xs text-slate-500">Hanya PIC dengan action terlambat, terhambat, atau tidak diupdate ≥ {STALE_DAYS} hari.</p>
              </div>
              <button onClick={() => onNavigate('pic-checklists')} className="text-xs font-semibold text-teal-700 hover:underline">
                Ringkasan semua PIC →
              </button>
            </div>
            {picsNeedingHelp.length === 0 ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-800">Semua PIC terkendali: tidak ada action terlambat, terhambat, atau lama tidak diupdate.</div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {picsNeedingHelp.map(({ user, counts }) => (
                  <li key={user.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <button onClick={() => onSelectPicTasks(user.id)} className="text-left">
                      <span className="block text-sm font-bold text-slate-900 hover:text-teal-700 hover:underline">{user.name}</span>
                      <span className="block text-[11px] text-slate-500">{user.title || user.role} · {counts.work} action berjalan · checklist {counts.progress}%</span>
                    </button>
                    <span className="flex flex-wrap gap-1">
                      {counts.overdue > 0 && <span className="rounded bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-800">{counts.overdue} terlambat</span>}
                      {counts.blocked > 0 && <span className="rounded bg-orange-100 px-2 py-0.5 text-[11px] font-bold text-orange-800">{counts.blocked} terhambat</span>}
                      {counts.stale > 0 && <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">{counts.stale} tidak diupdate</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* Right 4 cols: AI Reminder Queue & Source Mapping Breakdown */}
        <div className="xl:col-span-4 space-y-6">
          {/* AI Reminder Card */}
          <section className="rounded-xl border border-indigo-200 bg-gradient-to-b from-indigo-50/70 to-white p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-indigo-600 p-1.5 text-white">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Reminder &amp; Eskalasi Hari Ini</h2>
                </div>
              </div>
              <button
                onClick={() => onNavigate('reminders')}
                className="text-xs font-semibold text-indigo-700 hover:underline"
              >
                Buka Reminder →
              </button>
            </div>

            {reminders.length === 0 ? (
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-4 text-xs text-emerald-800">
                Seluruh tenggat action dan jadwal evaluasi aman terkendali hari ini!
              </div>
            ) : (
              <div className="space-y-2.5">
                {reminders.slice(0, 5).map((rem) => {
                  const pic = findUser(state.users, rem.picId) || { name: rem.picId };
                  return (
                    <div
                      key={rem.id}
                      className="rounded-lg border border-slate-200 bg-white p-3 hover:border-indigo-300 transition"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            rem.severity === 0
                              ? 'bg-rose-100 text-rose-800'
                              : rem.severity === 1
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-indigo-100 text-indigo-800'
                          }`}
                        >
                          {rem.badge}
                        </span>
                        <span className="text-[11px] font-semibold text-slate-600">{pic.name}</span>
                      </div>
                      <button
                        onClick={() => onOpenIssue(rem.issueId)}
                        className="mt-1.5 block text-left text-xs font-bold text-slate-900 hover:text-indigo-700 hover:underline"
                      >
                        {rem.issueId} · {rem.headline}
                      </button>
                      <p className="mt-1 text-[11px] text-slate-600 leading-relaxed">{rem.detail}</p>
                    </div>
                  );
                })}
                {reminders.length > 5 && (
                  <p className="text-center text-[11px] text-slate-500">+ {reminders.length - 5} reminder lainnya</p>
                )}
              </div>
            )}

            <button
              onClick={() => onNavigate('reminders')}
              className="mt-4 w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition"
            >
              <BellRing className="h-3.5 w-3.5" />
              Susun Pesan Pengingat WA ({reminders.length})
            </button>
          </section>

          {/* Sebaran issue aktif per region */}
          <section aria-label="Issue aktif per region" className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><MapPin className="h-4 w-4 text-teal-700" /> Issue Aktif per Region</h2>
            <p className="text-xs text-slate-500 mt-0.5 mb-4">Klik region untuk membuka issue-nya di Papan Issue.</p>
            {regionRows.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada issue aktif.</p>
            ) : (
              <div className="space-y-3">
                {regionRows.map(([region, r]) => {
                  const pct = Math.round((r.total / activeIssues.length) * 100);
                  return (
                    <button key={region} onClick={() => onNavigate('issues', region === 'Tanpa region' ? {} : { search: region })} className="block w-full text-left">
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-medium text-slate-700">{region}</span>
                        <span className="font-bold text-slate-900">
                          {r.total} issue
                          {r.p1 > 0 && <span className="ml-1.5 font-semibold text-rose-700">{r.p1} P1</span>}
                          {r.late > 0 && <span className="ml-1.5 font-semibold text-amber-700">{r.late} lewat tenggat</span>}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full rounded-full bg-teal-600" style={{ width: `${pct}%` }} />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
