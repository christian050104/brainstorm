// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import IssueMappingView from '@/features/issues/IssueMappingView';
import { createBoardSeed } from '@/lib/domain/seedData';

afterEach(cleanup);
const today = '2026-12-09';
async function setup() {
  const state = createBoardSeed(today);
  render(<IssueMappingView state={state} today={today} onOpenIssue={() => {}} onNewIssue={() => {}} />);
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Papan Alur' }));
  return { state, user };
}
const summary = () => screen.getByRole('status', { name: 'Hasil filter papan' });

describe('combined board filters', () => {
  it('uses one status control and synchronizes it with the register filter', async () => {
    const { user } = await setup();
    expect(screen.queryByLabelText('Filter status')).toBeNull();
    expect(within(screen.getByLabelText('Filter PIC')).queryByRole('option', { name: 'Astri Dewi Lestari' })).toBeNull();
    await user.click(screen.getByRole('button', { name: /^Closed 12/ }));
    expect(summary().textContent).toContain('12 hasil dari 60 issue');
    expect(screen.getAllByRole('region')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Register' }));
    expect(screen.getByLabelText('Filter status').value).toBe('closed');
    await user.click(screen.getByRole('button', { name: 'Papan Alur' }));
    expect(screen.getByRole('button', { name: /^Closed 12/ }).getAttribute('aria-pressed')).toBe('true');
    await user.click(screen.getByRole('button', { name: /^Terhambat 12/ }));
    expect(screen.getByRole('region', { name: 'Terhambat' })).toBeTruthy();
    expect(summary().textContent).toContain('12 hasil');
  });
  it('searches beyond visible pages and clears only the query when requested', async () => {
    const { user, state } = await setup();
    const target = state.issues.at(-1);
    await user.selectOptions(screen.getByLabelText('Filter kategori'), target.category);
    await user.type(screen.getByLabelText('Cari issue'), target.id.replace('-', ''));
    expect(summary().textContent).toContain('1 hasil dari 60 issue');
    expect(screen.getByRole('button', { name: `Buka issue ${target.id}: ${target.title}` })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Hapus pencarian' }));
    expect(screen.getByLabelText('Cari issue').value).toBe('');
    expect(screen.getByLabelText('Filter kategori').value).toBe(target.category);
    expect(summary().textContent).toContain(`${state.issues.filter((issue) => issue.category === target.category).length} hasil`);
  });
  it('resets search, global filters and board options together', async () => {
    const { user } = await setup();
    for (const [label, value] of [['Filter sumber temuan', 'data_tools'], ['Filter prioritas', 'P1'], ['Filter ritme evaluasi', '7'], ['Filter PIC', 'om-jolly'], ['Filter kategori', 'Data & Tools']]) await user.selectOptions(screen.getByLabelText(label), value);
    await user.click(screen.getByRole('checkbox', { name: /Hanya terlambat/ }));
    await user.selectOptions(screen.getByLabelText('Urutkan papan'), 'updated');
    await user.selectOptions(screen.getByLabelText('Kartu per halaman kolom'), '4');
    await user.click(screen.getByRole('button', { name: /^Terhambat/ }));
    await user.type(screen.getByLabelText('Cari issue'), 'tidakada');
    expect(summary().textContent).toContain('0 hasil');
    await user.click(screen.getByRole('button', { name: 'Reset semua filter' }));
    expect(summary().textContent).toContain('60 hasil dari 60 issue');
    for (const label of ['Cari issue', 'Filter sumber temuan', 'Filter prioritas', 'Filter ritme evaluasi', 'Filter PIC', 'Filter kategori']) expect(screen.getByLabelText(label).value).toBe('');
    expect(screen.getByRole('checkbox', { name: /Hanya terlambat/ }).checked).toBe(false);
    expect(screen.getByLabelText('Urutkan papan').value).toBe('priority');
    expect(screen.getByLabelText('Kartu per halaman kolom').value).toBe('8');
    expect(screen.getAllByRole('region')).toHaveLength(5);
  });
  it('counts focused overdue results and restarts pagination and column scroll after searching', async () => {
    const { user, state } = await setup();
    const region = screen.getByRole('region', { name: 'Terbuka' });
    await user.click(within(region).getByRole('button', { name: 'Halaman berikutnya Terbuka' }));
    within(region).getByRole('list').scrollTop = 200;
    await user.type(screen.getByLabelText('Cari issue'), 'validasi');
    expect(within(region).getByText('1/1')).toBeTruthy();
    expect(within(region).getByRole('list').scrollTop).toBe(0);
    await user.click(screen.getByRole('button', { name: 'Hapus pencarian' }));
    await user.click(screen.getByRole('button', { name: /^Terhambat 12/ }));
    await user.click(screen.getByRole('checkbox', { name: /Hanya terlambat/ }));
    const expected = state.issues.filter((issue) => issue.status === 'blocked' && issue.due < today).length;
    expect(summary().textContent).toContain(`${expected} hasil dari 60 issue`);
    expect(summary().textContent).toContain(`${expected} issue terlambat`);
  });
});
