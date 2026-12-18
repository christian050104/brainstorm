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
  directReports,
  findSimilarIssues,
  findUser,
  hasNumber,
  inferDirection,
  shiftDay,
  validDay,
} from '@/lib/domain/opsEngine';
import { findKpi, formatKpiNumber, kpiValue, scopeLabel, scopeOptions } from '@/lib/domain/kpiLive';

export default function IssueModal({ state, actor, today, existingIssue = null, kpi = null, onClose, onSave, onDelete }) {
  // The OM or Koordinator who creates the issue assigns it to someone on their own team and becomes the close
  // reviewer automatically. On edit the original assigner (reviewer) stays and limits the executor choices.
  const assigner = existingIssue ? state.users.find((u) => u.id === existingIssue.reviewer) || null : actor;
  const team = directReports(state.users, assigner);

  const [form, setForm] = useState(() =>
    existingIssue
      ? {
          ...existingIssue,
          metric: existingIssue.metric || '',
          unit: existingIssue.unit || '',
          baseline: hasNumber(existingIssue.baseline) ? existingIssue.baseline : '',
          target: hasNumber(existingIssue.target) ? existingIssue.target : '',
          direction: existingIssue.direction || '',
          kpiKey: existingIssue.kpiKey || '',
          kpiScope: existingIssue.kpiScope || 'area',
          reason: '',
        }
      : {
          title: '',
          category: ISSUE_CATEGORIES[0],
          location: actor.site || 'Lokasi A · Medan (Desk OBC)',
          sourceType: 'data_tools',
          sourceDetail: '',
          rootCause: ROOT_CAUSES[0],
          owner: '',
          reviewer: actor.id,
          evidence: '',
          metric: '',
          unit: '',
          baseline: '',
          target: '',
          direction: '',
          kpiKey: '',
          kpiScope: 'area',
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

  // Keep a legacy executor (assigned before these rules) selectable so an unrelated edit does not force a change.
  const currentOwner = form.owner && !team.some((u) => u.id === form.owner) ? state.users.find((u) => u.id === form.owner) : null;
  const ownerOptions = currentOwner ? [currentOwner, ...team] : team;
  const autoDirection = inferDirection(String(form.baseline ?? '').trim(), String(form.target ?? '').trim());
  const reviewerName = existingIssue ? findUser(state.users, existingIssue.reviewer).name : actor.name;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const requiredStrings = [
        ['title', 'Judul issue'],
        ['location', 'Lokasi / Site'],
        ['sourceDetail', 'Detail sumber data/tools atau informan interview'],
        ['evidence', 'Bukti / kondisi masalah'],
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
      if (!form.owner) {
        throw new Error('Pilih pelaksana issue dari tim Anda.');
      }
      // Indikator hasil terukur is optional. When baseline and target are both filled the direction follows from them.
      const baselineText = String(form.baseline ?? '').trim();
      const targetText = String(form.target ?? '').trim();
      if ((baselineText && !hasNumber(baselineText)) || (targetText && !hasNumber(targetText))) {
        throw new Error('Baseline dan Target harus berupa angka (atau dikosongkan).');
      }
      const baseline = baselineText ? Number(baselineText) : null;
      const target = targetText ? Number(targetText) : null;
      let direction = form.direction || '';
      if (baseline !== null && target !== null) {
        if (baseline === target) {
          throw new Error('Baseline dan target tidak boleh sama — tentukan angka target yang ingin dicapai, atau kosongkan target.');
        }
        // The direction select is locked to what baseline → target implies, so a stale earlier choice is replaced.
        direction = inferDirection(baseline, target);
      } else if (target !== null && !direction) {
        throw new Error('Target tanpa baseline: pilih Arah Pencapaian Target (Naik atau Turun) agar target bisa dinilai.');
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
        evidence: form.evidence.trim(),
        metric: String(form.metric || '').trim(),
        unit: String(form.unit || '').trim(),
        baseline,
        target,
        direction,
        kpiKey: form.kpiKey || '',
        kpiScope: form.kpiKey ? form.kpiScope || 'area' : '',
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
      subtitle="Mulai dari sumber temuan data/interview, akar masalah, hingga target indikator terukur (opsional)"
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
              Pelaksana Issue (Penanggung Jawab Eksekusi) *
              <select
                value={form.owner}
                onChange={(e) => setField('owner', e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                required
              >
                <option value="" disabled>
                  {team.length ? 'Pilih pelaksana dari tim…' : 'Belum ada bawahan langsung'}
                </option>
                {ownerOptions.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} — {u.title || u.role}
                  </option>
                ))}
              </select>
              <span className="mt-1 block text-[11px] font-normal text-slate-500">
                Hanya bawahan langsung {assigner?.name || 'pembuat issue'}. Koordinator dapat membuat issue turunan untuk timnya.
              </span>
            </label>

            <div className="block font-semibold text-slate-700">
              Pemeriksa Close
              <div className="mt-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-normal text-slate-700">
                {reviewerName}
              </div>
              <span className="mt-1 block text-[11px] font-normal text-slate-500">
                Otomatis: {existingIssue ? 'pembuat issue ini' : 'Anda sebagai pembuat issue'} yang memverifikasi close.
              </span>
            </div>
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

          {/* Sumber data otomatis (opsional): hubungkan indikator ke KPI live dari PraNPC / Mobile / C3MR */}
          {kpi?.catalog?.length > 0 && (() => {
            const linked = findKpi(kpi, form.kpiKey);
            const scopes = form.kpiKey ? scopeOptions(kpi, form.kpiKey) : [];
            const live = form.kpiKey ? kpiValue(kpi, form.kpiKey, form.kpiScope) : null;
            const fillFromSystem = () => {
              if (!linked) return;
              setForm((f) => ({
                ...f,
                metric: `${linked.label} · ${scopeLabel(f.kpiScope)}`,
                unit: linked.unit,
                direction: linked.direction,
                baseline: live && Number.isFinite(live.value) ? live.value : f.baseline,
                // Target resmi sistem (mis. Target RR branch PraNPC, 30% Mobile) hanya mengisi target yang masih kosong.
                target:
                  String(f.target ?? '').trim() === '' && live && Number.isFinite(live.targetValue) ? live.targetValue : f.target,
              }));
            };
            return (
              <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-3.5">
                <p className="text-[11px] text-slate-600">
                  <span className="font-bold text-teal-800">Sumber data otomatis (opsional).</span> Hubungkan indikator ke KPI
                  dari PraNPC, Collection Mobile, atau C3MR. Angka aktual saat evaluasi bisa diambil langsung dari sistem.
                </p>
                <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label className="block font-semibold text-slate-700">
                    KPI sistem
                    <select
                      value={form.kpiKey}
                      onChange={(e) => setForm((f) => ({ ...f, kpiKey: e.target.value, kpiScope: 'area' }))}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                    >
                      <option value="">— Isi manual (tanpa sumber otomatis) —</option>
                      {kpi.sources.map((src) => (
                        <optgroup key={src.id} label={src.label}>
                          {kpi.catalog
                            .filter((k) => k.source === src.id)
                            .map((k) => (
                              <option key={k.key} value={k.key}>
                                {k.label}
                              </option>
                            ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                  <label className="block font-semibold text-slate-700">
                    Cakupan
                    <select
                      value={form.kpiScope}
                      onChange={(e) => setField('kpiScope', e.target.value)}
                      disabled={!form.kpiKey}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 disabled:bg-slate-50"
                    >
                      {(scopes.length ? scopes : ['area']).map((sc) => (
                        <option key={sc} value={sc}>
                          {scopeLabel(sc)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="flex flex-col justify-end">
                    {linked && (
                      <>
                        <span className="text-[11px] text-slate-600">
                          Nilai sekarang: <strong>{live ? formatKpiNumber(live.value, linked.unit) : 'belum ada data'}</strong>
                          {live && Number.isFinite(live.targetValue) && (
                            <> · target resmi <strong>{formatKpiNumber(live.targetValue, linked.unit)}</strong></>
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={fillFromSystem}
                          className="mt-1 rounded-lg border border-teal-300 bg-white px-3 py-2 text-xs font-bold text-teal-800 hover:bg-teal-100"
                        >
                          {live && Number.isFinite(live.targetValue)
                            ? 'Isi indikator, baseline & target dari sistem'
                            : 'Isi indikator & baseline dari sistem'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Quantitative Baseline -> Target (optional) */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 rounded-xl bg-slate-50 border border-slate-200 p-3.5">
            <p className="col-span-2 sm:col-span-5 text-[11px] text-slate-500">
              <span className="font-bold text-slate-700">Opsional.</span> Isi jika hasil issue bisa diukur dengan angka. Jika dikosongkan,
              issue dinilai dari penyelesaian action &amp; bukti evaluasi saja.
            </p>
            <label className="col-span-2 block font-semibold text-slate-700">
              Indikator Hasil Terukur
              <input
                type="text"
                value={form.metric}
                onChange={(e) => setField('metric', e.target.value)}
                placeholder="Misal: Agent aktif / % PTP"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              />
            </label>
            <label className="block font-semibold text-slate-700">
              Baseline
              <input
                type="number"
                step="any"
                value={form.baseline}
                onChange={(e) => setField('baseline', e.target.value)}
                placeholder="0"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              />
            </label>
            <label className="block font-semibold text-slate-700">
              Target
              <input
                type="number"
                step="any"
                value={form.target}
                onChange={(e) => setField('target', e.target.value)}
                placeholder="100"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              />
            </label>
            <label className="block font-semibold text-slate-700">
              Satuan
              <input
                type="text"
                value={form.unit}
                onChange={(e) => setField('unit', e.target.value)}
                placeholder="orang / % / jam"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <label className="block font-semibold text-slate-700">
              Arah Pencapaian Target
              <select
                value={autoDirection || form.direction}
                onChange={(e) => setField('direction', e.target.value)}
                disabled={Boolean(autoDirection)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 disabled:bg-slate-50 disabled:text-slate-600"
              >
                <option value="">— Tidak ditentukan —</option>
                <option value="up">Naik · Minimal (≥ Target)</option>
                <option value="down">Turun · Maksimal (≤ Target)</option>
              </select>
              <span className="mt-1 block text-[11px] font-normal text-slate-500">
                {autoDirection
                  ? `Otomatis dari baseline → target: ${autoDirection === 'up' ? 'baik jika angka makin besar' : 'baik jika angka makin kecil'}.`
                  : form.direction === 'up'
                    ? 'Baik jika angka makin besar.'
                    : form.direction === 'down'
                      ? 'Baik jika angka makin kecil.'
                      : 'Opsional. Terisi otomatis jika baseline & target diisi.'}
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
