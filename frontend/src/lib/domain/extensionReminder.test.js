import { describe, expect, it } from 'vitest';
import { createDemoSeed } from '@/lib/domain/seedData';
import { generateReminders, remindersForUser } from '@/lib/domain/opsEngine';

describe('extension request reminder', () => {
  it('goes to the issue owner, not the requester, and disappears once decided', () => {
    const today = '2026-12-09';
    const state = createDemoSeed(today);
    const action = state.actions.find((a) => a.status !== 'done' && state.issues.find((i) => i.id === a.issue && !['review', 'closed'].includes(i.status)));
    const issue = state.issues.find((i) => i.id === action.issue);
    action.pic = state.users.find((u) => u.id !== issue.owner && u.id !== issue.reviewer).id;
    action.extension = { due: '2027-01-15', reason: 'Menunggu HC', by: action.pic };
    const item = generateReminders(state, today).find((r) => r.id === `REM-EXT-${action.id}`);
    expect(item).toMatchObject({ kind: 'extension_request', picId: issue.owner, requesterId: action.pic });
    expect(remindersForUser(generateReminders(state, today), issue.owner).mine.some((r) => r.id === item.id)).toBe(true);
    expect(remindersForUser(generateReminders(state, today), action.pic).mine.some((r) => r.id === item.id)).toBe(false);
    delete action.extension;
    expect(generateReminders(state, today).some((r) => r.id === `REM-EXT-${action.id}`)).toBe(false);
  });
});
