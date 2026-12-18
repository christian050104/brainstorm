// Helper murni untuk form "Catat & Petakan Issue": isian otomatis dari KPI live, lokasi terstruktur, dan tenggat periode.
import { formatKpiNumber, formatPp, scopeLabel, scopeOptions } from '@/lib/domain/kpiLive';

const isNum = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
const pad = (n) => String(n).padStart(2, '0');

/** Kanal yang biasanya menangani KPI dari sumber tertentu (PraNPC dikerjakan beberapa kanal, jadi tidak ditebak). */
export const SOURCE_DEFAULT_CHANNEL = { mobile: 'Mobile Visitor', c3mr: 'OBC Dunning (C3MR)' };

/** Pilihan tenggat cepat mengikuti periode sistem: PraNPC tutup tgl 5 bulan berikutnya, Mobile tutup akhir bulan. */
export function periodDueOptions(today) {
  const [y, m, d] = String(today).split('-').map(Number);
  if (!y || !m || !d) return [];
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const endOfMonth = `${y}-${pad(m)}-${pad(lastDay)}`;
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  const pranpcEnd = d <= 5 ? `${y}-${pad(m)}-05` : `${ny}-${pad(nm)}-05`;
  return [
    { label: 'Akhir periode PraNPC (tgl 5)', value: pranpcEnd },
    { label: 'Akhir bulan (Mobile/C3MR)', value: endOfMonth },
  ];
}

/** Region/branch dari cakupan KPI ("region:SUMBAGUT", "branch:MEDAN", "area"). */
export function locationFromScope(scope) {
  if (!scope || scope === 'area') return { region: 'AREA 1', branch: '' };
  const [kind, ...rest] = scope.split(':');
  const name = rest.join(':');
  return kind === 'region' ? { region: name, branch: '' } : { region: '', branch: name };
}

/** Cakupan KPI paling spesifik yang cocok dengan lokasi issue (branch → region → seluruh area). */
export function scopeForLocation(kpi, kpiKey, { region, branch } = {}) {
  const scopes = scopeOptions(kpi, kpiKey);
  if (branch && scopes.includes(`branch:${branch}`)) return `branch:${branch}`;
  if (region && scopes.includes(`region:${region}`)) return `region:${region}`;
  return 'area';
}

/** Daftar branch yang dikenal sistem (dari cakupan KPI live). */
export function knownBranches(kpi) {
  const set = new Set();
  Object.values(kpi?.values || {}).forEach((byScope) =>
    Object.keys(byScope || {}).forEach((s) => s.startsWith('branch:') && set.add(s.slice(7)))
  );
  return [...set].sort((a, b) => a.localeCompare(b));
}

const fmtDate = (iso) => (iso ? String(iso).replace('T', ' ').slice(0, 10) : '');

/** Kalimat bukti awal dari angka sistem: nilai sekarang, bulan lalu di tanggal yang sama, dan target resmi. */
export function kpiEvidenceText(linked, scope, live, source) {
  if (!linked || !live || !isNum(live.value)) return '';
  const unit = linked.unit;
  const parts = [`${linked.label} ${scopeLabel(scope)} saat ini ${formatKpiNumber(live.value, unit)}`];
  const when = [live.period && `periode ${live.period}`, source?.dataAsOf && `data s/d ${fmtDate(source.dataAsOf)}`].filter(Boolean);
  if (when.length) parts[0] += ` (${when.join(', ')})`;
  if (isNum(live.prevValue)) {
    const cutoff = source?.prevCutoff ? ` s/d ${fmtDate(source.prevCutoff)}` : '';
    parts.push(`bulan lalu${cutoff} ${formatKpiNumber(live.prevValue, unit)}`);
  }
  if (isNum(live.targetValue)) {
    const gap = Number(live.value) - Number(live.targetValue);
    const behind = linked.direction === 'down' ? gap > 0 : gap < 0;
    const gapText = unit === '%' ? formatPp(gap) : formatKpiNumber(Math.abs(gap), unit);
    parts.push(`target resmi ${formatKpiNumber(live.targetValue, unit)} (${behind ? 'belum tercapai' : 'sudah tercapai'}, selisih ${gapText})`);
  }
  return `${parts.join('; ')}. Sumber: Momentum Ops Data Live (${source?.label || linked.source}).`;
}

/** Usulan syarat close dari KPI + target. */
export function kpiCloseCriteria(linked, scope, target, direction) {
  if (!linked || !isNum(target)) return '';
  const op = (direction || linked.direction) === 'down' ? '≤' : '≥';
  return `${linked.label} ${scopeLabel(scope)} ${op} ${formatKpiNumber(target, linked.unit)} pada data sistem (Momentum Ops Data Live), dicatat lewat evaluasi berkala.`;
}
