'use client';

import React, { useEffect, useState } from 'react';

const AVATAR_PALETTES = [
  'from-teal-600 to-emerald-700 text-white',
  'from-indigo-600 to-blue-800 text-white',
  'from-rose-600 to-pink-800 text-white',
  'from-violet-600 to-purple-800 text-white',
  'from-cyan-600 to-teal-800 text-white',
  'from-amber-600 to-orange-700 text-white',
];

export function getUserInitials(name = '') {
  const clean = String(name || '').trim();
  if (!clean) return 'PI';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

function pickPalette(seedStr = '') {
  let hash = 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTES[hash % AVATAR_PALETTES.length];
}

const SIZE_CLASSES = {
  xs: 'h-7 w-7 text-[10px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-10 w-10 text-xs',
  lg: 'h-12 w-12 text-sm',
  xl: 'h-24 w-24 text-2xl',
  '2xl': 'h-36 w-36 text-4xl',
};

export default function UserAvatar({ user, size = 'md', className = '' }) {
  const [imgFailed, setImgFailed] = useState(false);
  const avatarUrl = user?.avatarUrl || null;

  useEffect(() => {
    setImgFailed(false);
  }, [avatarUrl]);

  const sizeCls = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const initials = getUserInitials(user?.name || user?.username || 'PIC');
  const palette = pickPalette(user?.id || user?.username || user?.name || '');

  if (avatarUrl && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={`Foto profil ${user?.name || 'pengguna'}`}
        onError={() => setImgFailed(true)}
        className={`${sizeCls} rounded-full object-cover shrink-0 select-none ${className}`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${sizeCls} inline-flex items-center justify-center rounded-full bg-gradient-to-br ${palette} font-extrabold tracking-tight shrink-0 select-none ${className}`}
    >
      {initials}
    </span>
  );
}
