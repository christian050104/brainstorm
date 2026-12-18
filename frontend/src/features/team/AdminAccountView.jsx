'use client';

import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ROLES, managerIdsOf } from '@/lib/domain/opsEngine';
import { managerCandidates, structureChangeImpact } from '@/lib/domain/orgAccess';
import { RoleBadge } from '@/components/ui/Badge';
import ConfirmationModal from '@/components/ui/Modal';
import Pagination, { usePagination } from '@/components/ui/Pagination';

const CHANNEL_SUGGESTIONS = [
  'CTB Household',
  'OBC Dunning',
  'Mobile Visitor',
  'CTB Household & OBC Dunning',
  'Mobile Visitor & OBC Dunning',
  'Data & Performance Segment 3',
  'Tools, Data & Automation',
  'Admin & Roster Support',
  'All Channel Area 1',
];

function computeUserWorkload(state, userId) {
  const openOwnedIssues = state.issues.filter((i) => i.status !== 'closed' && i.owner === userId).length;
  const openReviews = state.issues.filter((i) => i.status !== 'closed' && i.reviewer === userId).length;
  const activeIssueIds = new Set(state.issues.filter((i) => i.status !== 'closed').map((i) => i.id));
  const openActions = state.actions.filter(
    (a) => a.pic === userId && a.status !== 'done' && activeIssueIds.has(a.issue)
  ).length;

  const totalHistoricalRefs =
    state.issues.filter(
      (i) =>
        i.owner === userId ||
        i.reviewer === userId ||
        i.closure?.requestedBy === userId ||
        i.closure?.approvedBy === userId
    ).length +
    state.actions.filter((a) => a.pic === userId).length +
    state.evaluations.filter((e) => e.actor === userId).length +
    state.logs.filter((l) => l.actor === userId).length;

  return {
    openOwnedIssues,
    openReviews,
    openActions,
    totalOpen: openOwnedIssues + openReviews + openActions,
    totalHistoricalRefs,
  };
}

