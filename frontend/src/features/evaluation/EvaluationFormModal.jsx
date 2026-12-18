import React, { useMemo, useState } from 'react';
import { findKpi, formatKpiNumber, formatPulledAt, kpiValue, scopeLabel } from '@/lib/domain/kpiLive';
import ConfirmationModal from '@/components/ui/Modal';
import { EvidenceFilePicker } from '@/features/evaluation/EvidenceAttachments';
import { EVIDENCE_ACCEPT_LABEL } from '@/lib/domain/attachments';
import {
  computeIssueProgress,
  computeOutcomeProgressPct,
  getClosingErrors,
  getLatestEvaluation,
  hasMeasurableTarget,
  hasNumber,
  isTargetMet,
  shiftDay,
  validDay,
} from '@/lib/domain/opsEngine';
import { DECISIONS, autoEvidence, draftObservation, formatDiff, nextReviewOptions, suggestDecision, trendVsLast } from '@/lib/domain/evaluationForm';

export default function EvaluationModal({ state, issue, today, kpi = null, onClose, onSave }) {
  const linkedKpi = issue.kpiKey ? findKpi(kpi, issue.kpiKey) : null;
  const liveKpi = issue.kpiKey ? kpiValue(kpi, issue.kpiKey, issue.kpiScope) : null;
  const liveAvailable = Boolean(liveKpi && Number.isFinite(liveKpi.value));

  // Bila Data Live tersedia, angka aktual langsung terisi dari sistem; server mengunci angka dari snapshot terbaru.
  const [actual, setActualRaw] = useState(liveAvailable ? String(liveKpi.value) : '');
  const [fromKpi, setFromKpi] = useState(liveAvailable);
  const setActual = (value) => {
    setActualRaw(value);
    setFromKpi(false);
  };
  const useSystemValue = () => {
    setActualRaw(String(liveKpi.value));
    setFromKpi(true);
  };

  const [nextReview, setNextReview] = useState(shiftDay(today, issue.cadence));
  const [observation, setObservation] = useState('');
  const [evidence, setEvidence] = useState('');
  const [decisionChoice, setDecisionChoice] = useState(null); // null = ikuti saran
  const [files, setFiles] = useState([]);
  // Satu dialog untuk semua peringatan saat simpan: 'error' = harus diperbaiki, 'confirm' = boleh tetap disimpan.
  const [notice, setNotice] = useState(null);
  const [saving, setSaving] = useState(false);
  // Bagian bukti terbuka di awal hanya bila belum ada bukti otomatis (Data Live); setelah itu pengguna yang mengatur.
  const [evidenceOpen, setEvidenceOpen] = useState(!liveAvailable);

  // Issue tanpa indikator hasil terukur dinilai dari bukti saja, jadi angka aktual opsional.
  const measurable = hasMeasurableTarget(issue);
  const numericActual = Number(actual);
  const hasActual = actual !== '' && Number.isFinite(numericActual);
  const actualValue = hasActual ? numericActual : null;
  const unit = issue.unit ? ` ${issue.unit}` : '';
  const previewMet = hasActual ? isTargetMet(issue, { actual: numericActual }) : false;
  const previewPct = hasActual ? computeOutcomeProgressPct(issue, { actual: numericActual }) : 0;
  const lastEval = useMemo(() => getLatestEvaluation(state, issue.id), [state, issue.id]);
  const trend = trendVsLast(issue, actualValue, lastEval);
  const progress = useMemo(() => computeIssueProgress(state, issue.id), [state, issue.id]);
  const blockedActions = useMemo(() => state.actions.filter((a) => a.issue === issue.id && a.status === 'blocked'), [state.actions, issue.id]);
  const fillDraft = () =>
    setObservation(
      draftObservation({ issue, actual: actualValue, trend, met: previewMet, progress, blockedTitles: blockedActions.map((a) => a.blocker ? `${a.title} (${a.blocker})` : a.title) }),
    );

  const evidenceText =
    evidence.trim() ||
    autoEvidence({ fromKpi, kpiLabel: linkedKpi?.label || issue.kpiKey, scope: issue.kpiScope, period: liveKpi?.period, fileCount: files.length });

  // Apa yang masih menghalangi "Ajukan close" — dihitung terus, bukan hanya saat simpan.
  const closeBlockers = useMemo(() => {
    if (measurable && !hasActual) return ['Isi angka aktual terlebih dahulu.'];
    const candidate = {
      ...state,
      evaluations: [
        ...state.evaluations,
        { id: 'EVA-TEMP', issue: issue.id, actual: actualValue, evidence: evidenceText || '-', observation: observation.trim(), decision: 'request', nextReview, createdAt: '9999-12-31T23:59:59Z' },
      ],
    };
    return getClosingErrors(candidate, issue.id);
  }, [state, issue.id, measurable, hasActual, actualValue, evidenceText, observation, nextReview]);

  const suggested = suggestDecision({ closeReady: closeBlockers.length === 0, trend });
  const decision = decisionChoice || suggested;

  // Hal yang wajib dibetulkan sebelum bisa disimpan, ditampilkan sekaligus.
  const blockingProblems = () => {
    const problems = [];
    if (actual !== '' && !hasActual) problems.push('Nilai aktual harus berupa angka (atau dikosongkan).');
    else if (measurable && !hasActual) problems.push('Isi angka aktual indikator.');
    if (!observation.trim()) problems.push('Tulis catatan evaluasi (bisa klik "Isi draf dari data").');
    if (!validDay(nextReview) || nextReview <= today) problems.push('Jadwal evaluasi berikutnya harus setelah hari ini.');
    if (!evidenceText) problems.push('Sebutkan sumber bukti atau lampirkan file.');
    if (decision === 'request' && closeBlockers.length && !(measurable && !hasActual)) {
      problems.push(...closeBlockers.map((m) => `Syarat close: ${m}`));
    }
    return problems;
  };

  // Hal yang patut dicek ulang, tapi pengguna boleh tetap menyimpan.
  const softWarnings = () => {
    const warnings = [];
    if (liveAvailable && !fromKpi && hasActual && numericActual !== Number(liveKpi.value)) {
      warnings.push(`Angka manual ${actual}${unit} berbeda dengan Data Live (${formatKpiNumber(liveKpi.value, linkedKpi?.unit)}).`);
    }
    if (decision !== 'request' && measurable && previewMet) warnings.push('Target sudah tercapai, tetapi keputusannya bukan "Ajukan close".');
    if (decision === 'continue' && trend?.dir === 'worse') warnings.push('Angka memburuk dibanding evaluasi lalu, tetapi keputusannya "Lanjutkan" tanpa revisi action.');
    if (decision === 'continue' && !progress.totalActions) warnings.push('Issue ini belum punya action, jadi tidak ada yang bisa dilanjutkan.');
    if (decision === 'request') warnings.push('Issue akan berstatus menunggu verifikasi pemeriksa dan tidak bisa diubah sampai diputuskan.');
    return warnings;
  };

  const save = async () => {
    setNotice(null);
    setSaving(true);
    try {
      await onSave({ actual: actualValue, fromKpi, nextReview, observation: observation.trim(), evidence: evidenceText, decision }, files);
    } catch (err) {
      setSaving(false);
      setNotice({ kind: 'error', title: 'Evaluasi gagal disimpan', items: [err.message] });
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const problems = blockingProblems();
    if (problems.length) {
      if (!evidenceText) setEvidenceOpen(true);
      setNotice({ kind: 'error', title: 'Evaluasi belum bisa disimpan', items: problems });
      return;
    }
    const warnings = softWarnings();
    if (warnings.length) {
      setNotice({ kind: 'confirm', title: decision === 'request' ? 'Ajukan close ke pemeriksa?' : 'Periksa sebelum menyimpan', items: warnings });
      return;
    }
    save();
  };

  return (
    <ConfirmationModal title={`Catat Evaluasi (${issue.id})`} subtitle={issue.title} onClose={onClose} maxWidth="max-w-xl">
      <form onSubmit={handleSubmit} noValidate>
        <div className="p-6 space-y-4 text-xs">
          {/* Ringkasan: target, data sistem, evaluasi terakhir */}
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-indigo-950">
            {measurable ? (
              <>
                <div className="font-bold">{issue.metric || 'Indikator hasil'}</div>
                <div className="mt-1">
                  Awal <strong>{hasNumber(issue.baseline) ? `${issue.baseline}${unit}` : '—'}</strong> → Target{' '}
                  <strong>
                    {issue.direction === 'up' ? '≥' : '≤'} {issue.target}
                    {unit}
                  </strong>
                </div>
              </>
            ) : (
              <>
                <div className="font-bold">{issue.metric || 'Tanpa target terukur'}</div>
                <div className="mt-1">Close dinilai dari action &amp; checklist yang selesai serta bukti evaluasi.</div>
              </>
            )}
            <div className="mt-2 border-t border-indigo-200 pt-2 text-[11px] text-indigo-900/80">
              {progress.totalActions ? (
                <>
                  Action selesai <strong>{progress.doneActions}/{progress.totalActions}</strong> · checklist <strong>{progress.checklistPct}%</strong>
                  {blockedActions.length > 0 && <span className="font-bold text-rose-700"> · {blockedActions.length} terhambat</span>}
                </>
              ) : (
                <span className="font-bold text-amber-800">Belum ada action untuk issue ini.</span>
              )}
            </div>
            {lastEval && (
              <div className="mt-1 text-[11px] text-indigo-900/80">
                Evaluasi terakhir {String(lastEval.createdAt).slice(0, 10)}
                {hasNumber(lastEval.actual) ? (
                  <>
                    : <strong>{lastEval.actual}{unit}</strong>
                  </>
                ) : ''}
                {lastEval.observation ? ` — ${lastEval.observation.length > 90 ? `${lastEval.observation.slice(0, 90)}…` : lastEval.observation}` : ''}
              </div>
            )}
          </div>

          {/* 1. Angka aktual */}
          <div>
            <label className="block font-semibold text-slate-700">
              {measurable ? `Hasil Aktual${issue.unit ? ` (${issue.unit})` : ''} *` : `Hasil Aktual${issue.unit ? ` (${issue.unit})` : ''} — opsional`}
              <input
                type="number"
                step="any"
                value={actual}
                onChange={(e) => setActual(e.target.value)}
                placeholder={issue.unit ? `Angka dalam ${issue.unit}` : 'Angka hasil (jika ada)'}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-900"
                required={measurable}
              />
            </label>
            {issue.kpiKey && (
              <p className="mt-1 text-[11px] text-teal-800">
                {liveAvailable ? (
                  fromKpi ? (
                    <>
                      ✓ Otomatis dari Data Live: {linkedKpi?.label || issue.kpiKey} · {scopeLabel(issue.kpiScope)} · periode {liveKpi.period} (ditarik{' '}
                      {formatPulledAt(liveKpi.pulledAt)}). Ubah angka bila ingin isi manual.
                    </>
                  ) : (
                    <>
                      Data Live: <strong>{formatKpiNumber(liveKpi.value, linkedKpi?.unit)}</strong>{' '}
                      <button type="button" onClick={useSystemValue} className="font-bold text-teal-700 underline">
                        Pakai nilai sistem
                      </button>
                    </>
                  )
                ) : (
                  'Data Live untuk KPI ini belum ada, isi angka manual.'
                )}
              </p>
            )}
            {(measurable && hasActual) || trend ? (
              <div className="mt-1 flex flex-wrap gap-x-3 text-[11px] font-bold">
                {measurable && hasActual && (
                  <span className={previewMet ? 'text-emerald-700' : 'text-amber-700'}>
                    {previewMet ? '✅ Target tercapai' : `⚠️ Belum mencapai target (progres ${previewPct}% dari baseline)`}
                  </span>
                )}
                {trend && (
                  <span className={trend.dir === 'better' ? 'text-emerald-700' : trend.dir === 'worse' ? 'text-rose-700' : 'text-slate-500'}>
                    {trend.dir === 'same' ? 'Sama dengan evaluasi lalu' : `${formatDiff(trend.diff, issue.unit)} vs evaluasi lalu (${trend.dir === 'better' ? 'membaik' : 'memburuk'})`}
                  </span>
                )}
              </div>
            ) : null}
          </div>

          {/* 2. Catatan */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="eval-observation" className="font-semibold text-slate-700">
                Catatan Evaluasi *
              </label>
              <button type="button" onClick={fillDraft} className="text-[11px] font-bold text-indigo-700 hover:underline">
                ✎ Isi draf dari data
              </button>
            </div>
            <textarea
              id="eval-observation"
              rows={3}
              maxLength={4000}
              value={observation}
              onChange={(e) => setObservation(e.target.value)}
              placeholder="Apa yang berubah sejak evaluasi lalu? Action mana yang efektif, apa kendalanya? Klik 'Isi draf dari data' untuk mulai."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              required
            />
          </div>

          {/* 3. Keputusan */}
          <fieldset>
            <legend className="font-semibold text-slate-700">Keputusan Tindak Lanjut *</legend>
            <div role="radiogroup" aria-label="Keputusan Tindak Lanjut" className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {DECISIONS.map((d) => {
                const active = decision === d.value;
                return (
                  <button
                    key={d.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setDecisionChoice(d.value)}
                    className={`rounded-lg border px-3 py-2 text-left transition ${active ? 'border-indigo-500 bg-indigo-50 ring-2 ring-indigo-500/20' : 'border-slate-300 bg-white hover:border-indigo-300'}`}
                  >
                    <span className="block font-bold text-slate-900">
                      {d.label}
                      {d.value === suggested && <span className="ml-1 rounded bg-teal-100 px-1 text-[10px] font-bold text-teal-800">saran</span>}
                    </span>
                    <span className="block text-[11px] font-normal text-slate-500">{d.help}</span>
                  </button>
                );
              })}
            </div>
            {decision === 'request' &&
              (closeBlockers.length ? (
                <div role="status" className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900">
                  <p className="font-bold">Belum bisa diajukan close:</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5">
                    {closeBlockers.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p role="status" className="mt-2 text-[11px] font-bold text-emerald-700">
                  ✅ Semua syarat close terpenuhi.
                </p>
              ))}
          </fieldset>

          {/* 4. Jadwal berikutnya */}
          <div>
            <label className="block font-semibold text-slate-700">
              Evaluasi Berikutnya *
              <input
                type="date"
                value={nextReview}
                onChange={(e) => setNextReview(e.target.value)}
                min={shiftDay(today, 1)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                required
              />
            </label>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {nextReviewOptions(issue.cadence).map((o) => {
                const day = shiftDay(today, o.days);
                return (
                  <button
                    key={o.days}
                    type="button"
                    onClick={() => setNextReview(day)}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${nextReview === day ? 'border-indigo-500 bg-indigo-600 text-white' : 'border-slate-300 bg-white text-slate-600 hover:border-indigo-300'}`}
                  >
                    {o.label}
                    {o.isCadence ? ' (ritme)' : ''}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5. Bukti — opsional bila sudah ada Data Live atau lampiran */}
          <details className="rounded-lg border border-slate-200 bg-slate-50/60 p-3" open={evidenceOpen} onToggle={(e) => setEvidenceOpen(e.currentTarget.open)}>
            <summary className="cursor-pointer font-semibold text-slate-700">
              Bukti &amp; lampiran {evidenceText ? <span className="font-normal text-slate-500">— {evidenceText}</span> : <span className="text-rose-700">*</span>}
            </summary>
            <div className="mt-2 space-y-3">
              <label className="block font-semibold text-slate-700">
                Sumber Bukti
                <input
                  type="text"
                  maxLength={4000}
                  value={evidence}
                  onChange={(e) => setEvidence(e.target.value)}
                  placeholder={evidenceText || 'Contoh: Rekap roster cabang / Laporan sampling PTP 5 hari'}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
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
            </div>
          </details>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
            Batal
          </button>
          <button type="submit" disabled={saving} className="rounded-lg bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">
            {saving ? (files.length ? 'Menyimpan & mengunggah…' : 'Menyimpan…') : decision === 'request' ? 'Simpan & Ajukan Close' : 'Simpan Evaluasi'}
          </button>
        </div>
      </form>

      {notice && (
        <ConfirmationModal title={notice.title} onClose={() => setNotice(null)} maxWidth="max-w-md">
          <div className="p-6 text-xs leading-relaxed text-slate-700">
            {notice.kind === 'confirm' && <p className="mb-2">Mohon cek dulu:</p>}
            <ul role={notice.kind === 'error' ? 'alert' : undefined} className={`list-disc space-y-1 pl-5 ${notice.kind === 'error' ? 'text-rose-800' : 'text-amber-900'}`}>
              {notice.items.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
            {notice.kind === 'error' ? (
              <button type="button" onClick={() => setNotice(null)} className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700">
                Perbaiki
              </button>
            ) : (
              <>
                <button type="button" onClick={() => setNotice(null)} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                  Kembali
                </button>
                <button type="button" onClick={save} className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700">
                  {decision === 'request' ? 'Ya, Ajukan Close' : 'Tetap Simpan'}
                </button>
              </>
            )}
          </div>
        </ConfirmationModal>
      )}
    </ConfirmationModal>
  );
}
