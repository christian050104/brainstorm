import Pagination, { usePagination } from '@/components/ui/Pagination';
import IssueKanbanBoard from '@/features/issues/IssueKanbanBoard';
import IssueGroupDetail from '@/features/issues/IssueGroupDetail';
import { buildIssueSearchIndex, filterIssueList } from '@/lib/domain/issueFilters';
import React, { useMemo, useState } from 'react';
import { Filter, Kanban, LayoutList, MapPin, PieChart, Plus, Search, X } from 'lucide-react';
import {
  ISSUE_CATEGORIES,
  ISSUE_STATUS,
  ROOT_CAUSES,
  SOURCE_TYPES,
  computeIssuePriority,
  computeIssueProgress,
  computeIssueScore,
  findUser,
} from '@/lib/domain/opsEngine';
import {
  CadenceBadge,
  DualProgressBar,
  DueBadge,
  IssueStatusBadge,
  PriorityBadge,
  SourceBadge,
} from '@/components/ui/Badge';

export default function IssueMappingView({
  state,
  today,
  initialFilters = {},
  onOpenIssue,
  onNewIssue,
}) {
  const [viewMode, setViewMode] = useState('table'); // 'table' | 'kanban' | 'map'
  const [search, setSearch] = useState(initialFilters.search || '');
  const [statusFilter, setStatusFilter] = useState(initialFilters.status || '');
  const [categoryFilter, setCategoryFilter] = useState(initialFilters.category || '');
  const [sourceFilter, setSourceFilter] = useState(initialFilters.source || '');
  const [picFilter, setPicFilter] = useState(initialFilters.pic || '');
  const [prioFilter, setPrioFilter] = useState(initialFilters.priority || '');
  const [selectedGroup, setSelectedGroup] = useState(null);

  const [boardReset, setBoardReset] = useState(0);
  const searchIndex = useMemo(() => buildIssueSearchIndex(state), [state.issues, state.actions, state.users]);
  const relatedUserIds = useMemo(() => new Set([...searchIndex.values()].flatMap((entry) => [...entry.pics])), [searchIndex]);
  const filteredIssues = useMemo(() => filterIssueList(state, {
    search, status: statusFilter, category: categoryFilter, source: sourceFilter, pic: picFilter, priority: prioFilter,
  }, { ignoreStatus: viewMode === 'kanban', index: searchIndex }), [state, searchIndex, search, statusFilter, categoryFilter, sourceFilter, picFilter, prioFilter, viewMode]);

  const filterKey = JSON.stringify([search, statusFilter, categoryFilter, sourceFilter, picFilter, prioFilter]);
  const pagination = usePagination(filteredIssues, filterKey);

  const hasFilters = Boolean(search || statusFilter || categoryFilter || sourceFilter || picFilter || prioFilter);

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('');
    setCategoryFilter('');
    setSourceFilter('');
    setPicFilter('');
    setPrioFilter('');
    setSelectedGroup(null);
    setBoardReset((value) => value + 1);
  };

  const locations = Array.from(new Set(filteredIssues.map((issue) => issue.location)));
  const categories = Array.from(new Set([...ISSUE_CATEGORIES, ...filteredIssues.map((issue) => issue.category)]));
  const rootCauses = Array.from(new Set([...ROOT_CAUSES, ...filteredIssues.map((issue) => issue.rootCause).filter(Boolean)]));
  const groupIssues = selectedGroup ? filteredIssues.filter((issue) => issue[selectedGroup.field] === selectedGroup.value) : [];
  const groupProps = (field, value, label, kind, count) => ({
    type: 'button',
    disabled: count === 0,
    'aria-haspopup': 'dialog',
    'aria-label': `Lihat ${count} issue: ${label}`,
    'aria-controls': selectedGroup ? 'issue-group-details' : undefined,
    'aria-expanded': selectedGroup?.field === field && selectedGroup?.value === value,
    onClick: () => {
      setSelectedGroup({ field, value, label, kind });
    },
  });
  const closeGroup = () => {
    setSelectedGroup(null);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
            Solusi Pain Point #1 · Pemetaan Masalah Terstruktur
          </span>
          <h1 className="text-2xl font-bold text-slate-900 mt-0.5">Pemetaan &amp; Register Issue Operasional</h1>
          <p className="text-sm text-slate-600 mt-1">
            Petakan setiap issue berdasarkan lokasi/site, sumber temuan (data/tools vs interview SPV, TL, Agent), akar
            masalah, serta target indikator yang terukur.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 no-print">
          <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-xs font-semibold">
            <button
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 transition ${
                viewMode === 'table' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <LayoutList className="h-3.5 w-3.5" /> Register
            </button>
            <button
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 transition ${
                viewMode === 'kanban' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Kanban className="h-3.5 w-3.5" /> Papan Alur
            </button>
            <button
              onClick={() => setViewMode('map')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 transition ${
                viewMode === 'map' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <PieChart className="h-3.5 w-3.5" /> Peta Sebaran
            </button>
          </div>
          <button
            onClick={onNewIssue}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-teal-700 transition"
          >
            <Plus className="h-4 w-4" /> Catat Issue
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="issue-filter-panel rounded-xl border border-slate-200 bg-white p-4 shadow-xs no-print">
        <div className={`issue-filter-grid ${viewMode === 'kanban' ? 'issue-filter-grid-board' : ''}`}>
          <div className="issue-filter-search relative min-w-0">
            <Search aria-hidden="true" className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              autoComplete="off"
              spellCheck={false}
              aria-label="Cari issue"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari issue, action, PIC, lokasi, atau checklist..."
              title="Gabungkan kata kunci, misalnya Apul PTP. Bisa mencari ID issue/action atau nama PIC."
              className="issue-filter-control rounded-lg border border-slate-300 pl-9 pr-9 text-xs focus:border-teal-600 focus:outline-none"
            />
            {search && <button type="button" aria-label="Hapus pencarian" onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"><X size={14} /></button>}
          </div>

          {viewMode !== 'kanban' && <select
            aria-label="Filter status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="issue-filter-control rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-700"
          >
            <option value="">Semua Status</option>
            {Object.entries(ISSUE_STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.short}
              </option>
            ))}
          </select>}

          <select
            aria-label="Filter sumber temuan"
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="issue-filter-control rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-700"
          >
            <option value="">Semua Sumber Temuan</option>
            {Object.entries(SOURCE_TYPES).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter kategori"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="issue-filter-control rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-700"
          >
            <option value="">Semua Kategori</option>
            {ISSUE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

            <select
              aria-label="Filter PIC"
              title="Pemilik issue, pemeriksa, atau PIC action"
            value={picFilter}
              onChange={(e) => setPicFilter(e.target.value)}
              className="issue-filter-control rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-700"
            >
              <option value="">Semua PIC terkait</option>
              {state.users.filter((user) => relatedUserIds.has(user.id) || user.id === picFilter).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter prioritas"
            value={prioFilter}
              onChange={(e) => setPrioFilter(e.target.value)}
              className="issue-filter-control rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-700"
            >
              <option value="">P1–P3</option>
              <option value="P1">P1</option>
              <option value="P2">P2</option>
              <option value="P3">P3</option>
            </select>
        </div>

        {hasFilters && viewMode !== 'kanban' && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <Filter className="h-3.5 w-3.5 text-teal-600" />
              Menampilkan <strong>{filteredIssues.length}</strong> dari {state.issues.length} issue
            </span>
            <button
              onClick={clearFilters}
              className="inline-flex items-center gap-1 font-semibold text-rose-700 hover:underline"
            >
              <X className="h-3.5 w-3.5" /> Reset Filter
            </button>
          </div>
        )}
      </div>

      {/* Mode 1: Register Table */}
      {viewMode === 'table' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          {filteredIssues.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Tidak ada issue yang cocok dengan filter pencarian saat ini.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 pr-3">Issue &amp; Pemetaan Lokasi</th>
                    <th className="py-2.5 px-2">Sumber Data / Interview &amp; Akar Masalah</th>
                    <th className="py-2.5 px-2">Prioritas</th>
                    <th className="py-2.5 px-2">Pemilik &amp; Ritme</th>
                    <th className="py-2.5 px-2">Checklist vs Target</th>
                    <th className="py-2.5 pl-2">Tenggat &amp; Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagination.rows.map((issue) => {
                    const prog = computeIssueProgress(state, issue.id);
                    const owner = findUser(state.users, issue.owner);
                    return (
                      <tr key={issue.id} className="hover:bg-slate-50/80 transition">
                        <td className="py-3.5 pr-3 align-top max-w-xs">
                          <button
                            onClick={() => onOpenIssue(issue.id)}
                            className="text-left font-bold text-sm text-slate-900 hover:text-teal-700 hover:underline leading-snug"
                          >
                            {issue.title}
                          </button>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                            <span className="font-mono font-semibold text-slate-700">{issue.id}</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-0.5 text-slate-700 font-medium">
                              <MapPin className="h-3 w-3 text-teal-600" />
                              {issue.location}
                            </span>
                            <span>·</span>
                            <span>{issue.category}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-2 align-top max-w-[230px]">
                          <SourceBadge sourceType={issue.sourceType} />
                          <div className="mt-1 text-[11px] font-medium text-slate-700 leading-snug">
                            {issue.sourceDetail || '—'}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">Akar: {issue.rootCause || '—'}</div>
                        </td>
                        <td className="py-3.5 px-2 align-top whitespace-nowrap">
                          <PriorityBadge issue={issue} showScore scoreValue={computeIssueScore(issue)} />
                          <div className="mt-1 text-[10px] text-slate-500">
                            I:{issue.impact} · U:{issue.urgency} · E:{issue.effort}
                          </div>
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
          <Pagination {...pagination} />
        </div>
      )}

      {viewMode === 'kanban' && <IssueKanbanBoard key={boardReset} issues={filteredIssues} state={state} today={today} filterKey={filterKey} statusFilter={statusFilter} onStatusChange={setStatusFilter} hasExternalFilters={hasFilters} onResetFilters={clearFilters} onOpenIssue={onOpenIssue} />}

      {/* Click a mapping group to inspect related issues without losing the map or filters. */}
      {viewMode === 'map' && (
        <div className="space-y-5">
          <p className="text-xs text-slate-500">Klik kelompok untuk melihat issue terkait, lalu klik judul issue untuk membuka detail. Jumlah mengikuti filter aktif, termasuk Closed jika status tidak dibatasi.</p>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-bold text-slate-900">Kategori Issue</h2>
              <p className="mb-4 mt-1 text-xs text-slate-500">Telusuri masalah berdasarkan bidang operasional.</p>
              <div className="space-y-2">
                {categories.map((category) => {
                  const count = filteredIssues.filter((issue) => issue.category === category).length;
                  return <button key={category} {...groupProps('category', category, category, 'Kategori Issue', count)} className="group flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 text-left hover:border-teal-500 hover:bg-teal-50 aria-expanded:border-teal-500 aria-expanded:bg-teal-50"><span className="text-xs font-semibold text-slate-700">{category}</span><span className="shrink-0 text-xs font-bold text-teal-700">{count} issue &rarr;</span></button>;
                })}
              </div>
            </section>
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-bold text-slate-900">Sebaran per Lokasi / Site Operasional</h2>
              <p className="mb-4 mt-1 text-xs text-slate-500">Lihat daftar issue pada lokasi yang dipilih.</p>
              <div className="space-y-2">
                {locations.length === 0 && <p className="py-4 text-xs text-slate-500">Tidak ada lokasi sesuai filter.</p>}
                {locations.map((location) => {
                  const items = filteredIssues.filter((issue) => issue.location === location);
                  return <button key={location} {...groupProps('location', location, location, 'Lokasi / Site', items.length)} className="w-full space-y-2 rounded-lg border border-slate-200 p-3 text-left hover:border-teal-500 hover:bg-teal-50 aria-expanded:border-teal-500 aria-expanded:bg-teal-50"><span className="flex items-start justify-between gap-3"><span className="text-xs font-semibold text-slate-700">{location}</span><span className="shrink-0 text-xs font-bold text-teal-700">{items.length} issue &rarr;</span></span><span className="block text-[11px] text-slate-500">P1: {items.filter((issue) => computeIssuePriority(issue) === 'P1').length} | Belum Closed: {items.filter((issue) => issue.status !== 'closed').length} | Closed: {items.filter((issue) => issue.status === 'closed').length}</span></button>;
                })}
              </div>
            </section>
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-bold text-slate-900">Peta Akar Masalah (Root Cause)</h2>
              <p className="mb-4 mt-1 text-xs text-slate-500">Klik akar masalah untuk menelusuri issue penyebabnya.</p>
              <div className="space-y-2">
                {rootCauses.map((cause) => {
                  const count = filteredIssues.filter((issue) => issue.rootCause === cause).length;
                  const percentage = filteredIssues.length ? count / filteredIssues.length * 100 : 0;
                  return <button key={cause} {...groupProps('rootCause', cause, cause, 'Akar Masalah', count)} className="w-full rounded-lg border border-transparent p-3 text-left hover:border-teal-500 hover:bg-teal-50 aria-expanded:border-teal-500 aria-expanded:bg-teal-50"><span className="mb-2 flex items-center justify-between gap-3 text-xs"><span className="font-medium text-slate-700">{cause}</span><span className="shrink-0 font-bold text-slate-900">{count} issue &rarr;</span></span><span className="block h-1.5 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-indigo-500" style={{ width: `${percentage}%` }} /></span></button>;
                })}
              </div>
            </section>
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="text-sm font-bold text-slate-900">Sumber Temuan: Data/Tools vs Interview</h2>
              <p className="mb-4 mt-1 text-xs text-slate-500">Telusuri issue dari data, interview, atau observasi.</p>
              <div className="space-y-2">
                {Object.entries(SOURCE_TYPES).map(([key, config]) => {
                  const count = filteredIssues.filter((issue) => issue.sourceType === key).length;
                  return <button key={key} {...groupProps('sourceType', key, config.label, 'Sumber Temuan', count)} className="w-full rounded-lg border border-slate-200 p-3 text-left hover:border-teal-500 hover:bg-teal-50 aria-expanded:border-teal-500 aria-expanded:bg-teal-50"><span className="flex items-center justify-between gap-3"><SourceBadge sourceType={key} /><span className="shrink-0 text-xs font-bold text-slate-900">{count} issue &rarr;</span></span><span className="mt-2 block text-[11px] text-slate-500">{config.hint}</span></button>;
                })}
              </div>
            </section>
          </div>
          {selectedGroup && <IssueGroupDetail group={selectedGroup} issues={groupIssues} filterKey={filterKey} state={state} today={today} onOpenIssue={onOpenIssue} onClose={closeGroup} />}
        </div>
      )}
    </div>
  );
}
