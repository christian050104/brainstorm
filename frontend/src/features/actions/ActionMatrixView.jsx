import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight, Flame, Pencil, Search, X } from 'lucide-react';
import {
  ACTION_QUADRANTS, EFFORT_LEVELS, IMPACT_LEVELS, classifyActionQuadrant, computeActionFocus,
  canEditAction, computeIssuePriority, computeIssueScore, findUser, getIssueEvaluations, hasMeasurableTarget, hasNumber, isTargetMet, shiftDay, summarizeActionAttention,
} from '@/lib/domain/opsEngine';
import { normalizeIssueQuery } from '@/lib/domain/issueFilters';
import { formatKpiNumber, kpiValue } from '@/lib/domain/kpiLive';
import { ActionStatusBadge, DueBadge, PriorityBadge } from '@/components/ui/Badge';
import { usePagination } from '@/components/ui/Pagination';

const QUADRANTS = ['quick_win', 'strategic', 'tactical', 'reconsider'];
const COLORS = { quick_win: '#0b9188', strategic: '#245b96', tactical: '#0284c7', reconsider: '#94a3b8', unrated: '#d97706' };
const FOCUS_LIMIT = 5;
const ATTENTION_CHIPS = [
  ['late', 'Terlambat', 'border-rose-200 bg-rose-50 text-rose-800'],
  ['blocked', 'Terhambat', 'border-amber-200 bg-amber-50 text-amber-900'],
  ['soon', 'Tenggat ≤ 2 hari', 'border-sky-200 bg-sky-50 text-sky-800'],
  ['unrated', 'Belum dinilai', 'border-slate-300 bg-slate-100 text-slate-700'],
];
const matchesAttention = (action, key, today) =>
  !key ||
  (key === 'late' && action.status !== 'done' && action.due < today) ||
  (key === 'blocked' && action.status === 'blocked') ||
  (key === 'soon' && action.status !== 'done' && action.due >= today && action.due <= shiftDay(today, 2)) ||
  (key === 'unrated' && classifyActionQuadrant(action).key === 'unrated');

