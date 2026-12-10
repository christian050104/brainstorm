// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import IssueDetailView from '@/features/issues/IssueDetailView';
import { createDemoSeed } from '@/lib/domain/seedData';

const today = '2026-12-10';
afterEach(() => cleanup());

/** Kasus dari layar user: semua checklist sudah dicentang, tetapi action masih Terhambat. */
function buildState({ checklistDone = true, status = 'blocked', evaluations = [] } = {}) {
  const seed = createDemoSeed(today);
  const issue = { ...seed.issues[0], id: 'ISS-777', status: 'blocked', owner: 'analyst-jhon', reviewer: 'om-jolly', baseline: 60, target: 95, direction: 'up', unit: '%' };
  const action = {
    id: 'ACT-777',
    issue: 'ISS-777',
    title: 'Perbaiki penugasan sesuai kapasitas PIC',
    pic: 'analyst-jhon',
    status,
    due: '2026-12-07',
    impactLevel: 'high',
    effortLevel: 'low',
    blocker: status === 'blocked' ? 'Menunggu data unit terkait' : '',
    nextStep: 'Selesaikan checklist',
    updatedAt: '2026-12-10T08:00:00.000Z',
    checklist: [
      { id: 'CHK-1', text: 'Verifikasi data awal', done: true },
      { id: 'CHK-2', text: 'Dokumentasikan hasil', done: checklistDone },
    ],
  };
  return { ...seed, issues: [issue], actions: [action], evaluations, logs: [], attachments: [] };
}

describe('action yang semua checklist-nya sudah dicentang', () => {
  it('menampilkan tombol "Tandai Action Selesai" saat semua checklist sudah dicentang', async () => {
    const state = buildState();
    const actor = state.users.find((u) => u.id === 'analyst-jhon');
    const onQuickStatus = vi.fn();
    const noop = () => {};
    render(
      <IssueDetailView
        state={state}
        issueId="ISS-777"
        actor={actor}
        today={today}
        onBack={noop}
        onEditIssue={noop}
        onNewAction={noop}
        onEditAction={noop}
        onToggleChecklist={noop}
        onAddChecklistItem={noop}
        onEvaluate={noop}
        onDecision={noop}
        onQuickStatus={onQuickStatus}
      />
    );
        expect(screen.getByRole('button', { name: /Action Baru/ })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /Tandai Action Selesai/ }));
    expect(onQuickStatus).toHaveBeenCalledWith('ACT-777', expect.objectContaining({ status: 'done' }));
  });
});
