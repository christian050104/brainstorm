'use client';

import React, { useRef, useState } from 'react';
import { Camera, CheckCircle2, Eye, EyeOff, KeyRound, Trash2, Upload, User } from 'lucide-react';
import { ROLES } from '@/lib/domain/opsEngine';
import ConfirmationModal from '@/components/ui/Modal';
import UserAvatar from '@/components/ui/UserAvatar';

function compressImageToAvatarDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Pilih file gambar berformat JPG, PNG, atau WebP.'));
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      reject(new Error('Ukuran file gambar maksimal 12 MB.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const rawDataUrl = String(reader.result || '');
      if (typeof Image === 'undefined' || typeof document === 'undefined') {
        resolve(rawDataUrl);
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('File gambar rusak atau tidak didukung.'));
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          // Keep the whole picture (no cropping); small round avatars crop it for display with object-cover.
          const MAX_SIDE = 720;
          const ratio = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
          canvas.width = Math.max(1, Math.round(img.width * ratio));
          canvas.height = Math.max(1, Math.round(img.height * ratio));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawDataUrl);
            return;
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressed = canvas.toDataURL('image/jpeg', 0.86);
          resolve(compressed);
        } catch {
          resolve(rawDataUrl);
        }
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

function computePasswordStrength(pw) {
  if (!pw) return { label: '', pct: 0, color: 'bg-slate-200' };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (pw.length >= 12) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score += 1;

  if (score <= 1) return { label: 'Lemah', pct: 30, color: 'bg-rose-500' };
  if (score <= 2) return { label: 'Cukup', pct: 65, color: 'bg-amber-500' };
  return { label: 'Kuat', pct: 100, color: 'bg-emerald-500' };
}

