import React from 'react';
import { Network, UserCheck } from 'lucide-react';
import { computePicSummary } from '../domain/opsEngine';

function OrgNode({ person, summary, isActiveActor, onSelectActor, onSelectPicChecklist, accent = 'slate' }) {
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

        {!isActiveActor && (
          <button
            type="button"
            onClick={() => onSelectActor(person.id)}
            className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-bold transition ${
              accent === 'dark'
                ? 'bg-slate-800 text-slate-200 hover:bg-teal-600 hover:text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-teal-600 hover:text-white'
            }`}
          >
            <UserCheck className="h-2.5 w-2.5" /> Jadikan Peran Aktif
          </button>
        )}
      </div>
    </div>
  );
}

export default function OrgSetupView({
  state,
  actor,
  today,
  onSelectActor,
  onSelectPicChecklist,
}) {
  const summaries = computePicSummary(state, today);
  const sumMap = new Map(summaries.map((s) => [s.user.id, s]));
  const byId = (id) => state.users.find((u) => u.id === id);

  const customUsers = state.users.filter(
    (u) =>
      ![
        'mgmt-astri',
        'mgmt-firdaus',
        'om-jolly',
        'analyst-jhon',
        'expert-tri',
        'it-wawan',
        'koord-harry',
        'koord-azhrina',
        'admin-rahmat',
        'admin-ismail',
        'leader-antra',
        'leader-ridho',
        'leader-ricky',
        'leader-apul',
        'leader-hamzah',
        'leader-arif',
        'leader-chea',
      ].includes(u.id)
  );

  const renderNode = (id, accent = 'slate') => {
    const person = byId(id);
    if (!person) return null;
    return (
      <OrgNode
        key={person.id}
        person={person}
        summary={sumMap.get(person.id)}
        isActiveActor={actor.id === person.id}
        onSelectActor={onSelectActor}
        onSelectPicChecklist={onSelectPicChecklist}
        accent={accent}
      />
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
            Organization Setup &amp; Pemilih Peran Aktif
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-3xl">
            Struktur organisasi resmi operasional Area 1 (dengan <strong>Jhon</strong> sebagai <strong>Analyst</strong>).
            Klik <strong>Jadikan Peran Aktif</strong> pada kartu anggota tim untuk bekerja sesuai
            wewenang jabatan tersebut, atau klik jumlah checklist untuk memantau tugasnya.
          </p>
        </div>

        <div className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs">
          <div className="text-[10px] font-bold uppercase text-teal-700">Peran Aktif Saat Ini</div>
          <div className="font-extrabold text-slate-900 text-sm">{actor.name}</div>
          <div className="text-teal-800 font-medium">{actor.title || actor.role}</div>
        </div>
      </div>

      {/* Top Tier: Management + Operation Manager + Specialist Support (Jhon, Tri, Wawan) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-center">
          {/* Center Spine: VP -> Manager Segment 3 -> Operation Manager */}
          <div className="lg:col-span-7 space-y-3 max-w-md mx-auto w-full">
            <div className="text-[11px] font-bold uppercase tracking-wider text-center text-slate-400">
              Steering &amp; Operation Management
            </div>
            {renderNode('mgmt-astri', 'dark')}
            <div className="flex justify-center">
              <div className="h-4 w-0.5 bg-slate-300" />
            </div>
            {renderNode('mgmt-firdaus', 'dark')}
            <div className="flex justify-center">
              <div className="h-4 w-0.5 bg-slate-300" />
            </div>
            {renderNode('om-jolly', 'dark')}
          </div>

          {/* Right Dashed Support Column: Jhon (Analyst), Tri (OBC Expert), Wawan (IT Development) */}
          <div className="lg:col-span-5 rounded-xl border-2 border-dashed border-violet-200 bg-violet-50/30 p-4 space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-violet-800">
              Functional Analyst, Expert &amp; IT Support
            </div>
            {renderNode('analyst-jhon', 'violet')}
            {renderNode('expert-tri', 'slate')}
            {renderNode('it-wawan', 'slate')}
          </div>
        </div>

        <hr className="border-slate-200" />

        {/* Middle Tier: Koordinator HH Area 1 | Admin Support Medan | Koordinator Mobile Area 1 */}
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-center text-slate-400 mb-3">
            Koordinator Area 1 &amp; Admin Support Medan
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 items-start">
            <div className="space-y-2">
              <div className="text-xs font-bold text-teal-800">Lini Household (HH)</div>
              {renderNode('koord-harry', 'teal')}
            </div>

            <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50/40 p-3 space-y-2">
              <div className="text-xs font-bold text-amber-900 text-center">Admin Support Medan</div>
              {renderNode('admin-rahmat', 'amber')}
              {renderNode('admin-ismail', 'amber')}
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold text-teal-800">Lini Mobile</div>
              {renderNode('koord-azhrina', 'teal')}
            </div>
          </div>
        </div>

        <hr className="border-slate-200" />

        {/* Bottom Tier: 3 Operational Streams (CTB Household, OBC Dunning, Mobile Visitor) */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Stream 1: CTB Household (Sumbagut, Sumbagteng, Sumbagsel) */}
          <div className="xl:col-span-5 rounded-xl border border-rose-200 bg-gradient-to-b from-rose-50/60 to-violet-50/30 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-gradient-to-r from-rose-500 to-violet-600 px-3 py-1 text-xs font-bold text-white">
                CTB Household
              </span>
              <span className="text-[11px] font-semibold text-slate-600">Koord: Harry Kurniawan R</span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="space-y-1.5">
                <div className="rounded bg-orange-500 px-2 py-0.5 text-center text-[10px] font-extrabold text-white">
                  SUMBAGUT
                </div>
                {renderNode('leader-antra')}
              </div>
              <div className="space-y-1.5">
                <div className="rounded bg-orange-500 px-2 py-0.5 text-center text-[10px] font-extrabold text-white">
                  SUMBAGTENG
                </div>
                {renderNode('leader-ridho')}
              </div>
              <div className="space-y-1.5">
                <div className="rounded bg-orange-500 px-2 py-0.5 text-center text-[10px] font-extrabold text-white">
                  SUMBAGSEL
                </div>
                {renderNode('leader-ricky')}
              </div>
            </div>
          </div>

          {/* Stream 2: OBC Dunning (Area 1 - Medan) */}
          <div className="xl:col-span-2 rounded-xl border border-indigo-200 bg-gradient-to-b from-indigo-50/70 to-white p-4 space-y-3 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="text-center">
                <span className="inline-block rounded-full bg-gradient-to-r from-rose-500 to-indigo-600 px-3 py-1 text-xs font-bold text-white">
                  OBC Dunning
                </span>
              </div>
              <div className="rounded bg-orange-500 px-2 py-0.5 text-center text-[10px] font-extrabold text-white">
                AREA 1 · MEDAN
              </div>
              {renderNode('leader-apul')}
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

          {/* Stream 3: Mobile Visitor (Sumbagut, Sumbagteng, Sumbagsel) */}
          <div className="xl:col-span-5 rounded-xl border border-purple-200 bg-gradient-to-b from-rose-50/60 to-purple-50/30 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-gradient-to-r from-rose-500 to-purple-600 px-3 py-1 text-xs font-bold text-white">
                Mobile Visitor
              </span>
              <span className="text-[11px] font-semibold text-slate-600">Koord: Azhrina N</span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="space-y-1.5">
                <div className="rounded bg-orange-500 px-2 py-0.5 text-center text-[10px] font-extrabold text-white">
                  SUMBAGUT
                </div>
                {renderNode('leader-hamzah')}
              </div>
              <div className="space-y-1.5">
                <div className="rounded bg-orange-500 px-2 py-0.5 text-center text-[10px] font-extrabold text-white">
                  SUMBAGTENG
                </div>
                {renderNode('leader-arif')}
              </div>
              <div className="space-y-1.5">
                <div className="rounded bg-orange-500 px-2 py-0.5 text-center text-[10px] font-extrabold text-white">
                  SUMBAGSEL
                </div>
                {renderNode('leader-chea')}
              </div>
            </div>
          </div>
        </div>

        {/* Custom Added Team Members (if any) */}
        {customUsers.length > 0 && (
          <div className="pt-4 border-t border-slate-200 space-y-2.5">
            <div className="text-xs font-bold text-slate-700">Anggota Tim Tambahan</div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {customUsers.map((u) => (
                <OrgNode
                  key={u.id}
                  person={u}
                  summary={sumMap.get(u.id)}
                  isActiveActor={actor.id === u.id}
                  onSelectActor={onSelectActor}
                  onSelectPicChecklist={onSelectPicChecklist}
                />
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
