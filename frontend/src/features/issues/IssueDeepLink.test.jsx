// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '@/WorkspaceApp';
import { createDemoSeed } from '@/lib/domain/seedData';

afterEach(() => { cleanup(); window.history.replaceState(null, '', '/'); });
const today = '2026-12-09';

describe('issue address', () => {
  it('opens an issue straight from ?issue= and clears the address when closed', async () => {
    const state = createDemoSeed(today);
    const issue = state.issues.find((i) => i.id === 'ISS-001');
    window.history.replaceState(null, '', '/?issue=ISS-001');
    render(<App initialWorkspace={state} serverToday={today} />);
    expect(await screen.findByRole('heading', { level: 1, name: issue.title })).toBeTruthy();
    await userEvent.setup().click(screen.getByRole('button', { name: /^Kembali ke/ }));
    expect(screen.queryByRole('heading', { level: 1, name: issue.title })).toBeNull();
    expect(window.location.search).toBe('');
  });

  it('gives each opened issue its own address and follows the browser Back button', async () => {
    const state = createDemoSeed(today);
    const issue = state.issues.find((i) => i.id === 'ISS-001');
    render(<App initialWorkspace={state} serverToday={today} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Dashboard Tim/ }));
    await user.click(screen.getByRole('button', { name: issue.title, exact: true }));
    expect(window.location.search).toBe('?issue=ISS-001');
    window.history.back();
    await waitFor(() => expect(screen.queryByRole('heading', { level: 1, name: issue.title })).toBeNull());
    expect(screen.getByRole('heading', { name: /Dashboard Monitoring/ })).toBeTruthy();
  });
});

describe('page history', () => {
  it('shows "Kembali ke" after moving between pages and returns with it or the browser Back button', async () => {
    render(<App initialWorkspace={createDemoSeed(today)} serverToday={today} />);
    const user = userEvent.setup();
    expect(screen.queryByRole('button', { name: /^Kembali ke/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: /Dashboard Tim/ }));
    await user.click(screen.getByRole('button', { name: /2 · Prioritas Action/ }));
    expect(screen.getByRole('heading', { level: 1, name: /Matriks Prioritas/ })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Kembali ke Dashboard Tim' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: /Dashboard Monitoring/ })).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Kembali ke Tugas Saya' })).toBeTruthy();

    window.history.back();
    await waitFor(() => expect(screen.queryByRole('heading', { name: /Dashboard Monitoring/ })).toBeNull());
    expect(screen.queryByRole('button', { name: /^Kembali ke/ })).toBeNull();
  });
});

describe('issue creation buttons', () => {
  it('are shown to the OM and Koordinator only', () => {
    const state = createDemoSeed(today);
    const asUser = (id) => {
      cleanup();
      render(<App initialWorkspace={state} serverToday={today} currentUser={{ id, username: id }} />);
      return screen.queryByRole('button', { name: /^Issue$/ });
    };
    expect(asUser('om-jolly')).toBeTruthy();
    expect(asUser('koord-harry')).toBeTruthy();
    expect(asUser('analyst-jhon')).toBeNull();
    expect(asUser('sys-admin')).toBeNull();
    expect(asUser('leader-apul')).toBeNull();
  });
});
