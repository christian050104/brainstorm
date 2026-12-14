import React from 'react';
import {
  ACTION_STATUS,
  CADENCE_OPTIONS,
  ISSUE_STATUS,
  ROLES,
  SOURCE_TYPES,
  classifyActionQuadrant,
  computeIssuePriority,
  dayDiff,
  formatDateID,
  localDay,
} from '@/lib/domain/opsEngine';

const TONE_MAP = {
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
  teal: 'bg-teal-50 text-teal-800 border-teal-200',
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  rose: 'bg-rose-50 text-rose-800 border-rose-200',
  indigo: 'bg-indigo-50 text-indigo-800 border-indigo-200',
};

export function IssueStatusBadge({ status }) {
  const cfg = ISSUE_STATUS[status] || { short: status, tone: 'slate' };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${TONE_MAP[cfg.tone]}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          cfg.tone === 'emerald'
            ? 'bg-emerald-600'
            : cfg.tone === 'rose'
              ? 'bg-rose-600'
              : cfg.tone === 'amber'
                ? 'bg-amber-500'
                : cfg.tone === 'teal'
                  ? 'bg-teal-600'
                  : 'bg-slate-500'
        }`}
      />
      {cfg.short}
    </span>
  );
}

export function ActionStatusBadge({ status }) {
  const cfg = ACTION_STATUS[status] || { label: status, tone: 'slate' };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${TONE_MAP[cfg.tone]}`}
    >
      {cfg.label}
    </span>
  );
}

export function PriorityBadge({ issue, showScore = false, scoreValue = null }) {
  const prio = typeof issue === 'string' ? issue : computeIssuePriority(issue);
  const style =
    prio === 'P1'
      ? 'bg-rose-100 text-rose-800 border-rose-300'
      : prio === 'P2'
        ? 'bg-amber-100 text-amber-800 border-amber-300'
        : 'bg-slate-100 text-slate-700 border-slate-300';
  return (
    <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-bold ${style}`}>
      {prio}
      {showScore && scoreValue !== null && <span className="font-medium opacity-80">· {scoreValue.toFixed(1)}</span>}
    </span>
  );
}

export function QuadrantBadge({ action }) {
  const quad = classifyActionQuadrant(action);
  return (
    <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold ${quad.badge}`}>
      {quad.key === 'quick_win' ? '⚡' : quad.key === 'strategic' ? '🎯' : quad.key === 'tactical' ? '🛠️' : '⏳'}{' '}
      {quad.label}
    </span>
  );
}

export function SourceBadge({ sourceType }) {
  const cfg = SOURCE_TYPES[sourceType] || SOURCE_TYPES.data_tools;
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${cfg.badge}`}>
      {cfg.short}
    </span>
  );
}

export function CadenceBadge({ cadence }) {
  const cfg = CADENCE_OPTIONS[cadence] || CADENCE_OPTIONS[7];
  const color =
    cadence === 1
      ? 'bg-sky-50 text-sky-700 border-sky-200'
      : cadence === 7
        ? 'bg-violet-50 text-violet-700 border-violet-200'
        : 'bg-indigo-50 text-indigo-700 border-indigo-200';
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${color}`}>
      {cfg.label}
    </span>
  );
}

export function RoleBadge({ role }) {
  const cfg = ROLES[role] || ROLES.Agent;
  return (
    <span className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-bold ${cfg.badge}`}>
      {cfg.short}
    </span>
  );
}

export function DueBadge({ dateStr, done = false, today = localDay() }) {
  if (!dateStr) return <span className="text-xs text-slate-400">—</span>;
  const diff = dayDiff(dateStr, today);
  let cls = 'bg-slate-100 text-slate-700 border-slate-200';
  let suffix = '';

  if (!done) {
    if (diff < 0) {
      cls = 'bg-rose-100 text-rose-800 border-rose-300 font-semibold';
      suffix = ` (H+${Math.abs(diff)})`;
    } else if (diff === 0) {
      cls = 'bg-amber-100 text-amber-800 border-amber-300 font-semibold';
      suffix = ' (Hari ini)';
    } else if (diff <= 2) {
      cls = 'bg-amber-50 text-amber-700 border-amber-200';
      suffix = ` (H-${diff})`;
    }
  }

  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs whitespace-nowrap ${cls}`}>
      {formatDateID(dateStr)}
      {suffix}
    </span>
  );
}

export function DualProgressBar({ progress, issue }) {
  return (
    <div className="space-y-1.5 min-w-[160px]">
      <div>
        <div className="flex items-center justify-between text-[11px] text-slate-600 mb-0.5">
          <span>Checklist ({progress.doneChecks}/{progress.totalChecks})</span>
          <span className="font-semibold text-slate-800">{progress.checklistPct}%</span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
          <div
            className="h-full rounded-full bg-teal-600 transition-all"
            style={{ width: `${progress.checklistPct}%` }}
          />
        </div>
      </div>
      {issue && !progress.measurable && (
        <div className="text-[11px] text-slate-500">
          Hasil: <strong className="text-slate-700">tanpa target terukur</strong>
          {progress.latestEval ? ' · sudah dievaluasi' : ' · belum dievaluasi'}
        </div>
      )}
      {issue && progress.measurable && (
        <div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 mb-0.5">
            <span>
              Hasil:{' '}
              <strong className="text-slate-700">
                {progress.latestEval && progress.latestEval.actual != null && progress.latestEval.actual !== ''
                  ? `${progress.latestEval.actual}`
                  : issue.baseline != null && issue.baseline !== ''
                    ? `${issue.baseline} (awal)`
                    : '—'}
              </strong>{' '}
              / {issue.target}{issue.unit ? ` ${issue.unit}` : ''}
            </span>
            <span className={`font-semibold ${progress.targetMet ? 'text-emerald-700' : 'text-indigo-700'}`}>
              {progress.latestEval ? `${progress.outcomePct}%` : '—'}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${progress.targetMet ? 'bg-emerald-500' : 'bg-indigo-500'}`}
              style={{ width: `${progress.outcomePct}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
