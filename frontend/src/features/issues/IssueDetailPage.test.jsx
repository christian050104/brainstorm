// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import IssueDetailView from '@/features/issues/IssueDetailView';
import { createDemoSeed } from '@/lib/domain/seedData';

afterEach(cleanup);
const today = '2026-12-09';

function world() {
  const state = createDemoSeed(today);
  const issue = { ...state.issues.find((i) => i.status === 'active') || state.issues[0], id: 'ISS-900', status: 'active', owner: 'leader-apul', reviewer: 'om-jolly', nextReview: '2026-12-05', due: '2026-12-30' };
  const mk = (n, over) => ({ id: `ACT-9${n}`, issue: 'ISS-900', title: `Action ${n}`, pic: 'koord-harry', status: 'doing', due: '2026-12-20', impactLevel: 'high', effortLevel: 'low', blocker: '', nextStep: 'x', updatedAt: '2026-12-08T09:00:00.000Z', checklist: [{ id: `C${n}`, text: `Langkah ${n}`, done: false }], ...over });
  state.issues = [issue];
  state.actions = [mk(1, { status: 'done', checklist: [{ id: 'C1', text: 'Langkah selesai', done: true, doneBy: 'koord-harry', doneAt: '2026-12-08T03:00:00Z', note: 'Tiket 5' }] }), mk(2, { status: 'blocked', blocker: 'HR', due: '2026-12-01' }), mk(3, { extension: { due: '2026-12-27', reason: 'Menunggu HC', by: 'koord-harry' } })];
  state.evaluations = []; state.logs = [];
  return state;
}
const render9 = (state, actor, extra = {}) => {
  const cb = { onBack: vi.fn(), onEditIssue: vi.fn(), onNewAction: vi.fn(), onEditAction: vi.fn(), onToggleChecklist: vi.fn(), onAddChecklistItem: vi.fn(), onEvaluate: vi.fn(), onDecision: vi.fn(), onQuickStatus: vi.fn(), onExtendDecide: vi.fn(), ...extra };
  render(<IssueDetailView state={state} issueId="ISS-900" actor={actor} today={today} backLabel="Pemetaan Issue" {...cb} />);
  return { cb, user: userEvent.setup() };
};

describe('issue detail page', () => {
  it('summarises what needs attention and lists the worst actions first', () => {
    const state = world();
    render9(state, state.users.find((u) => u.id === 'leader-apul'));
    const strip = screen.getByRole('status', { name: 'Perlu perhatian' });
    expect(within(strip).getByText(/1 action melewati tenggat/)).toBeTruthy();
    expect(within(strip).getByText(/1 action terhambat/)).toBeTruthy();
    expect(within(strip).getByText(/1 perpanjangan menunggu keputusan/)).toBeTruthy();
    expect(within(strip).getByText(/Evaluasi terlambat 4 hari/)).toBeTruthy();
    const order = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(order.indexOf('Action 2')).toBeLessThan(order.indexOf('Action 3'));
    expect(order.indexOf('Action 3')).toBeLessThan(order.indexOf('Action 1'));
    expect(screen.getByText(/Tiket 5/)).toBeTruthy();
  });

  it('lets the owner decide an extension and resolve a blocker inline; offers back navigation', async () => {
    const state = world();
    const { cb, user } = render9(state, state.users.find((u) => u.id === 'leader-apul'));
    await user.click(within(screen.getByRole('status', { name: 'Perpanjangan ACT-93' })).getByRole('button', { name: 'Setujui' }));
    expect(cb.onExtendDecide).toHaveBeenCalledWith('ACT-93', true);
    await user.click(screen.getByRole('button', { name: 'Kendala teratasi' }));
    expect(cb.onQuickStatus).toHaveBeenCalledWith('ACT-92', { status: 'doing' });
    await user.click(screen.getByRole('button', { name: /^Kembali ke Pemetaan Issue/ }));
    expect(cb.onBack).toHaveBeenCalled();
  });

  it('does not let the requester approve their own extension', () => {
    const state = world();
    state.actions.find((a) => a.id === 'ACT-93').extension.by = 'leader-apul';
    render9(state, state.users.find((u) => u.id === 'leader-apul'));
    expect(screen.queryByRole('button', { name: 'Setujui' })).toBeNull();
  });
});

