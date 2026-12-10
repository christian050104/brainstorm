import React, { useMemo, useState } from 'react';
import { BellRing, Search, UserCheck, Users, X } from 'lucide-react';
import { findUser } from '@/lib/domain/opsEngine';
import { normalizeIssueQuery } from '@/lib/domain/issueFilters';
import { PIC_TASK_TABS, buildPicTasks, countPicTasks, matchesPicTaskTab, sortPicTasks } from '@/lib/domain/picTasks';
import Pagination, { usePagination } from '@/components/ui/Pagination';
import PicTaskCard from '@/features/pic-tasks/PicTaskCard';

export default function PicChecklistView({ state, actor, today, selectedPicId, onSelectPic, onOpenIssue, onEditAction, onToggleChecklist, onAddChecklistItem, onQuickStatus, onJumpAiReminder }) {
  const [view, setView] = useState(() => !selectedPicId && ['Admin','OM','Management'].includes(actor.role) ? 'team' : 'tasks');
  const [tab, setTab] = useState('work');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('attention');
  const [teamSearch, setTeamSearch] = useState('');
  const [expanded, setExpanded] = useState(null);
  const tasks = useMemo(() => buildPicTasks(state,today), [state,today]);
  const picId = state.users.some((user) => user.id === selectedPicId) ? selectedPicId : actor.id;
  const pic = findUser(state.users,picId);
  const assignedIds = useMemo(() => new Set(tasks.map((task) => task.action.pic)), [tasks]);
  const selectedTasks = tasks.filter((task) => task.action.pic === picId);
  const query = /^(ISS|ACT)[\s-]*\d+$/i.test(search.trim()) ? search.replace(/[\s-]/g, '').toLowerCase() : normalizeIssueQuery(search);
  const terms = query.split(/\s+/).filter(Boolean);
  const searched = selectedTasks.filter((task) => terms.every((term) => task.search.includes(term)));
  const counts = countPicTasks(searched);
  const totals = countPicTasks(selectedTasks);
  const visible = sortPicTasks(searched.filter((task) => matchesPicTaskTab(task,tab)),sort);
  const filterKey = JSON.stringify([picId,tab,search,sort]);
  const pagination = usePagination(visible,filterKey);
  const expansionKey = `${filterKey}:${pagination.page}`;
  const expandedId = expanded?.key === expansionKey ? expanded.id : pagination.rows[0]?.action.id;
  const remaining = selectedTasks.filter((task) => task.working).reduce((sum,task) => sum + task.remainingChecks,0);
  const teamTerms = normalizeIssueQuery(teamSearch).split(/\s+/).filter(Boolean);
  const team = state.users.filter((user) => assignedIds.has(user.id)).map((user) => ({ user, counts:countPicTasks(tasks.filter((task) => task.action.pic === user.id)) }))
    .filter(({user}) => teamTerms.every((term) => normalizeIssueQuery([user.name,user.title,user.site,user.role].join(' ')).includes(term)))
    .sort((a,b) => b.counts.overdue-a.counts.overdue || b.counts.blocked-a.counts.blocked || b.counts.work-a.counts.work || a.user.name.localeCompare(b.user.name));
  const teamPagination = usePagination(team,teamSearch);
  const selectPic = (id) => { onSelectPic(id); setView('tasks'); setTab('work'); setSearch(''); setExpanded(null); };
  const reset = () => { setSearch(''); setSort('attention'); setTab('work'); setExpanded(null); };
  return (
    <div className="space-y-4">
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div><p className="text-xs font-bold uppercase tracking-wider text-teal-700">Workspace Harian</p><h1 className="mt-1 text-2xl font-bold text-slate-900">Monitoring Progres &amp; Checklist per PIC</h1><p className="mt-2 text-sm text-slate-500">Pilih PIC, kerjakan tugas aktif, lalu perbarui checklist dan kendalanya.</p></div>
        <div className="flex flex-wrap gap-2"><button type="button" onClick={() => selectPic(actor.id)} aria-pressed={view==='tasks' && picId===actor.id} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 text-xs font-semibold text-teal-800"><UserCheck size={15} /> Tugas Saya</button><button type="button" onClick={() => setView('team')} aria-pressed={view==='team'} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"><Users size={15} /> Ringkasan Tim</button></div>
      </header>
      {view === 'team' ? (
        <section aria-label="Ringkasan tugas tim" className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-bold text-slate-900">Ringkasan tanggung jawab tim</h2><p className="mt-1 text-xs text-slate-500">Hanya PIC dengan penugasan. Klik Lihat tugas untuk masuk ke workspace PIC tersebut.</p></div><input type="search" aria-label="Cari PIC tim" value={teamSearch} onChange={(event) => setTeamSearch(event.target.value)} placeholder="Cari nama PIC atau lokasi..." className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs sm:w-64" /></div>
          <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead><tr className="border-b border-slate-200 text-slate-500">{['PIC','Perlu dikerjakan','Terlambat','Terhambat','Verifikasi','Action selesai','Arsip Closed','Tugas'].map((label)=><th key={label} className="px-3 py-3">{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{teamPagination.rows.map(({user,counts:summary})=><tr key={user.id} className="hover:bg-slate-50"><td className="px-3 py-3"><p className="font-bold text-slate-900">{user.name}</p><p className="mt-1 text-[11px] text-slate-500">{user.title || user.role}</p></td>{['work','overdue','blocked','review','done','archive'].map((key)=><td key={key} className={`px-3 py-3 font-semibold ${key==='overdue'&&summary[key]?'text-rose-700':'text-slate-700'}`}>{summary[key]}</td>)}<td className="px-3 py-3"><button type="button" aria-label={`Lihat tugas ${user.name}`} onClick={()=>selectPic(user.id)} className="whitespace-nowrap font-semibold text-teal-700 hover:underline">Lihat tugas</button></td></tr>)}</tbody></table></div>
          {!team.length && <p className="py-8 text-center text-sm text-slate-500">Tidak ada PIC sesuai pencarian.</p>}
          <p className="mt-3 text-[11px] text-slate-500">Terlambat dan Terhambat adalah penanda pada tugas yang perlu dikerjakan; satu tugas dapat memiliki keduanya.</p>
          <Pagination {...teamPagination} itemLabel="PIC" ariaLabel="Halaman ringkasan PIC" />
        </section>
      ) : (
        <>
          <section aria-label="Pilihan workspace PIC" className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-bold text-slate-900">Tugas {pic.name}</h2><p className="mt-1 text-xs text-slate-500">{pic.title || pic.role} · {pic.site}</p><p className="mt-2 text-xs text-slate-600"><strong>{totals.work}</strong> action perlu dikerjakan · <strong>{remaining}</strong> checklist tersisa · <strong>{totals.review}</strong> menunggu verifikasi</p></div><button type="button" onClick={()=>onJumpAiReminder(picId)} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-800"><BellRing size={14} /> Siapkan pengingat PIC</button></div>
            <div className="pic-task-filters mt-4">
              <select aria-label="Pilih PIC tugas" value={picId} onChange={(event)=>selectPic(event.target.value)} className="h-11 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-xs">{state.users.filter((user)=>assignedIds.has(user.id)||user.id===actor.id||user.id===picId).map((user)=><option key={user.id} value={user.id}>{user.name} - {user.title || user.role}</option>)}</select>
              <div className="relative min-w-0"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input type="search" aria-label="Cari tugas PIC" value={search} onChange={(event)=>setSearch(event.target.value)} placeholder="Cari action, issue, atau checklist..." className="h-11 w-full min-w-0 rounded-lg border border-slate-200 pl-9 pr-9 text-xs" />{search && <button type="button" aria-label="Hapus pencarian tugas" onClick={()=>setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400"><X size={14} /></button>}</div>
              <select aria-label="Urutkan tugas PIC" value={sort} onChange={(event)=>setSort(event.target.value)} className="h-11 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-xs"><option value="attention">Perlu perhatian dahulu</option><option value="due">Tenggat terdekat</option><option value="priority">Prioritas issue</option></select>
            </div>
            <nav aria-label="Status tugas PIC" className="mt-4 flex gap-2 overflow-x-auto pb-1">{PIC_TASK_TABS.map(([key,label])=><button key={key} type="button" aria-pressed={tab===key} onClick={()=>setTab(key)} className={`shrink-0 rounded-lg border px-3 py-2 text-xs font-semibold ${tab===key?'border-teal-600 bg-teal-600 text-white':'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{label} <span className="ml-1 opacity-75">{counts[key]}</span></button>)}</nav>
          </section>
          <div className="flex flex-wrap items-center justify-between gap-2"><p role="status" aria-label="Hasil tugas PIC" className="text-xs text-slate-500">{visible.length} action sesuai tab dan pencarian</p>{(search||sort!=='attention'||tab!=='work')&&<button type="button" onClick={reset} className="text-xs font-semibold text-teal-700 hover:underline">Reset daftar tugas</button>}</div>
          <div className="space-y-3">{pagination.rows.map((task)=><PicTaskCard key={task.action.id} task={task} actor={actor} today={today} expanded={expandedId===task.action.id} onExpand={()=>setExpanded({key:expansionKey,id:expandedId===task.action.id?null:task.action.id})} onOpenIssue={onOpenIssue} onEditAction={onEditAction} onToggleChecklist={onToggleChecklist} onAddChecklistItem={onAddChecklistItem} onQuickStatus={onQuickStatus} />)}</div>
          {!visible.length && <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center"><p className="text-sm font-semibold text-slate-700">Tidak ada tugas pada pilihan ini.</p><p className="mt-2 text-xs text-slate-500">Pilih tab lain, ubah PIC, atau hapus kata pencarian. Action yang selesai sebagian tetap berada di Perlu dikerjakan.</p></div>}
          <Pagination {...pagination} itemLabel="action" ariaLabel="Halaman tugas PIC" />
        </>
      )}
    </div>
  );
}