export default function ProfileSettingsModal({
  user,
  initialTab = 'profile',
  onClose,
  onProfileSaved,
  onPasswordSaved,
}) {
  const [tab, setTab] = useState(initialTab); // 'profile' | 'password'

  // Profile state
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || (user?.username ? `${user.username}@momentum.ops` : ''));
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || null);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const fileInputRef = useRef(null);

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState('');

  const handleFilePicked = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setProfileError('');
    try {
      const dataUrl = await compressImageToAvatarDataUrl(file);
      setAvatarUrl(dataUrl);
    } catch (err) {
      setProfileError(err.message);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileError('');
    if (!name.trim()) {
      setProfileError('Nama tampilan tidak boleh kosong.');
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      setProfileError('Format email tidak valid (contoh: jhon@momentum.ops).');
      return;
    }

    setProfileSaving(true);
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          avatarUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.error || 'Gagal memperbarui profil.');
      onProfileSaved(data.user, data.workspace);
    } catch (err) {
      setProfileError(err.message);
      setProfileSaving(false);
    }
  };

  const handleSavePassword = async (e) => {
    e.preventDefault();
    setPwError('');
    if (newPassword.length < 8) {
      setPwError('Password baru minimal 8 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('Konfirmasi password baru tidak sama.');
      return;
    }
    setPwSaving(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.error || 'Gagal memperbarui password.');
      onPasswordSaved();
    } catch (err) {
      setPwError(err.message);
      setPwSaving(false);
    }
  };

  const strength = computePasswordStrength(newPassword);

  return (
    <ConfirmationModal
      title="Pengaturan Profil & Keamanan Akun"
      subtitle={`${user?.name || ''} · ${user?.title || ROLES[user?.role]?.label || user?.role || ''}`}
      onClose={onClose}
      maxWidth="max-w-lg"
    >
      {/* Tab Navigation */}
      <div className="flex border-b border-slate-200 bg-slate-50/70 px-6 pt-2 gap-2">
        <button
          type="button"
          onClick={() => setTab('profile')}
          className={`inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-xs font-bold transition ${
            tab === 'profile'
              ? 'border-teal-600 text-teal-800'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <User className="h-3.5 w-3.5" /> Foto &amp; Profil Saya
        </button>
        <button
          type="button"
          onClick={() => setTab('password')}
          className={`inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-xs font-bold transition ${
            tab === 'password'
              ? 'border-teal-600 text-teal-800'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <KeyRound className="h-3.5 w-3.5" /> Ubah Password
        </button>
      </div>

      {tab === 'profile' ? (
        <form onSubmit={handleSaveProfile}>
          <div className="p-6 space-y-5 text-xs">
            {profileError && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 font-semibold text-rose-800">
                {profileError}
              </div>
            )}

            {/* Avatar Photo Editor */}
            <div className="flex flex-col sm:flex-row items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="relative group shrink-0">
                <button
                  type="button"
                  onClick={() => avatarUrl && setZoomOpen(true)}
                  disabled={!avatarUrl}
                  title={avatarUrl ? 'Klik untuk melihat foto lebih besar' : undefined}
                  aria-label="Lihat foto profil lebih besar"
                  className={`block rounded-full ${avatarUrl ? 'cursor-zoom-in' : 'cursor-default'}`}
                >
                  <UserAvatar
                    user={{ ...user, name, avatarUrl }}
                    size="2xl"
                    className="ring-4 ring-white shadow-md transition group-hover:shadow-lg"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Pilih foto baru"
                  aria-label="Pilih foto baru"
                  className="absolute bottom-1 right-1 rounded-full bg-teal-600 p-2 text-white shadow-md hover:bg-teal-700 transition"
                >
                  <Camera className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="space-y-2 text-center sm:text-left">
                <div className="font-bold text-slate-900">Foto Avatar Profil</div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Unggah foto JPG, PNG, atau WebP. Foto disimpan utuh dan tampil bulat di avatar kecil. Klik foto untuk melihatnya lebih besar.
                </p>
                <div className="flex flex-wrap justify-center sm:justify-start gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Upload className="h-3.5 w-3.5" /> Unggah Foto
                  </button>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => setAvatarUrl(null)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Gunakan Inisial
                    </button>
                  )}
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFilePicked}
                  className="hidden"
                />
              </div>
            </div>

            <div className="space-y-3.5">
              <label className="block font-semibold text-slate-700">
                Nama Lengkap *
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  required
                />
              </label>

              <label className="block font-semibold text-slate-700">
                Email Login *
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@momentum.ops"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  required
                />
              </label>

              <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px]">
                <div>
                  <span className="text-slate-400 uppercase font-bold text-[10px]">Username</span>
                  <div className="font-mono font-bold text-slate-700 mt-0.5">@{user?.username || '—'}</div>
                </div>
                <div>
                  <span className="text-slate-400 uppercase font-bold text-[10px]">Jabatan &amp; Role</span>
                  <div className="font-bold text-slate-700 mt-0.5">{user?.title || user?.role}</div>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400 uppercase font-bold text-[10px]">Channel / Lokasi</span>
                  <div className="font-medium text-slate-700 mt-0.5">{user?.site || user?.channel || 'Area 1'}</div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={profileSaving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {profileSaving ? 'Menyimpan...' : 'Simpan Profil'}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleSavePassword}>
          <div className="p-6 space-y-4 text-xs">
            {pwError && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 font-semibold text-rose-800">
                {pwError}
              </div>
            )}

            <label className="block font-semibold text-slate-700">
              Password Saat Ini *
              <div className="relative mt-1">
                <input
                  type={showPw ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Masukkan password Anda saat ini"
                  className="w-full rounded-lg border border-slate-300 pl-3 pr-9 py-2 text-sm"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label="Tampilkan password"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>

            <div>
              <label className="block font-semibold text-slate-700">
                Password Baru (Minimal 8 Karakter) *
                <input
                  type={showPw ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 8 karakter kombinasi huruf & angka"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </label>
              {newPassword && (
                <div className="mt-1.5 space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-500">Kekuatan Password</span>
                    <span className="font-bold text-slate-700">{strength.label}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${strength.color}`}
                      style={{ width: `${strength.pct}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            <label className="block font-semibold text-slate-700">
              Konfirmasi Password Baru *
              <input
                type={showPw ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ketik ulang password baru"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={pwSaving}
              className="rounded-lg bg-teal-600 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {pwSaving ? 'Menyimpan...' : 'Perbarui Password'}
            </button>
          </div>
        </form>
      )}
      {zoomOpen && avatarUrl && (
        <ConfirmationModal
          title="Foto Profil"
          subtitle={`${name || user?.name || ''} · ${user?.title || ROLES[user?.role]?.label || user?.role || ''}`}
          maxWidth="max-w-md"
          closeOnBackdrop
          onClose={() => setZoomOpen(false)}
          footer={
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setZoomOpen(false);
                  fileInputRef.current?.click();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Camera className="h-3.5 w-3.5" /> Ganti Foto
              </button>
              <button
                type="button"
                onClick={() => setZoomOpen(false)}
                className="rounded-lg bg-gradient-to-b from-[#f47a20] to-[#d9590f] px-5 py-2 text-xs font-bold text-white shadow-sm hover:brightness-105"
              >
                Tutup
              </button>
            </div>
          }
        >
          <div
            className="relative flex items-center justify-center px-6 py-10"
            style={{ background: 'radial-gradient(circle at 50% 38%, #ffffff 0%, #e8f0fe 55%, #d3e3fb 100%)' }}
          >
            <div aria-hidden="true" className="absolute h-72 w-72 rounded-full bg-[#f26a1b]/15 blur-3xl" />
            <div className="relative rounded-3xl bg-gradient-to-br from-[#f47a20] via-[#fbbf24] to-[#1d4ed8] p-[5px] shadow-[0_24px_50px_-18px_rgba(16,32,90,0.55)]">
              <img
                src={avatarUrl}
                alt={`Foto profil ${name || user?.name || ''}`}
                className="block max-h-[60vh] w-auto max-w-full rounded-[1.25rem] border-[6px] border-white bg-white object-contain"
                style={{ minWidth: 'min(18rem, 100%)' }}
              />
            </div>
          </div>
        </ConfirmationModal>
      )}
    </ConfirmationModal>
  );
}
