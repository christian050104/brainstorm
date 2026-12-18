import React from 'react';
import { Network, Shield } from 'lucide-react';
import { computePicSummary, directReports, managerIdsOf } from '@/lib/domain/opsEngine';
import AccessPanel from '@/features/team/AccessPanel';

// Warna kartu mengikuti peran supaya level jabatan terbaca sekilas.
const ROLE_TONE = {
  OM: { card: 'border-slate-800 bg-slate-900 text-white', avatar: 'bg-teal-500 text-white', sub: 'text-slate-300', link: 'text-teal-300' },
  Management: { card: 'border-slate-800 bg-slate-900 text-white', avatar: 'bg-teal-500 text-white', sub: 'text-slate-300', link: 'text-teal-300' },
  SPV: { card: 'border-teal-300 bg-teal-50 text-slate-900', avatar: 'bg-teal-600 text-white', sub: 'text-slate-600', link: 'text-teal-700' },
  TL: { card: 'border-sky-200 bg-white text-slate-900', avatar: 'bg-sky-600 text-white', sub: 'text-slate-500', link: 'text-teal-700' },
  Support: { card: 'border-amber-200 bg-amber-50/60 text-slate-900', avatar: 'bg-amber-500 text-white', sub: 'text-slate-500', link: 'text-teal-700' },
  staff: { card: 'border-violet-200 bg-violet-50/70 text-slate-900', avatar: 'bg-violet-600 text-white', sub: 'text-slate-600', link: 'text-teal-700' },
};
const toneOf = (role) => ROLE_TONE[role] || ROLE_TONE.staff;
const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

