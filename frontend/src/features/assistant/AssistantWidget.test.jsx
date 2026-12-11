// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AssistantWidget, { Markdown } from '@/features/assistant/AssistantWidget';

describe('AssistantWidget', () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it('asks the server, shows the answer with clickable known issue IDs, and reports errors politely', async () => {
    const open = vi.fn();
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({ ok: true, json: async () => ({ ok: true, text: 'Lihat *ISS-001* dan ISS-999 segera.' }) })
      .mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({ ok: false, error: 'Asisten AI belum diaktifkan.' }) });
    render(<AssistantWidget issueIds={new Set(['ISS-001'])} onOpenIssue={open} />);
    fireEvent.click(screen.getByRole('button', { name: 'Buka asisten AI' }));
    fireEvent.change(screen.getByLabelText('Pertanyaan untuk asisten'), { target: { value: 'Apa yang terlambat?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kirim pertanyaan' }));
    const link = await screen.findByRole('button', { name: 'ISS-001' });
    expect(screen.queryByRole('button', { name: 'ISS-999' })).toBeNull();
    fireEvent.click(link);
    expect(open).toHaveBeenCalledWith('ISS-001');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).messages).toEqual([{ role: 'user', text: 'Apa yang terlambat?' }]);

    fireEvent.change(screen.getByLabelText('Pertanyaan untuk asisten'), { target: { value: 'lagi' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kirim pertanyaan' }));
    await waitFor(() => expect(screen.getByText(/belum bisa menjawab: Asisten AI belum diaktifkan/)).toBeTruthy());
  });

  it('renders lists, headings and tables instead of raw markdown', () => {
    const text = '## Ringkasan\n\n- **Astri** (VP)\n- Firdaus\n\n1. Satu\n2. Dua\n\n| Nama | Peran |\n|---|---|\n| Astri | VP |';
    const { container } = render(<Markdown text={text} issueIds={new Set()} onOpenIssue={() => {}} />);
    expect(container.querySelectorAll('ul li').length).toBe(2);
    expect(container.querySelectorAll('ol li').length).toBe(2);
    expect(container.querySelectorAll('table tbody tr').length).toBe(1);
    expect(container.querySelector('strong').textContent).toBe('Astri');
    expect(container.textContent).not.toContain('**');
    expect(container.textContent).not.toContain('|---|');
  });
});
