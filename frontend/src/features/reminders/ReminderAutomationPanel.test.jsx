// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ReminderAutomationPanel from '@/features/reminders/ReminderAutomationPanel';
import { createDemoSeed } from '@/lib/domain/seedData';

const status = {
  ok: true,
  enabled: true,
  time: '07:30',
  days: [1, 2, 3, 4, 5, 6],
  channel: 'email',
  smtpConfigured: true,
  testMode: false,
  testRecipient: '',
  baseUrl: 'http://localhost:3000',
  today: '2026-12-09',
  ranToday: false,
  nextRunAt: '2026-12-10T07:30',
  usersWithoutEmail: [{ id: 'leader-apul', name: 'Apul', email: 'apul@momentum.ops' }],
  lastError: null,
  runs: [],
};

function mockFetch(handlers) {
  return vi.fn(async (url, init = {}) => {
    const key = `${init.method || 'GET'} ${String(url).split('?')[0]}`;
    const body = handlers[key];
    if (!body) throw new Error(`unexpected ${key}`);
    return { ok: true, status: 200, json: async () => body };
  });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('ReminderAutomationPanel', () => {
  it('shows the schedule and warns about accounts without a real email', async () => {
    vi.stubGlobal('fetch', mockFetch({ 'GET /api/reminders/automation': status }));
    const state = createDemoSeed('2026-12-09');
    render(<ReminderAutomationPanel state={state} actor={{ id: 'om-jolly', role: 'OM', email: 'om@x.co' }} onToast={vi.fn()} />);

    expect(await screen.findByText('Senin–Sabtu · 07:30 WIB')).toBeTruthy();
    expect(screen.getByText('Aktif')).toBeTruthy();
    expect(screen.getByText(/1 akun masih memakai email bawaan/)).toBeTruthy();
  });

  it('asks for confirmation before sending today\'s digest to the whole team', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch({
      'GET /api/reminders/automation': status,
      'POST /api/reminders/automation/run-today': { ok: true, sent: 5, skipped: 2, failed: 0 },
    });
    vi.stubGlobal('fetch', fetchMock);
    const onToast = vi.fn();
    render(<ReminderAutomationPanel state={createDemoSeed('2026-12-09')} actor={{ id: 'om-jolly', role: 'OM' }} onToast={onToast} />);

    await user.click(await screen.findByRole('button', { name: /Kirim pengingat hari ini sekarang/ }));
    expect(fetchMock).not.toHaveBeenCalledWith(expect.stringContaining('run-today'), expect.anything());
    await user.click(screen.getByRole('button', { name: 'Ya, kirim' }));
    await waitFor(() => expect(onToast).toHaveBeenCalledWith('Pengingat hari ini: 5 terkirim, 2 dilewati, 0 gagal.'));
  });
});
