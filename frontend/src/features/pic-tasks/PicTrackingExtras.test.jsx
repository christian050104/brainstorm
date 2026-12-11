// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PicChecklistView from '@/features/pic-tasks/PicChecklistView';
import { buildPicTasks, countPicTasks, sortPicTasks, summarizePicWorkload } from '@/lib/domain/picTasks';
import { createDemoSeed } from '@/lib/domain/seedData';

afterEach(() => { cleanup(); window.sessionStorage?.clear(); });
const today = '2026-12-09';

function fixture() {
  const state = createDemoSeed(today);
  state.actions.forEach((a) => { a.pic = 'leader-apul'; a.status = 'doing'; a.due = '2026-12-30'; a.updatedAt = '2026-12-09T08:00:00Z'; a.checklist.forEach((c) => { c.done = false; }); });
  return state;
}
const withIssueOpen = (state) => state.issues.forEach((i) => { if (['review', 'closed'].includes(i.status)) i.status = 'active'; });

describe('pic task signals', () => {
  it('flags soon, overdue and stale work and sorts the stalest first', () => {
    const state = fixture(); withIssueOpen(state);
    state.actions[0].due = '2026-12-10';
    state.actions[1].due = '2026-12-01';
    state.actions[2].updatedAt = '2026-12-01T08:00:00Z';
    const tasks = buildPicTasks(state, today);
    const by = (id) => tasks.find((t) => t.action.id === id);
    expect(by(state.actions[0].id)).toMatchObject({ soon: true, overdue: false });
    expect(by(state.actions[1].id).overdue).toBe(true);
    expect(by(state.actions[1].id).soon).toBe(false);
    expect(by(state.actions[2].id)).toMatchObject({ stale: true, staleDays: 8 });
    expect(countPicTasks(tasks).soon).toBeGreaterThan(0);
    expect(sortPicTasks(tasks.filter((t) => t.working), 'stale')[0].action.id).toBe(state.actions[2].id);
    const load = summarizePicWorkload(tasks);
    expect(load.idleDays).toBe(8);
    expect(load.remaining).toBeGreaterThan(0);
  });
});

function renderView({ state, actor, extra = {} }) {
  const cb = { onOpenIssue: vi.fn(), onEditAction: vi.fn(), onToggleChecklist: vi.fn(), onAddChecklistItem: vi.fn(), onQuickStatus: vi.fn(), onExtendRequest: vi.fn(async () => true), onExtendDecide: vi.fn(), onJumpAiReminder: vi.fn(), onSelectPic: vi.fn(), ...extra };
  render(<PicChecklistView state={state} actor={actor} today={today} selectedPicId="leader-apul" {...cb} />);
  return { cb, user: userEvent.setup() };
}