export default function AdminAccountView({
  state,
  actor,
  onWorkspaceUpdated,
  onNavigateOrg,
  onToast,
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'inactive'
  const [roleFilter, setRoleFilter] = useState('');

  // Modal state:
  // { mode: 'create' } | { mode: 'edit', user } | { mode: 'password', user }
  // | { mode: 'offboard', user } | { mode: 'delete', user }
  const [dialog, setDialog] = useState(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState('');

  // Form fields for create/edit
  const [form, setForm] = useState({
    name: '',
    username: '',
    password: '',
    role: 'TL',
    title: 'Leader Operasional',
    channel: 'CTB Household',
    site: 'SUMBAGUT · CTB Household',
    managerIds: [],
  });

  const [newPassword, setNewPassword] = useState('');
  const [handoverTargetId, setHandoverTargetId] = useState('');

  const workloads = useMemo(() => {
    const map = new Map();
    for (const u of state.users) {
      map.set(u.id, computeUserWorkload(state, u.id));
    }
    return map;
  }, [state]);

  const activeUsers = useMemo(() => state.users.filter((u) => u.isActive !== false), [state.users]);
  const inactiveUsers = useMemo(() => state.users.filter((u) => u.isActive === false), [state.users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.users.filter((u) => {
      const isAct = u.isActive !== false;
      if (statusFilter === 'active' && !isAct) return false;
      if (statusFilter === 'inactive' && isAct) return false;
      if (roleFilter && u.role !== roleFilter) return false;
      if (q) {
        const hay = [u.name, u.username, u.title, u.role, u.channel, u.site, u.reportsTo]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [state.users, search, statusFilter, roleFilter]);

  const filterKey = JSON.stringify([search, statusFilter, roleFilter]);
  const pagination = usePagination(filteredUsers, filterKey);

  const openCreateModal = () => {
    setDialogError('');
    setForm({
      name: '',
      username: '',
      password: '',
      role: 'TL',
      title: 'Leader Operasional',
      channel: 'CTB Household',
      site: 'SUMBAGUT · CTB Household',
      managerIds: [],
    });
    setDialog({ mode: 'create' });
  };

  const openEditModal = (user) => {
    setDialogError('');
    setForm({
      name: user.name || '',
      username: user.username || '',
      password: '',
      role: user.role || 'TL',
      title: user.title || ROLES[user.role]?.label || '',
      channel: user.channel || '',
      site: user.site || '',
      managerIds: managerIdsOf(user, state.users),
    });
    setDialog({ mode: 'edit', user });
  };

  const openPasswordModal = (user) => {
    setDialogError('');
    setNewPassword('');
    setDialog({ mode: 'password', user });
  };

  const openOffboardModal = (user) => {
    setDialogError('');
    const candidates = activeUsers.filter((u) => u.id !== user.id && u.role !== 'Admin');
    setHandoverTargetId(candidates[0]?.id || activeUsers.find((u) => u.id !== user.id)?.id || '');
    setDialog({ mode: 'offboard', user });
  };

  const openDeleteModal = (user) => {
    setDialogError('');
    const candidates = activeUsers.filter((u) => u.id !== user.id && u.role !== 'Admin');
    setHandoverTargetId(candidates[0]?.id || activeUsers.find((u) => u.id !== user.id)?.id || '');
    setDialog({ mode: 'delete', user });
  };

  const handleSaveUserForm = async (e) => {
    e.preventDefault();
    setDialogError('');
    setBusy(true);
    try {
      if (dialog.mode === 'create') {
        const res = await fetch('/api/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(form),
        });
        const data = await res.json();
        if (!res.ok || !data?.ok) throw new Error(data?.error || 'Gagal membuat akun baru.');
        onWorkspaceUpdated(data.workspace);
        onToast(`Anggota tim baru "${form.name}" (@${form.username}) berhasil ditambahkan!`);
      } else {
        const res = await fetch(`/api/users/${encodeURIComponent(dialog.user.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: form.name,
            username: form.username,
            // Tanpa email, server mengganti email akun dengan username@momentum.ops.
            email: dialog.user.email || '',
            role: form.role,
            title: form.title,
            channel: form.channel,
            site: form.site,
            managerIds: form.managerIds,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.ok) throw new Error(data?.error || 'Gagal memperbarui struktur akun.');
        onWorkspaceUpdated(data.workspace);
        onToast(`Struktur & akun "${form.name}" berhasil diperbarui!`);
      }
      setDialog(null);
    } catch (err) {
      setDialogError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setDialogError('');
    if (newPassword.length < 8) {
      setDialogError('Password baru minimal 8 karakter.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/users/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: dialog.user.id, newPassword }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.error || 'Gagal mereset password.');
      onToast(`Password untuk "${dialog.user.name}" (@${dialog.user.username}) berhasil direset.`);
      setDialog(null);
    } catch (err) {
      setDialogError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleReactivate = async (user) => {
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(user.id)}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: true }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.error || 'Gagal mengaktifkan kembali akun.');
      onWorkspaceUpdated(data.workspace);
      onToast(`Akun "${user.name}" (@${user.username}) aktif kembali.`);
    } catch (err) {
      onToast(err.message);
    }
  };

  const handleConfirmOffboard = async (e) => {
    e.preventDefault();
    setDialogError('');
    const wl = workloads.get(dialog.user.id);
    if (wl?.totalOpen > 0 && !handoverTargetId) {
      setDialogError('Pilih PIC pengganti untuk menerima serah terima tugas aktif.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(dialog.user.id)}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isActive: false,
          handoverToUserId: handoverTargetId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.error || 'Gagal menonaktifkan akun.');
      onWorkspaceUpdated(data.workspace);
      onToast(`Akun "${dialog.user.name}" dinonaktifkan & tugas aktif telah diserahterimakan.`);
      setDialog(null);
    } catch (err) {
      setDialogError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async (e) => {
    e.preventDefault();
    setDialogError('');
    const wl = workloads.get(dialog.user.id);
    if (wl?.totalHistoricalRefs > 0 && !handoverTargetId) {
      setDialogError('Pilih PIC tujuan pengalihan riwayat data sebelum menghapus permanen.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/users/${encodeURIComponent(dialog.user.id)}/delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transferToUserId: wl?.totalHistoricalRefs > 0 ? handoverTargetId : null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.error || 'Gagal menghapus akun.');
      onWorkspaceUpdated(data.workspace);
      onToast(`Akun "${dialog.user.name}" berhasil dihapus permanen dari database MySQL.`);
      setDialog(null);
    } catch (err) {
      setDialogError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (actor?.role !== 'Admin') {
    return (
      <div className="rounded-xl border border-rose-200 bg-white p-8 text-center">
        <p className="text-sm font-bold text-rose-800">Halaman ini khusus untuk akun Administrator Sistem (`admin`).</p>
      </div>
    );
  }

  const ctbCount = activeUsers.filter((u) => (u.channel || '').toLowerCase().includes('ctb')).length;
  const obcCount = activeUsers.filter((u) => (u.channel || '').toLowerCase().includes('obc')).length;
  const visitorCount = activeUsers.filter((u) => (u.channel || '').toLowerCase().includes('visitor')).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-700">
            <Shield className="h-3.5 w-3.5" />
            Panel Khusus Administrator Sistem
          </span>
          <h1 className="text-2xl font-bold text-slate-900 mt-0.5">
            Manajemen Akun &amp; Struktur Tim Operasional
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-3xl">
            Kelola penambahan anggota tim baru, perubahan jabatan atau mutasi regional/channel, reset password, hingga
            pengurangan tim (nonaktifkan akun disertai serah terima tugas aktif otomatis ke PIC pengganti).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={onNavigateOrg}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Lihat Bagan Organisasi
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-teal-700"
          >
            <UserPlus className="h-4 w-4" />
            Tambah Anggota / Tim Baru
          </button>
        </div>
      </div>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <span className="text-xs font-semibold uppercase text-slate-500">Akun Aktif di MySQL</span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900">{activeUsers.length}</span>
            <span className="text-xs font-semibold text-emerald-700">dari {state.users.length} akun</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">Dapat login &amp; menerima penugasan</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <span className="text-xs font-semibold uppercase text-slate-500">Manajemen &amp; Koordinator</span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900">
              {activeUsers.filter((u) => ['Management', 'OM', 'SPV'].includes(u.role)).length}
            </span>
            <span className="text-xs font-semibold text-indigo-700">
              + {activeUsers.filter((u) => ['Analyst', 'Expert', 'IT', 'Support'].includes(u.role)).length} Support/Expert
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">Pengarah, pemeriksa close &amp; fungsional</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <span className="text-xs font-semibold uppercase text-slate-500">Kekuatan Lini Channel</span>
          <div className="mt-2 text-sm font-extrabold text-slate-900">
            CTB: {ctbCount} · OBC: {obcCount} · Visitor: {visitorCount}
          </div>
          <p className="mt-2 text-xs text-slate-500">Otomatis tersinkron ke halaman Organization Setup</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <span className="text-xs font-semibold uppercase text-slate-500">Nonaktif / Offboarded</span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-900">{inactiveUsers.length}</span>
            <span className="text-xs font-semibold text-slate-500">akun</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">Akses login dicabut, histori audit tetap aman</p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-6">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, @username, jabatan, channel, regional, atau atasan..."
              className="h-10 w-full rounded-lg border border-slate-300 pl-9 pr-8 text-xs"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Hapus pencarian akun"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <select
            aria-label="Filter status akun"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="md:col-span-3 h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs"
          >
            <option value="all">Semua Status ({state.users.length})</option>
            <option value="active">Aktif ({activeUsers.length})</option>
            <option value="inactive">Nonaktif / Offboarded ({inactiveUsers.length})</option>
          </select>

          <select
            aria-label="Filter role akun"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="md:col-span-3 h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs"
          >
            <option value="">Semua Role Sistem</option>
            {Object.entries(ROLES).map(([key, cfg]) => (
              <option key={key} value={key}>
                {cfg.label} ({cfg.short})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Accounts Table */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-3 pr-3">Nama &amp; Username Login</th>
                <th className="py-3 px-2">Jabatan &amp; Role</th>
                <th className="py-3 px-2">Channel, Lokasi &amp; Atasan</th>
                <th className="py-3 px-2">Beban Aktif</th>
                <th className="py-3 px-2">Status</th>
                <th className="py-3 pl-2 text-right">Pengelolaan Admin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagination.rows.map((u) => {
                const isAct = u.isActive !== false;
                const wl = workloads.get(u.id) || { openOwnedIssues: 0, openActions: 0, openReviews: 0, totalOpen: 0 };
                const isSelf = u.id === actor.id;

                return (
                  <tr key={u.id} className={`hover:bg-slate-50 transition ${!isAct ? 'opacity-65 bg-slate-50/50' : ''}`}>
                    <td className="py-3.5 pr-3 align-top">
                      <div className="font-bold text-sm text-slate-900">{u.name}</div>
                      <div className="mt-0.5 font-mono text-[11px] text-teal-700">@{u.username || u.id}</div>
                    </td>

                    <td className="py-3.5 px-2 align-top">
                      <div className="font-semibold text-slate-800">{u.title || ROLES[u.role]?.label}</div>
                      <div className="mt-1">
                        <RoleBadge role={u.role} />
                      </div>
                    </td>

                    <td className="py-3.5 px-2 align-top max-w-xs">
                      <div className="font-medium text-slate-800">{u.channel || '—'}</div>
                      <div className="text-[11px] text-slate-500">{u.site || '—'}</div>
                      {u.reportsTo && (
                        <div className="text-[11px] text-slate-400 mt-0.5">Atasan: {u.reportsTo}</div>
                      )}
                    </td>

                    <td className="py-3.5 px-2 align-top whitespace-nowrap">
                      {wl.totalOpen > 0 ? (
                        <div className="space-y-0.5 text-[11px]">
                          <div>
                            Issue: <strong>{wl.openOwnedIssues}</strong> · Review: <strong>{wl.openReviews}</strong>
                          </div>
                          <div>
                            Action aktif: <strong className="text-teal-700">{wl.openActions}</strong>
                          </div>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">0 tugas terbuka</span>
                      )}
                    </td>

                    <td className="py-3.5 px-2 align-top whitespace-nowrap">
                      {isAct ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" /> Aktif
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                          Nonaktif
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 pl-2 align-top text-right whitespace-nowrap">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3 w-3" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => openPasswordModal(u)}
                          className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-800 hover:bg-indigo-100"
                        >
                          <KeyRound className="h-3 w-3" /> Password
                        </button>
                        {!isSelf && (
                          <>
                            {isAct ? (
                              <button
                                type="button"
                                onClick={() => openOffboardModal(u)}
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                              >
                                <UserMinus className="h-3 w-3" /> Nonaktifkan
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleReactivate(u)}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                              >
                                <UserCheck className="h-3 w-3" /> Aktifkan
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openDeleteModal(u)}
                              title="Hapus akun permanen"
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {!filteredUsers.length && (
          <p className="py-10 text-center text-sm text-slate-500">Tidak ada akun yang cocok dengan filter pencarian.</p>
        )}

        <Pagination {...pagination} itemLabel="akun" ariaLabel="Halaman manajemen akun" />
      </section>

      {/* Modal 1: Create / Edit Team Member Structure */}
      {(dialog?.mode === 'create' || dialog?.mode === 'edit') && (
        <ConfirmationModal
          title={
            dialog.mode === 'create'
              ? 'Tambah Anggota / Tim Baru ke Database MySQL'
              : `Ubah Struktur & Jabatan · ${dialog.user.name}`
          }
          subtitle="Perubahan struktur jabatan, channel, dan regional otomatis memperbarui Organization Setup & hak akses sistem"
          onClose={() => setDialog(null)}
          maxWidth="max-w-2xl"
        >
          <form onSubmit={handleSaveUserForm}>
            <div className="p-6 space-y-4 text-xs">
              {dialogError && (
                <div className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 font-semibold text-rose-800">
                  {dialogError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block font-semibold text-slate-700">
                  Nama Lengkap *
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        name: val,
                        username:
                          dialog.mode === 'create' && !prev.username
                            ? val
                                .trim()
                                .toLowerCase()
                                .replace(/[^a-z0-9]+/g, '.')
                                .replace(/^\.+|\.+$/g, '')
                                .slice(0, 24)
                            : prev.username,
                      }));
                    }}
                    placeholder="Contoh: Budi Santoso"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                    required
                  />
                </label>

                <label className="block font-semibold text-slate-700">
                  Username Login *
                  <input
                    type="text"
                    value={form.username}
                    onChange={(e) => setForm((prev) => ({ ...prev, username: e.target.value.toLowerCase() }))}
                    placeholder="Contoh: budi.ctb"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900"
                    required
                  />
                </label>
              </div>

              {dialog.mode === 'create' && (
                <label className="block font-semibold text-slate-700">
                  Password Awal Login (Minimal 8 Karakter) *
                  <input
                    type="text"
                    value={form.password}
                    onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
                    placeholder="Contoh: Momentum#2026"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                    required
                  />
                </label>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block font-semibold text-slate-700">
                  Level Wewenang / Role Sistem *
                  <select
                    value={form.role}
                    onChange={(e) => {
                      const nextRole = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        role: nextRole,
                        title: ROLES[nextRole]?.label || prev.title,
                      }));
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                  >
                    {Object.entries(ROLES).map(([key, cfg]) => (
                      <option key={key} value={key}>
                        {cfg.label} ({cfg.short})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block font-semibold text-slate-700">
                  Nama Jabatan Spesifik (Title) *
                  <input
                    type="text"
                    value={form.title}
                    onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                    placeholder="Contoh: Leader CTB Sumbagut / Koordinator HH Area 1"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                    required
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block font-semibold text-slate-700">
                  Channel / Lini Operasional
                  <input
                    type="text"
                    list="channel-suggestions"
                    value={form.channel}
                    onChange={(e) => setForm((prev) => ({ ...prev, channel: e.target.value }))}
                    placeholder="CTB Household / OBC Dunning / Mobile Visitor"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                  <datalist id="channel-suggestions">
                    {CHANNEL_SUGGESTIONS.map((ch) => (
                      <option key={ch} value={ch} />
                    ))}
                  </datalist>
                </label>

                <label className="block font-semibold text-slate-700">
                  Lokasi / Regional / Site *
                  <input
                    type="text"
                    value={form.site}
                    onChange={(e) => setForm((prev) => ({ ...prev, site: e.target.value }))}
                    placeholder="Contoh: SUMBAGUT · CTB Household"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                    required
                  />
                </label>

                <ManagerPicker
                  users={state.users}
                  userId={dialog.mode === 'edit' ? dialog.user.id : null}
                  role={form.role}
                  value={form.managerIds}
                  onChange={(ids) => setForm((prev) => ({ ...prev, managerIds: ids }))}
                />
              </div>
              {dialog.mode === 'edit' && (() => {
                const impact = structureChangeImpact(state, dialog.user.id, { role: form.role, managerIds: form.managerIds });
                return impact.length > 0 ? (
                  <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-amber-900">
                    <p className="font-bold">Dampak perubahan ini:</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5">{impact.map((t) => <li key={t}>{t}</li>)}</ul>
                  </div>
                ) : null;
              })()}
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
              <button
                type="button"
                onClick={() => setDialog(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-teal-600 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                {busy
                  ? 'Menyimpan...'
                  : dialog.mode === 'create'
                    ? 'Buat Akun & Tambah ke Tim'
                    : 'Simpan Perubahan Struktur'}
              </button>
            </div>
          </form>
        </ConfirmationModal>
      )}

      {/* Modal 2: Admin Reset Password */}
      {dialog?.mode === 'password' && (
        <ConfirmationModal
          title={`Reset Password · ${dialog.user.name}`}
          subtitle={`Username: @${dialog.user.username} — Sesi login lama pengguna ini akan otomatis dicabut`}
          onClose={() => setDialog(null)}
          maxWidth="max-w-md"
        >
          <form onSubmit={handleResetPassword}>
            <div className="p-6 space-y-3.5 text-xs">
              {dialogError && (
                <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 font-semibold text-rose-800">
                  {dialogError}
                </div>
              )}
              <label className="block font-semibold text-slate-700">
                Password Baru (Minimal 8 Karakter) *
                <input
                  type="text"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Masukkan password baru untuk PIC ini"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  required
                />
              </label>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
              <button
                type="button"
                onClick={() => setDialog(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {busy ? 'Menyimpan...' : 'Reset Password'}
              </button>
            </div>
          </form>
        </ConfirmationModal>
      )}

      {/* Modal 3: Pengurangan Tim — Nonaktifkan & Serah Terima Tugas (Offboarding) */}
      {dialog?.mode === 'offboard' && (
        <ConfirmationModal
          title={`Nonaktifkan Anggota Tim · ${dialog.user.name}`}
          subtitle="Pengurangan tim dengan mencabut akses login & menyerahkan tugas aktif ke PIC pengganti"
          onClose={() => setDialog(null)}
          maxWidth="max-w-lg"
        >
          <form onSubmit={handleConfirmOffboard}>
            <div className="p-6 space-y-4 text-xs">
              {dialogError && (
                <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 font-semibold text-rose-800">
                  {dialogError}
                </div>
              )}

              {(() => {
                const wl = workloads.get(dialog.user.id) || { totalOpen: 0, openOwnedIssues: 0, openReviews: 0, openActions: 0 };
                return (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-amber-950 space-y-1.5">
                    <div className="font-bold">Ringkasan Tanggung Jawab Terbuka Saat Ini:</div>
                    <p>
                      • <strong>{wl.openOwnedIssues}</strong> Issue aktif sebagai pemilik ·{' '}
                      <strong>{wl.openReviews}</strong> Issue sebagai pemeriksa close ·{' '}
                      <strong>{wl.openActions}</strong> Action/checklist belum selesai.
                    </p>
                    <p className="text-[11px] text-amber-900">
                      Riwayat evaluasi dan log masa lalu atas nama {dialog.user.name} tetap terjaga utuh untuk audit.
                    </p>
                  </div>
                );
              })()}

              <label className="block font-semibold text-slate-700">
                Serah Terima Tugas Aktif Kepada (PIC Pengganti) *
                <select
                  value={handoverTargetId}
                  onChange={(e) => setHandoverTargetId(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="">-- Pilih PIC Pengganti --</option>
                  {activeUsers
                    .filter((u) => u.id !== dialog.user.id)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} — {u.title || u.role} ({u.site})
                      </option>
                    ))}
                </select>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
              <button
                type="button"
                onClick={() => setDialog(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                {busy ? 'Memproses...' : 'Nonaktifkan & Serahkan Tugas'}
              </button>
            </div>
          </form>
        </ConfirmationModal>
      )}

      {/* Modal 4: Hapus Akun Permanen */}
      {dialog?.mode === 'delete' && (
        <ConfirmationModal
          title={`Hapus Permanen Akun · ${dialog.user.name}`}
          subtitle="Menghapus baris akun dari tabel MySQL secara permanen"
          onClose={() => setDialog(null)}
          maxWidth="max-w-lg"
        >
          <form onSubmit={handleConfirmDelete}>
            <div className="p-6 space-y-4 text-xs">
              {dialogError && (
                <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 font-semibold text-rose-800">
                  {dialogError}
                </div>
              )}

              {(() => {
                const wl = workloads.get(dialog.user.id) || { totalHistoricalRefs: 0 };
                return wl.totalHistoricalRefs > 0 ? (
                  <>
                    <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-rose-950 space-y-1">
                      <div className="font-bold">
                        Akun ini terkait pada {wl.totalHistoricalRefs} catatan issue/action/evaluasi/log.
                      </div>
                      <p>
                        Jika hanya karena pengurangan/resign tim, disarankan menggunakan tombol{' '}
                        <strong>Nonaktifkan</strong> agar nama asli tetap tercatat di riwayat lama. Jika tetap ingin
                        menghapus permanen, pilih PIC tujuan pengalihan data di bawah:
                      </p>
                    </div>
                    <label className="block font-semibold text-slate-700">
                      Alihkan Seluruh Referensi Data &amp; Riwayat Ke *
                      <select
                        value={handoverTargetId}
                        onChange={(e) => setHandoverTargetId(e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                        required
                      >
                        <option value="">-- Pilih PIC Tujuan Pengalihan --</option>
                        {activeUsers
                          .filter((u) => u.id !== dialog.user.id)
                          .map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.name} — {u.title || u.role}
                            </option>
                          ))}
                      </select>
                    </label>
                  </>
                ) : (
                  <p className="text-slate-700 leading-relaxed">
                    Akun <strong>{dialog.user.name}</strong> (<code>@{dialog.user.username}</code>) belum memiliki
                    keterkaitan pada issue atau riwayat apa pun sehingga aman dihapus permanen.
                  </p>
                );
              })()}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
              <button
                type="button"
                onClick={() => setDialog(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {busy ? 'Menghapus...' : 'Hapus Permanen dari MySQL'}
              </button>
            </div>
          </form>
        </ConfirmationModal>
      )}
    </div>
  );
}


/** Atasan langsung dipilih dari daftar akun (bisa lebih dari satu), bukan diketik. */
function ManagerPicker({ users, userId, role, value, onChange }) {
  if (role === 'Admin') {
    return <p className="self-end text-[11px] text-slate-500">Akun Admin tidak masuk struktur tim, jadi tidak punya atasan.</p>;
  }
  const candidates = managerCandidates(users, userId);
  const order = { Management: 0, OM: 1, SPV: 2, Analyst: 3, Expert: 3, IT: 3, TL: 4, Support: 5, Agent: 6 };
  candidates.sort((a, b) => (order[a.role] ?? 9) - (order[b.role] ?? 9) || a.name.localeCompare(b.name));
  const toggle = (id) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  return (
    <fieldset className="block font-semibold text-slate-700">
      <legend>Atasan Langsung</legend>
      <div className="mt-1 max-h-40 overflow-y-auto rounded-lg border border-slate-300 p-1.5">
        {candidates.map((u) => (
          <label key={u.id} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 font-normal hover:bg-slate-50">
            <input type="checkbox" checked={value.includes(u.id)} onChange={() => toggle(u.id)} className="h-3.5 w-3.5 accent-teal-600" />
            <span className="text-slate-800">{u.name}</span>
            <span className="truncate text-[11px] text-slate-500">{u.title || u.role}</span>
          </label>
        ))}
      </div>
      <span className="mt-1 block text-[11px] font-normal text-slate-500">
        {value.length === 0 && !['OM', 'Management'].includes(role)
          ? 'Belum ada atasan: tidak ada yang bisa menugaskan akun ini.'
          : 'Boleh lebih dari satu (misal Leader OBC melapor ke dua Koordinator). Atasan yang dipilih bisa menugaskan akun ini.'}
      </span>
    </fieldset>
  );
}
