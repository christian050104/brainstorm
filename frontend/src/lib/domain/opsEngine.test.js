import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import App from '@/WorkspaceApp';
import DashboardView from '@/features/dashboard/DashboardView';
import IssueMappingView from '@/features/issues/IssueMappingView';
import IssueDetailView from '@/features/issues/IssueDetailView';
import ActionMatrixView from '@/features/actions/ActionMatrixView';
import PicChecklistView from '@/features/pic-tasks/PicChecklistView';
import CadenceEvaluationView from '@/features/evaluation/CadenceEvaluationView';
import ReminderCenterView from '@/features/reminders/ReminderCenterView';
import OrgSetupView from '@/features/team/OrgSetupView';
import IssueModal from '@/features/issues/IssueFormModal';
import ActionModal from '@/features/actions/ActionFormModal';
import EvaluationModal from '@/features/evaluation/EvaluationFormModal';
import DecisionModal from '@/features/issues/DecisionModal';
import ConfirmModal from '@/components/ui/ConfirmDialog';
import {
  canCreateIssue,
  classifyActionQuadrant,
  directReports,
  reportsToNames,
  composeAiReminderDraft,
  computeEvaluationHealth,
  computeIssuePriority,
  computeIssueProgress,
  computeIssueScore,
  computeOutcomeProgressPct,
  computePicSummary,
  generateReminders,
  getClosingErrors,
  isTargetMet,
  normalizeLegacyOrV2State,
  shiftDay,
  validDay,
  validateWorkspaceState,
} from '@/lib/domain/opsEngine';
import { DEFAULT_USERS, createCleanWorkspace, createDemoSeed } from '@/lib/domain/seedData';

