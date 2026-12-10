// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MyWorkView from '@/features/my-work/MyWorkView';
import { generateReminders, remindersForUser } from '@/lib/domain/opsEngine';
import { createDemoSeed } from '@/lib/domain/seedData';

const today = '2026-12-09';

afterEach(() => cleanup());

/**
 * Case study from the OM: "OM lupa permintaan SDM di lokasi A, SPV juga tidak sadar".
 * One overdue action owned by a PIC must surface for the PIC *and* escalate to the
 * issue owner (SPV/TL) and reviewer (OM) so nothing silently slips.
 */
function buildForgottenRequestState() {
  const seed = createDemoSeed(today);
  const issue = {
    ...seed.issues[0],
    id: 'ISS-900',
    title: 'Kebutuhan SDM lokasi A belum terpenuhi',
    status: 'in_progress',
    owner: 'leader-apul',
    reviewer: 'om-jolly',
    cadence: 7,
    nextReview: '2026-12-20',
  };
  const action = {
    id: 'ACT-900',
    issue: 'ISS-900',
    title: 'Ajukan tambahan 3 agent ke HR untuk lokasi A',
    pic: 'koord-harry',
    status: 'doing',
    due: '2026-12-05',
    impact: 5,
    effort: 2,
    blocker: '',
    updatedAt: '2026-12-08T09:00:00.000Z',
    checklist: [
      { id: 'CHK-1', text: 'Kirim form permintaan SDM', done: false },
      { id: 'CHK-2', text: 'Konfirmasi jadwal onboarding', done: false },
    ],
  };
  return { ...seed, issues: [issue], actions: [action], evaluations: [], logs: [] };
}

describe('Escalation reminders', () => {
  it('escalates an overdue action to the issue owner and reviewer, not only the PIC', () => {
    const state = buildForgottenRequestState();
    const reminders = generateReminders(state, today);
    const overdue = reminders.find((r) => r.kind === 'overdue' && r.actionId === 'ACT-900');

    expect(overdue).toBeTruthy();
    expect(overdue.picId).toBe('koord-harry');
    expect(overdue.escalateTo).toEqual(['leader-apul', 'om-jolly']);

    expect(remindersForUser(reminders, 'koord-harry').mine.map((r) => r.id)).toContain(overdue.id);
    expect(remindersForUser(reminders, 'leader-apul').team.map((r) => r.id)).toContain(overdue.id);
    expect(remindersForUser(reminders, 'om-jolly').team.map((r) => r.id)).toContain(overdue.id);
    expect(remindersForUser(reminders, 'analyst-jhon').team).toHaveLength(0);
  });

  it('flags an open issue that still has no action so it is not forgotten', () => {
    const state = buildForgottenRequestState();
    state.issues[0] = { ...state.issues[0], status: 'open', createdAt: '2026-12-01T08:00:00.000Z' };
    state.actions = [];
    const reminders = generateReminders(state, today);
    const noAction = reminders.find((r) => r.kind === 'no_action');

    expect(noAction?.picId).toBe('leader-apul');
    expect(noAction?.escalateTo).toEqual(['om-jolly']);
  });
});

describe('MyWorkView', () => {
  const handlers = () => ({
    onOpenIssue: vi.fn(),
    onEvaluate: vi.fn(),
    onNewAction: vi.fn(),
    onOpenChecklist: vi.fn(),
    onRemindPic: vi.fn(),
    onNewIssue: vi.fn(),
  });

  it('shows the PIC their own overdue action', () => {
    const state = buildForgottenRequestState();
    const actor = state.users.find((u) => u.id === 'koord-harry');
    render(<MyWorkView state={state} actor={actor} today={today} {...handlers()} />);

    const mine = screen.getByRole('region', { name: 'Perlu tindakan Anda' });
    expect(within(mine).getAllByText(/Ajukan tambahan 3 agent/).length).toBeGreaterThan(0);
  });

  it('shows the supervisor the escalated team item under "Pantau tim Anda"', () => {
    const state = buildForgottenRequestState();
    const actor = state.users.find((u) => u.id === 'om-jolly');
    render(<MyWorkView state={state} actor={actor} today={today} {...handlers()} />);

    expect(screen.getByRole('heading', { name: /Pantau tim Anda \(\d+\)/ })).toBeTruthy();
    const teamWatch = document.getElementById('team-watch');
    expect(within(teamWatch).getAllByText(/Ajukan tambahan 3 agent/).length).toBeGreaterThan(0);
  });
});
