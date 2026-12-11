import React, { useMemo, useState } from 'react';
import ConfirmationModal from '@/components/ui/Modal';
import DeleteWithReason from '@/components/ui/DeleteWithReason';
import {
  CADENCE_OPTIONS,
  ISSUE_CATEGORIES,
  ISSUE_SCORE_SCALES,
  ROOT_CAUSES,
  SOURCE_TYPES,
  computeIssuePriority,
  computeIssueScore,
  findSimilarIssues,
  shiftDay,
  validDay,
} from '@/lib/domain/opsEngine';

export default function IssueModal({ state, actor, today, existingIssue = null, onClose, onSave, onDelete }) {
  const assignableUsers = state.users.filter((u) => u.isActive !== false && u.role !== 'Admin');
  const effectiveAssignable = assignableUsers.length ? assignableUsers : state.users;
  const defaultOwner =
    actor.role === 'Admin' ? effectiveAssignable[0]?.id || actor.id : actor.id;
  const defaultReviewer =
    effectiveAssignable.find((u) => ['OM', 'Management', 'SPV'].includes(u.role) && u.id !== defaultOwner)?.id ||
    effectiveAssignable.find((u) => u.id !== defaultOwner)?.id ||
    defaultOwner;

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
          owner: defaultOwner,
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
          impact: '',
          urgency: '',
          readiness: '',
          effort: '',
          closeCriteria: '',
        }
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const setField = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));

  const scoresComplete = ['impact', 'urgency', 'readiness', 'effort'].every((k) => Number(form[k]) >= 1);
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

  const similarIssues = useMemo(
    () => findSimilarIssues(state.issues, { title: form.title, location: form.location }, { excludeId: existingIssue?.id }),
    [state.issues, form.title, form.location, existingIssue?.id]
  );

  const ownerOptions = state.users.filter(
    (u) => (u.isActive !== false && u.role !== 'Admin') || u.id === form.owner
  );
  const reviewerCandidates = state.users.filter(
    (u) =>
      (['Management', 'OM', 'SPV'].includes(u.role) && u.isActive !== false) ||
      u.id === form.reviewer
  );
  const effectiveReviewers = reviewerCandidates.length ? reviewerCandidates : ownerOptions;

  const handleSubmit = async (e) => {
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
      if (!scoresComplete) {
        throw new Error('Isi keempat skor prioritas (dampak, urgensi, kesiapan, usaha) agar prioritas issue tidak berupa tebakan.');
      }
      if (!validDay(form.due) || !validDay(form.nextReview)) {
        throw new Error('Tanggal tenggat dan jadwal evaluasi harus valid.');
      }
      if (!existingIssue && form.due < today) {
        throw new Error('Tenggat issue baru tidak boleh sebelum hari ini.');
      }
      if (form.nextReview > form.due) {
        throw new Error('Jadwal evaluasi berikutnya tidak boleh melewati tenggat issue.');
      }
      if (!existingIssue && form.nextReview < today) {
        throw new Error('Jadwal evaluasi berikutnya tidak boleh sebelum hari ini.');
      }
      if (form.owner === form.reviewer && state.users.length > 1) {
        throw new Error('Pemilik issue dan pemeriksa close harus orang yang berbeda agar verifikasi objektif.');
      }
      const baseline = Number(form.baseline);
      const target = Number(form.target);
      if (!Number.isFinite(baseline) || !Number.isFinite(target)) {
        throw new Error('Baseline dan Target harus berupa angka.');
      }
      if (baseline === target) {
        throw new Error('Baseline dan target tidak boleh sama — tentukan angka target yang ingin dicapai.');
      }
      if (form.direction === 'up' ? target < baseline : target > baseline) {
        throw new Error(
          form.direction === 'up'
            ? 'Arah "Naik" mengharuskan target lebih besar dari baseline.'
            : 'Arah "Turun" mengharuskan target lebih kecil dari baseline.'
        );
      }
      if (existingIssue && !String(form.reason || '').trim()) {
        throw new Error('Isi alasan perubahan issue/target agar tercatat di riwayat audit.');
      }

      setSaving(true);
      await onSave({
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
      setSaving(false);
      setError(err.message);
    }
  };

  return (
    <ConfirmationModal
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
              maxLength={200}
              onChange={(e) => setField('title', e.target.value)}
              placeholder="Contoh: Pemenuhan SDM kurang 3 agent aktif di Lokasi A"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
              required
            />
          </label>

          {similarIssues.length > 0 && (
            <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-amber-900">
              <p className="font-bold">Mirip dengan issue yang masih aktif — pastikan bukan duplikat:</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {similarIssues.map(({ issue, sameLocation }) => (
                  <li key={issue.id}><span className="font-mono font-semibold">{issue.id}</span> · {issue.title}{sameLocation ? ' (lokasi sama)' : ''}</li>
                ))}
              </ul>
              <p className="mt-1 text-[11px]">Jika sama, tambahkan action pada issue tersebut daripada membuat issue baru.</p>
            </div>
          )}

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
                {ownerOptions.map((u) => (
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
                  <option key={u.id} value={u.id} disabled={u.id === form.owner}>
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
              <span className="mt-1 block text-[11px] font-normal text-slate-500">
                {form.direction === 'up' ? 'Baik jika angka makin besar.' : 'Baik jika angka makin kecil.'}
              </span>
            </label>

            <label className="block font-semibold text-slate-700">
              Tenggat Issue *
              <input
                type="date"
                value={form.due}
                min={existingIssue ? undefined : today}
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
                {scoresComplete ? `${previewPrio} · Skor ${previewScore.toFixed(2)}` : 'Belum dinilai'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {['impact', 'urgency', 'readiness', 'effort'].map((k) => {
                const scale = ISSUE_SCORE_SCALES[k];
                const chosen = Number(form[k]);
                return (
                  <label key={k} className="block font-semibold text-slate-600">
                    {scale.label}
                    <select
                      value={form[k]}
                      onChange={(e) => setField(k, e.target.value === '' ? '' : Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5"
                    >
                      <option value="" disabled>
                        Pilih skor…
                      </option>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <option key={n} value={n}>
                          {n} · {scale.levels[n - 1]}
                        </option>
                      ))}
                    </select>
                    <span className="mt-1 block min-h-[2rem] text-[11px] font-normal leading-snug text-slate-500">
                      {chosen >= 1 ? scale.levels[chosen - 1] : 'Belum dipilih'}
                    </span>
                  </label>
                );
              })}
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

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          {existingIssue && onDelete && existingIssue.status !== 'closed' && ['Admin', 'OM', 'Analyst'].includes(actor.role) && (
            <div className="mr-auto flex min-w-0 flex-1">
              <DeleteWithReason label="Hapus issue" onDelete={(reason) => onDelete(existingIssue.id, reason)} />
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-teal-600 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
          >
            {saving ? 'Menyimpan…' : existingIssue ? 'Simpan Perubahan Issue' : 'Simpan & Petakan Issue'}
          </button>
        </div>
      </form>
    </ConfirmationModal>
  );
}
