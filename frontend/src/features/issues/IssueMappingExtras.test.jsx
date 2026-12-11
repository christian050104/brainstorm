// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import IssueMappingView from '@/features/issues/IssueMappingView';
import { createDemoSeed } from '@/lib/domain/seedData';
import { findSimilarIssues, issuesToCsv, summarizeLocationCoverage } from '@/lib/domain/opsEngine';

const memory = new Map();
Object.defineProperty(window, 'localStorage', {
  configurable: true,
  value: { getItem: (k) => (memory.has(k) ? memory.get(k) : null), setItem: (k, v) => memory.set(k, String(v)), removeItem: (k) => memory.delete(k), clear: () => memory.clear() },
});
afterEach(() => { cleanup(); memory.clear(); });

const today = '2026-12-09';
const base = { id: 'X', status: 'open', location: 'Site A', sourceType: 'data_tools', title: 'Validasi alamat kunjungan belum lengkap' };

describe('similar-issue detection', () => {
  it('flags active look-alikes, ignores closed ones and short drafts', () => {
    const issues = [base, { ...base, id: 'Y', status: 'closed' }, { ...base, id: 'Z', title: 'Script penagihan perlu diperbarui' }];
    const hits = findSimilarIssues(issues, { title: 'Validasi alamat kunjungan lengkap', location: 'site a' });
    expect(hits.map((h) => h.issue.id)).toEqual(['X']);
    expect(hits[0].sameLocation).toBe(true);
    expect(findSimilarIssues(issues, { title: 'Valid', location: '' })).toEqual([]);
    expect(findSimilarIssues(issues, { title: 'Validasi alamat kunjungan lengkap' }, { excludeId: 'X' })).toEqual([]);
  });
});

describe('location coverage', () => {
  it('flags sites that rely on a single source and ignores closed issues', () => {
    const rows = summarizeLocationCoverage([
      base, { ...base, id: 'B' }, { ...base, id: 'C', location: 'Site B' },
      { ...base, id: 'D', location: 'Site B', sourceType: 'audit_qc' }, { ...base, id: 'E', status: 'closed', sourceType: 'audit_qc' },
    ]);
    const a = rows.find((r) => r.location === 'Site A');
    expect(a).toMatchObject({ total: 2, singleSource: true });
    expect(rows.find((r) => r.location === 'Site B').singleSource).toBe(false);
  });
});

describe('csv export', () => {
  it('quotes cells and neutralises spreadsheet formulas', () => {
    const state = createDemoSeed(today);
    const issue = { ...state.issues[0], title: '=HYPERLINK("x"), berbahaya' };
    const lines = issuesToCsv(state, [issue], today).split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('"\'=HYPERLINK(""x""), berbahaya"');
  });
});

describe('register view extras', () => {
  it('saves a filter preset, restores it after reset and shows the heat map', async () => {
    const user = userEvent.setup();
    const state = createDemoSeed(today);
    render(<IssueMappingView state={state} today={today} onOpenIssue={() => {}} onNewIssue={() => {}} />);

    await user.click(screen.getByRole('button', { name: /^Lewat tenggat/ }));
    await user.click(screen.getByRole('button', { name: /Simpan filter ini/ }));
    await user.type(screen.getByLabelText('Nama filter'), 'Telat{Enter}');
    expect(screen.getByRole('button', { name: 'Telat' })).toBeTruthy();
    expect(JSON.parse(window.localStorage.getItem('momentum:issue-filter-presets'))[0].name).toBe('Telat');

    await user.click(screen.getByRole('button', { name: /Reset Filter/ }));
    expect(screen.getByRole('button', { name: /^Lewat tenggat/ }).getAttribute('aria-pressed')).toBe('false');
    await user.click(screen.getByRole('button', { name: 'Telat' }));
    expect(screen.getByRole('button', { name: /^Lewat tenggat/ }).getAttribute('aria-pressed')).toBe('true');

    await user.click(screen.getByRole('button', { name: /Peta Sebaran/ }));
    expect(screen.getByRole('region', { name: /Peta panas lokasi/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Ekspor Excel/ })).toBeTruthy();
  });
});

describe('issue form duplicate warning', () => {
  it('warns while typing a title that matches an active issue', async () => {
    const { default: IssueModal } = await import('@/features/issues/IssueFormModal');
    const user = userEvent.setup();
    const state = createDemoSeed(today);
    const target = state.issues.find((i) => i.status !== 'closed');
    const actor = state.users.find((u) => u.role === 'Management') || state.users[0];
    render(<IssueModal state={state} actor={actor} today={today} onClose={() => {}} onSave={() => {}} />);
    expect(screen.queryByText(/Mirip dengan issue yang masih aktif/)).toBeNull();
    await user.type(screen.getByLabelText(/^Judul/), target.title);
    expect(screen.getByText(/Mirip dengan issue yang masih aktif/)).toBeTruthy();
    expect(screen.getAllByText(new RegExp(target.id)).length).toBeGreaterThan(0);
  });
});
