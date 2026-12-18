import { formatKpiNumber, formatPp, scopeLabel } from '@/lib/domain/kpiLive';

/**
 * Kandidat issue dari Data Live, per KPI dan cakupan (area / region / branch).
 * Alasan utama: memburuk ≥ MOM_DROP dibanding bulan lalu pada tanggal setara. Ini perbandingan yang adil
 * untuk angka MTD. Selisih ke target bulanan ikut ditampilkan, tapi baru menjadi alasan sendiri bila KPI itu
 * tidak punya data bulan lalu (angka MTD di tengah bulan wajar masih di bawah target sebulan penuh).
 * Cakupan yang sudah punya issue aktif, cakupan "(tanpa …)" / UNKNOWN (masalah kualitas data), dan basis kecil dilewati.
 * Sistem hanya menyarankan; issue tetap dibuat oleh OM/Koordinator.
 */
export const TARGET_GAP = 0.1; // 10% dari target
export const MOM_DROP = 0.1; // 10% lebih buruk dari bulan lalu
export const MIN_DENOMINATOR = 30; // cakupan dengan basis kecil terlalu berisik

const isNum = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
const ratio = (diff, base) => (Number(base) === 0 ? (diff === 0 ? 0 : 1) : Math.abs(diff) / Math.abs(Number(base)));

export function candidateKey(key, scope) {
  return `${key}|${scope}`;
}

export function findIssueCandidates(kpi, issues = []) {
  if (!kpi?.catalog?.length) return [];
  const covered = new Set(
    issues.filter((i) => i.kpiKey && i.status !== 'closed').map((i) => candidateKey(i.kpiKey, i.kpiScope || 'area')),
  );
  const out = [];
  for (const k of kpi.catalog) {
    const down = k.direction === 'down';
    for (const [scope, v] of Object.entries(kpi.values?.[k.key] || {})) {
      if (!v || !isNum(v.value)) continue;
      if (covered.has(candidateKey(k.key, scope))) continue;
      if (/\(tanpa|unknown/i.test(scope)) continue; // masalah kualitas data, bukan kinerja
      if (isNum(v.denominator) && Number(v.denominator) < MIN_DENOMINATOR) continue;
      const value = Number(v.value);
      const reasons = [];
      let score = 0;
      let qualifies = false;

      if (isNum(v.prevValue)) {
        const diff = value - Number(v.prevValue);
        const worse = down ? diff > 0 : diff < 0;
        const drop = ratio(diff, v.prevValue);
        if (worse && drop >= MOM_DROP) {
          reasons.push({ kind: 'mom', text: `${k.unit === '%' ? formatPp(diff) : formatKpiNumber(diff, k.unit)} vs bulan lalu` });
          score += drop * 2;
          qualifies = true;
        }
      }
      if (isNum(v.targetValue)) {
        const diff = value - Number(v.targetValue);
        const missed = down ? diff > 0 : diff < 0;
        const gap = ratio(diff, v.targetValue);
        if (missed && gap >= TARGET_GAP) {
          reasons.push({ kind: 'target', text: `${k.unit === '%' ? formatPp(diff) : formatKpiNumber(diff, k.unit)} dari target ${formatKpiNumber(v.targetValue, k.unit)}` });
          score += gap;
          if (!isNum(v.prevValue)) qualifies = true;
        }
      }
      if (!qualifies) continue;
      // Cakupan lebih luas berdampak lebih besar: area > region > branch.
      const weight = scope === 'area' ? 1.3 : scope.startsWith('region:') ? 1.15 : 1;
      out.push({
        id: candidateKey(k.key, scope),
        key: k.key,
        scope,
        label: k.label,
        source: k.source,
        unit: k.unit,
        value,
        period: v.period,
        reasons,
        score: Math.round(score * weight * 1000) / 1000,
        title: `${k.label} ${scopeLabel(scope)}`,
      });
    }
  }
  return out.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
}

/** Kandidat yang diabaikan berlaku sampai periode datanya berganti (bulan baru = dinilai ulang). */
export function activeCandidates(candidates, dismissed = {}) {
  return candidates.filter((c) => dismissed[c.id] !== c.period);
}

export function sourceLabel(kpi, sourceId) {
  return kpi?.sources?.find((s) => s.id === sourceId)?.label || sourceId;
}
