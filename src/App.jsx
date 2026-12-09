'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  CalendarClock,
  CheckSquare,
  Database,
  FileSpreadsheet,
  LayoutDashboard,
  Map as MapIcon,
  Menu,
  Network,
  Plus,
  Printer,
  RefreshCw,
  Sparkles,
  Target,
  UserCircle2,
  X,
} from 'lucide-react';
import { STORAGE_KEY, ROLES,
  canApproveClose,
  canEditAction,
  canManageIssue,
  findUser,
  formatDateID,
  generateReminders,
  getClosingErrors,
  getIssueActions,
  localDay,
  normalizeLegacyOrV2State,
  uid,
} from './domain/opsEngine';
import { createCleanWorkspace, createBoardSeed as createDemoSeed } from './domain/seedData';
import DashboardView from './components/DashboardView';
import IssueMappingView from './components/IssueMappingView';
import IssueDetailView from './components/IssueDetailView';
import ConfirmationModal from './components/ConfirmationModal';
import ActionMatrixView from './components/ActionMatrixView';
import PicChecklistView from './components/PicChecklistView';
import CadenceEvaluationView from './components/CadenceEvaluationView';
import AiReminderCollabView from './components/AiReminderCollabView';
import OrgSetupView from './components/OrgSetupView';
import { ActionModal, ConfirmModal, DecisionModal, EvaluationModal, ExportReportModal, IssueModal } from './components/Modals';

