import React, { useState } from 'react';
import { ArrowUpRight, Target, Zap } from 'lucide-react';
import {
  ACTION_QUADRANTS,
  ACTION_STATUS,
  EFFORT_LEVELS,
  IMPACT_LEVELS,
  classifyActionQuadrant,
  computeIssuePriority,
  findUser,
} from '../domain/opsEngine';
import { ActionStatusBadge, DueBadge, PriorityBadge, RoleBadge } from './Badge';

export default function ActionMatrixView({ state, today, onOpenIssue }) {
  const [picFilter, setPicFilter] = useState('');
  const [includeClosed, setIncludeClosed] = useState(false);

  const issueMap = new Map(state.issues.map((i) => [i.id, i]));

  const actions = state.actions.filter((a) => {
    const parent = issueMap.get(a.issue);
    if (!parent) return false;
    if (!includeClosed && (parent.status === 'closed' || a.status === 'done')) return false;
    if (picFilter && a.pic !== picFilter) return false;
    return true;
  });

  const quadrantList = ['quick_win', 'strategic', 'tactical', 'reconsider'];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
            Solusi Pain Point #2 · Pemetaan Prioritas &amp; Dampak Action
          </span>
          <h1 className="text-2xl font-bold text-slate-900 mt-0.5">
            Matriks Prioritas &amp; Estimasi Dampak Action Improvement
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-3xl">
            Memetakan seluruh rencana tindakan berdasarkan <strong>Besarnya Dampak Operasional</strong> vs{' '}
            <strong>Tingkat Usaha (Effort)</strong> supaya tim Collection yang ramping bisa mengeksekusi action paling
            berdampak lebih dulu.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 no-print">
          <select
            value={picFilter}
            onChange={(e) => setPicFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="">Semua PIC Action</option>
            {state.users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.role})
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includeClosed}
              onChange={(e) => setIncludeClosed(e.target.checked)}
              className="accent-teal-600"
            />
            Tampilkan Action Selesai
          </label>
        </div>
      </div>

      {/* 2x2 Quadrant Matrix */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {quadrantList.map((qKey) => {
          const qCfg = ACTION_QUADRANTS[qKey];
          const items = actions
            .filter((a) => classifyActionQuadrant(a).key === qKey)
            .sort((a, b) => a.due.localeCompare(b.due));

          const headerStyle =
            qKey === 'quick_win'
              ? 'border-emerald-300 bg-emerald-50/70'
              : qKey === 'strategic'
                ? 'border-indigo-300 bg-indigo-50/70'
                : qKey === 'tactical'
                  ? 'border-sky-200 bg-sky-50/60'
                  : 'border-slate-200 bg-slate-100/70';

          return (
            <section
              key={qKey}
              className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden flex flex-col"
            >
              <div className={`border-b p-4 ${headerStyle}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {qKey === 'quick_win' ? (
                      <Zap className="h-5 w-5 text-emerald-700" />
                    ) : (
                      <Target className="h-5 w-5 text-indigo-700" />
                    )}
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        Kuadran #{qCfg.order}: {qCfg.label}
                      </h2>
                      <p className="text-xs font-semibold text-slate-600">{qCfg.subtitle}</p>
                    </div>
                  </div>
                  <span className="rounded-full bg-white px-3 py-1 text-xs font-extrabold text-slate-900 border border-slate-200">
                    {items.length} Action
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-700">{qCfg.recommendation}</p>
              </div>

              <div className="p-4 space-y-3 flex-1">
                {items.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400">
                    Tidak ada action aktif pada kuadran ini.
                  </div>
                ) : (
                  items.map((act) => {
                    const parent = issueMap.get(act.issue);
                    const pic = findUser(state.users, act.pic);
                    const doneChecks = act.checklist.filter((c) => c.done).length;
                    const openChecks = act.checklist.length - doneChecks;
                    const pct = Math.round((doneChecks / act.checklist.length) * 100);

                    return (
                      <div
                        key={act.id}
                        className="rounded-lg border border-slate-200 p-3.5 hover:border-teal-400 transition space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] font-bold text-slate-500">{act.id}</span>
                            {parent && <PriorityBadge issue={computeIssuePriority(parent)} />}
                            <ActionStatusBadge status={act.status} />
                          </div>
                          <DueBadge dateStr={act.due} done={act.status === 'done'} today={today} />
                        </div>

                        <button
                          onClick={() => onOpenIssue(act.issue)}
                          className="text-left text-sm font-bold text-slate-900 hover:text-teal-700 hover:underline inline-flex items-center gap-1"
                        >
                          {act.title}
                          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        </button>

                        {parent && (
                          <div className="text-[11px] text-slate-500">
                            Issue Induk: <strong className="text-slate-700">{parent.id}</strong> — {parent.title} (
                            {parent.location})
                          </div>
                        )}

                        {act.expectedImpact && (
                          <div className="rounded bg-slate-50 border border-slate-200/80 px-2.5 py-1.5 text-xs text-slate-700">
                            <strong>Kontribusi Dampak:</strong> {act.expectedImpact}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                            {pic.name}
                            <RoleBadge role={pic.role} />
                          </span>
                          <span className="text-[11px] text-slate-600">
                            {IMPACT_LEVELS[act.impactLevel]?.label} · {EFFORT_LEVELS[act.effortLevel]?.label}
                          </span>
                        </div>

                        <div>
                          <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                            <span>
                              Checklist: <strong className="text-emerald-700">{doneChecks} close</strong> ·{' '}
                              <strong className="text-amber-700">{openChecks} belum</strong>
                            </span>
                            <span className="font-bold">{pct}%</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                            <div className="h-full bg-teal-600 rounded-full" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
