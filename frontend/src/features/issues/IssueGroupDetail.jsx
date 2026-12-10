import React from 'react';
import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { findUser } from '@/lib/domain/opsEngine';
import { DueBadge, IssueStatusBadge, PriorityBadge } from '@/components/ui/Badge';
import Pagination, { usePagination } from '@/components/ui/Pagination';
import ConfirmationModal from '@/components/ui/Modal';

export default function IssueGroupDetail({ group, issues, filterKey, state, today, onOpenIssue, onClose }) {
  const pagination = usePagination(issues, JSON.stringify([group, filterKey]));
  return (
    <ConfirmationModal id="issue-group-details" title={group.label} subtitle={group.kind} onClose={onClose} maxWidth="max-w-4xl" closeOnBackdrop>
      <div className="p-4 sm:p-5">
      <section aria-label={group.label}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="mt-1 text-xs text-slate-500">{issues.length} issue sesuai filter aktif. Klik judul untuk membuka detail dan tindak lanjut.</p>
        </div>
        <button type="button" onClick={onClose} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700"><ArrowLeft size={14} /> Kembali ke Peta</button>
      </div>
      {!issues.length ? <p className="py-6 text-center text-sm text-slate-500">Tidak ada issue pada kelompok ini dengan filter yang dipilih.</p> : (
        <div className="divide-y divide-slate-100">
          {pagination.rows.map((issue) => (
            <div key={issue.id} className="flex flex-col justify-between gap-3 py-4 sm:flex-row">
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-xs text-slate-500">{issue.id}</span><PriorityBadge issue={issue} /><IssueStatusBadge status={issue.status} /></div>
                <button type="button" onClick={() => onOpenIssue(issue.id)} className="text-left text-sm font-bold text-slate-900 hover:text-teal-700 hover:underline">{issue.title} <ArrowUpRight className="inline" size={14} /></button>
                <p className="text-xs text-slate-500">PIC: {findUser(state.users, issue.owner).name} · {issue.location}</p>
              </div>
              <div className="shrink-0"><DueBadge dateStr={issue.due} done={issue.status === 'closed'} today={today} /></div>
            </div>
          ))}
        </div>
      )}
      <Pagination {...pagination} />
      </section>
      </div>
    </ConfirmationModal>
  );
}
