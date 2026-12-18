import { describe, expect, it } from 'vitest';
import { activeCandidates, findIssueCandidates } from '@/lib/domain/issueCandidates';

const kpi = {
  catalog: [
    { key: 'pranpc.rr', label: 'Recovery Rate', unit: '%', direction: 'up', source: 'pranpc' },
    { key: 'mobile.cost', label: 'Biaya', unit: '%', direction: 'down', source: 'mobile' },
  ],
  sources: [{ id: 'pranpc', label: 'PraNPC' }],
  values: {
    'pranpc.rr': {
      area: { value: 20, targetValue: 21, prevValue: 20.5, period: '2026-12' }, // within 10%: no candidate
      'region:SUMBAGUT': { value: 10, targetValue: 20, period: '2026-12' }, // 50% short of target
      'branch:MEDAN': { value: 5, targetValue: 28, prevValue: 6, period: '2026-12' }, // already has an issue
      'branch:KECIL': { value: 1, targetValue: 30, denominator: 12, period: '2026-12' }, // base too small
      'branch:DUMAI': { value: 18, prevValue: 25, period: '2026-12' }, // 28% worse than last month
      'branch:BINJAI': { value: 10, targetValue: 30, prevValue: 9.8, period: '2026-12' }, // far from monthly target but improving vs last month
      'branch:UNKNOWN': { value: 2, prevValue: 9, period: '2026-12' }, // data quality, not performance
    },
    'mobile.cost': { area: { value: 12, targetValue: 10, period: '2026-12' } }, // lower is better, 20% over
  },
};
const issues = [{ id: 'ISS-1', kpiKey: 'pranpc.rr', kpiScope: 'branch:MEDAN', status: 'active' }];

describe('issue candidates from Data Live', () => {
  it('flags month-on-month drops, and target gaps only where no last-month figure exists', () => {
    const ids = findIssueCandidates(kpi, issues).map((c) => c.id);
    expect(ids).toContain('pranpc.rr|region:SUMBAGUT');
    expect(ids).toContain('pranpc.rr|branch:DUMAI');
    expect(ids).toContain('mobile.cost|area');
    expect(ids).not.toContain('pranpc.rr|area'); // small gap
    expect(ids).not.toContain('pranpc.rr|branch:MEDAN'); // covered by ISS-1
    expect(ids).not.toContain('pranpc.rr|branch:KECIL'); // tiny base
    expect(ids).not.toContain('pranpc.rr|branch:BINJAI'); // MTD below a full-month target is normal while it improves
    expect(ids).not.toContain('pranpc.rr|branch:UNKNOWN');
  });

  it('ranks the worst first and explains why', () => {
    const [first] = findIssueCandidates(kpi, issues);
    expect(first.id).toBe('pranpc.rr|region:SUMBAGUT');
    expect(first.reasons[0].text).toMatch(/^−10,00 pp dari target 20,00%$/);
    const dumai = findIssueCandidates(kpi, issues).find((c) => c.scope === 'branch:DUMAI');
    expect(dumai.reasons).toEqual([{ kind: 'mom', text: '−7,00 pp vs bulan lalu' }]);
  });

  it('a closed issue no longer covers the KPI, and dismissals last until the period changes', () => {
    const all = findIssueCandidates(kpi, [{ ...issues[0], status: 'closed' }]);
    expect(all.map((c) => c.id)).toContain('pranpc.rr|branch:MEDAN');
    expect(activeCandidates(all, { 'pranpc.rr|region:SUMBAGUT': '2026-12' }).map((c) => c.id)).not.toContain('pranpc.rr|region:SUMBAGUT');
    expect(activeCandidates(all, { 'pranpc.rr|region:SUMBAGUT': '2026-11' }).map((c) => c.id)).toContain('pranpc.rr|region:SUMBAGUT');
  });
});
