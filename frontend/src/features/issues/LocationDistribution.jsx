'use client';

import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { computeIssuePriority } from '@/lib/domain/opsEngine';

const PREVIEW_COUNT = 6;
const SORTS = {
  active: { label: 'Aktif terbanyak', compare: (a, b) => b.active - a.active || b.total - a.total || a.location.localeCompare(b.location) },
  p1: { label: 'P1 terbanyak', compare: (a, b) => b.p1 - a.p1 || b.active - a.active || a.location.localeCompare(b.location) },
  name: { label: 'Nama A–Z', compare: (a, b) => a.location.localeCompare(b.location) },
};

export function summarizeLocations(issues) {
  const rows = new Map();
  for (const issue of issues) {
    const row = rows.get(issue.location) || { location: issue.location, total: 0, active: 0, closed: 0, p1: 0 };
    row.total += 1;
    if (issue.status === 'closed') row.closed += 1;
    else {
      row.active += 1;
      if (computeIssuePriority(issue) === 'P1') row.p1 += 1;
    }
    rows.set(issue.location, row);
  }
  return [...rows.values()];
}

/**
 * Compact, searchable location list. Shows the busiest sites first and keeps the card short:
 * only the top rows until "Tampilkan semua", which then scrolls inside the card instead of the page.
 */
export default function LocationDistribution({ issues, groupProps }) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('active');
  const [expanded, setExpanded] = useState(false);

  const all = useMemo(() => summarizeLocations(issues), [issues]);
  const maxTotal = Math.max(1, ...all.map((row) => row.total));
  const needle = query.trim().toLowerCase();
  const matching = useMemo(
    () => all.filter((row) => !needle || row.location.toLowerCase().includes(needle)).sort(SORTS[sort].compare),
    [all, needle, sort],
  );
  const showAll = expanded || Boolean(needle);
  const visible = showAll ? matching : matching.slice(0, PREVIEW_COUNT);
  const hidden = matching.length - visible.length;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Sebaran per Lokasi / Site Operasional</h2>
          <p className="mt-1 text-xs text-slate-500">{all.length} lokasi · klik baris untuk melihat issue-nya.</p>
        </div>
        <select
          aria-label="Urutkan lokasi"
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-700"
        >
          {Object.entries(SORTS).map(([key, s]) => <option key={key} value={key}>{s.label}</option>)}
        </select>
      </div>

      {all.length > PREVIEW_COUNT && (
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            aria-label="Cari lokasi"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari lokasi / site…"
            className="h-8 w-full rounded-lg border border-slate-300 pl-8 pr-8 text-xs focus:border-teal-600 focus:outline-none"
          />
          {query && (
            <button type="button" aria-label="Hapus pencarian lokasi" onClick={() => setQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      <div className="mt-3 flex items-center gap-3 text-[10px] text-slate-500" aria-hidden="true">
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-rose-500" /> P1 aktif</span>
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-teal-500" /> Aktif lainnya</span>
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-slate-300" /> Closed</span>
      </div>

      {matching.length === 0 ? (
        <p className="py-4 text-xs text-slate-500">{all.length === 0 ? 'Tidak ada lokasi sesuai filter.' : `Tidak ada lokasi yang cocok dengan "${query.trim()}".`}</p>
      ) : (
        <ul className={`mt-2 space-y-1 ${showAll ? 'max-h-[22rem] overflow-y-auto overscroll-contain pr-1' : ''}`} aria-label="Daftar lokasi">
          {visible.map((row) => {
            const pct = (n) => `${(n / maxTotal) * 100}%`;
            return (
              <li key={row.location}>
                <button
                  {...groupProps('location', row.location, row.location, 'Lokasi / Site', row.total)}
                  title={`${row.location} — P1 aktif: ${row.p1} · Belum Closed: ${row.active} · Closed: ${row.closed}`}
                  className="grid w-full grid-cols-[minmax(0,1fr)_5.5rem_auto] items-center gap-3 rounded-lg border border-transparent px-2.5 py-2 text-left hover:border-teal-500 hover:bg-teal-50 aria-expanded:border-teal-500 aria-expanded:bg-teal-50"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold text-slate-700">{row.location}</span>
                    <span className="block text-[10px] text-slate-500">
                      {row.p1 > 0 && <span className="font-bold text-rose-700">P1 {row.p1} · </span>}
                      {row.active} aktif · {row.closed} closed
                    </span>
                  </span>
                  <span className="flex h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                    <span className="h-full bg-rose-500" style={{ width: pct(row.p1) }} />
                    <span className="h-full bg-teal-500" style={{ width: pct(row.active - row.p1) }} />
                    <span className="h-full bg-slate-300" style={{ width: pct(row.closed) }} />
                  </span>
                  <span className="shrink-0 text-xs font-bold text-teal-700">{row.total} &rarr;</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {!needle && matching.length > PREVIEW_COUNT && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="mt-2 w-full rounded-lg border border-dashed border-slate-300 py-1.5 text-xs font-semibold text-teal-700 hover:border-teal-500 hover:bg-teal-50"
        >
          {expanded ? 'Ringkas ke 6 teratas' : `Tampilkan semua (${matching.length}) · ${hidden} lainnya`}
        </button>
      )}
    </section>
  );
}
