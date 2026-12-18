export const ROLES = {
  Admin: {
    label: 'System Administrator',
    short: 'Admin',
    group: 'System Administration',
    badge: 'bg-rose-100 text-rose-800 border-rose-300',
  },
  Management: {
    label: 'Management Telkomsel',
    short: 'Management',
    group: 'Management & Operation Manager',
    badge: 'bg-slate-800 text-white border-slate-700',
  },
  OM: {
    label: 'Operation Manager',
    short: 'OM',
    group: 'Management & Operation Manager',
    badge: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  },
  Analyst: {
    label: 'Analyst',
    short: 'Analyst',
    group: 'Analyst, Expert & IT Support',
    badge: 'bg-violet-100 text-violet-800 border-violet-200',
  },
  Expert: {
    label: 'OBC Expert',
    short: 'OBC Expert',
    group: 'Analyst, Expert & IT Support',
    badge: 'bg-fuchsia-100 text-fuchsia-800 border-fuchsia-200',
  },
  IT: {
    label: 'IT Development',
    short: 'IT Dev',
    group: 'Analyst, Expert & IT Support',
    badge: 'bg-cyan-100 text-cyan-800 border-cyan-200',
  },
  SPV: {
    label: 'Koordinator Area 1',
    short: 'Koordinator',
    group: 'Koordinator & Admin Support Area 1',
    badge: 'bg-teal-100 text-teal-800 border-teal-200',
  },
  Support: {
    label: 'Admin Support',
    short: 'Admin Support',
    group: 'Koordinator & Admin Support Area 1',
    badge: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  TL: {
    label: 'Leader Operasional',
    short: 'Leader',
    group: 'Leader Channel (CTB · OBC · Visitor)',
    badge: 'bg-sky-100 text-sky-800 border-sky-200',
  },
  Agent: {
    label: 'Agent / Visitor',
    short: 'Agent/Visitor',
    group: 'Frontliner (CTB · OBC · Visitor)',
    badge: 'bg-slate-100 text-slate-700 border-slate-200',
  },
};

export const ISSUE_STATUS = {
  open: { label: 'Terbuka (Baru Dipetakan)', short: 'Terbuka', tone: 'slate' },
  active: { label: 'Eksekusi Action', short: 'Dikerjakan', tone: 'teal' },
  blocked: { label: 'Terhambat / Eskalasi', short: 'Terhambat', tone: 'rose' },
  review: { label: 'Menunggu Verifikasi Close', short: 'Verifikasi Close', tone: 'amber' },
  closed: { label: 'Closed (Tuntas & Terbukti)', short: 'Closed', tone: 'emerald' },
};

export const ACTION_STATUS = {
  todo: { label: 'Belum Mulai', tone: 'slate' },
  doing: { label: 'Sedang Dikerjakan', tone: 'teal' },
  blocked: { label: 'Terhambat', tone: 'rose' },
  done: { label: 'Selesai (Checklist 100%)', tone: 'emerald' },
};

export const ISSUE_CATEGORIES = [
  'SDM & Kapasitas',
  'Proses & SOP',
  'Data & Tools',
  'Kualitas & Script',
  'Visit & Field',
  'Koordinasi Lintas Fungsi',
];

export const SOURCE_TYPES = {
  data_tools: {
    label: 'Data & Tools Eksisting',
    short: 'Data/Tools',
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    hint: 'Dashboard OBC, Log PTP, Data Payment, Roster, Serah Mobile',
  },
  interview_spv: {
    label: 'Hasil Interview SPV',
    short: 'Interview SPV',
    badge: 'bg-teal-50 text-teal-700 border-teal-200',
    hint: 'Temuan diskusi / one-on-one bersama Supervisor',
  },
  interview_tl: {
    label: 'Hasil Interview TL',
    short: 'Interview TL',
    badge: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    hint: 'Masukan kendala lapangan dari Team Leader',
  },
  interview_agent: {
    label: 'Hasil Interview Agent',
    short: 'Interview Agent',
    badge: 'bg-purple-50 text-purple-700 border-purple-200',
    hint: 'Voice of Agent saat call / visit operasional',
  },
  audit_qc: {
    label: 'Observasi Briefing / QC',
    short: 'QC & Briefing',
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    hint: 'Temuan sampling call monitoring atau gemba pagi',
  },
};

export const ROOT_CAUSES = [
  'Jangkauan / Kontak Rendah (nomor mati, alamat tak ditemukan)',
  'Closing / Negosiasi Lemah (Contacted tapi Unpaid tinggi)',
  'Kualitas Data Pelanggan',
  'Kemampuan Bayar Pelanggan',
  'Kapasitas / Pemenuhan SDM',
  'Metode / Alur Kerja Belum Standar',
  'Keterlambatan Data / Akses Tools',
  'Disiplin Eksekusi & Follow-up',
  'Ketergantungan Pihak Lain (HR / IT / Klien)',
];

// Lokasi terstruktur issue: Region → Branch (opsional) → Kanal / unit kerja.
export const ISSUE_REGIONS = ['AREA 1', 'SUMBAGUT', 'SUMBAGTENG', 'SUMBAGSEL'];
export const ISSUE_CHANNELS = ['CTB Household', 'SVP', 'OBC Dunning (C3MR)', 'Mobile Visitor', 'Lainnya'];

/**
 * Kanal untuk form issue: daftar dasar + kanal unit lapangan (Leader / Agent) yang dipakai di akun tim.
 * Kanal baru yang dibuat Admin di Manajemen Akun langsung bisa dipilih.
 */
export function issueChannelOptions(users = []) {
  const base = ISSUE_CHANNELS.filter((c) => c !== 'Lainnya');
  const known = (c) => base.some((b) => b.toLowerCase().startsWith(c.toLowerCase()));
  const extra = [];
  for (const u of users) {
    if (u.isActive === false || !['TL', 'Agent'].includes(u.role)) continue;
    for (const part of String(u.channel || '').split(/\s*&\s*/)) {
      const c = part.trim();
      if (c && !known(c) && !extra.some((e) => e.toLowerCase() === c.toLowerCase())) extra.push(c);
    }
  }
  return [...base, ...extra.sort((a, b) => a.localeCompare(b)), 'Lainnya'];
}

export function composeIssueLocation({ region, branch, channel } = {}) {
  return [region, branch, channel].map((v) => String(v || '').trim()).filter(Boolean).join(' · ');
}

export const CADENCE_OPTIONS = {
  1: { key: 'daily', label: 'Daily', full: 'Daily (Harian · TL & PIC)', days: 1 },
  7: { key: 'weekly', label: 'Weekly', full: 'Weekly (Mingguan · SPV & TL)', days: 7 },
  14: { key: 'biweekly', label: 'Biweekly', full: 'Biweekly (2 Mingguan · OM & SPV)', days: 14 },
};

export const IMPACT_LEVELS = {
  high: { label: 'Dampak Besar', score: 3, tone: 'emerald' },
  medium: { label: 'Dampak Sedang', score: 2, tone: 'amber' },
  low: { label: 'Dampak Pendukung', score: 1, tone: 'slate' },
};

export const EFFORT_LEVELS = {
  low: { label: 'Usaha Ringan (Cepat)', score: 1 },
  medium: { label: 'Usaha Sedang', score: 2 },
  high: { label: 'Usaha Tinggi / Lintas Tim', score: 3 },
};

export const ACTION_QUADRANTS = {
  quick_win: {
    key: 'quick_win',
    label: 'Kerjakan Dulu',
    subtitle: 'Dampak besar · usaha ringan/sedang',
    order: 1,
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    recommendation: 'Hasil besar dengan usaha kecil: kerjakan paling awal.',
  },
  strategic: {
    key: 'strategic',
    label: 'Proyek Besar',
    subtitle: 'Dampak besar · usaha tinggi',
    order: 2,
    badge: 'bg-indigo-100 text-indigo-800 border-indigo-300',
    recommendation: 'Pecah jadi langkah kecil dan kawal mingguan agar tidak macet.',
  },
  tactical: {
    key: 'tactical',
    label: 'Rutin',
    subtitle: 'Dampak sedang · usaha ringan/sedang',
    order: 3,
    badge: 'bg-sky-100 text-sky-800 border-sky-200',
    recommendation: 'Serahkan ke PIC harian, cukup dipantau lewat checklist.',
  },
  reconsider: {
    key: 'reconsider',
    label: 'Tinjau Ulang',
    subtitle: 'Dampak kecil, atau usaha tidak sebanding',
    order: 4,
    badge: 'bg-slate-100 text-slate-700 border-slate-300',
    recommendation: 'Kerjakan belakangan atau batalkan. Jika dampaknya ternyata besar, nilai ulang dari kartu.',
  },
  unrated: {
    key: 'unrated',
    label: 'Belum Dinilai',
    subtitle: 'Dampak / usaha belum diisi',
    order: 5,
    badge: 'bg-amber-100 text-amber-900 border-amber-300',
    recommendation: 'Nilai dampak dan usaha action ini dulu agar prioritasnya tidak berupa tebakan.',
  },
};

export function localDay(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function validDay(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const parsed = new Date(`${v}T12:00:00`);
  return !Number.isNaN(parsed.valueOf()) && localDay(parsed) === v;
}

export function shiftDay(day, offsetDays) {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() + offsetDays);
  return localDay(d);
}

export function dayDiff(dayA, dayB) {
  const a = new Date(`${dayA.slice(0, 10)}T12:00:00`);
  const b = new Date(`${dayB.slice(0, 10)}T12:00:00`);
  return Math.round((a - b) / 86400000);
}

export function formatDateID(dayStr) {
  if (!dayStr) return '—';
  const clean = dayStr.slice(0, 10);
  if (!validDay(clean)) return dayStr;
  return new Date(`${clean}T12:00:00`).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTimeID(isoStr) {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.valueOf())) return isoStr;
  return d.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function uid(prefix) {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

export function findUser(users, id) {
  return users.find((u) => u.id === id) || { id: id || 'unknown', name: 'PIC Tidak Dikenal', role: 'Agent', site: '—' };
}

// Kesiapan & usaha opsional: yang belum dinilai dianggap netral (3).
export function computeIssueScore(issue) {
  const effort = Math.max(Number(issue.effort) || 3, 1);
  return ((Number(issue.impact) || 1) + (Number(issue.urgency) || 1) + (Number(issue.readiness) || 3)) / effort;
}

export function computeIssuePriority(issue) {
  if (issue.impact >= 4 && issue.urgency >= 4) return 'P1';
  if (issue.impact >= 3 || issue.urgency >= 4) return 'P2';
  return 'P3';
}

export function classifyActionQuadrant(action) {
  // A missing level is "not rated", never silently treated as medium.
  if (!IMPACT_LEVELS[action.impactLevel] || !EFFORT_LEVELS[action.effortLevel]) return ACTION_QUADRANTS.unrated;
  const impact = action.impactLevel;
  const effort = action.effortLevel;
  if (impact === 'high' && (effort === 'low' || effort === 'medium')) {
    return ACTION_QUADRANTS.quick_win;
  }
  if (impact === 'high' && effort === 'high') {
    return ACTION_QUADRANTS.strategic;
  }
  if (impact === 'medium' && (effort === 'low' || effort === 'medium')) {
    return ACTION_QUADRANTS.tactical;
  }
  return ACTION_QUADRANTS.reconsider;
}

const QUADRANT_WEIGHT = { quick_win: 40, strategic: 30, tactical: 15, unrated: 10, reconsider: 5 };
const PRIORITY_WEIGHT = { P1: 30, P2: 15, P3: 0 };

/**
 * "Where do I start?" for one open action: quadrant (impact vs effort) + issue priority + urgency signals.
 * Returns a score for ranking and short reasons to show next to it.
 */
export function computeActionFocus(action, issue, today = localDay()) {
  const quadrant = classifyActionQuadrant(action);
  const priority = computeIssuePriority(issue);
  const reasons = [quadrant.label, priority];
  let score = QUADRANT_WEIGHT[quadrant.key] + PRIORITY_WEIGHT[priority];
  if (action.due < today) {
    const late = dayDiff(today, action.due);
    score += 20 + Math.min(10, late * 2);
    reasons.push(`Terlambat H+${late}`);
  } else if (action.due <= shiftDay(today, 2)) {
    score += 10;
    const left = dayDiff(action.due, today);
    reasons.push(left === 0 ? 'Tenggat hari ini' : `Tenggat H-${left}`);
  }
  if (action.status === 'blocked') {
    score += 15;
    reasons.push('Terhambat');
  }
  return { score, reasons, quadrant };
}

/** Counts for the summary chips above the matrix. An action can be counted under several signals. */
export function summarizeActionAttention(actions, today = localDay()) {
  const open = actions.filter((a) => a.status !== 'done');
  return {
    late: open.filter((a) => a.due < today).length,
    blocked: open.filter((a) => a.status === 'blocked').length,
    soon: open.filter((a) => a.due >= today && a.due <= shiftDay(today, 2)).length,
    unrated: open.filter((a) => classifyActionQuadrant(a).key === 'unrated').length,
  };
}

/** What each 1-5 score on an issue means, shown in the form so the numbers are not guesses. */
export const ISSUE_SCORE_SCALES = {
  impact: { label: 'Dampak Bisnis (Impact)', levels: ['Sangat kecil', 'Kecil', 'Sedang', 'Besar', 'Sangat besar (mengancam target Area)'] },
  urgency: { label: 'Mendesak (Urgency)', levels: ['Bisa menunggu', 'Dalam bulan ini', 'Dalam 2 minggu', 'Minggu ini', 'Hari ini / menghambat operasional'] },
  readiness: { label: 'Kesiapan Data/Tim', levels: ['Belum siap', 'Baru sebagian kecil', 'Sebagian siap', 'Hampir siap', 'Siap dieksekusi sekarang'] },
  effort: { label: 'Beban Usaha (Effort)', levels: ['Sangat ringan (hitungan jam)', 'Ringan (beberapa hari)', 'Sedang (1–2 minggu)', 'Berat (lintas tim)', 'Sangat berat (lintas fungsi / anggaran)'] },
};

export function issueAgeDays(issue, today = localDay()) {
  return issue.createdAt ? Math.max(0, dayDiff(today, issue.createdAt)) : null;
}

/** Counts for the chips above the issue register (active issues only). */
export function summarizeIssueAttention(state, today = localDay()) {
  const active = state.issues.filter((i) => i.status !== 'closed');
  const withAction = new Set(state.actions.map((a) => a.issue));
  return {
    overdue: active.filter((i) => i.due < today).length,
    noAction: active.filter((i) => !withAction.has(i.id)).length,
    review: active.filter((i) => i.status === 'review').length,
    blocked: active.filter((i) => i.status === 'blocked').length,
  };
}

export function matchesIssueAttention(issue, key, today, withAction) {
  if (!key) return true;
  if (issue.status === 'closed') return false;
  if (key === 'overdue') return issue.due < today;
  if (key === 'noAction') return !withAction.has(issue.id);
  if (key === 'review') return issue.status === 'review';
  if (key === 'blocked') return issue.status === 'blocked';
  return true;
}

export const ISSUE_SORTS = {
  priority: 'Prioritas (bawaan)',
  due: 'Tenggat terdekat',
  oldest: 'Paling lama (umur)',
  newest: 'Terbaru dicatat',
};

export function sortIssues(list, mode) {
  if (mode === 'due') return list.slice().sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id));
  if (mode === 'oldest') return list.slice().sort((a, b) => (a.createdAt || '9').localeCompare(b.createdAt || '9') || a.id.localeCompare(b.id));
  if (mode === 'newest') return list.slice().sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '') || b.id.localeCompare(a.id));
  return list;
}

