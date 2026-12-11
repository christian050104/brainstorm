import React, { useEffect, useRef, useState } from 'react';
import {
  BellRing,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  MessageCircle,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { composeAiReminderDraft, findUser, formatDateID, generateReminders } from '@/lib/domain/opsEngine';
import { PriorityBadge } from '@/components/ui/Badge';
import ReminderAutomationPanel from '@/features/reminders/ReminderAutomationPanel';

export default function ReminderCenterView({
  state,
  actor,
  today,
  aiEnabled = false,
  initialTargetPic = 'all',
  onOpenIssue,
  onLogReminderSent,
  onExportJson,
  onExportReport,
  onImportJsonFile,
  onRestoreSample,
  onStartCleanWorkspace,
  onOpenAccountMgmt,
  onToast,
}) {
  const [targetPic, setTargetPic] = useState(initialTargetPic || 'all');
  const [tone, setTone] = useState('collaborative'); // 'collaborative' | 'firm' | 'escalation'
  const [kindFilter, setKindFilter] = useState('');
  const [draftText, setDraftText] = useState('');
  const [copied, setCopied] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [tab, setTab] = useState('pengingat');
  const fileInputRef = useRef(null);

  const isAdmin = actor?.role === 'Admin';
  const activeOpsTeam = state.users.filter((u) => u.isActive !== false && u.role !== 'Admin');

  useEffect(() => {
    if (initialTargetPic) setTargetPic(initialTargetPic);
  }, [initialTargetPic]);

  const freshDraft = composeAiReminderDraft({ state, targetPicId: targetPic, tone, today });
  const staleDraft = dirty && freshDraft !== draftText;

  // Keep regenerating while the user has not touched the text; once they edit it, a background refresh of the
  // workspace must not wipe their changes (they can pull the new draft with "Reset Draf").
  useEffect(() => {
    if (!dirty) setDraftText(freshDraft);
  }, [freshDraft, dirty]);

  useEffect(() => {
    setDirty(false);
  }, [targetPic, tone]);

  useEffect(() => {
    setShowAll(false);
  }, [targetPic, kindFilter]);

  const reminders = generateReminders(state, today);
  const filteredReminders = reminders.filter((r) => {
    if (targetPic !== 'all' && r.picId !== targetPic) return false;
    if (kindFilter && r.kind !== kindFilter) return false;
    return true;
  });

  const handleCopyDraft = async () => {
    try {
      await navigator.clipboard.writeText(draftText);
      setCopied(true);
      onToast('Pesan disalin. Tempel ke WhatsApp atau Microsoft Teams.');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      onToast('Blok teks pesan lalu tekan Ctrl+C untuk menyalin.');
    }
  };

  const kindCounts = reminders.reduce((acc, r) => ({ ...acc, [r.kind]: (acc[r.kind] || 0) + 1 }), {});
  const kindLabel = (kind, label) => `${label} (${kindCounts[kind] || 0})`;
  const visibleReminders = showAll ? filteredReminders : filteredReminders.slice(0, 30);
  const relevantIssueCount = new Set(filteredReminders.map((r) => r.issueId)).size;

  const handleOpenWhatsApp = () => {
    if (!draftText.trim()) {
      onToast('Pesan masih kosong.');
      return;
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(draftText)}`, '_blank', 'noopener,noreferrer');
  };

  const handlePolishWithAi = async () => {
    setAiLoading(true);
    try {
      const res = await fetch('/api/ai/reminder-polish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: draftText }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setDraftText(data.text);
      setDirty(true);
      onToast('Draf pesan dirapikan oleh AI. Periksa kembali sebelum dikirim.');
    } catch (err) {
      onToast(`AI belum bisa dipakai: ${err.message}`);
    } finally {
      setAiLoading(false);
    }
  };

  const handleMarkReminded = () => {
    const relevantIssues = Array.from(new Set(filteredReminders.map((r) => r.issueId)));
    if (!relevantIssues.length) {
      onToast('Tidak ada issue terlambat/jatuh tempo pada target ini untuk dicatat.');
      return;
    }
    const targetLabel = targetPic === 'all' ? 'Seluruh Tim (Briefing Grup)' : findUser(state.users, targetPic)?.name || targetPic;
    onLogReminderSent(relevantIssues, targetLabel);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">
          Reminder Tenggat &amp; Laporan
        </span>
        <h1 className="text-2xl font-bold text-slate-900 mt-0.5">
          Pengingat PIC &amp; Laporan Tim
        </h1>
        <p className="text-sm text-slate-600 mt-1 max-w-3xl">
          Sistem mendeteksi tenggat terlewat, blocker, checklist yang lama tidak diperbarui, dan jadwal evaluasi, lalu menyusun
          pesan pengingat siap kirim ke WhatsApp/Teams. Setelah mengirim, catat pengingatnya agar tercatat di riwayat issue.
        </p>
      </div>

      <div role="tablist" aria-label="Bagian halaman" className="flex gap-1 border-b border-slate-200 no-print">
        {[['pengingat', `Pengingat (${reminders.length})`], ['laporan', 'Laporan & Data']].map(([id, label]) => (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold transition ${
              tab === id ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'pengingat' && (<>
      {/* Top Two-Column Studio: AI Composer + Trigger Queue */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left 6 cols: AI Message Composer */}
        <section className="xl:col-span-6 rounded-xl border border-indigo-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="rounded-lg bg-indigo-600 p-2 text-white">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-base font-bold text-slate-900">Susun Pesan Pengingat (WhatsApp / Teams)</h2>
                <p className="text-xs text-slate-500">Draf otomatis dari data terbaru · bisa diedit sebelum dikirim</p>
              </div>
            </div>
            {aiEnabled && (
              <button
                type="button"
                disabled={aiLoading}
                onClick={handlePolishWithAi}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50 no-print"
              >
                <Sparkles className="h-3.5 w-3.5" /> {aiLoading ? 'Merapikan…' : 'Rapikan dengan AI'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate-700">
              Target Penerima Pengingat
              <select
                value={targetPic}
                onChange={(e) => setTargetPic(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
              >
                <option value="all">📢 Seluruh Tim (Rekap Grup Operasional)</option>
                {activeOpsTeam.map((u) => (
                  <option key={u.id} value={u.id}>
                    👤 {u.name} — {u.title || u.role}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-semibold text-slate-700">
              Gaya Bahasa Pengingat
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
              >
                <option value="collaborative">Ramah, Suportif &amp; Jaga Momentum</option>
                <option value="firm">Tegas &amp; Fokus Disiplin Tenggat</option>
                <option value="escalation">Fokus Penyelesaian Blocker / Eskalasi</option>
              </select>
            </label>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
              <span>Pratinjau Pesan (Format Tebal &amp; Bullet WhatsApp)</span>
              <button
                type="button"
                onClick={() => {
                  setDraftText(freshDraft);
                  setDirty(false);
                }}
                className="inline-flex items-center gap-1 text-[11px] text-indigo-700 hover:underline"
              >
                <RefreshCw className="h-3 w-3" /> Reset Draf
              </button>
            </div>
            <textarea
              rows={13}
              value={draftText}
              aria-label="Pratinjau pesan pengingat"
              onChange={(e) => {
                setDraftText(e.target.value);
                setDirty(true);
              }}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3.5 font-mono text-xs leading-relaxed text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>{draftText.length} karakter{draftText.length > 1800 ? ' — terlalu panjang untuk tombol "Buka di WhatsApp", gunakan Salin.' : ''}</span>
              {staleDraft && (
                <span className="font-semibold text-amber-700" role="status">
                  Data berubah sejak draf ini dibuat — klik Reset Draf untuk memperbarui.
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 no-print">
            <button
              type="button"
              onClick={handleCopyDraft}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 transition"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Tersalin ke Clipboard!' : 'Salin Pesan ke WhatsApp / Teams'}
            </button>
            <button
              type="button"
              onClick={handleOpenWhatsApp}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition"
            >
              <MessageCircle className="h-3.5 w-3.5" /> Buka di WhatsApp
            </button>
            <button
              type="button"
              onClick={handleMarkReminded}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-teal-600 bg-teal-50 px-3.5 py-2.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 transition"
            >
              <Send className="h-3.5 w-3.5" /> Catat Sudah Diingatkan ({relevantIssueCount} issue)
            </button>
          </div>
          <p className="text-[11px] text-slate-500">Pesan tidak dikirim otomatis. Setelah mengirim lewat WhatsApp/Teams, catat pengingat ke riwayat.</p>
        </section>

        {/* Right 6 cols: Live Follow-up Queue */}
        <section className="xl:col-span-6 rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <BellRing className="h-4 w-4 text-rose-600" />
                Deteksi Otomatis Tenggat &amp; Eskalasi ({filteredReminders.length})
              </h2>
              <p className="text-xs text-slate-500">
                Diurutkan dari tingkat urgensi tertinggi agar tidak ada yang terlupa
              </p>
            </div>
            <select
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value)}
              aria-label="Filter pemicu"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 no-print"
            >
              <option value="">Semua Pemicu ({reminders.length})</option>
              <option value="overdue">{kindLabel('overdue', 'Terlambat Tenggat')}</option>
              <option value="blocked">{kindLabel('blocked', 'Terhambat / Blocker')}</option>
              <option value="due_soon">{kindLabel('due_soon', 'Mendekati Tenggat (H-2)')}</option>
              <option value="eval_due">{kindLabel('eval_due', 'Jadwal Evaluasi Jatuh Tempo')}</option>
              <option value="stale_update">{kindLabel('stale_update', 'Belum Update Sesuai Ritme')}</option>
              <option value="approval_waiting">{kindLabel('approval_waiting', 'Menunggu Approval Close')}</option>
              <option value="extension_request">{kindLabel('extension_request', 'Perpanjangan Menunggu Keputusan')}</option>
              <option value="no_action">{kindLabel('no_action', 'Issue Belum Ada Action')}</option>
            </select>
          </div>

          <div className="space-y-2.5 max-h-[470px] overflow-y-auto pr-1 flex-1">
            {filteredReminders.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-xs text-slate-500">
                Tidak ada item pengingat untuk filter saat ini.
              </div>
            ) : (
              visibleReminders.map((r) => {
                const pic = findUser(state.users, r.picId) || { name: r.picId };
                return (
                  <div
                    key={r.id}
                    className="rounded-lg border border-slate-200 p-3.5 hover:border-indigo-300 transition space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            r.severity === 0
                              ? 'bg-rose-100 text-rose-800'
                              : r.severity === 1
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-indigo-100 text-indigo-800'
                          }`}
                        >
                          {r.badge}
                        </span>
                        <PriorityBadge issue={r.priority} />
                        <span className="text-[11px] font-semibold text-slate-500">{r.quadrant}</span>
                      </div>
                      <button
                        onClick={() => setTargetPic(r.picId)}
                        className="text-xs font-bold text-indigo-700 hover:underline"
                      >
                        {pic.name}
                      </button>
                    </div>

                    <button
                      onClick={() => onOpenIssue(r.issueId, filteredReminders.map((x) => x.issueId).filter((id, i, a) => a.indexOf(id) === i))}
                      className="text-left text-xs font-bold text-slate-900 hover:text-teal-700 hover:underline block"
                    >
                      {r.issueId} — {r.headline}
                    </button>
                    <p className="text-xs text-slate-600">{r.detail}</p>
                    <div className="text-[11px] text-slate-400">Tenggat acuan: {formatDateID(r.due)}</div>
                  </div>
                );
              })
            )}
            {filteredReminders.length > visibleReminders.length && (
              <button type="button" onClick={() => setShowAll(true)} className="w-full rounded-lg border border-slate-200 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50">
                Tampilkan semua ({filteredReminders.length})
              </button>
            )}
          </div>
        </section>
      </div>

      {['Admin', 'OM'].includes(actor?.role) && <ReminderAutomationPanel state={state} actor={actor} onToast={onToast} />}
      </>)}

      {tab === 'laporan' && (
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 no-print">
        <div>
          <h2 className="text-base font-bold text-slate-900">Laporan &amp; Data Workspace</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Unduh rekap Excel untuk rapat atau arsip. Snapshot JSON berguna sebagai cadangan sebelum perubahan besar.
          </p>
          <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
            Data per <strong>{formatDateID(today)}</strong>: {state.issues.length} issue ({state.issues.filter((i) => i.status !== 'closed').length} aktif),{' '}
            {state.actions.length} action, {state.evaluations.length} evaluasi.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <button type="button" onClick={onExportReport} className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100">
            <FileSpreadsheet className="h-4 w-4 text-emerald-700" /> Unduh Laporan Excel
          </button>
          <button type="button" onClick={onExportJson} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50">
            <Download className="h-4 w-4 text-slate-600" /> Ekspor Snapshot (.json)
          </button>
          {isAdmin && (
            <>
              <button type="button" onClick={() => fileInputRef.current?.click()} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50">
                <Upload className="h-4 w-4 text-slate-600" /> Impor Snapshot (.json)
              </button>
              <button type="button" onClick={onRestoreSample} className="inline-flex items-center justify-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100">
                <RefreshCw className="h-4 w-4" /> Pulihkan Data Contoh
              </button>
            </>
          )}
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onImportJsonFile(file);
            e.target.value = '';
          }}
        />
        {isAdmin ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 text-xs space-y-2">
            <div className="font-bold text-amber-950">Mulai tracking nyata</div>
            <p className="text-amber-900 leading-relaxed">
              Hapus seluruh issue contoh, action, evaluasi, dan riwayat. Akun tim tetap ada. Ekspor snapshot JSON terlebih dahulu.
              Perubahan struktur tim dilakukan di{' '}
              <button type="button" onClick={onOpenAccountMgmt} className="font-semibold text-teal-800 underline">Manajemen Akun</button>.
            </p>
            <button type="button" onClick={onStartCleanWorkspace} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50">
              <Trash2 className="h-3.5 w-3.5" /> Kosongkan Workspace
            </button>
          </div>
        ) : (
          <p className="text-[11px] text-slate-500">Impor, pemulihan data contoh, dan pengosongan workspace hanya dapat dilakukan oleh Admin.</p>
        )}
      </section>
      )}
    </div>
  );
}
