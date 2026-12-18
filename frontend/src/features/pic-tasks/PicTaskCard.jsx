import React, { useState } from 'react';
import { AlertTriangle, ArrowUpRight, CalendarClock, CheckCircle2, ChevronDown, ChevronUp, Edit3, LockKeyhole, PlayCircle, Plus, RotateCcw } from 'lucide-react';
import { canEditAction, canManageIssue, findUser, formatDateID, formatDateTimeID, shiftDay } from '@/lib/domain/opsEngine';
import { ActionStatusBadge, DueBadge, PriorityBadge } from '@/components/ui/Badge';

function QuickStatus({ action, remainingChecks, onQuickStatus }) {
  const [reporting, setReporting] = useState(false);
  const [blocker, setBlocker] = useState('');
  if (!onQuickStatus) return null;
  const btn = 'inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold';
  if (reporting) {
    return (
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!blocker.trim()) return;
          await onQuickStatus(action.id, { status: 'blocked', blocker: blocker.trim() });
          setReporting(false);
          setBlocker('');
        }}
        className="flex min-w-0 flex-wrap gap-2"
      >
        <input autoFocus aria-label={`Kendala ${action.id}`} value={blocker} onChange={(e) => setBlocker(e.target.value)} placeholder="Apa kendalanya? Contoh: menunggu approval HR" className="h-10 min-w-0 flex-1 rounded-lg border border-rose-300 bg-white px-3 text-xs" />
        <button type="submit" disabled={!blocker.trim()} className={`${btn} border-rose-300 bg-rose-600 text-white disabled:opacity-50`}>Kirim kendala</button>
        <button type="button" onClick={() => setReporting(false)} className="text-xs font-semibold text-slate-500">Batal</button>
      </form>
    );
  }
  return (
    <div className="flex flex-wrap gap-2" aria-label={`Update cepat ${action.id}`}>
      {action.status === 'todo' && <button type="button" onClick={() => onQuickStatus(action.id, { status: 'doing' })} className={`${btn} border-teal-200 bg-white text-teal-800 hover:bg-teal-50`}><PlayCircle size={14} /> Mulai dikerjakan</button>}
      {action.status !== 'blocked' && <button type="button" onClick={() => setReporting(true)} className={`${btn} border-rose-200 bg-white text-rose-700 hover:bg-rose-50`}><AlertTriangle size={14} /> Laporkan kendala</button>}
      {action.status === 'blocked' && <button type="button" onClick={() => onQuickStatus(action.id, { status: 'doing' })} className={`${btn} border-teal-200 bg-white text-teal-800 hover:bg-teal-50`}><PlayCircle size={14} /> Kendala teratasi</button>}
      <button type="button" disabled={remainingChecks > 0} title={remainingChecks > 0 ? 'Centang semua checklist terlebih dahulu' : undefined} onClick={() => onQuickStatus(action.id, { status: 'done' })} className={`${btn} border-emerald-300 bg-emerald-600 text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40`}><CheckCircle2 size={14} /> Tandai selesai</button>
    </div>
  );
}

