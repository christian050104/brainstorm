// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DashboardView from '@/features/dashboard/DashboardView';
import { createDemoSeed } from '@/lib/domain/seedData';

const today = '2026-12-11';
const handlers = () => ({ onNavigate: vi.fn(), onOpenIssue: vi.fn(), onNewIssue: vi.fn(), onSelectPicTasks: vi.fn(), onToast: vi.fn() });
afterEach(cleanup);

describe('Dashboard Monitoring & Operasional', () => {
  it('drops the duplicate workflow strip and lists only PICs that need help', async () => {
    const state = createDemoSeed(today);
    const h = handlers();
    render(<DashboardView state={state} today={today} {...h} />);
    expect(screen.queryByRole('region', { name: 'Alur kerja operasional' })).toBeNull();
    const pics = screen.getByRole('region', { name: 'PIC perlu dibantu' });
    const rows = within(pics).queryAllByRole('listitem');
    rows.forEach((row) => expect(row.textContent).toMatch(/terlambat|terhambat|tidak diupdate/));
    if (rows.length) {
      await userEvent.setup().click(within(rows[0]).getAllByRole('button')[0]);
      expect(h.onSelectPicTasks).toHaveBeenCalled();
    } else {
      expect(within(pics).getByText(/Semua PIC terkendali/)).toBeTruthy();
    }
  });

  it('shows Data Live next to linked issues and the spread per region', async () => {
    const state = createDemoSeed(today);
    const issue = state.issues.find((i) => i.status !== 'closed');
    Object.assign(issue, { kpiKey: 'pranpc.rr', kpiScope: 'area', region: 'SUMBAGUT', direction: 'up', baseline: 5, target: 10 });
    const kpi = { catalog: [{ key: 'pranpc.rr', unit: '%' }], values: { 'pranpc.rr': { area: { value: 12.5 } } } };
    const h = handlers();
    render(<DashboardView state={state} today={today} kpi={kpi} {...h} />);
    expect(screen.getAllByText(/Data Live 12,50% · target ≥ 10 ✓/).length).toBeGreaterThan(0);
    expect(screen.getByText(/1 sudah capai target/)).toBeTruthy();
    const regions = screen.getByRole('region', { name: 'Issue aktif per region' });
    await userEvent.setup().click(within(regions).getByRole('button', { name: /^SUMBAGUT/ }));
    expect(h.onNavigate).toHaveBeenCalledWith('issues', { search: 'SUMBAGUT' });
  });
});
