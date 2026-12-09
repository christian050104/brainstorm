import React, { useEffect, useRef, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import {
  ACTION_STATUS,
  CADENCE_OPTIONS,
  EFFORT_LEVELS,
  IMPACT_LEVELS,
  ISSUE_CATEGORIES,
  ROOT_CAUSES,
  SOURCE_TYPES,
  classifyActionQuadrant,
  computeIssuePriority,
  computeIssueScore,
  getClosingErrors,
  formatDateTimeID,
  isTargetMet,
  shiftDay,
  uid,
  validDay,
  validateWorkspaceState,
} from '../domain/opsEngine';

function ModalShell({ title, subtitle, onClose, children, maxWidth = 'max-w-2xl' }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusable = () => Array.from(dialogRef.current?.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]') || []).filter((el) => el.getClientRects().length);
    focusable()[0]?.focus();
    const keydown = (event) => {
      if (event.key === 'Escape') closeRef.current();
      if (event.key !== 'Tab') return;
      const items = focusable();
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', keydown);
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', keydown); previous?.focus(); };
  }, []);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-4 overflow-y-auto"
      ref={dialogRef}
      aria-label={title}
      role="dialog"
      aria-modal="true"
    >
      <div className={`w-full ${maxWidth} rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden my-8`}>
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4 bg-slate-50/70">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{title}</h2>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ExportReportModal({ pendingSaves, hasUnsavedChanges, onClose, onDownload }) {
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setReport(null);
    setError('');
    (async () => {
      try {
        await pendingSaves;
        if (cancelled) return;
        const response = await fetch('/api/workspace', { cache: 'no-store', signal: controller.signal });
        const data = await response.json();
        if (!response.ok || !data.ok) throw new Error(data.error || 'Laporan belum dapat dimuat.');
        validateWorkspaceState(data.workspace);
        if (!cancelled) setReport({ workspace: data.workspace, snapshotAt: new Date().toISOString() });
      } catch (err) {
        if (!cancelled) setError(`Tidak dapat mengambil data tersimpan: ${err.message}`);
      }
    })();
    return () => { cancelled = true; controller.abort(); };
  }, [pendingSaves, attempt]);

  const workspace = report?.workspace;
  const handleDownload = async () => {
    setDownloading(true);
    setDownloadError('');
    try { await onDownload(workspace, report.snapshotAt); }
    catch (err) { setDownloadError(`File Excel belum dapat dibuat: ${err.message}`); }
    finally { setDownloading(false); }
  };
  return (
    <ModalShell title="Unduh Laporan Excel (.xlsx)" subtitle="Rekap untuk rapat, follow-up PIC, dan arsip progres operasional." onClose={onClose}>
      <div className="space-y-4 p-6 text-xs text-slate-700">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1">
          <p><strong>Sumber:</strong> data workspace yang sudah tersimpan di server aplikasi.</p>
          <p><strong>Cakupan:</strong> seluruh issue dan action, termasuk yang closed. Filter dan pagination layar tidak membatasi laporan.</p>
          <p>Data berasal dari pencatatan issue, update action/checklist, dan evaluasi di aplikasi; bukan penarikan transaksi pembayaran atau kunjungan dari sistem collection.</p>
        </div>
        {hasUnsavedChanges && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">
            Ada proses penyimpanan atau perubahan yang belum tersimpan. Laporan menunggu antrean penyimpanan selesai, lalu mengambil data server. Perubahan yang gagal disimpan tidak masuk laporan.
          </p>
        )}
        <div>
          <p className="font-bold text-slate-900">Isi laporan</p>
          <ul className="mt-2 list-disc space-y-1 pl-4">
            <li>Issue: lokasi, sumber temuan, akar masalah, prioritas, pemilik, pemeriksa, status, dan tenggat.</li>
            <li>Hasil: indikator, baseline, target, aktual terbaru, serta riwayat evaluasi lengkap dengan bukti dan keputusan.</li>
            <li>Action: PIC, tenggat, status, dampak/effort, jumlah checklist selesai/belum selesai, blocker, dan langkah berikutnya.</li>
            <li>Waktu pembaruan, jadwal evaluasi, dan waktu pengambilan data laporan.</li>
          </ul>
        </div>
        <p>File terdiri dari 5 sheet: <strong>Ringkasan, Issue, Action, Evaluasi, dan Checklist</strong>. Satu baris pada sheet Issue mewakili satu issue; pada sheet lainnya satu baris mewakili satu action, evaluasi, atau item checklist.</p>
        {!report && !error && <p role="status">Memuat data tersimpan dari server…</p>}
        {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-rose-800">{error}</p>}
        {downloadError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-rose-800">{downloadError}</p>}
        {report && (
          <div className="rounded-lg border border-teal-200 bg-teal-50 p-3 text-teal-900" role="status">
            <p className="font-bold">{workspace.issues.length} issue · {workspace.actions.length} action · {workspace.evaluations.length} evaluasi</p>
            <p>Data diambil: {formatDateTimeID(report.snapshotAt)}</p>
            <p className="mt-1">Langsung buka di Excel: tabel putih dengan header tebal, filter kolom, garis tipis, dan baris ringkas. Teks lengkap tetap tersimpan di setiap sel.</p>
          </div>
        )}
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-6 py-4">
        <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Tutup</button>
        {error && <button type="button" onClick={() => setAttempt((value) => value + 1)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold">Coba Lagi</button>}
        <button type="button" disabled={!report || !workspace.issues.length || downloading} onClick={handleDownload} className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700">{downloading ? 'Menyiapkan Excel…' : 'Unduh Excel (.xlsx)'}</button>
      </div>
    </ModalShell>
  );
}

export function IssueModal({ state, actor, today, existingIssue = null, onClose, onSave }) {
  const defaultReviewer =
    state.users.find((u) => ['OM', 'Management', 'SPV'].includes(u.role) && u.id !== actor.id)?.id ||
    state.users.find((u) => u.id !== actor.id)?.id ||
    actor.id;

  const [form, setForm] = useState(() =>
    existingIssue
      ? { ...existingIssue, reason: '' }
      : {
          title: '',
          category: ISSUE_CATEGORIES[0],
          location: actor.site || 'Lokasi A · Medan (Desk OBC)',
          sourceType: 'data_tools',
          sourceDetail: '',
          rootCause: ROOT_CAUSES[0],
          owner: actor.id,
          reviewer: defaultReviewer,
          evidence: '',
          metric: '',
          unit: '%',
          baseline: 0,
          target: 100,
          direction: 'up',
          due: shiftDay(today, 7),
          cadence: 7,
          nextReview: shiftDay(today, 7),
          impact: 4,
          urgency: 4,
          readiness: 4,
          effort: 2,
          closeCriteria: '',
        }
  );
  const [error, setError] = useState('');

  const setField = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));

  const previewPrio = computeIssuePriority({
    impact: Number(form.impact),
    urgency: Number(form.urgency),
  });
  const previewScore = computeIssueScore({
    impact: Number(form.impact),
    urgency: Number(form.urgency),
    readiness: Number(form.readiness),
    effort: Number(form.effort),
  });

  const reviewerCandidates = state.users.filter((u) => ['Management', 'OM', 'SPV'].includes(u.role));
  const effectiveReviewers = reviewerCandidates.length ? reviewerCandidates : state.users;

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    try {
      const requiredStrings = [
        ['title', 'Judul issue'],
        ['location', 'Lokasi / Site'],
        ['sourceDetail', 'Detail sumber data/tools atau informan interview'],
        ['evidence', 'Bukti / kondisi masalah'],
        ['metric', 'Indikator hasil'],
        ['unit', 'Satuan indikator'],
        ['closeCriteria', 'Syarat close'],
      ];
      for (const [k, label] of requiredStrings) {
        if (!String(form[k] || '').trim()) throw new Error(`${label} wajib diisi.`);
      }
      if (!validDay(form.due) || !validDay(form.nextReview)) {
        throw new Error('Tanggal tenggat dan jadwal evaluasi harus valid.');
      }
      if (form.owner === form.reviewer && state.users.length > 1) {
        throw new Error('Pemilik issue dan pemeriksa close harus orang yang berbeda agar verifikasi objektif.');
      }
      const baseline = Number(form.baseline);
      const target = Number(form.target);
      if (!Number.isFinite(baseline) || !Number.isFinite(target)) {
        throw new Error('Baseline dan Target harus berupa angka.');
      }
      if (existingIssue && !String(form.reason || '').trim()) {
        throw new Error('Isi alasan perubahan issue/target agar tercatat di riwayat audit.');
      }

      onSave({
        title: form.title.trim(),
        category: form.category,
        location: form.location.trim(),
        sourceType: form.sourceType,
        sourceDetail: form.sourceDetail.trim(),
        rootCause: form.rootCause,
        owner: form.owner,
        reviewer: form.reviewer,
        evidence: form.evidence.trim(),
        metric: form.metric.trim(),
        unit: form.unit.trim(),
        baseline,
        target,
        direction: form.direction,
        due: form.due,
        cadence: Number(form.cadence),
        nextReview: form.nextReview,
        impact: Number(form.impact),
        urgency: Number(form.urgency),
        readiness: Number(form.readiness),
        effort: Number(form.effort),
        closeCriteria: form.closeCriteria.trim(),
        reason: existingIssue ? form.reason.trim() : '',
      });
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <ModalShell
      title={existingIssue ? `Ubah Pemetaan Issue (${existingIssue.id})` : 'Catat & Petakan Issue Operasional Baru'}
      subtitle="Mulai dari sumber temuan data/interview, akar masalah, hingga target indikator terukur"
      onClose={onClose}
      maxWidth="max-w-3xl"
    >
      <form onSubmit={handleSubmit}>
        <div className="p-6 space-y-4 max-h-[72vh] overflow-y-auto text-xs">
          {error && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 font-semibold text-rose-800">
              {error}
            </div>
          )}

          <label className="block font-semibold text-slate-700">
            Judul Issue Operasional *
            <input
              type="text"
              value={form.title}
              onChange={(e) => setField('title', e.target.value)}
              placeholder="Contoh: Pemenuhan SDM kurang 3 agent aktif di Lokasi A"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              required
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block font-semibold text-slate-700">
              Kategori *
              <select
                value={form.category}
                onChange={(e) => setField('category', e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                {ISSUE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="block font-semibold text-slate-700">
              Lokasi / Site / Tim *
              <input
                type="text"
                value={form.location}
                onChange={(e) => setField('location', e.target.value)}
                placeholder="Misal: Lokasi A · Medan (OBC)"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </label>

            <label className="block font-semibold text-slate-700">
              Akar Masalah Utama *
              <select
                value={form.rootCause}
                onChange={(e) => setField('rootCause', e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                {ROOT_CAUSES.map((rc) => (
                  <option key={rc} value={rc}>
                    {rc}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 rounded-xl bg-teal-50/50 border border-teal-200 p-3.5">
            <label className="block font-semibold text-slate-700">
              Sumber Temuan (Data/Tools vs Interview) *
              <select
                value={form.sourceType}
                onChange={(e) => setField('sourceType', e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                {Object.entries(SOURCE_TYPES).map(([k, cfg]) => (
                  <option key={k} value={k}>
                    {cfg.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block font-semibold text-slate-700">
              Nama Tools / Sumber Data / Informan *
              <input
                type="text"
                value={form.sourceDetail}
                onChange={(e) => setField('sourceDetail', e.target.value)}
                placeholder="Misal: Dashboard Roster & Interview TL Medan"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                required
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block font-semibold text-slate-700">
              Pemilik Issue (Penanggung Jawab Utama) *
              <select
                value={form.owner}
                onChange={(e) => setField('owner', e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                {state.users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} — {u.title || u.role}
                  </option>
                ))}
              </select>
            </label>

            <label className="block font-semibold text-slate-700">
              Pemeriksa Close (SPV / OM Berbeda) *
              <select
                value={form.reviewer}
                onChange={(e) => setField('reviewer', e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                {effectiveReviewers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} — {u.title || u.role}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block font-semibold text-slate-700">
            Bukti Awal &amp; Konteks Masalah (Tanpa Data Pribadi Nasabah) *
            <textarea
              rows={2}
              value={form.evidence}
              onChange={(e) => setField('evidence', e.target.value)}
              placeholder="Jelaskan angka kondisi saat ini dan dampaknya ke operasional..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              required
            />
          </label>

          {/* Quantitative Baseline -> Target */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 rounded-xl bg-slate-50 border border-slate-200 p-3.5">
            <label className="col-span-2 block font-semibold text-slate-700">
              Indikator Hasil Terukur *
              <input
                type="text"
                value={form.metric}
                onChange={(e) => setField('metric', e.target.value)}
                placeholder="Misal: Agent aktif / % PTP"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                required
              />
            </label>
            <label className="block font-semibold text-slate-700">
              Baseline *
              <input
                type="number"
                step="any"
                value={form.baseline}
                onChange={(e) => setField('baseline', e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                required
              />
            </label>
            <label className="block font-semibold text-slate-700">
              Target *
              <input
                type="number"
                step="any"
                value={form.target}
                onChange={(e) => setField('target', e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                required
              />
            </label>
            <label className="block font-semibold text-slate-700">
              Satuan *
              <input
                type="text"
                value={form.unit}
                onChange={(e) => setField('unit', e.target.value)}
                placeholder="orang / % / jam"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                required
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <label className="block font-semibold text-slate-700">
              Arah Pencapaian Target
              <select
                value={form.direction}
                onChange={(e) => setField('direction', e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                <option value="up">Naik · Minimal (≥ Target)</option>
                <option value="down">Turun · Maksimal (≤ Target)</option>
              </select>
            </label>

            <label className="block font-semibold text-slate-700">
              Tenggat Issue *
              <input
                type="date"
                value={form.due}
                onChange={(e) => setField('due', e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                required
              />
            </label>

            <label className="block font-semibold text-slate-700">
              Ritme Evaluasi *
              <select
                value={form.cadence}
                onChange={(e) => {
                  const cad = Number(e.target.value);
                  setForm((prev) => ({
                    ...prev,
                    cadence: cad,
                    nextReview: existingIssue ? prev.nextReview : shiftDay(today, cad),
                  }));
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                {Object.entries(CADENCE_OPTIONS).map(([k, cfg]) => (
                  <option key={k} value={k}>
                    {cfg.label} ({k} hari)
                  </option>
                ))}
              </select>
            </label>

            <label className="block font-semibold text-slate-700">
              Evaluasi Berikutnya *
              <input
                type="date"
                value={form.nextReview}
                onChange={(e) => setField('nextReview', e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                required
              />
            </label>
          </div>

          {/* Priority Matrix Scoring */}
          <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-800">Penilaian Skor Prioritas Issue (1 = Rendah, 5 = Sangat Tinggi)</span>
              <span className="rounded-md bg-slate-900 px-2.5 py-0.5 text-xs font-bold text-white">
                {previewPrio} · Skor {previewScore.toFixed(2)}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ['impact', 'Dampak Bisnis (Impact)'],
                ['urgency', 'Mendesak (Urgency)'],
                ['readiness', 'Kesiapan Data/Tim'],
                ['effort', 'Beban Usaha (Effort)'],
              ].map(([k, label]) => (
                <label key={k} className="block font-semibold text-slate-600">
                  {label}
                  <select
                    value={form[k]}
                    onChange={(e) => setField(k, Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </div>

          <label className="block font-semibold text-slate-700">
            Syarat Close yang Harus Dibuktikan *
            <textarea
              rows={2}
              value={form.closeCriteria}
              onChange={(e) => setField('closeCriteria', e.target.value)}
              placeholder="Contoh: 10 agent sudah aktif di roster harian dan dikonfirmasi oleh SPV."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              required
            />
          </label>

          {existingIssue && (
            <label className="block font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3">
              Alasan Perubahan Issue / Revisi Target (Dicatat di Riwayat Audit) *
              <input
                type="text"
                value={form.reason}
                onChange={(e) => setField('reason', e.target.value)}
                placeholder="Jelaskan alasan revisi target, tenggat, atau PIC..."
                className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-slate-900"
                required
              />
            </label>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Batal
          </button>
          <button
            type="submit"
            className="rounded-lg bg-teal-600 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          >
            {existingIssue ? 'Simpan Perubahan Issue' : 'Simpan & Petakan Issue'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function ActionModal({ state, issue, actor, existingAction = null, onClose, onSave }) {
  const [form, setForm] = useState(() =>
    existingAction
      ? {
          title: existingAction.title,
          pic: existingAction.pic,
          due: existingAction.due,
          status: existingAction.status,
          impactLevel: existingAction.impactLevel || 'high',
          effortLevel: existingAction.effortLevel || 'low',
          expectedImpact: existingAction.expectedImpact || '',
          blocker: existingAction.blocker || '',
          nextStep: existingAction.nextStep || '',
          checklist: existingAction.checklist.map((c) => ({ ...c })),
          reason: '',
        }
      : {
          title: '',
          pic: actor.id,
          due: issue.due,
          status: 'todo',
          impactLevel: 'high',
          effortLevel: 'low',
          expectedImpact: '',
          blocker: '',
          nextStep: '',
          checklist: [
            { id: uid('CHK'), text: '', done: false },
            { id: uid('CHK'), text: '', done: false },
          ],
          reason: '',
        }
  );
  const [error, setError] = useState('');

  const setField = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));

  const quad = classifyActionQuadrant(form);

  const updateCheckItem = (idx, patch) => {
    setForm((prev) => ({
      ...prev,
      checklist: prev.checklist.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }));
  };

  const addCheckRow = () => {
    setForm((prev) => ({
      ...prev,
      checklist: [...prev.checklist, { id: uid('CHK'), text: '', done: false }],
    }));
  };

  const removeCheckRow = (idx) => {
    setForm((prev) => ({
      ...prev,
      checklist: prev.checklist.filter((_, i) => i !== idx),
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    try {
      if (!form.title.trim()) throw new Error('Judul action wajib diisi.');
      if (!validDay(form.due)) throw new Error('Tanggal tenggat action tidak valid.');
      if (!form.nextStep.trim()) throw new Error('Langkah berikutnya wajib diisi agar PIC memiliki arah jelas.');

      const cleanedChecks = form.checklist
        .map((c) => ({ ...c, text: c.text.trim() }))
        .filter((c) => c.text.length > 0);

      if (cleanedChecks.length === 0) {
        throw new Error('Tambahkan minimal 1 item checklist untuk PIC.');
      }
      const uniqueTexts = new Set(cleanedChecks.map((c) => c.text.toLowerCase()));
      if (uniqueTexts.size !== cleanedChecks.length) {
        throw new Error('Item checklist tidak boleh kembar dalam satu action.');
      }
      if (form.status === 'blocked' && !form.blocker.trim()) {
        throw new Error('Wajib mengisi detail kendala/blocker jika status action Terhambat.');
      }
      if (form.status === 'done' && cleanedChecks.some((c) => !c.done)) {
        throw new Error('Seluruh item checklist harus selesai (dicentang) sebelum menandai action Selesai.');
      }
      if (existingAction && !form.reason.trim()) {
        throw new Error('Isi ringkasan update supaya terekam dalam riwayat dokumentasi.');
      }

      onSave({
        title: form.title.trim(),
        pic: form.pic,
        due: form.due,
        status: form.status,
        impactLevel: form.impactLevel,
        effortLevel: form.effortLevel,
        expectedImpact: form.expectedImpact.trim() || 'Mendukung pencapaian target indikator issue.',
        blocker: form.blocker.trim(),
        nextStep: form.nextStep.trim(),
        checklist: cleanedChecks,
        reason: existingAction ? form.reason.trim() : '',
      });
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <ModalShell
      title={existingAction ? `Update Action (${existingAction.id})` : `Tambah Action Improvement untuk ${issue.id}`}
      subtitle={issue.title}
      onClose={onClose}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit}>
        <div className="p-6 space-y-4 max-h-[72vh] overflow-y-auto text-xs">
          {error && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 font-semibold text-rose-800">
              {error}
            </div>
          )}

          <label className="block font-semibold text-slate-700">
            Rencana Action Improvement *
            <input
              type="text"
              value={form.title}
              onChange={(e) => setField('title', e.target.value)}
              placeholder="Contoh: Validasi gap shift & kawal SLA kandidat HR"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              required
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block font-semibold text-slate-700">
              PIC Penanggung Jawab *
              <select
                value={form.pic}
                onChange={(e) => setField('pic', e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                {state.users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} — {u.title || u.role}
                  </option>
                ))}
              </select>
            </label>

            <label className="block font-semibold text-slate-700">
              Tenggat Action *
              <input
                type="date"
                value={form.due}
                onChange={(e) => setField('due', e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                required
              />
            </label>

            <label className="block font-semibold text-slate-700">
              Status Eksekusi *
              <select
                value={form.status}
                onChange={(e) => setField('status', e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                {Object.entries(ACTION_STATUS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Action Impact & Effort Mapping */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-800">Pemetaan Prioritas &amp; Dampak Action</span>
              <span className={`rounded-md border px-2.5 py-0.5 text-xs font-bold ${quad.badge}`}>
                Kuadran: {quad.label} ({quad.subtitle})
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block font-semibold text-slate-700">
                Estimasi Besarnya Dampak
                <select
                  value={form.impactLevel}
                  onChange={(e) => setField('impactLevel', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  {Object.entries(IMPACT_LEVELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block font-semibold text-slate-700">
                Tingkat Usaha / Kompleksitas
                <select
                  value={form.effortLevel}
                  onChange={(e) => setField('effortLevel', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  {Object.entries(EFFORT_LEVELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block font-semibold text-slate-700">
              Kontribusi Dampak yang Diharapkan
              <input
                type="text"
                value={form.expectedImpact}
                onChange={(e) => setField('expectedImpact', e.target.value)}
                placeholder="Misal: Mempercepat kandidat masuk tepat waktu untuk menutup gap 3 agent"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              />
            </label>
          </div>

          {/* Interactive Checklist Builder */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-800">Daftar Checklist PIC (Centang yang sudah close) *</span>
              <button
                type="button"
                onClick={addCheckRow}
                className="inline-flex items-center gap-1 rounded-md border border-teal-600 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-100"
              >
                <Plus className="h-3 w-3" /> Tambah Baris Checklist
              </button>
            </div>
            <div className="space-y-2">
              {form.checklist.map((item, idx) => (
                <div key={item.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={item.done}
                    onChange={(e) => updateCheckItem(idx, { done: e.target.checked })}
                    className="h-4 w-4 accent-teal-600"
                    title="Tandai selesai/close"
                  />
                  <input
                    type="text"
                    value={item.text}
                    onChange={(e) => updateCheckItem(idx, { text: e.target.value })}
                    placeholder={`Langkah checklist #${idx + 1}...`}
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5"
                  />
                  {form.checklist.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeCheckRow(idx)}
                      className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title="Hapus baris"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <label className="block font-semibold text-slate-700">
            Langkah Berikutnya (Next Step) *
            <input
              type="text"
              value={form.nextStep}
              onChange={(e) => setField('nextStep', e.target.value)}
              placeholder="Apa tindakan konkret berikutnya yang akan dilakukan PIC?"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              required
            />
          </label>

          <label className="block font-semibold text-slate-700">
            Kendala / Blocker (Wajib diisi jika status Terhambat)
            <input
              type="text"
              value={form.blocker}
              onChange={(e) => setField('blocker', e.target.value)}
              placeholder="Kosongkan jika lancar, atau tulis hambatan yang butuh eskalasi SPV/OM..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>

          {existingAction && (
            <label className="block font-semibold text-indigo-900 bg-indigo-50 border border-indigo-200 rounded-lg p-3">
              Ringkasan Update untuk Riwayat Dokumentasi *
              <input
                type="text"
                value={form.reason}
                onChange={(e) => setField('reason', e.target.value)}
                placeholder="Contoh: Kandidat batch 2 sudah dikonfirmasi HR..."
                className="mt-1 w-full rounded-lg border border-indigo-300 bg-white px-3 py-2 text-slate-900"
                required
              />
            </label>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Batal
          </button>
          <button
            type="submit"
            className="rounded-lg bg-teal-600 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-700"
          >
            {existingAction ? 'Simpan Update Action' : 'Tambahkan Action'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function EvaluationModal({ state, issue, today, onClose, onSave }) {
  const [actual, setActual] = useState('');
  const [nextReview, setNextReview] = useState(shiftDay(today, issue.cadence));
  const [observation, setObservation] = useState('');
  const [evidence, setEvidence] = useState('');
  const [decision, setDecision] = useState('continue');
  const [error, setError] = useState('');

  const numericActual = Number(actual);
  const hasActual = actual !== '' && Number.isFinite(numericActual);
  const previewMet = hasActual ? isTargetMet(issue, { actual: numericActual }) : false;

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    try {
      if (!hasActual) throw new Error('Nilai aktual indikator harus diisi dengan angka yang valid.');
      if (!validDay(nextReview) || nextReview <= today) {
        throw new Error('Jadwal evaluasi berikutnya harus setelah hari ini.');
      }
      if (!observation.trim() || !evidence.trim()) {
        throw new Error('Catatan hasil pengamatan dan bukti pengukuran wajib diisi.');
      }

      if (decision === 'request') {
        const simulatedEval = {
          id: 'EVA-TEMP',
          issue: issue.id,
          actual: numericActual,
          evidence: evidence.trim(),
          observation: observation.trim(),
          decision: 'request',
          nextReview,
          createdAt: '9999-12-31T23:59:59Z',
        };
        const candidateState = {
          ...state,
          evaluations: [...state.evaluations, simulatedEval],
        };
        const errs = getClosingErrors(candidateState, issue.id);
        if (errs.length) {
          throw new Error(errs.join(' '));
        }
      }

      onSave({
        actual: numericActual,
        nextReview,
        observation: observation.trim(),
        evidence: evidence.trim(),
        decision,
      });
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <ModalShell
      title={`Catat Evaluasi Hasil (${issue.id})`}
      subtitle={issue.title}
      onClose={onClose}
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit}>
        <div className="p-6 space-y-4 text-xs">
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-indigo-950">
            <div className="font-bold">{issue.metric}</div>
            <div className="mt-1">
              Baseline Awal: <strong>{issue.baseline} {issue.unit}</strong> → Target:{' '}
              <strong>
                {issue.direction === 'up' ? 'Minimal ≥' : 'Maksimal ≤'} {issue.target} {issue.unit}
              </strong>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 font-semibold text-rose-800">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block font-semibold text-slate-700">
              Hasil Aktual Saat Ini ({issue.unit}) *
              <input
                type="number"
                step="any"
                value={actual}
                onChange={(e) => setActual(e.target.value)}
                placeholder={`Angka dalam ${issue.unit}...`}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-900"
                required
              />
              {hasActual && (
                <span
                  className={`mt-1 inline-block text-[11px] font-bold ${
                    previewMet ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {previewMet ? '✅ Memenuhi ambang target' : '⚠️ Belum mencapai target'}
                </span>
              )}
            </label>

            <label className="block font-semibold text-slate-700">
              Jadwal Evaluasi Berikutnya *
              <input
                type="date"
                value={nextReview}
                onChange={(e) => setNextReview(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                required
              />
            </label>
          </div>

          <label className="block font-semibold text-slate-700">
            Evaluasi Dampak, Konteks Pengukuran &amp; Pembelajaran *
            <textarea
              rows={3}
              value={observation}
              onChange={(e) => setObservation(e.target.value)}
              placeholder="Apakah action yang dilakukan efektif menggerakkan angka? Apa kendala yang tersisa?"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              required
            />
          </label>

          <label className="block font-semibold text-slate-700">
            Bukti / Sumber Data Hasil (Tanpa Data Pribadi Nasabah) *
            <input
              type="text"
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
              placeholder="Contoh: Rekap Roster Lokasi A / Laporan Sampling PTP 5 Hari"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              required
            />
          </label>

          <label className="block font-semibold text-slate-700">
            Keputusan Tindak Lanjut Evaluasi *
            <select
              value={decision}
              onChange={(e) => setDecision(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-semibold"
            >
              <option value="continue">Lanjutkan Action (Masih berjalan sesuai jalur)</option>
              <option value="change">Revisi / Tambah Action Baru (Dampak belum optimal)</option>
              <option value="request">Ajukan Verifikasi Close (Checklist 100% &amp; Target Tercapai)</option>
            </select>
          </label>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Batal
          </button>
          <button
            type="submit"
            className="rounded-lg bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            Simpan Evaluasi
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function DecisionModal({ issue, kind, onClose, onConfirm }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const meta = {
    approve: {
      title: `Setujui Penutupan Issue (${issue.id})`,
      subtitle: 'Pastikan bukti evaluasi valid dan seluruh syarat close telah terpenuhi.',
      cta: 'Setujui & Close Issue',
      btnClass: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    },
    reject: {
      title: `Kembalikan Pengajuan Close (${issue.id})`,
      subtitle: 'Issue akan kembali ke status aktif agar PIC melengkapi tindak lanjut.',
      cta: 'Kembalikan ke Pemilik Issue',
      btnClass: 'bg-rose-600 hover:bg-rose-700 text-white',
    },
    reopen: {
      title: `Buka Kembali Issue (${issue.id})`,
      subtitle: 'Gunakan jika masalah muncul kembali atau butuh siklus improvement lanjutan.',
      cta: 'Buka Kembali (Reopen)',
      btnClass: 'bg-slate-900 hover:bg-slate-800 text-white',
    },
  }[kind];

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!note.trim()) {
      setError('Catatan keputusan / alasan wajib diisi untuk dokumentasi.');
      return;
    }
    try {
      onConfirm(note.trim());
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <ModalShell title={meta.title} subtitle={meta.subtitle} onClose={onClose} maxWidth="max-w-md">
      <form onSubmit={handleSubmit}>
        <div className="p-6 space-y-3 text-xs">
          {error && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 font-semibold text-rose-800">
              {error}
            </div>
          )}
          <label className="block font-semibold text-slate-700">
            Catatan Keputusan / Alasan *
            <textarea
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Tuliskan hasil pemeriksaan bukti atau alasan tindak lanjut..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              required
            />
          </label>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
          >
            Batal
          </button>
          <button type="submit" className={`rounded-lg px-4 py-2 text-xs font-semibold ${meta.btnClass}`}>
            {meta.cta}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function ConfirmModal({ title, message, confirmLabel = 'Ya, Lanjutkan', danger = false, onClose, onConfirm }) {
  return (
    <ModalShell title={title} onClose={onClose} maxWidth="max-w-md">
      <div className="p-6 text-xs text-slate-700 leading-relaxed">{message}</div>
      <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
        >
          Batal
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={`rounded-lg px-4 py-2 text-xs font-semibold text-white ${
            danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-teal-600 hover:bg-teal-700'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </ModalShell>
  );
}
