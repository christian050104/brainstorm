import { ISSUE_STATUS, SOURCE_TYPES, computeIssuePriority, computeIssueScore } from '@/lib/domain/opsEngine';

export function normalizeIssueQuery(value = '') {
  return String(value).normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('id-ID').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function buildIssueSearchIndex(state) {
  const users = new Map(state.users.map((user) => [user.id, [user.name, user.title, user.role, user.site].filter(Boolean).join(' ')]));
  const actions = new Map();
  for (const action of state.actions) {
    const entry = actions.get(action.issue) || { text: [], pics: new Set() };
    entry.text.push(action.id, action.id.replace(/[^a-z0-9]/gi, ''), action.title, users.get(action.pic), action.blocker, action.nextStep, ...action.checklist.map((check) => check.text));
    entry.pics.add(action.pic);
    actions.set(action.issue, entry);
  }
  return new Map(state.issues.map((issue) => {
    const related = actions.get(issue.id);
    return [issue.id, {
      text: normalizeIssueQuery([issue.id, issue.id.replace(/[^a-z0-9]/gi, ''), issue.title, issue.location, issue.region, issue.branch, issue.channel, issue.category, issue.rootCause,
        issue.metric, SOURCE_TYPES[issue.sourceType]?.label, issue.sourceDetail, ISSUE_STATUS[issue.status]?.label,
        users.get(issue.owner), users.get(issue.reviewer), ...(related?.text || [])].filter(Boolean).join(' ')),
      pics: new Set([issue.owner, issue.reviewer, ...(related?.pics || [])]),
    }];
  }));
}

export function filterIssueList(state, filters = {}, { ignoreStatus = false, index = buildIssueSearchIndex(state) } = {}) {
  const raw = String(filters.search || '').trim();
  const query = /^(ISS|ACT)[\s-]*\d+$/i.test(raw) ? raw.replace(/[\s-]/g, '').toLowerCase() : normalizeIssueQuery(raw);
  const terms = query.split(/\s+/).filter(Boolean);
  return state.issues.filter((issue) => {
    const entry = index.get(issue.id);
    return terms.every((term) => entry?.text.includes(term)) &&
      (ignoreStatus || !filters.status || issue.status === filters.status) &&
      (!filters.category || issue.category === filters.category) &&
      (!filters.source || issue.sourceType === filters.source) &&
      (!filters.priority || computeIssuePriority(issue) === filters.priority) &&
      (!filters.cadence || Number(issue.cadence) === Number(filters.cadence)) &&
      (!filters.pic || entry?.pics.has(filters.pic));
  }).sort((a, b) => computeIssuePriority(a).localeCompare(computeIssuePriority(b)) || computeIssueScore(b) - computeIssueScore(a) || a.due.localeCompare(b.due) || a.id.localeCompare(b.id));
}
