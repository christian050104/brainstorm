'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Camera, ChevronDown, KeyRound, LogOut, Shield, UserCog } from 'lucide-react';
import { RoleBadge } from '@/components/ui/Badge';
import UserAvatar from '@/components/ui/UserAvatar';

export default function ProfileMenu({
  user,
  onOpenProfileModal,
  onOpenAccountMgmt,
  onLogout,
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative !bg-transparent !border-0 !flex-none shrink-0 ml-auto sm:ml-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Menu profil ${user?.name || 'pengguna'}`}
        aria-haspopup="menu"
        aria-expanded={open}
        title={`${user?.name || 'Profil'} (${user?.email || `@${user?.username || ''}`})`}
        className="group flex items-center gap-2.5 rounded-full py-0.5 pl-0.5 pr-0.5 lg:pr-3 transition hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <span className="relative inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15 p-0.5 ring-2 ring-white/85 shadow-md transition group-hover:ring-teal-300">
          <UserAvatar user={user} size="sm" className="h-full w-full" />
          <span
            aria-hidden="true"
            className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#1e1d56]"
          />
        </span>
        <span className="hidden lg:flex flex-col items-start leading-tight text-left max-w-[170px]">
          <span className="text-xs font-bold text-white truncate max-w-full">{user?.name}</span>
          <span className="text-[10px] text-white/75 truncate max-w-full">{user?.title || user?.role}</span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={`hidden lg:block h-3.5 w-3.5 text-white/80 transition ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Menu akun pengguna"
          className="absolute right-0 mt-2.5 w-[19rem] max-w-[calc(100vw-2rem)] origin-top-right rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl z-50 overflow-hidden"
        >
          {/* User Identity Card */}
          <div className="p-4 bg-gradient-to-br from-slate-50 to-teal-50/40 border-b border-slate-200 flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenProfileModal('profile');
              }}
              title="Ubah foto profil"
              className="relative group shrink-0 rounded-full"
            >
              <UserAvatar user={user} size="lg" className="ring-2 ring-white shadow-sm" />
              <span className="absolute inset-0 rounded-full bg-slate-900/45 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white">
                <Camera className="h-4 w-4" />
              </span>
            </button>
            <div className="min-w-0 flex-1">
              <div className="font-extrabold text-sm text-slate-900 truncate">{user?.name}</div>
              <div className="text-[11px] text-slate-500 truncate">
                {user?.email || (user?.username ? `@${user.username}` : '')}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <RoleBadge role={user?.role} />
                {user?.title && (
                  <span className="text-[10px] font-medium text-slate-600 truncate max-w-[140px]">
                    {user.title}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Menu Items */}
          <div className="p-1.5 space-y-0.5 text-xs">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenProfileModal('profile');
              }}
              className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition"
            >
              <UserCog className="h-4 w-4 text-teal-600 shrink-0" />
              <div className="text-left">
                <div>Profil &amp; Foto Saya</div>
                <div className="text-[10px] font-normal text-slate-500">Ubah foto avatar, nama, atau email</div>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenProfileModal('password');
              }}
              className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition"
            >
              <KeyRound className="h-4 w-4 text-indigo-600 shrink-0" />
              <div className="text-left">
                <div>Ubah Password</div>
                <div className="text-[10px] font-normal text-slate-500">Perbarui kata sandi keamanan akun</div>
              </div>
            </button>

            {user?.role === 'Admin' && onOpenAccountMgmt && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onOpenAccountMgmt();
                }}
                className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 font-semibold text-slate-700 hover:bg-rose-50 hover:text-rose-900 transition"
              >
                <Shield className="h-4 w-4 text-rose-600 shrink-0" />
                <div className="text-left">
                  <div>Manajemen Akun &amp; Tim</div>
                  <div className="text-[10px] font-normal text-slate-500">Kelola struktur organisasi &amp; tim</div>
                </div>
              </button>
            )}
          </div>

          <div className="p-1.5 border-t border-slate-100 bg-slate-50/70">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100/70 transition"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              Keluar dari Aplikasi
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
