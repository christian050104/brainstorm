import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ListChecks,
  OctagonAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { CADENCE_OPTIONS, findUser, formatDateID, generateReminders, remindersForUser } from '@/lib/domain/opsEngine';
import { buildPicTasks, countPicTasks } from '@/lib/domain/picTasks';
import { PriorityBadge } from '@/components/ui/Badge';

const FILTERS = [
  { key: 'all', label: 'Semua' },
  { key: 'late', label: 'Terlambat', kinds: ['overdue'] },
  { key: 'soon', label: 'Tenggat dekat', kinds: ['due_soon'] },
  { key: 'blocked', label: 'Terhambat', kinds: ['blocked'] },
  { key: 'eval', label: 'Evaluasi', kinds: ['eval_due'] },
  { key: 'approval', label: 'Persetujuan close', kinds: ['approval_waiting'] },
  { key: 'setup', label: 'Belum ada action / belum update', kinds: ['no_action', 'stale_update'] },
];

const SEVERITY_STYLE = ['border-l-rose-500', 'border-l-amber-500', 'border-l-indigo-400'];
const BADGE_STYLE = ['bg-rose-100 text-rose-800', 'bg-amber-100 text-amber-800', 'bg-indigo-100 text-indigo-800'];

function primaryAction(item) {
  switch (item.kind) {
    case 'eval_due':
      return { label: 'Catat evaluasi', type: 'evaluate' };
    case 'approval_waiting':
      return { label: 'Verifikasi close', type: 'open' };
    case 'no_action':
      return { label: 'Tambah action', type: 'new-action' };
    default:
      return { label: 'Update checklist', type: 'open' };
  }
}

