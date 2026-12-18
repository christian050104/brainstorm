// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import EvaluationModal from '@/features/evaluation/EvaluationFormModal';
import EvidenceAttachments from '@/features/evaluation/EvidenceAttachments';
import { canAddEvidence, canDeleteEvidence, validateEvidenceFile } from '@/lib/domain/attachments';
import { createDemoSeed } from '@/lib/domain/seedData';

const today = '2026-12-09';
afterEach(() => cleanup());

const file = (name, size = 2048, type = 'image/png') => new File([new Uint8Array(size)], name, { type });

describe('evidence file rules', () => {
  it('accepts photos and documents but rejects risky or oversized files', () => {
    expect(validateEvidenceFile(file('rekap.png'))).toBe('');
    expect(validateEvidenceFile(file('notulen.PDF', 10, 'application/pdf'))).toBe('');
    expect(validateEvidenceFile(file('halaman.html', 10, 'text/html'))).toMatch(/tidak didukung/);
    expect(validateEvidenceFile(file('logo.svg', 10, 'image/svg+xml'))).toMatch(/tidak didukung/);
    expect(validateEvidenceFile(file('besar.jpg', 10 * 1024 * 1024 + 1, 'image/jpeg'))).toMatch(/10 MB/);
  });

  it('lets the issue manager or a PIC add evidence, never on a closed issue', () => {
    const state = createDemoSeed(today);
    const action = state.actions[0];
    const issue = state.issues.find((i) => i.id === action.issue);
    const pic = { id: action.pic };
    expect(canAddEvidence(state, { ...issue, status: 'active' }, pic, false)).toBe(true);
    expect(canAddEvidence(state, { ...issue, status: 'active' }, { id: 'nobody' }, false)).toBe(false);
    expect(canAddEvidence(state, { ...issue, status: 'closed' }, pic, true)).toBe(false);
    // Pemeriksa close tidak boleh menambah/menghapus bukti, walau ia OM/pengelola.
    const reviewer = { id: issue.reviewer };
    expect(canAddEvidence(state, { ...issue, status: 'active' }, reviewer, true)).toBe(false);
    const att = { uploadedBy: 'x' };
    expect(canDeleteEvidence({ ...issue, status: 'active' }, att, reviewer, true)).toBe(false);
    expect(canDeleteEvidence({ ...issue, status: 'active' }, att, { id: 'x' }, false)).toBe(true);
    expect(canDeleteEvidence({ ...issue, status: 'active' }, att, { id: 'y' }, false)).toBe(false);
  });
});

describe('EvaluationModal with evidence', () => {
  it('passes the chosen files to onSave together with the evaluation', async () => {
    const user = userEvent.setup();
    const state = createDemoSeed(today);
    const issue = { ...state.issues[0], status: 'active' };
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<EvaluationModal state={state} issue={issue} today={today} onClose={vi.fn()} onSave={onSave} />);

    await user.type(screen.getByPlaceholderText(/Angka dalam/), '42');
    await user.type(screen.getByLabelText(/^Catatan Evaluasi/), 'Naik setelah briefing');
    await user.type(screen.getByLabelText(/^Sumber Bukti/), 'Rekap dashboard');
    fireEvent.change(screen.getByTestId('evidence-input'), { target: { files: [file('foto lapangan.jpg', 500, 'image/jpeg'), file('virus.exe', 10, 'application/x-msdownload')] } });

    expect(screen.getByText('foto lapangan.jpg')).toBeTruthy();
    expect(screen.queryByText('virus.exe')).toBeNull();
    expect(screen.getByText(/virus.exe.*tidak didukung/)).toBeTruthy();

    await user.click(screen.getByRole('radio', { name: /Lanjutkan/ }));
    await user.click(screen.getByRole('button', { name: /Simpan Evaluasi/ }));
    const keepSaving = screen.queryByRole('button', { name: 'Tetap Simpan' });
    if (keepSaving) await user.click(keepSaving);
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const [payload, files] = onSave.mock.calls[0];
    expect(payload).toMatchObject({ actual: 42, evidence: 'Rekap dashboard', decision: 'continue' });
    expect(files.map((f) => f.name)).toEqual(['foto lapangan.jpg']);
  });
});

describe('EvidenceAttachments', () => {
  it('lists evidence with links and asks before deleting', async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn().mockResolvedValue(undefined);
    const attachments = [
      { id: 'ATT-1', fileName: 'rekap.pdf', mimeType: 'application/pdf', size: 2048, uploadedBy: 'analyst-jhon', uploadedAt: '2026-12-09T02:00:00Z', url: '/api/attachments/ATT-1' },
    ];
    render(
      <EvidenceAttachments
        attachments={attachments}
        users={[{ id: 'analyst-jhon', name: 'Jhon' }]}
        canAdd
        canDeleteItem={() => true}
        onUpload={vi.fn()}
        onDelete={onDelete}
      />
    );
    expect(screen.getByRole('link', { name: /rekap.pdf/ }).getAttribute('href')).toBe('/api/attachments/ATT-1');
    await user.click(screen.getByRole('button', { name: 'Hapus lampiran rekap.pdf' }));
    await user.click(screen.getByRole('button', { name: 'Ya' }));
    expect(onDelete).toHaveBeenCalledWith('ATT-1');
    // Evidence already exists: no add control, even though canAdd is true.
    expect(screen.queryByRole('button', { name: /Tambah bukti susulan/ })).toBeNull();
  });

  it('offers late evidence only while the evaluation has none', () => {
    const props = { users: [], canDeleteItem: () => false, onUpload: vi.fn(), onDelete: vi.fn() };
    const { rerender, container } = render(<EvidenceAttachments {...props} attachments={[]} canAdd />);
    expect(screen.getByRole('button', { name: /Tambah bukti susulan/ })).toBeTruthy();
    rerender(<EvidenceAttachments {...props} attachments={[]} canAdd={false} />);
    expect(container.textContent).toBe('');
  });
});
