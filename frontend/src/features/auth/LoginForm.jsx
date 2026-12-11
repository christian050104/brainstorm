'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { WELCOME_FLAG } from '@/features/auth/WelcomeCelebration';

const EMAIL_FORMAT_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export default function LoginForm({ backendOnline = true }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  // Until the page is interactive a native submit would send the credentials in the URL (GET).
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  // Field-specific error state: errorField can be 'email' | 'password' | 'general' | ''
  const [error, setError] = useState('');
  const [errorField, setErrorField] = useState('');
  const [emailVerifiedHint, setEmailVerifiedHint] = useState(false);

  const emailInputRef = useRef(null);
  const passwordInputRef = useRef(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setErrorField('');

    const cleanEmail = email.trim().toLowerCase();

    // 1. Sequential validation: check Email first
    if (!cleanEmail) {
      setErrorField('email');
      setEmailVerifiedHint(false);
      setError('Email wajib diisi.');
      emailInputRef.current?.focus();
      return;
    }

    if (cleanEmail.includes('@') && !EMAIL_FORMAT_RE.test(cleanEmail)) {
      setErrorField('email');
      setEmailVerifiedHint(false);
      setError('Format email tidak valid. Contoh penulisan: jhon@momentum.ops');
      emailInputRef.current?.focus();
      return;
    }

    // 2. Check Password empty state after Email format is valid
    if (!password) {
      setErrorField('password');
      setError('Password wajib diisi.');
      passwordInputRef.current?.focus();
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        const targetField = data?.field || 'general';
        setErrorField(targetField);
        if (targetField === 'email') {
          setEmailVerifiedHint(false);
          requestAnimationFrame(() => emailInputRef.current?.focus());
        } else if (targetField === 'password') {
          // Email exists & is active, only password was wrong!
          setEmailVerifiedHint(true);
          requestAnimationFrame(() => passwordInputRef.current?.focus());
        }
        throw new Error(data?.error || 'Gagal masuk ke aplikasi.');
      }
      try {
        window.sessionStorage.setItem(WELCOME_FLAG, '1');
      } catch {
        /* welcome is optional */
      }
      router.replace('/');
      router.refresh();
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  const inputBase =
    'w-full rounded-xl border bg-[#e8f0fe] px-4 py-3 text-[15px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-[#eef4ff] transition';
  const inputOk = 'border-slate-300 focus:border-[#f26a1b] focus:ring-2 focus:ring-[#f26a1b]/25';
  const inputBad = 'border-rose-500 ring-2 ring-rose-500/20';

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-b from-white to-slate-50 flex items-center justify-center p-4 sm:p-8">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="login-blob-a absolute -left-24 -top-24 h-96 w-96 rounded-full bg-[#2f6fe4]/20 blur-3xl" />
        <div className="login-blob-b absolute -bottom-28 -right-20 h-[26rem] w-[26rem] rounded-full bg-[#f26a1b]/20 blur-3xl" />
      </div>
      <div className="login-rise relative w-full max-w-[1100px] overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_20px_60px_-25px_rgba(30,58,138,0.35)] grid lg:grid-cols-[1.05fr_1.2fr]">
        {/* Brand panel */}
        <div
          className="login-panel hidden lg:flex flex-col justify-between p-10"
          style={{ background: 'linear-gradient(160deg, #d3e3fb 0%, #e8f0fe 40%, #f6efe9 70%, #e4ecfc 100%)' }}
        >
          <div className="flex flex-col items-center pt-4">
            <img src="/mystraza-logo.png" alt="MySTRAZA" className="login-float w-72 h-auto drop-shadow-[0_14px_20px_rgba(30,64,175,0.18)]" />
          </div>
          <div className="grid grid-cols-2 gap-3 my-8">
            {[
              ['Issue', 'Pemetaan'],
              ['Action', 'Prioritas'],
              ['Evaluasi', 'Tren Hasil'],
              ['Close', 'Verifikasi'],
            ].map(([t, d], i) => (
              <div
                key={t}
                style={{ '--d': `${350 + i * 110}ms` }}
                className="login-rise rounded-2xl border border-white/80 bg-white/70 px-4 py-4 shadow-xs transition duration-300 hover:-translate-y-1 hover:bg-white hover:shadow-md"
              >
                <div className="text-xl font-extrabold text-[#1d4ed8]">{t}</div>
                <div className="mt-0.5 text-sm font-semibold text-slate-600">{d}</div>
              </div>
            ))}
          </div>
          <p className="text-sm text-slate-500">Telkomsel Segment 3 × Infomedia · Area 1</p>
        </div>

        {/* Login panel */}
        <main className="p-7 sm:p-12 flex flex-col justify-center">
          <div className="lg:hidden flex justify-center mb-6">
            <img src="/mystraza-logo.png" alt="MySTRAZA" className="w-48 h-auto" />
          </div>

          <div className="login-rise flex items-center gap-4" style={{ '--d': '200ms' }}>
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#eef3fd] shadow-xs">
              <img src="/mystraza-mark.png" alt="" className="h-10 w-auto" />
            </div>
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight">
                <span className="text-[#10205a]">Momentum</span> <span className="text-[#f26a1b]">Ops</span>
              </h1>
              <p className="text-slate-500">Masuk untuk melihat issue dan action improvement.</p>
            </div>
          </div>

          {!backendOnline && (
            <div className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
              <strong>Server belum terdeteksi.</strong> Jalankan{' '}
              <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-amber-200">npm run dev</code> lalu
              muat ulang halaman.
            </div>
          )}

          {error && (
            <div
              role="alert"
              key={error}
              className="login-shake mt-6 rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-xs font-semibold text-rose-800 flex items-start gap-2"
            >
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">
                  {errorField === 'email'
                    ? 'Validasi Email Gagal'
                    : errorField === 'password'
                      ? 'Validasi Password Gagal'
                      : 'Autentikasi Gagal'}
                </div>
                <div className="mt-0.5 font-medium">{error}</div>
              </div>
            </div>
          )}

          <form method="post" action="/login" onSubmit={handleSubmit} noValidate className="mt-8 space-y-5">
            <div className="login-rise" style={{ '--d': '320ms' }}>
              <div className="flex items-center justify-between">
                <label htmlFor="login-email" className="block text-sm font-bold text-slate-800">
                  Email Akun
                </label>
                {emailVerifiedHint && errorField === 'password' && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Email terdaftar
                  </span>
                )}
              </div>
              <input
                ref={emailInputRef}
                id="login-email"
                type="email"
                name="email"
                autoComplete="email"
                aria-invalid={errorField === 'email'}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setEmailVerifiedHint(false);
                  if (errorField === 'email') {
                    setError('');
                    setErrorField('');
                  }
                }}
                placeholder="nama@momentum.ops"
                className={`mt-2 ${inputBase} ${errorField === 'email' ? inputBad : inputOk}`}
              />
              {errorField === 'email' && error && <p className="mt-1.5 text-xs font-semibold text-rose-700">{error}</p>}
            </div>

            <div className="login-rise" style={{ '--d': '420ms' }}>
              <label htmlFor="login-password" className="block text-sm font-bold text-slate-800">
                Password
              </label>
              <div className="relative mt-2">
                <input
                  ref={passwordInputRef}
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete="current-password"
                  aria-invalid={errorField === 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorField === 'password') {
                      setError('');
                      setErrorField('');
                    }
                  }}
                  placeholder="Masukkan password"
                  className={`${inputBase} pr-12 ${errorField === 'password' ? inputBad : inputOk}`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-slate-700"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errorField === 'password' && error && (
                <p className="mt-1.5 text-xs font-semibold text-rose-700">{error}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading || !ready}
              style={{ '--d': '520ms' }}
              className="login-rise login-btn w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#f47a20] to-[#d9590f] px-4 py-3.5 text-base font-bold text-white shadow-[0_10px_24px_-10px_rgba(217,89,15,0.7)] hover:-translate-y-0.5 hover:shadow-[0_16px_28px_-10px_rgba(217,89,15,0.75)] active:translate-y-0 transition disabled:opacity-60"
            >
              {loading && <span className="login-spinner h-4 w-4 rounded-full border-2 border-white/40 border-t-white" />}
              {loading ? 'Memverifikasi…' : 'Masuk'}
            </button>
          </form>

          <p className="login-rise mt-5 text-sm text-slate-500" style={{ '--d': '620ms' }}>
            Lupa password? Minta admin untuk mengatur ulang akun Anda.
          </p>

        </main>
      </div>
    </div>
  );
}
