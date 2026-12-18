import React, { useEffect, useMemo, useRef, useState } from 'react';
import { findKpi, formatKpiNumber, formatPulledAt, kpiValue, liveVsTarget, scopeLabel } from '@/lib/domain/kpiLive';
import { ExtensionPanel } from '@/features/pic-tasks/PicTaskCard';
import EvidenceAttachments from '@/features/evaluation/EvidenceAttachments';
import { canAddEvidence, canDeleteEvidence, getEvaluationAttachments } from '@/lib/domain/attachments';
import {
  AlertCircle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  ClipboardList,
  Edit3,
  History,
  Lock,
  MapPin,
  MessageSquare,
  Link2,
  PlayCircle,
  Plus,
  RotateCcw,
  Trash2,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import {
  EFFORT_LEVELS,
  IMPACT_LEVELS,
  ISSUE_SCORE_SCALES,
  canApproveClose,
  canEditAction,
  canManageIssue,
  computeIssueProgress,
  dayDiff,
  findUser,
  formatDateID,
  formatDateTimeID,
  getClosingErrors,
  getIssueActions,
  getIssueEvaluations,
  hasNumber,
  isTargetMet,
  issueAgeDays,
  SOURCE_TYPES,
} from '@/lib/domain/opsEngine';
import {
  ActionStatusBadge,
  CadenceBadge,
  DueBadge,
  IssueStatusBadge,
  PriorityBadge,
  QuadrantBadge,
  RoleBadge,
  SourceBadge,
} from '@/components/ui/Badge';

function logKind(text) {
  const t = String(text || '').toLowerCase();
  if (/checklist/.test(t)) return 'checklist';
  if (/evaluasi/.test(t)) return 'evaluasi';
  if (/close|ditutup|dikembalikan|dibuka kembali|verifikasi/.test(t)) return 'close';
  return 'lainnya';
}
const LOG_FILTERS = [['all', 'Semua'], ['checklist', 'Checklist'], ['evaluasi', 'Evaluasi'], ['close', 'Close'], ['lainnya', 'Lainnya']];

function TrendChart({ issue, evaluations }) {
  const points = [
    ...(hasNumber(issue.baseline) ? [{ label: 'Baseline', value: Number(issue.baseline) }] : []),
    ...evaluations.filter((ev) => hasNumber(ev.actual)).map((ev, i) => ({ label: `Evaluasi #${i + 1}`, value: Number(ev.actual) })),
  ];
  if (!points.length) return null;
  const target = Number(issue.target);
  const values = [...points.map((p) => p.value), target].filter(Number.isFinite);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const W = 560;
  const H = 150;
  const L = 44;
  const R = 22;
  const T = 16;
  const B = 28;
  const x = (i) => L + (points.length === 1 ? 0 : (i / (points.length - 1)) * (W - L - R));
  const y = (v) => T + (1 - (v - min) / span) * (H - T - B);
  const path = points.map((pt, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(pt.value).toFixed(1)}`).join(' ');
  const summary = `Tren ${issue.metric || 'indikator'}: ${points.map((pt) => `${pt.label} ${pt.value}`).join(', ')}; target ${target} ${issue.unit}.`;
  return (
    <figure className="mb-4 rounded-lg border border-slate-200 bg-white p-3">
      <svg role="img" aria-label={summary} viewBox={`0 0 ${W} ${H}`} className="h-auto w-full">
        <line x1={L} x2={W - R} y1={y(target)} y2={y(target)} stroke="#10b981" strokeWidth="1.5" strokeDasharray="5 4" />
        <text x={W - R} y={y(target) - 5} textAnchor="end" fontSize="10" fill="#047857" fontWeight="700">Target {target} {issue.unit}</text>
        <path d={path} fill="none" stroke="#4f46e5" strokeWidth="2.2" strokeLinejoin="round" />
        {points.map((pt, i) => (
          <g key={pt.label}>
            <circle cx={x(i)} cy={y(pt.value)} r="4" fill="#4f46e5" stroke="#fff" strokeWidth="1.5" />
            <text x={x(i)} y={y(pt.value) - 8} textAnchor="middle" fontSize="10" fontWeight="700" fill="#1e1b4b">{pt.value}</text>
            <text x={x(i)} y={H - 8} textAnchor="middle" fontSize="9" fill="#64748b">{pt.label === 'Baseline' ? 'Baseline' : pt.label.replace('Evaluasi ', '')}</text>
          </g>
        ))}
      </svg>
    </figure>
  );
}

export default function IssueDetailView({
  state,
  issueId,
  kpi = null,
  actor,
  today,
  backLabel = 'Daftar Issue',
  onBack,
  onEditIssue,
  onNewAction,
  onEditAction,
  onToggleChecklist,
  onAddChecklistItem,
  onEvaluate,
  onDecision,
  onUploadEvidence,
  onDeleteAttachment,
  onQuickStatus,
  onExtendDecide,
  onExtendRequest,
  sequence = null,
  onNavigateIssue,
  onAddNote,
  onDeleteNote,
}) {
  const [newCheckInputs, setNewCheckInputs] = useState({});
  const [checklistTab, setChecklistTab] = useState('all'); // 'all' | 'open' | 'closed'
  const [logFilter, setLogFilter] = useState('all');
  const [noteText, setNoteText] = useState('');
  const [stuck, setStuck] = useState(false);
  const [barTop, setBarTop] = useState(0);
  const headerRef = useRef(null);

  // The tab bar sticks just below the app's own top bar; show the issue title in it once the header scrolls away.
  useEffect(() => {
    const measure = () => setBarTop(document.querySelector('.ops-topbar')?.offsetHeight || 0);
    measure();
    window.addEventListener('resize', measure);
    let observer;
    if (typeof IntersectionObserver !== 'undefined' && headerRef.current) {
      observer = new IntersectionObserver(([entry]) => setStuck(!entry.isIntersecting), { rootMargin: `-${(document.querySelector('.ops-topbar')?.offsetHeight || 0) + 8}px 0px 0px 0px` });
      observer.observe(headerRef.current);
    }
    return () => { window.removeEventListener('resize', measure); observer?.disconnect(); };
  }, []);

  const issue = state.issues.find((i) => i.id === issueId);
  if (!issue) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
        <p className="text-sm text-slate-600">Issue tidak ditemukan.</p>
        <button onClick={onBack} className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white">
          ← Kembali ke Daftar Issue
        </button>
      </div>
    );
  }

  const rank = (a) => (a.status === 'done' ? 3 : a.status === 'blocked' ? 0 : a.due < today ? 1 : 2);
  const actions = getIssueActions(state, issue.id).slice().sort((a, b) => rank(a) - rank(b) || a.due.localeCompare(b.due) || a.id.localeCompare(b.id));
  const evaluations = getIssueEvaluations(state, issue.id);
  const chronologicalEvals = evaluations.slice().reverse();
  const prog = computeIssueProgress(state, issue.id);
  const manage = canManageIssue(issue, actor);
  const locked = ['review', 'closed'].includes(issue.status);
  const closingErrors = getClosingErrors(state, issue.id);
  const owner = findUser(state.users, issue.owner);
  const evidenceAllowed = Boolean(onUploadEvidence) && canAddEvidence(state, issue, actor, manage);
  const reviewer = findUser(state.users, issue.reviewer);
  const issueLogs = state.logs
    .filter((l) => l.issue === issue.id)
    .slice()
    .sort((a, b) => b.at.localeCompare(a.at));

  const open = issue.status !== 'closed';
  const lateActions = actions.filter((a) => a.status !== 'done' && a.due < today).length;
  const blockedActions = actions.filter((a) => a.status === 'blocked').length;
  const pendingExtensions = actions.filter((a) => a.extension).length;
  const evalGap = dayDiff(issue.nextReview, today);
  const attention = [
    open && lateActions > 0 && { tone: 'rose', text: `${lateActions} action melewati tenggat` },
    open && blockedActions > 0 && { tone: 'rose', text: `${blockedActions} action terhambat` },
    pendingExtensions > 0 && { tone: 'sky', text: `${pendingExtensions} perpanjangan menunggu keputusan` },
    open && issue.status !== 'review' && evalGap <= 0 && { tone: 'amber', text: evalGap === 0 ? 'Evaluasi dijadwalkan hari ini' : `Evaluasi terlambat ${-evalGap} hari` },
    open && actions.length === 0 && { tone: 'amber', text: 'Belum ada action' },
  ].filter(Boolean);
  const attentionTone = { rose: 'border-rose-200 bg-rose-50 text-rose-800', amber: 'border-amber-200 bg-amber-50 text-amber-900', sky: 'border-sky-200 bg-sky-50 text-sky-800' };
  const goTo = (id) => document.getElementById(id)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });

  const notes = (state.notes || []).filter((n) => n.issue === issue.id).slice().sort((a, b) => b.at.localeCompare(a.at));
  const involved = manage || actor.role === 'Analyst' || issue.reviewer === actor.id || actions.some((a) => a.pic === actor.id);
  const canNote = Boolean(onAddNote) && involved && issue.status !== 'closed';
  const visibleLogs = logFilter === 'all' ? issueLogs : issueLogs.filter((log) => logKind(log.text) === logFilter);
  const related = useMemo(() => state.issues
    .filter((other) => other.id !== issue.id && other.status !== 'closed')
    .map((other) => ({ other, reasons: [other.location === issue.location && 'Lokasi sama', other.rootCause && other.rootCause === issue.rootCause && 'Akar masalah sama'].filter(Boolean) }))
    .filter((entry) => entry.reasons.length)
    .sort((a, b) => b.reasons.length - a.reasons.length || a.other.id.localeCompare(b.other.id))
    .slice(0, 5), [state.issues, issue.id, issue.location, issue.rootCause]);
  const seqIndex = sequence ? sequence.indexOf(issue.id) : -1;
  const prevId = seqIndex > 0 ? sequence[seqIndex - 1] : null;
  const nextId = seqIndex >= 0 && seqIndex < sequence.length - 1 ? sequence[seqIndex + 1] : null;
  const sectionFor = (message) => (/action|checklist/i.test(message) ? 'sec-action' : /evaluasi|aktual|target|bukti/i.test(message) ? 'sec-evaluasi' : 'sec-bukti');
  const age = issueAgeDays(issue, today);

  const handleQuickAddCheck = (e, actionId) => {
    e.preventDefault();
    const text = (newCheckInputs[actionId] || '').trim();
    if (!text) return;
    onAddChecklistItem(actionId, text);
    setNewCheckInputs((prev) => ({ ...prev, [actionId]: '' }));
  };

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Title Header */}
      <div ref={headerRef} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-teal-700"
          >
            <ArrowLeft className="h-4 w-4" /> Kembali ke {backLabel}
          </button>
          {sequence && seqIndex >= 0 && (
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 no-print" aria-label="Navigasi antar issue">
              <button type="button" disabled={!prevId} onClick={() => onNavigateIssue(prevId)} aria-label="Issue sebelumnya" className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
              <span>{seqIndex + 1} dari {sequence.length}</span>
              <button type="button" disabled={!nextId} onClick={() => onNavigateIssue(nextId)} aria-label="Issue berikutnya" className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
            </div>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">{issue.id}</span>
          <PriorityBadge issue={issue} />
          <IssueStatusBadge status={issue.status} />
          <SourceBadge sourceType={issue.sourceType} />
          <CadenceBadge cadence={issue.cadence} />
        </div>

        <h1 className="mt-2.5 text-xl sm:text-2xl font-bold text-slate-900">{issue.title}</h1>

        <div role="status" aria-label="Perlu perhatian" className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          {attention.length ? attention.map((item) => <span key={item.text} className={`rounded-full border px-3 py-1 font-semibold ${attentionTone[item.tone]}`}>{item.text}</span>) : <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-semibold text-emerald-800">Tidak ada yang mendesak</span>}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1 font-medium text-slate-800">
            <MapPin className="h-3.5 w-3.5 text-teal-600" /> {issue.location}
          </span>
          <span>
            Kategori: <strong className="text-slate-800">{issue.category}</strong>
          </span>
          <span>
            Akar Masalah: <strong className="text-slate-800">{issue.rootCause || '—'}</strong>
          </span>
          <span>
            Sumber Detail: <strong className="text-slate-800">{issue.sourceDetail || '—'}</strong>
          </span>
        </div>
        <p className="mt-2 text-[11px] text-slate-500">
          {issue.createdAt ? `Dicatat ${formatDateID(issue.createdAt.slice(0, 10))}${age !== null && issue.status !== 'closed' ? ` · umur ${age} hari` : ''} · ` : ''}Diperbarui {formatDateTimeID(issue.updatedAt)}
        </p>
      </div>

      <div className="sticky z-10 rounded-xl border border-slate-200 bg-white/95 px-3 py-2 shadow-sm backdrop-blur no-print" style={{ top: barTop + 8 }}>
        <div className="flex flex-wrap items-center gap-2">
          {stuck && <span className="mr-1 max-w-[30ch] truncate text-xs font-bold text-slate-900" title={issue.title}>{issue.id} · {issue.title}</span>}
          <nav aria-label="Bagian halaman" className="flex flex-wrap gap-1.5 text-xs font-semibold">
            {[['sec-bukti', 'Bukti & target'], ['sec-action', `Action (${actions.length})`], ['sec-evaluasi', `Evaluasi (${evaluations.length})`], ['sec-tutup', 'Close'], ['sec-catatan', `Catatan (${notes.length})`], ['sec-riwayat', `Riwayat (${issueLogs.length})`]].map(([id, label]) => (
              <button key={id} type="button" onClick={() => goTo(id)} className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-slate-600 hover:border-teal-400 hover:text-teal-800">{label}</button>
            ))}
          </nav>
          {manage && !locked && (
            <div className="ml-auto flex flex-wrap gap-2">
              <button onClick={() => onEditIssue(issue.id)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Edit3 className="h-3.5 w-3.5" /> Ubah Pemetaan Issue</button>
              <button onClick={() => onNewAction(issue.id)} className="inline-flex items-center gap-1.5 rounded-lg border border-teal-600 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"><Plus className="h-3.5 w-3.5" /> Tambah Action &amp; PIC</button>
              <button onClick={() => onEvaluate(issue.id)} className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"><TrendingUp className="h-3.5 w-3.5" /> Catat Evaluasi Hasil</button>
            </div>
          )}
        </div>
      </div>

      {/* Main 2-Column Content */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 xl:grid-rows-[auto_1fr]">
        {/* Right 4 Columns: Governance, Accountability & Audit Trail */}
        <div className="order-1 space-y-6 xl:order-none xl:col-span-4 xl:col-start-9 xl:row-start-1">
          {/* Accountability Card */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 text-xs">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ClipboardList className="h-4 w-4 text-teal-700" />
              Akuntabilitas &amp; Jadwal
            </h2>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-200">
                <span className="text-[10px] uppercase font-semibold text-slate-500">Pemilik Issue</span>
                <div className="mt-0.5 font-bold text-slate-900">{owner.name}</div>
                <div className="text-[11px] text-slate-500">{owner.role}</div>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5 border border-slate-200">
                <span className="text-[10px] uppercase font-semibold text-slate-500">Pemeriksa Close</span>
                <div className="mt-0.5 font-bold text-slate-900">{reviewer.name}</div>
                <div className="text-[11px] text-slate-500">{reviewer.role}</div>
              </div>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Tenggat Target Issue</span>
              <DueBadge dateStr={issue.due} done={issue.status === 'closed'} today={today} />
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Evaluasi Berikutnya</span>
              <div className="flex items-center gap-1.5">
                <CadenceBadge cadence={issue.cadence} />
                <DueBadge dateStr={issue.nextReview} done={issue.status === 'closed'} today={today} />
              </div>
            </div>
            <div className="pt-1">
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-slate-500"><span>Penilaian prioritas</span><PriorityBadge issue={issue} /></div>
              <dl className="grid grid-cols-2 gap-2">
                {['impact', 'urgency', 'readiness', 'effort'].map((key) => (
                  <div key={key} className="rounded-lg border border-slate-200 bg-slate-50 p-2" title={issue[key] ? ISSUE_SCORE_SCALES[key].levels[issue[key] - 1] || '' : 'Belum dinilai'}>
                    <dt className="text-[10px] font-semibold text-slate-500">{ISSUE_SCORE_SCALES[key].label}</dt>
                    <dd className="mt-0.5 text-[11px] font-bold text-slate-800">{issue[key] ? `${issue[key]} · ${ISSUE_SCORE_SCALES[key].levels[issue[key] - 1] || '—'}` : <span className="font-medium text-slate-400">Belum dinilai</span>}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>

          {/* Closing Control Gate */}
          <section id="sec-tutup" className="scroll-mt-28 rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-700" />
              Kontrol Verifikasi Penutupan (Close)
            </h2>

            {issue.status === 'closed' ? (
              <div className="space-y-3">
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-950">
                  <div className="font-bold flex items-center gap-1.5 text-emerald-800">
                    <CheckCircle2 className="h-4 w-4" /> Issue Resmi Ditutup (Closed)
                  </div>
                  <p className="mt-1 text-emerald-900">
                    Disetujui oleh <strong>{findUser(state.users, issue.closure?.approvedBy).name}</strong> pada{' '}
                    {formatDateTimeID(issue.closure?.approvedAt)}.
                  </p>
                  <p className="mt-1.5 italic bg-white/70 rounded p-2 border border-emerald-200">
                    "{issue.closure?.note}"
                  </p>
                </div>
                {manage && (
                  <button
                    onClick={() => onDecision(issue.id, 'reopen')}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 no-print"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Buka Kembali Issue (Reopen)
                  </button>
                )}
              </div>
            ) : issue.status === 'review' ? (
              <div className="space-y-3 text-xs">
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-950">
                  <div className="font-bold flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5" /> Menunggu Verifikasi Pemeriksa
                  </div>
                  <p className="mt-1">
                    Diajukan close oleh <strong>{findUser(state.users, issue.closure?.requestedBy).name}</strong>.
                    Checklist dikunci selama proses verifikasi.
                  </p>
                </div>

                {canApproveClose(issue, actor) && issue.closure?.requestedBy !== actor.id ? (
                  <div className="flex gap-2 no-print">
                    <button
                      onClick={() => onDecision(issue.id, 'approve')}
                      className="flex-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      Setujui Close
                    </button>
                    <button
                      onClick={() => onDecision(issue.id, 'reject')}
                      className="flex-1 rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      Kembalikan
                    </button>
                  </div>
                ) : (
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-[11px] text-slate-600">
                    Pemeriksa yang berwenang menyetujui adalah <strong>{reviewer.name}</strong> atau{' '}
                    <strong>OM / Admin</strong>, dan bukan orang yang mengajukan close. Minta salah
                    satu dari mereka login dan membuka issue ini untuk menyetujui atau mengembalikan.
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                {closingErrors.length > 0 ? (
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 space-y-1.5">
                    <div className="font-semibold text-slate-700">Syarat sebelum dapat mengajukan Close:</div>
                    <ul className="list-disc pl-4 space-y-1 text-slate-600">
                      {closingErrors.map((err, i) => (
                        <li key={i}>{err} <button type="button" onClick={() => goTo(sectionFor(err))} className="font-semibold text-teal-700 hover:underline no-print">Lihat →</button></li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-emerald-900">
                    Seluruh checklist selesai &amp; target evaluasi telah tercapai! Klik tombol di bawah untuk
                    mengajukan verifikasi close.
                  </div>
                )}
                {manage && (
                  <button
                    onClick={() => onEvaluate(issue.id)}
                    className="w-full rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 no-print"
                  >
                    Catat Evaluasi / Ajukan Close
                  </button>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Left 8 Columns */}
        <div className="order-2 space-y-6 xl:order-none xl:col-span-8 xl:col-start-1 xl:row-span-2 xl:row-start-1">
          {/* Evidence & Business Target Card */}
          <section id="sec-bukti" className="scroll-mt-28 rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                1. Bukti Masalah &amp; Indikator Keberhasilan
              </h2>
              <p className="mt-2 text-sm text-slate-700 leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                {issue.evidence}
              </p>
            </div>

            {issue.kpiKey && (() => {
              const k = findKpi(kpi, issue.kpiKey);
              const live = kpiValue(kpi, issue.kpiKey, issue.kpiScope);
              const pos = liveVsTarget(issue, live?.value);
              return (
                <div className="rounded-lg border border-teal-200 bg-teal-50 p-3.5 text-xs text-teal-900">
                  <span className="text-[11px] font-semibold uppercase text-teal-700">Data sistem (live)</span>
                  <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="text-xl font-extrabold text-teal-950">{live ? formatKpiNumber(live.value, k?.unit) : '—'}</span>
                    <span>
                      {k?.label || issue.kpiKey} · {scopeLabel(issue.kpiScope)}
                      {live && <> · periode {live.period} · ditarik {formatPulledAt(live.pulledAt)}</>}
                    </span>
                    {pos ? (
                      <span className={`font-bold ${pos.met ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {pos.met ? '✅ Sudah memenuhi target' : `Selisih ${Math.abs(pos.gap).toLocaleString('id-ID')} dari target`}
                      </span>
                    ) : (
                      live && <span className="font-semibold text-slate-500">Belum ada target angka</span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-teal-800">
                    Angka live berubah tiap penarikan. Yang dihitung untuk close tetap angka yang dicatat saat evaluasi.
                  </p>
                </div>
              );
            })()}

            {!prog.measurable && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600">
                <span className="text-[11px] font-semibold uppercase text-slate-500">Indikator Hasil Terukur</span>
                <div className="mt-1 text-sm font-bold text-slate-800">
                  {issue.metric ? `${issue.metric} — tanpa target angka` : 'Tidak memakai target angka'}
                </div>
                <p className="mt-0.5">Close dinilai dari penyelesaian action &amp; checklist serta bukti evaluasi terakhir.</p>
              </div>
            )}

            {prog.measurable && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <span className="text-[11px] font-semibold uppercase text-slate-500">Baseline Awal</span>
                <div className="mt-1 text-2xl font-extrabold text-slate-900">
                  {hasNumber(issue.baseline) ? issue.baseline : '—'} <span className="text-sm font-semibold text-slate-500">{issue.unit}</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">{issue.metric}</div>
              </div>

              <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-3.5">
                <span className="text-[11px] font-semibold uppercase text-indigo-700">Aktual Evaluasi Terbaru</span>
                <div className="mt-1 text-2xl font-extrabold text-indigo-950">
                  {prog.latestEval && hasNumber(prog.latestEval.actual) ? (
                    <>
                      {prog.latestEval.actual}{' '}
                      <span className="text-sm font-semibold text-indigo-700">{issue.unit}</span>
                    </>
                  ) : (
                    <span className="text-base font-bold text-slate-400">Belum diukur</span>
                  )}
                </div>
                <div className="text-[11px] text-indigo-700 mt-0.5">
                  {prog.latestEval
                    ? prog.targetMet
                      ? '✅ Target terukur tercapai'
                      : `Progres dampak ${prog.outcomePct}% menuju target`
                    : 'Catat evaluasi untuk mengukur dampak'}
                </div>
              </div>

              <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3.5">
                <span className="text-[11px] font-semibold uppercase text-emerald-800">
                  Target ({issue.direction === 'up' ? 'Minimal ≥' : 'Maksimal ≤'})
                </span>
                <div className="mt-1 text-2xl font-extrabold text-emerald-900">
                  {issue.target} <span className="text-sm font-semibold text-emerald-700">{issue.unit}</span>
                </div>
                <div className="text-[11px] text-emerald-700 mt-0.5">Ukuran hasil bisnis</div>
              </div>
            </div>
            )}

            <div className="rounded-lg border border-slate-200 p-3.5 text-xs space-y-2">
              <div>
                <strong className="text-slate-800">Syarat Close Wajib:</strong>{' '}
                <span className="text-slate-700">{issue.closeCriteria}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-1">
                    <span>Kemajuan Checklist Aktivitas ({prog.doneChecks}/{prog.totalChecks})</span>
                    <span>{prog.checklistPct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div className="h-full bg-teal-600 rounded-full" style={{ width: `${prog.checklistPct}%` }} />
                  </div>
                </div>
                {prog.measurable && (
                <div>
                  <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-1">
                    <span>Pencapaian Dampak Indikator Bisnis</span>
                    <span>{prog.outcomePct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${prog.targetMet ? 'bg-emerald-500' : 'bg-indigo-500'}`}
                      style={{ width: `${prog.outcomePct}%` }}
                    />
                  </div>
                </div>
                )}
              </div>
            </div>
          </section>

          {/* Actions & PIC Open/Closed Checklists */}
          <section id="sec-action" className="scroll-mt-28 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                  2. Action Improvement &amp; Checklist per PIC ({actions.length} Action)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Setiap PIC tahu persis checklist mana yang belum selesai vs sudah close.
                </p>
              </div>
              <div className="flex items-center gap-1.5 no-print">
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold">
                  {[
                    ['all', `Semua checklist (${prog.totalChecks})`],
                    ['open', `Belum dicentang (${prog.openChecks})`],
                    ['closed', `Sudah dicentang (${prog.doneChecks})`],
                  ].map(([k, label]) => (
                    <button
                      key={k}
                      onClick={() => setChecklistTab(k)}
                      className={`rounded-md px-2.5 py-1 transition ${
                        checklistTab === k ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {manage && !locked && (
                  <button
                    onClick={() => onNewAction(issue.id)}
                    title="Membuat action BARU yang terpisah. Untuk mengubah action yang sudah ada, pakai tombol Update Action pada kartunya."
                    className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                  >
                    <Plus className="h-3.5 w-3.5" /> Action Baru
                  </button>
                )}
              </div>
            </div>

            {actions.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
                Belum ada action improvement untuk issue ini. Tambahkan action beserta PIC, estimasi dampak, dan
                checklist langkah kerja.
              </div>
            ) : (
              <div className="space-y-4">
                {actions.map((act) => {
                  const pic = findUser(state.users, act.pic);
                  const editable = canEditAction(issue, act, actor) && !locked;
                  const doneCount = act.checklist.filter((c) => c.done).length;
                  const openCount = act.checklist.length - doneCount;
                  const visibleChecks = act.checklist.filter((c) =>
                    checklistTab === 'open' ? !c.done : checklistTab === 'closed' ? c.done : true
                  );

                  return (
                    <div
                      key={act.id}
                      className={`rounded-xl border p-4 transition ${
                        act.status === 'blocked'
                          ? 'border-rose-300 bg-rose-50/30'
                          : act.status === 'done'
                            ? 'border-emerald-200 bg-emerald-50/20'
                            : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[11px] font-bold text-slate-500">{act.id}</span>
                            <QuadrantBadge action={act} />
                            <ActionStatusBadge status={act.status} />
                          </div>
                          <h3 className="text-sm font-bold text-slate-900">{act.title}</h3>
                          {act.expectedImpact && (
                            <p className="text-xs text-slate-600">
                              <strong className="text-slate-700">Target Dampak Action:</strong> {act.expectedImpact} (
                              {IMPACT_LEVELS[act.impactLevel]?.label || 'Dampak Sedang'} ·{' '}
                              {EFFORT_LEVELS[act.effortLevel]?.label || 'Usaha Sedang'})
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <DueBadge dateStr={act.due} done={act.status === 'done'} today={today} />
                          {editable && (
                            <button
                              onClick={() => onEditAction(issue.id, act.id)}
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 no-print"
                            >
                              Edit Action
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 border-y border-slate-100 py-2">
                        <span className="inline-flex items-center gap-1.5">
                          PIC Penanggung Jawab: <strong className="text-slate-900">{pic.name}</strong>
                          <RoleBadge role={pic.role} />
                        </span>
                        <span className="font-semibold">
                          <span className="text-amber-700">{openCount} belum</span> ·{' '}
                          <span className="text-emerald-700">{doneCount} close</span>
                        </span>
                      </div>
                      <div className="mt-2 flex items-center gap-2" aria-hidden="true">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-teal-600" style={{ width: `${act.checklist.length ? Math.round(doneCount / act.checklist.length * 100) : 0}%` }} /></div>
                        <span className="text-[11px] font-semibold text-slate-500">{act.checklist.length ? Math.round(doneCount / act.checklist.length * 100) : 0}%</span>
                      </div>

                      {/* Checklist List */}
                      <ul className="mt-3 divide-y divide-slate-100">
                        {visibleChecks.length === 0 ? (
                          <li className="py-2 text-xs text-slate-400 italic">
                            Tidak ada item pada tab filter checklist ini.
                          </li>
                        ) : (
                          visibleChecks.map((chk) => (
                            <li key={chk.id} className="py-2 flex items-start justify-between gap-3">
                              <label className="flex items-start gap-2.5 text-xs cursor-pointer flex-1">
                                <input
                                  type="checkbox"
                                  checked={chk.done}
                                  disabled={!editable}
                                  onChange={(e) => onToggleChecklist(act.id, chk.id, e.target.checked)}
                                  className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-teal-600"
                                />
                                <span className="min-w-0">
                                  <span className={chk.done ? 'line-through text-slate-400' : 'text-slate-800 font-medium'}>{chk.text}</span>
                                  {chk.done && (chk.doneAt || chk.note) && (
                                    <span className="mt-0.5 block text-[11px] text-slate-500">
                                      {chk.doneAt ? `${findUser(state.users, chk.doneBy)?.name || 'PIC'} · ${formatDateTimeID(chk.doneAt)}` : ''}
                                      {chk.note ? `${chk.doneAt ? ' · ' : ''}“${chk.note}”` : ''}
                                    </span>
                                  )}
                                </span>
                              </label>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                  chk.done ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                                }`}
                              >
                                {chk.done ? 'CLOSE' : 'TERBUKA'}
                              </span>
                            </li>
                          ))
                        )}
                      </ul>

                      {/* Inline Quick Add Checklist */}
                      {editable && (
                        <form
                          onSubmit={(e) => handleQuickAddCheck(e, act.id)}
                          className="mt-2.5 flex items-center gap-2 no-print"
                        >
                          <input
                            type="text"
                            value={newCheckInputs[act.id] || ''}
                            onChange={(e) =>
                              setNewCheckInputs((prev) => ({ ...prev, [act.id]: e.target.value }))
                            }
                            placeholder="+ Tambah langkah checklist baru untuk PIC ini..."
                            className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs focus:border-teal-600 focus:bg-white focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Tambah
                          </button>
                        </form>
                      )}

                      {editable && openCount === 0 && act.checklist.length > 0 && act.status !== 'done' && (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-2.5 text-xs text-emerald-900 no-print">
                          <span>
                            <strong>Semua checklist sudah dicentang.</strong> Langkah berikutnya: tandai action ini Selesai
                            {act.status === 'blocked' ? ' (catatan kendala akan dihapus)' : ''}.
                          </span>
                          {onQuickStatus && (
                            <button
                              type="button"
                              onClick={() => onQuickStatus(act.id, { status: 'done', nextStep: 'Action selesai; menunggu evaluasi hasil.' })}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Tandai Action Selesai
                            </button>
                          )}
                        </div>
                      )}

                      <div className="mt-3 no-print">
                        <ExtensionPanel task={{ action: act, issue, working: act.status !== 'done' && !locked }} actor={actor} today={today} editable={editable} onExtendRequest={onExtendRequest} onExtendDecide={locked ? undefined : onExtendDecide} />
                      </div>

                      {editable && onQuickStatus && (act.status === 'todo' || act.status === 'blocked') && (
                        <div className="mt-3 no-print">
                          <button type="button" onClick={() => onQuickStatus(act.id, { status: 'doing' })} className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50">
                            <PlayCircle className="h-3.5 w-3.5" /> {act.status === 'blocked' ? 'Kendala teratasi' : 'Mulai dikerjakan'}
                          </button>
                        </div>
                      )}

                      {act.blocker && (
                        <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-900 flex items-start gap-2">
                          <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                          <div>
                            <strong>Kendala / Blocker:</strong> {act.blocker}
                          </div>
                        </div>
                      )}

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span>
                          <strong className="text-slate-700">Langkah Berikutnya:</strong>{' '}
                          {act.nextStep || 'Belum dicatat'}
                        </span>
                        <span>Update terakhir: {formatDateTimeID(act.updatedAt)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Evaluation History & Metric Trend */}
          <section id="sec-evaluasi" className="scroll-mt-28 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                  3. Evaluasi Berkala &amp; Tren Perubahan Hasil ({evaluations.length} Siklus)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {prog.measurable
                    ? `Mencatat perkembangan indikator dari Baseline (${hasNumber(issue.baseline) ? `${issue.baseline} ${issue.unit || ''}`.trim() : '—'}) menuju Target (${`${issue.target} ${issue.unit || ''}`.trim()}).`
                    : 'Issue tanpa target terukur: evaluasi mencatat perkembangan, bukti hasil, dan keputusan tindak lanjut.'}
                </p>
              </div>
            </div>

            {prog.measurable && evaluations.length > 0 && <TrendChart issue={issue} evaluations={chronologicalEvals} />}

            {/* Visual Step Progression Strip */}
            {prog.measurable && chronologicalEvals.length > 0 && (
              <div className="mb-4 flex items-center gap-2 overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                <div className="rounded-md bg-white border border-slate-200 px-3 py-1.5 shrink-0">
                  <div className="text-[10px] text-slate-500 uppercase font-semibold">Baseline</div>
                  <div className="font-extrabold text-slate-800">
                    {hasNumber(issue.baseline) ? `${issue.baseline} ${issue.unit || ''}` : '—'}
                  </div>
                </div>
                {chronologicalEvals.map((ev, idx) => {
                  const met = isTargetMet(issue, ev);
                  return (
                    <React.Fragment key={ev.id}>
                      <span className="text-slate-400 font-bold">→</span>
                      <div
                        className={`rounded-md border px-3 py-1.5 shrink-0 ${
                          met ? 'bg-emerald-50 border-emerald-300' : 'bg-indigo-50 border-indigo-200'
                        }`}
                      >
                        <div className="text-[10px] uppercase font-semibold text-slate-600">
                          Evaluasi #{idx + 1} ({formatDateID(ev.createdAt.slice(0, 10))})
                        </div>
                        <div className={`font-extrabold ${met ? 'text-emerald-800' : 'text-indigo-900'}`}>
                          {hasNumber(ev.actual) ? `${ev.actual} ${issue.unit || ''}` : '—'} {met ? '✅' : ''}
                        </div>
                      </div>
                    </React.Fragment>
                  );
                })}
                <span className="text-slate-400 font-bold">→</span>
                <div className="rounded-md bg-emerald-100/70 border border-emerald-300 px-3 py-1.5 shrink-0">
                  <div className="text-[10px] text-emerald-800 uppercase font-semibold">Target</div>
                  <div className="font-extrabold text-emerald-950">
                    {issue.direction === 'up' ? '≥' : '≤'} {issue.target} {issue.unit}
                  </div>
                </div>
              </div>
            )}

            {evaluations.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
                Belum ada evaluasi tercatat. Lakukan evaluasi sesuai ritme <CadenceBadge cadence={issue.cadence} /> untuk
                memastikan action benar-benar berdampak.
              </div>
            ) : (
              <div className="space-y-3">
                {evaluations.map((ev, evIndex) => {
                  const met = isTargetMet(issue, ev);
                  const evActor = findUser(state.users, ev.actor);
                  return (
                    <div
                      key={ev.id}
                      className={`rounded-lg border-l-4 border p-4 ${
                        met
                          ? 'border-l-emerald-500 border-emerald-200 bg-emerald-50/30'
                          : 'border-l-indigo-500 border-slate-200 bg-slate-50/60'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {hasNumber(ev.actual) ? `Aktual: ${ev.actual} ${issue.unit || ''}` : `Evaluasi #${evaluations.length - evIndex}`}{' '}
                          {prog.measurable && (
                            <span className={met ? 'text-emerald-700' : 'text-amber-700'}>
                              ({met ? 'Target Tercapai' : 'Belum Mencapai Target'})
                            </span>
                          )}
                        </span>
                        {ev.actualSource && (
                          <span className="w-full text-[11px] font-semibold text-teal-700">🔗 {ev.actualSource}</span>
                        )}
                        <span className="rounded-full bg-white border border-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                          Keputusan:{' '}
                          {ev.decision === 'request'
                            ? 'Ajukan Close'
                            : ev.decision === 'change'
                              ? 'Revisi / Tambah Action'
                              : 'Lanjutkan Action'}
                        </span>
                      </div>
                      <p className="mt-2 text-xs text-slate-700 leading-relaxed">{ev.observation}</p>
                      <p className="mt-1.5 text-xs text-slate-600">
                        <strong>Bukti Pengukuran:</strong> {ev.evidence}
                      </p>
                      <EvidenceAttachments
                        attachments={getEvaluationAttachments(state, ev.id)}
                        users={state.users}
                        canAdd={evidenceAllowed && evIndex === 0}
                        canDeleteItem={(att) => Boolean(onDeleteAttachment) && canDeleteEvidence(issue, att, actor, manage)}
                        onUpload={(files) => onUploadEvidence(issue.id, ev.id, files)}
                        onDelete={(attId) => onDeleteAttachment(attId)}
                      />
                      <div className="mt-2 text-[11px] text-slate-500 flex flex-wrap justify-between gap-2">
                        <span>
                          Dievaluasi oleh <strong>{evActor.name}</strong> pada {formatDateTimeID(ev.createdAt)}
                        </span>
                        <span>Review berikutnya: {formatDateID(ev.nextReview)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        <div className="order-3 space-y-6 xl:order-none xl:col-span-4 xl:col-start-9 xl:row-start-2">
          <section id="sec-catatan" className="scroll-mt-28 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900"><MessageSquare className="h-4 w-4 text-indigo-600" /> Catatan &amp; Diskusi ({notes.length})</h2>
            {canNote && (
              <form className="mb-3 space-y-2 no-print" onSubmit={async (e) => { e.preventDefault(); const text = noteText.trim(); if (!text) return; const ok = await onAddNote(issue.id, text); if (ok) setNoteText(''); }}>
                <textarea aria-label="Tulis catatan" value={noteText} onChange={(e) => setNoteText(e.target.value)} maxLength={1000} rows={2} placeholder="Tulis catatan untuk tim, misal: sudah telepon HR, menunggu Senin." className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                <div className="flex items-center justify-between text-[11px] text-slate-500"><span>{noteText.length}/1000</span><button type="submit" disabled={!noteText.trim()} className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">Kirim catatan</button></div>
              </form>
            )}
            {!canNote && issue.status === 'closed' && <p className="mb-2 text-[11px] text-slate-500">Issue Closed adalah arsip. Buka kembali issue untuk menambah catatan.</p>}
            {notes.length === 0 ? <p className="text-xs text-slate-400">Belum ada catatan.</p> : (
              <ul className="max-h-80 space-y-3 overflow-y-auto pr-1">
                {notes.map((note) => (
                  <li key={note.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                    <div className="flex items-start justify-between gap-2 text-[11px] text-slate-500">
                      <span><strong className="text-slate-700">{findUser(state.users, note.actor)?.name || 'Pengguna'}</strong> · {formatDateTimeID(note.at)}</span>
                      {onDeleteNote && issue.status !== 'closed' && (note.actor === actor.id || manage) && <button type="button" aria-label="Hapus catatan" onClick={() => onDeleteNote(note.id)} className="text-slate-400 hover:text-rose-700 no-print"><Trash2 className="h-3.5 w-3.5" /></button>}
                    </div>
                    <p className="mt-1 whitespace-pre-wrap leading-relaxed text-slate-800">{note.text}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {related.length > 0 && (
            <section aria-label="Issue terkait" className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900"><Link2 className="h-4 w-4 text-slate-600" /> Issue terkait</h2>
              <ul className="space-y-2">
                {related.map(({ other, reasons }) => (
                  <li key={other.id}>
                    <button type="button" onClick={() => onNavigateIssue ? onNavigateIssue(other.id) : null} className="w-full rounded-lg border border-slate-200 p-2.5 text-left text-xs hover:border-teal-300">
                      <span className="flex flex-wrap items-center gap-1.5"><span className="font-mono text-[11px] text-slate-500">{other.id}</span><IssueStatusBadge status={other.status} />{reasons.map((reason) => <span key={reason} className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">{reason}</span>)}</span>
                      <span className="mt-1 block font-semibold text-slate-800">{other.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Complete Documentation / Audit Log */}
          <section id="sec-riwayat" className="scroll-mt-28 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
              <History className="h-4 w-4 text-slate-600" />
              Jejak Dokumentasi &amp; Riwayat ({issueLogs.length})
            </h2>
            <div role="group" aria-label="Filter riwayat" className="mb-3 flex flex-wrap gap-1.5 no-print">
              {LOG_FILTERS.map(([key, label]) => <button key={key} type="button" aria-pressed={logFilter === key} onClick={() => setLogFilter(key)} className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${logFilter === key ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>{label}</button>)}
            </div>
            {visibleLogs.length === 0 ? (
              <p className="text-xs text-slate-400">Belum ada riwayat perubahan.</p>
            ) : (
              <div className="relative border-l-2 border-slate-200 ml-2 pl-4 space-y-3.5 max-h-96 overflow-y-auto pr-1">
                {visibleLogs.map((log) => (
                  <div key={log.id} className="relative text-xs">
                    <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-teal-600 ring-4 ring-white" />
                    <div className="text-[11px] text-slate-500">
                      {formatDateTimeID(log.at)} ·{' '}
                      <strong className="text-slate-700">{findUser(state.users, log.actor).name}</strong>
                    </div>
                    <p className="mt-0.5 text-slate-800 leading-snug">{log.text}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
