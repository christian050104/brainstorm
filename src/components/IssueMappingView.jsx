import Pagination, { usePagination } from './Pagination';
import React, { useState } from 'react';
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
  getIssueActions,
} from '../domain/opsEngine';
import {
  CadenceBadge,
  DualProgressBar,
  DueBadge,
  IssueStatusBadge,
  PriorityBadge,
  SourceBadge,
} from './Badge';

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
  const [categoryFilter, setCategoryFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [picFilter, setPicFilter] = useState('');
  const [prioFilter, setPrioFilter] = useState('');

  const filteredIssues = state.issues
    .filter((i) => {
      if (search.trim()) {
        const hay = [i.id, i.title, i.location, i.category, i.sourceDetail, i.rootCause, i.metric]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(search.trim().toLowerCase())) return false;
      }
      if (statusFilter && i.status !== statusFilter) return false;
      if (categoryFilter && i.category !== categoryFilter) return false;
      if (sourceFilter && i.sourceType !== sourceFilter) return false;
      if (prioFilter && computeIssuePriority(i) !== prioFilter) return false;
      if (picFilter) {
        const involved =
          i.owner === picFilter ||
          i.reviewer === picFilter ||
          getIssueActions(state, i.id).some((a) => a.pic === picFilter);
        if (!involved) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const pa = computeIssuePriority(a);
      const pb = computeIssuePriority(b);
      return pa.localeCompare(pb) || computeIssueScore(b) - computeIssueScore(a) || a.due.localeCompare(b.due);
    });

  const pagination = usePagination(filteredIssues, JSON.stringify([search, statusFilter, categoryFilter, sourceFilter, picFilter, prioFilter]));

  const hasFilters = Boolean(search || statusFilter || categoryFilter || sourceFilter || picFilter || prioFilter);

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('');
    setCategoryFilter('');
    setSourceFilter('');
    setPicFilter('');
    setPrioFilter('');
  };

  const locations = Array.from(new Set(state.issues.map((i) => i.location)));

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
        <div className="flex items-center gap-2 no-print">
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
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs no-print">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari ID, judul issue, lokasi, sumber tools/interview..."
              className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-xs focus:border-teal-600 focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700"
          >
            <option value="">Semua Status</option>
            {Object.entries(ISSUE_STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.short}
              </option>
            ))}
          </select>

          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700"
          >
            <option value="">Semua Sumber Temuan</option>
            {Object.entries(SOURCE_TYPES).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700"
          >
            <option value="">Semua Kategori</option>
            {ISSUE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <select
              value={picFilter}
              onChange={(e) => setPicFilter(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-700"
            >
              <option value="">Semua PIC</option>
              {state.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
            <select
              value={prioFilter}
              onChange={(e) => setPrioFilter(e.target.value)}
              className="w-22 rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs text-slate-700"
            >
              <option value="">P1–P3</option>
              <option value="P1">P1</option>
              <option value="P2">P2</option>
              <option value="P3">P3</option>
            </select>
          </div>
        </div>

        {hasFilters && (
          <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-600">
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

      {/* Mode 2: Kanban Flow Board */}
      {viewMode === 'kanban' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-5">
          {Object.entries(ISSUE_STATUS).map(([statusKey, cfg]) => {
            const colItems = filteredIssues.filter((i) => i.status === statusKey);
            return (
              <div key={statusKey} className="rounded-xl border border-slate-200 bg-slate-100/70 p-3 flex flex-col">
                <div className="flex items-center justify-between px-1 pb-2.5 border-b border-slate-200">
                  <IssueStatusBadge status={statusKey} />
                  <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-slate-700 border border-slate-200">
                    {colItems.length}
                  </span>
                </div>
                <div className="mt-3 space-y-2.5 flex-1">
                  {colItems.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-xs text-slate-400">
                      Kosong
                    </div>
                  ) : (
                    colItems.map((issue) => {
                      const prog = computeIssueProgress(state, issue.id);
                      return (
                        <button
                          key={issue.id}
                          onClick={() => onOpenIssue(issue.id)}
                          className="w-full text-left rounded-lg border border-slate-200 bg-white p-3 shadow-2xs hover:border-teal-500 transition space-y-2"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono text-[11px] font-bold text-slate-500">{issue.id}</span>
                            <PriorityBadge issue={issue} />
                          </div>
                          <div className="text-xs font-bold text-slate-900 leading-snug">{issue.title}</div>
                          <div className="flex flex-wrap gap-1">
                            <SourceBadge sourceType={issue.sourceType} />
                            <CadenceBadge cadence={issue.cadence} />
                          </div>
                          <div className="text-[11px] text-slate-500">{issue.location}</div>
                          <DualProgressBar progress={prog} issue={issue} />
                          <div className="pt-1 flex items-center justify-between border-t border-slate-100 text-[11px]">
                            <span className="font-medium text-slate-700">
                              {findUser(state.users, issue.owner).name}
                            </span>
                            <DueBadge dateStr={issue.due} done={issue.status === 'closed'} today={today} />
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Mode 3: Issue Mapping Analytics (Location x Root Cause x Source) */}
      {viewMode === 'map' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900 mb-1">Sebaran per Lokasi / Site Operasional</h2>
            <p className="text-xs text-slate-500 mb-4">Melihat konsentrasi masalah aktif pada tiap lokasi/tim</p>
            <div className="space-y-3">
              {locations.map((loc) => {
                const subset = filteredIssues.filter((i) => i.location === loc);
                const p1Count = subset.filter((i) => computeIssuePriority(i) === 'P1').length;
                return (
                  <div key={loc} className="rounded-lg border border-slate-200 p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">{loc}</span>
                      <span className="text-xs font-bold text-teal-700">{subset.length} issue</span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] text-slate-600">
                      <span>P1 Kritis: <strong>{p1Count}</strong></span>
                      <span>·</span>
                      <span>Aktif: <strong>{subset.filter((i) => i.status !== 'closed').length}</strong></span>
                      <span>·</span>
                      <span>Closed: <strong>{subset.filter((i) => i.status === 'closed').length}</strong></span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900 mb-1">Peta Akar Masalah (Root Cause)</h2>
            <p className="text-xs text-slate-500 mb-4">Mengelompokkan masalah sistemik agar solusi tepat sasaran</p>
            <div className="space-y-3">
              {ROOT_CAUSES.map((rc) => {
                const count = filteredIssues.filter((i) => i.rootCause === rc).length;
                const pct = filteredIssues.length ? Math.round((count / filteredIssues.length) * 100) : 0;
                return (
                  <div key={rc}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-slate-700 font-medium">{rc}</span>
                      <span className="font-bold text-slate-900">{count}</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full rounded-full bg-indigo-500" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900 mb-1">Sumber Temuan: Data/Tools vs Interview</h2>
            <p className="text-xs text-slate-500 mb-4">Memastikan suara SPV, TL, Agent &amp; data lapangan terintegrasi</p>
            <div className="space-y-2.5">
              {Object.entries(SOURCE_TYPES).map(([k, cfg]) => {
                const items = filteredIssues.filter((i) => i.sourceType === k);
                return (
                  <div key={k} className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                    <div className="flex items-center justify-between">
                      <SourceBadge sourceType={k} />
                      <span className="text-xs font-extrabold text-slate-900">{items.length} issue</span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">{cfg.hint}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
