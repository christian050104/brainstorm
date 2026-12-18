import React, { useState } from 'react';
import { AlertTriangle, KeyRound } from 'lucide-react';
import { canCreateIssue, directReports } from '@/lib/domain/opsEngine';
import { ROLE_RIGHTS, structureWarnings } from '@/lib/domain/orgAccess';

/** Struktur & hak akses: peringatan struktur, hak per peran, dan siapa bisa menugaskan siapa. Hanya tampilan. */
export default function AccessPanel({ users, isAdmin = false, onOpenAccountMgmt }) {
  const [tab, setTab] = useState('people');
  const warnings = structureWarnings(users);
  const people = users
    .filter((u) => u.isActive !== false && u.role !== 'Admin')
    .map((u) => ({ user: u, reports: directReports(users, u) }))
    .filter(({ user, reports }) => reports.length > 0 || canCreateIssue(user));

  return (
    <section aria-label="Struktur dan hak akses" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
          <KeyRound className="h-4 w-4 text-teal-600" /> Struktur &amp; Hak Akses
        </h2>
        <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-[11px] font-bold">
          {[
            ['people', 'Siapa menugaskan siapa'],
            ['roles', 'Hak per peran'],
          ].map(([key, label]) => (
            <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)} className={`rounded-md px-3 py-1 ${tab === key ? 'bg-teal-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <p className="text-[11px] text-slate-500">
        Hak akses mengikuti <strong>peran</strong> dan <strong>atasan langsung</strong> tiap akun. Jika struktur tim berubah, cukup ubah atasan/peran di Manajemen Akun — hak semua orang ikut menyesuaikan.
      </p>

      {warnings.length > 0 && (
        <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
          <p className="flex items-center gap-1.5 font-bold"><AlertTriangle className="h-3.5 w-3.5" /> {warnings.length} hal perlu dirapikan di struktur tim</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">{warnings.map((w) => <li key={w.text}>{w.text}</li>)}</ul>
          {isAdmin && onOpenAccountMgmt && (
            <button type="button" onClick={onOpenAccountMgmt} className="mt-1.5 text-[11px] font-bold text-amber-900 underline">Buka Manajemen Akun</button>
          )}
        </div>
      )}

      {tab === 'people' ? (
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-[10px] uppercase tracking-wider text-slate-500">
              <th className="py-1.5 pr-3">Orang</th>
              <th className="py-1.5 pr-3">Membuat issue</th>
              <th className="py-1.5">Bisa menugaskan (issue / action)</th>
            </tr>
          </thead>
          <tbody>
            {people.map(({ user, reports }) => (
              <tr key={user.id} className="border-t border-slate-100 align-top">
                <td className="py-2 pr-3 whitespace-nowrap"><strong className="text-slate-900">{user.name}</strong><div className="text-[11px] text-slate-500">{user.title || user.role}</div></td>
                <td className="py-2 pr-3">{canCreateIssue(user) ? <span className="font-bold text-emerald-700">Ya</span> : <span className="text-slate-400">Tidak</span>}</td>
                <td className="py-2 text-slate-700">{reports.length ? reports.map((r) => r.name).join(', ') : <span className="text-slate-400">Tidak punya bawahan: action dikerjakan sendiri</span>}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><td colSpan={3} className="pt-2 text-[11px] text-slate-500">Orang tanpa bawahan (Analyst, Expert, IT, Leader, Support) mengerjakan sendiri issue/action yang ditugaskan kepadanya.</td></tr>
          </tfoot>
        </table>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {ROLE_RIGHTS.map((r) => (
            <div key={r.role} className="rounded-lg border border-slate-200 p-3">
              <p className="text-xs font-bold text-slate-900">{r.who} <span className="font-mono text-[10px] font-normal text-slate-400">{r.role}</span></p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px] text-slate-600">{r.rights.map((t) => <li key={t}>{t}</li>)}</ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
