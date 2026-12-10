import React, { useState } from 'react';
import ConfirmationModal from '@/components/ui/Modal';
import { EvidenceFilePicker } from '@/features/evaluation/EvidenceAttachments';
import { EVIDENCE_ACCEPT_LABEL } from '@/lib/domain/attachments';
import {
  getClosingErrors,
  isTargetMet,
  shiftDay,
  validDay,
} from '@/lib/domain/opsEngine';

export default function EvaluationModal({ state, issue, today, onClose, onSave }) {
  const [actual, setActual] = useState('');
  const [nextReview, setNextReview] = useState(shiftDay(today, issue.cadence));
  const [observation, setObservation] = useState('');
  const [evidence, setEvidence] = useState('');
  const [decision, setDecision] = useState('continue');
  const [files, setFiles] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const numericActual = Number(actual);
  const hasActual = actual !== '' && Number.isFinite(numericActual);
  const previewMet = hasActual ? isTargetMet(issue, { actual: numericActual }) : false;

  const handleSubmit = async (e) => {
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

      setSaving(true);
      await onSave({
        actual: numericActual,
        nextReview,
        observation: observation.trim(),
        evidence: evidence.trim(),
        decision,
      }, files);
    } catch (err) {
      setSaving(false);
      setError(err.message);
    }
  };

  return (
    <ConfirmationModal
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

          <div className="block font-semibold text-slate-700">
            Lampiran Bukti (opsional)
            <p className="mt-0.5 mb-1.5 font-normal text-slate-500">
              Foto lapangan, screenshot dashboard, rekap Excel, atau notulen. {EVIDENCE_ACCEPT_LABEL}. Jangan unggah data pribadi nasabah.
            </p>
            <EvidenceFilePicker files={files} onChange={setFiles} disabled={saving} />
          </div>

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
            disabled={saving}
            className="rounded-lg bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {saving ? (files.length ? 'Menyimpan & mengunggah…' : 'Menyimpan…') : 'Simpan Evaluasi'}
          </button>
        </div>
      </form>
    </ConfirmationModal>
  );
}
