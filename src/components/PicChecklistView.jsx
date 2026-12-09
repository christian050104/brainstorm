import React, { useState } from 'react';
import {
  AlertCircle,
  BellRing,
  CheckSquare,
  Clock,
  Edit3,
  Plus,
  Square,
  UserCheck,
} from 'lucide-react';
import {
  canEditAction,
  computePicSummary,
  findUser,
  formatDateTimeID,
} from '../domain/opsEngine';
import {
  ActionStatusBadge,
  DueBadge,
  IssueStatusBadge,
  PriorityBadge,
  QuadrantBadge,
  RoleBadge,
} from './Badge';

export default function PicChecklistView({
  state,
  actor,
  today,
  selectedPicId,
  onSelectPic,
  onOpenIssue,
  onEditAction,
  onToggleChecklist,
  onAddChecklistItem,
  onJumpAiReminder,
}) {
  const [statusTab, setStatusTab] = useState('all'); // 'all' | 'open' | 'closed' | 'attention'
  const [newCheckInputs, setNewCheckInputs] = useState({});

  const picSummaries = computePicSummary(state, today);
  const issueMap = new Map(state.issues.map((i) => [i.id, i]));

  const visibleActions = state.actions
    .filter((a) => {
      const parent = issueMap.get(a.issue);
      if (!parent) return false;
      if (selectedPicId && a.pic !== selectedPicId) return false;
      if (statusTab === 'open') return a.checklist.some((c) => !c.done) && parent.status !== 'closed';
      if (statusTab === 'closed') return a.checklist.some((c) => c.done);
      if (statusTab === 'attention') {
        return parent.status !== 'closed' && a.status !== 'done' && (a.due < today || a.status === 'blocked');
      }
      return true;
    })
    .sort((a, b) => a.due.localeCompare(b.due));

  const selectedPic = selectedPicId ? findUser(state.users, selectedPicId) : null;

  const handleQuickAdd = (e, actionId) => {
    e.preventDefault();
    const text = (newCheckInputs[actionId] || '').trim();
    if (!text) return;
    onAddChecklistItem(actionId, text);
    setNewCheckInputs((prev) => ({ ...prev, [actionId]: '' }));
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
            Akuntabilitas Perorangan · SPV, TL &amp; Agent
          </span>
          <h1 className="text-2xl font-bold text-slate-900 mt-0.5">
            Monitoring Progres &amp; Checklist per PIC
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-3xl">
            Memastikan setiap TL, SPV, dan Agent mengetahui secara transparan daftar checklist mereka — mana yang{' '}
            <strong>masih terbuka (belum selesai)</strong> dan mana yang <strong>sudah close</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            onClick={() => onSelectPic(actor.id)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
              selectedPicId === actor.id
                ? 'border-teal-600 bg-teal-600 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" /> Checklist Saya ({actor.name})
          </button>
          <button
            onClick={() => onSelectPic('')}
            className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
              !selectedPicId
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            Semua Tim
          </button>
        </div>
      </div>

      {/* PIC Scorecards Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {picSummaries.map((s) => {
          const isSelected = selectedPicId === s.user.id;
          return (
            <div
              key={s.user.id}
              onClick={() => onSelectPic(isSelected ? '' : s.user.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') onSelectPic(isSelected ? '' : s.user.id);
              }}
              className={`rounded-xl border p-4 text-left transition cursor-pointer ${
                isSelected
                  ? 'border-teal-600 bg-teal-50/40 ring-2 ring-teal-500/30'
                  : 'border-slate-200 bg-white hover:border-teal-300 shadow-2xs'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                    {s.user.name}
                  </div>
                  <div className="text-[11px] font-medium text-teal-800 mt-0.5">
                    {s.user.title || s.user.role}
                  </div>
                  <div className="text-[11px] text-slate-500">{s.user.site}</div>
                </div>
                <RoleBadge role={s.user.role} />
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-center">
                <div className="rounded-lg bg-amber-50 border border-amber-200/80 py-1.5 px-2">
                  <div className="text-base font-extrabold text-amber-900">{s.openChecks}</div>
                  <div className="text-[10px] font-semibold uppercase text-amber-800">Belum Close</div>
                </div>
                <div className="rounded-lg bg-emerald-50 border border-emerald-200/80 py-1.5 px-2">
                  <div className="text-base font-extrabold text-emerald-900">{s.closedChecks}</div>
                  <div className="text-[10px] font-semibold uppercase text-emerald-800">Sudah Close</div>
                </div>
              </div>

              <div className="mt-3">
                <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                  <span>{s.activeActionsCount} action aktif</span>
                  <span className="font-bold">{s.checkPct}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                  <div className="h-full bg-teal-600 rounded-full" style={{ width: `${s.checkPct}%` }} />
                </div>
              </div>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1 text-[11px]">
                {s.overdueCount > 0 ? (
                  <span className="font-bold text-rose-700">{s.overdueCount} Terlambat</span>
                ) : s.blockedCount > 0 ? (
                  <span className="font-bold text-amber-700">{s.blockedCount} Terhambat</span>
                ) : (
                  <span className="text-emerald-700 font-medium">Jadwal Aman</span>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onJumpAiReminder(s.user.id);
                  }}
                  className="inline-flex items-center gap-1 text-indigo-700 font-semibold hover:underline no-print"
                >
                  <BellRing className="h-3 w-3" /> Ingatkan
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Checklist Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          {selectedPic ? (
            <>
              Daftar Tugas &amp; Checklist: <span className="text-teal-700">{selectedPic.name}</span>
            </>
          ) : (
            'Daftar Tugas & Checklist Seluruh PIC'
          )}
        </div>

        <div className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs font-semibold gap-1 no-print">
          {[
            ['all', 'Semua Checklist'],
            ['open', 'Belum Close (Terbuka)'],
            ['closed', 'Sudah Close (Selesai)'],
            ['attention', 'Terlambat / Terhambat'],
          ].map(([key, label]) => (
            <button
              key={key}
              onClick={() => setStatusTab(key)}
              className={`rounded-md px-3 py-1.5 transition ${
                statusTab === key ? 'bg-slate-900 text-white shadow-2xs' : 'text-slate-600 hover:bg-slate-200/60'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Action & Checklist Cards */}
      {visibleActions.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          Tidak ada item checklist pada filter ini.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {visibleActions.map((act) => {
            const parent = issueMap.get(act.issue);
            const pic = findUser(state.users, act.pic);
            const locked = ['review', 'closed'].includes(parent.status);
            const editable = canEditAction(parent, act, actor) && !locked;

            const filteredChecks = act.checklist.filter((c) => {
              if (statusTab === 'open') return !c.done;
              if (statusTab === 'closed') return c.done;
              return true;
            });

            const doneCount = act.checklist.filter((c) => c.done).length;
            const openCount = act.checklist.length - doneCount;

            return (
              <div
                key={act.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between space-y-4"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[11px] font-bold text-slate-500">{act.id}</span>
                      <QuadrantBadge action={act} />
                      <ActionStatusBadge status={act.status} />
                    </div>
                    <DueBadge dateStr={act.due} done={act.status === 'done'} today={today} />
                  </div>

                  <h3 className="mt-2 text-base font-bold text-slate-900">{act.title}</h3>

                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    <span>Issue:</span>
                    <button
                      onClick={() => onOpenIssue(parent.id)}
                      className="font-bold text-teal-700 hover:underline text-left"
                    >
                      {parent.id} · {parent.title}
                    </button>
                    <PriorityBadge issue={parent} />
                    <IssueStatusBadge status={parent.status} />
                  </div>

                  <div className="mt-3 flex items-center justify-between rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2 text-xs">
                    <span className="font-semibold text-slate-800">
                      PIC: {pic.name} <span className="text-slate-500 font-normal">({pic.role})</span>
                    </span>
                    <span className="font-bold">
                      <span className="text-amber-700">{openCount} belum</span> ·{' '}
                      <span className="text-emerald-700">{doneCount} close</span>
                    </span>
                  </div>

                  {/* Individual Checklist Items */}
                  <ul className="mt-3 divide-y divide-slate-100">
                    {filteredChecks.map((chk) => (
                      <li key={chk.id} className="py-2 flex items-start justify-between gap-2">
                        <label className="flex items-start gap-2.5 text-xs cursor-pointer flex-1">
                          <input
                            type="checkbox"
                            checked={chk.done}
                            disabled={!editable}
                            onChange={(e) => onToggleChecklist(act.id, chk.id, e.target.checked)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-teal-600"
                          />
                          <span className={chk.done ? 'line-through text-slate-400' : 'text-slate-800 font-medium'}>
                            {chk.text}
                          </span>
                        </label>
                        {chk.done ? (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                            <CheckSquare className="h-3 w-3" /> CLOSE
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-700">
                            <Square className="h-3 w-3" /> BELUM
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>

                  {editable && (
                    <form
                      onSubmit={(e) => handleQuickAdd(e, act.id)}
                      className="mt-2.5 flex items-center gap-2 no-print"
                    >
                      <input
                        type="text"
                        value={newCheckInputs[act.id] || ''}
                        onChange={(e) => setNewCheckInputs((prev) => ({ ...prev, [act.id]: e.target.value }))}
                        placeholder="+ Tambah item checklist..."
                        className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:bg-white focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Plus className="h-3 w-3" /> Tambah
                      </button>
                    </form>
                  )}

                  {act.blocker && (
                    <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-900 flex items-start gap-2">
                      <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                      <div>
                        <strong>Kendala:</strong> {act.blocker}
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" /> Update: {formatDateTimeID(act.updatedAt)}
                  </span>
                  {editable ? (
                    <button
                      onClick={() => onEditAction(parent.id, act.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 no-print"
                    >
                      <Edit3 className="h-3 w-3" /> Update Status / Kendala
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-400">
                      {locked ? 'Terkunci saat verifikasi/close' : 'Mode lihat'}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
