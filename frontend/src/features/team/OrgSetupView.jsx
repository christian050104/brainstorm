import React from 'react';
import { Network, Shield } from 'lucide-react';
import { computePicSummary } from '@/lib/domain/opsEngine';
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

  // Only show active operational members in the Organization Chart (Admin manages behind the scenes)
  const activeOperational = state.users.filter((u) => u.isActive !== false && u.role !== 'Admin');
  const placedIds = new Set();

  const takeMatching = (predicate) => {
    const matched = activeOperational.filter((u) => !placedIds.has(u.id) && predicate(u));
    matched.forEach((u) => placedIds.add(u.id));
    return matched;
  };

  // 1. Top of the structure: the Operation Manager (the system's scope ends at the OM).
  const managementSpine = [
    ...takeMatching((u) => u.role === 'Management'),
    ...takeMatching((u) => u.role === 'OM'),
  ];

  // 2. Functional Analyst, Expert & IT Support
  const specialistSupport = takeMatching((u) => ['Analyst', 'Expert', 'IT'].includes(u.role));

  // 3. Koordinator Area 1 & Admin Support
  const hhCoordinators = takeMatching(
    (u) =>
      u.role === 'SPV' &&
      (`${u.title || ''} ${u.channel || ''}`.toLowerCase().includes('hh') ||
        `${u.channel || ''}`.toLowerCase().includes('ctb'))
  );
  const mobileCoordinators = takeMatching(
    (u) =>
      u.role === 'SPV' &&
      (`${u.title || ''} ${u.channel || ''}`.toLowerCase().includes('mobile') ||
        `${u.channel || ''}`.toLowerCase().includes('visitor'))
  );
  const otherCoordinators = takeMatching((u) => u.role === 'SPV');
  const allHhCoords = [...hhCoordinators, ...otherCoordinators];

  const adminSupports = takeMatching((u) => u.role === 'Support');

  // 4. Stream Leaders & Frontliners (CTB Household, OBC Dunning, Mobile Visitor)
  const ctbMembers = takeMatching((u) => `${u.channel || ''} ${u.site || ''}`.toLowerCase().includes('ctb'));
  const obcMembers = takeMatching((u) => `${u.channel || ''} ${u.site || ''}`.toLowerCase().includes('obc'));
  const visitorMembers = takeMatching((u) => {
    const hay = `${u.channel || ''} ${u.site || ''} ${u.title || ''}`.toLowerCase();
    return hay.includes('visitor') || hay.includes('mobile');
  });

  // 5. Any newly added custom units/channels
  const extraMembers = activeOperational.filter((u) => !placedIds.has(u.id));

  const renderPerson = (person, accent = 'slate') => (
    <OrgNode
      key={person.id}
      person={person}
      summary={sumMap.get(person.id)}
      isActiveActor={actor.id === person.id}
      onSelectPicChecklist={onSelectPicChecklist}
      accent={accent}
    />
  );

  const renderRegionalColumns = (members) => {
    const regions = ['SUMBAGUT', 'SUMBAGTENG', 'SUMBAGSEL'];
    const leftovers = members.filter((m) => !regions.includes(detectRegion(m)));
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {regions.map((reg) => {
            const regMembers = members.filter((m) => detectRegion(m) === reg);
            return (
              <div key={reg} className="space-y-1.5">
                <div className="rounded bg-orange-500 px-2 py-0.5 text-center text-[10px] font-extrabold text-white">
                  {reg}
                </div>
                {regMembers.length > 0 ? (
                  regMembers.map((m) => renderPerson(m))
                ) : (
                  <div className="rounded-lg border border-dashed border-slate-300 bg-white/60 p-2.5 text-center text-[10px] text-slate-400">
                    Kosong
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {leftovers.length > 0 && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 pt-1">
            {leftovers.map((m) => renderPerson(m))}
          </div>
        )}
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

      {/* Main Dynamic Org Chart */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-center">
          {/* Center Spine: Operation Manager */}
          <div className="lg:col-span-7 space-y-2.5 max-w-md mx-auto w-full">
            <div className="text-[11px] font-bold uppercase tracking-wider text-center text-slate-400">
              Operation Management
            </div>
            {managementSpine.map((person, idx) => (
              <React.Fragment key={person.id}>
                {idx > 0 && (
                  <div className="flex justify-center">
                    <div className="h-3.5 w-0.5 bg-slate-300" />
                  </div>
                )}
                {renderPerson(person, 'dark')}
              </React.Fragment>
            ))}
          </div>

          {/* Right Dashed Support Column: Analyst, Expert & IT Support */}
          <div className="lg:col-span-5 rounded-xl border-2 border-dashed border-violet-200 bg-violet-50/30 p-4 space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-violet-800">
              Functional Analyst, Expert &amp; IT Support
            </div>
            {specialistSupport.map((person) =>
              renderPerson(person, person.role === 'Analyst' ? 'violet' : 'slate')
            )}
          </div>
        </div>

        <hr className="border-slate-200" />

        {/* Middle Tier: Koordinator HH Area 1 | Admin Support Medan | Koordinator Mobile Area 1 */}
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-center text-slate-400 mb-3">
            Koordinator Area 1 &amp; Admin Support
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 items-start">
            <div className="space-y-2">
              <div className="text-xs font-bold text-teal-800">Lini Household (HH)</div>
              {allHhCoords.map((p) => renderPerson(p, 'teal'))}
            </div>

            <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50/40 p-3 space-y-2">
              <div className="text-xs font-bold text-amber-900 text-center">Admin Support</div>
              {adminSupports.map((p) => renderPerson(p, 'amber'))}
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-teal-800">Lini Mobile</div>
              {mobileCoordinators.map((p) => renderPerson(p, 'teal'))}
            </div>
          </div>
        </div>

        <hr className="border-slate-200" />

        {/* Bottom Tier: 3 Operational Streams */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Stream 1: CTB Household */}
          <div className="xl:col-span-5 rounded-xl border border-rose-200 bg-gradient-to-b from-rose-50/60 to-violet-50/30 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-gradient-to-r from-rose-500 to-violet-600 px-3 py-1 text-xs font-bold text-white">
                CTB Household
              </span>
              <span className="text-[11px] font-semibold text-slate-600">
                Koord: {allHhCoords[0]?.name || '—'}
              </span>
            </div>
            {renderRegionalColumns(ctbMembers)}
          </div>

          {/* Stream 2: OBC Dunning */}
          <div className="xl:col-span-2 rounded-xl border border-indigo-200 bg-gradient-to-b from-indigo-50/70 to-white p-4 space-y-3 flex flex-col justify-between">
            <div className="space-y-2.5">
              <div className="text-center">
                <span className="inline-block rounded-full bg-gradient-to-r from-rose-500 to-indigo-600 px-3 py-1 text-xs font-bold text-white">
                  OBC Dunning
                </span>
              </div>
              <div className="rounded bg-orange-500 px-2 py-0.5 text-center text-[10px] font-extrabold text-white">
                AREA 1 · MEDAN
              </div>
              {obcMembers.map((p) => renderPerson(p))}
            </div>
            <div className="flex flex-wrap justify-center gap-1 pt-1">
              <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                OBC Mobile (Mdn)
              </span>
              <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                OBC HH (Mdn)
              </span>
            </div>
          </div>

          {/* Stream 3: Mobile Visitor */}
          <div className="xl:col-span-5 rounded-xl border border-purple-200 bg-gradient-to-b from-rose-50/60 to-purple-50/30 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-gradient-to-r from-rose-500 to-purple-600 px-3 py-1 text-xs font-bold text-white">
                Mobile Visitor
              </span>
              <span className="text-[11px] font-semibold text-slate-600">
                Koord: {mobileCoordinators[0]?.name || '—'}
              </span>
            </div>
            {renderRegionalColumns(visitorMembers)}
          </div>
        </div>

        {/* Extra / New Team Units */}
        {extraMembers.length > 0 && (
          <div className="pt-4 border-t border-slate-200 space-y-2.5">
            <div className="text-xs font-bold text-slate-700">Unit &amp; Anggota Tim Tambahan</div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {extraMembers.map((u) => renderPerson(u))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
