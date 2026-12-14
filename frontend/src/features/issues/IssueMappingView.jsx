import Pagination, { usePagination } from '@/components/ui/Pagination';
import IssueKanbanBoard from '@/features/issues/IssueKanbanBoard';
import IssueGroupDetail from '@/features/issues/IssueGroupDetail';
import LocationDistribution from '@/features/issues/LocationDistribution';
import { buildIssueSearchIndex, filterIssueList } from '@/lib/domain/issueFilters';
import React, { useEffect, useMemo, useState } from 'react';
import { Bookmark, Download, Filter, Kanban, LayoutList, MapPin, PieChart, Plus, Search, X } from 'lucide-react';
import {
  ISSUE_CATEGORIES,
  ISSUE_STATUS,
  ROOT_CAUSES,
  SOURCE_TYPES,
  CADENCE_OPTIONS,
  computeIssuePriority,
  computeIssueProgress,
  computeIssueScore,
  findUser,
  ISSUE_SORTS,
  issueAgeDays,
  matchesIssueAttention,
  sortIssues,
  summarizeIssueAttention,
  summarizeLocationCoverage,
} from '@/lib/domain/opsEngine';
import {
  CadenceBadge,
  DualProgressBar,
  DueBadge,
  IssueStatusBadge,
  PriorityBadge,
  SourceBadge,
} from '@/components/ui/Badge';

const PRESET_KEY = 'momentum:issue-filter-presets';
const HEATMAP_PREVIEW = 8;