export function ExtensionPanel({ task, actor, today, editable, onExtendRequest, onExtendDecide }) {
  const { action, issue } = task;
  const [mode, setMode] = useState(null); // 'request' | 'reject'
  const [date, setDate] = useState('');
  const [text, setText] = useState('');
  const pending = action.extension;
  const btn = 'inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold';
  const reset = () => { setMode(null); setDate(''); setText(''); };
  if (pending) {
    const canDecide = onExtendDecide && canManageIssue(issue, actor) && pending.by !== actor.id;
    return (
      <div role="status" aria-label={`Perpanjangan ${action.id}`} className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900">
        <p><strong>Perpanjangan menunggu persetujuan:</strong> {formatDateID(action.due)} → {formatDateID(pending.due)}</p>
        <p className="mt-1">Alasan: {pending.reason}</p>
        {canDecide && (mode === 'reject' ? (
          <form className="mt-2 flex flex-wrap gap-2" onSubmit={async (e) => { e.preventDefault(); if (!text.trim()) return; await onExtendDecide(action.id, false, text.trim()); reset(); }}>
            <input autoFocus aria-label={`Alasan penolakan ${action.id}`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Alasan penolakan" className="h-9 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3" />
            <button type="submit" disabled={!text.trim()} className={`${btn} border-rose-300 bg-rose-600 text-white disabled:opacity-50`}>Kirim penolakan</button>
            <button type="button" onClick={reset} className="text-xs font-semibold text-slate-500">Batal</button>
          </form>
        ) : (
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => onExtendDecide(action.id, true)} className={`${btn} border-emerald-300 bg-emerald-600 text-white`}>Setujui</button>
            <button type="button" onClick={() => setMode('reject')} className={`${btn} border-rose-200 bg-white text-rose-700`}>Tolak</button>
          </div>
        ))}
      </div>
    );
  }
  if (!editable || !onExtendRequest || !task.working) return null;
  if (mode !== 'request') return <button type="button" onClick={() => { setMode('request'); setDate(shiftDay(action.due, 3)); }} className={`${btn} border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}><CalendarClock size={14} /> Ajukan perpanjangan</button>;
  const invalid = !date || date <= action.due || !text.trim();
  return (
    <form className="flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 bg-white p-3" aria-label={`Ajukan perpanjangan ${action.id}`} onSubmit={async (e) => { e.preventDefault(); if (invalid) return; const ok = await onExtendRequest(action.id, date, text.trim()); if (ok) reset(); }}>
      <label className="text-[11px] font-semibold text-slate-600">Tenggat baru<input type="date" aria-label={`Tenggat baru ${action.id}`} min={shiftDay(action.due, 1)} value={date} onChange={(e) => setDate(e.target.value)} className="mt-1 block h-9 rounded-lg border border-slate-300 px-2 text-xs" /></label>
      <label className="min-w-0 flex-1 text-[11px] font-semibold text-slate-600">Alasan<input aria-label={`Alasan perpanjangan ${action.id}`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Mengapa butuh waktu tambahan?" className="mt-1 block h-9 w-full rounded-lg border border-slate-300 px-3 text-xs" /></label>
      <button type="submit" disabled={invalid} className={`${btn} border-teal-600 bg-teal-600 text-white disabled:opacity-50`}>Kirim pengajuan</button>
      <button type="button" onClick={reset} className="text-xs font-semibold text-slate-500">Batal</button>
    </form>
  );
}

export default function PicTaskCard({ task, actor, today, users = [], expanded, onExpand, onOpenIssue, onEditAction, onToggleChecklist, onAddChecklistItem, onQuickStatus, onExtendRequest, onExtendDecide }) {
  const { action, issue, doneChecks, remainingChecks } = task;
  const [newCheck, setNewCheck] = useState('');
  const [stepNote, setStepNote] = useState('');
  const locked = ['review','archive'].includes(task.phase);
  const editable = !locked && canEditAction(issue, action, actor);
  const percent = action.checklist.length ? Math.round(doneChecks / action.checklist.length * 100) : 0;
  const nextCheck = action.checklist.find((check) => !check.done);
  const submit = (event) => { event.preventDefault(); if (!newCheck.trim()) return; onAddChecklistItem(action.id, newCheck.trim()); setNewCheck(''); };
  return (
    <article id={`task-${action.id}`} aria-label={`Tugas ${action.id}`} className={`overflow-hidden rounded-xl border bg-white ${expanded ? 'border-teal-300' : 'border-slate-200'}`}>
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
        <button type="button" onClick={onExpand} aria-expanded={expanded} aria-controls={`checklist-${action.id}`} aria-label={`Checklist ${action.id}: ${action.title}`} className="min-w-0 flex-1 text-left">
          <span className="mb-2 flex flex-wrap items-center gap-2"><span className="font-mono text-[11px] text-slate-500">{action.id}</span><PriorityBadge issue={issue} /><ActionStatusBadge status={action.status} />{task.overdue && <span className="text-[11px] font-bold text-rose-700">Terlambat</span>}{task.soon && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">Tenggat ≤ 2 hari</span>}{task.stale && <span title="Belum ada pembaruan sejak itu" className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">Tidak diupdate {task.staleDays} hari</span>}{action.extension && <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-800">Perpanjangan diajukan</span>}</span>
          <span className="flex items-start justify-between gap-3"><span className="text-sm font-bold leading-snug text-slate-900">{action.title}</span>{expanded ? <ChevronUp size={16} className="shrink-0 text-teal-600" /> : <ChevronDown size={16} className="shrink-0 text-slate-400" />}</span>
          <span className="mt-2 block text-xs text-slate-500">{issue.id} · PIC {task.pic.name} · {issue.location}</span>
          {issue.owner !== action.pic && <span className="mt-0.5 block text-[11px] text-slate-400">Lapor ke pelaksana issue: {findUser(users, issue.owner)?.name || '—'}</span>}
          {!expanded && task.working && nextCheck && <span className="mt-1.5 block truncate text-xs text-slate-700" title={nextCheck.text}><strong className="text-teal-700">Berikutnya:</strong> {nextCheck.text}</span>}
          {task.phase === 'blocked' && action.blocker && <span className="mt-1.5 block truncate text-xs font-medium text-rose-700" title={action.blocker}>Kendala: {action.blocker}</span>}
        </button>
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
          <DueBadge dateStr={action.due} done={action.status === 'done' || locked} today={today} />
          {locked && <span className="inline-flex items-center gap-1 text-xs text-slate-500"><LockKeyhole size={12} />{task.phase === 'review' ? 'Menunggu verifikasi' : 'Issue Closed'}</span>}
        </div>
      </div>
      <div className="px-4 pb-3"><div className="mb-1 flex items-center justify-between gap-3 text-xs text-slate-500"><span>Checklist {doneChecks}/{action.checklist.length} selesai · {remainingChecks} tersisa</span><strong className="text-teal-700">{percent}%</strong></div><div role="progressbar" aria-label={`Progres tugas ${action.id}`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-teal-600" style={{width:`${percent}%`}} /></div></div>
      {expanded && <div id={`checklist-${action.id}`} className="space-y-3 border-t border-slate-100 bg-slate-50/50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 text-xs">
          <span className="text-slate-500">Update: {formatDateTimeID(action.updatedAt)}</span>
          <div className="flex flex-wrap gap-2">
            {editable && <button type="button" onClick={() => onEditAction(issue.id, action.id)} aria-label={`Update status ${action.id}`} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 font-semibold text-slate-700 hover:bg-slate-50"><Edit3 size={13} /> Edit action</button>}
            <button type="button" onClick={() => onOpenIssue(issue.id)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 font-semibold text-teal-700 hover:bg-teal-50">Detail issue / evaluasi <ArrowUpRight size={14} /></button>
          </div>
        </div>
        {locked ? <p className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-600">{task.phase === 'review' ? 'Checklist dikunci selama pemeriksa memverifikasi hasil.' : 'Issue sudah Closed. Buka kembali issue melalui detail jika perlu tindak lanjut.'}</p> : !editable && <p className="text-xs text-slate-500">Hanya PIC action ini, pemilik issue, atau manajer yang dapat mengubah checklist.</p>}
        {action.blocker && <p className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"><strong>Kendala:</strong> {action.blocker}</p>}
        <ul aria-label={`Item checklist ${action.id}`} className="max-h-64 divide-y divide-slate-200 overflow-y-auto overscroll-contain rounded-lg border border-slate-200 bg-white px-3">
          {action.checklist.map((check) => <li key={check.id} className="py-3"><label className="flex items-start gap-3 text-sm"><input type="checkbox" checked={check.done} disabled={!editable} onChange={(event) => { const note = event.target.checked ? stepNote.trim() : ''; if (note) { onToggleChecklist(action.id,check.id,true,note); setStepNote(''); } else onToggleChecklist(action.id,check.id,event.target.checked); }} className="mt-0.5 h-4 w-4 shrink-0 accent-teal-600" /><span className="min-w-0"><span className={check.done ? 'text-slate-400 line-through' : 'text-slate-700'}>{check.text}</span>{check.done && (check.doneAt || check.note) && <span className="mt-0.5 block text-[11px] text-slate-500">{check.doneAt ? `${findUser(users, check.doneBy)?.name || 'PIC'} · ${formatDateTimeID(check.doneAt)}` : ''}{check.note ? `${check.doneAt ? ' · ' : ''}“${check.note}”` : ''}</span>}</span><span className={`ml-auto shrink-0 text-[10px] font-semibold ${check.done ? 'text-teal-700' : 'text-slate-400'}`}>{check.done ? 'Selesai' : 'Belum'}</span></label></li>)}
        </ul>
        {editable && action.checklist.some((check) => !check.done) && <input aria-label={`Catatan langkah ${action.id}`} value={stepNote} onChange={(event) => setStepNote(event.target.value)} maxLength={300} placeholder="Catatan untuk langkah yang akan dicentang (opsional), misal nomor tiket" className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs" />}
        {editable && <form onSubmit={submit} className="flex min-w-0 gap-2"><input aria-label={`Tambah checklist ${action.id}`} value={newCheck} onChange={(event) => setNewCheck(event.target.value)} placeholder="Tambah langkah kerja..." className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-xs" /><button type="submit" disabled={!newCheck.trim()} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"><Plus size={14} /> Tambah</button></form>}
        {task.working && action.checklist.length === 0 && <p className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-600">Belum ada langkah kerja. Tambahkan langkah di atas agar progres bisa dipantau.</p>}
        {task.working && action.checklist.length > 0 && remainingChecks === 0 && <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">✓ Semua langkah selesai. Klik <strong>Tandai selesai</strong> di bawah. Issue baru bisa close setelah dievaluasi dan diverifikasi pemeriksa.</p>}
        <div className="flex flex-wrap items-start gap-2">
          {editable && task.working && <QuickStatus action={action} remainingChecks={remainingChecks} onQuickStatus={onQuickStatus} />}
          <ExtensionPanel task={task} actor={actor} today={today} editable={editable} onExtendRequest={onExtendRequest} onExtendDecide={onExtendDecide} />
        </div>
        {editable && task.phase === 'done' && onQuickStatus && <button type="button" onClick={() => onQuickStatus(action.id, { status: 'doing' })} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"><RotateCcw size={14} /> Buka kembali</button>}
        {action.nextStep && <p className="text-xs leading-relaxed text-slate-600"><strong>Langkah berikutnya:</strong> {action.nextStep}</p>}
      </div>}
    </article>
  );
}
