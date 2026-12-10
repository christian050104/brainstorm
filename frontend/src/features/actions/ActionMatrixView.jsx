import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import {
  ACTION_QUADRANTS, EFFORT_LEVELS, IMPACT_LEVELS, classifyActionQuadrant,
  computeIssuePriority, computeIssueScore, findUser,
} from '@/lib/domain/opsEngine';
import { normalizeIssueQuery } from '@/lib/domain/issueFilters';
import { ActionStatusBadge, DueBadge, PriorityBadge } from '@/components/ui/Badge';
import { usePagination } from '@/components/ui/Pagination';

const QUADRANTS = ['quick_win', 'strategic', 'tactical', 'reconsider'];
const COLORS = { quick_win: '#0b9188', strategic: '#245b96', tactical: '#0284c7', reconsider: '#94a3b8' };

function ActionCard({ action, issue, users, today, onOpenIssue }) {
  const done = action.checklist.filter((check) => check.done).length;
  const total = action.checklist.length;
  const percent = total ? Math.round(done / total * 100) : 0;
  return (
    <button type="button" onClick={() => onOpenIssue(issue.id)} aria-label={`Detail action ${action.id}: ${action.title}`} className="flex h-full w-full flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3.5 text-left transition hover:border-teal-500">
      <span className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] text-slate-500">{action.id} <span className="text-slate-300">/</span> {issue.id}</span>
        <PriorityBadge issue={issue} />
      </span>
      <span className="flex items-start gap-2"><span className="line-clamp-2 flex-1 text-sm font-bold leading-snug text-slate-900" title={action.title}>{action.title}</span><ArrowUpRight size={15} className="mt-0.5 shrink-0 text-teal-600" /></span>
      <span className="truncate text-xs text-slate-600">PIC: <strong>{findUser(users, action.pic).name}</strong></span>
      <span className="text-[11px] text-slate-500">{IMPACT_LEVELS[action.impactLevel]?.label} · {EFFORT_LEVELS[action.effortLevel]?.label}</span>
      {action.expectedImpact && <span className="line-clamp-2 text-xs leading-relaxed text-slate-600" title={action.expectedImpact}>Estimasi: {action.expectedImpact}</span>}
      <span className="mt-auto block pt-1">
        <span className="mb-1 flex items-center justify-between text-[11px] text-slate-500"><span>Checklist {done}/{total}</span><strong className="text-teal-700">{percent}%</strong></span>
        <span role="progressbar" aria-label={`Progres action ${action.id}`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="block h-1.5 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-teal-600" style={{ width: `${percent}%` }} /></span>
      </span>
      <span className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2"><ActionStatusBadge status={action.status} /><DueBadge dateStr={action.due} done={action.status === 'done' || issue.status === 'closed'} today={today} /></span>
    </button>
  );
}

