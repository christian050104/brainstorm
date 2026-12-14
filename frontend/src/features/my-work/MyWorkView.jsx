import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  ListChecks,
  OctagonAlert,
  PlayCircle,
  ShieldCheck,
  Trophy,
  Users,
} from 'lucide-react';
import { CADENCE_OPTIONS, canEditAction, findUser, formatDateID, generateReminders, remindersForUser } from '@/lib/domain/opsEngine';
import { buildPicTasks, countPicTasks } from '@/lib/domain/picTasks';
import { activeSnoozes, canSnooze, groupReminders, issueFlags, primaryActionFor, snoozeUntil, summarizeAchievements } from '@/lib/domain/myWork';
import { IssueStatusBadge, PriorityBadge } from '@/components/ui/Badge';
import Pagination, { usePagination } from '@/components/ui/Pagination';

const FILTERS = [
  { key: 'all', label: 'Semua' },
  { key: 'late', label: 'Terlambat', kinds: ['overdue'] },
  { key: 'soon', label: 'Tenggat dekat', kinds: ['due_soon'] },
  { key: 'blocked', label: 'Terhambat', kinds: ['blocked'] },
  { key: 'eval', label: 'Evaluasi', kinds: ['eval_due'] },
  { key: 'approval', label: 'Persetujuan', kinds: ['approval_waiting', 'extension_request'] },
  { key: 'setup', label: 'Perlu dilengkapi', kinds: ['no_action', 'stale_update'] },
];

const SEVERITY_STYLE = ['border-l-rose-500', 'border-l-amber-500', 'border-l-indigo-400'];
const BADGE_STYLE = ['bg-rose-100 text-rose-800', 'bg-amber-100 text-amber-800', 'bg-indigo-100 text-indigo-800'];
const MANAGER_ROLES = ['Admin', 'OM', 'Management', 'Analyst', 'SPV'];
const SNOOZE_PREFIX = 'momentum:snooze:';

