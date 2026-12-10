// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LoginForm from '@/features/auth/LoginForm';
import App from '@/WorkspaceApp';
import { createDemoSeed } from '@/lib/domain/seedData';

const replaceMock = vi.fn();
const refreshMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    replace: replaceMock,
    refresh: refreshMock,
  }),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  replaceMock.mockReset();
  refreshMock.mockReset();
});

describe('LoginForm and Authenticated Session UI', () => {
  it('fills quick Area 1 email chip and submits login credentials to Python API proxy', async () => {
    global.fetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        ok: true,
        user: { id: 'analyst-jhon', username: 'jhon', name: 'Jhon', role: 'Analyst', title: 'Analyst' },
      }),
    }));

    render(<LoginForm backendOnline />);

    fireEvent.click(screen.getByRole('button', { name: /Jhon \(Analyst\)/i }));
    const emailField = screen.getByLabelText(/Email Akun/i);
    expect(emailField.value).toBe('jhon@momentum.ops');

    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'SecretPass#2026' } });
    fireEvent.click(screen.getByRole('button', { name: /Masuk ke Momentum Ops/i }));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith('/api/auth/login', expect.objectContaining({ method: 'POST' }));
      expect(replaceMock).toHaveBeenCalledWith('/');
    });
  });

  it('flags the email field (not a generic "email or password" error) when the email is not registered', async () => {
    global.fetch = vi.fn(async () => ({
      ok: false,
      json: async () => ({ ok: false, field: 'email', error: 'Email "salah@momentum.ops" tidak terdaftar di sistem.' }),
    }));

    render(<LoginForm backendOnline />);
    fireEvent.change(screen.getByLabelText(/Email Akun/i), { target: { value: 'salah@momentum.ops' } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'apapun123' } });
    fireEvent.click(screen.getByRole('button', { name: /Masuk ke Momentum Ops/i }));

    expect(await screen.findByText(/Validasi Email Gagal/i)).toBeTruthy();
    expect(screen.getByLabelText(/Email Akun/i).getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByLabelText(/^Password$/i).getAttribute('aria-invalid')).toBe('false');
    expect(screen.queryByText(/email atau password/i)).toBeNull();
  });

  it('confirms the email is registered and flags only the password field when the password is wrong', async () => {
    global.fetch = vi.fn(async () => ({
      ok: false,
      json: async () => ({ ok: false, field: 'password', error: 'Password yang Anda masukkan salah.' }),
    }));

    render(<LoginForm backendOnline />);
    fireEvent.change(screen.getByLabelText(/Email Akun/i), { target: { value: 'jhon@momentum.ops' } });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: 'salah123' } });
    fireEvent.click(screen.getByRole('button', { name: /Masuk ke Momentum Ops/i }));

    expect(await screen.findByText(/Validasi Password Gagal/i)).toBeTruthy();
    expect(screen.getByText(/Email terdaftar/i)).toBeTruthy();
    expect(screen.getByLabelText(/^Password$/i).getAttribute('aria-invalid')).toBe('true');
  });

  it('validates email format and empty password on the client before calling the API', async () => {
    global.fetch = vi.fn();
    render(<LoginForm backendOnline />);

    fireEvent.click(screen.getByRole('button', { name: /Masuk ke Momentum Ops/i }));
    expect(await screen.findByText(/Validasi Email Gagal/i)).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Email Akun/i), { target: { value: 'jhon@momentum' } });
    fireEvent.click(screen.getByRole('button', { name: /Masuk ke Momentum Ops/i }));
    expect((await screen.findAllByText(/Format email tidak valid/i)).length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText(/Email Akun/i), { target: { value: 'jhon@momentum.ops' } });
    fireEvent.click(screen.getByRole('button', { name: /Masuk ke Momentum Ops/i }));
    expect(await screen.findByText(/Validasi Password Gagal/i)).toBeTruthy();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('shows a round profile avatar in the navbar with profile, password and logout options', async () => {
    const seed = createDemoSeed('2026-12-10');
    const loggedInJhon = { id: 'analyst-jhon', username: 'jhon', name: 'Jhon', title: 'Analyst', role: 'Analyst' };

    render(<App initialWorkspace={seed} currentUser={loggedInJhon} serverToday="2026-12-10" />);

    expect(screen.queryByLabelText(/Pilih PIC atau Peran Aktif/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /Manajemen Akun & Tim/i })).toBeNull();

    const avatarBtn = screen.getByRole('button', { name: /Menu profil Jhon/i });
    fireEvent.click(avatarBtn);
    expect(screen.getByRole('menuitem', { name: /Profil & Foto Saya/i })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /Ubah Password/i })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: /Keluar dari Aplikasi/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('menuitem', { name: /Ubah Password/i }));
    expect(await screen.findByText(/Pengaturan Profil & Keamanan Akun/i)).toBeTruthy();
    expect(screen.getByPlaceholderText(/password Anda saat ini/i)).toBeTruthy();
  });

  it('exposes Manajemen Akun & Tim menu and team management workspace exclusively to Super Admin', () => {
    const seed = createDemoSeed('2026-12-10');
    const loggedInAdmin = {
      id: 'sys-admin',
      username: 'admin',
      name: 'Administrator Sistem',
      title: 'System Administrator',
      role: 'Admin',
    };

    render(<App initialWorkspace={seed} currentUser={loggedInAdmin} serverToday="2026-12-10" />);

    const adminNavBtn = screen.getByRole('button', { name: /^Manajemen Akun/i });
    expect(adminNavBtn).toBeTruthy();

    fireEvent.click(adminNavBtn);
    expect(screen.getByText(/Manajemen Akun & Struktur Tim Operasional/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Tambah Anggota \/ Tim Baru/i })).toBeTruthy();
  });
});
