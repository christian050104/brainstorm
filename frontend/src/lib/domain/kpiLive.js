/** Helper murni untuk data operasional live (snapshot KPI dari PraNPC, Mobile, C3MR). */

export function scopeLabel(scope) {
  if (!scope || scope === 'area') return 'Seluruh area';
  const [kind, ...rest] = scope.split(':');
  return `${kind === 'region' ? 'Region' : 'Branch'} ${rest.join(':')}`;
}

/** Daftar cakupan untuk satu KPI: area dulu, lalu region, lalu branch (urut nama). */
export function scopeOptions(kpi, key) {
  const scopes = Object.keys(kpi?.values?.[key] || {});
  const order = (s) => (s === 'area' ? 0 : s.startsWith('region:') ? 1 : 2);
  return scopes.sort((a, b) => order(a) - order(b) || a.localeCompare(b));
}

export function findKpi(kpi, key) {
  return kpi?.catalog?.find((k) => k.key === key) || null;
}

export function kpiValue(kpi, key, scope = 'area') {
  return kpi?.values?.[key]?.[scope || 'area'] || null;
}

export function formatKpiNumber(value, unit) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—';
  const n = Number(value);
  // 2 desimal untuk persen, sama dengan dashboard PraNPC/Mobile resmi (8,36%, bukan 8,4%).
  const digits = unit === '%' ? 2 : unit === 'Rp juta' ? 1 : 0;
  const text = n.toLocaleString('id-ID', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  if (unit === '%') return `${text}%`;
  if (unit === 'Rp juta') return `Rp ${text} jt`;
  return `${text} ${unit || ''}`.trim();
}

/** "16 Des 14:05" dalam zona waktu browser. */
export function formatPulledAt(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/** Menit sejak penarikan berhasil terakhir. */
export function minutesSince(iso, now = Date.now()) {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? null : Math.max(0, Math.round((now - t) / 60000));
}

/** Perubahan dibanding titik riwayat sebelumnya: { delta, good } (good = sesuai arah KPI). */
export function trendOf(history, direction) {
  if (!history || history.length < 2) return null;
  const last = history[history.length - 1]?.value;
  const prev = history[history.length - 2]?.value;
  if (!Number.isFinite(last) || !Number.isFinite(prev)) return null;
  const delta = Math.round((last - prev) * 100) / 100;
  if (delta === 0) return { delta, good: null };
  return { delta, good: direction === 'down' ? delta < 0 : delta > 0 };
}

/** Posisi angka live terhadap target issue. */
const isNum = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));

export function liveVsTarget(issue, value) {
  // Target kosong (null) jangan dianggap 0: issue tanpa target angka tidak punya status tercapai/belum.
  if (!isNum(value) || !isNum(issue?.target) || !issue?.direction) return null;
  const met = issue.direction === 'up' ? Number(value) >= Number(issue.target) : Number(value) <= Number(issue.target);
  return { met, gap: Math.round((Number(value) - Number(issue.target)) * 100) / 100 };
}

/** Selisih terhadap bulan lalu pada tanggal yang sama (pp): { prev, delta, good } atau null. */
export function vsPrevMonth(value, prevValue, direction) {
  if (!isNum(value) || !isNum(prevValue)) return null;
  const delta = Math.round((Number(value) - Number(prevValue)) * 100) / 100;
  return { prev: Number(prevValue), delta, good: delta === 0 ? null : direction === 'down' ? delta < 0 : delta > 0 };
}

/** "+0,61 pp" / "−0,61 pp" / "±0,00 pp". */
export function formatPp(delta) {
  const sign = delta > 0 ? '+' : delta < 0 ? '−' : '±';
  return `${sign}${Math.abs(delta).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} pp`;
}

/** "17 Nov" dari "2026-11-17". */
export function formatShortDate(isoDate) {
  if (!isoDate) return '';
  const d = new Date(`${String(isoDate).slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}
