'use client';

/**
 * The logged-in application shell: sidebar, top bar, the active page, and every modal.
 *
 * Data flow: all changes go through `run(commandType, payload)` from useWorkspace, which asks the
 * Python API to apply the change and returns the latest saved workspace. Pages only read `state`.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  CalendarClock,
  CheckSquare,
  Home,
  ArrowLeft,
  LayoutDashboard,
  Map as MapIcon,
  Network,
  Shield,
  Sparkles,
  Target,
} from 'lucide-react';
import { canCreateIssue, computeNavBadges, findUser, generateReminders, localDay, normalizeLegacyOrV2State, remindersForUser } from '@/lib/domain/opsEngine';
import { createBoardSeed } from '@/lib/domain/seedData';
import { logout, uploadAttachment } from '@/lib/api/workspaceClient';
import { useWorkspace } from '@/hooks/useWorkspace';
import { useKpiFeed } from '@/hooks/useKpiFeed';
import LiveKpiView from '@/features/kpi/LiveKpiView';
import AppSidebar from '@/components/layout/AppSidebar';
import AppTopbar from '@/components/layout/AppTopbar';
import Modal from '@/components/ui/Modal';
import ConfirmModal from '@/components/ui/ConfirmDialog';
import { describeReminderMix, groupReminders } from '@/lib/domain/myWork';
import AssistantWidget from '@/features/assistant/AssistantWidget';
import MyWorkView from '@/features/my-work/MyWorkView';
import DashboardView from '@/features/dashboard/DashboardView';
import IssueMappingView from '@/features/issues/IssueMappingView';
import IssueDetailView from '@/features/issues/IssueDetailView';
import IssueModal from '@/features/issues/IssueFormModal';
import DecisionModal from '@/features/issues/DecisionModal';
import ActionMatrixView from '@/features/actions/ActionMatrixView';
import ActionModal from '@/features/actions/ActionFormModal';
import PicChecklistView from '@/features/pic-tasks/PicChecklistView';
import CadenceEvaluationView from '@/features/evaluation/CadenceEvaluationView';
import EvaluationModal from '@/features/evaluation/EvaluationFormModal';
import ReminderCenterView from '@/features/reminders/ReminderCenterView';
import ExportReportModal from '@/features/reports/ExportReportModal';
import OrgSetupView from '@/features/team/OrgSetupView';
import AdminAccountView from '@/features/team/AdminAccountView';
import ProfileSettingsModal from '@/features/profile/ProfileSettingsModal';
import WelcomeCelebration from '@/features/auth/WelcomeCelebration';

function defaultPageFor(role) {
  return role === 'Management' ? 'dashboard' : 'my-work';
}

export default function WorkspaceApp({ initialWorkspace = null, currentUser = null, serverToday = null, features = {} }) {
  const [today, setToday] = useState(() => serverToday || localDay());
  useEffect(() => {
    const timer = setInterval(() => setToday(localDay()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const { state, syncStatus, lastSyncedAt, run, refresh, applyWorkspace } = useWorkspace(initialWorkspace || createBoardSeed(today));
  const kpiFeed = useKpiFeed();

  // Tests and previews may render without a session; fall back to the analyst account.
  const actor = useMemo(() => {
    const found = findUser(state.users, currentUser?.id || 'analyst-jhon');
    return { ...found, username: currentUser?.username || found.username };
  }, [state.users, currentUser]);

  const [activePage, setActivePage] = useState(() => defaultPageFor(actor.role));
  const [pageFilters, setPageFilters] = useState({});
  // The page we came from (for the "Kembali ke …" button). Pages are recorded in browser history
  // (history.state = { page, from, filters }), so both that button and the browser Back button work.
  const [backFrom, setBackFrom] = useState(null);
  const activePageRef = useRef(activePage);
  activePageRef.current = activePage;
  const [selectedIssueId, setSelectedIssueId] = useState(null);
  const issueDetailTrigger = useRef(null);
  const listScroll = useRef(0);
  const pushedIssue = useRef(false);
  const [issueSequence, setIssueSequence] = useState(null);
  const [selectedPicId, setSelectedPicId] = useState('');
  const [picFocus, setPicFocus] = useState(null);
  const [reminderTargetPic, setReminderTargetPic] = useState('all');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [modalState, setModalState] = useState(null);
  const [toastMsg, setToastMsg] = useState('');

  useEffect(() => {
    if (!mobileNavOpen) return undefined;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setMobileNavOpen(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [mobileNavOpen]);

  const showToast = useCallback((msg) => setToastMsg(msg), []);
  useEffect(() => {
    if (!toastMsg) return undefined;
    const t = setTimeout(() => setToastMsg(''), 4200);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const reminders = useMemo(() => generateReminders(state, today), [state, today]);
  const myReminders = useMemo(() => remindersForUser(reminders, actor.id), [reminders, actor.id]);
  const myActionCount = useMemo(() => groupReminders(myReminders.mine).length, [myReminders]);
  const myUrgentCount = myReminders.mine.filter((r) => r.severity <= 1).length;

  /** Run a command and turn failures into a toast (for one-click actions such as ticking a checklist). */
  const runWithToast = useCallback(
    async (type, payload, successMessage) => {
      try {
        const result = await run(type, payload);
        if (successMessage) showToast(successMessage);
        return result;
      } catch (error) {
        showToast(error.message);
        return null;
      }
    },
    [run, showToast]
  );

  // Only the OM and Koordinator create issues; everyone else gets no "new issue" buttons.
  const newIssue = canCreateIssue(actor) ? () => setModalState({ type: 'issue' }) : undefined;

  const navigate = (page, filters = {}) => {
    setSelectedIssueId(null);
    const from = activePage;
    const entry = { page, from, filters };
    if (new URLSearchParams(window.location.search).has('issue')) window.history.replaceState(entry, '', window.location.pathname);
    else if (page !== activePage || JSON.stringify(filters) !== JSON.stringify(pageFilters)) window.history.pushState(entry, '', window.location.pathname);
    pushedIssue.current = false;
    if (page !== activePage) setBackFrom(from);
    setActivePage(page);
    setPageFilters(filters);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Issue detail is a full page with its own address (?issue=ISS-001). The page it was opened from stays
  // mounted (hidden), so filters, tabs and scroll survive; the browser Back button returns to it.
  const issueUrl = (issueId) => `${window.location.pathname}?issue=${encodeURIComponent(issueId)}`;

  const openIssueDetail = (issueId, sequence = null) => {
    issueDetailTrigger.current = document.activeElement;
    if (!selectedIssueId) {
      listScroll.current = window.scrollY;
      window.history.pushState({ page: activePage, from: backFrom, filters: pageFilters }, '', issueUrl(issueId));
      pushedIssue.current = true;
    } else {
      window.history.replaceState(null, '', issueUrl(issueId));
    }
    setIssueSequence(Array.isArray(sequence) ? sequence : null);
    setSelectedIssueId(issueId);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0 });
  };

  const showIssue = (issueId) => {
    window.history.replaceState(null, '', issueUrl(issueId));
    setSelectedIssueId(issueId);
    window.scrollTo({ top: 0 });
  };

  const closeIssueDetail = () => {
    setSelectedIssueId(null);
    if (pushedIssue.current) {
      pushedIssue.current = false;
      window.history.back();
    } else if (new URLSearchParams(window.location.search).has('issue')) {
      window.history.replaceState(null, '', window.location.pathname);
    }
    requestAnimationFrame(() => {
      window.scrollTo({ top: listScroll.current });
      issueDetailTrigger.current?.focus?.({ preventScroll: true });
    });
  };

  // Open straight from a shared link, and follow the browser Back/Forward buttons.
  useEffect(() => {
    const fromUrl = () => new URLSearchParams(window.location.search).get('issue');
    const initial = fromUrl();
    if (initial) setSelectedIssueId(initial);
    if (!window.history.state?.page) window.history.replaceState({ page: activePageRef.current, from: null, filters: {} }, '', window.location.href);
    const onPop = (event) => {
      pushedIssue.current = false;
      setSelectedIssueId(fromUrl());
      const entry = event.state;
      if (entry?.page && entry.page !== activePageRef.current) {
        setActivePage(entry.page);
        setPageFilters(entry.filters || {});
        setMobileNavOpen(false);
        window.scrollTo({ top: 0 });
      }
      if (entry?.page) setBackFrom(entry.from || null);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const openMyChecklist = () => {
    setSelectedPicId(actor.id);
    navigate('pic-checklists');
  };

  const openTask = (picId, actionId) => {
    setSelectedPicId(picId || actor.id);
    setPicFocus({ nonce: Date.now(), actionId, view: 'tasks' });
    navigate('pic-checklists');
  };

  const openTeamSummary = () => {
    setPicFocus({ nonce: Date.now(), view: 'team' });
    navigate('pic-checklists');
  };

  const remindPic = (picId) => {
    setReminderTargetPic(picId);
    navigate('reminders');
  };

  // ------------------------------------------------------------------ commands (each one is saved on the server)

  const handleSaveIssue = async (payload) => {
    const { reason, ...fields } = payload;
    const issueId = modalState?.issueId || null;
    const result = await run('issue.save', { issueId, fields, reason });
    setModalState(null);
    if (issueId) {
      showToast(`Issue ${issueId} berhasil diperbarui.`);
    } else {
      setSelectedIssueId(result.issueId);
      showToast(`Issue ${result.issueId} dicatat. Langkah berikutnya: tambahkan action & PIC.`);
    }
  };

  const handleDeleteIssue = async (issueId, reason) => {
    await run('issue.delete', { issueId, reason });
    setModalState(null);
    setSelectedIssueId(null);
    showToast(`Issue ${issueId} dihapus.`);
  };

  const handleSaveAction = async (payload) => {
    const { reason, ...fields } = payload;
    const { issueId, actionId } = modalState;
    await run('action.save', { issueId, actionId: actionId || null, fields, reason });
    setModalState(null);
    showToast(actionId ? 'Action & checklist diperbarui.' : 'Action baru ditambahkan. PIC akan melihatnya di Tugas Saya.');
  };

  /** Re-rate impact/effort straight from the priority matrix; sends the action back unchanged apart from the rating. */
  const handleRateAction = (action, { impactLevel, effortLevel }) =>
    runWithToast(
      'action.save',
      {
        issueId: action.issue,
        actionId: action.id,
        fields: {
          title: action.title,
          pic: action.pic,
          due: action.due,
          status: action.status,
          impactLevel,
          effortLevel,
          expectedImpact: action.expectedImpact,
          blocker: action.blocker || '',
          nextStep: action.nextStep || '',
          checklist: action.checklist,
        },
        reason: 'Penilaian ulang dampak dan usaha dari Matriks Prioritas.',
      },
      'Penilaian dampak & usaha diperbarui.'
    );

  const handleDeleteAction = async (actionId, reason) => {
    await run('action.delete', { actionId, reason });
    setModalState(null);
    showToast(`Action ${actionId} dihapus.`);
  };

  const handleToggleChecklist = async (actionId, checkId, done, note) => {
    const result = await runWithToast('checklist.toggle', { actionId, checkId, done, ...(note ? { note } : {}) });
    if (!result) return;
    if (done && result.allChecklistDone && result.actionStatus !== 'done') {
      showToast('Semua checklist selesai. Klik "Tandai Action Selesai" agar issue bisa lanjut ke evaluasi.');
    } else {
      showToast(done ? 'Checklist ditandai selesai.' : 'Checklist dibuka kembali.');
    }
  };

  const handleAddChecklistItem = (actionId, text) => runWithToast('checklist.add', { actionId, text }, 'Langkah checklist ditambahkan.');

  const handleExtendRequest = (actionId, newDue, reason) => runWithToast('action.extend_request', { actionId, newDue, reason }, 'Pengajuan perpanjangan tenggat terkirim.');

  const handleExtendDecide = (actionId, approve, note) => runWithToast('action.extend_decide', { actionId, approve, ...(note ? { note } : {}) }, approve ? 'Perpanjangan tenggat disetujui.' : 'Perpanjangan tenggat ditolak.');

  const handleAddNote = async (issueId, text) => {
    const result = await runWithToast('note.add', { issueId, text }, 'Catatan terkirim.');
    return Boolean(result);
  };

  const handleDeleteNote = (noteId) => runWithToast('note.delete', { noteId }, 'Catatan dihapus.');

  const handleQuickStatus = (actionId, update) => runWithToast('action.status', { actionId, ...update }, 'Status action diperbarui.');

  /** Upload evidence files one by one; returns the error messages of files that failed. */
  const uploadEvidenceFiles = async (issueId, evaluationId, files) => {
    const failures = [];
    for (const file of files) {
      try {
        await uploadAttachment({ issueId, evaluationId, file });
      } catch (error) {
        failures.push(error.message);
      }
    }
    if (files.length) {
      try {
        await refresh();
      } catch {
        // polling will pick the new files up
      }
    }
    return failures;
  };

  const handleSaveEvaluation = async (payload, files = []) => {
    const issueId = modalState.issueId;
    const result = await run('evaluation.add', { issueId, ...payload });
    // "Revisi action" langsung membuka form action baru untuk issue yang sama.
    setModalState(payload.decision === 'change' ? { type: 'action', issueId } : null);
    const failures = files.length && result.evaluationId ? await uploadEvidenceFiles(issueId, result.evaluationId, files) : [];
    const base =
      payload.decision === 'request'
        ? 'Pengajuan close dikirim ke pemeriksa.'
        : payload.decision === 'change'
          ? 'Hasil evaluasi tercatat. Silakan tambah atau ubah action.'
          : 'Hasil evaluasi tercatat.';
    if (failures.length) {
      showToast(`${base} Namun ${failures.length} lampiran gagal: ${failures.join(' ')} Tambahkan lagi dari riwayat evaluasi.`);
    } else {
      showToast(files.length ? `${base} ${files.length} lampiran bukti tersimpan.` : base);
    }
  };

  const handleUploadEvidence = async (issueId, evaluationId, files) => {
    const failures = await uploadEvidenceFiles(issueId, evaluationId, files);
    const ok = files.length - failures.length;
    showToast(failures.length ? `${ok} lampiran tersimpan, ${failures.length} gagal: ${failures.join(' ')}` : `${ok} lampiran bukti tersimpan.`);
  };

  const handleDeleteAttachment = (attachmentId) => runWithToast('attachment.delete', { attachmentId }, 'Lampiran bukti dihapus.');

  const handleDecision = async (note) => {
    const { issueId, kind } = modalState;
    await run('issue.decide', { issueId, kind, note });
    setModalState(null);
    showToast(
      kind === 'approve' ? `Issue ${issueId} resmi Closed.` : kind === 'reject' ? `Pengajuan close ${issueId} dikembalikan ke PIC.` : `Issue ${issueId} dibuka kembali.`
    );
  };

  const handleLogReminderSent = (issueIds, targetLabel) =>
    runWithToast('reminder.log', { issueIds, targetLabel }, `Pengingat untuk ${targetLabel} dicatat di riwayat issue.`);

  const handleRefresh = async () => {
    try {
      await refresh();
      showToast('Data terbaru dimuat.');
    } catch (error) {
      showToast(error.message);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
    } catch {
      /* the cookie is cleared server-side; go to login regardless */
    }
    window.location.href = '/login';
  };

  // ------------------------------------------------------------------ data management (Admin)

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify({ ...state, exportedAt: new Date().toISOString() }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `momentum-ops-snapshot-${today}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast('Snapshot JSON diunduh.');
  };

  const handleDownloadReport = async (workspace, snapshotAt) => {
    const { exportWorkspaceXlsx } = await import('@/features/reports/workbookExport');
    const buffer = await exportWorkspaceXlsx(workspace, today, snapshotAt);
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `laporan-operasional-${today}.xlsx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    setModalState(null);
    showToast('Laporan Excel (.xlsx) diunduh.');
  };

  const confirmReplace = (title, message, confirmLabel, danger, payload, done) =>
    setModalState({
      type: 'confirm',
      title,
      message,
      confirmLabel,
      danger,
      onConfirm: async () => {
        await run('workspace.replace', payload);
        setModalState(null);
        setSelectedIssueId(null);
        navigate(defaultPageFor(actor.role));
        showToast(done);
      },
    });

  const handleImportJsonFile = async (file) => {
    try {
      if (file.size > 5_000_000) throw new Error('Ukuran file maksimal 5 MB.');
      const normalized = normalizeLegacyOrV2State(JSON.parse(await file.text()), state.users);
      confirmReplace(
        'Impor snapshot workspace?',
        `File "${file.name}" berisi ${normalized.issues.length} issue dan ${normalized.actions.length} action. Seluruh issue saat ini akan diganti. Daftar akun tim tidak berubah.`,
        'Impor & Simpan',
        true,
        { mode: 'import', workspace: normalized },
        'Snapshot berhasil diimpor.'
      );
    } catch (err) {
      showToast(`Impor ditolak: ${err.message}`);
    }
  };

  const handleRestoreSample = () =>
    confirmReplace(
      'Pulihkan data contoh?',
      'Seluruh issue saat ini akan diganti dengan 60 issue contoh untuk latihan/demo. Ekspor snapshot JSON dulu jika data sekarang masih dibutuhkan.',
      'Pulihkan Data Contoh',
      true,
      { mode: 'sample', workspace: createBoardSeed(today) },
      'Data contoh dipulihkan.'
    );

  const handleStartClean = () =>
    confirmReplace(
      'Kosongkan workspace untuk mulai tracking nyata?',
      'Seluruh issue, action, evaluasi, dan riwayat akan dihapus. Akun tim tetap ada. Ekspor snapshot JSON terlebih dahulu.',
      'Kosongkan Workspace',
      true,
      { mode: 'clean' },
      'Workspace kosong dan siap dipakai untuk tracking nyata.'
    );

  // ------------------------------------------------------------------ navigation

  const navBadges = computeNavBadges(state, actor, today);
  const navGroups = [
    {
      label: 'Harian',
      items: [
        { id: 'my-work', label: 'Tugas Saya', icon: Home, badge: myActionCount || null, badgeTone: myUrgentCount ? 'rose' : 'amber', badgeHint: describeReminderMix(myReminders.mine), hint: 'Semua yang perlu Anda tindak lanjuti hari ini' },
        { id: 'pic-checklists', label: 'Checklist per PIC', icon: CheckSquare, hint: 'Update checklist, status, dan kendala action' },
      ],
    },
    {
      label: 'Issue → Action → Evaluasi',
      items: [
        { id: 'issues', label: '1 · Pemetaan Issue', icon: MapIcon, badge: navBadges.mapping || null, badgeTone: 'amber', badgeHint: `${navBadges.activeTotal} issue aktif · ${navBadges.mapping} belum punya action`, hint: 'Catat issue dari data/tools dan interview SPV, TL, Agent' },
        { id: 'matrix', label: '2 · Prioritas Action', icon: Target, hint: 'Action mana yang paling berdampak dan perlu didahulukan' },
        { id: 'cadence', label: '3 · Evaluasi Berkala', icon: CalendarClock, badge: navBadges.evalDue || null, badgeTone: 'rose', badgeHint: `${navBadges.evalDue} evaluasi jatuh tempo pada issue Anda`, hint: 'Jadwal evaluasi Daily, Weekly, Biweekly' },
      ],
    },
    {
      label: 'Monitoring',
      items: [
        { id: 'dashboard', label: 'Dashboard Tim', icon: LayoutDashboard, hint: 'Ringkasan untuk OM dan Management' },
        { id: 'live-data', label: 'Data Operasional Live', icon: Activity, badge: kpiFeed.kpi?.stale ? '!' : null, badgeTone: 'amber', badgeHint: 'Data sumber belum diperbarui', hint: 'KPI PraNPC, Collection Mobile, dan C3MR yang ditarik otomatis' },
        { id: 'reminders', label: 'Reminder & Laporan', icon: Sparkles, badge: reminders.filter((r) => r.severity === 0).length || null, badgeTone: 'rose', badgeHint: 'Item terlambat atau tereskalasi di seluruh tim', hint: 'Susun pesan pengingat WhatsApp dan unduh laporan' },
      ],
    },
    {
      label: 'Tim',
      items: [
        { id: 'org-setup', label: 'Struktur Tim', icon: Network, hint: 'Bagan organisasi dan beban kerja PIC' },
        ...(actor.role === 'Admin' ? [{ id: 'account-mgmt', label: 'Manajemen Akun', icon: Shield, hint: 'Tambah, ubah, nonaktifkan akun tim' }] : []),
      ],
    },
  ];
  const navItems = navGroups.flatMap((g) => g.items);
  const pageLabel = navItems.find((n) => n.id === activePage)?.label || 'Momentum Ops';
  const backLabel = backFrom && backFrom !== activePage ? navItems.find((n) => n.id === backFrom)?.label.replace(/^\d+ · /, '') : null;

  const activeIssueForModal = modalState?.issueId ? state.issues.find((i) => i.id === modalState.issueId) : null;
  const activeActionForModal = modalState?.actionId ? state.actions.find((a) => a.id === modalState.actionId) : null;
  const detailOpen = Boolean(selectedIssueId && state.issues.some((i) => i.id === selectedIssueId));
  const overlayOpen = Boolean(modalState);

  return (
    <div className="ops-app min-h-screen flex flex-col lg:flex-row bg-slate-50 text-slate-900">
      <a className="skip-link" href="#workspace-content">Lewati ke konten</a>

      <AppSidebar
        navGroups={navGroups}
        activePage={activePage}
        onNavigate={(id) => navigate(id)}
        open={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        inert={overlayOpen}
        today={today}
        syncStatus={syncStatus}
        lastSyncedAt={lastSyncedAt}
      />
      {mobileNavOpen && <div onClick={() => setMobileNavOpen(false)} className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden no-print" />}

      <div inert={overlayOpen} className="flex-1 flex flex-col min-w-0">
        <AppTopbar
          workspaceName={state.workspaceName || 'Collection Operations Tracker'}
          pageLabel={pageLabel}
          mobileNavOpen={mobileNavOpen}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          syncStatus={syncStatus}
          onRefresh={handleRefresh}
          myReminderCount={myActionCount}
          onOpenMyWork={() => navigate('my-work')}
          onNewIssue={newIssue}
          user={actor}
          onOpenProfile={(tab) => setModalState({ type: 'profile-settings', tab })}
          onOpenAccountMgmt={() => navigate('account-mgmt')}
          onLogout={handleLogout}
        />

        <main id="workspace-content" className="ops-content flex-1 min-w-0 p-4 sm:p-6 max-w-[1680px] w-full mx-auto">
          {syncStatus === 'offline' && (
            <div role="alert" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              Server tidak terjangkau. Perubahan belum bisa disimpan; data akan dimuat ulang otomatis begitu koneksi kembali.
            </div>
          )}

          {detailOpen && (
            <IssueDetailView
              key={selectedIssueId}
              state={state}
              issueId={selectedIssueId}
              kpi={kpiFeed.kpi}
              actor={actor}
              today={today}
              onBack={closeIssueDetail}
              backLabel={pageLabel.replace(/^\d+ · /, '')}
              onEditIssue={(id) => setModalState({ type: 'issue', issueId: id })}
              onNewAction={(issueId) => setModalState({ type: 'action', issueId })}
              onEditAction={(issueId, actionId) => setModalState({ type: 'action', issueId, actionId })}
              onToggleChecklist={handleToggleChecklist}
              onAddChecklistItem={handleAddChecklistItem}
              onEvaluate={(issueId) => setModalState({ type: 'evaluate', issueId })}
              onDecision={(issueId, kind) => setModalState({ type: 'decision', issueId, kind })}
              onUploadEvidence={handleUploadEvidence}
              onDeleteAttachment={handleDeleteAttachment}
              onQuickStatus={handleQuickStatus}
              onExtendDecide={handleExtendDecide}
              onExtendRequest={handleExtendRequest}
              sequence={issueSequence}
              onNavigateIssue={showIssue}
              onAddNote={handleAddNote}
              onDeleteNote={handleDeleteNote}
            />
          )}

          <div hidden={detailOpen}>
          {backLabel && (
            <button
              type="button"
              onClick={() => window.history.back()}
              className="no-print mb-3 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Kembali ke {backLabel}
            </button>
          )}
          {activePage === 'my-work' && (
            <MyWorkView
              state={state}
              actor={actor}
              today={today}
              kpi={kpiFeed.kpi}
              onOpenIssue={openIssueDetail}
              onEvaluate={(issueId) => setModalState({ type: 'evaluate', issueId })}
              onNewAction={(issueId) => setModalState({ type: 'action', issueId })}
              onOpenChecklist={openMyChecklist}
              onOpenTask={openTask}
              onOpenTeamSummary={openTeamSummary}
              onQuickStatus={handleQuickStatus}
              onExtendDecide={handleExtendDecide}
              onRemindPic={remindPic}
              onNewIssue={newIssue}
            />
          )}

          {activePage === 'dashboard' && (
            <DashboardView
              state={state}
              today={today}
              kpi={kpiFeed.kpi}
              onNavigate={navigate}
              onOpenIssue={openIssueDetail}
              onNewIssue={newIssue}
              onSelectPicTasks={(picId) => {
                setSelectedPicId(picId);
                navigate('pic-checklists');
              }}
              onToast={showToast}
            />
          )}

          {activePage === 'live-data' && (
            <LiveKpiView
              kpiFeed={kpiFeed}
              state={state}
              onOpenIssue={openIssueDetail}
              onCreateIssue={canCreateIssue(actor) ? (kpiKey, kpiScope) => setModalState({ type: 'issue', prefill: { kpiKey, kpiScope } }) : undefined}
              onToast={showToast}
            />
          )}

          {activePage === 'issues' && (
            <IssueMappingView suspended={detailOpen}
              key={JSON.stringify(pageFilters)}
              state={state}
              today={today}
              initialFilters={pageFilters}
              onOpenIssue={openIssueDetail}
              onNewIssue={newIssue}
            />
          )}

          {activePage === 'matrix' && <ActionMatrixView state={state} today={today} actor={actor} kpi={kpiFeed.kpi} onRateAction={handleRateAction} onOpenIssue={openIssueDetail} />}

          {activePage === 'pic-checklists' && (
            <PicChecklistView
              state={state}
              actor={actor}
              today={today}
              selectedPicId={selectedPicId}
              onSelectPic={setSelectedPicId}
              onOpenIssue={openIssueDetail}
              onEditAction={(issueId, actionId) => setModalState({ type: 'action', issueId, actionId })}
              onToggleChecklist={handleToggleChecklist}
              onAddChecklistItem={handleAddChecklistItem}
              onQuickStatus={handleQuickStatus}
              onExtendRequest={handleExtendRequest}
              onExtendDecide={handleExtendDecide}
              focusRequest={picFocus}
              onFocusConsumed={() => setPicFocus(null)}
              onJumpAiReminder={remindPic}
              onNewAction={(issueId) => setModalState({ type: 'action', issueId })}
            />
          )}

          {activePage === 'cadence' && (
            <CadenceEvaluationView
              state={state}
              actor={actor}
              today={today}
              kpi={kpiFeed.kpi}
              onOpenIssue={openIssueDetail}
              onEvaluate={(issueId) => setModalState({ type: 'evaluate', issueId })}
            />
          )}

          {activePage === 'reminders' && (
            <ReminderCenterView
              state={state}
              actor={actor}
              today={today}
              aiEnabled={Boolean(features.aiReminder)}
              initialTargetPic={reminderTargetPic}
              onOpenIssue={openIssueDetail}
              onLogReminderSent={handleLogReminderSent}
              onExportJson={handleExportJson}
              onExportReport={() => setModalState({ type: 'export-report' })}
              onImportJsonFile={handleImportJsonFile}
              onRestoreSample={handleRestoreSample}
              onStartCleanWorkspace={handleStartClean}
              onOpenAccountMgmt={() => navigate('account-mgmt')}
              onToast={showToast}
            />
          )}

          {activePage === 'org-setup' && (
            <OrgSetupView
              state={state}
              actor={actor}
              today={today}
              onSelectPicChecklist={(picId) => {
                setSelectedPicId(picId);
                navigate('pic-checklists');
              }}
              onOpenAccountMgmt={() => navigate('account-mgmt')}
            />
          )}

          {activePage === 'account-mgmt' && actor.role === 'Admin' && (
            <AdminAccountView state={state} actor={actor} onWorkspaceUpdated={applyWorkspace} onNavigateOrg={() => navigate('org-setup')} onToast={showToast} />
          )}
          </div>
        </main>
      </div>

      {modalState?.type === 'issue' && (
        <IssueModal
          state={state}
          actor={actor}
          today={today}
          existingIssue={activeIssueForModal}
          kpi={kpiFeed.kpi}
          prefill={modalState.prefill || null}
          onClose={() => setModalState(null)}
          onSave={handleSaveIssue}
          onDelete={handleDeleteIssue}
        />
      )}

      {modalState?.type === 'action' && activeIssueForModal && (
        <ActionModal
          state={state}
          issue={activeIssueForModal}
          actor={actor}
          existingAction={activeActionForModal}
          kpi={kpiFeed.kpi}
          onClose={() => setModalState(null)}
          onSave={handleSaveAction}
          onDelete={handleDeleteAction}
        />
      )}

      {modalState?.type === 'evaluate' && activeIssueForModal && (
        <EvaluationModal state={state} issue={activeIssueForModal} today={today} kpi={kpiFeed.kpi} onClose={() => setModalState(null)} onSave={handleSaveEvaluation} />
      )}

      {modalState?.type === 'decision' && activeIssueForModal && (
        <DecisionModal issue={activeIssueForModal} kind={modalState.kind} onClose={() => setModalState(null)} onConfirm={handleDecision} />
      )}

      {modalState?.type === 'confirm' && (
        <ConfirmModal
          title={modalState.title}
          message={modalState.message}
          confirmLabel={modalState.confirmLabel}
          danger={modalState.danger}
          onClose={() => setModalState(null)}
          onConfirm={modalState.onConfirm}
        />
      )}

      {modalState?.type === 'export-report' && (
        <ExportReportModal pendingSaves={null} hasUnsavedChanges={syncStatus === 'saving'} onClose={() => setModalState(null)} onDownload={handleDownloadReport} />
      )}

      {modalState?.type === 'profile-settings' && (
        <ProfileSettingsModal
          user={actor}
          initialTab={modalState.tab || 'profile'}
          onClose={() => setModalState(null)}
          onProfileSaved={(_user, workspace) => {
            if (workspace) applyWorkspace(workspace);
            setModalState(null);
            showToast('Profil dan foto Anda berhasil diperbarui.');
          }}
          onPasswordSaved={() => {
            setModalState(null);
            showToast('Password akun Anda berhasil diperbarui.');
          }}
        />
      )}

      {features.aiReminder && (
        <AssistantWidget
          issueIds={new Set(state.issues.map((i) => i.id))}
          onOpenIssue={(id) => openIssueDetail(id)}
          onToast={showToast}
          userName={actor.name}
          urgentCount={reminders.filter((r) => r.severity === 0).length}
        />
      )}

      <WelcomeCelebration name={(actor.name || '').split(' ')[0]} role={actor.role} />

      {toastMsg && (
        <div role="status" className="fixed bottom-20 right-5 z-50 max-w-sm rounded-xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-xl border border-slate-700 no-print">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