describe('Momentum Operational Improvement Engine', () => {
  const today = '2026-12-09';

  it('creates valid demo seed tailored to Bang Jolly operational cases', () => {
    const seed = createDemoSeed(today);
    expect(validateWorkspaceState(seed)).toBe(true);
    expect(seed.issues).toHaveLength(12);
    expect(seed.actions).toHaveLength(8);

    const sdmIssue = seed.issues.find((i) => i.id === 'ISS-001');
    expect(sdmIssue).toBeDefined();
    expect(sdmIssue.sourceType).toBe('interview_spv');
    expect(computeIssuePriority(sdmIssue)).toBe('P1');

    const sdmProgress = computeIssueProgress(seed, 'ISS-001');
    expect(sdmProgress.totalActions).toBe(2);
    expect(sdmProgress.doneChecks).toBe(3); // 2 by TL Dimas + 1 by SPV Rina
    expect(sdmProgress.openChecks).toBe(4); // 1 by TL Dimas + 3 by SPV Rina
    expect(sdmProgress.outcomePct).toBe(33); // baseline 7 -> actual 8 -> target 10 => 1/3 = 33%
  });

  it('maps action impact and effort into Quick Wins vs Strategic quadrants', () => {
    expect(classifyActionQuadrant({ impactLevel: 'high', effortLevel: 'low' }).key).toBe('quick_win');
    expect(classifyActionQuadrant({ impactLevel: 'high', effortLevel: 'medium' }).key).toBe('quick_win');
    expect(classifyActionQuadrant({ impactLevel: 'high', effortLevel: 'high' }).key).toBe('strategic');
    expect(classifyActionQuadrant({ impactLevel: 'medium', effortLevel: 'low' }).key).toBe('tactical');
    expect(classifyActionQuadrant({ impactLevel: 'low', effortLevel: 'high' }).key).toBe('reconsider');
  });

  it('evaluates upward and downward operational targets accurately', () => {
    const upIssue = { baseline: 7, target: 10, direction: 'up' };
    expect(isTargetMet(upIssue, { actual: 9 })).toBe(false);
    expect(isTargetMet(upIssue, { actual: 10 })).toBe(true);

    const downIssue = { baseline: 18, target: 2, direction: 'down' };
    expect(isTargetMet(downIssue, { actual: 4 })).toBe(false);
    expect(isTargetMet(downIssue, { actual: 2 })).toBe(true);
    expect(computeOutcomeProgressPct(downIssue, { actual: 10 })).toBe(50);
  });

  it('lets only the OM and Koordinator create issues, each assigning their own direct reports', () => {
    const seed = createDemoSeed(today);
    const user = (id) => seed.users.find((u) => u.id === id);
    const ids = (list) => list.map((u) => u.id).sort();
    expect(['om-jolly', 'koord-harry', 'koord-azhrina'].every((id) => canCreateIssue(user(id)))).toBe(true);
    expect(['analyst-jhon', 'sys-admin', 'leader-apul', 'expert-tri', 'admin-rahmat'].some((id) => canCreateIssue(user(id)))).toBe(false);
    expect(ids(directReports(seed.users, user('om-jolly')))).toEqual(['analyst-jhon', 'expert-tri', 'it-wawan', 'koord-azhrina', 'koord-harry']);
    expect(ids(directReports(seed.users, user('koord-harry')))).toEqual(['admin-ismail', 'admin-rahmat', 'leader-antra', 'leader-apul', 'leader-ricky', 'leader-ridho']);
    expect(ids(directReports(seed.users, user('koord-azhrina')))).toEqual(['admin-ismail', 'admin-rahmat', 'leader-apul', 'leader-arif', 'leader-chea', 'leader-hamzah']);
    expect(reportsToNames('Harry Kurniawan R & Azhrina N')).toEqual(['harry kurniawan r', 'azhrina n']);
  });

  it('tracks open vs closed checklists per PIC accurately across Area 1 Org Setup', () => {
    const seed = createDemoSeed(today);
    expect(seed.users).toHaveLength(16);
    expect(seed.users.some((u) => /firdaus|astri/i.test(u.name))).toBe(false); // scope ends at the OM
    expect(seed.users[0]).toMatchObject({ id: 'analyst-jhon', name: 'Jhon', title: 'Analyst' });
    expect(seed.users.some((u) => u.id === 'sys-admin' && u.role === 'Admin')).toBe(true);
    expect(seed.users.some((u) => u.name.toLowerCase().includes('fahmi'))).toBe(false);

    const summaries = computePicSummary(seed, today);
    const leaderApul = summaries.find((s) => s.user.id === 'leader-apul');
    const koordAzhrina = summaries.find((s) => s.user.id === 'koord-azhrina');

    expect(leaderApul.openChecks).toBeGreaterThan(0);
    expect(leaderApul.closedChecks).toBeGreaterThan(0);
    expect(leaderApul.overdueCount).toBe(1); // ACT-001 follow-up HR overdue
    expect(koordAzhrina.openChecks).toBe(3);
  });

  it('enforces strict close governance rules', () => {
    const seed = createDemoSeed(today);
    // ISS-001 still has open checklists and actual 8 < target 10
    expect(getClosingErrors(seed, 'ISS-001').length).toBeGreaterThan(0);
    // ISS-005 has 100% checklists done and actual 95 >= target 95
    expect(getClosingErrors(seed, 'ISS-005')).toEqual([]);
  });

  it('computes Daily, Weekly, and Biweekly evaluation health and generates AI reminders', () => {
    const seed = createDemoSeed(today);
    const health = computeEvaluationHealth(seed, today);
    expect(health.activeTotal).toBe(10); // Pending verification has a separate queue.
    expect(health.byCadence).toHaveLength(3);

    const reminders = generateReminders(seed, today);
    expect(reminders.length).toBeGreaterThan(0);
    expect(reminders.some((r) => r.kind === 'overdue' && r.issueId === 'ISS-001')).toBe(true);
    expect(reminders.some((r) => r.kind === 'blocked' && r.issueId === 'ISS-003')).toBe(true);

    const apulDraft = composeAiReminderDraft({
      state: seed,
      targetPicId: 'leader-apul',
      tone: 'collaborative',
      today,
    });
    expect(apulDraft).toContain('Apul');
    expect(apulDraft).toContain('ISS-001');

    const groupDraft = composeAiReminderDraft({
      state: seed,
      targetPicId: 'all',
      tone: 'firm',
      today,
    });
    expect(groupDraft).toContain('REKAP BRIEFING');
  });

  it('validates dates, rejects corrupted backups, and migrates legacy v1 backups', () => {
    expect(validDay('2026-02-30')).toBe(false);
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01');
    expect(computeIssueScore({ impact: 5, urgency: 5, readiness: 4, effort: 2 })).toBe(7);

    const seed = createDemoSeed(today);
    const broken = structuredClone(seed);
    broken.actions[0].status = 'done'; // still has unchecked item!
    expect(() => validateWorkspaceState(broken)).toThrow();

    // Clean workspace keeps team roster
    const clean = createCleanWorkspace(DEFAULT_USERS, today);
    expect(validateWorkspaceState(clean)).toBe(true);
    expect(clean.issues).toHaveLength(0);
    expect(clean.users).toHaveLength(DEFAULT_USERS.length);

    // Legacy schema v1 normalization
    const legacy = {
      schema: 1,
      issues: [
        {
          id: 'ISS-L1',
          title: 'Legacy issue',
          category: 'SDM',
          location: 'Medan',
          owner: 'koord-azhrina',
          reviewer: 'om-jolly',
          metric: 'Agent',
          baseline: 5,
          target: 8,
          direction: 'up',
          unit: 'orang',
          due: today,
          nextReview: today,
          cadence: 7,
          impact: 4,
          urgency: 4,
          readiness: 3,
          effort: 2,
          evidence: 'Bukti',
          closeCriteria: 'Syarat',
          status: 'active',
        },
      ],
      actions: [],
      evaluations: [],
      logs: [],
    };
    const migrated = normalizeLegacyOrV2State(legacy, DEFAULT_USERS);
    expect(migrated.schema).toBe(2);
    expect(migrated.issues[0].sourceType).toBe('data_tools');


  });

  it('renders all React operational views and modals without runtime errors', () => {
    const seed = createDemoSeed(today);
    const actor = seed.users[0];
    const noop = () => {};

    const dashHtml = renderToString(
      React.createElement(DashboardView, {
        state: seed,
        today,
        onNavigate: noop,
        onOpenIssue: noop,
        onNewIssue: noop,
        onSelectPicTasks: noop,
        onToast: noop,
      })
    );
    expect(dashHtml).toContain('Dashboard Monitoring');
    expect(dashHtml).toContain('ISS-001');

    const mapHtml = renderToString(
      React.createElement(IssueMappingView, {
        state: seed,
        today,
        onOpenIssue: noop,
        onNewIssue: noop,
      })
    );
    expect(mapHtml).toContain('Pemetaan &amp; Register Issue');

    const detailHtml = renderToString(
      React.createElement(IssueDetailView, {
        state: seed,
        issueId: 'ISS-001',
        actor,
        today,
        onBack: noop,
        onEditIssue: noop,
        onNewAction: noop,
        onEditAction: noop,
        onToggleChecklist: noop,
        onAddChecklistItem: noop,
        onEvaluate: noop,
        onDecision: noop,
      })
    );
    expect(detailHtml).toContain('OBC Dunning');
    expect(detailHtml).toContain('ACT-001');

    const matrixHtml = renderToString(
      React.createElement(ActionMatrixView, { state: seed, today, onOpenIssue: noop })
    );
    expect(matrixHtml).toContain('Kerjakan Dulu');

    const picHtml = renderToString(
      React.createElement(PicChecklistView, {
        state: seed,
        actor,
        today,
        selectedPicId: 'leader-apul',
        onSelectPic: noop,
        onOpenIssue: noop,
        onEditAction: noop,
        onToggleChecklist: noop,
        onAddChecklistItem: noop,
        onJumpAiReminder: noop,
      })
    );
    expect(picHtml).toContain('Apul');

    const orgHtml = renderToString(
      React.createElement(OrgSetupView, {
        state: seed,
        actor,
        today,
        onSelectActor: noop,
        onSelectPicChecklist: noop,
      })
    );
    expect(orgHtml).toContain('Jolly Fitrah Biltomi');
    expect(orgHtml).toContain('Jhon');
    // The chart follows reporting lines: one column per Koordinator, Leaders under their manager.
    expect(orgHtml).toMatch(/Tim (?:<!-- -->)?Harry Kurniawan R/);
    expect(orgHtml).toMatch(/Tim (?:<!-- -->)?Azhrina N/);
    expect(orgHtml).toContain('Juga melapor ke');

    const cadenceHtml = renderToString(
      React.createElement(CadenceEvaluationView, {
        state: seed,
        actor,
        today,
        onOpenIssue: noop,
        onEvaluate: noop,
      })
    );
    expect(cadenceHtml).toContain('Daily, Weekly');

    const aiHtml = renderToString(
      React.createElement(ReminderCenterView, {
        state: seed,
        today,
        onOpenIssue: noop,
        onLogReminderSent: noop,
        onExportJson: noop,
        onExportReport: noop,
        onImportJsonFile: noop,
        onResetDemo: noop,
        onStartCleanWorkspace: noop,
        onAddUser: noop,
        onToast: noop,
      })
    );
    expect(aiHtml).toContain('Pengingat PIC');

    // Modals render check
    expect(
      renderToString(React.createElement(IssueModal, { state: seed, actor, today, onClose: noop, onSave: noop }))
    ).toContain('Sumber temuan');
    expect(
      renderToString(
        React.createElement(ActionModal, {
          state: seed,
          issue: seed.issues[0],
          actor,
          onClose: noop,
          onSave: noop,
        })
      )
    ).toContain('Prioritas action');
    expect(
      renderToString(
        React.createElement(EvaluationModal, {
          state: seed,
          issue: seed.issues[0],
          today,
          onClose: noop,
          onSave: noop,
        })
      )
    ).toContain('Catat Evaluasi Hasil');
    expect(
      renderToString(
        React.createElement(DecisionModal, {
          issue: seed.issues[4],
          kind: 'approve',
          onClose: noop,
          onConfirm: noop,
        })
      )
    ).toContain('Setujui Penutupan');
    expect(
      renderToString(
        React.createElement(ConfirmModal, {
          title: 'Konfirmasi',
          message: 'Pesan uji',
          onClose: noop,
          onConfirm: noop,
        })
      )
    ).toContain('Pesan uji');

    const fullAppHtml = renderToString(React.createElement(App, { initialWorkspace: seed, serverToday: today }));
    expect(fullAppHtml).toContain('momentum');
    expect(fullAppHtml).toContain('Tersimpan · sinkron otomatis');
    expect(fullAppHtml).toContain('Halo <!-- -->Jhon');
  });


  it('compares imported numeric strings numerically and rejects empty measurements', () => {
    const issue = { target: '10', direction: 'up' };
    expect(isTargetMet(issue, { actual: '9' })).toBe(false);
    expect(isTargetMet(issue, { actual: '11' })).toBe(true);
    expect(isTargetMet({ target: 0, direction: 'down' }, { actual: '' })).toBe(false);
    expect(isTargetMet({ target: 0, direction: 'down' }, { actual: null })).toBe(false);
  });

  it('does not count pending verification as an overdue evaluation', () => {
    const seed = createDemoSeed(today);
    for (const issue of seed.issues) {
      issue.status = 'review';
      issue.nextReview = '2026-01-01';
    }
    const health = computeEvaluationHealth(seed, today);
    expect(health.activeTotal).toBe(0);
    expect(health.overdueCount).toBe(0);
    expect(generateReminders(seed, today).filter((r) => r.kind === 'eval_due')).toEqual([]);
  });

  it('rejects duplicate PICs, invalid checklists, and malformed imports', () => {
    const seed = createDemoSeed(today);
    const duplicateUsers = structuredClone(seed);
    duplicateUsers.users.push(duplicateUsers.users[0]);
    expect(() => validateWorkspaceState(duplicateUsers)).toThrow(/PIC/);
    const invalidChecks = structuredClone(seed);
    invalidChecks.actions[0].checklist[0].done = 'false';
    expect(() => validateWorkspaceState(invalidChecks)).toThrow(/Checklist/);
    expect(() => normalizeLegacyOrV2State({ schema: 99 }, DEFAULT_USERS)).toThrow(/backup/);
  });
});

