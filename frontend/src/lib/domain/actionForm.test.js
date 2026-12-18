import { describe, expect, it } from 'vitest';
import { actionDueOptions, actionTemplates, issueGap, picGroups } from '@/lib/domain/actionForm';

const users = [
  { id: 'om', role: 'OM', name: 'OM' },
  { id: 'koord', role: 'SPV', name: 'Koord', reportsTo: 'om' },
  { id: 'tl', role: 'TL', name: 'TL', reportsTo: 'koord' },
  { id: 'other', role: 'TL', name: 'Lain', reportsTo: 'om' },
  { id: 'admin', role: 'Admin', name: 'Admin' },
];

describe('action form helpers', () => {
  it('suggests actions by root cause, with a generic fallback', () => {
    expect(actionTemplates('Closing / Negosiasi Lemah (Contacted tapi Unpaid tinggi)').map((t) => t.title)).toContain('Follow-up janji bayar (PTP) H-1 dan hari H');
    expect(actionTemplates('Sesuatu yang lain')).toHaveLength(1);
  });

  it('lists only upcoming, distinct due shortcuts', () => {
    const opts = actionDueOptions('2026-12-18', { nextReview: '2026-12-25', due: '2026-12-25' });
    expect(opts.map((o) => o.value)).toEqual(['2026-12-21', '2026-12-25']);
  });

  it('measures the remaining gap from the live system value', () => {
    const issue = { target: 28.3, baseline: 5.13, direction: 'up', unit: '%', kpiKey: 'pranpc.rr', kpiScope: 'branch:MEDAN' };
    const kpi = { values: { 'pranpc.rr': { 'branch:MEDAN': { value: 6.13 } } } };
    expect(issueGap(issue, kpi).text).toBe('Sisa gap issue: 22,17 pp (sistem sekarang 6,13% → target 28,30%).');
    expect(issueGap({ ...issue, kpiKey: '' }, kpi).fromSystem).toBe(false);
    expect(issueGap({ target: null }, kpi)).toBeNull();
  });

  it('limits the PIC to the issue executor and their direct reports', () => {
    expect(picGroups(users, { owner: 'koord' }).team.map((u) => u.id)).toEqual(['koord', 'tl']);
    // An executor without subordinates: the issue stops with them.
    expect(picGroups(users, { owner: 'tl' }).team.map((u) => u.id)).toEqual(['tl']);
  });
});