const TITLE_STOPWORDS = new Set(['yang', 'dan', 'di', 'ke', 'dari', 'untuk', 'pada', 'belum', 'dengan', 'the', 'of', 'batch', 'agent']);
function titleTokens(text) {
  return new Set(String(text || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !TITLE_STOPWORDS.has(w)));
}

/** Existing active issues that look like the one being drafted (same words, bonus for same location). */
export function findSimilarIssues(issues, { title, location }, { excludeId = null, limit = 3 } = {}) {
  const mine = titleTokens(title);
  if (mine.size < 2) return [];
  const loc = String(location || '').trim().toLowerCase();
  return issues
    .filter((i) => i.id !== excludeId && i.status !== 'closed')
    .map((issue) => {
      const theirs = titleTokens(issue.title);
      let shared = 0;
      mine.forEach((w) => { if (theirs.has(w)) shared += 1; });
      const union = mine.size + theirs.size - shared;
      const sameLocation = Boolean(loc) && String(issue.location || '').trim().toLowerCase() === loc;
      return { issue, similarity: (union ? shared / union : 0) + (sameLocation ? 0.15 : 0), sameLocation };
    })
    .filter((m) => m.similarity >= 0.5)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, limit);
}

/** Per location: active issues per source type, flagging sites that rely on a single source. */
export function summarizeLocationCoverage(issues) {
  const byLocation = new Map();
  issues.filter((i) => i.status !== 'closed').forEach((issue) => {
    const row = byLocation.get(issue.location) || { location: issue.location, total: 0, bySource: {} };
    row.total += 1;
    row.bySource[issue.sourceType] = (row.bySource[issue.sourceType] || 0) + 1;
    byLocation.set(issue.location, row);
  });
  return [...byLocation.values()]
    .map((row) => ({ ...row, singleSource: row.total >= 2 && Object.keys(row.bySource).length === 1 }))
    .sort((a, b) => b.total - a.total || a.location.localeCompare(b.location));
}

