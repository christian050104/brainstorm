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
function setup({ state = fixture(), actor = state.users[0], selected = 'leader-apul' } = {}) {
  const callbacks = { onOpenIssue: vi.fn(), onEditAction: vi.fn(), onToggleChecklist: vi.fn(), onAddChecklistItem: vi.fn(), onJumpAiReminder: vi.fn(), onSelectPic: vi.fn() };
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
  it('keeps unrelated actors read-only even when another PIC is selected', () => {
    setup({ actor: { id: 'unrelated-reader', name: 'Reader', role: 'Agent' } });
    screen.getAllByRole('checkbox').forEach((check) => expect(check.disabled).toBe(true));
    expect(screen.queryByRole('button', { name: /^Update status/ })).toBeNull();
    expect(screen.queryByRole('textbox', { name: /^Tambah checklist/ })).toBeNull();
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
});
