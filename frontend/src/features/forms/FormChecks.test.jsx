// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import IssueModal from '@/features/issues/IssueFormModal';
import ActionModal from '@/features/actions/ActionFormModal';
import EvaluationModal from '@/features/evaluation/EvaluationFormModal';
import { createDemoSeed } from '@/lib/domain/seedData';
import { ISSUE_SCORE_SCALES, localDay } from '@/lib/domain/opsEngine';

// Peringatan lunak muncul di dialog konfirmasi; tes yang hanya menguji penyimpanan langsung menyetujuinya.
const confirmIfAsked = () => {
  const keep = screen.queryByRole('button', { name: 'Tetap Simpan' });
  if (keep) fireEvent.click(keep);
};

const today = localDay();

describe('form modal checks', () => {
  afterEach(cleanup);

  it('issue form derives the direction from baseline → target', async () => {
    const state = createDemoSeed(today);
    const issue = state.issues.find((i) => i.status !== 'closed');
    const actor = state.users.find((u) => u.id === issue.owner);
    const onSave = vi.fn();
    render(<IssueModal state={state} actor={actor} today={today} existingIssue={issue} onClose={vi.fn()} onSave={onSave} />);
    const flipped = issue.direction === 'up' ? Number(issue.baseline) - 1 : Number(issue.baseline) + 1;
    const target = screen.getByLabelText(/^Target/);
    fireEvent.change(target, { target: { value: String(flipped) } });
    // Baseline + target filled: no direction select, the direction is derived and explained.
    expect(screen.queryByLabelText(/^Arah pencapaian/)).toBeNull();
    expect(screen.getByText(/Arah otomatis dari baseline → target/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^Alasan perubahan/), { target: { value: 'uji' } });
    fireEvent.submit(target.closest('form'));
    confirmIfAsked();
    await vi.waitFor(() => expect(onSave).toHaveBeenCalled());
    // Legacy issue without structured location keeps its location text.
    expect(onSave.mock.calls[0][0]).toMatchObject({ target: flipped, direction: issue.direction === 'up' ? 'down' : 'up', location: issue.location });
  });

  it('editing an issue: changed target and executor are confirmed in a dialog first', async () => {
    const state = createDemoSeed(today);
    const issue = state.issues.find((i) => i.status !== 'closed' && i.reviewer === 'om-jolly' && state.actions.some((a) => a.issue === i.id && a.status !== 'done'));
    const om = state.users.find((u) => u.id === 'om-jolly');
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<IssueModal state={state} actor={om} today={today} existingIssue={issue} onClose={vi.fn()} onSave={onSave} />);
    const newTarget = issue.direction === 'up' ? Number(issue.target) + 5 : Number(issue.target) - 5;
    fireEvent.change(screen.getByLabelText(/^Target/), { target: { value: String(newTarget) } });
    const other = [...screen.getByLabelText(/^Pelaksana issue/).querySelectorAll('option')].find((o) => o.value && o.value !== issue.owner).value;
    fireEvent.change(screen.getByLabelText(/^Pelaksana issue/), { target: { value: other } });
    fireEvent.change(screen.getByLabelText(/^Alasan perubahan/), { target: { value: 'Target dinaikkan' } });
    fireEvent.submit(screen.getByLabelText(/^Target/).closest('form'));
    const dialog = await screen.findByRole('dialog', { name: 'Periksa sebelum menyimpan' });
    expect(dialog.textContent).toMatch(/Target berubah/);
    expect(dialog.textContent).toMatch(/Pelaksana pindah/);
    expect(dialog.textContent).toMatch(/action yang berjalan tetap di PIC lamanya/);
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Tetap Simpan' }));
    await vi.waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toMatchObject({ target: newTarget, owner: other });
  });

  it('new issue: OM assigns only direct reports, is the reviewer, and the measurable indicator is optional', async () => {
    const state = createDemoSeed(today);
    const om = state.users.find((u) => u.id === 'om-jolly');
    const onSave = vi.fn();
    render(<IssueModal state={state} actor={om} today={today} onClose={vi.fn()} onSave={onSave} />);
    const owner = screen.getByLabelText(/^Pelaksana issue/);
    const choices = [...owner.querySelectorAll('option')].filter((o) => o.value).map((o) => o.value).sort();
    expect(choices).toEqual(['analyst-jhon', 'expert-tri', 'it-wawan', 'koord-azhrina', 'koord-harry']);
    expect(screen.getByText('Jolly Fitrah Biltomi')).toBeTruthy(); // read-only reviewer = creator
    // No fake defaults: category, root cause and location must be chosen.
    for (const label of [/^Kategori/, /^Akar masalah/, /^Region/, /^Kanal/]) expect(screen.getByLabelText(label).value).toBe('');
    for (const label of [/^Indikator/, /^Baseline/, /^Target/, /^Satuan/]) {
      expect(screen.getByLabelText(label).value).toBe('');
      expect(screen.getByLabelText(label).required).toBe(false);
    }
    expect(screen.queryByLabelText(/^Arah pencapaian/)).toBeNull();

    const fill = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
    fill(/^Judul issue/, 'Uji pelaksana');
    fill(/^Nama tools/, 'Dashboard');
    fill(/^Bukti awal/, 'Kondisi awal');
    fill(/^Syarat close/, 'Roster terisi');
    fill(/^Pelaksana issue/, 'koord-harry');
    fill(/^Dampak Bisnis/, '3');
    fill(/^Mendesak/, '3');
    const form = owner.closest('form');

    fireEvent.submit(form);
    expect(await screen.findByText(/Pilih Region atau Branch/)).toBeTruthy();
    fill(/^Region/, 'SUMBAGUT');
    fill(/^Kanal/, 'SVP');
    fireEvent.submit(form);
    expect(await screen.findByText(/Pilih kategori/, { selector: 'li' })).toBeTruthy();
    fill(/^Kategori/, 'Proses & SOP');
    fill(/^Akar masalah/, 'Kualitas Data Pelanggan');

    // A target without baseline cannot be judged without a direction.
    fill(/^Target/, '60');
    expect(screen.getByLabelText(/^Arah pencapaian/)).toBeTruthy();
    fireEvent.submit(form);
    expect(await screen.findByText(/Target tanpa baseline/)).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();

    // Everything about the indicator left empty is fine; readiness/effort stay unrated.
    fill(/^Target/, '');
    fireEvent.submit(form);
    confirmIfAsked();
    await vi.waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toMatchObject({
      owner: 'koord-harry',
      location: 'SUMBAGUT · SVP',
      region: 'SUMBAGUT',
      channel: 'SVP',
      metric: '',
      unit: '',
      baseline: null,
      target: null,
      direction: '',
      readiness: null,
      effort: null,
    });
  });

  it('action form: templates fill the action, status/blocker only when relevant, past due is refused', async () => {
    const state = createDemoSeed(today);
    const issue = { ...state.issues.find((i) => i.status !== 'closed'), rootCause: 'Closing / Negosiasi Lemah (Contacted tapi Unpaid tinggi)' };
    const actor = state.users.find((u) => u.id === issue.owner);
    const onSave = vi.fn();
    render(<ActionModal state={state} issue={issue} actor={actor} onClose={vi.fn()} onSave={onSave} />);
    // New action: no status or blocker field, it always starts as "Belum Mulai".
    expect(screen.queryByLabelText(/^Status/)).toBeNull();
    expect(screen.queryByLabelText(/^Kendala/)).toBeNull();
    // The executor of the issue is the default PIC, listed first with their team.
    expect(screen.getByLabelText(/^PIC/).value).toBe(issue.owner);

    fireEvent.click(screen.getByRole('button', { name: 'Follow-up janji bayar (PTP) H-1 dan hari H' }));
    expect(screen.getByLabelText(/^Apa yang akan dikerjakan/).value).toBe('Follow-up janji bayar (PTP) H-1 dan hari H');
    expect(screen.getByLabelText('Langkah checklist 1').value).toBe('Daftar pelanggan yang sudah janji bayar');
    expect(screen.getByRole('button', { name: /^Besar/ }).getAttribute('aria-pressed')).toBe('true');

    fireEvent.change(screen.getByLabelText(/^Tenggat/), { target: { value: '2020-01-01' } });
    const form = screen.getByLabelText(/^PIC/).closest('form');
    fireEvent.submit(form);
    const dialog = await screen.findByRole('dialog', { name: 'Action belum bisa ditambahkan' });
    expect(dialog.textContent).toMatch(/sebelum hari ini/);
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Perbaiki' }));

    fireEvent.click(screen.getByRole('button', { name: '+7 hari' }));
    fireEvent.submit(form);
    const keepSaving = screen.queryByRole('button', { name: 'Tetap Simpan' });
    if (keepSaving) fireEvent.click(keepSaving);
    await vi.waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toMatchObject({ status: 'todo', impactLevel: 'high', effortLevel: 'low', nextStep: '', expectedImpact: '', blocker: '' });
    expect(onSave.mock.calls[0][0].checklist).toHaveLength(3);
  });

  it('action form: editing to Terhambat asks for the blocker', async () => {
    const state = createDemoSeed(today);
    const action = state.actions.find((a) => a.status !== 'done' && state.issues.find((i) => i.id === a.issue).status !== 'closed');
    const issue = state.issues.find((i) => i.id === action.issue);
    const actor = state.users.find((u) => u.id === issue.owner);
    const onSave = vi.fn();
    render(<ActionModal state={state} issue={issue} actor={actor} existingAction={{ ...action, blocker: '' }} onClose={vi.fn()} onSave={onSave} />);
    fireEvent.change(screen.getByLabelText(/^Status/), { target: { value: 'blocked' } });
    fireEvent.change(screen.getByLabelText(/^Ringkasan update/), { target: { value: 'uji' } });
    fireEvent.submit(screen.getByLabelText(/^Status/).closest('form'));
    expect(await screen.findByText(/Tulis kendalanya/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Perbaiki' }));
    fireEvent.change(screen.getByLabelText(/^Kendala/), { target: { value: 'Menunggu data' } });
    fireEvent.submit(screen.getByLabelText(/^Status/).closest('form'));
    const keepSaving = screen.queryByRole('button', { name: 'Tetap Simpan' });
    if (keepSaving) fireEvent.click(keepSaving);
    await vi.waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toMatchObject({ status: 'blocked', blocker: 'Menunggu data' });
  });

  it('action form: lists every missing field in one dialog', async () => {
    const state = createDemoSeed(today);
    const issue = state.issues.find((i) => i.status !== 'closed');
    const actor = state.users.find((u) => u.id === issue.owner);
    const onSave = vi.fn();
    render(<ActionModal state={state} issue={issue} actor={actor} onClose={vi.fn()} onSave={onSave} />);
    fireEvent.submit(screen.getByLabelText(/^PIC/).closest('form'));
    const dialog = await screen.findByRole('dialog', { name: 'Action belum bisa ditambahkan' });
    expect(dialog.querySelectorAll('li')).toHaveLength(3); // judul, dampak/usaha, checklist
    expect(onSave).not.toHaveBeenCalled();
  });

  it('action form: a duplicate running action asks for confirmation first', async () => {
    const state = createDemoSeed(today);
    const twin = state.actions.find((a) => a.status !== 'done' && state.issues.find((i) => i.id === a.issue).status !== 'closed');
    const issue = state.issues.find((i) => i.id === twin.issue);
    const actor = state.users.find((u) => u.id === issue.owner);
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<ActionModal state={state} issue={issue} actor={actor} onClose={vi.fn()} onSave={onSave} />);
    fireEvent.change(screen.getByLabelText(/^Apa yang akan dikerjakan/), { target: { value: twin.title } });
    fireEvent.click(screen.getByRole('button', { name: /^Besar/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Ringan/ }));
    fireEvent.change(screen.getByLabelText('Langkah checklist 1'), { target: { value: 'Langkah uji' } });
    fireEvent.submit(screen.getByLabelText(/^PIC/).closest('form'));
    const dialog = await screen.findByRole('dialog', { name: 'Periksa sebelum menyimpan' });
    expect(dialog.textContent).toMatch(new RegExp(`judul yang sama \\(${twin.id}\\)`));
    fireEvent.click(screen.getByRole('button', { name: 'Kembali' }));
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.submit(screen.getByLabelText(/^PIC/).closest('form'));
    fireEvent.click(await screen.findByRole('button', { name: 'Tetap Simpan' }));
    await vi.waitFor(() => expect(onSave).toHaveBeenCalled());
  });

  it('evaluation form shows progress and what still blocks a close request', () => {
    const state = createDemoSeed(today);
    const issue = state.issues.find((i) => i.status !== 'closed' && state.actions.some((a) => a.issue === i.id));
    render(<EvaluationModal state={state} issue={issue} today={today} onClose={vi.fn()} onSave={vi.fn()} />);
    fireEvent.change(screen.getByLabelText(/^Hasil Aktual/), { target: { value: String(issue.baseline) } });
    expect(screen.getByText(/Belum mencapai target \(progres 0%/)).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: /Ajukan close/ }));
    expect(screen.getByText('Belum bisa diajukan close:')).toBeTruthy();
  });
  it('evaluation form: an issue without a measurable target needs no actual value', () => {
    const state = createDemoSeed(today);
    const base = state.issues.find((i) => i.status !== 'closed' && state.actions.some((a) => a.issue === i.id));
    const issue = { ...base, metric: '', unit: '', baseline: null, target: null, direction: '' };
    const next = { ...state, issues: state.issues.map((i) => (i.id === issue.id ? issue : i)) };
    render(<EvaluationModal state={next} issue={issue} today={today} onClose={vi.fn()} onSave={vi.fn()} />);
    expect(screen.getByText('Tanpa target terukur')).toBeTruthy();
    expect(screen.getByLabelText(/^Hasil Aktual/).required).toBe(false);
    fireEvent.click(screen.getByRole('radio', { name: /Ajukan close/ }));
    expect(screen.getByText('Belum bisa diajukan close:')).toBeTruthy();
    expect(screen.queryByText(/belum mencapai target/i)).toBeNull();
  });
  it('evaluation form fills the actual value from Data Live and builds the evidence text', async () => {
    const state = createDemoSeed(today);
    const base = state.issues.find((i) => i.status !== 'closed' && state.actions.some((a) => a.issue === i.id));
    const issue = { ...base, kpiKey: 'pranpc.rr', kpiScope: 'branch:MEDAN' };
    const kpi = {
      catalog: [{ key: 'pranpc.rr', label: 'Recovery Rate', unit: '%' }],
      values: { 'pranpc.rr': { 'branch:MEDAN': { value: 12.5, period: '2026-12', pulledAt: '2026-12-11T08:00:00Z' } } },
    };
    const onSave = vi.fn();
    render(<EvaluationModal state={state} issue={issue} today={today} kpi={kpi} onClose={vi.fn()} onSave={onSave} />);
    expect(screen.getByLabelText(/^Hasil Aktual/).value).toBe('12.5');
    expect(screen.getByText(/Otomatis dari Data Live/)).toBeTruthy();
    // a suggested decision is preselected, so the user only writes a note
    expect(screen.getAllByRole('radio', { checked: true })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /Isi draf dari data/ }));
    expect(screen.getByLabelText(/^Catatan Evaluasi/).value).toMatch(/^Aktual 12.5/);
    fireEvent.click(screen.getByRole('radio', { name: /Lanjutkan/ }));
    fireEvent.submit(screen.getByLabelText(/^Catatan Evaluasi/).closest('form'));
    // soft warnings (if any for this seed) are confirmed in a dialog, never shown inline
    const keepSaving = screen.queryByRole('button', { name: 'Tetap Simpan' });
    if (keepSaving) fireEvent.click(keepSaving);
    await vi.waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toMatchObject({ actual: 12.5, fromKpi: true, decision: 'continue', evidence: expect.stringMatching(/^Data Live: Recovery Rate · Branch MEDAN · periode 2026-12/) });
  });
  it('evaluation form asks for evidence when there is no system value or attachment', async () => {
    const state = createDemoSeed(today);
    const issue = state.issues.find((i) => i.status !== 'closed' && !i.kpiKey && state.actions.some((a) => a.issue === i.id));
    const onSave = vi.fn();
    render(<EvaluationModal state={state} issue={issue} today={today} onClose={vi.fn()} onSave={onSave} />);
    fireEvent.change(screen.getByLabelText(/^Hasil Aktual/), { target: { value: String(issue.baseline) } });
    fireEvent.change(screen.getByLabelText(/^Catatan Evaluasi/), { target: { value: 'uji' } });
    fireEvent.submit(screen.getByLabelText(/^Catatan Evaluasi/).closest('form'));
    const dialog = await screen.findByRole('dialog', { name: 'Evaluasi belum bisa disimpan' });
    expect(dialog.textContent).toMatch(/Sebutkan sumber bukti/);
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Perbaiki' }));
    expect(screen.queryByRole('dialog', { name: 'Evaluasi belum bisa disimpan' })).toBeNull();
  });
  it('evaluation form lists every missing field in one dialog instead of inline errors', async () => {
    const state = createDemoSeed(today);
    const issue = state.issues.find((i) => i.status !== 'closed' && !i.kpiKey && state.actions.some((a) => a.issue === i.id));
    const onSave = vi.fn();
    render(<EvaluationModal state={state} issue={issue} today={today} onClose={vi.fn()} onSave={onSave} />);
    fireEvent.submit(screen.getByLabelText(/^Catatan Evaluasi/).closest('form'));
    const dialog = await screen.findByRole('dialog', { name: 'Evaluasi belum bisa disimpan' });
    expect(dialog.querySelectorAll('li')).toHaveLength(3); // angka, catatan, bukti
    expect(onSave).not.toHaveBeenCalled();
  });
  it('evaluation form asks for confirmation before requesting close and when the result looks off', async () => {
    const state = createDemoSeed(today);
    const issue = state.issues.find((i) => i.status !== 'closed' && !i.kpiKey && i.direction && state.actions.some((a) => a.issue === i.id));
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<EvaluationModal state={state} issue={issue} today={today} onClose={vi.fn()} onSave={onSave} />);
    fireEvent.change(screen.getByLabelText(/^Hasil Aktual/), { target: { value: String(issue.target) } });
    fireEvent.change(screen.getByLabelText(/^Catatan Evaluasi/), { target: { value: 'Target tercapai' } });
    fireEvent.change(screen.getByLabelText(/^Sumber Bukti/), { target: { value: 'Rekap dashboard' } });
    fireEvent.click(screen.getByRole('radio', { name: /Lanjutkan/ }));
    fireEvent.submit(screen.getByLabelText(/^Catatan Evaluasi/).closest('form'));
    const dialog = await screen.findByRole('dialog', { name: 'Periksa sebelum menyimpan' });
    expect(dialog.textContent).toMatch(/Target sudah tercapai/);
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Kembali' }));
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.submit(screen.getByLabelText(/^Catatan Evaluasi/).closest('form'));
    fireEvent.click(await screen.findByRole('button', { name: 'Tetap Simpan' }));
    await vi.waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toMatchObject({ actual: Number(issue.target), decision: 'continue' });
  });
});