function csvCell(value) {
  const text = String(value ?? '');
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text; // block spreadsheet formula injection
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** CSV of the issue register as currently filtered (Excel-friendly, semicolon-free, UTF-8 BOM added by the caller). */
export function issuesToCsv(state, issues, today = localDay()) {
  const header = ['ID', 'Judul', 'Kategori', 'Lokasi', 'Sumber', 'Akar Masalah', 'Prioritas', 'Skor', 'Status', 'Pemilik', 'Pemeriksa', 'Tenggat', 'Umur (hari)', 'Baseline', 'Target', 'Satuan', 'Jumlah Action'];
  const rows = issues.map((i) => [
    i.id, i.title, i.category, i.location, SOURCE_TYPES[i.sourceType]?.label || i.sourceType, i.rootCause || '',
    computeIssuePriority(i), computeIssueScore(i), ISSUE_STATUS[i.status]?.short || i.status,
    findUser(state.users, i.owner)?.name || '', findUser(state.users, i.reviewer)?.name || '',
    i.due, issueAgeDays(i, today) ?? '', i.baseline ?? '', i.target ?? '', i.unit || '',
    state.actions.filter((a) => a.issue === i.id).length,
  ]);
  return [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
}

export function getIssueActions(state, issueId) {
  return state.actions.filter((a) => a.issue === issueId);
}

export function getIssueEvaluations(state, issueId) {
  return state.evaluations
    .filter((e) => e.issue === issueId)
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
}

export function getLatestEvaluation(state, issueId) {
  return getIssueEvaluations(state, issueId)[0] || null;
}

/** True when a value is a real number (null, undefined and '' are "not filled", not zero). */
export function hasNumber(value) {
  return value !== null && value !== undefined && String(value).trim() !== '' && Number.isFinite(Number(value));
}

/**
 * Indikator hasil terukur is optional. An issue is measured only when it has a numeric target and a direction;
 * otherwise it closes on completed actions + evaluation evidence alone. Mirrors rules.has_measurable_target.
 */
export function hasMeasurableTarget(issue) {
  return Boolean(issue) && hasNumber(issue.target) && ['up', 'down'].includes(issue.direction);
}

/** Direction implied by baseline → target, or '' when it cannot be inferred. */
export function inferDirection(baseline, target) {
  if (!hasNumber(baseline) || !hasNumber(target) || Number(baseline) === Number(target)) return '';
  return Number(target) > Number(baseline) ? 'up' : 'down';
}

export function isTargetMet(issue, evaluation) {
  if (!evaluation || !hasNumber(evaluation.actual) || !hasMeasurableTarget(issue)) return false;
  return issue.direction === 'up' ? Number(evaluation.actual) >= Number(issue.target) : Number(evaluation.actual) <= Number(issue.target);
}

/** 0–100, or null when the issue has no measurable target (show "—"). */
export function computeOutcomeProgressPct(issue, latestEvaluation) {
  if (!hasMeasurableTarget(issue)) return null;
  if (!latestEvaluation || !hasNumber(latestEvaluation.actual)) return 0;
  if (isTargetMet(issue, latestEvaluation)) return 100;
  if (!hasNumber(issue.baseline)) return 0;
  const baseline = Number(issue.baseline);
  const target = Number(issue.target);
  const actual = Number(latestEvaluation.actual);
  const span = issue.direction === 'up' ? target - baseline : baseline - target;
  if (span <= 0) return 0;
  const gained = issue.direction === 'up' ? actual - baseline : baseline - actual;
  return Math.max(0, Math.min(99, Math.round((gained / span) * 100)));
}

export function computeIssueProgress(state, issueId) {
  const issue = state.issues.find((i) => i.id === issueId);
  const actions = getIssueActions(state, issueId);
  const checks = actions.flatMap((a) => a.checklist);
  const doneChecks = checks.filter((c) => c.done).length;
  const openChecks = checks.length - doneChecks;
  const doneActions = actions.filter((a) => a.status === 'done').length;
  const latestEval = getLatestEvaluation(state, issueId);
  const checklistPct = checks.length ? Math.round((doneChecks / checks.length) * 100) : 0;
  const outcomePct = issue ? computeOutcomeProgressPct(issue, latestEval) : 0;

  return {
    totalActions: actions.length,
    doneActions,
    openActions: actions.length - doneActions,
    totalChecks: checks.length,
    doneChecks,
    openChecks,
    checklistPct,
    latestEval,
    outcomePct,
    measurable: hasMeasurableTarget(issue),
    targetMet: issue ? isTargetMet(issue, latestEval) : false,
  };
}

export function getClosingErrors(state, issueId) {
  const issue = state.issues.find((x) => x.id === issueId);
  if (!issue) return ['Issue tidak ditemukan.'];
  const errors = [];
  const actions = getIssueActions(state, issueId);
  const latestEval = getLatestEvaluation(state, issueId);

  if (!actions.length) {
    errors.push('Tambahkan minimal 1 action improvement beserta PIC.');
  }
  if (actions.some((x) => x.status !== 'done' || !x.checklist.length || x.checklist.some((c) => !c.done))) {
    errors.push('Seluruh action dan item checklist PIC harus diselesaikan (100% close).');
  }
  if (!latestEval || !String(latestEval.evidence || '').trim()) {
    errors.push('Catat evaluasi hasil terbaru lengkap dengan bukti pengukuran.');
  }
  if (latestEval && hasMeasurableTarget(issue) && !isTargetMet(issue, latestEval)) {
    errors.push(
      `Aktual evaluasi (${hasNumber(latestEval.actual) ? latestEval.actual : '—'} ${issue.unit || ''}) belum mencapai target (${issue.direction === 'up' ? '≥' : '≤'} ${issue.target} ${issue.unit || ''}).`.replace(/ +\)/g, ')')
    );
  }
  return errors;
}

/**
 * Who may create issues: the OM (assigns to anyone reporting directly to them) and Koordinator (SPV, assigns to their
 * own team). The creator automatically becomes the close reviewer. Mirrors backend/app/domain/rules.py.
 */
export const ISSUE_CREATOR_ROLES = ['OM', 'SPV'];

export function canCreateIssue(actor) {
  return Boolean(actor) && ISSUE_CREATOR_ROLES.includes(actor.role);
}

/** Names listed in a free-text "melapor ke" field, e.g. "Harry Kurniawan R & Azhrina N" or "A / B". */
export function reportsToNames(text) {
  return String(text || '')
    .split(/\s*(?:\/|&|,|\bdan\b)\s*/i)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

/** Old free-text "melapor ke" (names) -> account IDs. */
export function resolveManagerNames(text, users, selfId = null) {
  const byName = new Map(users.map((u) => [String(u.name || '').trim().toLowerCase(), u.id]));
  const ids = [];
  for (const name of reportsToNames(text)) {
    const id = byName.get(name);
    if (id && id !== selfId && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

/** Atasan langsung as account IDs (stored), falling back to the old name text when not converted yet. */
export function managerIdsOf(user, users) {
  if (Array.isArray(user?.managerIds)) return user.managerIds;
  return resolveManagerNames(user?.reportsTo, users, user?.id);
}

/** Active, non-admin users whose direct manager (atasan langsung) is this person. */
export function directReports(users, manager) {
  if (!manager?.id) return [];
  return users.filter((u) => u.id !== manager.id && u.isActive !== false && u.role !== 'Admin' && managerIdsOf(u, users).includes(manager.id));
}

/** The manager plus everyone below them in the reporting line (Koordinator → TL/Support → …). */
export function teamTree(users, manager) {
  if (!manager) return [];
  const seen = new Set([manager.id]);
  const out = [manager];
  for (let i = 0; i < out.length; i += 1) {
    for (const u of directReports(users, out[i])) {
      if (!seen.has(u.id)) { seen.add(u.id); out.push(u); }
    }
  }
  return out;
}

export function canManageIssue(issue, actor) {
  if (!issue || !actor) return false;
  // Analyst memantau data & memberi catatan, tetapi tidak mengelola issue orang lain.
  return ['Admin', 'OM', 'Management'].includes(actor.role) || issue.owner === actor.id;
}

/**
 * Numbers shown on the sidebar. A badge means "something is waiting for YOU", so counts are scoped to what the
 * actor can act on instead of workspace totals:
 * - mapping: active issues they manage that still have no action improvement
 * - evalDue: active issues they manage whose scheduled evaluation is due (review-locked issues are paused)
 * - activeTotal: all open issues, only used as context in the tooltip
 */
/** One definition of "evaluation due" for the sidebar badge and the Evaluasi Berkala list. */
export function isEvaluationDue(issue, today = localDay()) {
  return issue.status !== 'closed' && issue.status !== 'review' && Boolean(issue.nextReview) && issue.nextReview <= today;
}

export function computeNavBadges(state, actor, today = localDay()) {
  const active = state.issues.filter((i) => i.status !== 'closed');
  const mine = active.filter((i) => canManageIssue(i, actor));
  const withAction = new Set(state.actions.map((a) => a.issue));
  return {
    activeTotal: active.length,
    mapping: mine.filter((i) => i.status === 'open' && !withAction.has(i.id)).length,
    evalDue: mine.filter((i) => isEvaluationDue(i, today)).length,
  };
}

export function canApproveClose(issue, actor) {
  if (!issue || !actor) return false;
  return ['Admin', 'OM', 'Management'].includes(actor.role) || issue.reviewer === actor.id;
}

export function canEditAction(issue, action, actor) {
  if (!issue || !action || !actor) return false;
  return canManageIssue(issue, actor) || action.pic === actor.id;
}

export function computeEvaluationHealth(state, today = localDay()) {
  // Pending approval is tracked separately; its next evaluation is paused.
  const active = state.issues.filter((i) => !['closed', 'review'].includes(i.status));
  const overdueIssues = active.filter((i) => i.nextReview < today);
  const dueTodayIssues = active.filter((i) => i.nextReview === today);
  const onScheduleCount = active.length - overdueIssues.length;
  const consistencyPct = active.length ? Math.round((onScheduleCount / active.length) * 100) : 100;

  const byCadence = [1, 7, 14].map((c) => {
    const subset = active.filter((i) => i.cadence === c);
    const overdue = subset.filter((i) => i.nextReview < today).length;
    const dueSoon = subset.filter((i) => i.nextReview >= today && i.nextReview <= shiftDay(today, c === 1 ? 0 : 3)).length;
    return {
      cadence: c,
      ...CADENCE_OPTIONS[c],
      total: subset.length,
      overdue,
      dueSoon,
      evaluatedCount: subset.filter((i) => state.evaluations.some((e) => e.issue === i.id)).length,
    };
  });

  return {
    activeTotal: active.length,
    overdueCount: overdueIssues.length,
    dueTodayCount: dueTodayIssues.length,
    onScheduleCount,
    consistencyPct,
    byCadence,
  };
}

export function computePicSummary(state, today = localDay()) {
  const activeIssueIds = new Set(state.issues.filter((i) => i.status !== 'closed').map((i) => i.id));
  const issueMap = new Map(state.issues.map((i) => [i.id, i]));

  return state.users.map((u) => {
    const myActions = state.actions.filter((a) => a.pic === u.id);
    const activeActions = myActions.filter((a) => activeIssueIds.has(a.issue) && a.status !== 'done');
    const doneActions = myActions.filter((a) => a.status === 'done');
    const allChecks = myActions.filter((a) => activeIssueIds.has(a.issue)).flatMap((a) => a.checklist);
    const openChecks = allChecks.filter((c) => !c.done).length;
    const closedChecks = allChecks.filter((c) => c.done).length;

    const overdueActions = activeActions.filter((a) => a.due < today);
    const blockedActions = activeActions.filter((a) => a.status === 'blocked');
    const highImpactActions = activeActions.filter((a) => (a.impactLevel || 'medium') === 'high');
    const staleActions = activeActions.filter((a) => {
      const parent = issueMap.get(a.issue);
      const maxGap = parent ? parent.cadence : 7;
      return dayDiff(today, a.updatedAt) >= maxGap;
    });

    const ownedIssues = state.issues.filter((i) => i.owner === u.id && i.status !== 'closed');
    const pendingReviews = state.issues.filter(
      (i) => (i.reviewer === u.id || u.role === 'OM') && i.status === 'review' && i.closure?.requestedBy !== u.id
    );

    const latestStamp = myActions
      .map((a) => a.updatedAt)
      .filter(Boolean)
      .sort()
      .pop() || null;

    return {
      user: u,
      totalActions: myActions.length,
      activeActionsCount: activeActions.length,
      doneActionsCount: doneActions.length,
      openChecks,
      closedChecks,
      totalChecks: allChecks.length,
      checkPct: allChecks.length ? Math.round((closedChecks / allChecks.length) * 100) : 100,
      overdueCount: overdueActions.length,
      blockedCount: blockedActions.length,
      highImpactCount: highImpactActions.length,
      staleCount: staleActions.length,
      ownedIssuesCount: ownedIssues.length,
      pendingApprovalsCount: pendingReviews.length,
      lastUpdateAt: latestStamp,
    };
  });
}

export function generateReminders(state, today = localDay()) {
  const list = [];
  const activeIssues = state.issues.filter((i) => i.status !== 'closed');

  for (const issue of activeIssues) {
    const prio = computeIssuePriority(issue);
    const actions = getIssueActions(state, issue.id);
    // Supervisors of an issue: its owner (SPV/TL in charge) and its reviewer (usually the OM).
    const watchers = (picId) => [issue.owner, issue.reviewer].filter((id, i, arr) => id && id !== picId && arr.indexOf(id) === i);

    if (issue.status === 'open' && !actions.length) {
      const ageDays = issue.createdAt ? dayDiff(today, issue.createdAt) : 0;
      list.push({
        id: `REM-NOACT-${issue.id}`,
        kind: 'no_action',
        severity: ageDays >= 2 ? 1 : 2,
        badge: 'Belum Ada Action',
        issueId: issue.id,
        issueTitle: issue.title,
        actionId: null,
        picId: issue.owner,
        escalateTo: ageDays >= 3 ? watchers(issue.owner) : [],
        due: (issue.createdAt || today).slice(0, 10),
        priority: prio,
        quadrant: 'Pemetaan',
        headline: `Tentukan action untuk: ${issue.title}`,
        detail: `Issue sudah dipetakan${ageDays ? ` ${ageDays} hari lalu` : ''} tetapi belum ada action improvement & PIC. Tanpa action, issue ini mudah terlupa.`,
      });
    }

    for (const action of actions) {
      if (action.status === 'done') continue;
      const openChecks = action.checklist.filter((c) => !c.done);
      const quad = classifyActionQuadrant(action);

      if (action.due < today) {
        const lateDays = dayDiff(today, action.due);
        list.push({
          id: `REM-OVER-${action.id}`,
          kind: 'overdue',
          severity: 0,
          badge: `Terlambat H+${lateDays}`,
          issueId: issue.id,
          issueTitle: issue.title,
          actionId: action.id,
          picId: action.pic,
          escalateTo: watchers(action.pic),
          due: action.due,
          priority: prio,
          quadrant: quad.label,
          headline: `${action.title}`,
          detail: `${openChecks.length} checklist belum close (misal: "${openChecks[0]?.text || 'Update status'}"). Segera konfirmasi progres atau eskalasi.`,
        });
      } else if (action.due <= shiftDay(today, 2)) {
        const left = dayDiff(action.due, today);
        list.push({
          id: `REM-SOON-${action.id}`,
          kind: 'due_soon',
          severity: 1,
          badge: left === 0 ? 'Jatuh Tempo Hari Ini' : `H-${left} Tenggat`,
          issueId: issue.id,
          issueTitle: issue.title,
          actionId: action.id,
          picId: action.pic,
          escalateTo: [],
          due: action.due,
          priority: prio,
          quadrant: quad.label,
          headline: `${action.title}`,
          detail: `Tenggat ${left === 0 ? 'hari ini' : `${left} hari lagi`}; sisa ${openChecks.length} checklist terbuka.`,
        });
      }

      if (action.extension) {
        list.push({
          id: `REM-EXT-${action.id}`,
          kind: 'extension_request',
          severity: 1,
          badge: 'Perpanjangan Menunggu Keputusan',
          issueId: issue.id,
          issueTitle: issue.title,
          actionId: action.id,
          picId: issue.owner !== action.extension.by ? issue.owner : issue.reviewer,
          requesterId: action.extension.by,
          escalateTo: [],
          due: action.due,
          priority: prio,
          quadrant: quad.label,
          headline: `Perpanjangan tenggat: ${action.title}`,
          detail: `Diajukan ${action.due} → ${action.extension.due}. Alasan: ${action.extension.reason}`,
        });
      }

      if (action.status === 'blocked') {
        list.push({
          id: `REM-BLK-${action.id}`,
          kind: 'blocked',
          severity: 0,
          badge: 'Terhambat / Eskalasi',
          issueId: issue.id,
          issueTitle: issue.title,
          actionId: action.id,
          picId: action.pic,
          escalateTo: watchers(action.pic),
          due: action.due,
          priority: prio,
          quadrant: quad.label,
          headline: `Kendala pada ${action.title}`,
          detail: `Blocker: "${action.blocker || 'Belum dirinci'}". Perlu tindak lanjut / bantuan SPV atau OM.`,
        });
      }

      const staleDays = dayDiff(today, action.updatedAt);
      if (staleDays >= issue.cadence) {
        list.push({
          id: `REM-STALE-${action.id}`,
          kind: 'stale_update',
          severity: 2,
          badge: `Belum Update ${staleDays} Hari`,
          issueId: issue.id,
          issueTitle: issue.title,
          actionId: action.id,
          picId: action.pic,
          escalateTo: staleDays >= issue.cadence * 2 ? watchers(action.pic) : [issue.owner].filter((id) => id !== action.pic),
          due: action.updatedAt.slice(0, 10),
          priority: prio,
          quadrant: quad.label,
          headline: `${action.title}`,
          detail: `Melewati ritme update ${CADENCE_OPTIONS[issue.cadence]?.label || 'berkala'} (${issue.cadence} hari). Jangan sampai kehilangan momentum.`,
        });
      }
    }

    if (issue.status !== 'review' && issue.nextReview <= today) {
      const lateEval = dayDiff(today, issue.nextReview);
      list.push({
        id: `REM-EVAL-${issue.id}`,
        kind: 'eval_due',
        severity: lateEval > 0 ? 1 : 2,
        badge: lateEval > 0 ? `Evaluasi Terlambat H+${lateEval}` : 'Jadwal Evaluasi Hari Ini',
        issueId: issue.id,
        issueTitle: issue.title,
        actionId: null,
        picId: issue.owner,
        escalateTo: lateEval > 0 ? watchers(issue.owner) : [],
        due: issue.nextReview,
        priority: prio,
        quadrant: CADENCE_OPTIONS[issue.cadence]?.label || 'Weekly',
        headline: `Evaluasi ${CADENCE_OPTIONS[issue.cadence]?.label}: ${issue.title}`,
        detail: hasMeasurableTarget(issue)
          ? `Ukur aktual "${issue.metric || 'indikator hasil'}" terhadap target ${issue.direction === 'up' ? '≥' : '≤'} ${issue.target}${issue.unit ? ` ${issue.unit}` : ''} dan putuskan langkah lanjut.`
          : 'Catat perkembangan & bukti hasil action, lalu putuskan langkah lanjut.',
      });
    }

    if (issue.status === 'review') {
      list.push({
        id: `REM-CLOSE-${issue.id}`,
        kind: 'approval_waiting',
        severity: 1,
        badge: 'Menunggu Approval Close',
        issueId: issue.id,
        issueTitle: issue.title,
        actionId: null,
        picId: issue.reviewer,
        escalateTo: [],
        due: issue.due,
        priority: prio,
        quadrant: 'Verifikasi',
        headline: `Verifikasi penutupan: ${issue.title}`,
        detail: `Seluruh checklist & target telah diajukan close. Mohon review bukti hasil sebelum ditutup resmi.`,
      });
    }
  }

  const prioRank = { P1: 0, P2: 1, P3: 2 };
  return list.sort(
    (a, b) =>
      a.severity - b.severity ||
      (prioRank[a.priority] ?? 9) - (prioRank[b.priority] ?? 9) ||
      a.due.localeCompare(b.due)
  );
}

/**
 * Split reminders into what the user must do themself and what they should watch for their team.
 * `mine`: the user is the PIC/owner/reviewer responsible. `team`: escalated to the user as supervisor.
 */
export function remindersForUser(reminders, userId) {
  const mine = reminders.filter((r) => r.picId === userId);
  const team = reminders.filter((r) => r.picId !== userId && (r.escalateTo || []).includes(userId));
  return { mine, team };
}

export function composeAiReminderDraft({ state, targetPicId = 'all', tone = 'collaborative', today = localDay() }) {
  const reminders = generateReminders(state, today);
  const filtered = targetPicId === 'all' ? reminders : reminders.filter((r) => r.picId === targetPicId);
  const dateLabel = formatDateID(today);

  if (targetPicId !== 'all') {
    const pic = findUser(state.users, targetPicId);
    const picSummary = computePicSummary(state, today).find((s) => s.user.id === targetPicId);
    const greeting =
      tone === 'firm'
        ? `Halo *${pic.name}*, mohon perhatian dan update segera untuk tindak lanjut operasional per *${dateLabel}*:`
        : tone === 'escalation'
          ? `Halo *${pic.name}*, berikut item prioritas & eskalasi yang perlu kita selesaikan bersama hari ini (*${dateLabel}*):`
          : `Selamat pagi *${pic.name}*, sekadar pengingat ramah (*AI Momentum Tracker* · ${dateLabel}) agar progres kita tetap terjaga:`;

    if (!filtered.length) {
      return `${greeting}\n\n✅ *Status Aman!* Seluruh tenggat action dan jadwal evaluasi Anda saat ini terkendali (${picSummary?.closedChecks || 0}/${picSummary?.totalChecks || 0} checklist telah close). Terima kasih sudah menjaga konsistensi eksekusi!`;
    }

    const lines = filtered.slice(0, 6).map((r, idx) => {
      return `${idx + 1}. *[${r.badge}]* (${r.issueId} · ${r.priority}) — *${r.headline}*\n   ↳ _${r.detail}_`;
    });

    const footer =
      tone === 'firm'
        ? `\n📊 Ringkasan Checklist Anda: *${picSummary?.openChecks || 0} belum selesai* | *${picSummary?.closedChecks || 0} sudah close*.\nMohon update checklist & kendala sebelum briefing sore ini. Terima kasih.`
        : `\n📊 Status Checklist Anda: *${picSummary?.openChecks || 0} terbuka* · *${picSummary?.closedChecks || 0} sudah close*.\nJika ada blocker (misal menunggu HR/IT/Data), segera catat di sistem supaya bisa dibantu eskalasi oleh SPV/OM. Semangat!`;

    return `${greeting}\n\n${lines.join('\n\n')}\n${footer}`;
  }

  // Team-wide morning briefing summary
  const evalHealth = computeEvaluationHealth(state, today);
  const overdueCount = reminders.filter((r) => r.kind === 'overdue').length;
  const blockedCount = reminders.filter((r) => r.kind === 'blocked').length;
  const evalDueCount = reminders.filter((r) => r.kind === 'eval_due').length;

  const byPic = new Map();
  for (const r of filtered) {
    if (!byPic.has(r.picId)) byPic.set(r.picId, []);
    byPic.get(r.picId).push(r);
  }

  const picBlocks = Array.from(byPic.entries()).map(([picId, items]) => {
    const u = findUser(state.users, picId);
    const topItems = items
      .slice(0, 3)
      .map((it) => `  • [${it.badge}] ${it.issueId}: ${it.headline}`)
      .join('\n');
    const extra = items.length > 3 ? `\n  • _(+${items.length - 3} item lainnya)_` : '';
    return `👤 *${u.name}* (${u.role}):\n${topItems}${extra}`;
  });

  return [
    `📌 *REKAP BRIEFING & REMINDER OPERATIONAL COLLECTION*`,
    `🗓️ Tanggal: *${dateLabel}* | Jadwal Evaluasi Terkendali: *${evalHealth.consistencyPct}%*`,
    `⚠️ Sorotan: *${overdueCount} Terlambat* · *${blockedCount} Terhambat* · *${evalDueCount} Jadwal Evaluasi*`,
    `────────────────────────`,
    picBlocks.length ? picBlocks.join('\n\n') : '✅ Tidak ada item terlambat atau mendesak hari ini.',
    `────────────────────────`,
    `💡 _Fokuskan eksekusi pada action *Kerjakan Dulu* & issue *P1* terlebih dahulu, serta pastikan setiap checklist yang sudah selesai di-update agar tidak terlewat._`,
  ].join('\n');
}

export function validateWorkspaceState(candidate) {
  if (!candidate || typeof candidate !== 'object') {
    throw new Error('File JSON tidak valid.');
  }
  if (![1, 2].includes(candidate.schema)) {
    throw new Error('Versi skema backup tidak dikenali.');
  }
  for (const key of ['issues', 'actions', 'evaluations', 'logs']) {
    if (!Array.isArray(candidate[key]) || candidate[key].length > 10000) {
      throw new Error(`Koleksi "${key}" tidak valid.`);
    }
  }
  if (candidate.users && (!Array.isArray(candidate.users) || candidate.users.length === 0)) {
    throw new Error('Daftar pengguna/PIC tidak boleh kosong.');
  }

  const users = candidate.users || [];
  if (new Set(users.map((u) => u.id)).size !== users.length || users.some((u) => !u.id || !String(u.name || '').trim() || !Object.hasOwn(ROLES, u.role))) {
    throw new Error('Identitas atau peran PIC tidak valid/duplikat.');
  }
  const userIds = new Set(users.map((u) => u.id));
  const issueIds = new Set();

  for (const i of candidate.issues) {
    if (!i.id || issueIds.has(i.id)) throw new Error('ID issue kosong atau duplikat.');
    issueIds.add(i.id);
    for (const f of ['title', 'category', 'location', 'evidence', 'closeCriteria']) {
      if (typeof i[f] !== 'string' || !i[f].trim()) throw new Error(`Field issue "${f}" wajib diisi.`);
    }
    if (!Object.hasOwn(ISSUE_STATUS, i.status)) throw new Error(`Status issue tidak valid: ${i.status}`);
    if (userIds.size && (!userIds.has(i.owner) || !userIds.has(i.reviewer))) {
      throw new Error(`PIC pemilik/pemeriksa pada ${i.id} tidak terdaftar.`);
    }
    if (i.owner === i.reviewer) throw new Error(`Pemilik dan pemeriksa ${i.id} harus berbeda.`);
    if (!['up', 'down', '', null, undefined].includes(i.direction) || ![1, 7, 14].includes(Number(i.cadence))) {
      throw new Error(`Arah target atau ritme evaluasi pada ${i.id} tidak valid.`);
    }
    if (!validDay(i.due) || !validDay(i.nextReview)) {
      throw new Error(`Format tanggal pada ${i.id} tidak valid.`);
    }
    if ([i.baseline, i.target].some((v) => v !== null && v !== undefined && v !== '' && !Number.isFinite(Number(v)))) {
      throw new Error(`Baseline/target pada ${i.id} harus berupa angka.`);
    }
  }

  const actionIds = new Set();
  for (const a of candidate.actions) {
    if (!a.id || actionIds.has(a.id) || !issueIds.has(a.issue)) {
      throw new Error('Action tidak valid atau kehilangan referensi issue.');
    }
    actionIds.add(a.id);
    if (!String(a.title || '').trim()) throw new Error(`Judul action ${a.id} wajib diisi.`);
    if (userIds.size && !userIds.has(a.pic)) throw new Error(`PIC pada action ${a.id} tidak terdaftar.`);
    if (!Object.hasOwn(ACTION_STATUS, a.status) || !validDay(a.due)) {
      throw new Error(`Status atau tenggat pada action ${a.id} tidak valid.`);
    }
    if (!Array.isArray(a.checklist) || a.checklist.length === 0) {
      throw new Error(`Action ${a.id} harus memiliki minimal 1 item checklist.`);
    }
    if (new Set(a.checklist.map((c) => c.id)).size !== a.checklist.length || a.checklist.some((c) => !c.id || !String(c.text || '').trim() || typeof c.done !== 'boolean')) {
      throw new Error(`Checklist pada ${a.id} tidak valid atau duplikat.`);
    }
    if (a.status === 'done' && a.checklist.some((c) => !c.done)) {
      throw new Error(`Action ${a.id} berstatus selesai tetapi masih ada checklist yang belum dicentang.`);
    }
    if (a.status === 'blocked' && !String(a.blocker || '').trim()) {
      throw new Error(`Action ${a.id} terhambat wajib mencantumkan alasan kendala.`);
    }
  }

  const evaluationIds = new Set();
  for (const e of candidate.evaluations) {
    if (evaluationIds.has(e.id)) throw new Error('ID evaluasi duplikat.');
    evaluationIds.add(e.id);
    if (!e.id || !issueIds.has(e.issue) || (e.actual !== null && e.actual !== undefined && e.actual !== '' && !Number.isFinite(Number(e.actual))) || !validDay(e.nextReview)) {
      throw new Error('Data evaluasi tidak valid.');
    }
  }

  return true;
}

export function normalizeLegacyOrV2State(rawState, fallbackUsers) {
  if (!rawState || ![1, 2].includes(rawState.schema) || !['issues', 'actions', 'evaluations', 'logs'].every((k) => Array.isArray(rawState[k]))) {
    throw new Error('Struktur atau versi backup tidak valid.');
  }
  const users = Array.isArray(rawState.users) && rawState.users.length ? rawState.users : fallbackUsers;
  const issues = rawState.issues.map((i) => ({
    sourceType: 'data_tools',
    sourceDetail: 'Data & Observasi Operasional',
    rootCause: 'Metode / Alur Kerja Belum Standar',
    ...i,
  }));
  const actions = rawState.actions.map((a) => ({
    impactLevel: 'high',
    effortLevel: 'medium',
    expectedImpact: 'Mendukung pencapaian indikator target pada issue terkait.',
    ...a,
  }));
  const normalized = {
    ...rawState,
    schema: 2,
    users,
    issues,
    actions,
  };
  validateWorkspaceState(normalized);
  return normalized;
}
