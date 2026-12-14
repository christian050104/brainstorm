import Pagination, { usePagination } from '@/components/ui/Pagination';
import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Layers,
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
  computePicSummary,
  findUser,
  generateReminders,
} from '@/lib/domain/opsEngine';
import {
  CadenceBadge,
  DualProgressBar,
  DueBadge,
  IssueStatusBadge,
  PriorityBadge,
  RoleBadge,
  SourceBadge,
} from '@/components/ui/Badge';

export default function DashboardView({
  state,
  today,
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
  const picSummaries = computePicSummary(state, today);
  const reminders = generateReminders(state, today);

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
          <div className="inline-flex items-center gap-2 rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-xs font-semibold text-teal-800 mb-2">
            <Layers className="h-3.5 w-3.5" />
            Alur Operasional Collection: Issue → Action Improvement → Evaluasi
          </div>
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

      <section className="ops-workflow" aria-label="Alur kerja operasional">
        {[
          ['01', 'Petakan issue', 'Sumber, pemilik, baseline & target', 'issues'],
          ['02', 'Jalankan action', 'Prioritas, PIC, tenggat & checklist', 'matrix'],
          ['03', 'Evaluasi hasil', 'Ukur aktual; lanjutkan atau revisi', 'cadence'],
          ['04', 'Verifikasi & close', 'Target terbukti, disetujui pemeriksa', 'issues'],
        ].map(([number, label, detail, page]) => (
          <button key={number} onClick={() => onNavigate(page, number === '04' ? { status: 'review' } : {})}>
            <span className="ops-step-number">{number}</span>
            <span><strong>{label}</strong><small>{detail}</small></span>
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        ))}
      </section>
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
            {closedIssues.length} issue sudah tuntas &amp; terverifikasi close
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
            <span className="text-xs font-semibold text-emerald-700">Quick Wins ⚡</span>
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
                <h2 className="text-base font-bold text-slate-900">Daftar Issue Aktif Berdasarkan Prioritas &amp; Dampak</h2>
                <p className="text-xs text-slate-500">
                  Urutan prioritas dihitung dari (Impact + Urgency + Kesiapan) ÷ Effort agar fokus tim tidak terpecah.
                </p>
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
                      <th className="py-2.5 pr-3">Issue, Lokasi &amp; Sumber</th>
                      <th className="py-2.5 px-2">Prioritas</th>
                      <th className="py-2.5 px-2">PIC &amp; Ritme</th>
                      <th className="py-2.5 px-2">Checklist vs Hasil Bisnis</th>
                      <th className="py-2.5 pl-2">Tenggat &amp; Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {issuePagination.rows.map((issue) => {
                      const prog = computeIssueProgress(state, issue.id);
                      const owner = findUser(state.users, issue.owner);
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
                            <PriorityBadge issue={issue} showScore scoreValue={computeIssueScore(issue)} />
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

          {/* Per-PIC Accountability & Open/Closed Checklists */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Users className="h-4 w-4 text-teal-700" />
                  Monitoring Progres &amp; Checklist per PIC
                </h2>
                <p className="text-xs text-slate-500">
                  Klik nama PIC untuk melihat detail checklist apa saja yang masih terbuka vs sudah close.
                </p>
              </div>
              <button
                onClick={() => onNavigate('pic-checklists')}
                className="text-xs font-semibold text-teal-700 hover:underline"
              >
                Buka Workspace PIC →
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 pr-3">Nama PIC &amp; Site</th>
                    <th className="py-2.5 px-2">Action Aktif</th>
                    <th className="py-2.5 px-2">Checklist Belum Close</th>
                    <th className="py-2.5 px-2">Checklist Sudah Close</th>
                    <th className="py-2.5 px-2">Terlambat / Blocked</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {picSummaries
                    .filter((s) => s.totalActions > 0 || s.ownedIssuesCount > 0 || s.user.role !== 'Analyst')
                    .map((s) => (
                      <tr key={s.user.id} className="hover:bg-slate-50 transition">
                        <td className="py-3 pr-3">
                          <button
                            onClick={() => onSelectPicTasks(s.user.id)}
                            className="font-bold text-slate-900 hover:text-teal-700 hover:underline inline-flex items-center gap-2"
                          >
                            {s.user.name}
                            <RoleBadge role={s.user.role} />
                          </button>
                          <div className="text-[11px] text-slate-500">{s.user.site}</div>
                        </td>
                        <td className="py-3 px-2 font-semibold text-slate-800">
                          {s.activeActionsCount} aktif
                          {s.highImpactCount > 0 && (
                            <span className="ml-1.5 text-[11px] text-emerald-700 font-medium">
                              ({s.highImpactCount} dampak besar)
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-2">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-bold ${
                              s.openChecks > 0 ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {s.openChecks} belum
                          </span>
                        </td>
                        <td className="py-3 px-2">
                          <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 font-bold text-emerald-700">
                            {s.closedChecks} close
                          </span>
                        </td>
                        <td className="py-3 px-2">
                          {s.overdueCount > 0 || s.blockedCount > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {s.overdueCount > 0 && (
                                <span className="rounded bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-800">
                                  {s.overdueCount} terlambat
                                </span>
                              )}
                              {s.blockedCount > 0 && (
                                <span className="rounded bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                                  {s.blockedCount} blocked
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-emerald-700 font-medium">Terkendali</span>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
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
                  <p className="text-[11px] text-slate-600">Mencegah lupa follow-up di tim kecil</p>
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

          {/* Operational Mapping Summary: Data/Tools vs Operational Interviews */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">Peta Sumber Temuan Issue</h2>
            <p className="text-xs text-slate-500 mt-0.5 mb-4">
              Kombinasi pemanfaatan data/tools eksisting &amp; interview operasional (SPV, TL, Agent)
            </p>
            <div className="space-y-3">
              {[
                { key: 'data_tools', label: 'Data & Tools (OBC/PTP/Payment/Mobile)' },
                { key: 'interview_spv', label: 'Hasil Interview SPV' },
                { key: 'interview_tl', label: 'Hasil Interview Team Leader (TL)' },
                { key: 'interview_agent', label: 'Hasil Interview Agent' },
                { key: 'audit_qc', label: 'Observasi Briefing & QC' },
              ].map((row) => {
                const count = state.issues.filter((i) => i.sourceType === row.key).length;
                const pct = state.issues.length ? Math.round((count / state.issues.length) * 100) : 0;
                return (
                  <div key={row.key}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-slate-700 font-medium">{row.label}</span>
                      <span className="font-bold text-slate-900">
                        {count} issue <span className="text-slate-400 font-normal">({pct}%)</span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full rounded-full bg-teal-600" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
