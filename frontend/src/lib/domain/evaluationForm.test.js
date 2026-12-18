import { describe, expect, it } from 'vitest';
import { autoEvidence, draftObservation, formatDiff, nextReviewOptions, suggestDecision, trendVsLast } from '@/lib/domain/evaluationForm';

describe('evaluationForm helpers', () => {
  it('reads the trend in the direction of the target', () => {
    expect(trendVsLast({ direction: 'up' }, 12, { actual: 10 }).dir).toBe('better');
    expect(trendVsLast({ direction: 'down' }, 12, { actual: 10 }).dir).toBe('worse');
    expect(trendVsLast({ direction: 'up' }, 10, { actual: 10 }).dir).toBe('same');
    expect(trendVsLast({ direction: 'up' }, null, { actual: 10 })).toBeNull();
    expect(trendVsLast({ direction: 'up' }, 5, null)).toBeNull();
  });

  it('suggests close when ready, revision when worse, otherwise continue', () => {
    expect(suggestDecision({ closeReady: true, trend: { dir: 'worse' } })).toBe('request');
    expect(suggestDecision({ closeReady: false, trend: { dir: 'worse' } })).toBe('change');
    expect(suggestDecision({ closeReady: false, trend: null })).toBe('continue');
  });

  it('builds evidence text from Data Live and attachments', () => {
    expect(autoEvidence({ fromKpi: true, kpiLabel: 'RR', scope: 'region:SUMBAGUT', period: '2026-12', fileCount: 2 })).toBe(
      'Data Live: RR · Region SUMBAGUT · periode 2026-12; 2 lampiran bukti',
    );
    expect(autoEvidence({ fromKpi: false, fileCount: 0 })).toBe('');
  });

  it('offers next review shortcuts including the issue cadence', () => {
    expect(nextReviewOptions(7).map((o) => o.days)).toEqual([1, 7, 14]);
    expect(nextReviewOptions(7).find((o) => o.isCadence).days).toBe(7);
    expect(nextReviewOptions(3).map((o) => o.days)).toEqual([1, 3, 7, 14]);
    expect(formatDiff(-2.5, '%')).toMatch(/^−2,50%$/);
  });

  it('drafts an observation from the numbers and action progress', () => {
    const issue = { unit: '%', target: 30, direction: 'up' };
    const text = draftObservation({
      issue,
      actual: 20,
      trend: { dir: 'better', diff: 5 },
      met: false,
      progress: { totalActions: 3, doneActions: 1, checklistPct: 40 },
      blockedTitles: ['Caring ulang (menunggu data)'],
    });
    expect(text).toBe('Aktual 20% (+5,00% vs evaluasi lalu, membaik), target 30% belum tercapai. Action selesai 1/3, checklist 40%. Terhambat: Caring ulang (menunggu data).');
    expect(draftObservation({ issue: {}, actual: null, progress: { totalActions: 0 } })).toBe('Belum ada action untuk issue ini.');
  });
});
