// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ActionMatrixView from '@/features/actions/ActionMatrixView';
import { createBoardSeed } from '@/lib/domain/seedData';
import { ACTION_QUADRANTS, classifyActionQuadrant, summarizeActionAttention } from '@/lib/domain/opsEngine';

afterEach(cleanup);
const today = '2026-12-09';
function setup() {
  const state = createBoardSeed(today); const open = vi.fn();
  render(<ActionMatrixView state={state} today={today} onOpenIssue={open} />);
  return { state, open, user: userEvent.setup() };
}
const cards = (region) => within(region).queryAllByRole('button', { name: /^Detail action/ });

describe('readable action matrix', () => {
  it('keeps all quadrants and bounds the rendered cards to four per quadrant', async () => {
    const { state, user } = setup();
    const issueMap = new Map(state.issues.map((issue) => [issue.id, issue]));
    const active = state.actions.filter((action) => action.status !== 'done' && issueMap.get(action.issue).status !== 'closed');
    expect(screen.getByRole('status', { name: 'Hasil filter matriks' }).textContent).toContain(`${active.length} hasil dari ${state.actions.length} action`);
    for (const config of Object.values(ACTION_QUADRANTS)) {
      const total = active.filter((action) => classifyActionQuadrant(action).key === config.key).length;
      if (config.key === 'unrated' && !total) continue; // only shown when something is unrated
      const region = screen.getByRole('region', { name: `Kuadran ${config.label}` });
      expect(cards(region)).toHaveLength(Math.min(total, 4));
    }
    const region = screen.getByRole('region', { name: 'Kuadran Kerjakan Dulu' });
    const other = screen.getByRole('region', { name: 'Kuadran Proyek Besar' });
    const original = cards(region).map((card) => card.getAttribute('aria-label'));
    const otherIds = cards(other).map((card) => card.getAttribute('aria-label'));
    await user.click(within(region).getByRole('button', { name: 'Halaman berikutnya Kerjakan Dulu' }));
    expect(cards(region).some((card) => original.includes(card.getAttribute('aria-label')))).toBe(false);
    expect(cards(other).map((card) => card.getAttribute('aria-label'))).toEqual(otherIds);
  });

  it('opens the related issue when an action card is clicked', async () => {
    const { state, open, user } = setup();
    const button = screen.getAllByRole('button', { name: /^Detail action/ })[0];
    const id = button.getAttribute('aria-label').match(/^Detail action ([^:]+):/)[1];
    await user.click(button);
    expect(open).toHaveBeenCalledWith(state.actions.find((action) => action.id === id).issue);
  });

  it('combines search and PIC filters and includes completed actions only when requested', async () => {
    const { state, user } = setup();
    const complete = state.actions.find((action) => action.status === 'done');
    await user.type(screen.getByLabelText('Cari action'), complete.id);
    expect(screen.getByRole('status', { name: 'Hasil filter matriks' }).textContent).toContain('0 hasil');
    await user.click(screen.getByRole('checkbox', { name: /Sertakan action selesai/ }));
    expect(screen.getByRole('status', { name: 'Hasil filter matriks' }).textContent).toContain('1 hasil');
    expect(screen.getByRole('button', { name: `Detail action ${complete.id}: ${complete.title}` })).toBeTruthy();
    const another = state.users.find((user) => state.actions.some((action) => action.pic === user.id) && user.id !== complete.pic);
    await user.selectOptions(screen.getByLabelText('Filter PIC action'), another.id);
    expect(screen.getByRole('status', { name: 'Hasil filter matriks' }).textContent).toContain('0 hasil');
    await user.click(screen.getByRole('button', { name: 'Reset filter matriks' }));
    expect(screen.getByLabelText('Cari action').value).toBe('');
    expect(screen.getByLabelText('Filter PIC action').value).toBe('');
    expect(screen.getByRole('checkbox', { name: /Sertakan action selesai/ }).checked).toBe(false);
  });

  it('focuses one quadrant and filters by issue', async () => {
    const { state, user } = setup();
    await user.click(screen.getByRole('button', { name: /^Kerjakan Dulu/ }));
    expect(screen.queryAllByRole('region', { name: /^Kuadran/ })).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: /^Semua kuadran/ }));
    expect(screen.queryAllByRole('region', { name: /^Kuadran/ })).toHaveLength(4);
    const issue = state.issues.find((i) => i.status !== 'closed' && state.actions.some((a) => a.issue === i.id && a.status !== 'done'));
    await user.selectOptions(screen.getByLabelText('Filter issue action'), issue.id);
    const expected = state.actions.filter((a) => a.issue === issue.id && a.status !== 'done').length;
    expect(screen.getByRole('status', { name: 'Hasil filter matriks' }).textContent).toContain(`${expected} hasil`);
  });

  it('lists the five actions to start with and counts what needs attention', async () => {
    const { state, user } = setup();
    const focus = screen.getByRole('region', { name: 'Fokus sekarang' });
    expect(within(focus).getAllByRole('button', { name: /^Fokus \d:/ })).toHaveLength(5);
    const summary = summarizeActionAttention(state.actions.filter((a) => state.issues.find((i) => i.id === a.issue).status !== 'closed'), today);
    const late = screen.getByRole('button', { name: new RegExp(`^Terlambat\\s*${summary.late}$`) });
    await user.click(late);
    expect(late.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('status', { name: 'Hasil filter matriks' }).textContent).toContain(`${summary.late} hasil`);
    await user.click(screen.getByRole('button', { name: 'Reset filter matriks' }));
    expect(late.getAttribute('aria-pressed')).toBe('false');
  });

  it('puts actions without impact or effort in their own panel instead of guessing medium', () => {
    const state = createBoardSeed(today);
    state.actions[0] = { ...state.actions[0], impactLevel: '', effortLevel: '', status: 'doing' };
    render(<ActionMatrixView state={state} today={today} onOpenIssue={vi.fn()} />);
    const region = screen.getByRole('region', { name: 'Kuadran Belum Dinilai' });
    expect(cards(region).map((card) => card.getAttribute('aria-label')).join()).toContain(state.actions[0].id);
  });

  it('counts actions per impact x effort cell and filters when a cell is clicked', async () => {
    const { state, user } = setup();
    const issueMap = new Map(state.issues.map((i) => [i.id, i]));
    const open = state.actions.filter((a) => a.status !== 'done' && issueMap.get(a.issue).status !== 'closed');
    const n = open.filter((a) => a.impactLevel === 'high' && a.effortLevel === 'low').length;
    const cell = screen.getByRole('button', { name: `Dampak Besar, Usaha Ringan (Cepat): ${n} action` });
    expect(cell.textContent).toBe(String(n));
    await user.click(cell);
    expect(screen.getByRole('status', { name: 'Hasil filter matriks' }).textContent).toContain(`${n} hasil`);
    await user.click(screen.getByRole('button', { name: 'Reset filter matriks' }));
    expect(cell.getAttribute('aria-pressed')).toBe('false');
  });

  it('shows the issue result (baseline to latest evaluation vs target) on each card', () => {
    const { state } = setup();
    const withEval = state.evaluations[0];
    const action = state.actions.find((a) => a.issue === withEval.issue && a.status !== 'done');
    if (action) expect(screen.getByTestId(`result-${action.id}`).textContent).toMatch(/Hasil issue:/);
    const none = state.actions.find((a) => a.status !== 'done' && !state.evaluations.some((e) => e.issue === a.issue));
    if (none) expect(screen.getByTestId(`result-${none.id}`).textContent).toContain('belum dievaluasi');
  });

  it('toggles "Action saya" for the signed-in PIC', async () => {
    const state = createBoardSeed(today);
    const actor = state.users.find((u) => state.actions.some((a) => a.pic === u.id && a.status !== 'done'));
    render(<ActionMatrixView state={state} today={today} actor={actor} onOpenIssue={vi.fn()} />);
    const user = userEvent.setup();
    const btn = screen.getByRole('button', { name: /^Action saya/ });
    await user.click(btn);
    expect(screen.getByLabelText('Filter PIC action').value).toBe(actor.id);
    await user.click(btn);
    expect(screen.getByLabelText('Filter PIC action').value).toBe('');
  });

  it('re-rates impact and effort from the card, only where the actor may edit', async () => {
    const state = createBoardSeed(today);
    const onRate = vi.fn().mockResolvedValue({});
    const issueMap = new Map(state.issues.map((i) => [i.id, i]));
    const isManagerRole = (u) => ['Admin', 'OM', 'Management', 'Analyst'].includes(u.role);
    const mine = state.actions.find((a) => a.status !== 'done' && issueMap.get(a.issue).status !== 'closed' && !isManagerRole(state.users.find((u) => u.id === a.pic)));
    expect(mine).toBeTruthy();
    const actor = state.users.find((u) => u.id === mine.pic);
    // a different non-manager must not get the control
    const other = state.users.find((u) => u.id !== mine.pic && !isManagerRole(u) && !state.issues.some((i) => i.id === mine.issue && i.owner === u.id));
    const stranger = render(<ActionMatrixView state={state} today={today} actor={other} onRateAction={onRate} onOpenIssue={vi.fn()} />);
    expect(screen.queryByRole('button', { name: new RegExp(`(Ubah penilaian|Nilai) action ${mine.id}$`) })).toBeNull();
    stranger.unmount();
    render(<ActionMatrixView state={state} today={today} actor={actor} onRateAction={onRate} onOpenIssue={vi.fn()} />);
    const user = userEvent.setup();
    await user.click(screen.getAllByRole('button', { name: new RegExp(`(Ubah penilaian|Nilai) action ${mine.id}$`) })[0]);
    await user.selectOptions(screen.getByLabelText(`Dampak ${mine.id}`), 'low');
    await user.selectOptions(screen.getByLabelText(`Usaha ${mine.id}`), 'low');
    await user.click(screen.getByRole('button', { name: 'Simpan' }));
    expect(onRate).toHaveBeenCalledWith(expect.objectContaining({ id: mine.id }), { impactLevel: 'low', effortLevel: 'low' });
  });
});
