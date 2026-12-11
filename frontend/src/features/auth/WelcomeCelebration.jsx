'use client';

import React, { useEffect, useState } from 'react';

/** Set by the login form right before it redirects; read (and cleared) once by the workspace. */
export const WELCOME_FLAG = 'momentum:welcome';

const ROLE_LINES = {
  Admin: 'Sistem yang rapi dimulai dari tangan yang teliti. Terima kasih sudah menjaganya.',
  Management: 'Keputusan Anda hari ini menggerakkan seluruh tim. Semoga harinya lancar.',
  OM: 'Tim yang solid lahir dari pemimpin yang hadir. Semangat memimpin hari ini!',
  Analyst: 'Data yang rapi hari ini adalah keputusan tepat besok. Semangat menganalisis!',
  Expert: 'Keahlian Anda membuat tim berani melangkah. Terima kasih sudah berbagi.',
  IT: 'Di balik setiap sistem yang lancar ada Anda. Semoga bug-nya jinak hari ini!',
  SPV: 'Satu langkah kecil dari tim, satu hasil besar untuk Area 1. Ayo kita jaga ritmenya!',
  Support: 'Dukungan Anda membuat semua target lebih mudah dicapai. Terima kasih!',
  TL: 'Tim Anda berangkat lebih semangat karena ada Anda. Selamat memimpin hari ini!',
  Agent: 'Setiap percakapan yang Anda tangani membawa kita lebih dekat ke target. Kamu hebat!',
};
const DEFAULT_LINE = 'Setiap langkah kecil hari ini membawa kita lebih dekat ke target. Semangat!';

export function greetingFor(hour) {
  if (hour < 11) return 'Selamat pagi';
  if (hour < 15) return 'Selamat siang';
  if (hour < 18) return 'Selamat sore';
  return 'Selamat malam';
}

const COLORS = ['#f26a1b', '#1d4ed8', '#fbbf24', '#10b981', '#ec4899', '#38bdf8'];
const PIECES = 44;

function makePieces() {
  return Array.from({ length: PIECES }, (_, i) => ({
    id: i,
    left: Math.random() * 100,
    delay: Math.random() * 0.9,
    duration: 2.6 + Math.random() * 1.8,
    size: 6 + Math.random() * 7,
    drift: (Math.random() - 0.5) * 140,
    spin: 360 + Math.random() * 540,
    round: Math.random() > 0.55,
    color: COLORS[i % COLORS.length],
  }));
}

/**
 * Short, friendly welcome right after login: confetti plus a greeting for the person's role.
 * Shows once per login, closes by itself, and by click or Escape.
 */
export default function WelcomeCelebration({ name, role }) {
  const [open, setOpen] = useState(false);
  const [pieces, setPieces] = useState([]);
  const [greeting, setGreeting] = useState('');

  useEffect(() => {
    let flagged = false;
    try {
      flagged = window.sessionStorage.getItem(WELCOME_FLAG) === '1';
      if (flagged) window.sessionStorage.removeItem(WELCOME_FLAG);
    } catch {
      /* storage unavailable: just skip the welcome */
    }
    if (!flagged) return undefined;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    setGreeting(greetingFor(new Date().getHours()));
    setPieces(reduce ? [] : makePieces());
    setOpen(true);
    const timer = setTimeout(() => setOpen(false), 4800);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      onClick={() => setOpen(false)}
      className="welcome-overlay fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/35 backdrop-blur-[2px] no-print"
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {pieces.map((p) => (
          <span
            key={p.id}
            className="welcome-confetti"
            style={{
              left: `${p.left}%`,
              width: p.size,
              height: p.round ? p.size : p.size * 0.5,
              borderRadius: p.round ? '50%' : 2,
              background: p.color,
              animationDuration: `${p.duration}s`,
              animationDelay: `${p.delay}s`,
              '--drift': `${p.drift}px`,
              '--spin': `${p.spin}deg`,
            }}
          />
        ))}
      </div>

      <div className="welcome-card relative mx-4 max-w-md rounded-3xl bg-white px-8 py-9 text-center shadow-2xl">
        <div className="welcome-emoji text-5xl" aria-hidden="true">🎉</div>
        <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-[#10205a]">
          {greeting}, <span className="text-[#f26a1b]">{name}</span>!
        </h2>
        <p className="mt-2.5 text-sm leading-relaxed text-slate-600">{ROLE_LINES[role] || DEFAULT_LINE}</p>
        <p className="mt-5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">Klik di mana saja untuk menutup</p>
      </div>
    </div>
  );
}
