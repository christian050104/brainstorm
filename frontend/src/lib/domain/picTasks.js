import { normalizeIssueQuery } from '@/lib/domain/issueFilters';
import { computeIssuePriority, computeIssueScore, dayDiff, findUser } from '@/lib/domain/opsEngine';

export const STALE_DAYS = 5;
export const SOON_DAYS = 2;
export const PIC_TASK_TABS = [
  ['work', 'Perlu dikerjakan'], ['soon', 'Segera jatuh tempo'], ['overdue', 'Terlambat'], ['blocked', 'Terhambat'],
  ['review', 'Menunggu verifikasi'], ['done', 'Action selesai'], ['archive', 'Arsip Closed'],
];

export function buildPicTasks(state, today) {
  const issues = new Map(state.issues.map((issue) => [issue.id, issue]));
  return state.actions.flatMap((action) => {
    const issue = issues.get(action.issue);
    if (!issue) return [];
    const pic = findUser(state.users, action.pic);
    const phase = issue.status === 'closed' ? 'archive' : issue.status === 'review' ? 'review' : action.status === 'done' ? 'done' : action.status === 'blocked' ? 'blocked' : 'work';
    const working = ['work', 'blocked'].includes(phase);
    const doneChecks = action.checklist.filter((check) => check.done).length;
    const left = dayDiff(action.due, today);
    const idleDays = action.updatedAt ? Math.max(0, dayDiff(today, String(action.updatedAt).slice(0, 10))) : null;
    return [{ action, issue, pic, phase, working, overdue: working && action.due < today,
      soon: working && left >= 0 && left <= SOON_DAYS,
      staleDays: working ? idleDays : null,
      stale: working && idleDays !== null && idleDays >= STALE_DAYS,
      doneChecks, remainingChecks: action.checklist.length - doneChecks,
      search: normalizeIssueQuery([action.id, action.id.replace(/[^a-z0-9]/gi, ''), action.title, issue.id, issue.id.replace(/[^a-z0-9]/gi, ''), issue.title, issue.location, pic.name, action.blocker, action.nextStep, ...action.checklist.map((check) => check.text)].filter(Boolean).join(' ')) }];
  });
}
export function matchesPicTaskTab(task, tab) {
  if (tab === 'work') return task.working;
  if (tab === 'overdue') return task.overdue;
  if (tab === 'soon') return task.soon;
  return task.phase === tab;
}
export function countPicTasks(tasks) {
  return Object.fromEntries(PIC_TASK_TABS.map(([key]) => [key, tasks.filter((task) => matchesPicTaskTab(task, key)).length]));
}
export function sortPicTasks(tasks, sort = 'attention') {
  return [...tasks].sort((a,b) => {
    const priority = computeIssuePriority(a.issue).localeCompare(computeIssuePriority(b.issue)) || computeIssueScore(b.issue) - computeIssueScore(a.issue);
    if (sort === 'due') return a.action.due.localeCompare(b.action.due) || priority || a.action.id.localeCompare(b.action.id);
    if (sort === 'priority') return priority || a.action.due.localeCompare(b.action.due) || a.action.id.localeCompare(b.action.id);
    if (sort === 'stale') return (b.staleDays ?? -1) - (a.staleDays ?? -1) || priority || a.action.id.localeCompare(b.action.id);
    const rank = (task) => task.overdue ? 0 : task.phase === 'blocked' ? 1 : task.soon ? 2 : 3;
    return rank(a) - rank(b) || priority || a.action.due.localeCompare(b.action.due) || a.action.id.localeCompare(b.action.id);
  });
}

/** Per-PIC workload for the team summary (working tasks only unless noted). */
export function summarizePicWorkload(tasks) {
  const working = tasks.filter((task) => task.working);
  const checks = tasks.filter((task) => task.phase !== 'archive').reduce((sum, task) => sum + task.action.checklist.length, 0);
  const done = tasks.filter((task) => task.phase !== 'archive').reduce((sum, task) => sum + task.doneChecks, 0);
  const idle = working.map((task) => task.staleDays).filter((value) => value !== null);
  return {
    ...countPicTasks(tasks),
    remaining: working.reduce((sum, task) => sum + task.remainingChecks, 0),
    progress: checks ? Math.round(done / checks * 100) : 0,
    idleDays: idle.length ? Math.max(...idle) : null,
  };
}
