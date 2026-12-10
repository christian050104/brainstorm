import React from 'react';
import { Database, FileSpreadsheet, WifiOff, X } from 'lucide-react';
import { formatDateID, formatDateTimeID } from '@/lib/domain/opsEngine';

const SYNC_LABEL = {
  saving: 'Menyimpan…',
  saved: 'Tersimpan · sinkron otomatis',
  offline: 'Server tidak terjangkau',
};

export default function AppSidebar({ navGroups, activePage, onNavigate, open, onClose, inert, today, syncStatus, lastSyncedAt, onOpenReport }) {
  return (
    <aside
      inert={inert}
      className={`ops-sidebar fixed inset-y-0 left-0 z-40 w-64 shrink-0 flex flex-col justify-between p-5 transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 overflow-y-auto no-print ${
        open ? 'translate-x-0' : '-translate-x-full'
      }`}
    >
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xl font-extrabold tracking-tight text-white flex items-center gap-1">
              momentum<span className="text-teal-400">.ops</span>
            </div>
            <div className="text-[10px] font-semibold tracking-widest uppercase text-slate-400 mt-0.5">Collection Operations · Area 1</div>
          </div>
          <button onClick={onClose} aria-label="Tutup navigasi" className="lg:hidden rounded-lg p-1 text-slate-400 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav id="main-navigation" className="space-y-4" aria-label="Menu Utama">
          {navGroups.map((group) => (
            <div key={group.label} className="space-y-1">
              <div className="px-3 text-[10px] font-bold uppercase tracking-widest text-slate-500">{group.label}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activePage === item.id;
                return (
                  <button
                    aria-current={isActive ? 'page' : undefined}
                    key={item.id}
                    onClick={() => onNavigate(item.id)}
                    title={item.hint}
                    className={`w-full flex items-center justify-between rounded-lg px-3 py-2.5 text-xs font-semibold transition ${
                      isActive ? 'ops-nav-active text-white shadow-sm' : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5 text-left">
                      <Icon className="h-4 w-4 shrink-0" />
                      {item.label}
                    </span>
                    {item.badge ? (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          item.badgeTone === 'rose' ? 'bg-rose-500 text-white' : isActive ? 'bg-teal-800 text-teal-100' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        {item.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 text-[11px] text-slate-400 space-y-1.5">
          <div className="font-bold text-slate-200">Alur kerja</div>
          <p>1. Petakan issue dari data &amp; interview.</p>
          <p>2. Tentukan action berdampak besar &amp; PIC.</p>
          <p>3. PIC update checklist setiap hari.</p>
          <p>4. Evaluasi Daily / Weekly / Biweekly.</p>
          <p>5. Close hanya jika target terbukti.</p>
        </div>
      </div>

      <div className="pt-4 border-t border-slate-800 text-[11px] text-slate-400 space-y-2">
        <div className="flex items-center justify-between">
          <span>{formatDateID(today)}</span>
          <button onClick={onOpenReport} title="Unduh rekap Excel" className="inline-flex items-center gap-1 text-emerald-400 hover:underline font-semibold">
            <FileSpreadsheet className="h-3.5 w-3.5" /> Laporan
          </button>
        </div>
        <div className={`flex items-center gap-1.5 ${syncStatus === 'offline' ? 'text-amber-300' : 'text-slate-300'}`} role="status">
          {syncStatus === 'offline' ? <WifiOff className="h-3.5 w-3.5 shrink-0" /> : <Database className="h-3.5 w-3.5 text-teal-400 shrink-0" />}
          <span>{SYNC_LABEL[syncStatus]}</span>
        </div>
        {lastSyncedAt && <div className="text-[10px] text-slate-500">Data per {formatDateTimeID(lastSyncedAt)}</div>}
      </div>
    </aside>
  );
}
