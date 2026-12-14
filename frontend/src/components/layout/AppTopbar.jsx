import React from 'react';
import { BellRing, Menu, Plus, Printer, RefreshCw } from 'lucide-react';
import ProfileMenu from '@/features/profile/ProfileMenu';

export default function AppTopbar({
  workspaceName,
  pageLabel,
  mobileNavOpen,
  onOpenMobileNav,
  syncStatus,
  onRefresh,
  myReminderCount,
  onOpenMyWork,
  onNewIssue,
  user,
  onOpenProfile,
  onOpenAccountMgmt,
  onLogout,
}) {
  return (
    <header className="ops-topbar sticky top-0 z-20 px-4 sm:px-7 py-4 flex flex-wrap items-center justify-between gap-3 no-print">
      <div className="flex items-center gap-3">
        <button
          onClick={onOpenMobileNav}
          className="lg:hidden rounded-lg border border-white/40 p-2 text-white"
          aria-label="Buka navigasi"
          aria-expanded={mobileNavOpen}
          aria-controls="main-navigation"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-teal-700">{workspaceName}</div>
          <div className="text-xs text-slate-500">{pageLabel}</div>
        </div>
      </div>

      <div className="ops-toolbar flex flex-wrap items-center gap-2.5">
        <button
          onClick={onRefresh}
          title="Muat data terbaru sekarang (otomatis setiap 20 detik)"
          aria-label="Muat ulang data"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncStatus === 'saving' ? 'animate-spin text-teal-600' : ''}`} />
          <span className="hidden md:inline">Muat ulang</span>
        </button>

        <button
          onClick={onOpenMyWork}
          title="Pengingat yang menjadi tanggung jawab Anda"
          aria-label={`Pengingat saya: ${myReminderCount}`}
          className="relative inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
        >
          <BellRing className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Pengingat saya</span>
          {myReminderCount > 0 && <span className="rounded-full bg-rose-600 px-1.5 text-[10px] font-bold text-white">{myReminderCount}</span>}
        </button>

        <button
          onClick={() => window.print()}
          title="Cetak halaman ini untuk rapat"
          aria-label="Cetak halaman"
          className="hidden md:inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
        >
          <Printer className="h-3.5 w-3.5" />
        </button>

        {onNewIssue && (
          <button onClick={onNewIssue} className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700">
            <Plus className="h-3.5 w-3.5" /> Issue
          </button>
        )}

        <ProfileMenu user={user} onOpenProfileModal={onOpenProfile} onOpenAccountMgmt={onOpenAccountMgmt} onLogout={onLogout} />
      </div>
    </header>
  );
}
