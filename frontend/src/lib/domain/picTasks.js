import { normalizeIssueQuery } from '@/lib/domain/issueFilters';
import { computeIssuePriority, computeIssueScore, dayDiff, directReports, findUser, teamTree, validDay } from '@/lib/domain/opsEngine';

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
    stale: working.filter((task) => task.stale).length,
  };
}

/** Roles that monitor the whole area without having reports of their own. */
export const AREA_MONITOR_ROLES = ['Analyst', 'Admin'];
/** An issue assigned this many days ago and still without an action is flagged red. */
export const NO_ACTION_LATE_DAYS = 2;

/**
 * Who may see what on "Checklist per PIC", following the reporting line:
 * - everyone sees their own tasks ("Tugas Saya");
 * - a manager (OM, Koordinator) also sees the team summary and the tasks of everyone below them;
 * - Analyst/Admin monitor the whole area, summarised from the OM down.
 */
export function picAccess(users, actor) {
  if (!actor) return { canSeeTeam: false, root: null, visibleIds: new Set() };
  const below = teamTree(users, actor).filter((u) => u.id !== actor.id);
  if (below.length) return { canSeeTeam: true, root: actor, visibleIds: new Set([actor.id, ...below.map((u) => u.id)]) };
  if (AREA_MONITOR_ROLES.includes(actor.role)) {
    const om = users.find((u) => u.role === 'OM' && u.isActive !== false) || null;
    return { canSeeTeam: true, root: om, visibleIds: new Set(users.map((u) => u.id)) };
  }
  return { canSeeTeam: false, root: null, visibleIds: new Set([actor.id]) };
}

/** Open issues that were assigned but have no action yet (the executor still has to plan the work). */
export function issuesWithoutAction(state, today) {
  const planned = new Set(state.actions.map((a) => a.issue));
  return state.issues
    .filter((i) => !['closed', 'review'].includes(i.status) && !planned.has(i.id))
    .map((issue) => {
      const created = String(issue.createdAt || '').slice(0, 10);
      const age = validDay(created) ? Math.max(0, dayDiff(today, created)) : null;
      return { issue, age, late: age !== null && age > NO_ACTION_LATE_DAYS };
    });
}

/**
 * Team summary rolled up per direct report of the viewer (OM → per Koordinator team, Koordinator → per TL).
 * Each row counts the whole sub-team; `members` gives the per-person breakdown. The total counts each person once,
 * even when they report to two Koordinators.
 */
export function buildTeamRollup(state, tasks, actor, today) {
  const access = picAccess(state.users, actor);
  const waiting = issuesWithoutAction(state, today);
  const summarize = (ids) => {
    const open = waiting.filter((w) => ids.has(w.issue.owner));
    return {
      ...summarizePicWorkload(tasks.filter((t) => ids.has(t.action.pic))),
      noAction: open.length,
      noActionLate: open.filter((w) => w.late).length,
    };
  };
  const leads = access.root
    ? directReports(state.users, access.root)
    : state.users.filter((u) => tasks.some((t) => t.action.pic === u.id));
  const rows = leads.map((lead) => {
    const members = teamTree(state.users, lead);
    return {
      user: lead,
      members: members.map((u) => ({ user: u, counts: summarize(new Set([u.id])) })),
      counts: summarize(new Set(members.map((u) => u.id))),
    };
  });
  const everyone = new Set(rows.flatMap((r) => r.members.map((m) => m.user.id)));
  return { access, rows, total: summarize(everyone) };
}