describe('optional measurable indicator', () => {
  it('closes an issue without a target on finished actions + evidence, and infers direction', async () => {
    const ops = await import('./opsEngine.js');
    const issue = { id: 'ISS-X', target: null, baseline: null, direction: '', unit: '' };
    const state = {
      issues: [issue],
      actions: [{ issue: 'ISS-X', status: 'done', checklist: [{ done: true }] }],
      evaluations: [{ id: 'E1', issue: 'ISS-X', actual: null, evidence: 'Foto roster', createdAt: '2026-12-14T08:00:00Z' }],
    };
    expect(ops.hasMeasurableTarget(issue)).toBe(false);
    expect(ops.computeOutcomeProgressPct(issue, state.evaluations[0])).toBeNull();
    expect(ops.getClosingErrors(state, 'ISS-X')).toEqual([]);
    expect(ops.computeIssueProgress(state, 'ISS-X').measurable).toBe(false);
    issue.target = 3;
    issue.direction = 'up';
    expect(ops.getClosingErrors(state, 'ISS-X')).toHaveLength(1);
    expect(ops.inferDirection(10, 5)).toBe('down');
    expect(ops.inferDirection('', 5)).toBe('');
    expect(ops.hasNumber(null)).toBe(false);
    expect(ops.hasNumber(0)).toBe(true);
  });
});

