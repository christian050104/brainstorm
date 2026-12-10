// @vitest-environment jsdom
import React, { StrictMode, useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ConfirmationModal from '@/components/ui/Modal';

afterEach(() => { cleanup(); document.body.style.overflow = ''; });
function Harness({ closeOnBackdrop = false }) {
  const [parent, setParent] = useState(false);
  const [child, setChild] = useState(false);
  return <>
    <button onClick={() => setParent(true)}>Buka kelompok</button>
    {parent && <ConfirmationModal title="Kelompok issue" onClose={() => setParent(false)} closeOnBackdrop={closeOnBackdrop} footer={<button onClick={() => setParent(false)}>Selesai</button>}>
      <p>Konten daftar issue</p><button onClick={() => setChild(true)}>Buka detail issue</button>
    </ConfirmationModal>}
    {child && <ConfirmationModal title="Detail issue" onClose={() => setChild(false)}><button onClick={() => setChild(false)}>Kembali ke kelompok</button></ConfirmationModal>}
  </>;
}

describe('shared confirmation modal', () => {
  it('portals the dialog outside the page, preserves scroll lock and handles StrictMode cleanup', async () => {
    document.body.style.overflow = 'scroll';
    const { container } = render(<StrictMode><Harness /></StrictMode>);
    const user = userEvent.setup();
    const trigger = screen.getByRole('button', { name: 'Buka kelompok' });
    await user.click(trigger);
    const modal = screen.getByRole('dialog', { name: 'Kelompok issue' });
    expect(modal.parentElement).toBe(document.body);
    expect(container.getAttribute('aria-hidden')).toBe('true');
    expect(document.body.style.overflow).toBe('hidden');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(container.hasAttribute('aria-hidden')).toBe(false);
    expect(document.body.style.overflow).toBe('scroll');
    expect(document.activeElement).toBe(trigger);
  });

  it('closes only the top modal and returns focus to the underlying modal', async () => {
    render(<Harness />); const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Buka kelompok' }));
    const childTrigger = screen.getByRole('button', { name: 'Buka detail issue' });
    await user.click(childTrigger);
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('dialog', { name: 'Detail issue' })).toBeTruthy();
    expect(screen.getAllByRole('dialog', { hidden: true })).toHaveLength(2);
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: 'Kelompok issue' })).toBeTruthy();
    expect(screen.getAllByRole('dialog', { hidden: true })).toHaveLength(1);
    expect(document.body.style.overflow).toBe('hidden');
    expect(document.activeElement).toBe(childTrigger);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).toBe('');
  });

  it('traps Tab between close button, content and optional footer', async () => {
    render(<Harness />); const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Buka kelompok' }));
    const modal = screen.getByRole('dialog');
    const close = within(modal).getByRole('button', { name: 'Tutup dialog' });
    const last = within(modal).getByRole('button', { name: 'Selesai' });
    expect(document.activeElement).toBe(close);
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(last);
    await user.tab();
    expect(document.activeElement).toBe(close);
  });

  it('dismisses the backdrop only when enabled, without dismissing content clicks', async () => {
    const { unmount } = render(<Harness />); const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Buka kelompok' }));
    await user.click(screen.getByRole('dialog'));
    expect(screen.getByRole('dialog')).toBeTruthy();
    unmount();
    render(<Harness closeOnBackdrop />);
    await user.click(screen.getByRole('button', { name: 'Buka kelompok' }));
    await user.click(screen.getByText('Konten daftar issue'));
    expect(screen.getByRole('dialog')).toBeTruthy();
    await user.click(screen.getByRole('dialog'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
