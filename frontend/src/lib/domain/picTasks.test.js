import { describe, expect, it } from 'vitest';
import { createDemoSeed } from '@/lib/domain/seedData';
import { buildPicTasks, countPicTasks, matchesPicTaskTab, sortPicTasks } from '@/lib/domain/picTasks';

const today = '2026-12-09';
describe('PIC daily task classification', () => {
  it('keeps partial checklist completion out of the completed action tab', () => {
    const tasks = buildPicTasks(createDemoSeed(today), today);
    const task = tasks.find((item) => item.action.id === 'ACT-001');
    expect(task.doneChecks).toBeGreaterThan(0);
    expect(task.remainingChecks).toBeGreaterThan(0);
    expect(matchesPicTaskTab(task, 'work')).toBe(true);
    expect(matchesPicTaskTab(task, 'done')).toBe(false);
  });
  it('separates review and archived issues from working and completed actions', () => {
    const tasks = buildPicTasks(createDemoSeed(today), today);
    const review = tasks.find((item) => item.issue.status === 'review');
    const archive = tasks.find((item) => item.issue.status === 'closed');
    for (const task of [review, archive]) {
      expect(matchesPicTaskTab(task, 'work')).toBe(false);
      expect(matchesPicTaskTab(task, 'done')).toBe(false);
      expect(task.overdue).toBe(false);
    }
    expect(matchesPicTaskTab(review, 'review')).toBe(true);
    expect(matchesPicTaskTab(archive, 'archive')).toBe(true);
  });
  it('counts overdue and blocked as flags on unfinished tasks and prioritizes attention', () => {
    const tasks = buildPicTasks(createDemoSeed(today), today);
    const blocked = tasks.find((item) => item.action.status === 'blocked');
    expect(matchesPicTaskTab(blocked, 'work')).toBe(true);
    expect(matchesPicTaskTab(blocked, 'blocked')).toBe(true);
    expect(matchesPicTaskTab(blocked, 'overdue')).toBe(true);
    const counts = countPicTasks(tasks);
    expect(counts.work).toBe(tasks.filter((task) => task.working).length);
    expect(sortPicTasks(tasks.filter((task) => task.working))[0].overdue).toBe(true);
  });
});
