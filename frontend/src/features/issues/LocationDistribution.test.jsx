// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LocationDistribution, { summarizeLocations } from '@/features/issues/LocationDistribution';

afterEach(cleanup);

// 10 sites: "Site 01" has the most active issues, "Site 10" the fewest; one P1 at "Site 05".
const issues = Array.from({ length: 10 }, (_, i) => {
  const n = 10 - i;
  return Array.from({ length: n }, (__, k) => ({
    id: `ISS-${i}-${k}`,
    location: `Site ${String(i + 1).padStart(2, '0')}`,
    status: k === 0 && i === 2 ? 'closed' : 'open',
    impact: i === 4 && k === 0 ? 5 : 2,
    urgency: i === 4 && k === 0 ? 5 : 2,
  }));
}).flat();

function setup() {
  const onPick = vi.fn();
  const groupProps = (field, value, label, kind, count) => ({ type: 'button', 'aria-label': `Lihat ${count} issue: ${label}`, onClick: () => onPick(value) });
  render(<LocationDistribution issues={issues} groupProps={groupProps} />);
  const list = () => within(screen.getByRole('list', { name: 'Daftar lokasi' })).getAllByRole('button').map((b) => b.getAttribute('aria-label'));
  return { onPick, list, user: userEvent.setup() };
}

describe('location distribution', () => {
  it('summarises active, closed and active-P1 counts per site', () => {
    const rows = Object.fromEntries(summarizeLocations(issues).map((r) => [r.location, r]));
    expect(rows['Site 03']).toMatchObject({ total: 8, active: 7, closed: 1, p1: 0 });
    expect(rows['Site 05']).toMatchObject({ total: 6, active: 6, p1: 1 });
  });

  it('shows only the busiest 6 sites until expanded, then all of them in a scroll area', async () => {
    const { list, user } = setup();
    expect(list()).toHaveLength(6);
    expect(list()[0]).toBe('Lihat 10 issue: Site 01');
    await user.click(screen.getByRole('button', { name: /Tampilkan semua \(10\)/ }));
    expect(list()).toHaveLength(10);
    expect(screen.getByRole('list', { name: 'Daftar lokasi' }).className).toContain('overflow-y-auto');
    await user.click(screen.getByRole('button', { name: /Ringkas ke 6 teratas/ }));
    expect(list()).toHaveLength(6);
  });

  it('searches across all sites, sorts by P1 or name, and opens the picked site', async () => {
    const { list, onPick, user } = setup();
    await user.type(screen.getByLabelText('Cari lokasi'), 'site 1');
    expect(list()).toEqual(['Lihat 1 issue: Site 10']);
    await user.click(screen.getByRole('button', { name: 'Lihat 1 issue: Site 10' }));
    expect(onPick).toHaveBeenCalledWith('Site 10');
    await user.click(screen.getByLabelText('Hapus pencarian lokasi'));
    await user.selectOptions(screen.getByLabelText('Urutkan lokasi'), 'p1');
    expect(list()[0]).toBe('Lihat 6 issue: Site 05');
    await user.selectOptions(screen.getByLabelText('Urutkan lokasi'), 'name');
    expect(list()[0]).toBe('Lihat 10 issue: Site 01');
  });
});
