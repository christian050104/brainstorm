// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ReminderCenterView from '@/features/reminders/ReminderCenterView';
import { createDemoSeed } from '@/lib/domain/seedData';
import { localDay } from '@/lib/domain/opsEngine';

const today = localDay();
const props = (state) => ({
  state, actor: state.users.find((u) => u.role === 'OM'), today,
  onOpenIssue: vi.fn(), onLogReminderSent: vi.fn(), onToast: vi.fn(),
});

describe('ReminderCenterView', () => {
  afterEach(cleanup);

  it('keeps hand-edited drafts when the workspace refreshes, and offers a reset', () => {
    const state = createDemoSeed(today);
    const { rerender } = render(<ReminderCenterView {...props(state)} />);
    const box = screen.getByLabelText('Pratinjau pesan pengingat');
    fireEvent.change(box, { target: { value: 'Draf saya sendiri' } });
    rerender(<ReminderCenterView {...props({ ...state, issues: state.issues.slice(1) })} />);
    expect(screen.getByLabelText('Pratinjau pesan pengingat').value).toBe('Draf saya sendiri');
    fireEvent.click(screen.getByRole('button', { name: /Reset Draf/ }));
    expect(screen.getByLabelText('Pratinjau pesan pengingat').value).not.toBe('Draf saya sendiri');
  });

  it('puts reports and data tools on their own tab', () => {
    const state = createDemoSeed(today);
    render(<ReminderCenterView {...props(state)} onExportReport={vi.fn()} onExportJson={vi.fn()} />);
    expect(screen.queryByText('Unduh Laporan Excel')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: /Laporan & Data/ }));
    expect(screen.getByText('Unduh Laporan Excel')).toBeTruthy();
    expect(screen.getByText(/Data per/)).toBeTruthy();
    expect(screen.queryByLabelText('Pratinjau pesan pengingat')).toBeNull();
  });
});
