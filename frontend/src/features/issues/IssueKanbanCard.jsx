import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { computeIssueProgress, findUser } from '@/lib/domain/opsEngine';
import { DueBadge, PriorityBadge } from '@/components/ui/Badge';

export default function IssueKanbanCard({ state, issue, today, onOpenIssue, compact = false }) {
  const progress = computeIssueProgress(state, issue.id);
  return (
    <button
      type="button"
      aria-label={`Buka issue ${issue.id}: ${issue.title}`}
      onClick={() => onOpenIssue(issue.id)}
      className={`w-full rounded-xl border border-slate-200 bg-white text-left shadow-xs transition hover:border-teal-500 ${compact ? 'space-y-2 p-3' : 'space-y-3 p-4'}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] font-semibold text-slate-500">{issue.id}</span>
        <PriorityBadge issue={issue} />
      </div>
      <h3 className={`${compact ? 'line-clamp-2 text-[13px]' : 'line-clamp-3 text-sm'} font-bold leading-snug text-slate-900`} title={issue.title}>{issue.title}</h3>
      <p className="truncate text-xs text-slate-500">PIC: <span className="font-semibold text-slate-700">{findUser(state.users, issue.owner).name}</span></p>
      <div>
        <div className="mb-1 flex items-center justify-between gap-2 text-xs">
          <span className="text-slate-500">Checklist {progress.doneChecks}/{progress.totalChecks}</span>
          <strong className="text-teal-700">{progress.totalChecks ? `${progress.checklistPct}%` : 'Belum ada'}</strong>
        </div>
        <div role="progressbar" aria-label={`Progres checklist ${issue.id}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.checklistPct} className="h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-teal-600" style={{ width: `${progress.checklistPct}%` }} />
        </div>
      </div>
      <p className="text-xs text-slate-600">
        {progress.latestEval
          ? <>Aktual <strong>{progress.latestEval.actual} {issue.unit}</strong> · Target {issue.direction === 'up' ? '≥' : '≤'} {issue.target} {issue.unit}</>
          : 'Hasil belum diukur'}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <DueBadge dateStr={issue.due} done={issue.status === 'closed'} today={today} />
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700">Detail <ArrowUpRight size={13} /></span>
      </div>
    </button>
  );
}