export default function IssueMappingView({
  state,
  today,
  initialFilters = {},
  onOpenIssue,
  onNewIssue,
  suspended = false,
}) {
  const [viewMode, setViewMode] = useState('table'); // 'table' | 'kanban' | 'map'
  const [search, setSearch] = useState(initialFilters.search || '');
  const [statusFilter, setStatusFilter] = useState(initialFilters.status || '');
  const [categoryFilter, setCategoryFilter] = useState(initialFilters.category || '');
  const [sourceFilter, setSourceFilter] = useState(initialFilters.source || '');
  const [picFilter, setPicFilter] = useState(initialFilters.pic || '');
  const [prioFilter, setPrioFilter] = useState(initialFilters.priority || '');
  const [cadenceFilter, setCadenceFilter] = useState(initialFilters.cadence ? String(initialFilters.cadence) : '');
  const [selectedGroup, setSelectedGroup] = useState(null);
  const [heatmapExpanded, setHeatmapExpanded] = useState(false);

  const [boardReset, setBoardReset] = useState(0);
  const searchIndex = useMemo(() => buildIssueSearchIndex(state), [state.issues, state.actions, state.users]);
  const relatedUserIds = useMemo(() => new Set([...searchIndex.values()].flatMap((entry) => [...entry.pics])), [searchIndex]);
  const [attention, setAttention] = useState(''); // 'overdue' | 'noAction' | 'review' | 'blocked'
  const [sortMode, setSortMode] = useState('priority');
  const withAction = useMemo(() => new Set(state.actions.map((action) => action.issue)), [state.actions]);
  const attentionSummary = useMemo(() => summarizeIssueAttention(state, today), [state.issues, state.actions, today]);
  const baseFiltered = useMemo(() => filterIssueList(state, {
    search, status: statusFilter, category: categoryFilter, source: sourceFilter, pic: picFilter, priority: prioFilter, cadence: cadenceFilter,
  }, { ignoreStatus: viewMode === 'kanban', index: searchIndex }), [state, searchIndex, search, statusFilter, categoryFilter, sourceFilter, picFilter, prioFilter, cadenceFilter, viewMode]);
  const filteredIssues = useMemo(
    () => sortIssues(attention ? baseFiltered.filter((issue) => matchesIssueAttention(issue, attention, today, withAction)) : baseFiltered, sortMode),
    [baseFiltered, attention, today, withAction, sortMode]
  );

  const openFromList = (id) => onOpenIssue(id, filteredIssues.map((issue) => issue.id));
  const filterKey = JSON.stringify([search, statusFilter, categoryFilter, sourceFilter, picFilter, prioFilter, cadenceFilter, attention, sortMode]);
  const pagination = usePagination(filteredIssues, filterKey);

  const hasFilters = Boolean(search || statusFilter || categoryFilter || sourceFilter || picFilter || prioFilter || cadenceFilter || attention);

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('');
    setCategoryFilter('');
    setSourceFilter('');
    setPicFilter('');
    setPrioFilter('');
    setCadenceFilter('');
    setAttention('');
    setSelectedGroup(null);
    setBoardReset((value) => value + 1);
  };

  const coverage = useMemo(() => summarizeLocationCoverage(filteredIssues), [filteredIssues]);

  // Saved filter presets live in this browser only.
  const [presets, setPresets] = useState([]);
  const [presetName, setPresetName] = useState('');
  const [namingPreset, setNamingPreset] = useState(false);
  useEffect(() => {
    try { setPresets(JSON.parse(window.localStorage.getItem(PRESET_KEY) || '[]')); } catch { setPresets([]); }
  }, []);
  const persistPresets = (next) => {
    setPresets(next);
    try { window.localStorage.setItem(PRESET_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  };
  const currentFilters = { search, status: statusFilter, category: categoryFilter, source: sourceFilter, pic: picFilter, priority: prioFilter, cadence: cadenceFilter, attention, sort: sortMode };
  const savePreset = () => {
    const name = presetName.trim();
    if (!name) return;
    persistPresets([...presets.filter((p) => p.name !== name), { name, filters: currentFilters }].slice(-8));
    setPresetName('');
    setNamingPreset(false);
  };
  const applyPreset = ({ filters: f }) => {
    setSearch(f.search || ''); setStatusFilter(f.status || ''); setCategoryFilter(f.category || '');
    setSourceFilter(f.source || ''); setPicFilter(f.pic || ''); setPrioFilter(f.priority || ''); setCadenceFilter(f.cadence ? String(f.cadence) : '');
    setAttention(f.attention || ''); setSortMode(ISSUE_SORTS[f.sort] ? f.sort : 'priority');
  };

  const [exporting, setExporting] = useState(false);
  const exportExcel = async () => {
    setExporting(true);
    try {
      const { exportIssuesXlsx } = await import('@/features/reports/workbookExport');
      const buffer = await exportIssuesXlsx(state, filteredIssues, today);
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `register-issue-${today}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } finally {
      setExporting(false);
    }
  };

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
          {onNewIssue && (
            <button
              onClick={onNewIssue}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-teal-700 transition"
            >
              <Plus className="h-4 w-4" /> Catat Issue
            </button>
          )}
        </div>
      </div>

      {/* Where do things stand? Clickable counts of what needs attention (active issues). */}
      <div role="group" aria-label="Ringkasan perhatian issue" className="flex flex-wrap items-center gap-2 no-print">
        {[
          ['overdue', 'Lewat tenggat', 'border-rose-200 bg-rose-50 text-rose-800'],
          ['noAction', 'Belum ada action', 'border-amber-200 bg-amber-50 text-amber-900'],
          ['review', 'Menunggu review close', 'border-indigo-200 bg-indigo-50 text-indigo-800'],
          ['blocked', 'Sedang terhambat', 'border-orange-200 bg-orange-50 text-orange-900'],
        ].map(([key, label, tone]) => (
          <button key={key} type="button" aria-pressed={attention === key} onClick={() => setAttention(attention === key ? '' : key)} className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${tone} ${attention === key ? 'ring-2 ring-offset-1 ring-teal-600' : 'hover:brightness-95'}`}>
            {label}<span className="rounded-full bg-white/80 px-1.5 text-[11px] font-extrabold">{attentionSummary[key]}</span>
          </button>
        ))}
        <div className="ml-auto flex items-center gap-2">
          {viewMode === 'table' && (
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600">
              Urutkan
              <select aria-label="Urutkan issue" value={sortMode} onChange={(e) => setSortMode(e.target.value)} className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs font-medium text-slate-700">
                {Object.entries(ISSUE_SORTS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
          )}
          <button type="button" onClick={exportExcel} disabled={filteredIssues.length === 0 || exporting} title="Unduh issue yang sedang ditampilkan (sesuai filter) sebagai Excel" className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            <Download className="h-3.5 w-3.5" /> {exporting ? 'Menyiapkan…' : 'Ekspor Excel'}
          </button>
        </div>
      </div>

      {(presets.length > 0 || hasFilters) && (
        <div className="flex flex-wrap items-center gap-2 text-xs no-print" aria-label="Filter tersimpan" role="group">
          {presets.length > 0 && <span className="font-semibold text-slate-500">Filter tersimpan:</span>}
          {presets.map((preset) => (
            <span key={preset.name} className="inline-flex items-center overflow-hidden rounded-full border border-slate-300 bg-white">
              <button type="button" onClick={() => applyPreset(preset)} className="px-3 py-1 font-semibold text-slate-700 hover:bg-slate-50">{preset.name}</button>
              <button type="button" aria-label={`Hapus filter tersimpan ${preset.name}`} onClick={() => persistPresets(presets.filter((p) => p.name !== preset.name))} className="border-l border-slate-200 px-2 py-1 text-slate-400 hover:text-rose-700"><X size={12} /></button>
            </span>
          ))}
          {hasFilters && !namingPreset && <button type="button" onClick={() => setNamingPreset(true)} className="inline-flex items-center gap-1 rounded-full border border-dashed border-teal-500 px-3 py-1 font-semibold text-teal-700 hover:bg-teal-50"><Bookmark className="h-3 w-3" /> Simpan filter ini</button>}
          {namingPreset && (
            <span className="inline-flex items-center gap-1.5">
              <input aria-label="Nama filter" autoFocus value={presetName} onChange={(e) => setPresetName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); savePreset(); } if (e.key === 'Escape') setNamingPreset(false); }} maxLength={30} placeholder="Nama filter" className="h-8 rounded-lg border border-slate-300 px-2 text-xs" />
              <button type="button" onClick={savePreset} className="h-8 rounded-lg bg-teal-600 px-3 font-semibold text-white hover:bg-teal-700">Simpan</button>
              <button type="button" onClick={() => setNamingPreset(false)} className="h-8 px-2 font-semibold text-slate-500">Batal</button>
            </span>
          )}
        </div>
      )}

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
              title="Prioritas = seberapa penting issue (dari skor Dampak & Urgensi)"
              value={prioFilter}
              onChange={(e) => setPrioFilter(e.target.value)}
              className="issue-filter-control rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-700"
            >
              <option value="">Prioritas: P1–P3</option>
              <option value="P1">P1 · Kritis</option>
              <option value="P2">P2 · Penting</option>
              <option value="P3">P3 · Bisa menunggu</option>
            </select>
            <select
              aria-label="Filter ritme evaluasi"
              title="Ritme evaluasi = seberapa sering issue ditinjau (Daily · Weekly · Biweekly)"
              value={cadenceFilter}
              onChange={(e) => setCadenceFilter(e.target.value)}
              className="issue-filter-control rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-700"
            >
              <option value="">Ritme: Semua</option>
              {Object.entries(CADENCE_OPTIONS).map(([days, c]) => (
                <option key={days} value={days}>{c.full}</option>
              ))}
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
                            onClick={() => openFromList(issue.id)}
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
                          {issueAgeDays(issue, today) !== null && issue.status !== 'closed' && (
                            <div className="text-[10px] text-slate-500" title={`Dicatat ${issue.createdAt.slice(0, 10)}`}>Umur {issueAgeDays(issue, today)} hari</div>
                          )}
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

      {viewMode === 'kanban' && <IssueKanbanBoard key={boardReset} issues={filteredIssues} state={state} today={today} filterKey={filterKey} statusFilter={statusFilter} onStatusChange={setStatusFilter} hasExternalFilters={hasFilters} onResetFilters={clearFilters} onOpenIssue={openFromList} />}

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
            <LocationDistribution issues={filteredIssues} groupProps={groupProps} />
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
          <section className="rounded-xl border border-slate-200 bg-white p-5" aria-label="Peta panas lokasi dan sumber temuan">
            <h2 className="text-sm font-bold text-slate-900">Peta Panas: Lokasi × Sumber Temuan</h2>
            <p className="mb-4 mt-1 text-xs text-slate-500">Issue aktif (belum Closed). Lokasi yang hanya terpetakan dari satu sumber perlu dikonfirmasi lewat sumber lain agar tidak bias.</p>
            {coverage.length === 0 ? <p className="py-4 text-xs text-slate-500">Tidak ada issue aktif sesuai filter.</p> : (
              <>
              <div className={`overflow-x-auto ${heatmapExpanded ? 'max-h-[28rem] overflow-y-auto overscroll-contain' : ''}`}>
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-white">
                    <tr className="text-left text-[11px] uppercase tracking-wider text-slate-500">
                      <th className="py-2 pr-3">Lokasi</th>
                      {Object.entries(SOURCE_TYPES).map(([key, config]) => <th key={key} className="px-2 py-2 text-center">{config.label}</th>)}
                      <th className="py-2 pl-2 text-center">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(heatmapExpanded ? coverage : coverage.slice(0, HEATMAP_PREVIEW)).map((row) => (
                      <tr key={row.location}>
                        <td className="py-2 pr-3 font-semibold text-slate-700">
                          {row.location}
                          {row.singleSource && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">Hanya 1 sumber</span>}
                        </td>
                        {Object.keys(SOURCE_TYPES).map((key) => {
                          const n = row.bySource[key] || 0;
                          const shade = n === 0 ? 'bg-slate-50 text-slate-300' : n >= 4 ? 'bg-teal-600 text-white' : n >= 2 ? 'bg-teal-300 text-teal-950' : 'bg-teal-100 text-teal-900';
                          return <td key={key} className="px-1 py-1 text-center"><span className={`inline-flex h-8 w-full min-w-10 items-center justify-center rounded-md font-bold ${shade}`}>{n}</span></td>;
                        })}
                        <td className="py-2 pl-2 text-center font-extrabold text-slate-900">{row.total}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {coverage.length > HEATMAP_PREVIEW && (
                <button
                  type="button"
                  onClick={() => setHeatmapExpanded((v) => !v)}
                  aria-expanded={heatmapExpanded}
                  className="mt-2 w-full rounded-lg border border-dashed border-slate-300 py-1.5 text-xs font-semibold text-teal-700 hover:border-teal-500 hover:bg-teal-50"
                >
                  {heatmapExpanded ? `Ringkas ke ${HEATMAP_PREVIEW} lokasi teratas` : `Tampilkan semua lokasi (${coverage.length}) · ${coverage.length - HEATMAP_PREVIEW} lainnya`}
                </button>
              )}
              </>
            )}
          </section>
          {selectedGroup && !suspended && <IssueGroupDetail group={selectedGroup} issues={groupIssues} filterKey={filterKey} state={state} today={today} onOpenIssue={(id) => onOpenIssue(id, groupIssues.map((issue) => issue.id))} onClose={closeGroup} />}
        </div>
      )}
    </div>
  );
}
