// @vitest-environment jsdom
import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PicChecklistView from '@/features/pic-tasks/PicChecklistView';
import { createDemoSeed, createBoardSeed } from '@/lib/domain/seedData';

afterEach(() => { cleanup(); window.sessionStorage?.clear(); });
const today = '2026-12-09';
function fixture() {
  const state = createDemoSeed(today);
  state.actions.forEach((action) => { action.pic = 'leader-apul'; });
  state.actions[1].status = 'done';
  state.actions[1].checklist.forEach((check) => { check.done = true; });
  return state;
}
function setup({ state = fixture(), actor = state.users.find((u) => u.role === 'OM'), selected = 'leader-apul' } = {}) {
  const callbacks = { onOpenIssue: vi.fn(), onNewAction: vi.fn(), onEditAction: vi.fn(), onToggleChecklist: vi.fn(), onAddChecklistItem: vi.fn(), onJumpAiReminder: vi.fn(), onSelectPic: vi.fn() };
  function Wrapper() {
    const [pic, setPic] = useState(selected);
    return <PicChecklistView state={state} actor={actor} today={today} selectedPicId={pic} {...callbacks} onSelectPic={(id) => { callbacks.onSelectPic(id); setPic(id); }} />;
  }
  render(<Wrapper />);
  return { state, actor, ...callbacks, user: userEvent.setup() };
}
const articles = () => screen.queryAllByRole('article', { name: /^Tugas/ });

