import React, { useMemo, useState } from 'react';
import { findKpi, formatKpiNumber, formatPulledAt, kpiValue, scopeLabel } from '@/lib/domain/kpiLive';
import ConfirmationModal from '@/components/ui/Modal';
import { EvidenceFilePicker } from '@/features/evaluation/EvidenceAttachments';
import { EVIDENCE_ACCEPT_LABEL } from '@/lib/domain/attachments';
import {
  computeOutcomeProgressPct,
  getClosingErrors,
  getLatestEvaluation,
  hasMeasurableTarget,
  hasNumber,
  isTargetMet,
  shiftDay,
  validDay,
} from '@/lib/domain/opsEngine';

export default function EvaluationModal({ state, issue, today, kpi = null, onClose, onSave }) {
  const [actual, setActualRaw] = useState('');
  // fromKpi = angka aktual diambil dari data sistem; server mengisi ulang angkanya dari snapshot terbaru.
  const [fromKpi, setFromKpi] = useState(false);
  const setActual = (value) => {
    setActualRaw(value);
    setFromKpi(false);
  };
  const linkedKpi = issue.kpiKey ? findKpi(kpi, issue.kpiKey) : null;
  const liveKpi = issue.kpiKey ? kpiValue(kpi, issue.kpiKey, issue.kpiScope) : null;
  const [nextReview, setNextReview] = useState(shiftDay(today, issue.cadence));
  const [observation, setObservation] = useState('');
  const [evidence, setEvidence] = useState('');
  const [decision, setDecision] = useState('continue');
  const [files, setFiles] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Issues without an indikator hasil terukur are evaluated on evidence only, so the actual value is optional there.
  const measurable = hasMeasurableTarget(issue);
  const numericActual = Number(actual);
  const hasActual = actual !== '' && Number.isFinite(numericActual);
  const actualValue = hasActual ? numericActual : null;
  const unit = issue.unit ? ` ${issue.unit}` : '';
  const previewMet = hasActual ? isTargetMet(issue, { actual: numericActual }) : false;
  const previewPct = hasActual ? computeOutcomeProgressPct(issue, { actual: numericActual }) : 0;
  const lastEval = useMemo(() => getLatestEvaluation(state, issue.id), [state, issue.id]);

  // What would still block "Ajukan Verifikasi Close" if it were chosen right now (shown live, not only on submit).
  const closeBlockers = useMemo(() => {
    if (measurable && !hasActual) return [];
    const candidate = {
      ...state,
      evaluations: [
        ...state.evaluations,
        {
          id: 'EVA-TEMP',
          issue: issue.id,
          actual: actualValue,
          evidence: evidence.trim() || '-',
          observation: observation.trim(),
          decision: 'request',
          nextReview,
          createdAt: '9999-12-31T23:59:59Z',
        },
      ],
    };
    return getClosingErrors(candidate, issue.id);
  }, [state, issue.id, measurable, hasActual, actualValue, evidence, observation, nextReview]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (measurable && !hasActual) throw new Error('Nilai aktual indikator harus diisi dengan angka yang valid.');
      if (actual !== '' && !hasActual) throw new Error('Nilai aktual harus berupa angka (atau dikosongkan).');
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
          actual: actualValue,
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
        actual: actualValue,
        fromKpi,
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
            {measurable ? (
              <>
                <div className="font-bold">{issue.metric || 'Indikator hasil'}</div>
                <div className="mt-1">
                  Baseline Awal: <strong>{hasNumber(issue.baseline) ? `${issue.baseline}${unit}` : '—'}</strong> → Target:{' '}
                  <strong>
                    {issue.direction === 'up' ? 'Minimal ≥' : 'Maksimal ≤'} {issue.target}{unit}
                  </strong>
                </div>
              </>
            ) : (
              <>
                <div className="font-bold">{issue.metric || 'Tanpa target terukur'}</div>
                <div className="mt-1">
                  Issue ini tidak memakai target angka. Close dinilai dari penyelesaian action &amp; checklist serta bukti evaluasi.
                </div>
              </>
            )}
            {lastEval && (
              <div className="mt-2 border-t border-indigo-200 pt-2 text-[11px] text-indigo-900/80">
                Evaluasi terakhir ({String(lastEval.createdAt).slice(0, 10)})
                {hasNumber(lastEval.actual) ? (
                  <>: aktual <strong>{lastEval.actual}{unit}</strong></>
                ) : ''}
                {lastEval.observation ? ` — ${lastEval.observation.length > 90 ? `${lastEval.observation.slice(0, 90)}…` : lastEval.observation}` : ''}
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 font-semibold text-rose-800">
              {error}
            </div>
          )}

          {issue.kpiKey && (
            <div className="rounded-lg border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-xs text-teal-900">
              <div className="font-bold">
                Data sistem: {linkedKpi?.label || issue.kpiKey} · {scopeLabel(issue.kpiScope)}
              </div>
              {liveKpi && Number.isFinite(liveKpi.value) ? (
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <span>
                    Nilai terbaru <strong>{formatKpiNumber(liveKpi.value, linkedKpi?.unit)}</strong> (periode {liveKpi.period}, ditarik{' '}
                    {formatPulledAt(liveKpi.pulledAt)})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setActualRaw(String(liveKpi.value));
                      setFromKpi(true);
                    }}
                    className="rounded-md bg-teal-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-teal-700"
                  >
                    Pakai nilai sistem
                  </button>
                  {fromKpi && <span className="font-bold text-teal-700">✓ Dicatat sebagai data sistem (terkunci saat disimpan)</span>}
                </div>
              ) : (
                <div className="mt-1">Belum ada nilai dari sistem. Isi angka aktual secara manual.</div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block font-semibold text-slate-700">
              {measurable ? `Hasil Aktual Saat Ini${issue.unit ? ` (${issue.unit})` : ''} *` : `Hasil Aktual${issue.unit ? ` (${issue.unit})` : ''} — opsional`}
              <input
                type="number"
                step="any"
                value={actual}
                onChange={(e) => setActual(e.target.value)}
                placeholder={issue.unit ? `Angka dalam ${issue.unit}...` : 'Angka hasil (jika ada)...'}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-900"
                required={measurable}
              />
              {measurable && hasActual && (
                <span
                  className={`mt-1 inline-block text-[11px] font-bold ${
                    previewMet ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {previewMet ? '✅ Memenuhi ambang target' : `⚠️ Belum mencapai target (progres ${previewPct}% dari baseline)`}
                </span>
              )}
            </label>

            <label className="block font-semibold text-slate-700">
              Jadwal Evaluasi Berikutnya *
              <input
                type="date"
                value={nextReview}
                onChange={(e) => setNextReview(e.target.value)}
                min={shiftDay(today, 1)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                required
              />
              <span className="mt-1 block text-[11px] font-normal text-slate-500">
                Default mengikuti ritme evaluasi issue ({issue.cadence} hari).
              </span>
            </label>
          </div>

          <label className="block font-semibold text-slate-700">
            Evaluasi Dampak, Konteks Pengukuran &amp; Pembelajaran *
            <textarea
              rows={3}
              maxLength={4000}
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
              maxLength={4000}
              value={evidence}
              onChange={(e) => setEvidence(e.target.value)}
              placeholder="Contoh: Rekap Roster Lokasi A / Laporan Sampling PTP 5 Hari"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              required
            />
          </label>

          <div className="font-semibold text-slate-700">
            <EvidenceFilePicker
              files={files}
              onChange={setFiles}
              disabled={saving}
              hint={`Foto lapangan, screenshot dashboard, rekap Excel, atau notulen. ${EVIDENCE_ACCEPT_LABEL}. Jangan unggah data pribadi nasabah.`}
            />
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
              <option value="request">
                {measurable ? 'Ajukan Verifikasi Close (Checklist 100% & Target Tercapai)' : 'Ajukan Verifikasi Close (Checklist 100% & Bukti Lengkap)'}
              </option>
            </select>
            {decision === 'request' && (hasActual || !measurable) && (
              closeBlockers.length ? (
                <div role="status" className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 font-normal text-amber-900">
                  <p className="font-bold">Belum bisa diajukan close:</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5">
                    {closeBlockers.map((m) => <li key={m}>{m}</li>)}
                  </ul>
                </div>
              ) : (
                <p role="status" className="mt-2 text-[11px] font-bold text-emerald-700">✅ Semua syarat close terpenuhi.</p>
              )
            )}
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