function ReminderRow({ group, state, actor, today, showPic, onAct, onRemindPic, onQuickStatus, onExtendDecide, onSnooze }) {
  const item = group.primary;
  const pic = findUser(state.users, item.picId);
  const action = primaryActionFor(group);
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const task = group.items.find((entry) => entry.actionId)?.actionId;
  const stored = task ? state.actions.find((candidate) => candidate.id === task) : null;
  const issue = state.issues.find((candidate) => candidate.id === item.issueId);
  const editable = !showPic && stored && issue && !['review', 'closed'].includes(issue.status) && canEditAction(issue, stored, actor);
  const isExtension = group.kinds.includes('extension_request');
  const btn = 'inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold';
  return (
    <li className={`rounded-xl border border-slate-200 border-l-4 bg-white p-4 ${SEVERITY_STYLE[group.severity] || SEVERITY_STYLE[2]}`}>
      <div className="flex flex-wrap items-center gap-2">
        {group.badges.map((badge) => <span key={badge.label} className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${BADGE_STYLE[badge.severity] || BADGE_STYLE[2]}`}>{badge.label}</span>)}
        <PriorityBadge issue={item.priority} />
        <span className="font-mono text-[11px] text-slate-500">{item.issueId}{item.actionId ? ` · ${item.actionId}` : ''}</span>
        {showPic && <span className="ml-auto text-[11px] font-semibold text-slate-600">PIC: {pic.name}</span>}
      </div>
      <p className="mt-2 text-sm font-bold leading-snug text-slate-900">{item.headline}</p>
      {group.items.map((entry) => <p key={entry.id} className="mt-1 text-xs leading-relaxed text-slate-600">{entry.detail}</p>)}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-slate-400">Issue: {item.issueTitle} · Acuan {formatDateID(item.due)}</span>
        <div className="flex flex-wrap items-center gap-2">
          {!showPic && canSnooze(group) && onSnooze && <button type="button" aria-label={`Tunda ${item.headline}`} onClick={() => onSnooze(group)} className="min-h-9 px-2 text-xs font-semibold text-slate-500 hover:text-slate-800">Tunda 1 hari</button>}
          {showPic && (
            <button type="button" onClick={() => onRemindPic(item.picId)} className={`${btn} border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100`}>
              <BellRing size={13} /> Ingatkan {pic.name.split(' ')[0]}
            </button>
          )}
          {!showPic && isExtension && onExtendDecide && (rejecting ? (
            <form className="flex flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); if (!note.trim()) return; await onExtendDecide(item.actionId, false, note.trim()); setRejecting(false); setNote(''); }}>
              <input autoFocus aria-label={`Alasan penolakan ${item.actionId}`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Alasan penolakan" className="h-9 rounded-lg border border-slate-300 px-3 text-xs" />
              <button type="submit" disabled={!note.trim()} className={`${btn} border-rose-300 bg-rose-600 text-white disabled:opacity-50`}>Kirim</button>
              <button type="button" onClick={() => setRejecting(false)} className="text-xs font-semibold text-slate-500">Batal</button>
            </form>
          ) : (
            <>
              <button type="button" onClick={() => onExtendDecide(item.actionId, true)} className={`${btn} border-emerald-300 bg-emerald-600 text-white hover:bg-emerald-700`}>Setujui</button>
              <button type="button" onClick={() => setRejecting(true)} className={`${btn} border-rose-200 bg-white text-rose-700 hover:bg-rose-50`}>Tolak</button>
            </>
          ))}
          {editable && onQuickStatus && stored.status === 'blocked' && <button type="button" onClick={() => onQuickStatus(stored.id, { status: 'doing' })} className={`${btn} border-teal-200 bg-white text-teal-800 hover:bg-teal-50`}><PlayCircle size={13} /> Kendala teratasi</button>}
          {editable && onQuickStatus && stored.status === 'todo' && <button type="button" onClick={() => onQuickStatus(stored.id, { status: 'doing' })} className={`${btn} border-teal-200 bg-white text-teal-800 hover:bg-teal-50`}><PlayCircle size={13} /> Mulai dikerjakan</button>}
          <button type="button" onClick={() => onAct(showPic && action.type !== 'open-task' ? 'open' : action.type, item)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-teal-600 px-3 text-xs font-semibold text-white hover:bg-teal-700">
            {showPic && action.type !== 'open-task' ? 'Lihat issue' : action.label} <ArrowRight size={13} />
          </button>
        </div>
      </div>
    </li>
  );
}

function StatTile({ icon: Icon, label, value, tone, active, onClick }) {
  const tones = {
    rose: 'text-rose-700 bg-rose-50 border-rose-200',
    amber: 'text-amber-700 bg-amber-50 border-amber-200',
    indigo: 'text-indigo-700 bg-indigo-50 border-indigo-200',
    teal: 'text-teal-700 bg-teal-50 border-teal-200',
    slate: 'text-slate-700 bg-slate-50 border-slate-200',
  };
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex min-w-0 items-center gap-3 rounded-xl border p-3 text-left transition hover:shadow-sm ${active ? 'ring-2 ring-teal-500' : ''} ${tones[tone]}`}
    >
      <Icon size={20} className="shrink-0" />
      <span className="min-w-0">
        <span className="block text-xl font-extrabold leading-none">{value}</span>
        <span className="mt-1 block truncate text-[11px] font-semibold">{label}</span>
      </span>
    </button>
  );
}

export default function MyWorkView({ state, actor, today, onOpenIssue, onEvaluate, onNewAction, onOpenChecklist, onOpenTask, onOpenTeamSummary, onQuickStatus, onExtendDecide, onRemindPic, onNewIssue }) {
  const [filter, setFilter] = useState('all');
  const [snoozed, setSnoozed] = useState({});
  const [showSnoozed, setShowSnoozed] = useState(false);
  const reminders = useMemo(() => generateReminders(state, today), [state, today]);
  const { mine, team } = useMemo(() => remindersForUser(reminders, actor.id), [reminders, actor.id]);
  const myTasks = useMemo(() => buildPicTasks(state, today).filter((t) => t.action.pic === actor.id), [state, today, actor.id]);
  const taskCounts = countPicTasks(myTasks);
  const openChecks = myTasks.filter((t) => t.working).reduce((sum, t) => sum + t.remainingChecks, 0);
  const ownedIssues = state.issues.filter((i) => i.owner === actor.id && i.status !== 'closed');
  const achievements = useMemo(() => summarizeAchievements(state, actor.id, today), [state, actor.id, today]);

  // Snoozes are personal and live in this browser only; overdue/blocked items can never be snoozed.
  useEffect(() => {
    try { setSnoozed(JSON.parse(window.localStorage.getItem(`${SNOOZE_PREFIX}${actor.id}`) || '{}')); } catch { setSnoozed({}); }
  }, [actor.id]);
  const snoozeSet = useMemo(() => activeSnoozes(snoozed, today), [snoozed, today]);
  const snooze = (group) => {
    const next = { ...Object.fromEntries(Object.entries(snoozed).filter(([, until]) => until > today)), [group.key]: snoozeUntil(today) };
    setSnoozed(next);
    try { window.localStorage.setItem(`${SNOOZE_PREFIX}${actor.id}`, JSON.stringify(next)); } catch { /* storage unavailable */ }
  };

  const allMine = useMemo(() => groupReminders(mine), [mine]);
  const hiddenMine = allMine.filter((group) => snoozeSet.has(group.key));
  const activeMine = showSnoozed ? allMine : allMine.filter((group) => !snoozeSet.has(group.key));
  const teamGroups = useMemo(() => groupReminders(team), [team]);

  const kindsFor = (key) => FILTERS.find((f) => f.key === key)?.kinds || [];
  const matches = (group, key) => key === 'all' || group.kinds.some((kind) => kindsFor(key).includes(kind));
  const count = (kinds) => activeMine.reduce((sum, group) => sum + group.items.filter((r) => kinds.includes(r.kind)).length, 0);
  const visibleMine = activeMine.filter((group) => matches(group, filter));
  const visibleTeam = teamGroups.filter((group) => matches(group, filter));
  const firstName = actor.name.split(' ')[0];

  const focus = filter === 'all' && visibleMine.length > 3 ? visibleMine.slice(0, 3) : [];
  const listed = focus.length ? visibleMine.slice(3) : visibleMine;
  const minePages = usePagination(listed, `${filter}|${showSnoozed}|${listed.length}`);
  const teamPages = usePagination(visibleTeam, `${filter}|${visibleTeam.length}`);

  const act = (type, item) => {
    if (type === 'evaluate') onEvaluate(item.issueId);
    else if (type === 'new-action') onNewAction(item.issueId);
    else if (type === 'review-extension' && onOpenTask) onOpenTask(item.requesterId, item.actionId);
    else if (type === 'open-task' && onOpenTask) onOpenTask(item.picId, item.actionId);
    else onOpenIssue(item.issueId);
  };
  const rowProps = { state, actor, today, onAct: act, onRemindPic, onQuickStatus, onExtendDecide, onSnooze: snooze };

  return (
    <div className="space-y-5">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-teal-700">Beranda · {formatDateID(today)}</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Halo {firstName}, ini yang perlu Anda tindak lanjuti</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">Action dan checklist Anda, evaluasi, persetujuan, serta pekerjaan tim yang terlambat atau terhambat.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onOpenChecklist} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <ListChecks size={15} /> Checklist saya ({openChecks} tersisa)
          </button>
          {onNewIssue && (
            <button type="button" onClick={onNewIssue} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-teal-600 px-3 text-xs font-semibold text-white hover:bg-teal-700">
              + Buat issue baru
            </button>
          )}
        </div>
      </header>

      <section aria-label="Ringkasan tanggung jawab" className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        <StatTile icon={OctagonAlert} label="Terlambat" value={count(['overdue'])} tone="rose" active={filter === 'late'} onClick={() => setFilter(filter === 'late' ? 'all' : 'late')} />
        <StatTile icon={CalendarClock} label="Tenggat ≤ 2 hari" value={count(['due_soon'])} tone="amber" active={filter === 'soon'} onClick={() => setFilter(filter === 'soon' ? 'all' : 'soon')} />
        <StatTile icon={AlertTriangle} label="Terhambat" value={count(['blocked'])} tone="rose" active={filter === 'blocked'} onClick={() => setFilter(filter === 'blocked' ? 'all' : 'blocked')} />
        <StatTile icon={ClipboardCheck} label="Evaluasi jatuh tempo" value={count(['eval_due'])} tone="indigo" active={filter === 'eval'} onClick={() => setFilter(filter === 'eval' ? 'all' : 'eval')} />
        <StatTile icon={ShieldCheck} label="Menunggu persetujuan saya" value={count(['approval_waiting', 'extension_request'])} tone="teal" active={filter === 'approval'} onClick={() => setFilter(filter === 'approval' ? 'all' : 'approval')} />
        <StatTile icon={ClipboardList} label="Perlu dilengkapi" value={count(['no_action', 'stale_update'])} tone="amber" active={filter === 'setup'} onClick={() => setFilter(filter === 'setup' ? 'all' : 'setup')} />
        <StatTile icon={Users} label="Tim perlu dibantu" value={teamGroups.length} tone="slate" active={false} onClick={() => document.getElementById('team-watch')?.scrollIntoView({ behavior: 'smooth' })} />
      </section>

      <nav aria-label="Filter tindak lanjut" className="flex gap-2 overflow-x-auto pb-1">
        {FILTERS.map((f) => {
          const total = f.key === 'all' ? activeMine.length : activeMine.filter((group) => matches(group, f.key)).length;
          return (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold ${filter === f.key ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
            >
              {f.label} <span className="ml-1 opacity-75">{total}</span>
            </button>
          );
        })}
      </nav>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <section aria-label="Perlu tindakan Anda" className="space-y-3 xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">Perlu tindakan Anda ({visibleMine.length})</h2>
            {hiddenMine.length > 0 && (
              <button type="button" onClick={() => setShowSnoozed(!showSnoozed)} className="text-xs font-semibold text-teal-700 hover:underline">
                {showSnoozed ? 'Sembunyikan yang ditunda' : `${hiddenMine.length} item ditunda sampai besok · tampilkan`}
              </button>
            )}
          </div>

          {focus.length > 0 && (
            <section aria-label="Fokus hari ini" className="rounded-xl border border-teal-200 bg-teal-50/60 p-3">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-teal-800">Fokus hari ini · 3 teratas</h3>
              <ul className="space-y-3">
                {focus.map((group) => <ReminderRow key={group.key} group={group} {...rowProps} />)}
              </ul>
            </section>
          )}

          {listed.length ? (
            <>
              <ul className="space-y-3">
                {minePages.rows.map((group) => <ReminderRow key={group.key} group={group} {...rowProps} />)}
              </ul>
              <Pagination {...minePages} itemLabel="tindak lanjut" ariaLabel="Halaman tindak lanjut" />
            </>
          ) : !focus.length && (
            <div className="rounded-xl border border-dashed border-emerald-300 bg-emerald-50/50 p-8 text-center">
              <CheckCircle2 className="mx-auto text-emerald-600" size={28} />
              <p className="mt-2 text-sm font-semibold text-emerald-900">
                {filter === 'all' ? 'Tidak ada yang terlambat atau jatuh tempo. Momentum aman!' : 'Tidak ada item untuk filter ini.'}
              </p>
              <p className="mt-1 text-xs text-emerald-800">Tetap perbarui checklist setiap ada kemajuan agar tim tahu progresnya.</p>
            </div>
          )}

          <div id="team-watch" className="space-y-3 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">Pantau tim Anda ({visibleTeam.length})</h2>
              {MANAGER_ROLES.includes(actor.role) && onOpenTeamSummary && (
                <button type="button" onClick={onOpenTeamSummary} className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline">
                  Buka Ringkasan Tim <ArrowRight size={13} />
                </button>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Action PIC lain pada issue yang Anda pegang atau periksa, yang terlambat, terhambat, atau lama tidak diperbarui. Bantu
              buka blocker atau kirim pengingat agar tidak ada yang terlewat.
            </p>
            {visibleTeam.length ? (
              <>
                <ul className="space-y-3">
                  {teamPages.rows.map((group) => <ReminderRow key={`team-${group.key}`} group={group} {...rowProps} showPic />)}
                </ul>
                <Pagination {...teamPages} itemLabel="eskalasi" ariaLabel="Halaman eskalasi tim" />
              </>
            ) : (
              <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
                Tidak ada eskalasi dari tim saat ini.{MANAGER_ROLES.includes(actor.role) && onOpenTeamSummary ? ' Lihat beban seluruh PIC di Ringkasan Tim.' : ''}
              </p>
            )}
          </div>
        </section>

        <aside className="space-y-4">
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-bold text-slate-900">Checklist saya sebagai PIC</h2>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg bg-slate-50 p-3"><dt className="text-slate-500">Action aktif</dt><dd className="text-lg font-bold text-slate-900">{taskCounts.work}</dd></div>
              <div className="rounded-lg bg-slate-50 p-3"><dt className="text-slate-500">Checklist tersisa</dt><dd className="text-lg font-bold text-slate-900">{openChecks}</dd></div>
              <div className="rounded-lg bg-slate-50 p-3"><dt className="text-slate-500">Menunggu verifikasi</dt><dd className="text-lg font-bold text-slate-900">{taskCounts.review}</dd></div>
              <div className="rounded-lg bg-slate-50 p-3"><dt className="text-slate-500">Action selesai</dt><dd className="text-lg font-bold text-slate-900">{taskCounts.done}</dd></div>
            </dl>
            <button type="button" onClick={onOpenChecklist} className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline">
              Buka checklist saya <ArrowRight size={13} />
            </button>
          </section>

          <section aria-label="Capaian 7 hari terakhir" className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
            <h2 className="flex items-center gap-2 text-sm font-bold text-emerald-900"><Trophy size={16} /> Capaian 7 hari terakhir</h2>
            {achievements.total ? (
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div><dd className="text-xl font-extrabold text-emerald-800">{achievements.steps}</dd><dt className="text-emerald-900">langkah dicentang</dt></div>
                <div><dd className="text-xl font-extrabold text-emerald-800">{achievements.actionsDone}</dd><dt className="text-emerald-900">action selesai</dt></div>
                <div><dd className="text-xl font-extrabold text-emerald-800">{achievements.evaluations}</dd><dt className="text-emerald-900">evaluasi dicatat</dt></div>
              </dl>
            ) : (
              <p className="mt-2 text-xs text-emerald-900">Belum ada capaian tercatat minggu ini. Centang satu langkah checklist untuk memulai.</p>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-bold text-slate-900">Issue yang saya pegang ({ownedIssues.length})</h2>
            {ownedIssues.length ? (
              <ul className="mt-3 max-h-80 space-y-2 overflow-y-auto pr-1">
                {ownedIssues
                  .slice()
                  .sort((a, b) => a.nextReview.localeCompare(b.nextReview))
                  .map((issue) => {
                    const flags = issueFlags(issue, state, today);
                    return (
                      <li key={issue.id}>
                        <button type="button" onClick={() => onOpenIssue(issue.id)} className="w-full rounded-lg border border-slate-200 p-3 text-left hover:border-teal-300">
                          <span className="flex flex-wrap items-center gap-2"><PriorityBadge issue={issue} /><IssueStatusBadge status={issue.status} /><span className="font-mono text-[11px] text-slate-500">{issue.id}</span></span>
                          <span className="mt-1 block text-xs font-semibold text-slate-800">{issue.title}</span>
                          {flags.length > 0 && <span className="mt-1 flex flex-wrap gap-1">{flags.map((flag) => <span key={flag} className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">{flag}</span>)}</span>}
                          <span className={`mt-1 block text-[11px] ${issue.nextReview < today && issue.status !== 'review' ? 'font-bold text-rose-700' : 'text-slate-500'}`}>
                            Evaluasi {CADENCE_OPTIONS[issue.cadence]?.label}: {formatDateID(issue.nextReview)}
                          </span>
                        </button>
                      </li>
                    );
                  })}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-slate-500">Anda belum menjadi pemilik issue aktif.</p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