function OrgNode({ person, summary, isActiveActor, onSelectPicChecklist, shared = '', width = 'w-52' }) {
  if (!person) return null;
  const tone = toneOf(person.role);
  const actions = summary?.activeActionsCount || 0;
  const checks = summary?.openChecks || 0;
  const late = summary?.overdueCount || 0;
  return (
    <div
      className={`${width} rounded-xl border p-2.5 text-left shadow-sm ${tone.card} ${shared ? 'border-dashed' : ''} ${isActiveActor ? 'ring-2 ring-teal-500 ring-offset-1' : ''}`}
    >
      <div className="flex items-start gap-2">
        <span aria-hidden="true" className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${tone.avatar}`}>{initials(person.name)}</span>
        <div className="min-w-0">
          <div className="truncate text-xs font-extrabold leading-snug" title={person.name}>
            {person.name}
            {isActiveActor && <span className="ml-1 rounded bg-teal-500 px-1 text-[9px] font-bold uppercase text-white">Anda</span>}
          </div>
          <div className={`line-clamp-2 text-[10px] leading-snug ${tone.sub}`} title={person.title || person.role}>{person.title || person.role}</div>
        </div>
      </div>
      {shared && <div className={`mt-1 text-[10px] italic ${tone.sub}`}>{shared}</div>}
      <button
        type="button"
        onClick={() => onSelectPicChecklist(person.id)}
        className={`mt-1.5 block w-full border-t border-black/10 pt-1.5 text-left text-[10px] font-semibold hover:underline ${tone.link}`}
        title="Buka tugas & checklist orang ini"
      >
        {actions} action · {checks} checklist{late > 0 && <span className="ml-1 font-bold text-rose-600">· {late} terlambat</span>}
      </button>
    </div>
  );
}

const REGION_ORDER = ['SUMBAGUT', 'SUMBAGTENG', 'SUMBAGSEL', 'LAINNYA'];

function detectRegion(user) {
  const hay = `${user.site || ''} ${user.title || ''}`.toUpperCase();
  return REGION_ORDER.find((r) => r !== 'LAINNYA' && hay.includes(r)) || 'LAINNYA';
}
export default function OrgSetupView({
  state,
  actor,
  today,
  onSelectPicChecklist,
  onOpenAccountMgmt,
}) {
  const summaries = computePicSummary(state, today);
  const sumMap = new Map(summaries.map((s) => [s.user.id, s]));

  // The chart follows the reporting lines (atasan langsung), so a new Koordinator automatically gets a column.
  const activeOperational = state.users.filter((u) => u.isActive !== false && u.role !== 'Admin');
  const activeIds = new Set(activeOperational.map((u) => u.id));
  const managersOf = (u) => managerIdsOf(u, state.users).filter((id) => activeIds.has(id));
  const roots = activeOperational.filter((u) => managersOf(u).length === 0 && ['OM', 'Management'].includes(u.role));
  const orphans = activeOperational.filter((u) => managersOf(u).length === 0 && !['OM', 'Management'].includes(u.role));
  const nameOf = (id) => state.users.find((u) => u.id === id)?.name || id;

  const node = (person, extra = {}) => (
    <OrgNode person={person} summary={sumMap.get(person.id)} isActiveActor={actor.id === person.id} onSelectPicChecklist={onSelectPicChecklist} {...extra} />
  );

  // Anggota satu tim: yang khusus tim ini dulu (urut region), lalu yang juga melapor ke atasan lain.
  const sortedMembers = (manager) =>
    directReports(state.users, manager)
      .map((m) => ({ m, others: managersOf(m).filter((id) => id !== manager.id) }))
      .sort((a, b) => (a.others.length > 0) - (b.others.length > 0) || REGION_ORDER.indexOf(detectRegion(a.m)) - REGION_ORDER.indexOf(detectRegion(b.m)) || a.m.name.localeCompare(b.m.name));

  /** Cabang menurun untuk tingkat 3 ke bawah, supaya bagan tidak melebar. */
  const renderBranch = (manager) => {
    const members = sortedMembers(manager);
    if (!members.length) return null;
    return (
      <div className="org-branch">
        {members.map(({ m, others }) => (
          <div key={m.id}>
            {node(m, { shared: others.length ? `Juga melapor ke ${others.map(nameOf).join(' & ')}` : '' })}
            {renderBranch(m)}
          </div>
        ))}
      </div>
    );
  };

  const legend = [
    ['bg-slate-900', 'Operation Manager'],
    ['bg-teal-600', 'Koordinator'],
    ['bg-violet-600', 'Staf langsung OM'],
    ['bg-sky-600', 'Team Leader'],
    ['bg-amber-500', 'Admin Support'],
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-teal-700">Telkomsel Segment 3 × Infomedia · Area 1</span>
          <h1 className="mt-0.5 flex items-center gap-2 text-2xl font-bold text-slate-900">
            <Network className="h-6 w-6 text-teal-600" />
            Struktur Tim Area 1 ({activeOperational.length} personel aktif)
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-600">
            Bagan mengikuti atasan langsung di Manajemen Akun, jadi otomatis berubah saat ada mutasi atau anggota baru. Klik angka action di kartu untuk membuka tugas orang itu.
          </p>
        </div>
        {actor?.role === 'Admin' && onOpenAccountMgmt && (
          <button type="button" onClick={onOpenAccountMgmt} className="inline-flex items-center gap-1.5 self-start rounded-xl bg-rose-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-rose-700 sm:self-auto">
            <Shield className="h-4 w-4" />
            Kelola Akun &amp; Struktur Tim
          </button>
        )}
      </div>

      <section aria-label="Bagan struktur tim" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-600">
          {legend.map(([cls, label]) => (
            <span key={label} className="inline-flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-full ${cls}`} />{label}</span>
          ))}
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-4 rounded border border-dashed border-slate-500" />Melapor ke 2 atasan</span>
        </div>

        <div className="overflow-x-auto pb-2">
          {roots.map((root) => {
            const children = directReports(state.users, root)
              .slice()
              .sort((a, b) => directReports(state.users, b).length - directReports(state.users, a).length || a.name.localeCompare(b.name));
            return (
              <div key={root.id} className="org-tree mx-auto w-max min-w-full py-2">
                <ul>
                  <li>
                    {node(root, { width: 'w-60' })}
                    {children.length > 0 && (
                      <ul>
                        {children.map((child) => {
                          const team = directReports(state.users, child).length;
                          return (
                            <li key={child.id}>
                              {team > 0 && <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-teal-800">Tim {child.name} · {team} orang</div>}
                              {node(child)}
                              {renderBranch(child)}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                </ul>
              </div>
            );
          })}
        </div>

        {orphans.length > 0 && (
          <div className="mt-4 space-y-2.5 border-t border-slate-200 pt-4">
            <div className="text-xs font-bold text-amber-800">Belum punya atasan ({orphans.length}) — atur di Manajemen Akun</div>
            <div className="flex flex-wrap gap-3">{orphans.map((u) => <div key={u.id}>{node(u)}</div>)}</div>
          </div>
        )}
      </section>

      <AccessPanel users={state.users} isAdmin={actor?.role === 'Admin'} onOpenAccountMgmt={onOpenAccountMgmt} />
    </div>
  );
}
