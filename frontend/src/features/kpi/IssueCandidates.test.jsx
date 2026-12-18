// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LiveKpiView from '@/features/kpi/LiveKpiView';

afterEach(() => { cleanup(); window.localStorage?.clear?.(); });

const kpi = {
  catalog: [{ key: 'pranpc.rr', label: 'Recovery Rate', unit: '%', direction: 'up', source: 'pranpc' }],
  sources: [{ id: 'pranpc', label: 'PraNPC', status: 'ok' }],
  values: {
    'pranpc.rr': {
      area: { value: 20, targetValue: 21, period: '2026-12' },
      'region:SUMBAGUT': { value: 10, targetValue: 20, period: '2026-12' },
    },
  },
  history: {},
  intervalMinutes: 60,
};
const feed = { kpi, error: null, pulling: false, pullNow: vi.fn() };

describe('Kandidat Issue on Data Live', () => {
  it('suggests the KPI, creates a prefilled issue in one click, and can be dismissed', async () => {
    const onCreateIssue = vi.fn();
    const user = userEvent.setup();
    render(<LiveKpiView kpiFeed={feed} state={{ issues: [] }} onCreateIssue={onCreateIssue} />);
    const section = screen.getByRole('region', { name: 'Kandidat issue' });
    expect(within(section).getByText(/Kandidat Issue \(1\)/)).toBeTruthy();
    await user.click(within(section).getByRole('button', { name: 'Buat issue Recovery Rate Region SUMBAGUT' }));
    expect(onCreateIssue).toHaveBeenCalledWith('pranpc.rr', 'region:SUMBAGUT');
    await user.click(within(section).getByRole('button', { name: 'Abaikan Recovery Rate Region SUMBAGUT' }));
    expect(within(section).getByText(/Tidak ada kandidat baru/)).toBeTruthy();
    await user.click(within(section).getByRole('button', { name: /1 diabaikan/ }));
    expect(within(section).getByText(/Kandidat Issue \(1\)/)).toBeTruthy();
  });

  it('shows no create button to people who cannot create issues', () => {
    render(<LiveKpiView kpiFeed={feed} state={{ issues: [] }} />);
    const section = screen.getByRole('region', { name: 'Kandidat issue' });
    expect(within(section).queryByRole('button', { name: /^Buat issue/ })).toBeNull();
  });
});
