// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MyWorkView from '@/features/my-work/MyWorkView';
import PicChecklistView from '@/features/pic-tasks/PicChecklistView';
import { createDemoSeed } from '@/lib/domain/seedData';
import { generateReminders, remindersForUser } from '@/lib/domain/opsEngine';
import { describeReminderMix, groupReminders, summarizeAchievements, issueFlags, canSnooze } from '@/lib/domain/myWork';

const memory = new Map();
Object.defineProperty(window, 'localStorage', { configurable: true, value: { getItem: (k) => (memory.has(k) ? memory.get(k) : null), setItem: (k, v) => memory.set(k, String(v)), removeItem: (k) => memory.delete(k), clear: () => memory.clear() } });
afterEach(() => { cleanup(); memory.clear(); window.sessionStorage?.clear(); });

const today = '2026-12-09';
function world() {
  const state = createDemoSeed(today);
  const issue = { ...state.issues[0], id: 'ISS-900', title: 'Isu uji', status: 'active', owner: 'leader-apul', reviewer: 'om-jolly', cadence: 7, nextReview: '2026-12-20', due: '2026-12-30' };
  const mk = (n, over = {}) => ({ id: `ACT-9${n}`, issue: 'ISS-900', title: `Action uji ${n}`, pic: 'koord-harry', status: 'doing', due: '2026-12-05', impactLevel: 'high', effortLevel: 'low', blocker: '', nextStep: 'x', updatedAt: '2026-12-08T09:00:00.000Z', checklist: [{ id: `C${n}`, text: `Langkah ${n}`, done: false }], ...over });
  state.issues = [issue];
  state.actions = [mk(1, { status: 'blocked', blocker: 'Menunggu HR', updatedAt: '2026-11-20T09:00:00.000Z' }), mk(2), mk(3), mk(4), mk(5)];
  state.evaluations = []; state.logs = [];
  return state;
}
const handlers = () => ({ onOpenIssue: vi.fn(), onEvaluate: vi.fn(), onNewAction: vi.fn(), onOpenChecklist: vi.fn(), onOpenTask: vi.fn(), onOpenTeamSummary: vi.fn(), onQuickStatus: vi.fn(), onExtendDecide: vi.fn(), onRemindPic: vi.fn(), onNewIssue: vi.fn() });

describe('reminder grouping and helpers', () => {
  it('merges overdue + blocked + stale of one action into one group, worst first', () => {
    const state = world();
    const mine = remindersForUser(generateReminders(state, today), 'koord-harry').mine;
    const groups = groupReminders(mine);
    const first = groups.find((g) => g.primary.actionId === 'ACT-91');
    expect(first.kinds).toEqual(expect.arrayContaining(['overdue', 'blocked', 'stale_update']));
    expect(first.badges.length).toBeGreaterThanOrEqual(3);
    expect(groups.filter((g) => g.primary.actionId === 'ACT-91')).toHaveLength(1);
    expect(canSnooze(first)).toBe(false);
    expect(describeReminderMix(mine)).toMatch(/terlambat/);
  });
  it('counts achievements in the last 7 days and flags owned issues', () => {
    const state = world();
    state.actions[1].checklist[0] = { ...state.actions[1].checklist[0], done: true, doneBy: 'koord-harry', doneAt: '2026-12-08T03:00:00Z' };
    state.actions[2].checklist[0] = { ...state.actions[2].checklist[0], done: true, doneBy: 'koord-harry', doneAt: '2026-11-01T03:00:00Z' };
    expect(summarizeAchievements(state, 'koord-harry', today)).toMatchObject({ steps: 1, total: 1 });
    state.actions = [];
    expect(issueFlags(state.issues[0], state, today)).toEqual(['Belum ada action']);
  });
});