describe('views with an issue that has no measurable target', () => {
  it('render without crashing and say "tanpa target terukur"', () => {
    const today = '2026-12-09';
    const seed = createDemoSeed(today);
    const noop = () => {};
    seed.issues = seed.issues.map((i) => (i.id === 'ISS-001' ? { ...i, metric: '', unit: '', baseline: null, target: null, direction: '' } : i));
    seed.evaluations = seed.evaluations.map((e) => (e.issue === 'ISS-001' ? { ...e, actual: null } : e));
    const detailHtml = renderToString(
      React.createElement(IssueDetailView, {
        state: seed, issueId: 'ISS-001', actor: seed.users[0], today, onBack: noop, onEditIssue: noop, onNewAction: noop,
        onEditAction: noop, onToggleChecklist: noop, onAddChecklistItem: noop, onEvaluate: noop, onDecision: noop,
      })
    );
    expect(detailHtml).toContain('Tidak memakai target angka');
    expect(detailHtml).not.toContain('NaN');
    const matrixHtml = renderToString(React.createElement(ActionMatrixView, { state: seed, today, onOpenIssue: noop }));
    expect(matrixHtml).not.toContain('NaN');
    const mapHtml = renderToString(React.createElement(IssueMappingView, { state: seed, today, onOpenIssue: noop, onNewIssue: noop }));
    expect(mapHtml).not.toContain('NaN');
    const dashHtml = renderToString(React.createElement(DashboardView, { state: seed, today, onNavigate: noop, onOpenIssue: noop, onNewIssue: noop, onSelectPicTasks: noop, onToast: noop }));
    expect(dashHtml).not.toContain('NaN');
  });
});
