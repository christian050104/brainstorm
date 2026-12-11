// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ProfileSettingsModal from '@/features/profile/ProfileSettingsModal';

const base = { id: 'analyst-jhon', username: 'jhon', name: 'Jhon', role: 'Analyst', title: 'Analyst', email: 'jhon@momentum.ops' };

function setup(user) {
  const onClose = vi.fn();
  render(<ProfileSettingsModal user={user} onClose={onClose} onSaveProfile={vi.fn()} onChangePassword={vi.fn()} />);
  return onClose;
}

describe('profile photo zoom', () => {
  afterEach(cleanup);

  it('opens a larger photo on click and shows it in a dialog and closes it without closing the profile dialog', () => {
    const onClose = setup({ ...base, avatarUrl: '/api/users/analyst-jhon/avatar' });
    fireEvent.click(screen.getByRole('button', { name: /Lihat foto profil lebih besar/i }));
    const big = screen.getAllByAltText(/Foto profil Jhon/i);
    expect(big.length).toBe(2); // small avatar + enlarged photo
    expect(screen.getByRole('dialog', { name: 'Foto Profil' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Ganti Foto/i })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Foto Profil' })).toBeNull();
    expect(screen.getByRole('dialog', { name: /Pengaturan Profil/i })).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('does not offer zoom while only initials are shown', () => {
    setup({ ...base, avatarUrl: null });
    expect(screen.getByRole('button', { name: /Lihat foto profil lebih besar/i }).disabled).toBe(true);
  });
});