function RateControl({ action, onRate }) {
  const [open, setOpen] = useState(false);
  const [impact, setImpact] = useState(action.impactLevel || '');
  const [effort, setEffort] = useState(action.effortLevel || '');
  const [busy, setBusy] = useState(false);
  const unrated = !action.impactLevel || !action.effortLevel;
  const field = 'h-8 w-full rounded-md border border-slate-200 bg-white px-2 text-[11px]';
  const save = async () => {
    setBusy(true);
    try {
      if (await onRate(action, { impactLevel: impact, effortLevel: effort })) setOpen(false);
    } finally {
      setBusy(false);
    }
  };
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} aria-label={`${unrated ? 'Nilai' : 'Ubah penilaian'} action ${action.id}`} className={`inline-flex items-center gap-1 text-[11px] font-semibold hover:underline ${unrated ? 'text-amber-700' : 'text-slate-500 hover:text-teal-700'}`}>
        <Pencil size={11} /> {unrated ? 'Nilai dampak & usaha' : 'Ubah penilaian'}
      </button>
    );
  }
  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5">
      <label className="block text-[11px] font-semibold text-slate-600">Dampak
        <select aria-label={`Dampak ${action.id}`} value={impact} onChange={(e) => setImpact(e.target.value)} className={`mt-0.5 ${field}`}><option value="" disabled>Pilih dampak…</option>{Object.entries(IMPACT_LEVELS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
      </label>
      <label className="block text-[11px] font-semibold text-slate-600">Usaha
        <select aria-label={`Usaha ${action.id}`} value={effort} onChange={(e) => setEffort(e.target.value)} className={`mt-0.5 ${field}`}><option value="" disabled>Pilih usaha…</option>{Object.entries(EFFORT_LEVELS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
      </label>
      <div className="flex gap-2">
        <button type="button" disabled={busy || !impact || !effort} onClick={save} className="rounded-md bg-teal-600 px-2.5 py-1 text-[11px] font-bold text-white disabled:opacity-50">{busy ? 'Menyimpan…' : 'Simpan'}</button>
        <button type="button" disabled={busy} onClick={() => setOpen(false)} className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">Batal</button>
      </div>
    </div>
  );
}

function ActionCard({ action, issue, users, today, latestEval, kpi, canRate, onRate, onOpenIssue }) {
  const live = issue.kpiKey ? kpiValue(kpi, issue.kpiKey, issue.kpiScope) : null;
  const liveMet = live && Number.isFinite(live.value) && hasNumber(issue.target) ? (issue.direction === 'down' ? live.value <= issue.target : live.value >= issue.target) : null;
  const done = action.checklist.filter((check) => check.done).length;
  const total = action.checklist.length;
  const percent = total ? Math.round(done / total * 100) : 0;
  const met = latestEval && isTargetMet(issue, latestEval);
  const arrow = issue.direction === 'up' ? '≥' : '≤';
  return (
    <div className="flex h-full w-full flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3.5 text-left transition hover:border-teal-500">
      <button type="button" onClick={() => onOpenIssue(issue.id)} aria-label={`Detail action ${action.id}: ${action.title}`} className="flex flex-1 flex-col gap-2 text-left">
        <span className="flex w-full items-center justify-between gap-2">
          <span className="font-mono text-[11px] text-slate-500">{action.id} <span className="text-slate-300">/</span> {issue.id}</span>
          <PriorityBadge issue={issue} />
        </span>
        <span className="flex items-start gap-2"><span className="line-clamp-2 flex-1 text-sm font-bold leading-snug text-slate-900" title={action.title}>{action.title}</span><ArrowUpRight size={15} className="mt-0.5 shrink-0 text-teal-600" /></span>
        <span className="truncate text-xs text-slate-600">PIC: <strong>{findUser(users, action.pic).name}</strong></span>
        <span className="text-[11px] text-slate-500">{IMPACT_LEVELS[action.impactLevel]?.label || 'Dampak belum dinilai'} · {EFFORT_LEVELS[action.effortLevel]?.label || 'Usaha belum dinilai'}</span>
        {action.expectedImpact && <span className="line-clamp-2 text-xs leading-relaxed text-slate-600" title={action.expectedImpact}>Estimasi: {action.expectedImpact}</span>}
        <span className="text-[11px] text-slate-600" data-testid={`result-${action.id}`}>
          {live && Number.isFinite(live.value) && hasMeasurableTarget(issue) ? (
            <>Angka sistem: <strong className={liveMet ? 'text-emerald-700' : 'text-rose-700'}>{formatKpiNumber(live.value, issue.unit)}</strong> <span className="text-slate-400">(target {arrow} {formatKpiNumber(issue.target, issue.unit)})</span>{liveMet && <span className="ml-1 font-bold text-emerald-700">✓ tercapai</span>}</>
          ) : hasMeasurableTarget(issue) ? (
            <>Hasil issue: <strong>{hasNumber(issue.baseline) ? issue.baseline : '—'}</strong> → <strong className={met ? 'text-emerald-700' : 'text-slate-800'}>{latestEval && hasNumber(latestEval.actual) ? latestEval.actual : 'belum dievaluasi'}</strong>{latestEval && hasNumber(latestEval.actual) && issue.unit ? ` ${issue.unit}` : ''} <span className="text-slate-400">(target {arrow} {issue.target}{issue.unit ? ` ${issue.unit}` : ''})</span>{met && <span className="ml-1 font-bold text-emerald-700">✓ tercapai</span>}</>
          ) : (
            <>Hasil issue: <strong>tanpa target terukur</strong> · {latestEval ? 'sudah dievaluasi' : 'belum dievaluasi'}</>
          )}
        </span>
        <span className="mt-auto block w-full pt-1">
          <span className="mb-1 flex items-center justify-between text-[11px] text-slate-500"><span>Checklist {done}/{total}</span><strong className="text-teal-700">{percent}%</strong></span>
          <span role="progressbar" aria-label={`Progres action ${action.id}`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="block h-1.5 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-teal-600" style={{ width: `${percent}%` }} /></span>
        </span>
        <span className="mt-1 flex w-full flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2"><ActionStatusBadge status={action.status} /><DueBadge dateStr={action.due} done={action.status === 'done' || issue.status === 'closed'} today={today} /></span>
      </button>
      {canRate && <RateControl action={action} onRate={onRate} />}
    </div>
  );
}

function QuadrantPanel({ quadrant, actions, issueMap, state, today, pageSize, resetKey, focused, latestEvals, kpi, actor, onRate, onOpenIssue }) {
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
        {pagination.rows.length ? pagination.rows.map((action) => <div role="listitem" key={action.id}><ActionCard action={action} issue={issueMap.get(action.issue)} users={state.users} today={today} latestEval={latestEvals.get(action.issue)} kpi={kpi} canRate={Boolean(onRate) && canEditAction(issueMap.get(action.issue), action, actor) && issueMap.get(action.issue).status !== 'closed'} onRate={onRate} onOpenIssue={onOpenIssue} /></div>) : <p className="py-8 text-center text-xs text-slate-500">Tidak ada action sesuai filter.</p>}
      </div>
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-4 py-3">
        <span className="text-xs text-slate-500" aria-live="polite">{pagination.from}–{pagination.to} dari {pagination.total} action</span>
        <nav aria-label={`Pagination ${config.label}`} className="flex items-center gap-2"><button type="button" aria-label={`Halaman sebelumnya ${config.label}`} disabled={pagination.page === 1} onClick={() => changePage(pagination.page - 1)} className="rounded-md border border-slate-200 p-1.5 hover:bg-slate-50"><ChevronLeft size={15} /></button><span className="text-xs font-semibold text-slate-700">{pagination.page}/{pagination.totalPages}</span><button type="button" aria-label={`Halaman berikutnya ${config.label}`} disabled={pagination.page === pagination.totalPages} onClick={() => changePage(pagination.page + 1)} className="rounded-md border border-slate-200 p-1.5 hover:bg-slate-50"><ChevronRight size={15} /></button></nav>
      </footer>
    </section>
  );
}

const GRID_IMPACT = ['high', 'medium', 'low'];
const GRID_EFFORT = ['low', 'medium', 'high'];
const CELL_TONE = { quick_win: 'bg-emerald-100 text-emerald-900 border-emerald-300', strategic: 'bg-indigo-100 text-indigo-900 border-indigo-300', tactical: 'bg-sky-100 text-sky-900 border-sky-200', reconsider: 'bg-slate-100 text-slate-700 border-slate-300' };

function ImpactEffortGrid({ actions, cell, onPick }) {
  const count = (impact, effort) => actions.filter((a) => a.impactLevel === impact && a.effortLevel === effort).length;
  return (
    <details aria-label="Peta dampak dan usaha" open={Boolean(cell)} className="rounded-xl border border-slate-200 bg-white p-4">
      <summary className="cursor-pointer text-sm font-bold text-slate-900">Peta dampak × usaha <span className="text-[11px] font-normal text-slate-500">· klik sel untuk memfilter</span></summary>
      <div className="mt-3 grid grid-cols-[auto_repeat(3,minmax(0,1fr))] gap-1.5 text-center text-[11px]">
        <span />
        {GRID_EFFORT.map((effort) => <span key={effort} className="pb-1 font-semibold text-slate-500">{EFFORT_LEVELS[effort].label.split(' (')[0]}</span>)}
        {GRID_IMPACT.map((impact) => (
          <React.Fragment key={impact}>
            <span className="flex items-center pr-2 text-right font-semibold text-slate-500">{IMPACT_LEVELS[impact].label}</span>
            {GRID_EFFORT.map((effort) => {
              const n = count(impact, effort);
              const active = cell?.impact === impact && cell?.effort === effort;
              const tone = CELL_TONE[classifyActionQuadrant({ impactLevel: impact, effortLevel: effort }).key];
              return (
                <button key={effort} type="button" disabled={!n} aria-pressed={active} aria-label={`${IMPACT_LEVELS[impact].label}, ${EFFORT_LEVELS[effort].label}: ${n} action`} onClick={() => onPick(active ? null : { impact, effort })} className={`rounded-lg border py-2.5 text-lg font-extrabold transition disabled:cursor-default disabled:opacity-40 ${tone} ${active ? 'ring-2 ring-teal-600 ring-offset-1' : n ? 'hover:brightness-95' : ''}`}>{n}</button>
              );
            })}
          </React.Fragment>
        ))}
      </div>
    </details>
  );
}

export default function ActionMatrixView({ state, today, actor = null, kpi = null, onRateAction = null, onOpenIssue }) {
  const [issueFilter, setIssueFilter] = useState('');
  const [regionFilter, setRegionFilter] = useState('');
  const [search, setSearch] = useState('');
  const [picFilter, setPicFilter] = useState('');
  const [includeClosed, setIncludeClosed] = useState(false);
  const [focus, setFocus] = useState('all');
  const [attention, setAttention] = useState('');
  const [cell, setCell] = useState(null); // { impact, effort } picked on the grid
  const latestEvals = useMemo(() => new Map(state.issues.map((issue) => [issue.id, getIssueEvaluations(state, issue.id)[0]])), [state]);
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
  const baseActions = state.actions.filter((action) => {
    const issue = issueMap.get(action.issue);
    return issue && (includeClosed || (issue.status !== 'closed' && action.status !== 'done')) && (!picFilter || action.pic === picFilter) && (!issueFilter || issue.id === issueFilter) && (!regionFilter || issue.region === regionFilter) && matchesAttention(action, attention, today) && terms.every((term) => index.get(action.id)?.includes(term));
  }).sort((a,b) => (sort === 'priority' ? computeIssuePriority(issueMap.get(a.issue)).localeCompare(computeIssuePriority(issueMap.get(b.issue))) || computeIssueScore(issueMap.get(b.issue)) - computeIssueScore(issueMap.get(a.issue)) : 0) || a.due.localeCompare(b.due) || a.id.localeCompare(b.id));
  const actions = cell ? baseActions.filter((a) => a.impactLevel === cell.impact && a.effortLevel === cell.effort) : baseActions;
  const visible = actions.filter((action) => focus === 'all' || classifyActionQuadrant(action).key === focus);
  const unratedCount = actions.filter((action) => classifyActionQuadrant(action).key === 'unrated').length;
  const allQuadrants = unratedCount ? [...QUADRANTS, 'unrated'] : QUADRANTS;
  const quadrants = focus === 'all' ? allQuadrants : [focus];
  // Chips count all open work (ignoring the chip filter itself) so numbers stay stable while filtering.
  const attentionSummary = summarizeActionAttention(state.actions.filter((action) => { const issue = issueMap.get(action.issue); return issue && issue.status !== 'closed' && (!picFilter || action.pic === picFilter); }), today);
  const mineCount = actor ? state.actions.filter((a) => a.pic === actor.id && a.status !== 'done' && issueMap.get(a.issue)?.status !== 'closed').length : 0;
  const focusList = actions
    .filter((action) => action.status !== 'done' && issueMap.get(action.issue).status !== 'closed')
    .map((action) => ({ action, issue: issueMap.get(action.issue), ...computeActionFocus(action, issueMap.get(action.issue), today) }))
    .sort((a, b) => b.score - a.score || a.action.due.localeCompare(b.action.due) || a.action.id.localeCompare(b.action.id))
    .slice(0, FOCUS_LIMIT);
  const resetKey = JSON.stringify([search, picFilter, issueFilter, regionFilter, includeClosed, focus, sort, pageSize, attention, cell]);
  const openIssues = state.issues.filter((issue) => issue.status !== 'closed');
  const regions = [...new Set(openIssues.map((issue) => issue.region).filter(Boolean))].sort();
  const withoutAction = openIssues.filter((issue) => !state.actions.some((a) => a.issue === issue.id)).sort((a, b) => computeIssuePriority(a).localeCompare(computeIssuePriority(b)) || a.id.localeCompare(b.id));
  const reset = () => { setSearch(''); setPicFilter(''); setIssueFilter(''); setRegionFilter(''); setIncludeClosed(false); setFocus('all'); setSort('due'); setPageSize(4); setAttention(''); setCell(null); };
  const hasFilters = Boolean(search || picFilter || issueFilter || regionFilter || includeClosed || focus !== 'all' || sort !== 'due' || pageSize !== 4 || attention || cell);
  return (
    <div className="space-y-4">
      <div><p className="text-xs font-bold uppercase tracking-wider text-teal-700">Action Improvement</p><h1 className="mt-1 text-2xl font-bold text-slate-900">Prioritas Action</h1><p className="mt-2 text-sm text-slate-500">Mulai dari daftar "Kerjakan ini dulu". Klik kartu untuk membuka issue-nya.</p></div>
      <section aria-label="Ringkasan perhatian action" className="flex flex-wrap items-center gap-2">
        {ATTENTION_CHIPS.map(([key, label, tone]) => (
          <button key={key} type="button" aria-pressed={attention === key} onClick={() => setAttention(attention === key ? '' : key)} className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${tone} ${attention === key ? 'ring-2 ring-offset-1 ring-teal-600' : 'hover:brightness-95'}`}>
            {label}<span className="rounded-full bg-white/80 px-1.5 text-[11px] font-extrabold">{attentionSummary[key]}</span>
          </button>
        ))}
        {attention && <button type="button" onClick={() => setAttention('')} className="text-xs font-semibold text-teal-700 hover:underline">Tampilkan semua</button>}
        {actor && mineCount > 0 && (
          <button type="button" aria-pressed={picFilter === actor.id} onClick={() => setPicFilter(picFilter === actor.id ? '' : actor.id)} className={`ml-auto inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${picFilter === actor.id ? 'border-teal-600 bg-teal-600 text-white' : 'border-teal-300 bg-white text-teal-800 hover:bg-teal-50'}`}>
            Action saya<span className="rounded-full bg-white/80 px-1.5 text-[11px] font-extrabold text-teal-900">{mineCount}</span>
          </button>
        )}
      </section>
      {withoutAction.length > 0 && (
        <section aria-label="Issue belum punya action" className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
          <h2 className="text-sm font-bold text-slate-900">{withoutAction.length} issue belum punya action</h2>
          <p className="mt-0.5 text-[11px] text-slate-600">Buka issue-nya, lalu klik "Tambah action". Form menyediakan ide action sesuai akar masalahnya.</p>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {withoutAction.map((issue) => (
              <li key={issue.id}>
                <button type="button" onClick={() => onOpenIssue(issue.id)} className="inline-flex max-w-xs items-center gap-1.5 rounded-full border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-teal-500">
                  <PriorityBadge issue={issue} /><span className="font-mono">{issue.id}</span><span className="truncate">{issue.title}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-label="Fokus sekarang" className="rounded-xl border border-orange-200 bg-gradient-to-br from-orange-50 to-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="inline-flex items-center gap-2 text-sm font-bold text-slate-900"><Flame size={16} className="text-orange-600" />Kerjakan ini dulu</h2><p className="text-[11px] text-slate-500">Diurutkan dari dampak & usaha, prioritas issue, keterlambatan, dan hambatan.</p></div>
        {focusList.length ? (
          <ol className="mt-3 grid gap-2 lg:grid-cols-2">
            {focusList.map(({ action, issue, reasons }, index) => (
              <li key={action.id}>
                <button type="button" onClick={() => onOpenIssue(issue.id)} aria-label={`Fokus ${index + 1}: ${action.title}`} className="flex w-full items-start gap-3 rounded-lg border border-slate-200 bg-white p-3 text-left transition hover:border-orange-400">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-orange-600 text-xs font-extrabold text-white">{index + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-slate-900" title={action.title}>{action.title}</span>
                    <span className="mt-0.5 block truncate text-[11px] text-slate-500">{action.id} · {issue.id} · PIC {findUser(state.users, action.pic).name}</span>
                    <span className="mt-1.5 flex flex-wrap gap-1">{reasons.map((reason) => <span key={reason} className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">{reason}</span>)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        ) : <p className="mt-3 text-xs text-slate-500">Tidak ada action terbuka pada filter ini.</p>}
      </section>
      <section aria-label="Filter matriks action" className="action-matrix-toolbar rounded-xl border border-slate-200 bg-white p-4">
        <div className="action-matrix-filter-grid">
          <div className="relative min-w-0"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input type="search" aria-label="Cari action" autoComplete="off" spellCheck={false} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari action, issue, PIC, atau lokasi..." className="h-11 w-full min-w-0 rounded-lg border border-slate-200 bg-white pl-9 pr-9 text-xs" />{search && <button type="button" aria-label="Hapus pencarian action" onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400"><X size={14} /></button>}</div>
          <select aria-label="Filter PIC action" value={picFilter} onChange={(event) => setPicFilter(event.target.value)} className="h-11 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-xs"><option value="">Semua PIC</option>{state.users.filter((user) => assigned.has(user.id)).map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}</select>
          <select aria-label="Filter issue action" value={issueFilter} onChange={(event) => setIssueFilter(event.target.value)} className="h-11 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-xs"><option value="">Semua issue</option>{openIssues.map((issue) => <option key={issue.id} value={issue.id}>{issue.id} · {issue.title.slice(0, 50)}</option>)}</select>
          {regions.length > 0 && <select aria-label="Filter region action" value={regionFilter} onChange={(event) => setRegionFilter(event.target.value)} className="h-11 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-xs"><option value="">Semua region</option>{regions.map((r) => <option key={r} value={r}>{r}</option>)}</select>}
          <select aria-label="Urutkan action" value={sort} onChange={(event) => setSort(event.target.value)} className="h-11 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-xs"><option value="due">Tenggat terdekat</option><option value="priority">Prioritas issue</option></select>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3"><label className="inline-flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={includeClosed} onChange={(event) => setIncludeClosed(event.target.checked)} />Sertakan action selesai / issue Closed</label><div className="flex items-center gap-3"><p role="status" aria-label="Hasil filter matriks" className="text-xs font-semibold text-slate-700">{visible.length} hasil dari {state.actions.length} action</p>{hasFilters && <button type="button" onClick={reset} className="text-xs font-semibold text-teal-700 hover:underline">Reset filter matriks</button>}</div></div>
        <nav aria-label="Fokus kuadran" className="mt-3 flex gap-2 overflow-x-auto pb-1">{[['all','Semua kuadran'], ...allQuadrants.map((key) => [key,ACTION_QUADRANTS[key].label])].map(([key,label]) => <button key={key} type="button" aria-pressed={focus === key} onClick={() => setFocus(key)} className={`shrink-0 rounded-lg border px-3 py-2 text-xs font-semibold ${focus === key ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{label} <span className="ml-1 opacity-70">{key === 'all' ? actions.length : actions.filter((action) => classifyActionQuadrant(action).key === key).length}</span></button>)}</nav>
      </section>
      <ImpactEffortGrid actions={baseActions} cell={cell} onPick={setCell} />
      <p className="text-xs text-slate-500">Kelompok di bawah dibentuk dari dampak & usaha action; label P1–P3 adalah prioritas issue-nya.</p>
      <div className={`action-matrix-grid ${focus !== 'all' ? 'action-matrix-grid-focused' : ''}`}>
        {quadrants.map((quadrant) => <QuadrantPanel key={quadrant} quadrant={quadrant} actions={actions.filter((action) => classifyActionQuadrant(action).key === quadrant)} issueMap={issueMap} state={state} today={today} pageSize={pageSize} resetKey={resetKey} focused={focus !== 'all'} latestEvals={latestEvals} kpi={kpi} actor={actor} onRate={onRateAction} onOpenIssue={onOpenIssue} />)}
      </div>
    </div>
  );
}
