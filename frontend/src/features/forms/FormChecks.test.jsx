// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import IssueModal from '@/features/issues/IssueFormModal';
import ActionModal from '@/features/actions/ActionFormModal';
import EvaluationModal from '@/features/evaluation/EvaluationFormModal';
import { createDemoSeed } from '@/lib/domain/seedData';
import { localDay } from '@/lib/domain/opsEngine';

const today = localDay();

describe('form modal checks', () => {
  afterEach(cleanup);

  it('issue form rejects a target that contradicts the direction', async () => {
    const state = createDemoSeed(today);
    const issue = state.issues.find((i) => i.status !== 'closed');
    const actor = state.users.find((u) => u.id === issue.owner);
    const onSave = vi.fn();
    render(<IssueModal state={state} actor={actor} today={today} existingIssue={issue} onClose={vi.fn()} onSave={onSave} />);
    fireEvent.change(screen.getByLabelText(/^Arah Pencapaian/), { target: { value: issue.direction === 'up' ? 'down' : 'up' } });
    fireEvent.change(screen.getByLabelText(/^Alasan Perubahan/), { target: { value: 'uji' } });
    fireEvent.submit(screen.getByLabelText(/^Alasan Perubahan/).closest('form'));
    expect(await screen.findByText(/mengharuskan target lebih/)).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('action form: new action cannot start as Selesai, blocker becomes required, past due is refused', async () => {
    const state = createDemoSeed(today);
    const issue = state.issues.find((i) => i.status !== 'closed');
    const actor = state.users.find((u) => u.id === issue.owner);
    const onSave = vi.fn();
    render(<ActionModal state={state} issue={issue} actor={actor} onClose={vi.fn()} onSave={onSave} />);
    const status = screen.getByLabelText(/^Status Eksekusi/);
    expect(Array.from(status.options).map((o) => o.value)).not.toContain('done');
    expect(screen.getByLabelText(/^Kendala/).required).toBe(false);
    fireEvent.change(status, { target: { value: 'blocked' } });
    expect(screen.getByLabelText(/^Kendala/).required).toBe(true);
    fireEvent.change(screen.getByLabelText(/^Tenggat Action/), { target: { value: '2020-01-01' } });
    fireEvent.change(screen.getByLabelText(/^Rencana Action/), { target: { value: 'X' } });
    fireEvent.change(screen.getByLabelText(/^Langkah Berikutnya/), { target: { value: 'Y' } });
    fireEvent.submit(status.closest('form'));
    expect(await screen.findByText(/sebelum hari ini/)).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('evaluation form shows progress and what still blocks a close request', () => {
    const state = createDemoSeed(today);
    const issue = state.issues.find((i) => i.status !== 'closed' && state.actions.some((a) => a.issue === i.id));
    render(<EvaluationModal state={state} issue={issue} today={today} onClose={vi.fn()} onSave={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/^Hasil Aktual/), { target: { value: String(issue.baseline) } });
    expect(screen.getByText(/Belum mencapai target \(progres 0%/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^Keputusan Tindak Lanjut/), { target: { value: 'request' } });
    expect(screen.getByText('Belum bisa diajukan close:')).toBeTruthy();
  });
});