export default function App({ initialWorkspace = null, serverToday = null }) {
  const [today, setToday] = useState(() => serverToday || localDay());
  useEffect(() => {
    const timer = setInterval(() => setToday(localDay()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const [state, setState] = useState(() => initialWorkspace || createDemoSeed(today));
  const [syncStatus, setSyncStatus] = useState('saved'); // 'saved' | 'saving' | 'local_fallback'
  const [bootWarning, setBootWarning] = useState('');

  const [actorId, setActorId] = useState(() => {
    const users = initialWorkspace?.users || [];
    const jhon = users.find((u) => u.id === 'analyst-jhon');
    return jhon?.id || users[0]?.id || 'analyst-jhon';
  });
  const [activePage, setActivePage] = useState('dashboard');
  const [pageFilters, setPageFilters] = useState({});
  const [selectedIssueId, setSelectedIssueId] = useState(null);
  const issueDetailTrigger = useRef(null);
  const [selectedPicId, setSelectedPicId] = useState('');
  const [reminderTargetPic, setReminderTargetPic] = useState('all');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  useEffect(() => {
    if (!mobileNavOpen) return undefined;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const closeOnEscape = (event) => { if (event.key === 'Escape') setMobileNavOpen(false); };
    document.addEventListener('keydown', closeOnEscape);
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', closeOnEscape); };
  }, [mobileNavOpen]);


  const [modalState, setModalState] = useState(null);
  const [toastMsg, setToastMsg] = useState('');

  const isFirstMount = useRef(true);
  const saveQueue = useRef(Promise.resolve());
  const revision = useRef(initialWorkspace?.updatedOnServerAt || null);
  const savePaused = useRef(false);
  const saveCount = useRef(0);

  const actor = useMemo(() => findUser(state.users, actorId), [state.users, actorId]);
  const reminders = useMemo(() => generateReminders(state, today), [state, today]);
  const urgentReminderCount = useMemo(() => reminders.filter((r) => r.severity <= 1).length, [reminders]);

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return undefined;
    const t = setTimeout(() => setToastMsg(''), 4200);
    return () => clearTimeout(t);
  }, [toastMsg]);

  // Persist workspace mutations to Next.js API Route (/api/workspace -> data/workspace.json)
  const persistWorkspace = useCallback((nextWorkspace) => {
    setSyncStatus('saving');
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextWorkspace));
    } catch { /* The server remains the shared source of truth. */ }
    saveCount.current += 1;
    saveQueue.current = saveQueue.current.then(async () => {
      if (savePaused.current) return;
      try {
        const res = await fetch('/api/workspace', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ workspace: nextWorkspace, expectedRevision: revision.current }),
        });
        const result = await res.json();
        if (!res.ok) throw new Error(result.error || `HTTP ${res.status}`);
        revision.current = result.savedAt;
      } catch (error) {
        savePaused.current = true;
        setBootWarning(`Perubahan belum tersimpan ke server. ${error.message} Ekspor Snapshot JSON di menu Reminder & Tim untuk menyimpan salinan sebelum Sync.`);
      }
    }).finally(() => {
      saveCount.current -= 1;
      if (savePaused.current) setSyncStatus('local_fallback');
      else if (!saveCount.current) setSyncStatus('saved');
    });
  }, []);

  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false;
      return;
    }
    persistWorkspace(state);
  }, [state, persistWorkspace]);

  const loadFromServer = async () => {
    await saveQueue.current;
    try {
      setSyncStatus('saving');
      const res = await fetch('/api/workspace', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.error || 'Gagal memuat dari server');
      revision.current = data.workspace.updatedOnServerAt || null;
      savePaused.current = false;
      setBootWarning('');
      isFirstMount.current = true;
      setState(data.workspace);
      setSyncStatus('saved');
      showToast('Data terbaru berhasil disinkronkan dari server!');
    } catch (err) {
      setSyncStatus('local_fallback');
      showToast(`Tidak dapat terhubung ke API server: ${err.message}`);
    }
  };

  const handleRefreshFromServer = () => {
    if (savePaused.current) {
      setModalState({
        type: 'confirm', title: 'Muat data server dan ganti perubahan lokal?',
        message: 'Perubahan lokal belum tersimpan. Ekspor Snapshot JSON di menu Reminder & Tim sebelum melanjutkan. Sync akan mengganti tampilan lokal dengan data terbaru dari server.',
        confirmLabel: 'Muat Data Server', danger: true,
        onConfirm: () => { setModalState(null); loadFromServer(); },
      });
    } else loadFromServer();
  };

  const navigate = (page, filters = {}) => {
    setActivePage(page);
    setPageFilters(filters);
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openIssueDetail = (issueId) => {
    issueDetailTrigger.current = document.activeElement;
    setSelectedIssueId(issueId);
    setMobileNavOpen(false);
  };

  const closeIssueDetail = () => {
    setSelectedIssueId(null);
    requestAnimationFrame(() => issueDetailTrigger.current?.focus());
  };

  const handleSaveIssue = (payload) => {
    const existing = state.issues.find((i) => i.id === modalState?.issueId);
    if (existing && (!canManageIssue(existing, actor) || ['review', 'closed'].includes(existing.status))) {
      throw new Error('Issue sedang diverifikasi atau sudah ditutup; perubahan dikunci.');
    }
    const now = new Date().toISOString();
    if (modalState?.issueId) {
      const targetId = modalState.issueId;
      const { reason, ...fields } = payload;
      setState((prev) => ({
        ...prev,
        issues: prev.issues.map((i) => (i.id === targetId ? { ...i, ...fields, updatedAt: now } : i)),
        logs: [
          ...prev.logs,
          {
            id: uid('LOG'),
            issue: targetId,
            actor: actor.id,
            text: `Pemetaan issue diperbarui. Alasan: ${reason}`,
            at: now,
          },
        ],
      }));
      showToast(`Issue ${targetId} berhasil diperbarui.`);
    } else {
      const nextNum = state.issues.length + 1;
      const newId = state.issues.some((i) => i.id === `ISS-${String(nextNum).padStart(3, '0')}`)
        ? uid('ISS')
        : `ISS-${String(nextNum).padStart(3, '0')}`;
      const { reason: _unused, ...fields } = payload;
      const newIssue = {
        ...fields,
        id: newId,
        status: 'open',
        createdAt: now,
        updatedAt: now,
        closure: null,
      };
      setState((prev) => ({
        ...prev,
        issues: [newIssue, ...prev.issues],
        logs: [
          ...prev.logs,
          {
            id: uid('LOG'),
            issue: newId,
            actor: actor.id,
            text: `Issue baru dipetakan (${fields.location}); baseline ${fields.baseline} ${fields.unit} → target ${fields.target} ${fields.unit}.`,
            at: now,
          },
        ],
      }));
      setSelectedIssueId(newId);
      setActivePage('issues');
      showToast(`Issue ${newId} dicatat! Tambahkan action & checklist PIC.`);
    }
    setModalState(null);
  };

  const handleSaveAction = (payload) => {
    const now = new Date().toISOString();
    const issueId = modalState.issueId;
    const actionId = modalState.actionId;
    const issue = state.issues.find((i) => i.id === issueId);
    const action = state.actions.find((a) => a.id === actionId);
    if (!issue || ['review', 'closed'].includes(issue.status) || (action ? !canEditAction(issue, action, actor) : !canManageIssue(issue, actor))) {
      throw new Error('Action dikunci atau peran aktif tidak memiliki akses.');
    }
    const { reason, ...fields } = payload;

    setState((prev) => {
      let nextActions;
      let logText;
      if (actionId) {
        nextActions = prev.actions.map((a) => (a.id === actionId ? { ...a, ...fields, updatedAt: now } : a));
        logText = `Action diperbarui (${actionId} · ${fields.title}): ${reason}`;
      } else {
        const nextNum = prev.actions.length + 1;
        const newActId = prev.actions.some((a) => a.id === `ACT-${String(nextNum).padStart(3, '0')}`)
          ? uid('ACT')
          : `ACT-${String(nextNum).padStart(3, '0')}`;
        nextActions = [...prev.actions, { ...fields, id: newActId, issue: issueId, updatedAt: now }];
        logText = `Action baru ditambahkan (${newActId}): "${fields.title}" dengan PIC ${findUser(prev.users, fields.pic).name}.`;
      }

      const issueActions = nextActions.filter((a) => a.issue === issueId);
      const anyBlocked = issueActions.some((a) => a.status === 'blocked');

      return {
        ...prev,
        actions: nextActions,
        issues: prev.issues.map((i) => {
          if (i.id !== issueId) return i;
          let nextStatus = i.status;
          if (['open', 'active', 'blocked'].includes(i.status)) {
            nextStatus = anyBlocked ? 'blocked' : 'active';
          }
          return { ...i, status: nextStatus, updatedAt: now };
        }),
        logs: [
          ...prev.logs,
          {
            id: uid('LOG'),
            issue: issueId,
            actor: actor.id,
            text: logText,
            at: now,
          },
        ],
      };
    });

    setModalState(null);
    showToast(actionId ? 'Action & checklist diperbarui.' : 'Action baru berhasil ditambahkan.');
  };

  const handleToggleChecklist = (actionId, checkId, checked) => {
    const act = state.actions.find((a) => a.id === actionId);
    if (!act) return;
    const issue = state.issues.find((i) => i.id === act.issue);
    if (!issue || ['review', 'closed'].includes(issue.status) || !canEditAction(issue, act, actor)) {
      showToast('Peran aktif saat ini tidak memiliki akses mengubah checklist ini.');
      return;
    }

    const now = new Date().toISOString();
    const targetCheck = act.checklist.find((c) => c.id === checkId);
    if (!targetCheck) return;

    setState((prev) => {
      const nextActions = prev.actions.map((a) => {
        if (a.id !== actionId) return a;
        const nextChecklist = a.checklist.map((c) => (c.id === checkId ? { ...c, done: checked } : c));
        let nextStatus = a.status;
        if (a.status === 'done' && !checked) nextStatus = 'doing';
        else if (a.status === 'todo' && checked) nextStatus = 'doing';
        return { ...a, checklist: nextChecklist, status: nextStatus, updatedAt: now };
      });

      return {
        ...prev,
        actions: nextActions,
        issues: prev.issues.map((i) =>
          i.id === issue.id
            ? { ...i, status: i.status === 'open' ? 'active' : i.status, updatedAt: now }
            : i
        ),
        logs: [
          ...prev.logs,
          {
            id: uid('LOG'),
            issue: issue.id,
            actor: actor.id,
            text: `Checklist ${checked ? 'selesai (close)' : 'dibuka kembali'}: "${targetCheck.text}" (${actionId}).`,
            at: now,
          },
        ],
      };
    });
    showToast(checked ? 'Checklist ditandai selesai (close).' : 'Checklist dibuka kembali.');
  };

  const handleAddChecklistItem = (actionId, text) => {
    const act = state.actions.find((a) => a.id === actionId);
    if (!act) return;
    const issue = state.issues.find((i) => i.id === act.issue);
    if (!issue || ['review', 'closed'].includes(issue.status) || !canEditAction(issue, act, actor)) {
      showToast('Tidak dapat menambah checklist pada peran/status ini.');
      return;
    }
    if (act.checklist.some((c) => c.text.toLowerCase() === text.toLowerCase())) {
      showToast('Langkah checklist dengan teks tersebut sudah ada.');
      return;
    }

    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      actions: prev.actions.map((a) =>
        a.id === actionId
          ? {
              ...a,
              status: a.status === 'done' ? 'doing' : a.status,
              checklist: [...a.checklist, { id: uid('CHK'), text, done: false }],
              updatedAt: now,
            }
          : a
      ),
      issues: prev.issues.map((i) => (i.id === issue.id ? { ...i, updatedAt: now } : i)),
      logs: [
        ...prev.logs,
        {
          id: uid('LOG'),
          issue: issue.id,
          actor: actor.id,
          text: `Item checklist baru ditambahkan pada ${actionId}: "${text}".`,
          at: now,
        },
      ],
    }));
    showToast('Item checklist baru ditambahkan.');
  };

  const handleSaveEvaluation = (payload) => {
    const issueId = modalState.issueId;
    const issue = state.issues.find((i) => i.id === issueId);
    if (!issue || !canManageIssue(issue, actor) || ['review', 'closed'].includes(issue.status)) {
      throw new Error('Evaluasi hanya dapat dicatat oleh pengelola pada issue yang masih berjalan.');
    }
    const now = new Date().toISOString();
    const evalId = uid('EVA');

    const newEval = {
      id: evalId,
      issue: issueId,
      actual: payload.actual,
      observation: payload.observation,
      evidence: payload.evidence,
      decision: payload.decision,
      nextReview: payload.nextReview,
      actor: actor.id,
      createdAt: now,
    };

    setState((prev) => {
      const anyBlocked = getIssueActions(prev, issueId).some((a) => a.status === 'blocked');
      const nextStatus =
        payload.decision === 'request' ? 'review' : anyBlocked ? 'blocked' : 'active';

      return {
        ...prev,
        evaluations: [...prev.evaluations, newEval],
        issues: prev.issues.map((i) =>
          i.id === issueId
            ? {
                ...i,
                nextReview: payload.nextReview,
                status: nextStatus,
                updatedAt: now,
                closure:
                  payload.decision === 'request'
                    ? { requestedBy: actor.id, requestedAt: now, evaluation: evalId }
                    : i.closure,
              }
            : i
        ),
        logs: [
          ...prev.logs,
          {
            id: uid('LOG'),
            issue: issueId,
            actor: actor.id,
            text: `Evaluasi dicatat: aktual ${payload.actual} ${issue.unit}; keputusan ${
              payload.decision === 'request'
                ? 'ajukan verifikasi close'
                : payload.decision === 'change'
                  ? 'revisi/tambah action'
                  : 'lanjutkan action'
            }.`,
            at: now,
          },
        ],
      };
    });

    setModalState(null);
    showToast(
      payload.decision === 'request'
        ? 'Pengajuan Close dikirim! Menunggu verifikasi pemeriksa.'
        : 'Hasil evaluasi berkala berhasil dicatat.'
    );
  };

  const handleDecision = (note) => {
    const { issueId, kind } = modalState;
    const issue = state.issues.find((i) => i.id === issueId);
    if (!issue) return;
    const now = new Date().toISOString();

    if (kind === 'reopen' && issue.status !== 'closed') throw new Error('Hanya issue Closed yang dapat dibuka kembali.');
    if (kind === 'reject' && issue.status !== 'review') throw new Error('Issue belum menunggu verifikasi.');
    if (kind === 'approve') {
      if (issue.status !== 'review') throw new Error('Issue belum berstatus menunggu verifikasi close.');
      if (!canApproveClose(issue, actor)) throw new Error('Hanya pemeriksa yang ditunjuk atau OM yang dapat menyetujui.');
      if (issue.closure?.requestedBy === actor.id) {
        throw new Error('Pemohon close dan pemberi persetujuan harus orang yang berbeda.');
      }
      const errs = getClosingErrors(state, issueId);
      if (errs.length) throw new Error(errs.join(' '));

      setState((prev) => ({
        ...prev,
        issues: prev.issues.map((i) =>
          i.id === issueId
            ? {
                ...i,
                status: 'closed',
                updatedAt: now,
                closure: { ...i.closure, approvedBy: actor.id, approvedAt: now, note },
              }
            : i
        ),
        logs: [
          ...prev.logs,
          {
            id: uid('LOG'),
            issue: issueId,
            actor: actor.id,
            text: `Close disetujui resmi: ${note}`,
            at: now,
          },
        ],
      }));
      showToast(`Issue ${issueId} resmi ditutup (Closed)!`);
    } else if (kind === 'reject') {
      if (!canApproveClose(issue, actor) || issue.closure?.requestedBy === actor.id) {
        throw new Error('Hanya pemeriksa berbeda dari pemohon yang dapat mengembalikan pengajuan.');
      }
      setState((prev) => ({
        ...prev,
        issues: prev.issues.map((i) =>
          i.id === issueId
            ? { ...i, status: 'active', closure: null, nextReview: today, updatedAt: now }
            : i
        ),
        logs: [
          ...prev.logs,
          {
            id: uid('LOG'),
            issue: issueId,
            actor: actor.id,
            text: `Pengajuan close dikembalikan untuk tindak lanjut: ${note}`,
            at: now,
          },
        ],
      }));
      showToast(`Pengajuan close ${issueId} dikembalikan ke PIC.`);
    } else if (kind === 'reopen') {
      if (!canManageIssue(issue, actor)) throw new Error('Hanya pemilik issue atau OM yang dapat membuka kembali.');
      setState((prev) => ({
        ...prev,
        issues: prev.issues.map((i) =>
          i.id === issueId
            ? { ...i, status: 'active', closure: null, nextReview: today, updatedAt: now }
            : i
        ),
        logs: [
          ...prev.logs,
          {
            id: uid('LOG'),
            issue: issueId,
            actor: actor.id,
            text: `Issue dibuka kembali (Reopen): ${note}`,
            at: now,
          },
        ],
      }));
      showToast(`Issue ${issueId} dibuka kembali.`);
    }

    setModalState(null);
  };

  const handleLogReminderSent = (issueIds, targetLabel) => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      logs: [
        ...prev.logs,
        ...issueIds.map((issId) => ({
          id: uid('LOG'),
          issue: issId,
          actor: actor.id,
          text: `Pengingat manual dicatat sudah disampaikan kepada ${targetLabel} oleh ${actor.name}.`,
          at: now,
        })),
      ],
    }));
    showToast(`Pengingat untuk ${targetLabel} dicatat pada ${issueIds.length} riwayat issue.`);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify({ ...state, exportedAt: new Date().toISOString() }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `momentum-ops-snapshot-${today}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast('File Snapshot JSON berhasil diunduh.');
  };

  const handleOpenReport = () => setModalState({ type: 'export-report' });

  const handleDownloadReport = async (workspace, snapshotAt) => {
    const { exportWorkspaceXlsx } = await import('./domain/workbookExport');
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
    showToast('Laporan Excel (.xlsx) berhasil diunduh.');
  };

  const handleImportJsonFile = async (file) => {
    try {
      if (file.size > 5_000_000) throw new Error('Ukuran file maksimal 5 MB.');
      const parsed = JSON.parse(await file.text());
      const normalized = normalizeLegacyOrV2State(parsed, state.users);
      setModalState({
        type: 'confirm',
        title: 'Impor Snapshot Workspace Tim?',
        message: `File "${file.name}" berisi ${normalized.issues.length} issue dan ${normalized.actions.length} action. Impor akan menyimpan data tersebut ke database aplikasi.`,
        confirmLabel: 'Impor & Simpan',
        danger: false,
        onConfirm: () => {
          setState(normalized);
          if (!normalized.users.some((u) => u.id === actorId)) {
            setActorId(normalized.users[0]?.id || 'om-jolly');
          }
          setSelectedIssueId(null);
          setActivePage('dashboard');
          setModalState(null);
          showToast('Snapshot workspace tim berhasil dimuat & disimpan ke server!');
        },
      });
    } catch (err) {
      showToast(`Impor ditolak: ${err.message}`);
    }
  };

  const groupedUsers = useMemo(() => {
    const groups = new Map();
    for (const u of state.users) {
      const groupName = ROLES[u.role]?.group || 'Tim Operasional';
      if (!groups.has(groupName)) groups.set(groupName, []);
      groups.get(groupName).push(u);
    }
    return Array.from(groups.entries());
  }, [state.users]);

  const navItems = [
    { id: 'dashboard', label: 'Dashboard OM & Tim', icon: LayoutDashboard },
    { id: 'issues', label: 'Pemetaan Issue', icon: MapIcon, badge: state.issues.filter((i) => i.status !== 'closed').length },
    { id: 'matrix', label: 'Prioritas & Dampak Action', icon: Target },
    { id: 'pic-checklists', label: 'Checklist per PIC', icon: CheckSquare },
    { id: 'cadence', label: 'Evaluasi Berkala', icon: CalendarClock },
    {
      id: 'ai-reminders',
      label: 'Reminder & Tim',
      icon: Sparkles,
      badge: urgentReminderCount || null,
      badgeTone: 'rose',
    },
    { id: 'org-setup', label: 'Organization Setup', icon: Network },
  ];

  const activeIssueForModal = modalState?.issueId ? state.issues.find((i) => i.id === modalState.issueId) : null;
  const activeActionForModal = modalState?.actionId ? state.actions.find((a) => a.id === modalState.actionId) : null;

  return (
    <div className="ops-app min-h-screen flex flex-col lg:flex-row bg-slate-50 text-slate-900">
      <a className="skip-link" href="#workspace-content">Lewati ke konten</a>
      {/* Sidebar Desktop + Mobile Drawer */}
      <aside
        inert={Boolean(selectedIssueId || modalState)}
        className={`ops-sidebar fixed inset-y-0 left-0 z-40 w-64 shrink-0 flex flex-col justify-between p-5 transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 overflow-y-auto no-print ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xl font-extrabold tracking-tight text-white flex items-center gap-1">
                momentum<span className="text-teal-400">.ops</span>
              </div>
              <div className="text-[10px] font-semibold tracking-widest uppercase text-slate-400 mt-0.5">
                Collection Operations
              </div>
            </div>
            <button
              onClick={() => setMobileNavOpen(false)}
              aria-label="Tutup navigasi"
              className="lg:hidden rounded-lg p-1 text-slate-400 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-[11px] text-teal-800">
            <div className="font-bold">Workspace Operasional</div>
            <div className="mt-0.5">Collection · Area 1</div>
          </div>

          <nav id="main-navigation" className="space-y-1" aria-label="Menu Utama">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              return (
                <button
                  aria-current={isActive ? 'page' : undefined}
                  key={item.id}
                  onClick={() => navigate(item.id)}
                  className={`w-full flex items-center justify-between rounded-lg px-3 py-2.5 text-xs font-semibold transition ${
                    isActive
                      ? 'ops-nav-active text-white shadow-sm'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.label}
                  </span>
                  {item.badge ? (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        item.badgeTone === 'rose'
                          ? 'bg-rose-500 text-white'
                          : isActive
                            ? 'bg-teal-800 text-teal-100'
                            : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>

          <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3.5 text-[11px] text-slate-400 space-y-1.5">
            <div className="font-bold text-slate-200">Prinsip Momentum Operasional</div>
            <p>1. Petakan sumber data/tools &amp; interview.</p>
            <p>2. Eksekusi action berdampak besar dulu.</p>
            <p>3. Evaluasi Daily, Weekly, Biweekly.</p>
            <p>4. Close hanya jika target terbukti.</p>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-800 text-[11px] text-slate-400 space-y-2">
          <div className="flex items-center justify-between">
            <span>{formatDateID(today)}</span>
            <button
              onClick={handleOpenReport}
              title="Unduh rekap seluruh issue, action, dan evaluasi terbaru yang tersimpan"
              className="inline-flex items-center gap-1 text-emerald-400 hover:underline font-semibold"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> Unduh Laporan
            </button>
          </div>
          <div className="flex items-center gap-1.5 text-slate-300">
            <Database className="h-3.5 w-3.5 text-teal-400 shrink-0" />
            <span>
              {syncStatus === 'saving'
                ? 'Menyimpan ke server...'
                : syncStatus === 'saved'
                  ? 'Perubahan tersimpan'
                  : 'Belum tersimpan ke server'}
            </span>
          </div>
        </div>
      </aside>

      {/* Mobile Overlay */}
      {mobileNavOpen && (
        <div
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden no-print"
        />
      )}

      {/* Main Content Area */}
      <div inert={Boolean(selectedIssueId || modalState)} className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="ops-topbar sticky top-0 z-20 px-4 sm:px-7 py-4 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden rounded-lg border border-slate-200 p-2 text-slate-700"
              aria-label="Buka navigasi"
              aria-expanded={mobileNavOpen}
              aria-controls="main-navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-teal-700">
                {state.workspaceName || 'Collection Operations Tracker'}
              </div>
              <div className="text-xs text-slate-500">
                {navItems.find((n) => n.id === activePage)?.label || 'Detail Issue & Evaluasi'}
              </div>
            </div>
          </div>

          <div className="ops-toolbar flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50/60 px-2.5 py-1.5 text-xs">
              <UserCircle2 className="h-4 w-4 text-teal-700 shrink-0" />
              <span className="text-slate-600 hidden sm:inline font-medium">Peran Aktif:</span>
              <select
                value={actor.id}
                onChange={(e) => setActorId(e.target.value)}
                aria-label="Pilih PIC atau Peran Aktif"
                className="bg-transparent font-bold text-slate-900 focus:outline-none min-w-0 w-full max-w-[170px] sm:max-w-[230px]"
              >
                {groupedUsers.map(([groupLabel, members]) => (
                  <optgroup key={groupLabel} label={groupLabel}>
                    {members.map((u) => (
                      <option key={u.id} value={u.id}>
                        {`${u.name} — ${u.title || ROLES[u.role]?.label || u.role}`}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <button
              onClick={handleRefreshFromServer}
              title="Sinkronkan data terbaru dari server"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncStatus === 'saving' ? 'animate-spin text-teal-600' : ''}`} />
              <span className="hidden md:inline">Sync</span>
            </button>

            <button
              onClick={() => navigate('ai-reminders')}
              title="Buka pengingat & tim"
              className="relative inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
            >
              <BellRing className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reminder</span>
              {reminders.length > 0 && (
                <span className="rounded-full bg-rose-600 px-1.5 py-0.2 text-[10px] font-bold text-white">
                  {reminders.length}
                </span>
              )}
            </button>

            <button
              onClick={() => window.print()}
              title="Cetak laporan rapat"
              className="hidden md:inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
            </button>

            <button
              onClick={() => setModalState({ type: 'issue' })}
              className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
            >
              <Plus className="h-3.5 w-3.5" /> Issue
            </button>
          </div>
        </header>

        {/* Workspace Page Body */}
        <main id="workspace-content" className="ops-content flex-1 min-w-0 p-4 sm:p-6 max-w-[1680px] w-full mx-auto">
          {bootWarning && (
            <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              {bootWarning}
            </div>
          )}

          {activePage === 'dashboard' && (
            <DashboardView
              state={state}
              today={today}
              onNavigate={navigate}
              onOpenIssue={openIssueDetail}
              onNewIssue={() => setModalState({ type: 'issue' })}
              onSelectPicTasks={(picId) => {
                setSelectedPicId(picId);
                navigate('pic-checklists');
              }}
              onToast={showToast}
            />
          )}

          {activePage === 'issues' && (
            <IssueMappingView
              key={JSON.stringify(pageFilters)}
              state={state}
              today={today}
              initialFilters={pageFilters}
              onOpenIssue={openIssueDetail}
              onNewIssue={() => setModalState({ type: 'issue' })}
            />
          )}

          {activePage === 'matrix' && (
            <ActionMatrixView state={state} today={today} onOpenIssue={openIssueDetail} />
          )}

          {activePage === 'pic-checklists' && (
            <PicChecklistView
              state={state}
              actor={actor}
              today={today}
              selectedPicId={selectedPicId}
              onSelectPic={setSelectedPicId}
              onOpenIssue={openIssueDetail}
              onEditAction={(issId, actId) => setModalState({ type: 'action', issueId: issId, actionId: actId })}
              onToggleChecklist={handleToggleChecklist}
              onAddChecklistItem={handleAddChecklistItem}
              onJumpAiReminder={(picId) => {
                setReminderTargetPic(picId);
                navigate('ai-reminders');
              }}
            />
          )}

          {activePage === 'cadence' && (
            <CadenceEvaluationView
              state={state}
              actor={actor}
              today={today}
              onOpenIssue={openIssueDetail}
              onEvaluate={(issId) => setModalState({ type: 'evaluate', issueId: issId })}
            />
          )}

          {activePage === 'ai-reminders' && (
            <AiReminderCollabView
              state={state}
              today={today}
              initialTargetPic={reminderTargetPic}
              onOpenIssue={openIssueDetail}
              onLogReminderSent={handleLogReminderSent}
              onExportJson={handleExportJson}
              onExportReport={handleOpenReport}
              onImportJsonFile={handleImportJsonFile}
              onResetDemo={() =>
                setModalState({
                  type: 'confirm',
                  title: 'Pulihkan Data Awal Workspace?',
                  message:
                    'Seluruh issue dan perubahan saat ini akan diganti dengan 60 issue bawaan workspace. Ekspor Snapshot JSON terlebih dahulu untuk menyimpan pekerjaan Anda.',
                  confirmLabel: 'Pulihkan Data Awal',
                  danger: false,
                  onConfirm: () => {
                    const fresh = createDemoSeed(today);
                    setState(fresh);
                    setActorId(fresh.users[0].id);
                    setSelectedIssueId(null);
                    setBootWarning('');
                    setModalState(null);
                    navigate('dashboard');
                    showToast('Data awal workspace berhasil dipulihkan.');
                  },
                })
              }
              onStartCleanWorkspace={() =>
                setModalState({
                  type: 'confirm',
                  title: 'Kosongkan Seluruh Issue Workspace?',
                  message:
                    'Seluruh issue, action, evaluasi, dan riwayat akan dihapus. Daftar anggota tim/PIC tetap dipertahankan. Ekspor Snapshot JSON terlebih dahulu untuk menyimpan pekerjaan Anda.',
                  confirmLabel: 'Kosongkan Workspace',
                  danger: true,
                  onConfirm: () => {
                    const clean = createCleanWorkspace(state.users, today);
                    setState(clean);
                    setSelectedIssueId(null);
                    setModalState(null);
                    navigate('dashboard');
                    showToast('Workspace bersih siap digunakan untuk tracking operasional nyata!');
                  },
                })
              }
              onAddUser={(newUser) => {
                setState((prev) => ({ ...prev, users: [...prev.users, newUser] }));
                showToast(`PIC baru "${newUser.name}" berhasil ditambahkan ke tim.`);
              }}
              onToast={showToast}
            />
          )}
          {activePage === 'org-setup' && (
            <OrgSetupView
              state={state}
              actor={actor}
              today={today}
              onSelectActor={(newId) => {
                setActorId(newId);
                const chosen = findUser(state.users, newId);
                showToast(`Peran Aktif diubah menjadi: ${chosen.name} (${chosen.title || chosen.role})`);
              }}
              onSelectPicChecklist={(picId) => {
                setSelectedPicId(picId);
                navigate('pic-checklists');
              }}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      {selectedIssueId && !modalState && (
        <ConfirmationModal title={`Detail Issue · ${selectedIssueId}`} onClose={closeIssueDetail} maxWidth="max-w-7xl">
          <div className="ops-content bg-slate-50 p-3 sm:p-5">
            <IssueDetailView
              key={selectedIssueId}
              state={state}
              issueId={selectedIssueId}
              actor={actor}
              today={today}
              embedded
              onBack={closeIssueDetail}
              onEditIssue={(id) => setModalState({ type: 'issue', issueId: id })}
              onNewAction={(issId) => setModalState({ type: 'action', issueId: issId })}
              onEditAction={(issId, actId) => setModalState({ type: 'action', issueId: issId, actionId: actId })}
              onToggleChecklist={handleToggleChecklist}
              onAddChecklistItem={handleAddChecklistItem}
              onEvaluate={(issId) => setModalState({ type: 'evaluate', issueId: issId })}
              onDecision={(issId, kind) => setModalState({ type: 'decision', issueId: issId, kind })}
            />
          </div>
        </ConfirmationModal>
      )}
      {modalState?.type === 'issue' && (
        <IssueModal
          state={state}
          actor={actor}
          today={today}
          existingIssue={activeIssueForModal}
          onClose={() => setModalState(null)}
          onSave={handleSaveIssue}
        />
      )}

      {modalState?.type === 'action' && activeIssueForModal && (
        <ActionModal
          state={state}
          issue={activeIssueForModal}
          actor={actor}
          existingAction={activeActionForModal}
          onClose={() => setModalState(null)}
          onSave={handleSaveAction}
        />
      )}

      {modalState?.type === 'evaluate' && activeIssueForModal && (
        <EvaluationModal
          state={state}
          issue={activeIssueForModal}
          today={today}
          onClose={() => setModalState(null)}
          onSave={handleSaveEvaluation}
        />
      )}

      {modalState?.type === 'decision' && activeIssueForModal && (
        <DecisionModal
          issue={activeIssueForModal}
          kind={modalState.kind}
          onClose={() => setModalState(null)}
          onConfirm={handleDecision}
        />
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
        <ExportReportModal
          pendingSaves={saveQueue.current}
          hasUnsavedChanges={syncStatus !== 'saved'}
          onClose={() => setModalState(null)}
          onDownload={handleDownloadReport}
        />
      )}

      {/* Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 max-w-sm rounded-xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-xl border border-slate-700 no-print"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