function ReminderRow({ item, state, showPic, onAct, onRemindPic }) {
  const pic = findUser(state.users, item.picId);
  const action = primaryAction(item);
  return (
    <li className={`rounded-xl border border-slate-200 border-l-4 bg-white p-4 ${SEVERITY_STYLE[item.severity] || SEVERITY_STYLE[2]}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${BADGE_STYLE[item.severity] || BADGE_STYLE[2]}`}>{item.badge}</span>
        <PriorityBadge issue={item.priority} />
        <span className="font-mono text-[11px] text-slate-500">{item.issueId}{item.actionId ? ` · ${item.actionId}` : ''}</span>
        {showPic && <span className="ml-auto text-[11px] font-semibold text-slate-600">PIC: {pic.name}</span>}
      </div>
      <p className="mt-2 text-sm font-bold leading-snug text-slate-900">{item.headline}</p>
      <p className="mt-1 text-xs leading-relaxed text-slate-600">{item.detail}</p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-slate-400">Issue: {item.issueTitle} · Acuan {formatDateID(item.due)}</span>
        <div className="flex flex-wrap gap-2">
          {showPic && (
            <button type="button" onClick={() => onRemindPic(item.picId)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-800 hover:bg-indigo-100">
              <BellRing size={13} /> Ingatkan {pic.name.split(' ')[0]}
            </button>
          )}
          <button type="button" onClick={() => onAct(action.type, item)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-teal-600 px-3 text-xs font-semibold text-white hover:bg-teal-700">
            {showPic ? 'Lihat issue' : action.label} <ArrowRight size={13} />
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

export default function MyWorkView({ state, actor, today, onOpenIssue, onEvaluate, onNewAction, onOpenChecklist, onRemindPic, onNewIssue }) {
  const [filter, setFilter] = useState('all');
  const reminders = useMemo(() => generateReminders(state, today), [state, today]);
  const { mine, team } = useMemo(() => remindersForUser(reminders, actor.id), [reminders, actor.id]);
  const myTasks = useMemo(() => buildPicTasks(state, today).filter((t) => t.action.pic === actor.id), [state, today, actor.id]);
  const taskCounts = countPicTasks(myTasks);
  const openChecks = myTasks.filter((t) => t.working).reduce((sum, t) => sum + t.remainingChecks, 0);
  const ownedIssues = state.issues.filter((i) => i.owner === actor.id && i.status !== 'closed');

  const kindsFor = (key) => FILTERS.find((f) => f.key === key)?.kinds;
  const applyFilter = (items) => (filter === 'all' ? items : items.filter((r) => kindsFor(filter).includes(r.kind)));
  const count = (kinds) => mine.filter((r) => kinds.includes(r.kind)).length;
  const visibleMine = applyFilter(mine);
  const visibleTeam = applyFilter(team);
  const firstName = actor.name.split(' ')[0];

  const act = (type, item) => {
    if (type === 'evaluate') onEvaluate(item.issueId);
    else if (type === 'new-action') onNewAction(item.issueId);
    else onOpenIssue(item.issueId);
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-teal-700">Beranda · {formatDateID(today)}</p>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Halo {firstName}, ini yang perlu Anda tindak lanjuti</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Semua tanggung jawab Anda di satu tempat: action dan checklist sebagai PIC, evaluasi issue yang Anda pegang, persetujuan
            close, serta pekerjaan tim yang terlambat atau terhambat.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onOpenChecklist} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <ListChecks size={15} /> Checklist saya ({openChecks} tersisa)
          </button>
          <button type="button" onClick={onNewIssue} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-teal-600 px-3 text-xs font-semibold text-white hover:bg-teal-700">
            + Laporkan issue baru
          </button>
        </div>
      </header>

      <section aria-label="Ringkasan tanggung jawab" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <StatTile icon={OctagonAlert} label="Terlambat" value={count(['overdue'])} tone="rose" active={filter === 'late'} onClick={() => setFilter(filter === 'late' ? 'all' : 'late')} />
        <StatTile icon={CalendarClock} label="Tenggat ≤ 2 hari" value={count(['due_soon'])} tone="amber" active={filter === 'soon'} onClick={() => setFilter(filter === 'soon' ? 'all' : 'soon')} />
        <StatTile icon={AlertTriangle} label="Terhambat" value={count(['blocked'])} tone="rose" active={filter === 'blocked'} onClick={() => setFilter(filter === 'blocked' ? 'all' : 'blocked')} />
        <StatTile icon={ClipboardCheck} label="Evaluasi jatuh tempo" value={count(['eval_due'])} tone="indigo" active={filter === 'eval'} onClick={() => setFilter(filter === 'eval' ? 'all' : 'eval')} />
        <StatTile icon={ShieldCheck} label="Menunggu persetujuan saya" value={count(['approval_waiting'])} tone="teal" active={filter === 'approval'} onClick={() => setFilter(filter === 'approval' ? 'all' : 'approval')} />
        <StatTile icon={Users} label="Tim perlu dibantu" value={team.length} tone="slate" active={false} onClick={() => document.getElementById('team-watch')?.scrollIntoView({ behavior: 'smooth' })} />
      </section>

      <nav aria-label="Filter tindak lanjut" className="flex gap-2 overflow-x-auto pb-1">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold ${filter === f.key ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
          >
            {f.label}
          </button>
        ))}
      </nav>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <section aria-label="Perlu tindakan Anda" className="space-y-3 xl:col-span-2">
          <h2 className="text-base font-bold text-slate-900">Perlu tindakan Anda ({visibleMine.length})</h2>
          {visibleMine.length ? (
            <ul className="space-y-3">
              {visibleMine.map((item) => (
                <ReminderRow key={item.id} item={item} state={state} onAct={act} onRemindPic={onRemindPic} />
              ))}
            </ul>
          ) : (
            <div className="rounded-xl border border-dashed border-emerald-300 bg-emerald-50/50 p-8 text-center">
              <CheckCircle2 className="mx-auto text-emerald-600" size={28} />
              <p className="mt-2 text-sm font-semibold text-emerald-900">
                {filter === 'all' ? 'Tidak ada yang terlambat atau jatuh tempo. Momentum aman!' : 'Tidak ada item untuk filter ini.'}
              </p>
              <p className="mt-1 text-xs text-emerald-800">Tetap perbarui checklist setiap ada kemajuan agar tim tahu progresnya.</p>
            </div>
          )}

          <div id="team-watch" className="space-y-3 pt-2">
            <h2 className="text-base font-bold text-slate-900">Pantau tim Anda ({visibleTeam.length})</h2>
            <p className="text-xs text-slate-500">
              Action PIC lain pada issue yang Anda pegang atau periksa, yang terlambat, terhambat, atau lama tidak diperbarui. Bantu
              buka blocker atau kirim pengingat agar tidak ada yang terlewat.
            </p>
            {visibleTeam.length ? (
              <ul className="space-y-3">
                {visibleTeam.map((item) => (
                  <ReminderRow key={`team-${item.id}`} item={item} state={state} showPic onAct={act} onRemindPic={onRemindPic} />
                ))}
              </ul>
            ) : (
              <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">Tidak ada eskalasi dari tim saat ini.</p>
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

          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-bold text-slate-900">Issue yang saya pegang ({ownedIssues.length})</h2>
            {ownedIssues.length ? (
              <ul className="mt-3 max-h-80 space-y-2 overflow-y-auto pr-1">
                {ownedIssues
                  .slice()
                  .sort((a, b) => a.nextReview.localeCompare(b.nextReview))
                  .map((issue) => (
                    <li key={issue.id}>
                      <button type="button" onClick={() => onOpenIssue(issue.id)} className="w-full rounded-lg border border-slate-200 p-3 text-left hover:border-teal-300">
                        <span className="flex items-center gap-2"><PriorityBadge issue={issue} /><span className="font-mono text-[11px] text-slate-500">{issue.id}</span></span>
                        <span className="mt-1 block text-xs font-semibold text-slate-800">{issue.title}</span>
                        <span className={`mt-1 block text-[11px] ${issue.nextReview < today && issue.status !== 'review' ? 'font-bold text-rose-700' : 'text-slate-500'}`}>
                          Evaluasi {CADENCE_OPTIONS[issue.cadence]?.label}: {formatDateID(issue.nextReview)}
                        </span>
                      </button>
                    </li>
                  ))}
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