describe('issue detail extras', () => {
  const apul = (state) => state.users.find((u) => u.id === 'leader-apul');

  it('shows a trend chart, log filters, related issues, metadata and a sticky tab bar', async () => {
    const state = world();
    state.issues.push({ ...state.issues[0], id: 'ISS-901', title: 'Issue serupa di lokasi sama', status: 'open' });
    state.evaluations = [{ id: 'E1', issue: 'ISS-900', actual: 40, observation: 'a', evidence: 'b', decision: 'continue', nextReview: '2026-12-15', actor: 'leader-apul', createdAt: '2026-12-03T03:00:00Z' }];
    state.logs = [
      { id: 'L1', issue: 'ISS-900', actor: 'leader-apul', text: 'Checklist selesai (close): "A".', at: '2026-12-08T01:00:00Z' },
      { id: 'L2', issue: 'ISS-900', actor: 'leader-apul', text: 'Evaluasi dicatat.', at: '2026-12-07T01:00:00Z' },
    ];
    const { cb, user } = render9(state, apul(state), { sequence: ['ISS-899', 'ISS-900', 'ISS-901'], onNavigateIssue: vi.fn() });
    expect(screen.getByRole('img', { name: /Tren .*Evaluasi #1 40/ })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Issue terkait' })).toBeTruthy();
    await user.click(within(screen.getByRole('region', { name: 'Issue terkait' })).getByRole('button', { name: /Issue serupa/ }));
    expect(cb.onNavigateIssue).toHaveBeenCalledWith('ISS-901');
    await user.click(screen.getByRole('button', { name: 'Issue berikutnya' }));
    expect(cb.onNavigateIssue).toHaveBeenCalledWith('ISS-901');
    await user.click(screen.getByRole('button', { name: 'Issue sebelumnya' }));
    expect(cb.onNavigateIssue).toHaveBeenCalledWith('ISS-899');
    expect(screen.getByText(/2 dari 3|2 dari 3/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Evaluasi' }));
    const history = screen.getByRole('heading', { name: /Jejak Dokumentasi/ }).closest('section');
    expect(within(history).getByText(/Evaluasi dicatat/)).toBeTruthy();
    expect(within(history).queryByText(/Checklist selesai/)).toBeNull();
    expect(screen.getByText(/Dicatat/)).toBeTruthy();
  });

  it('lets involved people write and delete notes, and hides the form from outsiders', async () => {
    const state = world();
    state.notes = [{ id: 'N1', issue: 'ISS-900', actor: 'koord-harry', text: 'Menunggu HR', at: '2026-12-08T03:00:00Z' }];
    const onAddNote = vi.fn(async () => true);
    const onDeleteNote = vi.fn();
    const { user } = render9(state, apul(state), { onAddNote, onDeleteNote });
    expect(screen.getByText('Menunggu HR')).toBeTruthy();
    await user.type(screen.getByLabelText('Tulis catatan'), 'Sudah telepon');
    await user.click(screen.getByRole('button', { name: 'Kirim catatan' }));
    expect(onAddNote).toHaveBeenCalledWith('ISS-900', 'Sudah telepon');
    await user.click(screen.getByRole('button', { name: 'Hapus catatan' }));
    expect(onDeleteNote).toHaveBeenCalledWith('N1');
    cleanup();
    const outsider = state.users.find((u) => !['leader-apul', 'koord-harry', 'om-jolly'].includes(u.id) && !['Admin', 'OM', 'Management', 'Analyst'].includes(u.role));
    render9(state, outsider, { onAddNote, onDeleteNote });
    expect(screen.queryByLabelText('Tulis catatan')).toBeNull();
    expect(screen.getByText('Menunggu HR')).toBeTruthy();
  });

  it('lets the PIC request an extension from the issue page', async () => {
    const state = world();
    state.actions.find((a) => a.id === 'ACT-93').extension = undefined;
    const onExtendRequest = vi.fn(async () => true);
    const { user } = render9(state, state.users.find((u) => u.id === 'koord-harry'), { onExtendRequest });
    const card = screen.getByRole('heading', { name: 'Action 3' }).closest('div[class*="rounded-xl"]');
    await user.click(within(card).getByRole('button', { name: /Ajukan perpanjangan/ }));
    await user.type(within(card).getByLabelText('Alasan perpanjangan ACT-93'), 'Menunggu HC');
    await user.click(within(card).getByRole('button', { name: 'Kirim pengajuan' }));
    expect(onExtendRequest).toHaveBeenCalledWith('ACT-93', expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), 'Menunggu HC');
  });
});
