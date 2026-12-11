import React, { useEffect, useMemo, useState } from 'react';
import { BellRing, Search, UserCheck, Users, X } from 'lucide-react';
import { computeIssuePriority, findUser } from '@/lib/domain/opsEngine';
import { normalizeIssueQuery } from '@/lib/domain/issueFilters';
import { PIC_TASK_TABS, buildPicTasks, countPicTasks, matchesPicTaskTab, sortPicTasks, summarizePicWorkload, STALE_DAYS } from '@/lib/domain/picTasks';
import Pagination, { usePagination } from '@/components/ui/Pagination';
import PicTaskCard from '@/features/pic-tasks/PicTaskCard';

const REMINDER_ROLES = ['Admin', 'OM', 'Management', 'Analyst', 'SPV', 'TL'];
const PREF_KEY = 'momentum:pic-view';

export default function PicChecklistView({ state, actor, today, selectedPicId, onSelectPic, onOpenIssue, onEditAction, onToggleChecklist, onAddChecklistItem, onQuickStatus, onExtendRequest, onExtendDecide, onJumpAiReminder, focusRequest, onFocusConsumed }) {
  const [view, setView] = useState(() => !selectedPicId && ['Admin','OM','Management'].includes(actor.role) ? 'team' : 'tasks');
  const [tab, setTab] = useState('work');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('attention');
  const [prio, setPrio] = useState('');
  const [pinned, setPinned] = useState(null);
  const [teamSearch, setTeamSearch] = useState('');
  const [teamSort, setTeamSort] = useState('overdue');
  // Remember the working tab/sort/priority while moving between pages (this browser session only).
  useEffect(() => {
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(PREF_KEY) || '{}');
      if (PIC_TASK_TABS.some(([key]) => key === saved.tab)) setTab(saved.tab);
      if (['attention', 'due', 'priority', 'stale'].includes(saved.sort)) setSort(saved.sort);
      if (['P1', 'P2', 'P3'].includes(saved.prio)) setPrio(saved.prio);
    } catch { /* ignore unreadable preferences */ }
  }, []);
  useEffect(() => {
    try { window.sessionStorage.setItem(PREF_KEY, JSON.stringify({ tab, sort, prio })); } catch { /* storage unavailable */ }
  }, [tab, sort, prio]);
  const [expanded, setExpanded] = useState(null);
  const tasks = useMemo(() => buildPicTasks(state,today), [state,today]);
  const picId = state.users.some((user) => user.id === selectedPicId) ? selectedPicId : actor.id;
  const pic = findUser(state.users,picId);
  const canRemind = REMINDER_ROLES.includes(actor.role);
  const assignedIds = useMemo(() => new Set(tasks.map((task) => task.action.pic)), [tasks]);
  const selectedTasks = tasks.filter((task) => task.action.pic === picId);
  const query = /^(ISS|ACT)[\s-]*\d+$/i.test(search.trim()) ? search.replace(/[\s-]/g, '').toLowerCase() : normalizeIssueQuery(search);
  const terms = query.split(/\s+/).filter(Boolean);
  const searched = selectedTasks.filter((task) => terms.every((term) => task.search.includes(term)) && (!prio || computeIssuePriority(task.issue) === prio));
  const counts = countPicTasks(searched);
  const totals = countPicTasks(selectedTasks);
  const visible = sortPicTasks(searched.filter((task) => matchesPicTaskTab(task,tab)),sort);
  const filterKey = JSON.stringify([picId,tab,search,sort,prio]);
  const pagination = usePagination(visible,filterKey);
  const expansionKey = `${filterKey}:${pagination.page}`;
  const pinnedVisible = pinned && visible.some((task) => task.action.id === pinned);
  const expandedId = pinnedVisible ? pinned : expanded?.key === expansionKey ? expanded.id : pagination.rows[0]?.action.id;
  // Arriving from "Tugas Saya": show the tab that holds the action, open its card and scroll to it.
  const pinnedPage = pinnedVisible ? Math.floor(visible.findIndex((task) => task.action.id === pinned) / 8) + 1 : null;
  useEffect(() => { if (pinnedPage && pagination.page !== pinnedPage) pagination.onPageChange(pinnedPage); }, [pinnedPage, pagination.page]);
  useEffect(() => {
    if (!pinnedVisible || pagination.page !== pinnedPage) return undefined;
    const timer = setTimeout(() => document.getElementById(`task-${pinned}`)?.scrollIntoView?.({ behavior: 'smooth', block: 'center' }), 60);
    return () => clearTimeout(timer);
  }, [pinnedVisible, pinned, pagination.page, pinnedPage]);
  const remaining = selectedTasks.filter((task) => task.working).reduce((sum,task) => sum + task.remainingChecks,0);
  const teamTerms = normalizeIssueQuery(teamSearch).split(/\s+/).filter(Boolean);
  const TEAM_SORTS = { overdue: (x) => x.counts.overdue, soon: (x) => x.counts.soon, blocked: (x) => x.counts.blocked, work: (x) => x.counts.work, remaining: (x) => x.counts.remaining, idle: (x) => x.counts.idleDays ?? -1, progress: (x) => -x.counts.progress };
  const teamAll = state.users.filter((user) => assignedIds.has(user.id)).map((user) => ({ user, counts: summarizePicWorkload(tasks.filter((task) => task.action.pic === user.id)) }))
    .filter(({user}) => teamTerms.every((term) => normalizeIssueQuery([user.name,user.title,user.site,user.role].join(' ')).includes(term)));
  const team = [...teamAll].sort((a,b) => TEAM_SORTS[teamSort](b)-TEAM_SORTS[teamSort](a) || b.counts.overdue-a.counts.overdue || b.counts.blocked-a.counts.blocked || b.counts.work-a.counts.work || a.user.name.localeCompare(b.user.name));
  const teamTotal = teamAll.reduce((sum, { counts: c }) => ({ work: sum.work + c.work, soon: sum.soon + c.soon, overdue: sum.overdue + c.overdue, blocked: sum.blocked + c.blocked, review: sum.review + c.review, done: sum.done + c.done, remaining: sum.remaining + c.remaining }), { work: 0, soon: 0, overdue: 0, blocked: 0, review: 0, done: 0, remaining: 0 });
  const teamPagination = usePagination(team,teamSearch);
  useEffect(() => {
    if (!focusRequest) return;
    if (focusRequest.view === 'team') setView('team');
    else {
      setView('tasks'); setTab('work'); setSearch(''); setPrio(''); setSort('attention');
      setPinned(focusRequest.actionId || null);
    }
    onFocusConsumed?.();
  }, [focusRequest?.nonce]);
  const selectPic = (id) => { onSelectPic(id); setView('tasks'); setTab('work'); setSearch(''); setExpanded(null); };
  const reset = () => { setSearch(''); setPrio(''); setSort('attention'); setTab('work'); setExpanded(null); };
  return (
    <div className="space-y-4">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div><p className="text-xs font-bold uppercase tracking-wider text-teal-700">Workspace Harian</p><h1 className="mt-1 text-2xl font-bold text-slate-900">Monitoring Progres &amp; Checklist per PIC</h1><p className="mt-2 text-sm text-slate-500">Pilih PIC, kerjakan tugas aktif, lalu perbarui checklist dan kendalanya.</p></div>
        <div role="group" aria-label="Tampilan checklist" className="relative inline-grid h-11 shrink-0 grid-cols-2 self-start rounded-xl bg-slate-100 p-1 text-xs font-semibold">
          <span aria-hidden="true" className={`absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-lg bg-white shadow-sm ring-1 ring-slate-200 transition-transform duration-300 ease-out motion-reduce:transition-none ${view === 'team' ? 'translate-x-full' : ''}`} />
          <button type="button" onClick={() => (view === 'team' ? setView('tasks') : selectPic(actor.id))} aria-pressed={view === 'tasks'} className={`relative z-10 inline-flex min-w-36 items-center justify-center gap-2 rounded-lg px-4 transition-colors duration-300 ${view === 'tasks' ? 'text-teal-800' : 'text-slate-500 hover:text-slate-800'}`}><UserCheck size={15} /> {picId === actor.id ? 'Tugas Saya' : `Tugas ${pic.name.split(' ')[0]}`}</button>
          <button type="button" onClick={() => setView('team')} aria-pressed={view === 'team'} className={`relative z-10 inline-flex min-w-36 items-center justify-center gap-2 rounded-lg px-4 transition-colors duration-300 ${view === 'team' ? 'text-teal-800' : 'text-slate-500 hover:text-slate-800'}`}><Users size={15} /> Ringkasan Tim</button>
        </div>
      </header>
      {view === 'team' ? (
        <section aria-label="Ringkasan tugas tim" className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-bold text-slate-900">Ringkasan tanggung jawab tim</h2><p className="mt-1 text-xs text-slate-500">Hanya PIC dengan penugasan. Klik Lihat tugas untuk masuk ke workspace PIC tersebut.</p></div><input type="search" aria-label="Cari PIC tim" value={teamSearch} onChange={(event) => setTeamSearch(event.target.value)} placeholder="Cari nama PIC atau lokasi..." className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs sm:w-64" /></div>
          <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr className="border-b border-slate-200 text-slate-500"><th className="px-3 py-3">PIC</th>{[['work','Perlu dikerjakan'],['soon','Segera'],['overdue','Terlambat'],['blocked','Terhambat'],['remaining','Checklist tersisa'],['progress','Progres'],['idle','Terakhir update']].map(([key,label])=><th key={key} aria-sort={teamSort===key?'descending':'none'} className="px-3 py-3"><button type="button" onClick={()=>setTeamSort(key)} className={`font-semibold hover:text-slate-900 ${teamSort===key?'text-teal-700':''}`}>{label}{teamSort===key?' ↓':''}</button></th>)}<th className="px-3 py-3">Verifikasi</th><th className="px-3 py-3">Tugas</th></tr></thead><tbody className="divide-y divide-slate-100">{teamPagination.rows.map(({user,counts:c})=><tr key={user.id} className="hover:bg-slate-50"><td className="px-3 py-3"><p className="font-bold text-slate-900">{user.name}</p><p className="mt-1 text-[11px] text-slate-500">{user.title || user.role}</p></td><td className="px-3 py-3 font-semibold text-slate-700">{c.work}</td><td className={`px-3 py-3 font-semibold ${c.soon?'text-amber-700':'text-slate-700'}`}>{c.soon}</td><td className={`px-3 py-3 font-semibold ${c.overdue?'text-rose-700':'text-slate-700'}`}>{c.overdue}</td><td className={`px-3 py-3 font-semibold ${c.blocked?'text-orange-700':'text-slate-700'}`}>{c.blocked}</td><td className="px-3 py-3 font-semibold text-slate-700">{c.remaining}</td><td className="px-3 py-3 font-semibold text-slate-700">{c.progress}%</td><td className={`px-3 py-3 font-semibold ${c.idleDays!==null&&c.idleDays>=STALE_DAYS?'text-rose-700':'text-slate-700'}`}>{c.idleDays===null?'—':c.idleDays===0?'Hari ini':`${c.idleDays} hari lalu`}</td><td className="px-3 py-3 font-semibold text-slate-700">{c.review}</td><td className="px-3 py-3"><button type="button" aria-label={`Lihat tugas ${user.name}`} onClick={()=>selectPic(user.id)} className="whitespace-nowrap font-semibold text-teal-700 hover:underline">Lihat tugas</button></td></tr>)}</tbody>{teamAll.length>0&&<tfoot><tr className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-900"><td className="px-3 py-3">Total tim</td><td className="px-3 py-3">{teamTotal.work}</td><td className="px-3 py-3">{teamTotal.soon}</td><td className="px-3 py-3">{teamTotal.overdue}</td><td className="px-3 py-3">{teamTotal.blocked}</td><td className="px-3 py-3">{teamTotal.remaining}</td><td className="px-3 py-3" /><td className="px-3 py-3" /><td className="px-3 py-3">{teamTotal.review}</td><td className="px-3 py-3" /></tr></tfoot>}</table></div>
          {!team.length && <p className="py-8 text-center text-sm text-slate-500">Tidak ada PIC sesuai pencarian.</p>}
          <p className="mt-3 text-[11px] text-slate-500">Terlambat dan Terhambat adalah penanda pada tugas yang perlu dikerjakan; satu tugas dapat memiliki keduanya.</p>
          <Pagination {...teamPagination} itemLabel="PIC" ariaLabel="Halaman ringkasan PIC" />
        </section>
      ) : (
        <>
          <section aria-label="Pilihan workspace PIC" className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-bold text-slate-900">Tugas {pic.name}</h2><p className="mt-1 text-xs text-slate-500">{pic.title || pic.role} · {pic.site}</p><p className="mt-2 text-xs text-slate-600"><strong>{totals.work}</strong> action perlu dikerjakan · <strong>{remaining}</strong> checklist tersisa · <strong>{totals.review}</strong> menunggu verifikasi</p></div>{picId !== actor.id && <div className="flex flex-wrap items-center gap-2"><button type="button" onClick={()=>selectPic(actor.id)} className="min-h-10 px-2 text-xs font-semibold text-slate-600 hover:text-slate-900">← Tugas saya</button>{canRemind && <button type="button" onClick={()=>onJumpAiReminder(picId)} title={`Buka Reminder & Laporan dengan draf pesan untuk ${pic.name}`} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-800"><BellRing size={14} /> Ingatkan {pic.name.split(' ')[0]}</button>}</div>}</div>
            <div className="pic-task-filters mt-4">
              <select aria-label="Pilih PIC tugas" value={picId} onChange={(event)=>selectPic(event.target.value)} className="h-11 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-xs">{state.users.filter((user)=>assignedIds.has(user.id)||user.id===actor.id||user.id===picId).map((user)=><option key={user.id} value={user.id}>{user.name} - {user.title || user.role}</option>)}</select>
              <div className="relative min-w-0"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input type="search" aria-label="Cari tugas PIC" value={search} onChange={(event)=>setSearch(event.target.value)} placeholder="Cari action, issue, atau checklist..." className="h-11 w-full min-w-0 rounded-lg border border-slate-200 pl-9 pr-9 text-xs" />{search && <button type="button" aria-label="Hapus pencarian tugas" onClick={()=>setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400"><X size={14} /></button>}</div>
              <select aria-label="Urutkan tugas PIC" value={sort} onChange={(event)=>setSort(event.target.value)} className="h-11 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-xs"><option value="attention">Perlu perhatian dahulu</option><option value="due">Tenggat terdekat</option><option value="priority">Prioritas issue</option><option value="stale">Paling lama tidak diupdate</option></select>
              <select aria-label="Filter prioritas tugas" value={prio} onChange={(event)=>setPrio(event.target.value)} className="h-11 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-xs"><option value="">Semua prioritas</option><option value="P1">P1</option><option value="P2">P2</option><option value="P3">P3</option></select>
            </div>
            <nav aria-label="Status tugas PIC" className="mt-4 flex gap-2 overflow-x-auto pb-1">{PIC_TASK_TABS.map(([key,label])=><button key={key} type="button" aria-pressed={tab===key} onClick={()=>setTab(key)} className={`shrink-0 rounded-lg border px-3 py-2 text-xs font-semibold ${tab===key?'border-teal-600 bg-teal-600 text-white':'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{label} <span className="ml-1 opacity-75">{counts[key]}</span></button>)}</nav>
          </section>
          <div className="flex flex-wrap items-center justify-between gap-2"><p role="status" aria-label="Hasil tugas PIC" className="text-xs text-slate-500">{visible.length} action sesuai tab dan pencarian</p>{(search||prio||sort!=='attention'||tab!=='work')&&<button type="button" onClick={reset} className="text-xs font-semibold text-teal-700 hover:underline">Reset daftar tugas</button>}</div>
          <div className="space-y-3">{pagination.rows.map((task)=><PicTaskCard key={task.action.id} task={task} actor={actor} today={today} users={state.users} onExtendRequest={onExtendRequest} onExtendDecide={onExtendDecide} expanded={expandedId===task.action.id} onExpand={()=>{ setPinned(null); setExpanded({key:expansionKey,id:expandedId===task.action.id?null:task.action.id})}} onOpenIssue={onOpenIssue} onEditAction={onEditAction} onToggleChecklist={onToggleChecklist} onAddChecklistItem={onAddChecklistItem} onQuickStatus={onQuickStatus} />)}</div>
          {!visible.length && <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center"><p className="text-sm font-semibold text-slate-700">Tidak ada tugas pada pilihan ini.</p><p className="mt-2 text-xs text-slate-500">Pilih tab lain, ubah PIC, atau hapus kata pencarian. Action yang selesai sebagian tetap berada di Perlu dikerjakan.</p></div>}
          <Pagination {...pagination} itemLabel="action" ariaLabel="Halaman tugas PIC" />
        </>
      )}
    </div>
  );
}
