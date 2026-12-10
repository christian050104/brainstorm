import { normalizeIssueQuery } from '@/lib/domain/issueFilters';
import { computeIssuePriority, computeIssueScore, findUser } from '@/lib/domain/opsEngine';

export const PIC_TASK_TABS = [
  ['work', 'Perlu dikerjakan'], ['overdue', 'Terlambat'], ['blocked', 'Terhambat'],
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
    return [{ action, issue, pic, phase, working, overdue: working && action.due < today,
      doneChecks, remainingChecks: action.checklist.length - doneChecks,
      search: normalizeIssueQuery([action.id, action.id.replace(/[^a-z0-9]/gi, ''), action.title, issue.id, issue.id.replace(/[^a-z0-9]/gi, ''), issue.title, issue.location, pic.name, action.blocker, action.nextStep, ...action.checklist.map((check) => check.text)].filter(Boolean).join(' ')) }];
  });
}
export function matchesPicTaskTab(task, tab) {
  if (tab === 'work') return task.working;
  if (tab === 'overdue') return task.overdue;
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
    const rank = (task) => task.overdue ? 0 : task.phase === 'blocked' ? 1 : 2;
    return rank(a) - rank(b) || priority || a.action.due.localeCompare(b.action.due) || a.action.id.localeCompare(b.action.id);
  });
}
