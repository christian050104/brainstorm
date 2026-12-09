export const STORAGE_KEY = 'momentum-ops-tracker-v3';

export const ROLES = {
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
  'Kapasitas / Pemenuhan SDM',
  'Metode / Alur Kerja Belum Standar',
  'Keterlambatan Data / Akses Tools',
  'Disiplin Eksekusi & Follow-up',
  'Ketergantungan Pihak Lain (HR / IT / Klien)',
];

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
    label: 'Quick Win',
    subtitle: 'Dampak Besar · Eksekusi Cepat',
    order: 1,
    badge: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    recommendation: 'Eksekusi pertama! Dampak tinggi bagi operasional dengan hambatan rendah.',
  },
  strategic: {
    key: 'strategic',
    label: 'Major Impact',
    subtitle: 'Dampak Besar · Butuh Kawalan Ketat',
    order: 2,
    badge: 'bg-indigo-100 text-indigo-800 border-indigo-300',
    recommendation: 'Pecah jadi checklist bertahap & kawal eskalasi agar tidak kehilangan momentum.',
  },
  tactical: {
    key: 'tactical',
    label: 'Taktis / Rutin',
    subtitle: 'Dampak Sedang · Eksekusi Ringan',
    order: 3,
    badge: 'bg-sky-100 text-sky-800 border-sky-200',
    recommendation: 'Delegasikan ke PIC harian dan pantau lewat checklist rutin.',
  },
  reconsider: {
    key: 'reconsider',
    label: 'Pendukung / Tinjau Ulang',
    subtitle: 'Dampak Kecil · Usaha Lebih Tinggi',
    order: 4,
    badge: 'bg-slate-100 text-slate-700 border-slate-300',
    recommendation: 'Jangan menyita fokus tim kecil sebelum Quick Win & Major Impact tuntas.',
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

export function computeIssueScore(issue) {
  const effort = Math.max(Number(issue.effort) || 1, 1);
  return ((Number(issue.impact) || 1) + (Number(issue.urgency) || 1) + (Number(issue.readiness) || 1)) / effort;
}

export function computeIssuePriority(issue) {
  if (issue.impact >= 4 && issue.urgency >= 4) return 'P1';
  if (issue.impact >= 3 || issue.urgency >= 4) return 'P2';
  return 'P3';
}

export function classifyActionQuadrant(action) {
  const impact = action.impactLevel || 'medium';
  const effort = action.effortLevel || 'medium';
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

export function isTargetMet(issue, evaluation) {
  if (!evaluation || evaluation.actual === '' || evaluation.actual == null || !Number.isFinite(Number(evaluation.actual))) return false;
  return issue.direction === 'up' ? Number(evaluation.actual) >= Number(issue.target) : Number(evaluation.actual) <= Number(issue.target);
}

export function computeOutcomeProgressPct(issue, latestEvaluation) {
  if (!latestEvaluation || !Number.isFinite(Number(latestEvaluation.actual))) return 0;
  if (isTargetMet(issue, latestEvaluation)) return 100;
  const span = issue.direction === 'up' ? issue.target - issue.baseline : issue.baseline - issue.target;
  if (span <= 0) return isTargetMet(issue, latestEvaluation) ? 100 : 0;
  const gained =
    issue.direction === 'up' ? latestEvaluation.actual - issue.baseline : issue.baseline - latestEvaluation.actual;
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
  if (latestEval && !isTargetMet(issue, latestEval)) {
    errors.push(
      `Aktual evaluasi (${latestEval.actual} ${issue.unit}) belum mencapai target (${issue.direction === 'up' ? '≥' : '≤'} ${issue.target} ${issue.unit}).`
    );
  }
  return errors;
}

export function canManageIssue(issue, actor) {
  if (!issue || !actor) return false;
  return ['OM', 'Management', 'Analyst'].includes(actor.role) || issue.owner === actor.id;
}

export function canApproveClose(issue, actor) {
  if (!issue || !actor) return false;
  return ['OM', 'Management'].includes(actor.role) || issue.reviewer === actor.id;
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
          due: action.due,
          priority: prio,
          quadrant: quad.label,
          headline: `${action.title}`,
          detail: `Tenggat ${left === 0 ? 'hari ini' : `${left} hari lagi`}; sisa ${openChecks.length} checklist terbuka.`,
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
        due: issue.nextReview,
        priority: prio,
        quadrant: CADENCE_OPTIONS[issue.cadence]?.label || 'Weekly',
        headline: `Evaluasi ${CADENCE_OPTIONS[issue.cadence]?.label}: ${issue.title}`,
        detail: `Ukur aktual "${issue.metric}" terhadap target ${issue.direction === 'up' ? '≥' : '≤'} ${issue.target} ${issue.unit} dan putuskan langkah lanjut.`,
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
    `💡 _Fokuskan eksekusi pada Action berlabel *Quick Win* & *P1* terlebih dahulu, serta pastikan setiap checklist yang sudah selesai di-update agar tidak terlewat._`,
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
    for (const f of ['title', 'category', 'location', 'metric', 'unit', 'evidence', 'closeCriteria']) {
      if (typeof i[f] !== 'string' || !i[f].trim()) throw new Error(`Field issue "${f}" wajib diisi.`);
    }
    if (!Object.hasOwn(ISSUE_STATUS, i.status)) throw new Error(`Status issue tidak valid: ${i.status}`);
    if (userIds.size && (!userIds.has(i.owner) || !userIds.has(i.reviewer))) {
      throw new Error(`PIC pemilik/pemeriksa pada ${i.id} tidak terdaftar.`);
    }
    if (i.owner === i.reviewer) throw new Error(`Pemilik dan pemeriksa ${i.id} harus berbeda.`);
    if (!['up', 'down'].includes(i.direction) || ![1, 7, 14].includes(Number(i.cadence))) {
      throw new Error(`Arah target atau ritme evaluasi pada ${i.id} tidak valid.`);
    }
    if (!validDay(i.due) || !validDay(i.nextReview)) {
      throw new Error(`Format tanggal pada ${i.id} tidak valid.`);
    }
    if (!Number.isFinite(Number(i.baseline)) || !Number.isFinite(Number(i.target))) {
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
    if (!e.id || !issueIds.has(e.issue) || !Number.isFinite(Number(e.actual)) || !validDay(e.nextReview)) {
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

export function exportWorkspaceCsv(state, today = localDay(), snapshotAt = new Date().toISOString()) {
  const escapeCsv = (value) => {
    let text = String(value ?? '').replace(/\r?\n/g, ' ');
    // Spreadsheet programs must treat user-entered formulas as text.
    if (typeof value === 'string' && /^[\s]*[=+@-]/.test(text)) text = "'" + text;
    return /[",;\t]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const headers = [
    'ID Issue', 'Judul Issue', 'Prioritas Issue', 'Skor Prioritas', 'Status Issue',
    'Kategori', 'Lokasi / Site', 'Sumber Temuan', 'Detail Tools / Interview', 'Akar Masalah',
    'Pemilik Issue', 'Pemeriksa Close', 'Tenggat Issue', 'Ritme Evaluasi', 'Jadwal Evaluasi Berikutnya',
    'Indikator', 'Baseline', 'Aktual Terbaru', 'Arah Target', 'Target', 'Satuan',
    'Evaluasi Terbaru Pada', 'Bukti Evaluasi Terbaru', 'Catatan Evaluasi Terbaru', 'Keputusan Evaluasi Terbaru',
    'ID Action', 'Judul Action', 'Kuadran Prioritas Action', 'Estimasi Dampak', 'Tingkat Effort',
    'PIC Action', 'Tenggat Action', 'Status Action', 'Checklist Selesai', 'Checklist Belum Selesai',
    'Total Checklist', 'Kendala / Blocker', 'Langkah Berikutnya', 'Issue Diperbarui Pada',
    'Action Diperbarui Pada', 'Data Disimpan di Server Pada', 'Data Diambil Pada', 'Tanggal Ekspor',
  ];
  const rows = [headers];
  const decisions = { continue: 'Lanjutkan action', change: 'Revisi / tambah action', request: 'Ajukan verifikasi close' };
  for (const issue of state.issues) {
    const evaluation = getLatestEvaluation(state, issue.id);
    const common = [
      issue.id, issue.title, computeIssuePriority(issue), computeIssueScore(issue).toFixed(2),
      ISSUE_STATUS[issue.status]?.short || issue.status, issue.category, issue.location,
      SOURCE_TYPES[issue.sourceType]?.short || issue.sourceType, issue.sourceDetail || '', issue.rootCause || '',
      findUser(state.users, issue.owner).name, findUser(state.users, issue.reviewer).name, issue.due,
      CADENCE_OPTIONS[issue.cadence]?.label || issue.cadence, issue.nextReview,
      issue.metric, Number(issue.baseline), evaluation ? Number(evaluation.actual) : '',
      issue.direction === 'up' ? 'Minimal (>=)' : 'Maksimal (<=)', Number(issue.target), issue.unit,
      evaluation?.createdAt || '', evaluation?.evidence || '', evaluation?.observation || '',
      evaluation ? decisions[evaluation.decision] || evaluation.decision || '' : '',
    ];
    const actions = getIssueActions(state, issue.id);
    // Keep issues without actions visible: one row, with empty action fields.
    for (const action of actions.length ? actions : [null]) {
      const done = action?.checklist.filter((item) => item.done).length || 0;
      const total = action?.checklist.length || 0;
      const actionFields = action ? [
        action.id, action.title, classifyActionQuadrant(action).label,
        IMPACT_LEVELS[action.impactLevel]?.label || action.impactLevel,
        EFFORT_LEVELS[action.effortLevel]?.label || action.effortLevel,
        findUser(state.users, action.pic).name, action.due, ACTION_STATUS[action.status]?.label || action.status,
        done, total - done, total, action.blocker || '', action.nextStep || '',
      ] : ['', 'Belum ada action', '', '', '', '', '', '', 0, 0, 0, '', ''];
      rows.push([...common, ...actionFields, issue.updatedAt || '', action?.updatedAt || '',
        state.updatedOnServerAt || '', snapshotAt, today]);
    }
  }
  return '\uFEFF' + rows.map((row) => row.map(escapeCsv).join(',')).join('\r\n');
}
