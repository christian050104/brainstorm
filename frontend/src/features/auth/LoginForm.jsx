'use client';

import React, { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
} from 'lucide-react';

const AREA1_QUICK_ACCOUNTS = [
  { email: 'admin@momentum.ops', label: 'Admin Sistem (Full Access)' },
  { email: 'jhon@momentum.ops', label: 'Jhon (Analyst)' },
  { email: 'jolly@momentum.ops', label: 'Jolly F.B. (OM)' },
  { email: 'firdaus@momentum.ops', label: 'Firdaus J. (Mgmt)' },
  { email: 'harry@momentum.ops', label: 'Harry K.R. (Koord HH)' },
  { email: 'azhrina@momentum.ops', label: 'Azhrina N. (Koord Mobile)' },
  { email: 'apul@momentum.ops', label: 'Apul (Leader OBC)' },
  { email: 'tri@momentum.ops', label: 'Tri (OBC Expert)' },
  { email: 'wawan@momentum.ops', label: 'Wawan (IT Dev)' },
  { email: 'antra@momentum.ops', label: 'Antra (CTB Sumbagut)' },
  { email: 'hamzah@momentum.ops', label: 'Hamzah (Visitor Sumbagut)' },
];

const EMAIL_FORMAT_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export default function LoginForm({ backendOnline = true }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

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
      router.replace('/');
      router.refresh();
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Straza Identity Panel */}
      <div
        className="relative lg:w-[46%] xl:w-[44%] text-white p-7 sm:p-10 lg:p-12 flex flex-col justify-between overflow-hidden"
        style={{
          background: 'linear-gradient(125deg, #e50012 0%, #b60832 42%, #67103e 68%, #121e58 100%)',
        }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            backgroundImage: 'radial-gradient(circle at 80% 25%, rgba(255,255,255,0.35) 1px, transparent 2px)',
            backgroundSize: '14px 14px',
          }}
        />

        <div className="relative z-10 space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/15 border border-white/25 px-3.5 py-1 text-[11px] font-bold tracking-wider uppercase backdrop-blur-xs">
            Telkomsel Segment 3 × Infomedia · Area 1
          </div>

          <div>
            <div className="text-3xl sm:text-4xl font-extrabold tracking-tight flex items-center gap-1">
              momentum<span className="text-teal-300">.ops</span>
            </div>
            <p className="mt-2.5 text-sm sm:text-base text-white/85 max-w-md leading-relaxed">
              Sistem Terpadu Tracking Operasional Collection: Pemetaan Issue, Prioritas Dampak Action, Checklist per
              PIC, dan Konsistensi Evaluasi Berkala.
            </p>
          </div>

          <div className="space-y-3 pt-2 max-w-md">
            {[
              [
                '01 · Pemetaan Terstruktur',
                'Integrasi temuan Data/Tools operasional & hasil interview Koordinator, Leader, dan Agent.',
              ],
              [
                '02 · Eksekusi Berbasis Dampak',
                'Fokuskan tim pada Action berkuadran Quick Win & pantau checklist terbuka vs close tiap PIC.',
              ],
              [
                '03 · Evaluasi & Governance Close',
                'Evaluasi terjaga Daily, Weekly, Biweekly dengan verifikasi bukti berlapis yang tercatat di MySQL.',
              ],
            ].map(([title, desc]) => (
              <div
                key={title}
                className="rounded-xl bg-white/10 border border-white/15 p-3.5 backdrop-blur-2xs"
              >
                <div className="text-xs font-extrabold text-white">{title}</div>
                <p className="text-xs text-white/80 mt-0.5 leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="relative z-10 mt-8 pt-5 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-xs text-white/80">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Database className="h-3.5 w-3.5 text-teal-300" />
            Python FastAPI · MySQL 8.4 (momentum_ops)
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              backendOnline
                ? 'bg-emerald-500/25 text-emerald-100 border border-emerald-300/30'
                : 'bg-amber-500/30 text-amber-100 border border-amber-300/40'
            }`}
          >
            <CheckCircle2 className="h-3 w-3" />
            {backendOnline ? 'Server Aktif' : 'Menunggu Backend :8000'}
          </span>
        </div>
      </div>

      {/* Right Login Card */}
      <main className="flex-1 flex items-center justify-center p-5 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-5">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-teal-700">
                <ShieldCheck className="h-4 w-4" />
                Autentikasi Pengguna
              </div>
              <h1 className="mt-1.5 text-2xl font-extrabold text-slate-900">Masuk ke Workspace</h1>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                Masukkan email akun organisasi Area 1 Anda agar setiap pembaruan checklist, evaluasi, dan keputusan
                verifikasi tercatat sesuai profil jabatan.
              </p>
            </div>

            {!backendOnline && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
                <strong>Backend Python belum terdeteksi di port 8000.</strong> Jalankan{' '}
                <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-amber-200">
                  npm.cmd run dev
                </code>{' '}
                agar MySQL, Python FastAPI, dan Next.js berjalan bersamaan.
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-300 bg-rose-50 p-3.5 text-xs font-semibold text-rose-800 flex items-start gap-2"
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

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="login-email" className="block text-xs font-bold text-slate-700">
                    Email Akun
                  </label>
                  {emailVerifiedHint && errorField === 'password' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                      <CheckCircle2 className="h-3 w-3" /> Email terdaftar
                    </span>
                  )}
                </div>
                <div className="relative mt-1.5">
                  <Mail
                    className={`h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${
                      errorField === 'email'
                        ? 'text-rose-500'
                        : emailVerifiedHint
                          ? 'text-emerald-600'
                          : 'text-slate-400'
                    }`}
                  />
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
                    placeholder="Contoh: jhon@momentum.ops"
                    className={`w-full rounded-xl border pl-10 pr-3.5 py-2.5 text-sm text-slate-900 focus:outline-none transition ${
                      errorField === 'email'
                        ? 'border-rose-500 bg-rose-50/40 ring-2 ring-rose-500/20'
                        : emailVerifiedHint
                          ? 'border-emerald-500 bg-emerald-50/20'
                          : 'border-slate-300 bg-white focus:border-teal-600'
                    }`}
                  />
                </div>
                {errorField === 'email' && error && (
                  <p className="mt-1.5 text-[11px] font-semibold text-rose-700">{error}</p>
                )}
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-bold text-slate-700">
                  Password
                </label>
                <div className="relative mt-1.5">
                  <Lock
                    className={`h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${
                      errorField === 'password' ? 'text-rose-500' : 'text-slate-400'
                    }`}
                  />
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
                    placeholder="Masukkan password akun Anda"
                    className={`w-full rounded-xl border pl-10 pr-10 py-2.5 text-sm text-slate-900 focus:outline-none transition ${
                      errorField === 'password'
                        ? 'border-rose-500 bg-rose-50/40 ring-2 ring-rose-500/20'
                        : 'border-slate-300 bg-white focus:border-teal-600'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errorField === 'password' && error && (
                  <p className="mt-1.5 text-[11px] font-semibold text-rose-700">{error}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#e40920] px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#c5071b] transition disabled:opacity-60"
              >
                <LogIn className="h-4 w-4" />
                {loading ? 'Memverifikasi Akun...' : 'Masuk ke Momentum Ops'}
              </button>
            </form>

            <details className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
              <summary className="font-bold text-slate-700 cursor-pointer select-none">
                Daftar Email Akun Area 1 (Klik untuk isi cepat)
              </summary>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {AREA1_QUICK_ACCOUNTS.map((item) => (
                  <button
                    key={item.email}
                    type="button"
                    onClick={() => {
                      setEmail(item.email);
                      setEmailVerifiedHint(false);
                      if (errorField === 'email') {
                        setError('');
                        setErrorField('');
                      }
                    }}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                      email === item.email
                        ? 'border-teal-600 bg-teal-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-teal-400'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <p className="mt-2.5 text-[11px] text-slate-500 leading-relaxed">
                Daftar email lengkap &amp; password awal lokal disimpan privat di{' '}
                <code className="font-mono text-slate-700">%USERPROFILE%\.momentum-ops\login-accounts.md</code>.
              </p>
            </details>
          </div>
        </div>
      </main>
    </div>
  );
}