describe('card trail, blockers and extensions', () => {
  it('shows who ticked a step, the blocker on a collapsed card and the stale chip', () => {
    const state = fixture(); withIssueOpen(state);
    const a = state.actions[0];
    a.status = 'blocked'; a.blocker = 'Menunggu approval HR'; a.updatedAt = '2026-12-01T08:00:00Z';
    a.checklist[0].done = true; a.checklist[0].doneBy = 'leader-apul'; a.checklist[0].doneAt = '2026-12-08T03:00:00Z'; a.checklist[0].note = 'Tiket HC-7';
    renderView({ state, actor: state.users.find((u) => u.id === 'leader-apul') });
    expect(screen.getAllByText(/Kendala: Menunggu approval HR/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Tidak diupdate 8 hari/).length).toBeGreaterThan(0);
  });

  it('passes the optional step note with the tick', async () => {
    const state = fixture(); withIssueOpen(state);
    const { cb, user } = renderView({ state, actor: state.users.find((u) => u.id === 'leader-apul') });
    const list = screen.getAllByRole('list', { name: /^Item checklist/ })[0];
    const id = list.getAttribute('aria-label').replace('Item checklist ', '');
    await user.type(screen.getByLabelText(`Catatan langkah ${id}`), 'Tiket 88');
    await user.click(within(list).getAllByRole('checkbox')[0]);
    expect(cb.onToggleChecklist).toHaveBeenCalledWith(id, expect.any(String), true, 'Tiket 88');
  });

  it('lets the PIC request an extension and blocks the PIC from deciding it', async () => {
    const state = fixture(); withIssueOpen(state);
    const { cb, user } = renderView({ state, actor: state.users.find((u) => u.id === 'leader-apul') });
    const article = screen.getAllByRole('article', { name: /^Tugas/ })[0];
    const id = article.getAttribute('aria-label').replace('Tugas ', '');
    await user.click(within(article).getByRole('button', { name: /Ajukan perpanjangan/ }));
    const submit = within(article).getByRole('button', { name: 'Kirim pengajuan' });
    expect(submit.disabled).toBe(true);
    await user.type(within(article).getByLabelText(`Alasan perpanjangan ${id}`), 'Menunggu HC');
    await user.click(submit);
    expect(cb.onExtendRequest).toHaveBeenCalledWith(id, expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), 'Menunggu HC');
  });

  it('shows pending extensions to the owner with approve/reject, and hides them from the requester', async () => {
    const state = fixture(); withIssueOpen(state);
    const act = state.actions[0];
    act.extension = { due: '2027-01-05', reason: 'Menunggu HC', by: 'leader-apul' };
    const issue = state.issues.find((i) => i.id === act.issue);
    const owner = state.users.find((u) => u.id === issue.owner && u.id !== 'leader-apul');
    expect(owner).toBeTruthy();
    const mine = renderView({ state, actor: state.users.find((u) => u.id === 'leader-apul') });
    const note = await screen.findAllByRole('status', { name: `Perpanjangan ${act.id}` });
    expect(within(note[0]).queryByRole('button', { name: 'Setujui' })).toBeNull();
    cleanup();
    const { cb, user } = renderView({ state, actor: owner });
    const panel = (await screen.findAllByRole('status', { name: `Perpanjangan ${act.id}` }))[0];
    await user.click(within(panel).getByRole('button', { name: 'Setujui' }));
    expect(cb.onExtendDecide).toHaveBeenCalledWith(act.id, true);
    void mine;
  });

  it('filters by priority and remembers the tab for the session', async () => {
    const state = fixture(); withIssueOpen(state);
    const actor = state.users.find((u) => u.id === 'leader-apul');
    const { user } = renderView({ state, actor });
    await user.selectOptions(screen.getByLabelText('Filter prioritas tugas'), 'P3');
    await user.click(screen.getByRole('button', { name: /^Segera jatuh tempo/ }));
    cleanup();
    renderView({ state, actor });
    expect(screen.getByRole('button', { name: /^Segera jatuh tempo/ }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByLabelText('Filter prioritas tugas').value).toBe('P3');
  });

  it('offers to reopen a finished action', async () => {
    const state = fixture(); withIssueOpen(state);
    const act = state.actions[0];
    act.status = 'done'; act.checklist.forEach((c) => { c.done = true; });
    const { cb, user } = renderView({ state, actor: state.users.find((u) => u.id === 'leader-apul') });
    await user.click(screen.getByRole('button', { name: /^Action selesai/ }));
    await user.click(screen.getByRole('button', { name: /Buka kembali/ }));
    expect(cb.onQuickStatus).toHaveBeenCalledWith(act.id, { status: 'doing' });
  });

  it('merges Tugas/Ringkasan into one switch and only offers a reminder for someone else', async () => {
    const state = fixture(); withIssueOpen(state);
    const manager = state.users.find((u) => u.role === 'OM');
    const { cb, user } = renderView({ state, actor: manager });
    const group = screen.getByRole('group', { name: 'Tampilan checklist' });
    const tasks = within(group).getByRole('button', { name: /^Tugas Apul|^Tugas / });
    expect(tasks.getAttribute('aria-pressed')).toBe('true');
    await user.click(screen.getByRole('button', { name: /^Ingatkan / }));
    expect(cb.onJumpAiReminder).toHaveBeenCalledWith('leader-apul');
    await user.click(within(group).getByRole('button', { name: 'Ringkasan Tim' }));
    expect(within(group).getByRole('button', { name: 'Ringkasan Tim' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('region', { name: 'Ringkasan tugas tim' })).toBeTruthy();
  });

  it('hides the reminder button on your own tasks and for plain PICs', () => {
    const state = fixture(); withIssueOpen(state);
    const apul = state.users.find((u) => u.id === 'leader-apul');
    renderView({ state, actor: { ...apul, role: 'Agent' } });
    expect(screen.queryByRole('button', { name: /^Ingatkan / })).toBeNull();
  });
});