describe('Tugas Saya view', () => {
  const harry = (state) => state.users.find((u) => u.id === 'koord-harry');

  it('shows one card per action, a top-3 focus panel and paginates the rest', () => {
    const state = world();
    for (let i = 6; i < 20; i++) state.actions.push({ ...state.actions[1], id: `ACT-9${i}`, title: `Action uji ${i}`, checklist: [{ id: `C${i}`, text: `L${i}`, done: false }] });
    render(<MyWorkView state={state} actor={harry(state)} today={today} {...handlers()} />);
    const focus = screen.getByRole('region', { name: 'Fokus hari ini' });
    expect(within(focus).getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getAllByText(/Action uji 1$/)).toHaveLength(1);
    expect(screen.getByRole('navigation', { name: 'Halaman tindak lanjut' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Perlu dilengkapi/ })).toBeTruthy();
    // one control per filter: the stat tiles (no duplicate chip row)
    expect(screen.queryByRole('navigation', { name: 'Filter tindak lanjut' })).toBeNull();
  });

  it('opens the exact checklist card and resolves a blocker inline', async () => {
    const state = world();
    const h = handlers();
    const user = userEvent.setup();
    render(<MyWorkView state={state} actor={harry(state)} today={today} {...h} />);
    await user.click(screen.getAllByRole('button', { name: /^Buka checklist/ })[0]);
    expect(h.onOpenTask).toHaveBeenCalledWith('koord-harry', 'ACT-91');
    await user.click(screen.getAllByRole('button', { name: /Kendala teratasi/ })[0]);
    expect(h.onQuickStatus).toHaveBeenCalledWith('ACT-91', { status: 'doing' });
  });

  it('never offers snooze for overdue items, and hides snoozed ones until tomorrow', async () => {
    const state = world();
    state.actions = [{ ...state.actions[1], due: '2026-12-30', updatedAt: '2026-12-01T09:00:00.000Z' }];
    // only a "stale update" reminder (severity 2) remains for this action
    const user = userEvent.setup();
    render(<MyWorkView state={state} actor={harry(state)} today={today} {...handlers()} />);
    await user.click(screen.getByRole('button', { name: /^Tunda / }));
    expect(screen.getByText(/1 item ditunda sampai besok/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Tunda / })).toBeNull();
    expect(JSON.parse(window.localStorage.getItem('momentum:snooze:koord-harry'))).toBeTruthy();
    cleanup();
    const overdue = world();
    render(<MyWorkView state={overdue} actor={harry(overdue)} today={today} {...handlers()} />);
    expect(screen.queryAllByRole('button', { name: /^Tunda /, hidden: false }).length).toBe(0);
  });

  it('lets the owner approve or reject an extension request from the list', async () => {
    const state = world();
    state.actions = [{ ...state.actions[1], due: '2026-12-20', extension: { due: '2026-12-27', reason: 'Menunggu HC', by: 'koord-harry' } }];
    const h = handlers();
    const user = userEvent.setup();
    render(<MyWorkView state={state} actor={state.users.find((u) => u.id === 'leader-apul')} today={today} {...h} />);
    await user.click(screen.getByRole('button', { name: 'Setujui' }));
    expect(h.onExtendDecide).toHaveBeenCalledWith('ACT-92', true);
    await user.click(screen.getByRole('button', { name: 'Tolak' }));
    await user.type(screen.getByLabelText('Alasan penolakan ACT-92'), 'Tidak mendesak');
    await user.click(screen.getByRole('button', { name: 'Kirim' }));
    expect(h.onExtendDecide).toHaveBeenCalledWith('ACT-92', false, 'Tidak mendesak');
  });

  it('links managers to the team summary and shows capaian + issue flags', async () => {
    const state = world();
    state.actions = [];
    const h = handlers();
    const user = userEvent.setup();
    render(<MyWorkView state={state} actor={state.users.find((u) => u.id === 'leader-apul')} today={today} {...h} />);
    expect(screen.getByRole('region', { name: /Capaian 7 hari terakhir/ })).toBeTruthy();
    expect(screen.getAllByText('Belum ada action').length).toBeGreaterThan(0);
    const om = state.users.find((u) => u.role === 'OM');
    cleanup();
    render(<MyWorkView state={state} actor={om} today={today} {...h} />);
    await user.click(screen.getByRole('button', { name: /Buka Ringkasan Tim/ }));
    expect(h.onOpenTeamSummary).toHaveBeenCalled();
  });
});

describe('PIC checklist focus request', () => {
  it('opens the requested action card on the right page', () => {
    const state = world();
    for (let i = 6; i < 20; i++) state.actions.push({ ...state.actions[1], id: `ACT-9${i}`, title: `Action uji ${i}`, checklist: [{ id: `C${i}`, text: `L${i}`, done: false }] });
    const consumed = vi.fn();
    render(<PicChecklistView state={state} actor={state.users.find((u) => u.id === 'koord-harry')} today={today} selectedPicId="koord-harry" onSelectPic={vi.fn()} onOpenIssue={vi.fn()} onEditAction={vi.fn()} onToggleChecklist={vi.fn()} onAddChecklistItem={vi.fn()} onJumpAiReminder={vi.fn()} focusRequest={{ nonce: 1, actionId: 'ACT-919', view: 'tasks' }} onFocusConsumed={consumed} />);
    expect(consumed).toHaveBeenCalled();
    const card = screen.getByRole('article', { name: 'Tugas ACT-919' });
    expect(within(card).getByRole('list', { name: /^Item checklist/ })).toBeTruthy();
  });
});

describe('Beranda trimmed to what matters', () => {
  it('hides the team section for someone without a team or escalations, and filters from the tiles', async () => {
    const state = world();
    const user = userEvent.setup();
    const solo = state.users.find((u) => u.id === 'leader-apul');
    render(<MyWorkView state={state} actor={solo} today={today} {...handlers()} />);
    if (!screen.queryByText(/Pantau tim Anda/)) expect(screen.queryByRole('button', { name: /Tim perlu dibantu/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: /Terhambat/ }));
    expect(screen.getByRole('button', { name: /^Tampilkan semua/ })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /^Tampilkan semua/ }));
    expect(screen.queryByRole('button', { name: /^Tampilkan semua/ })).toBeNull();
  });

  it('shows the Data Live value next to issues the user holds', () => {
    const state = world();
    const owner = state.users.find((u) => u.id === 'leader-apul');
    const issue = state.issues[0]; // ISS-900, held by Apul
    issue.kpiKey = 'pranpc.rr';
    issue.kpiScope = 'area';
    const kpi = { catalog: [{ key: 'pranpc.rr', unit: '%' }], values: { 'pranpc.rr': { area: { value: 12.5 } } } };
    render(<MyWorkView state={state} actor={owner} today={today} kpi={kpi} {...handlers()} />);
    expect(screen.getByText(/^Data Live 12,50%/)).toBeTruthy();
  });
});