function QuadrantPanel({ quadrant, actions, issueMap, state, today, pageSize, resetKey, focused, onOpenIssue }) {
  const config = ACTION_QUADRANTS[quadrant];
  const pagination = usePagination(actions, resetKey, pageSize);
  const listRef = useRef(null);
  useEffect(() => { if (listRef.current) listRef.current.scrollTop = 0; }, [resetKey]);
  const changePage = (page) => { pagination.onPageChange(page); if (listRef.current) listRef.current.scrollTop = 0; };
  return (
    <section aria-label={`Kuadran ${config.label}`} className="action-quadrant" style={{ borderTopColor: COLORS[quadrant] }}>
      <header className="shrink-0 space-y-2 border-b border-slate-200 bg-white p-4">
        <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Prioritas kuadran {config.order}</p><h2 className="mt-1 text-base font-bold text-slate-900">{config.label}</h2></div><span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">{actions.length} action</span></div>
        <p className="text-xs font-semibold text-teal-700">{config.subtitle}</p>
        <p className="line-clamp-2 text-xs leading-relaxed text-slate-500" title={config.recommendation}>{config.recommendation}</p>
      </header>
      <div ref={listRef} role="list" aria-label={`Daftar action ${config.label}`} tabIndex={0} className={`action-quadrant-list ${focused ? 'action-quadrant-list-focused' : ''}`}>
        {pagination.rows.length ? pagination.rows.map((action) => <div role="listitem" key={action.id}><ActionCard action={action} issue={issueMap.get(action.issue)} users={state.users} today={today} onOpenIssue={onOpenIssue} /></div>) : <p className="py-8 text-center text-xs text-slate-500">Tidak ada action sesuai filter.</p>}
      </div>
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-3">
        <span className="text-xs text-slate-500" aria-live="polite">{pagination.from}–{pagination.to} dari {pagination.total} action</span>
        <nav aria-label={`Pagination ${config.label}`} className="flex items-center gap-2"><button type="button" aria-label={`Halaman sebelumnya ${config.label}`} disabled={pagination.page === 1} onClick={() => changePage(pagination.page - 1)} className="rounded-md border border-slate-200 p-1.5 hover:bg-slate-50"><ChevronLeft size={15} /></button><span className="text-xs font-semibold text-slate-700">{pagination.page}/{pagination.totalPages}</span><button type="button" aria-label={`Halaman berikutnya ${config.label}`} disabled={pagination.page === pagination.totalPages} onClick={() => changePage(pagination.page + 1)} className="rounded-md border border-slate-200 p-1.5 hover:bg-slate-50"><ChevronRight size={15} /></button></nav>
      </footer>
    </section>
  );
}

