import { describe, expect, it } from 'vitest';
import { computeNavBadges } from '@/lib/domain/opsEngine';

const issue = (id, over = {}) => ({ id, status: 'open', owner: 'tl-a', nextReview: '2026-12-20', ...over });

describe('computeNavBadges', () => {
  const state = {
    issues: [
      issue('I1'), // open, no action, owned by tl-a
      issue('I2', { owner: 'spv-b' }), // open, no action, owned by someone else
      issue('I3', { status: 'active', nextReview: '2026-12-10' }), // due
      issue('I4', { status: 'review', nextReview: '2026-12-01' }), // paused: waiting for close approval
      issue('I5', { status: 'closed', nextReview: '2026-12-01' }), // archived
    ],
    actions: [{ id: 'A3', issue: 'I3' }],
  };
  const today = '2026-12-11';

  it('counts only what the actor manages, never workspace totals', () => {
    expect(computeNavBadges(state, { id: 'tl-a', role: 'TL' }, today)).toEqual({ activeTotal: 4, mapping: 1, evalDue: 1 });
    expect(computeNavBadges(state, { id: 'agent-z', role: 'Agent' }, today)).toEqual({ activeTotal: 4, mapping: 0, evalDue: 0 });
  });

  it('gives admin-level roles the whole picture, excluding review-locked and closed issues', () => {
    expect(computeNavBadges(state, { id: 'om', role: 'OM' }, today)).toEqual({ activeTotal: 4, mapping: 2, evalDue: 1 });
  });
});

import { classifyActionQuadrant, computeActionFocus } from '@/lib/domain/opsEngine';

describe('action focus ranking', () => {
  const today = '2026-12-11';
  const issueP1 = { impact: 5, urgency: 5 };
  const issueP3 = { impact: 1, urgency: 1 };
  const act = (over) => ({ due: '2026-12-30', status: 'doing', impactLevel: 'high', effortLevel: 'low', ...over });

  it('does not treat a missing rating as medium', () => {
    expect(classifyActionQuadrant(act({ impactLevel: '', effortLevel: '' })).key).toBe('unrated');
    expect(classifyActionQuadrant(act({ impactLevel: undefined })).key).toBe('unrated');
    expect(classifyActionQuadrant(act({})).key).toBe('quick_win');
  });

  it('ranks late, blocked, P1 quick wins above calm low-impact work and explains why', () => {
    const urgent = computeActionFocus(act({ due: '2026-12-08', status: 'blocked' }), issueP1, today);
    const calm = computeActionFocus(act({ impactLevel: 'low', effortLevel: 'high' }), issueP3, today);
    expect(urgent.score).toBeGreaterThan(calm.score);
    expect(urgent.reasons).toEqual(['Quick Win', 'P1', 'Terlambat H+3', 'Terhambat']);
    expect(calm.reasons).toEqual(['Pendukung / Tinjau Ulang', 'P3']);
  });
});
