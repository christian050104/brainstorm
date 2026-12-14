import { describe, expect, it } from 'vitest';
import { buildIssueSearchIndex, filterIssueList } from '@/lib/domain/issueFilters';
import { createDemoSeed } from '@/lib/domain/seedData';

const today = '2026-12-09';
const ids = (issues) => issues.map((issue) => issue.id).sort();
describe('issue search and filters', () => {
  it('matches ID punctuation variants without dropping leading zeros', () => {
    const state = createDemoSeed(today);
    for (const search of ['ISS-001', 'iss001', ' ISS - 001 ', 'ACT001', 'act-001']) expect(ids(filterIssueList(state, { search }))).toEqual(['ISS-001']);
    expect(filterIssueList(state, { search: '   ' })).toHaveLength(12);
  });
  it('combines case-insensitive words across PIC, action and checklist fields', () => {
    const state = createDemoSeed(today);
    state.users.push({ id: 'pic-alvaro', name: 'Álvaro Putra', role: 'TL', title: 'Koordinator Wilayah', site: 'Medan' });
    state.actions[0].pic = 'pic-alvaro';
    state.actions[0].title = 'Verifikasi dokumen followup';
    state.actions[0].checklist[0].text = 'Konfirmasi nomor internal 9988';
    const index = buildIssueSearchIndex(state);
    for (const search of ['ALVARO 9988', '  9988    alvaro ', 'followup putra']) expect(ids(filterIssueList(state, { search }, { index }))).toEqual(['ISS-001']);
    expect(filterIssueList(state, { search: 'alvaro nonexistent' })).toHaveLength(0);
  });
  it('combines source, category, priority and status with AND semantics', () => {
    const state = createDemoSeed(today);
    const filters = { category: 'Data & Tools', source: 'data_tools', priority: 'P1', status: 'blocked' };
    expect(ids(filterIssueList(state, filters))).toEqual(['ISS-003']);
    expect(filterIssueList(state, { ...filters, status: 'closed' })).toEqual([]);
    expect(ids(filterIssueList(state, { ...filters, status: 'closed' }, { ignoreStatus: true }))).toEqual(['ISS-003']);
  });
  it('filters by evaluation cadence (Daily/Weekly/Biweekly) and combines it with priority', () => {
    const state = createDemoSeed(today);
    for (const cadence of [1, 7, 14]) {
      const expected = state.issues.filter((issue) => issue.cadence === cadence).map((issue) => issue.id).sort();
      expect(expected.length).toBeGreaterThan(0);
      expect(ids(filterIssueList(state, { cadence: String(cadence) }))).toEqual(expected);
    }
    const p1Weekly = filterIssueList(state, { cadence: '7', priority: 'P1' });
    expect(p1Weekly.every((issue) => issue.cadence === 7)).toBe(true);
    expect(p1Weekly.length).toBeLessThanOrEqual(filterIssueList(state, { cadence: '7' }).length);
  });
  it('matches related PICs through ownership, review or assigned actions', () => {
    const state = createDemoSeed(today);
    for (const pic of ['om-jolly', 'leader-apul', 'koord-azhrina']) {
      const expected = state.issues.filter((issue) => issue.owner === pic || issue.reviewer === pic || state.actions.some((action) => action.issue === issue.id && action.pic === pic));
      expect(ids(filterIssueList(state, { pic }))).toEqual(ids(expected));
    }
  });
});