export default function ActionMatrixView({ state, today, onOpenIssue }) {
  const [search, setSearch] = useState('');
  const [picFilter, setPicFilter] = useState('');
  const [includeClosed, setIncludeClosed] = useState(false);
  const [focus, setFocus] = useState('all');
  const [sort, setSort] = useState('due');
  const [pageSize, setPageSize] = useState(4);
  const issueMap = useMemo(() => new Map(state.issues.map((issue) => [issue.id, issue])), [state.issues]);
  const assigned = useMemo(() => new Set(state.actions.map((action) => action.pic)), [state.actions]);
  const index = useMemo(() => new Map(state.actions.map((action) => {
    const issue = issueMap.get(action.issue);
    const pic = findUser(state.users, action.pic);
    return [action.id, normalizeIssueQuery([action.id, action.id.replace(/[^a-z0-9]/gi, ''), action.title, issue?.id, issue?.id.replace(/[^a-z0-9]/gi, ''), issue?.title, issue?.location, pic.name, action.expectedImpact, action.blocker, action.nextStep, ...action.checklist.map((check) => check.text)].filter(Boolean).join(' '))];
  })), [state.actions, state.users, issueMap]);
  const query = /^(ISS|ACT)[\s-]*\d+$/i.test(search.trim()) ? search.replace(/[\s-]/g, '').toLowerCase() : normalizeIssueQuery(search);
  const terms = query.split(/\s+/).filter(Boolean);
  const actions = state.actions.filter((action) => {
    const issue = issueMap.get(action.issue);
    return issue && (includeClosed || (issue.status !== 'closed' && action.status !== 'done')) && (!picFilter || action.pic === picFilter) && terms.every((term) => index.get(action.id)?.includes(term));
  }).sort((a,b) => (sort === 'priority' ? computeIssuePriority(issueMap.get(a.issue)).localeCompare(computeIssuePriority(issueMap.get(b.issue))) || computeIssueScore(issueMap.get(b.issue)) - computeIssueScore(issueMap.get(a.issue)) : 0) || a.due.localeCompare(b.due) || a.id.localeCompare(b.id));
  const visible = actions.filter((action) => focus === 'all' || classifyActionQuadrant(action).key === focus);
  const quadrants = focus === 'all' ? QUADRANTS : [focus];
  const resetKey = JSON.stringify([search, picFilter, includeClosed, focus, sort, pageSize]);
  const reset = () => { setSearch(''); setPicFilter(''); setIncludeClosed(false); setFocus('all'); setSort('due'); setPageSize(4); };
  const hasFilters = Boolean(search || picFilter || includeClosed || focus !== 'all' || sort !== 'due' || pageSize !== 4);
  return (
    <div className="space-y-4">
      <div><p className="text-xs font-bold uppercase tracking-wider text-teal-700">Action Improvement</p><h1 className="mt-1 text-2xl font-bold text-slate-900">Matriks Prioritas &amp; Estimasi Dampak Action Improvement</h1><p className="mt-2 text-sm text-slate-500">Bandingkan dampak dan effort, lalu pilih action yang perlu didahulukan. Klik kartu untuk membuka detail issue.</p></div>
      <section aria-label="Filter matriks action" className="action-matrix-toolbar rounded-xl border border-slate-200 bg-white p-4">
        <div className="action-matrix-filter-grid">
          <div className="relative min-w-0"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input type="search" aria-label="Cari action" autoComplete="off" spellCheck={false} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari action, issue, PIC, atau lokasi..." className="h-11 w-full min-w-0 rounded-lg border border-slate-200 bg-white pl-9 pr-9 text-xs" />{search && <button type="button" aria-label="Hapus pencarian action" onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400"><X size={14} /></button>}</div>
          <select aria-label="Filter PIC action" value={picFilter} onChange={(event) => setPicFilter(event.target.value)} className="h-11 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-xs"><option value="">Semua PIC Action</option>{state.users.filter((user) => assigned.has(user.id)).map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}</select>
          <select aria-label="Urutkan action" value={sort} onChange={(event) => setSort(event.target.value)} className="h-11 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-xs"><option value="due">Tenggat terdekat</option><option value="priority">Prioritas issue</option></select>
          <select aria-label="Action per halaman kuadran" value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))} className="h-11 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-xs"><option value={4}>4 action / kuadran</option><option value={8}>8 action / kuadran</option></select>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3"><label className="inline-flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={includeClosed} onChange={(event) => setIncludeClosed(event.target.checked)} />Sertakan action selesai / issue Closed</label><div className="flex items-center gap-3"><p role="status" aria-label="Hasil filter matriks" className="text-xs font-semibold text-slate-700">{visible.length} hasil dari {state.actions.length} action</p>{hasFilters && <button type="button" onClick={reset} className="text-xs font-semibold text-teal-700 hover:underline">Reset filter matriks</button>}</div></div>
        <nav aria-label="Fokus kuadran" className="mt-3 flex gap-2 overflow-x-auto pb-1">{[['all','Semua kuadran'], ...QUADRANTS.map((key) => [key,ACTION_QUADRANTS[key].label])].map(([key,label]) => <button key={key} type="button" aria-pressed={focus === key} onClick={() => setFocus(key)} className={`shrink-0 rounded-lg border px-3 py-2 text-xs font-semibold ${focus === key ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{label} <span className="ml-1 opacity-70">{key === 'all' ? actions.length : actions.filter((action) => classifyActionQuadrant(action).key === key).length}</span></button>)}</nav>
      </section>
      <p className="text-xs text-slate-500">Urutan kuadran menunjukkan dampak/effort action; label P1–P3 menunjukkan prioritas issue induk. Setiap kuadran memiliki pagination sendiri.</p>
      <div className={`action-matrix-grid ${focus !== 'all' ? 'action-matrix-grid-focused' : ''}`}>
        {quadrants.map((quadrant) => <QuadrantPanel key={quadrant} quadrant={quadrant} actions={actions.filter((action) => classifyActionQuadrant(action).key === quadrant)} issueMap={issueMap} state={state} today={today} pageSize={pageSize} resetKey={resetKey} focused={focus !== 'all'} onOpenIssue={onOpenIssue} />)}
      </div>
    </div>
  );
}