describe('focused PIC workspace', () => {
  it('defaults to one active PIC instead of showing all team checklists', () => {
    const state = createBoardSeed(today);
    const actor = state.users[0];
    setup({ state, actor, selected: '' });
    expect(screen.getByRole('heading', { name: `Tugas ${actor.name}` })).toBeTruthy();
    for (const article of articles()) {
      const id = article.getAttribute('aria-label').replace('Tugas ', '');
      expect(state.actions.find((action) => action.id === id).pic).toBe(actor.id);
    }
  });
  it('keeps unfinished actions in work and separates completion, verification and archive', async () => {
    const { state, user } = setup();
    expect(screen.getByRole('article', { name: 'Tugas ACT-001' })).toBeTruthy();
    expect(screen.queryByRole('article', { name: 'Tugas ACT-002' })).toBeNull();
    await user.click(screen.getByRole('button', { name: /^Action selesai/ }));
    for (const article of articles()) {
      const action = state.actions.find((item) => `Tugas ${item.id}` === article.getAttribute('aria-label'));
      expect(action.status).toBe('done');
      expect(['review','closed'].includes(state.issues.find((issue) => issue.id === action.issue).status)).toBe(false);
    }
    for (const [label, status] of [['Menunggu verifikasi', 'review'], ['Arsip Closed', 'closed']]) {
      await user.click(screen.getByRole('button', { name: new RegExp(`^${label}`) }));
      expect(articles().length).toBeGreaterThan(0);
      for (const article of articles()) {
        const action = state.actions.find((item) => `Tugas ${item.id}` === article.getAttribute('aria-label'));
        expect(state.issues.find((issue) => issue.id === action.issue).status).toBe(status);
      }
      screen.getAllByRole('checkbox').forEach((check) => expect(check.disabled).toBe(true));
      expect(screen.queryByRole('textbox', { name: /^Tambah checklist/ })).toBeNull();
    }
  });
  it('supports checklist updates, adding steps, action updates and detail callbacks', async () => {
    const { state, user, onToggleChecklist, onAddChecklistItem, onEditAction, onOpenIssue } = setup();
    const list = screen.getByRole('list', { name: /^Item checklist/ });
    const id = list.getAttribute('aria-label').replace('Item checklist ', '');
    const action = state.actions.find((item) => item.id === id);
    const unfinished = action.checklist.find((check) => !check.done);
    await user.click(within(list).getByRole('checkbox', { name: new RegExp(unfinished.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }));
    expect(onToggleChecklist).toHaveBeenCalledWith(action.id, unfinished.id, true);
    await user.type(screen.getByRole('textbox', { name: `Tambah checklist ${id}` }), '  Langkah kerja tambahan  ');
    await user.click(within(screen.getByRole('article', { name: `Tugas ${id}` })).getByRole('button', { name: 'Tambah' }));
    expect(onAddChecklistItem).toHaveBeenCalledWith(id, 'Langkah kerja tambahan');
    await user.click(screen.getByRole('button', { name: `Update status ${id}` }));
    expect(onEditAction).toHaveBeenCalledWith(action.issue, id);
    await user.click(screen.getByRole('button', { name: 'Detail issue / evaluasi' }));
    expect(onOpenIssue).toHaveBeenCalledWith(action.issue);
  });
  it('keeps people without a team on their own tasks, even when another PIC is requested', () => {
    const state = fixture();
    state.users = [...state.users, { id: 'unrelated-reader', name: 'Reader', role: 'Agent', reportsTo: 'Apul' }];
    setup({ state, actor: state.users.at(-1) });
    expect(screen.getByRole('heading', { name: 'Tugas Reader' })).toBeTruthy();
    expect(articles()).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /Ringkasan Tim/ })).toBeNull();
    expect(screen.queryByLabelText('Pilih PIC tugas')).toBeNull();
  });
  it('lets a TL see only their own tasks, not a colleague\'s', () => {
    const state = createBoardSeed(today);
    const apul = state.users.find((u) => u.id === 'leader-apul');
    setup({ state, actor: apul, selected: 'leader-antra' });
    expect(screen.getByRole('heading', { name: `Tugas ${apul.name}` })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Ringkasan Tim/ })).toBeNull();
  });
  it('paginates tasks and opens only one checklist at a time', async () => {
    const state = fixture();
    for (let index = 0; index < 12; index++) state.actions.push({ ...state.actions[0], id: `ACT-EXTRA-${index}`, checklist: state.actions[0].checklist.map((check) => ({ ...check, id: `${check.id}-extra-${index}` })) });
    const { user } = setup({ state });
    expect(articles()).toHaveLength(8);
    expect(screen.getAllByRole('list', { name: /^Item checklist/ })).toHaveLength(1);
    const second = within(articles()[1]).getByRole('button', { name: /^Checklist/ });
    await user.click(second);
    expect(screen.getAllByRole('list', { name: /^Item checklist/ })).toHaveLength(1);
    await user.click(within(screen.getByRole('navigation', { name: 'Halaman tugas PIC' })).getByRole('button', { name: 'Berikutnya' }));
    expect(articles().length).toBeLessThanOrEqual(8);
    expect(screen.getByText(/^Halaman 2 dari /)).toBeTruthy();
    await user.type(screen.getByLabelText('Cari tugas PIC'), 'ACT001');
    expect(articles()).toHaveLength(1);
    expect(screen.getByRole('article', { name: 'Tugas ACT-001' })).toBeTruthy();
  });
  it('gives managers a separate team summary and opens the chosen PIC workspace', async () => {
    const state = createBoardSeed(today);
    const actor = state.users.find((user) => user.role === 'OM');
    const { user, onSelectPic } = setup({ state, actor, selected: '' });
    const region = screen.getByRole('region', { name: 'Ringkasan tugas tim' });
    expect(screen.queryByRole('article', { name: /^Tugas/ })).toBeNull();
    expect(within(region).getAllByRole('row').length).toBeLessThanOrEqual(10);
    const button = within(region).getAllByRole('button', { name: /^Lihat tugas/ })[0];
    const name = button.getAttribute('aria-label').replace('Lihat tugas ', '');
    await user.click(button);
    expect(onSelectPic).toHaveBeenCalledWith(state.users.find((member) => member.name === name).id);
    expect(screen.getByRole('heading', { name: `Tugas ${name}` })).toBeTruthy();
  });
  it('OM sees one row per direct report with the whole sub-team rolled up, and can open the breakdown', async () => {
    const state = createBoardSeed(today);
    const om = state.users.find((u) => u.id === 'om-jolly');
    const { user } = setup({ state, actor: om, selected: '' });
    const region = screen.getByRole('region', { name: 'Ringkasan tugas tim' });
    const tl = state.users.find((u) => u.id === 'leader-antra');
    expect(within(region).queryByRole('button', { name: `Lihat tugas ${tl.name}` })).toBeNull();
    expect(within(region).getByText('Tim Harry Kurniawan R')).toBeTruthy();
    const harryTasks = state.actions.filter((a) => state.users.find((u) => u.id === a.pic && (u.id === 'koord-harry' || /Harry/.test(u.reportsTo || ''))));
    expect(harryTasks.length).toBeGreaterThan(0);
    await user.click(within(region).getByRole('button', { name: 'Rincian tim Harry Kurniawan R' }));
    expect(within(region).getByRole('button', { name: `Lihat tugas ${tl.name}` })).toBeTruthy();
    expect(within(region).queryByRole('button', { name: /Lihat tugas Hamzah/ })).toBeNull(); // Azhrina's team stays closed
  });
  it('a Koordinator sees only their own team, can open its members but not another team', () => {
    const state = createBoardSeed(today);
    const harry = state.users.find((u) => u.id === 'koord-harry');
    setup({ state, actor: harry, selected: 'leader-hamzah' });
    expect(screen.getByRole('heading', { name: `Tugas ${harry.name}` })).toBeTruthy(); // Hamzah is Azhrina's team
    const picker = screen.getByLabelText('Pilih PIC tugas');
    const ids = [...picker.options].map((o) => o.value);
    expect(ids).toContain('leader-antra');
    expect(ids).not.toContain('leader-hamzah');
  });
  it('flags issues assigned without any action and issues waiting for the viewer\'s verification', () => {
    const state = createBoardSeed(today);
    const harry = state.users.find((u) => u.id === 'koord-harry');
    state.issues = [...state.issues, { ...state.issues[0], id: 'ISS-NEW', title: 'Issue baru dari OM', owner: 'koord-harry', reviewer: 'om-jolly', status: 'open', createdAt: '2026-12-01T08:00:00Z' }];
    setup({ state, actor: harry, selected: 'koord-harry' });
    const notice = screen.getByRole('region', { name: 'Issue belum ada action' });
    expect(within(notice).getByRole('button', { name: /^ISS-NEW · / })).toBeTruthy();
    cleanup();
    const om = state.users.find((u) => u.id === 'om-jolly');
    state.issues = [...state.issues, { ...state.issues[0], id: 'ISS-REV', title: 'Siap diverifikasi', owner: 'koord-harry', reviewer: 'om-jolly', status: 'review' }];
    setup({ state, actor: om, selected: '' });
    const banner = screen.getByRole('status', { name: 'Menunggu verifikasi Anda' });
    const expected = state.issues.filter((i) => i.status === 'review' && i.reviewer === 'om-jolly').length;
    expect(within(banner).getByText(`${expected} issue menunggu verifikasi close Anda`)).toBeTruthy();
  });
  it('shows the next unchecked step on collapsed cards and who to report to when the PIC is not the executor', () => {
    const { state } = setup();
    const card = articles()[1]; // only the first card is expanded
    const task = state.actions.find((a) => card.getAttribute('aria-label') === `Tugas ${a.id}`);
    const next = task.checklist.find((c) => !c.done);
    if (next) expect(within(card).getByText(next.text)).toBeTruthy();
    const issue = state.issues.find((i) => i.id === task.issue);
    if (issue.owner !== task.pic) expect(within(card).getByText(/^Lapor ke pelaksana issue:/)).toBeTruthy();
  });
  it('creates an action straight from the "no action yet" notice', async () => {
    const state = createBoardSeed(today);
    const harry = state.users.find((u) => u.id === 'koord-harry');
    state.issues = [...state.issues, { ...state.issues[0], id: 'ISS-NEW', title: 'Issue baru dari OM', owner: 'koord-harry', reviewer: 'om-jolly', status: 'open', createdAt: '2026-12-01T08:00:00Z' }];
    const { onNewAction, user } = setup({ state, actor: harry, selected: 'koord-harry' });
    await user.click(screen.getByRole('button', { name: 'Buat action untuk ISS-NEW' }));
    expect(onNewAction).toHaveBeenCalledWith('ISS-NEW');
  });
  it('team summary leads with what needs attention and keeps only the core columns', async () => {
    const state = createBoardSeed(today);
    const om = state.users.find((u) => u.id === 'om-jolly');
    const { user } = setup({ state, actor: om, selected: '' });
    const region = screen.getByRole('region', { name: 'Ringkasan tugas tim' });
    const attention = within(region).getByLabelText('Perlu perhatian');
    expect(within(attention).getAllByRole('button')).toHaveLength(4);
    const headers = within(region).getAllByRole('columnheader').map((h) => h.textContent.replace(' ↓', ''));
    expect(headers).toEqual(['PIC / Tim', 'Perlu dikerjakan', 'Terlambat', 'Terhambat', 'Progres checklist', 'Update terakhir', 'Issue tanpa action', 'Tugas']);
    await user.click(within(attention).getByRole('button', { name: /Action terhambat/ }));
    expect(within(region).getByRole('columnheader', { name: /Terhambat/ }).getAttribute('aria-sort')).toBe('descending');
  });
});
