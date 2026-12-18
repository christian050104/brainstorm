import { formatKpiNumber, scopeLabel } from '@/lib/domain/kpiLive';
import { hasNumber } from '@/lib/domain/opsEngine';

export const DECISIONS = [
  { value: 'continue', label: 'Lanjutkan', help: 'Action berjalan sesuai jalur.' },
  { value: 'change', label: 'Revisi action', help: 'Dampak belum terasa. Setelah simpan, form action baru langsung terbuka.' },
  { value: 'request', label: 'Ajukan close', help: 'Checklist selesai & hasil tercapai.' },
];

/** Shortcut jadwal evaluasi berikutnya; ritme issue selalu ada di daftar. */
export function nextReviewOptions(cadence) {
  const days = [1, 7, 14];
  if (cadence && !days.includes(Number(cadence))) days.push(Number(cadence));
  return days.sort((a, b) => a - b).map((d) => ({ days: d, label: d === 1 ? 'Besok' : `+${d} hari`, isCadence: Number(cadence) === d }));
}

/** Arah perubahan dibanding evaluasi sebelumnya: 'better' | 'worse' | 'same' | null. */
export function trendVsLast(issue, actual, lastEval) {
  if (!hasNumber(actual) || !lastEval || !hasNumber(lastEval.actual)) return null;
  const diff = Number(actual) - Number(lastEval.actual);
  if (Math.abs(diff) < 1e-9) return { dir: 'same', diff: 0 };
  const improving = issue.direction === 'down' ? diff < 0 : diff > 0;
  return { dir: improving ? 'better' : 'worse', diff };
}

/**
 * Saran keputusan dari data yang sudah ada, supaya pengguna tinggal konfirmasi.
 * Syarat close terpenuhi → ajukan close; hasil memburuk → revisi; selain itu lanjutkan.
 */
export function suggestDecision({ closeReady, trend }) {
  if (closeReady) return 'request';
  if (trend?.dir === 'worse') return 'change';
  return 'continue';
}

/** Teks bukti otomatis bila pengguna tidak menulis sendiri. Kosong berarti pengguna wajib mengisi. */
export function autoEvidence({ fromKpi, kpiLabel, scope, period, fileCount }) {
  const parts = [];
  if (fromKpi) parts.push(`Data Live: ${kpiLabel} · ${scopeLabel(scope)}${period ? ` · periode ${period}` : ''}`);
  if (fileCount) parts.push(`${fileCount} lampiran bukti`);
  return parts.join('; ');
}

export function formatDiff(diff, unit) {
  const sign = diff > 0 ? '+' : diff < 0 ? '−' : '±';
  return `${sign}${formatKpiNumber(Math.abs(diff), unit)}`;
}

/**
 * Draf catatan evaluasi dari data yang sudah ada (angka, tren, progres action), supaya pengguna
 * tinggal menambah konteks, bukan menulis dari nol.
 */
export function draftObservation({ issue, actual, trend, met, progress, blockedTitles = [] }) {
  const unit = issue.unit === '%' ? '%' : issue.unit ? ` ${issue.unit}` : '';
  const lines = [];
  if (hasNumber(actual)) {
    let text = `Aktual ${actual}${unit}`;
    if (trend && trend.dir !== 'same') text += ` (${formatDiff(trend.diff, issue.unit)} vs evaluasi lalu, ${trend.dir === 'better' ? 'membaik' : 'memburuk'})`;
    else if (trend) text += ' (sama dengan evaluasi lalu)';
    if (hasNumber(issue.target)) text += met ? `, target ${issue.target}${unit} sudah tercapai.` : `, target ${issue.target}${unit} belum tercapai.`;
    else text += '.';
    lines.push(text);
  }
  if (progress?.totalActions) {
    lines.push(`Action selesai ${progress.doneActions}/${progress.totalActions}, checklist ${progress.checklistPct}%.`);
  } else {
    lines.push('Belum ada action untuk issue ini.');
  }
  if (blockedTitles.length) lines.push(`Terhambat: ${blockedTitles.join('; ')}.`);
  return lines.join(' ');
}
