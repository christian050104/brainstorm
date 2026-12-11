// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import IssueKanbanBoard from '@/features/issues/IssueKanbanBoard';
import App from '@/WorkspaceApp';
import { createBoardSeed } from '@/lib/domain/seedData';
import { ISSUE_STATUS } from '@/lib/domain/opsEngine';

afterEach(() => { cleanup(); vi.restoreAllMocks(); window.history.replaceState(null, '', '/'); });
const today = '2026-12-09';
function setup() {
  const state = createBoardSeed(today); const open = vi.fn();
  render(<IssueKanbanBoard issues={state.issues} state={state} today={today} filterKey="all" onOpenIssue={open} />);
  return { state, open, user: userEvent.setup() };
}
const cards = (region) => within(region).queryAllByRole('button', { name: /^Buka issue/ });

describe('large issue board', () => {
  it('retains the column page and scroll position after opening and closing the issue detail page', async () => {
    const state = createBoardSeed(today);
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    render(<App initialWorkspace={state} serverToday={today} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Pemetaan Issue/ }));
    await user.click(screen.getByRole('button', { name: 'Papan Alur' }));
    const region = screen.getByRole('region', { name: 'Terbuka' });
    await user.click(within(region).getByRole('button', { name: 'Halaman berikutnya Terbuka' }));
    const list = within(region).getByRole('list'); list.scrollTop = 120;
    const trigger = cards(region)[0];
    const id = trigger.getAttribute('aria-label').match(/Buka issue ([^:]+):/)[1];
    await user.click(trigger);
    expect(screen.getByRole('button', { name: /^Kembali ke/ })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Terbuka' })).toBeNull(); // board is hidden, not unmounted
    await user.click(screen.getByRole('button', { name: /^Kembali ke/ }));
    expect(within(region).getByText('2/2')).toBeTruthy();
    expect(cards(region)).toHaveLength(4);
    expect(list.scrollTop).toBe(120);
  });

  it('bounds each status to eight cards and paginates columns independently', async () => {
    const { user } = setup();
    const regions = screen.getAllByRole('region');
    expect(regions).toHaveLength(5);
    regions.forEach((region) => expect(cards(region)).toHaveLength(8));
    const open = screen.getByRole('region', { name: ISSUE_STATUS.open.short });
    const active = screen.getByRole('region', { name: ISSUE_STATUS.active.short });
    const activeIds = cards(active).map((card) => card.getAttribute('aria-label'));
    const firstIds = cards(open).map((card) => card.getAttribute('aria-label'));
    const list = within(open).getByRole('list'); list.scrollTop = 300;
    await user.click(within(open).getByRole('button', { name: 'Halaman berikutnya Terbuka' }));
    expect(cards(open)).toHaveLength(4);
    expect(cards(open).some((card) => firstIds.includes(card.getAttribute('aria-label')))).toBe(false);
    expect(cards(active).map((card) => card.getAttribute('aria-label'))).toEqual(activeIds);
    expect(list.scrollTop).toBe(0);
    expect(within(open).getByRole('button', { name: 'Halaman berikutnya Terbuka' }).disabled).toBe(true);
  });

  it('changes the page size and resets column pages', async () => {
    const { user } = setup();
    const region = screen.getByRole('region', { name: 'Terbuka' });
    await user.click(within(region).getByRole('button', { name: 'Halaman berikutnya Terbuka' }));
    await user.selectOptions(screen.getByLabelText('Kartu per halaman kolom'), '4');
    expect(cards(region)).toHaveLength(4);
    expect(within(region).getByText('1/3')).toBeTruthy();
    screen.getAllByRole('region').forEach((column) => expect(cards(column).length).toBeLessThanOrEqual(4));
  });

  it('focuses one status and keeps issue details clickable', async () => {
    const { user, open } = setup();
    await user.click(screen.getByRole('button', { name: /^Terhambat 12/ }));
    expect(screen.getAllByRole('region')).toHaveLength(1);
    const region = screen.getByRole('region', { name: 'Terhambat' });
    const card = cards(region)[0];
    const id = card.getAttribute('aria-label').match(/Buka issue ([^:]+):/)[1];
    await user.click(card);
    expect(open).toHaveBeenCalledWith(id);
    await user.click(screen.getByRole('button', { name: /^Semua Status/ }));
    expect(screen.getAllByRole('region')).toHaveLength(5);
  });

  it('filters actual overdue issues and excludes closed issues', async () => {
    const { user, state } = setup();
    await user.click(screen.getByRole('checkbox', { name: /Hanya terlambat/ }));
    for (const card of screen.queryAllByRole('button', { name: /^Buka issue/ })) {
      const id = card.getAttribute('aria-label').match(/Buka issue ([^:]+):/)[1];
      const issue = state.issues.find((item) => item.id === id);
      expect(issue.status).not.toBe('closed'); expect(issue.due < today).toBe(true);
    }
    expect(cards(screen.getByRole('region', { name: 'Closed' }))).toHaveLength(0);
  });

  it('sorts the cards by deadline when requested', async () => {
    const { user, state } = setup();
    await user.selectOptions(screen.getByLabelText('Urutkan papan'), 'due');
    for (const [status, config] of Object.entries(ISSUE_STATUS)) {
      const expected = state.issues.filter((issue) => issue.status === status).sort((a,b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id));
      const actual = cards(screen.getByRole('region', { name: config.short })).map((card) => card.getAttribute('aria-label').match(/Buka issue ([^:]+):/)[1]);
      expect(actual).toEqual(expected.slice(0,8).map((issue) => issue.id));
    }
  });

  it('orders updates by actual time and interprets timestamps without offsets as WIB', async () => {
    const state = createBoardSeed(today);
    const original = state.issues.filter((issue) => issue.status === 'open');
    const issues = [
      { ...original[0], updatedAt: '2026-12-09T08:00:00Z' },
      { ...original[1], updatedAt: '2026-12-09T14:30:00' },
    ];
    render(<IssueKanbanBoard issues={issues} state={state} today={today} filterKey="time-order" onOpenIssue={() => {}} />);
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText('Urutkan papan'), 'updated');
    expect(cards(screen.getByRole('region', { name: 'Terbuka' }))[0].getAttribute('aria-label')).toContain(issues[0].id);
  });
});
