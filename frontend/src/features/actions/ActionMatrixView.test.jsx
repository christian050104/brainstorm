// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ActionMatrixView from '@/features/actions/ActionMatrixView';
import { createBoardSeed } from '@/lib/domain/seedData';
import { ACTION_QUADRANTS, classifyActionQuadrant } from '@/lib/domain/opsEngine';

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
      const region = screen.getByRole('region', { name: `Kuadran ${config.label}` });
      const total = active.filter((action) => classifyActionQuadrant(action).key === config.key).length;
      expect(cards(region)).toHaveLength(Math.min(total, 4));
    }
    const region = screen.getByRole('region', { name: 'Kuadran Quick Win' });
    const other = screen.getByRole('region', { name: 'Kuadran Major Impact' });
    const original = cards(region).map((card) => card.getAttribute('aria-label'));
    const otherIds = cards(other).map((card) => card.getAttribute('aria-label'));
    await user.click(within(region).getByRole('button', { name: 'Halaman berikutnya Quick Win' }));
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

  it('focuses one quadrant and supports eight cards per page', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: /^Quick Win/ }));
    expect(screen.queryAllByRole('region', { name: /^Kuadran/ })).toHaveLength(1);
    await user.selectOptions(screen.getByLabelText('Action per halaman kuadran'), '8');
    expect(cards(screen.getByRole('region', { name: 'Kuadran Quick Win' }))).toHaveLength(8);
    await user.click(screen.getByRole('button', { name: /^Semua kuadran/ }));
    expect(screen.queryAllByRole('region', { name: /^Kuadran/ })).toHaveLength(4);
  });
});
