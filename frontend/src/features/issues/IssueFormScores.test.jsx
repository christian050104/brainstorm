// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import IssueModal from '@/features/issues/IssueFormModal';
import { createDemoSeed } from '@/lib/domain/seedData';

const today = '2026-12-11';

describe('new issue priority scores', () => {
  afterEach(cleanup);

  it('starts unrated, explains each level, and refuses to save until all four are chosen', async () => {
    const state = createDemoSeed(today);
    const actor = state.users.find((u) => u.role === 'TL');
    const onSave = vi.fn();
    render(<IssueModal state={state} actor={actor} today={today} onClose={vi.fn()} onSave={onSave} />);

    expect(screen.getByText('Belum dinilai')).toBeTruthy();
    const impact = screen.getByLabelText(/Dampak Bisnis/);
    expect(impact.value).toBe('');
    expect(within5(impact)).toContain('5 · Sangat besar (mengancam target Area)');

    fireEvent.change(impact, { target: { value: '5' } });
    expect(screen.getAllByText('Sangat besar (mengancam target Area)').length).toBeGreaterThan(0);

    // fill every other required field so the score check is the one that speaks
    for (const [label, value] of [[/^Judul/, 'Contoh issue'], [/^Lokasi/, 'SUMBAGUT - OBC Dunning'], [/^Nama Tools/, 'Dashboard X'], [/^Bukti Awal/, 'Sebagian besar kontak gagal'], [/^Indikator Hasil/, 'Persentase kontak'], [/^Satuan/, '%'], [/^Syarat Close/, 'Target tercapai dan terbukti']]) {
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    }
    fireEvent.submit(impact.closest('form'));
    expect(await screen.findByText(/Isi keempat skor prioritas/)).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });
});

function within5(select) {
  return Array.from(select.options).map((o) => o.textContent.trim());
}
