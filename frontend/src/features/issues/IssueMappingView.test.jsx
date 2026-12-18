// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import IssueMappingView from '@/features/issues/IssueMappingView';
import IssueKanbanCard from '@/features/issues/IssueKanbanCard';
import App from '@/WorkspaceApp';
import { createDemoSeed } from '@/lib/domain/seedData';
import { ROOT_CAUSES, SOURCE_TYPES } from '@/lib/domain/opsEngine';

afterEach(() => { cleanup(); vi.restoreAllMocks(); window.history.replaceState(null, '', '/'); });
const today = '2026-12-09';
const strip = (text) => text.replace(/\\s+/g, ' ').trim();
function setup(state = createDemoSeed(today)) {
  const open = vi.fn();
  const view = render(<IssueMappingView state={state} today={today} onOpenIssue={open} onNewIssue={() => {}} />);
  return { state, open, ...view, user: userEvent.setup() };
}
function displayedIssues(region, state) {
  return state.issues.filter((issue) => within(region).queryByRole('button', { name: issue.title, exact: true }));
}

describe('mapping group navigation', () => {
  it('opens detail as a full page and restores the map, group and filters after going back', async () => {
    const state = createDemoSeed(today);
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    render(<App initialWorkspace={state} serverToday={today} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Pemetaan Issue/ }));
    await user.click(screen.getByRole('button', { name: 'Peta Sebaran' }));
    await user.selectOptions(screen.getByLabelText('Filter status'), 'open');
    const category = 'Proses & SOP';
    const matches = state.issues.filter((issue) => issue.status === 'open' && issue.category === category);
    await user.click(screen.getByRole('button', { name: `Lihat ${matches.length} issue: ${category}` }));
    await user.click(within(screen.getByRole('region', { name: category })).getByRole('button', { name: matches[0].title, exact: true }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: matches[0].title })).toBeTruthy();
    expect(document.querySelector('#main-navigation [aria-current="page"]').textContent).toContain('Pemetaan Issue');
    expect(document.body.style.overflow).toBe('');
    await user.click(screen.getByRole('button', { name: /^Kembali ke Pemetaan Issue/ }));
    expect(screen.getByRole('dialog', { name: category })).toBeTruthy();
    expect(screen.getByRole('region', { name: category })).toBeTruthy();
    expect(screen.getByLabelText('Filter status').value).toBe('open');
    await user.click(within(screen.getByRole('dialog', { name: category })).getByRole('button', { name: 'Tutup dialog' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).toBe('');
  });

  it('opens detail from the dashboard as a page and returns to the dashboard', async () => {
    const state = createDemoSeed(today);
    render(<App initialWorkspace={state} serverToday={today} />);
    const user = userEvent.setup();
    const issue = state.issues.find((item) => item.id === 'ISS-001');
    await user.click(screen.getByRole('button', { name: /Dashboard Tim/ }));
    await user.click(screen.getByRole('button', { name: issue.title, exact: true }));
    expect(screen.getByRole('heading', { level: 1, name: issue.title })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /Dashboard Monitoring/ })).toBeNull();
    expect(screen.getByRole('navigation', { name: 'Bagian halaman' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /^Kembali ke Dashboard Tim/ }));
    expect(screen.getByRole('heading', { name: /Dashboard Monitoring/ })).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 1, name: issue.title })).toBeNull();
  });

  it('keeps the issue page visible under a form dialog and returns to it after cancelling', async () => {
    const state = createDemoSeed(today);
    render(<App initialWorkspace={state} serverToday={today} currentUser={{ id: 'om-jolly' }} />);
    const user = userEvent.setup();
    const issue = state.issues.find((item) => item.id === 'ISS-001');
    await user.click(screen.getByRole('button', { name: /Dashboard Tim/ }));
    await user.click(screen.getByRole('button', { name: issue.title, exact: true }));
    await user.click(screen.getAllByRole('button', { name: 'Tambah Action & PIC' })[0]);
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('dialog').getAttribute('aria-label')).toContain('Tambah Action untuk');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Tutup dialog' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: issue.title })).toBeTruthy();
  });

  it('leaves the issue page when another menu item is chosen', async () => {
    const state = createDemoSeed(today);
    render(<App initialWorkspace={state} serverToday={today} />);
    const user = userEvent.setup();
    const issue = state.issues.find((item) => item.id === 'ISS-001');
    await user.click(screen.getByRole('button', { name: /Dashboard Tim/ }));
    await user.click(screen.getByRole('button', { name: issue.title, exact: true }));
    await user.click(screen.getByRole('button', { name: /3 · Evaluasi Berkala/ }));
    expect(screen.queryByRole('heading', { level: 1, name: issue.title })).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: /Evaluasi/ })).toBeTruthy();
  });

  it('opens the exact category issues and their detail, then restores focus when closed', async () => {
    const { state, open, user } = setup();
    await user.click(screen.getByRole('button', { name: 'Peta Sebaran' }));
    const category = 'Proses & SOP';
    const expected = state.issues.filter((issue) => issue.category === category);
    const trigger = screen.getByRole('button', { name: `Lihat ${expected.length} issue: ${category}` });
    await user.click(trigger);
    const region = screen.getByRole('region', { name: category });
    expect(displayedIssues(region, state).map((issue) => issue.id).sort()).toEqual(expected.map((issue) => issue.id).sort());
    expect(document.activeElement).toBe(within(screen.getByRole('dialog', { name: category })).getByRole('button', { name: 'Tutup dialog' }));
    await user.click(within(region).getByRole('button', { name: expected[0].title, exact: true }));
    expect(open).toHaveBeenCalledWith(expected[0].id, expect.any(Array));
    await user.click(within(region).getByRole('button', { name: 'Kembali ke Peta' }));
    expect(screen.queryByRole('region', { name: category })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('supports location, root-cause and source groups with the same active status filter', async () => {
    const { state, user } = setup();
    await user.click(screen.getByRole('button', { name: 'Peta Sebaran' }));
    await user.selectOptions(screen.getByLabelText('Filter status'), 'open');
    const target = state.issues.find((issue) => issue.status === 'open');
    for (const [field, value, label] of [
      ['location', target.location, target.location],
      ['rootCause', target.rootCause, target.rootCause],
      ['sourceType', target.sourceType, SOURCE_TYPES[target.sourceType].label],
    ]) {
      const expected = state.issues.filter((issue) => issue.status === 'open' && issue[field] === value);
      await user.click(screen.getByRole('button', { name: `Lihat ${expected.length} issue: ${label}` }));
      const region = screen.getByRole('region', { name: label });
      expect(displayedIssues(region, state).map((issue) => issue.id).sort()).toEqual(expected.map((issue) => issue.id).sort());
      expect(within(region).queryByText(state.issues.find((issue) => issue.status === 'closed').title)).toBeNull();
      await user.click(within(screen.getByRole('dialog', { name: label })).getByRole('button', { name: 'Tutup dialog' }));
    }
  });

  it('paginates selected groups in eight rows and resets the page when filters change', async () => {
    const state = createDemoSeed(today);
    state.issues.forEach((issue) => { issue.rootCause = ROOT_CAUSES[0]; });
    const { user } = setup(state);
    await user.click(screen.getByRole('button', { name: 'Peta Sebaran' }));
    await user.click(screen.getByRole('button', { name: `Lihat 12 issue: ${ROOT_CAUSES[0]}` }));
    let region = screen.getByRole('region', { name: ROOT_CAUSES[0] });
    const firstPage = displayedIssues(region, state);
    expect(firstPage).toHaveLength(8);
    await user.click(within(region).getByRole('button', { name: 'Berikutnya' }));
    const secondPage = displayedIssues(region, state);
    expect(secondPage).toHaveLength(4);
    expect(secondPage.some((issue) => firstPage.includes(issue))).toBe(false);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Tutup dialog' }));
    await user.selectOptions(screen.getByLabelText('Filter kategori'), 'Proses & SOP');
    const remaining = state.issues.filter((issue) => issue.category === 'Proses & SOP').length;
    await user.click(screen.getByRole('button', { name: `Lihat ${remaining} issue: ${ROOT_CAUSES[0]}` }));
    region = screen.getByRole('region', { name: ROOT_CAUSES[0] });
    expect(displayedIssues(region, state).every((issue) => issue.category === 'Proses & SOP')).toBe(true);
    expect(strip(within(region).getByText(/Halaman/).textContent)).toBe('Halaman 1 dari 1');
  });

  it('shows an empty selection after data changes instead of unrelated issues', async () => {
    const { state, open, user, rerender } = setup();
    await user.click(screen.getByRole('button', { name: 'Peta Sebaran' }));
    const label = SOURCE_TYPES.data_tools.label;
    const count = state.issues.filter((issue) => issue.sourceType === 'data_tools').length;
    await user.click(screen.getByRole('button', { name: `Lihat ${count} issue: ${label}` }));
    const changed = { ...state, issues: state.issues.map((issue) => ({ ...issue, sourceType: 'interview_agent' })) };
    rerender(<IssueMappingView state={changed} today={today} onOpenIssue={open} onNewIssue={() => {}} />);
    const region = screen.getByRole('region', { name: label });
    expect(displayedIssues(region, state)).toHaveLength(0);
    expect(within(region).getByText(/Tidak ada issue pada kelompok ini/)).toBeTruthy();
  });
});

describe('simplified kanban cards', () => {
  it('keeps one checklist progress indicator, preserves the downward target, and opens detail', async () => {
    const state = createDemoSeed(today);
    const issue = state.issues.find((item) => item.id === 'ISS-003');
    state.evaluations.push({ ...state.evaluations[0], id: 'EVA-TEST', issue: issue.id, actual: 10, createdAt: '2026-12-09T09:00:00' });
    const open = vi.fn();
    const user = userEvent.setup();
    render(<IssueKanbanCard state={state} issue={issue} today={today} onOpenIssue={open} />);
    expect(screen.getAllByRole('progressbar')).toHaveLength(1);
    expect(screen.getByText(/Aktual/).textContent).toContain('Target ≤ 2 jam');
    await user.click(screen.getByRole('button', { name: `Buka issue ${issue.id}: ${issue.title}` }));
    expect(open).toHaveBeenCalledWith(issue.id);
  });

  it('does not substitute the baseline for an unmeasured result', () => {
    const state = createDemoSeed(today);
    render(<IssueKanbanCard state={state} issue={state.issues.find((item) => item.id === 'ISS-012')} today={today} onOpenIssue={() => {}} />);
    expect(screen.getByText('Hasil belum diukur')).toBeTruthy();
    expect(screen.getByText('Belum ada')).toBeTruthy();
  });
});

describe('register attention chips, sorting and age', () => {
  it('counts what needs attention, filters on click and sorts the register', async () => {
    const { createBoardSeed } = await import('@/lib/domain/seedData');
    const { summarizeIssueAttention, sortIssues } = await import('@/lib/domain/opsEngine');
    const state = createBoardSeed('2026-12-09');
    const today = '2026-12-09';
    const summary = summarizeIssueAttention(state, today);
    const withAction = new Set(state.actions.map((a) => a.issue));
    const active = state.issues.filter((i) => i.status !== 'closed');
    expect(summary.overdue).toBe(active.filter((i) => i.due < today).length);
    expect(summary.noAction).toBe(active.filter((i) => !withAction.has(i.id)).length);

    const byDue = sortIssues(state.issues, 'due');
    expect(byDue.map((i) => i.due)).toEqual(byDue.map((i) => i.due).slice().sort());
    const oldest = sortIssues(state.issues, 'oldest');
    expect(oldest[0].createdAt <= oldest.at(-1).createdAt).toBe(true);

    cleanup();
    render(<IssueMappingView state={state} today={today} onOpenIssue={vi.fn()} onNewIssue={vi.fn()} />);
    const user = userEvent.setup();
    const chip = screen.getByRole('button', { name: new RegExp(`^Lewat tenggat\\s*${summary.overdue}$`) });
    await user.click(chip);
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect(document.body.textContent).toContain(`Menampilkan ${summary.overdue} dari`);
    await user.selectOptions(screen.getByLabelText('Urutkan issue'), 'due');
    expect(screen.getByLabelText('Urutkan issue').value).toBe('due');
    expect(screen.getAllByText(/^Umur \d+ hari$/).length).toBeGreaterThan(0);
  });
});
