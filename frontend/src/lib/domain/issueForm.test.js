import { describe, expect, it } from 'vitest';
import { kpiCloseCriteria, kpiEvidenceText, knownBranches, locationFromScope, periodDueOptions, scopeForLocation } from '@/lib/domain/issueForm';
import { composeIssueLocation, computeIssueScore } from '@/lib/domain/opsEngine';

const kpi = {
  catalog: [{ key: 'pranpc.rr', label: '%RR PraNPC', unit: '%', direction: 'up', source: 'pranpc' }],
  sources: [{ id: 'pranpc', label: 'PraNPC', dataAsOf: '2026-12-17T10:00:00', prevCutoff: '2026-11-17' }],
  values: {
    'pranpc.rr': {
      area: { value: 8.36, prevValue: 8.97, targetValue: 31.7, period: '2026-12' },
      'region:SUMBAGUT': { value: 7 },
      'branch:MEDAN': { value: 5.13, targetValue: 28.3 },
    },
  },
};

describe('issue form helpers', () => {
  it('offers period-end due dates', () => {
    expect(periodDueOptions('2026-12-18').map((o) => o.value)).toEqual(['2027-01-05', '2026-12-31']);
    expect(periodDueOptions('2026-02-03').map((o) => o.value)).toEqual(['2026-02-05', '2026-02-28']);
  });

  it('maps location and KPI scope both ways', () => {
    expect(locationFromScope('branch:MEDAN')).toEqual({ region: '', branch: 'MEDAN' });
    expect(locationFromScope('area')).toEqual({ region: 'AREA 1', branch: '' });
    expect(scopeForLocation(kpi, 'pranpc.rr', { region: 'SUMBAGUT', branch: 'MEDAN' })).toBe('branch:MEDAN');
    expect(scopeForLocation(kpi, 'pranpc.rr', { region: 'SUMBAGUT', branch: 'BATAM' })).toBe('region:SUMBAGUT');
    expect(scopeForLocation(kpi, 'pranpc.rr', { region: 'AREA 1' })).toBe('area');
    expect(knownBranches(kpi)).toEqual(['MEDAN']);
    expect(composeIssueLocation({ region: 'SUMBAGUT', branch: '', channel: 'SVP' })).toBe('SUMBAGUT · SVP');
  });

  it('writes evidence and close criteria from system numbers', () => {
    const text = kpiEvidenceText(kpi.catalog[0], 'area', kpi.values['pranpc.rr'].area, kpi.sources[0]);
    expect(text).toContain('8,36%');
    expect(text).toContain('bulan lalu s/d 2026-11-17 8,97%');
    expect(text).toContain('target resmi 31,70% (belum tercapai');
    expect(kpiCloseCriteria(kpi.catalog[0], 'branch:MEDAN', 28.3)).toBe(
      '%RR PraNPC Branch MEDAN ≥ 28,30% pada data sistem (Momentum Ops Data Live), dicatat lewat evaluasi berkala.'
    );
  });

  it('treats unrated readiness and effort as neutral', () => {
    expect(computeIssueScore({ impact: 4, urgency: 5 })).toBe(4);
  });
});
