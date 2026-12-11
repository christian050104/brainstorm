import { dayDiff, shiftDay } from '@/lib/domain/opsEngine';

const ACTION_KINDS = ['overdue', 'blocked', 'due_soon', 'stale_update'];

/** One card per action: merges "terlambat + terhambat + belum update" into a single entry with several badges. */
export function groupReminders(items) {
  const groups = new Map();
  for (const item of items) {
    const key = item.actionId && item.kind !== 'extension_request' ? `${item.actionId}|${item.picId}` : item.id;
    let group = groups.get(key);
    if (!group) {
      group = { key, items: [], primary: item, kinds: [], badges: [], severity: item.severity };
      groups.set(key, group);
    }
    group.items.push(item);
    if (!group.kinds.includes(item.kind)) group.kinds.push(item.kind);
    if (!group.badges.some((badge) => badge.label === item.badge)) group.badges.push({ label: item.badge, severity: item.severity });
    if (item.severity < group.severity) { group.severity = item.severity; group.primary = item; }
  }
  return [...groups.values()];
}

export function primaryActionFor(group) {
  const kind = group.primary.kind;
  if (kind === 'eval_due') return { label: 'Catat evaluasi', type: 'evaluate' };
  if (kind === 'approval_waiting') return { label: 'Verifikasi close', type: 'open' };
  if (kind === 'no_action') return { label: 'Tambah action', type: 'new-action' };
  if (kind === 'extension_request') return { label: 'Tinjau perpanjangan', type: 'review-extension' };
  if (ACTION_KINDS.includes(kind)) return { label: 'Buka checklist', type: 'open-task' };
  return { label: 'Buka issue', type: 'open' };
}

/** Overdue/blocked items can never be snoozed; everything else may be hidden until tomorrow. */
export const canSnooze = (group) => group.severity > 0;

export function activeSnoozes(map, today) {
  return new Set(Object.entries(map || {}).filter(([, until]) => until > today).map(([key]) => key));
}

export const snoozeUntil = (today) => shiftDay(today, 1);

/** What this person got done over the last N days (steps ticked, actions finished, evaluations recorded). */
export function summarizeAchievements(state, userId, today, days = 7) {
  const recent = (stamp) => Boolean(stamp) && dayDiff(today, String(stamp).slice(0, 10)) >= 0 && dayDiff(today, String(stamp).slice(0, 10)) < days;
  const steps = state.actions.flatMap((action) => action.checklist).filter((check) => check.done && check.doneBy === userId && recent(check.doneAt)).length;
  const actionsDone = state.actions.filter((action) => action.pic === userId && action.status === 'done' && recent(action.updatedAt)).length;
  const evaluations = state.evaluations.filter((evaluation) => evaluation.actor === userId && recent(evaluation.createdAt)).length;
  return { steps, actionsDone, evaluations, total: steps + actionsDone + evaluations };
}

/** Short breakdown for the sidebar tooltip, e.g. "2 terlambat · 1 terhambat". */
export function describeReminderMix(mine) {
  const count = (...kinds) => mine.filter((item) => kinds.includes(item.kind)).length;
  const parts = [
    [count('overdue'), 'terlambat'], [count('blocked'), 'terhambat'], [count('due_soon'), 'tenggat dekat'],
    [count('eval_due'), 'evaluasi'], [count('approval_waiting', 'extension_request'), 'perlu keputusan'],
    [count('no_action', 'stale_update'), 'perlu dilengkapi'],
  ].filter(([n]) => n > 0).map(([n, label]) => `${n} ${label}`);
  return parts.length ? parts.join(' · ') : 'Tidak ada tindak lanjut';
}

/** Warning flags for the "issue yang saya pegang" list. */
export function issueFlags(issue, state, today) {
  const flags = [];
  if (!state.actions.some((action) => action.issue === issue.id) && issue.status !== 'closed') flags.push('Belum ada action');
  if (issue.due < today && issue.status !== 'closed') flags.push('Lewat tenggat');
  return flags;
}
