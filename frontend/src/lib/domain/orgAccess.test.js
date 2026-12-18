import { describe, expect, it } from 'vitest';
import { directReports, managerIdsOf } from '@/lib/domain/opsEngine';
import { managerCandidates, structureChangeImpact, structureWarnings } from '@/lib/domain/orgAccess';

const users = [
  { id: 'om', role: 'OM', name: 'Jolly', managerIds: [] },
  { id: 'harry', role: 'SPV', name: 'Harry', managerIds: ['om'] },
  { id: 'azh', role: 'SPV', name: 'Azhrina', managerIds: ['om'] },
  { id: 'apul', role: 'TL', name: 'Apul', managerIds: ['harry', 'azh'] },
  { id: 'legacy', role: 'TL', name: 'Lama', reportsTo: 'Harry' },
  { id: 'lost', role: 'TL', name: 'Tanpa Atasan', managerIds: [] },
];

describe('org access', () => {
  it('uses account IDs, falling back to the old name text', () => {
    expect(managerIdsOf(users[4], users)).toEqual(['harry']);
    expect(directReports(users, users[1]).map((u) => u.id)).toEqual(['apul', 'legacy']);
  });

  it('never offers yourself or your own subordinates as manager', () => {
    expect(managerCandidates(users, 'harry').map((u) => u.id)).toEqual(['om', 'azh', 'lost']);
  });

  it('warns about people nobody can assign', () => {
    expect(structureWarnings(users).map((w) => w.userId)).toEqual(['lost']);
  });

  it('explains the impact of moving someone to another team', () => {
    const state = {
      users,
      issues: [{ id: 'ISS-1', owner: 'harry', status: 'active' }],
      actions: [{ id: 'ACT-1', issue: 'ISS-1', pic: 'apul', status: 'doing' }],
    };
    const impact = structureChangeImpact(state, 'apul', { role: 'TL', managerIds: ['azh'] });
    expect(impact[0]).toBe('Harry tidak bisa lagi menugaskan Apul.');
    expect(impact[1]).toContain('1 action aktif di issue Harry (ACT-1)');
    expect(structureChangeImpact(state, 'harry', { role: 'TL', managerIds: ['om'] })[0]).toContain('tidak bisa lagi membuat issue');
  });
});

describe('issue channels', () => {
  it('adds field units from team accounts, keeping Lainnya last', async () => {
    const { issueChannelOptions } = await import('@/lib/domain/opsEngine');
    const opts = issueChannelOptions([
      { role: 'TL', channel: 'OBC Dunning' },
      { role: 'TL', channel: 'Telesales & CTB Household' },
      { role: 'SPV', channel: 'Unit Rahasia' },
    ]);
    expect(opts).toEqual(['CTB Household', 'SVP', 'OBC Dunning (C3MR)', 'Mobile Visitor', 'Telesales', 'Lainnya']);
  });
});
