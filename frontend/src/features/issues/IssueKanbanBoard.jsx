import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, AlertCircle } from 'lucide-react';
import { ISSUE_STATUS, computeIssuePriority, computeIssueScore } from '@/lib/domain/opsEngine';
import { usePagination } from '@/components/ui/Pagination';
import { IssueStatusBadge } from '@/components/ui/Badge';
import IssueKanbanCard from '@/features/issues/IssueKanbanCard';

const updateTime = (value) => value ? Date.parse(/(Z|[+-]\d{2}:\d{2})$/.test(value) ? value : `${value}+07:00`) || 0 : 0;

function BoardColumn({ status, issues, state, today, pageSize, resetKey, focused, onOpenIssue }) {
  const listRef = useRef(null);
  const pagination = usePagination(issues, resetKey, pageSize);
  useEffect(() => { if (listRef.current) listRef.current.scrollTop = 0; }, [resetKey]);
  const label = ISSUE_STATUS[status].short;
  const changePage = (page) => {
    pagination.onPageChange(page);
    if (listRef.current) listRef.current.scrollTop = 0;
  };
  return (
    <section aria-label={label} className={`kanban-column ${focused ? 'kanban-column-focused' : ''}`}>
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 p-3">
        <IssueStatusBadge status={status} />
        <span className="rounded-full bg-white px-2 py-1 text-xs font-bold text-slate-700">{issues.length}</span>
      </header>
      <div ref={listRef} role="list" aria-label={`Daftar issue ${label}`} tabIndex={0} className="kanban-card-list">
        {pagination.rows.length ? pagination.rows.map((issue) => <div role="listitem" key={issue.id}><IssueKanbanCard compact state={state} issue={issue} today={today} onOpenIssue={onOpenIssue} /></div>) : <p className="py-8 text-center text-xs text-slate-500">Tidak ada issue sesuai filter.</p>}
      </div>
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white p-3">
        <span className="text-[11px] text-slate-500" aria-live="polite">{pagination.from}–{pagination.to} dari {pagination.total}</span>
        <nav className="flex items-center gap-2" aria-label={`Pagination ${label}`}>
          <button type="button" aria-label={`Halaman sebelumnya ${label}`} disabled={pagination.page === 1} onClick={() => changePage(pagination.page - 1)} className="rounded-md border border-slate-200 p-1.5 hover:bg-slate-50"><ChevronLeft size={15} /></button>
          <span className="text-[11px] font-semibold text-slate-700">{pagination.page}/{pagination.totalPages}</span>
          <button type="button" aria-label={`Halaman berikutnya ${label}`} disabled={pagination.page === pagination.totalPages} onClick={() => changePage(pagination.page + 1)} className="rounded-md border border-slate-200 p-1.5 hover:bg-slate-50"><ChevronRight size={15} /></button>
        </nav>
      </footer>
    </section>
  );
}

export default function IssueKanbanBoard({ issues, state, today, filterKey, onOpenIssue, statusFilter, onStatusChange, hasExternalFilters = false, onResetFilters }) {
  const [localStatus, setLocalStatus] = useState('all');
  const focusStatus = statusFilter === undefined ? localStatus : statusFilter || 'all';
  const setFocusStatus = (value) => {
    if (onStatusChange) onStatusChange(value === 'all' ? '' : value);
    else setLocalStatus(value);
  };
  const [sort, setSort] = useState('priority');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [pageSize, setPageSize] = useState(8);
  const overdue = (issue) => issue.status !== 'closed' && issue.due < today;
  const candidates = issues.filter((issue) => !overdueOnly || overdue(issue)).slice().sort((a, b) => {
    if (sort === 'updated') return updateTime(b.updatedAt) - updateTime(a.updatedAt) || a.id.localeCompare(b.id);
    if (sort === 'due') return a.due.localeCompare(b.due) || a.id.localeCompare(b.id);
    return computeIssuePriority(a).localeCompare(computeIssuePriority(b)) || computeIssueScore(b) - computeIssueScore(a) || a.due.localeCompare(b.due) || a.id.localeCompare(b.id);
  });
  const visible = candidates.filter((issue) => focusStatus === 'all' || issue.status === focusStatus);
  const statuses = focusStatus === 'all' ? Object.keys(ISSUE_STATUS) : [focusStatus];
  const resetKey = JSON.stringify([filterKey, sort, overdueOnly, pageSize, focusStatus]);
  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p role="status" aria-label="Hasil filter papan" className="text-sm font-bold text-slate-900">{visible.length} hasil dari {state.issues.length} issue <span className="text-xs font-normal text-slate-500">· {visible.filter((issue) => issue.status !== 'closed' && computeIssuePriority(issue) === 'P1').length} P1 belum closed · {visible.filter(overdue).length} issue terlambat</span></p>
            <p className="mt-1 text-xs text-slate-500">Maksimal {pageSize} kartu per halaman di tiap status. Scroll hanya di dalam kolom; klik status untuk fokus.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs"><input type="checkbox" checked={overdueOnly} onChange={(event) => setOverdueOnly(event.target.checked)} /><AlertCircle size={14} className="text-rose-600" /> Hanya terlambat</label>
            <select aria-label="Urutkan papan" value={sort} onChange={(event) => setSort(event.target.value)} className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs"><option value="priority">Prioritas dahulu</option><option value="due">Tenggat terdekat</option><option value="updated">Update terbaru</option></select>
            <select aria-label="Kartu per halaman kolom" value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))} className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs">{[4,8,12].map((size) => <option key={size} value={size}>{size} kartu / kolom</option>)}</select>
            {(hasExternalFilters || focusStatus !== 'all' || overdueOnly || sort !== 'priority' || pageSize !== 8) && <button type="button" onClick={() => { setFocusStatus('all'); setOverdueOnly(false); setSort('priority'); setPageSize(8); onResetFilters?.(); }} className="h-10 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50">Reset semua filter</button>}
          </div>
        </div>
        <nav aria-label="Fokus status papan" className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {[['all', 'Semua Status'], ...Object.entries(ISSUE_STATUS).map(([key, config]) => [key, config.short])].map(([key, label]) => <button key={key} type="button" aria-pressed={focusStatus === key} onClick={() => setFocusStatus(key)} className={`shrink-0 rounded-lg border px-3 py-2 text-xs font-semibold ${focusStatus === key ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>{label} <span className="ml-1 opacity-80">{key === 'all' ? candidates.length : candidates.filter((issue) => issue.status === key).length}</span></button>)}
        </nav>
      </div>
      <div className="kanban-board" aria-label="Papan status issue" tabIndex={0}>
        {statuses.map((status) => <BoardColumn key={status} status={status} issues={visible.filter((issue) => issue.status === status)} state={state} today={today} pageSize={pageSize} resetKey={resetKey} focused={focusStatus !== 'all'} onOpenIssue={onOpenIssue} />)}
      </div>
    </div>
  );
}
