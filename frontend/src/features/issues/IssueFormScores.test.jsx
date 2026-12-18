// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import IssueModal from '@/features/issues/IssueFormModal';
import { createDemoSeed } from '@/lib/domain/seedData';

// Peringatan lunak muncul di dialog konfirmasi; tes yang hanya menguji penyimpanan langsung menyetujuinya.
const confirmIfAsked = () => {
  const keep = screen.queryByRole('button', { name: 'Tetap Simpan' });
  if (keep) fireEvent.click(keep);
};

const today = '2026-12-11';

describe('new issue priority scores', () => {
  afterEach(cleanup);

  it('starts unrated, explains each level, and needs only impact + urgency', async () => {
    const state = createDemoSeed(today);
    const actor = state.users.find((u) => u.id === 'om-jolly');
    const onSave = vi.fn();
    render(<IssueModal state={state} actor={actor} today={today} onClose={vi.fn()} onSave={onSave} />);

    expect(screen.getByText('isi dampak & urgensi')).toBeTruthy();
    const impact = screen.getByLabelText(/Dampak Bisnis/);
    expect(impact.value).toBe('');
    expect(within5(impact)).toContain('5 · Sangat besar (mengancam target Area)');

    fireEvent.change(impact, { target: { value: '5' } });
    expect(screen.getAllByText('Sangat besar (mengancam target Area)').length).toBeGreaterThan(0);

    // fill every other required field so the score check is the one that speaks
    for (const [label, value] of [[/^Judul/, 'Contoh issue'], [/^Nama tools/, 'Dashboard X'], [/^Region/, 'SUMBAGUT'], [/^Kanal/, 'OBC Dunning (C3MR)'], [/^Kategori/, 'Data & Tools'], [/^Akar masalah/, 'Kualitas Data Pelanggan'], [/^Bukti awal/, 'Sebagian besar kontak gagal'], [/^Syarat close/, 'Target tercapai dan terbukti'], [/^Pelaksana issue/, 'koord-harry']]) {
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    }
    fireEvent.submit(impact.closest('form'));
    expect(await screen.findByText(/Isi skor Dampak dan Urgensi/)).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();

    // Readiness & effort are optional.
    fireEvent.change(screen.getByLabelText(/^Mendesak/), { target: { value: '4' } });
    fireEvent.submit(impact.closest('form'));
    confirmIfAsked();
    await vi.waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toMatchObject({ impact: 5, urgency: 4, readiness: null, effort: null });
    expect(screen.getByText('P1')).toBeTruthy();
  });

  it('prefills a new issue from a Data Live breakdown row', () => {
    const state = createDemoSeed(today);
    const actor = state.users.find((u) => u.id === 'om-jolly');
    const kpi = {
      catalog: [{ key: 'pranpc.rr', label: '%RR PraNPC', unit: '%', direction: 'up', source: 'pranpc' }],
      sources: [{ id: 'pranpc', label: 'PraNPC', prevCutoff: '2026-11-17' }],
      values: { 'pranpc.rr': { area: { value: 8.36 }, 'branch:MEDAN': { value: 5.13, prevValue: 8.68, targetValue: 28.3, period: '2026-12' } } },
    };
    render(<IssueModal state={state} actor={actor} today={today} kpi={kpi} prefill={{ kpiKey: 'pranpc.rr', kpiScope: 'branch:MEDAN' }} onClose={vi.fn()} onSave={vi.fn()} />);
    expect(screen.getByLabelText(/^Judul/).value).toBe('%RR PraNPC Branch MEDAN di bawah target');
    expect(screen.getByLabelText(/^Branch/).value).toBe('MEDAN');
    expect(screen.getByLabelText(/^Cakupan/).value).toBe('branch:MEDAN');
    expect(screen.getByLabelText(/^Target/).value).toBe('28.3');
    expect(screen.getByLabelText(/^Nama tools/).value).toBe('Momentum Ops Data Live · PraNPC · %RR PraNPC');
    expect(screen.getByLabelText(/^Bukti awal/).value).toContain('5,13%');
    expect(screen.getByLabelText(/^Syarat close/).value).toContain('≥ 28,30%');
  });
});

function within5(select) {
  return Array.from(select.options).map((o) => o.textContent.trim());
}
