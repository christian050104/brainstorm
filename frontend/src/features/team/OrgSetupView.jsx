import React from 'react';
import { Network, Shield } from 'lucide-react';
import { computePicSummary, directReports, managerIdsOf } from '@/lib/domain/opsEngine';
import AccessPanel from '@/features/team/AccessPanel';

function OrgNode({ person, summary, isActiveActor, onSelectPicChecklist, accent = 'slate' }) {
  if (!person) return null;

  const accentStyles = {
    dark: 'border-slate-700 bg-slate-900 text-white hover:border-teal-400',
    violet: 'border-violet-300 bg-violet-50/80 text-slate-900 hover:border-violet-500',
    teal: 'border-teal-300 bg-teal-50/70 text-slate-900 hover:border-teal-500',
    amber: 'border-amber-300 bg-amber-50/70 text-slate-900 hover:border-amber-500',
    slate: 'border-slate-200 bg-white text-slate-900 hover:border-teal-400',
  }[accent];

  const openChecks = summary?.openChecks || 0;
  const activeActions = summary?.activeActionsCount || 0;

  return (
    <div
      className={`rounded-xl border p-3 shadow-2xs transition relative ${accentStyles} ${
        isActiveActor ? 'ring-2 ring-teal-500' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-xs font-extrabold leading-snug">{person.name}</div>
          <div
            className={`text-[11px] leading-snug mt-0.5 ${
              accent === 'dark' ? 'text-slate-300' : 'text-slate-600'
            }`}
          >
            {person.title || person.role}
            {person.username && (
              <span className="ml-1.5 font-mono text-[10px] opacity-75">@{person.username}</span>
            )}
          </div>
        </div>
        {isActiveActor && (
          <span className="rounded-full bg-teal-500 px-2 py-0.5 text-[9px] font-bold uppercase text-white shrink-0">
            Aktif
          </span>
        )}
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-black/10 text-[10px]">
        <button
          type="button"
          onClick={() => onSelectPicChecklist(person.id)}
          className={`font-semibold hover:underline ${
            accent === 'dark' ? 'text-teal-300' : 'text-teal-700'
          }`}
        >
          {activeActions} action · {openChecks} checklist terbuka
        </button>

      </div>
    </div>
  );
}

function detectRegion(user) {
  const hay = `${user.site || ''} ${user.title || ''}`.toUpperCase();
  if (hay.includes('SUMBAGUT')) return 'SUMBAGUT';
  if (hay.includes('SUMBAGTENG')) return 'SUMBAGTENG';
  if (hay.includes('SUMBAGSEL')) return 'SUMBAGSEL';
  return 'LAINNYA';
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

  const renderPerson = (person, accent = 'slate', note = '') => (
    <div key={person.id}>
      <OrgNode
        person={person}
        summary={sumMap.get(person.id)}
        isActiveActor={actor.id === person.id}
        onSelectPicChecklist={onSelectPicChecklist}
        accent={accent}
      />
      {note && <div className="mt-0.5 px-1 text-[10px] text-slate-500">{note}</div>}
    </div>
  );

  /** Members of one team, grouped by region; deeper levels are nested under their manager. */
  const renderMembers = (manager, depth = 0) => {
    const members = directReports(state.users, manager);
    if (!members.length) return null;
    const groups = new Map();
    for (const m of members) {
      const reg = detectRegion(m);
      groups.set(reg, [...(groups.get(reg) || []), m]);
    }
    return (
      <div className={`space-y-2 ${depth ? 'ml-3 border-l-2 border-slate-200 pl-3' : ''}`}>
        {[...groups.entries()].map(([reg, list]) => (
          <div key={reg} className="space-y-1.5">
            {reg !== 'LAINNYA' && <div className="rounded bg-orange-500 px-2 py-0.5 text-[10px] font-extrabold text-white">{reg}</div>}
            {list.map((m) => {
              const others = managersOf(m).filter((id) => id !== manager.id);
              return (
                <div key={m.id} className="space-y-1.5">
                  {renderPerson(m, m.role === 'Support' ? 'amber' : 'slate', others.length ? `Juga melapor ke ${others.map(nameOf).join(' & ')}` : '')}
                  {renderMembers(m, depth + 1)}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
            Telkomsel Segment 3 × Infomedia · Area 1
          </span>
          <h1 className="text-2xl font-bold text-slate-900 mt-0.5 flex items-center gap-2">
            <Network className="h-6 w-6 text-teal-600" />
            Struktur Tim Area 1 ({activeOperational.length} personel aktif)
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-3xl">
            Bagan struktur organisasi aktif yang otomatis mengikuti perubahan jabatan, mutasi regional/channel, maupun
            penambahan/pengurangan tim oleh Admin. Klik jumlah action/checklist untuk membuka workspace tugas PIC.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {actor?.role === 'Admin' && onOpenAccountMgmt && (
            <button
              type="button"
              onClick={onOpenAccountMgmt}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-rose-700"
            >
              <Shield className="h-4 w-4" />
              Kelola Akun &amp; Struktur Tim
            </button>
          )}
          <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs">
            <div className="text-[10px] font-bold uppercase text-teal-700">
              Sesi Login Aktif
            </div>
            <div className="font-extrabold text-slate-900 text-sm">{actor.name}</div>
            <div className="text-teal-800 font-medium">{actor.title || actor.role}</div>
          </div>
        </div>
      </div>

      <AccessPanel users={state.users} isAdmin={actor?.role === 'Admin'} onOpenAccountMgmt={onOpenAccountMgmt} />

      {/* Org chart from reporting lines */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-6">
        {roots.map((root) => {
          const children = directReports(state.users, root);
          const leads = children.filter((c) => directReports(state.users, c).length > 0);
          const solos = children.filter((c) => directReports(state.users, c).length === 0);
          return (
            <div key={root.id} className="space-y-5">
              <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
                <div className="mx-auto w-full max-w-md space-y-2 lg:col-span-7">
                  <div className="text-center text-[11px] font-bold uppercase tracking-wider text-slate-400">{root.title || root.role}</div>
                  {renderPerson(root, 'dark')}
                </div>
                {solos.length > 0 && (
                  <div className="space-y-2.5 rounded-xl border-2 border-dashed border-violet-200 bg-violet-50/30 p-4 lg:col-span-5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-violet-800">Langsung di bawah {root.name} (tanpa bawahan)</div>
                    {solos.map((p) => renderPerson(p, p.role === 'Analyst' ? 'violet' : 'slate'))}
                  </div>
                )}
              </div>
              {leads.length > 0 && (
                <div className={`grid grid-cols-1 items-start gap-4 ${leads.length === 1 ? '' : leads.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-2 xl:grid-cols-3'}`}>
                  {leads.map((lead) => (
                    <div key={lead.id} className="space-y-2.5 rounded-xl border border-teal-200 bg-teal-50/30 p-4">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
                        <span className="font-bold uppercase tracking-wider text-teal-800">Tim {lead.name}</span>
                        <span>{directReports(state.users, lead).length} orang</span>
                      </div>
                      {renderPerson(lead, 'teal')}
                      {renderMembers(lead)}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {orphans.length > 0 && (
          <div className="space-y-2.5 border-t border-slate-200 pt-4">
            <div className="text-xs font-bold text-amber-800">Belum punya atasan ({orphans.length}) — atur di Manajemen Akun</div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-4">{orphans.map((u) => renderPerson(u, 'amber'))}</div>
          </div>
        )}
      </section>
    </div>
  );
}
