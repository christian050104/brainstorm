import React, { useMemo, useState } from 'react';
import ConfirmationModal from '@/components/ui/Modal';
import DeleteWithReason from '@/components/ui/DeleteWithReason';
import SaveNotice from '@/components/ui/SaveNotice';
import {
  CADENCE_OPTIONS,
  ISSUE_CATEGORIES,
  issueChannelOptions,
  ISSUE_REGIONS,
  ISSUE_SCORE_SCALES,
  ROOT_CAUSES,
  SOURCE_TYPES,
  composeIssueLocation,
  computeIssuePriority,
  directReports,
  findSimilarIssues,
  findUser,
  hasNumber,
  inferDirection,
  isTargetMet,
  shiftDay,
  validDay,
} from '@/lib/domain/opsEngine';
import { findKpi, formatKpiNumber, kpiValue, scopeLabel, scopeOptions } from '@/lib/domain/kpiLive';
import {
  SOURCE_DEFAULT_CHANNEL,
  knownBranches,
  kpiCloseCriteria,
  kpiEvidenceText,
  locationFromScope,
  periodDueOptions,
  scopeForLocation,
} from '@/lib/domain/issueForm';

const inputCls = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2';
const AUTO_SOURCE_PREFIX = 'Momentum Ops Data Live';

/** Isi field indikator (dan sumber) dari KPI sistem. Target hanya ditimpa jika kosong atau masih hasil isian otomatis. */
function applyKpi(f, kpi, kpiKey, kpiScope) {
  const linked = findKpi(kpi, kpiKey);
  if (!linked) return { ...f, kpiKey: '', kpiScope: 'area' };
  const live = kpiValue(kpi, kpiKey, kpiScope);
  const src = kpi?.sources?.find((s) => s.id === linked.source);
  const targetUntouched = String(f.target ?? '').trim() === '' || String(f.target) === String(f.autoTarget ?? '');
  const sysTarget = live && Number.isFinite(live.targetValue) ? live.targetValue : '';
  const sourceUntouched = !String(f.sourceDetail || '').trim() || String(f.sourceDetail).startsWith(AUTO_SOURCE_PREFIX);
  return {
    ...f,
    kpiKey,
    kpiScope,
    metric: `${linked.label} · ${scopeLabel(kpiScope)}`,
    unit: linked.unit,
    direction: linked.direction,
    baseline: live && Number.isFinite(live.value) ? live.value : '',
    target: targetUntouched ? sysTarget : f.target,
    autoTarget: targetUntouched ? sysTarget : f.autoTarget,
    sourceType: sourceUntouched ? 'data_tools' : f.sourceType,
    sourceDetail: sourceUntouched ? `${AUTO_SOURCE_PREFIX} · ${src?.label || linked.source} · ${linked.label}` : f.sourceDetail,
    channel: f.channel || SOURCE_DEFAULT_CHANNEL[linked.source] || '',
  };
}

function initialForm({ existingIssue, prefill, kpi, today }) {
  if (existingIssue) {
    return {
      ...existingIssue,
      metric: existingIssue.metric || '',
      unit: existingIssue.unit || '',
      baseline: hasNumber(existingIssue.baseline) ? existingIssue.baseline : '',
      target: hasNumber(existingIssue.target) ? existingIssue.target : '',
      direction: existingIssue.direction || '',
      kpiKey: existingIssue.kpiKey || '',
      kpiScope: existingIssue.kpiScope || 'area',
      region: existingIssue.region || '',
      branch: existingIssue.branch || '',
      channel: existingIssue.channel || '',
      readiness: existingIssue.readiness || '',
      effort: existingIssue.effort || '',
      indMode: existingIssue.kpiKey ? 'system' : 'manual',
      reason: '',
    };
  }
  let form = {
    title: '',
    category: '',
    region: '',
    branch: '',
    channel: '',
    sourceType: 'data_tools',
    sourceDetail: '',
    rootCause: '',
    owner: '',
    evidence: '',
    metric: '',
    unit: '',
    baseline: '',
    target: '',
    autoTarget: '',
    direction: '',
    kpiKey: '',
    kpiScope: 'area',
    indMode: kpi?.catalog?.length ? 'system' : 'manual',
    due: shiftDay(today, 7),
    cadence: 7,
    nextReview: shiftDay(today, 7),
    impact: '',
    urgency: '',
    readiness: '',
    effort: '',
    closeCriteria: '',
  };
  // Dibuka dari Data Operasional Live: KPI + cakupan sudah dipilih, isi indikator, lokasi, bukti & syarat close.
  if (prefill?.kpiKey && findKpi(kpi, prefill.kpiKey)) {
    const scope = prefill.kpiScope || 'area';
    const linked = findKpi(kpi, prefill.kpiKey);
    const live = kpiValue(kpi, prefill.kpiKey, scope);
    const src = kpi.sources?.find((s) => s.id === linked.source);
    form = applyKpi({ ...form, ...locationFromScope(scope), indMode: 'system' }, kpi, prefill.kpiKey, scope);
    const behind =
      live && Number.isFinite(live.targetValue) && Number.isFinite(live.value)
        ? linked.direction === 'down'
          ? live.value > live.targetValue
          : live.value < live.targetValue
        : false;
    form.title = `${linked.label} ${scopeLabel(scope)} ${behind ? 'di bawah target' : 'perlu perbaikan'}`;
    form.evidence = kpiEvidenceText(linked, scope, live, src);
    form.closeCriteria = kpiCloseCriteria(linked, scope, form.target, linked.direction);
  }
  return form;
}

export default function IssueModal({ state, actor, today, existingIssue = null, kpi = null, prefill = null, onClose, onSave, onDelete }) {
  // The OM or Koordinator who creates the issue assigns it to someone on their own team and becomes the close
  // reviewer automatically. On edit the original assigner (reviewer) stays and limits the executor choices.
  const assigner = existingIssue ? state.users.find((u) => u.id === existingIssue.reviewer) || null : actor;
  const team = directReports(state.users, assigner);
  const hasCatalog = kpi?.catalog?.length > 0;

  const [form, setForm] = useState(() => initialForm({ existingIssue, prefill, kpi, today }));
  // 'error' = isian wajib dibetulkan, 'confirm' = peringatan yang boleh tetap disimpan.
  const [notice, setNotice] = useState(null);
  const [saving, setSaving] = useState(false);

  const setField = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));

  // Lokasi lama (sebelum lokasi terstruktur) tetap dipakai sampai region/branch/kanal diisi.
  const structuredLocation = composeIssueLocation(form);
  const location = structuredLocation || (existingIssue && !existingIssue.region && !existingIssue.branch ? existingIssue.location : '');
  const branches = useMemo(() => knownBranches(kpi), [kpi]);
  const channels = useMemo(() => issueChannelOptions(state.users), [state.users]);

  const linked = form.kpiKey ? findKpi(kpi, form.kpiKey) : null;
  const scopes = form.kpiKey ? scopeOptions(kpi, form.kpiKey) : [];
  const live = form.kpiKey ? kpiValue(kpi, form.kpiKey, form.kpiScope) : null;
  const linkedSource = linked ? kpi?.sources?.find((s) => s.id === linked.source) : null;

  const prioReady = Number(form.impact) >= 1 && Number(form.urgency) >= 1;
  const previewPrio = computeIssuePriority({ impact: Number(form.impact), urgency: Number(form.urgency) });

  const similarIssues = useMemo(
    () => findSimilarIssues(state.issues, { title: form.title, location }, { excludeId: existingIssue?.id }),
    [state.issues, form.title, location, existingIssue?.id]
  );

  // Keep a legacy executor (assigned before these rules) selectable so an unrelated edit does not force a change.
  const currentOwner = form.owner && !team.some((u) => u.id === form.owner) ? state.users.find((u) => u.id === form.owner) : null;
  const ownerOptions = currentOwner ? [currentOwner, ...team] : team;
  const autoDirection = inferDirection(String(form.baseline ?? '').trim(), String(form.target ?? '').trim());
  const reviewerName = existingIssue ? findUser(state.users, existingIssue.reviewer).name : actor.name;
  const dueOptions = periodDueOptions(today);
  const hasTargetOnly = String(form.target ?? '').trim() !== '' && String(form.baseline ?? '').trim() === '';

  // Region / branch ikut menentukan cakupan KPI sistem yang dipantau.
  const setLocationPart = (k, v) =>
    setForm((prev) => {
      const next = { ...prev, [k]: v };
      if (prev.indMode === 'system' && prev.kpiKey) {
        return applyKpi(next, kpi, prev.kpiKey, scopeForLocation(kpi, prev.kpiKey, next));
      }
      return next;
    });

  const chooseKpi = (key) =>
    setForm((prev) => (key ? applyKpi(prev, kpi, key, scopeForLocation(kpi, key, prev)) : { ...prev, kpiKey: '', kpiScope: 'area' }));

  const setIndMode = (mode) =>
    setForm((prev) => (mode === 'manual' ? { ...prev, indMode: 'manual', kpiKey: '', kpiScope: 'area', autoTarget: '' } : { ...prev, indMode: 'system' }));

  const pasteEvidence = () => {
    const text = kpiEvidenceText(linked, form.kpiScope, live, linkedSource);
    if (text) setForm((prev) => ({ ...prev, evidence: prev.evidence.trim() ? `${prev.evidence.trim()}\n${text}` : text }));
  };

  const suggestClose = () => {
    const text = kpiCloseCriteria(linked, form.kpiScope, form.target, form.direction);
    if (text) setField('closeCriteria', text);
  };

  const setDue = (value) => setForm((prev) => ({ ...prev, due: value, nextReview: prev.nextReview > value ? value : prev.nextReview }));

  // Indikator hasil terukur opsional. Bila baseline & target terisi, arahnya mengikuti kedua angka itu.
  const baselineText = String(form.baseline ?? '').trim();
  const targetText = String(form.target ?? '').trim();
  const baselineNum = baselineText && hasNumber(baselineText) ? Number(baselineText) : null;
  const targetNum = targetText && hasNumber(targetText) ? Number(targetText) : null;
  const finalDirection = baselineNum !== null && targetNum !== null ? inferDirection(baselineNum, targetNum) : form.direction || '';

  // Semua isian yang wajib dibetulkan, ditampilkan sekaligus.
  const blockingProblems = () => {
    const problems = [];
    if (!String(form.title || '').trim()) problems.push('Judul issue wajib diisi.');
    if (!String(form.sourceDetail || '').trim()) problems.push('Isi nama tools / sumber data / informan.');
    if (!existingIssue || structuredLocation || !location) {
      if (!form.region && !form.branch) problems.push('Pilih Region atau Branch tempat masalah terjadi.');
      if (!form.channel) problems.push('Pilih Kanal / unit kerja yang terdampak.');
    }
    if (!form.category) problems.push('Pilih kategori issue.');
    if (!form.rootCause) problems.push('Pilih akar masalah utama agar analisis akar masalah valid.');
    if (!String(form.evidence || '').trim()) problems.push('Bukti / kondisi masalah wajib diisi.');
    if (!String(form.closeCriteria || '').trim()) problems.push('Syarat close wajib diisi.');
    if (!form.owner) problems.push('Pilih pelaksana issue dari tim Anda.');
    if (!validDay(form.due) || !validDay(form.nextReview)) problems.push('Tanggal tenggat dan jadwal evaluasi harus valid.');
    else {
      if (!existingIssue && form.due < today) problems.push('Tenggat issue baru tidak boleh sebelum hari ini.');
      if (form.nextReview > form.due) problems.push('Jadwal evaluasi berikutnya tidak boleh melewati tenggat issue.');
      if (!existingIssue && form.nextReview < today) problems.push('Jadwal evaluasi berikutnya tidak boleh sebelum hari ini.');
    }
    if (!prioReady) problems.push('Isi skor Dampak dan Urgensi agar prioritas issue tidak berupa tebakan.');
    if (form.indMode === 'system' && !form.kpiKey && hasCatalog) problems.push('Pilih KPI sistem, atau ganti ke "Isi manual" jika indikator tidak ada di sistem.');
    if ((baselineText && baselineNum === null) || (targetText && targetNum === null)) problems.push('Baseline dan Target harus berupa angka (atau dikosongkan).');
    else if (baselineNum !== null && targetNum !== null && baselineNum === targetNum) {
      problems.push('Baseline dan target tidak boleh sama. Tentukan angka target, atau kosongkan target.');
    } else if (targetNum !== null && baselineNum === null && !form.direction) {
      problems.push('Target tanpa baseline: pilih Arah Pencapaian Target (Naik atau Turun) agar target bisa dinilai.');
    }
    if (existingIssue && !String(form.reason || '').trim()) problems.push('Isi alasan perubahan issue/target agar tercatat di riwayat audit.');
    return problems;
  };

  // Hal yang patut dicek ulang, tapi pengguna boleh tetap menyimpan.
  const softWarnings = () => {
    const warnings = [];
    const name = (id) => findUser(state.users, id).name;
    if (similarIssues.length) warnings.push(`Mirip dengan issue aktif: ${similarIssues.map(({ issue }) => issue.id).join(', ')}. Pastikan bukan duplikat.`);
    if (existingIssue) {
      const oldTarget = hasNumber(existingIssue.target) ? Number(existingIssue.target) : null;
      const oldBaseline = hasNumber(existingIssue.baseline) ? Number(existingIssue.baseline) : null;
      if (oldTarget !== targetNum) warnings.push(`Target berubah dari ${oldTarget ?? 'kosong'} menjadi ${targetNum ?? 'kosong'}. Penilaian evaluasi berikutnya memakai target baru.`);
      if (oldBaseline !== baselineNum) warnings.push(`Baseline berubah dari ${oldBaseline ?? 'kosong'} menjadi ${baselineNum ?? 'kosong'}.`);
      if (existingIssue.owner !== form.owner) {
        const openActions = state.actions.filter((a) => a.issue === existingIssue.id && a.status !== 'done').length;
        warnings.push(
          `Pelaksana pindah dari ${name(existingIssue.owner)} ke ${name(form.owner)}.${openActions ? ` ${openActions} action yang berjalan tetap di PIC lamanya, cek apakah perlu dipindah.` : ''}`,
        );
      }
      if (existingIssue.kpiKey && !form.kpiKey) warnings.push('Issue tidak lagi terhubung ke Data Live, jadi angka evaluasi harus diisi manual.');
      if (validDay(existingIssue.due) && form.due > existingIssue.due) warnings.push(`Tenggat issue mundur dari ${existingIssue.due} ke ${form.due}.`);
    } else {
      if (targetNum === null) warnings.push('Issue tanpa target angka: close nanti dinilai dari bukti saja, bukan dari angka.');
      if (targetNum !== null && live && Number.isFinite(live.value) && isTargetMet({ ...form, target: targetNum, direction: finalDirection }, { actual: live.value })) {
        warnings.push(`Data Live saat ini (${formatKpiNumber(live.value, linked?.unit)}) sudah memenuhi target. Mungkin targetnya perlu dinaikkan.`);
      }
    }
    return warnings;
  };

  const save = async () => {
    setNotice(null);
    setSaving(true);
    try {
      await onSave({
        title: form.title.trim(),
        category: form.category,
        location,
        region: form.region || '',
        branch: form.branch || '',
        channel: form.channel || '',
        sourceType: form.sourceType,
        sourceDetail: form.sourceDetail.trim(),
        rootCause: form.rootCause,
        owner: form.owner,
        evidence: form.evidence.trim(),
        metric: String(form.metric || '').trim(),
        unit: String(form.unit || '').trim(),
        baseline: baselineNum,
        target: targetNum,
        direction: finalDirection,
        kpiKey: form.kpiKey || '',
        kpiScope: form.kpiKey ? form.kpiScope || 'area' : '',
        due: form.due,
        cadence: Number(form.cadence),
        nextReview: form.nextReview,
        impact: Number(form.impact),
        urgency: Number(form.urgency),
        readiness: form.readiness === '' ? null : Number(form.readiness),
        effort: form.effort === '' ? null : Number(form.effort),
        closeCriteria: form.closeCriteria.trim(),
        reason: existingIssue ? form.reason.trim() : '',
      });
    } catch (err) {
      setSaving(false);
      setNotice({ kind: 'error', title: 'Issue gagal disimpan', items: [err.message] });
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const problems = blockingProblems();
    if (problems.length) {
      setNotice({ kind: 'error', title: existingIssue ? 'Perubahan belum bisa disimpan' : 'Issue belum bisa disimpan', items: problems });
      return;
    }
    const warnings = softWarnings();
    if (warnings.length) {
      setNotice({ kind: 'confirm', title: 'Periksa sebelum menyimpan', items: warnings });
      return;
    }
    save();
  };

  const scoreSelect = (k, { optional = false } = {}) => {
    const scale = ISSUE_SCORE_SCALES[k];
    const chosen = Number(form[k]);
    return (
      <label key={k} className="block font-semibold text-slate-600">
        {scale.label}
        {optional ? '' : ' *'}
        <select value={form[k]} onChange={(e) => setField(k, e.target.value === '' ? '' : Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5">
          <option value="" disabled={!optional}>
            {optional ? '— Belum dinilai —' : 'Pilih skor…'}
          </option>
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {n} · {scale.levels[n - 1]}
            </option>
          ))}
        </select>
        {!optional && <span className="mt-1 block text-[11px] font-normal leading-snug text-slate-500">{chosen >= 1 ? scale.levels[chosen - 1] : 'Belum dipilih'}</span>}
      </label>
    );
  };

  const Section = ({ n, title, hint, children }) => (
    <section className="space-y-3">
      <div className="flex items-baseline gap-2 border-b border-slate-100 pb-1">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-900 text-[10px] font-bold text-white">{n}</span>
        <h3 className="text-[13px] font-bold text-slate-900">{title}</h3>
        {hint && <span className="text-[11px] text-slate-500">{hint}</span>}
      </div>
      {children}
    </section>
  );

  return (
    <ConfirmationModal
      title={existingIssue ? `Ubah Pemetaan Issue (${existingIssue.id})` : 'Catat & Petakan Issue Operasional Baru'}
      subtitle="Apa masalahnya, di mana, kenapa, bagaimana mengukurnya, siapa yang mengerjakan"
      onClose={onClose}
      maxWidth="max-w-3xl"
    >
      <form onSubmit={handleSubmit} noValidate>
        <div className="p-6 space-y-6 max-h-[72vh] overflow-y-auto text-xs">

          {/* 1. Judul & sumber */}
          {Section({
            n: 1,
            title: 'Masalah & sumber temuan',
            children: (
              <>
                <label className="block font-semibold text-slate-700">
                  Judul issue *
                  <input
                    type="text"
                    value={form.title}
                    maxLength={200}
                    onChange={(e) => setField('title', e.target.value)}
                    placeholder="Contoh: %RR PraNPC Branch MEDAN jauh di bawah target"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </label>
                {similarIssues.length > 0 && (
                  <div role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-amber-900">
                    <p className="font-bold">Mirip dengan issue yang masih aktif — pastikan bukan duplikat:</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5">
                      {similarIssues.map(({ issue, sameLocation }) => (
                        <li key={issue.id}>
                          <span className="font-mono font-semibold">{issue.id}</span> · {issue.title}
                          {sameLocation ? ' (lokasi sama)' : ''}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-1 text-[11px]">Jika sama, tambahkan action pada issue tersebut daripada membuat issue baru.</p>
                  </div>
                )}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_2fr]">
                  <label className="block font-semibold text-slate-700">
                    Sumber temuan *
                    <select value={form.sourceType} onChange={(e) => setField('sourceType', e.target.value)} className={inputCls}>
                      {Object.entries(SOURCE_TYPES).map(([k, cfg]) => (
                        <option key={k} value={k}>
                          {cfg.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block font-semibold text-slate-700">
                    Nama tools / sumber data / informan *
                    <input
                      type="text"
                      value={form.sourceDetail}
                      onChange={(e) => setField('sourceDetail', e.target.value)}
                      placeholder="Misal: Dashboard PraNPC · interview TL Medan"
                      className={inputCls}
                    />
                  </label>
                </div>
              </>
            ),
          })}

          {/* 2. Di mana */}
          {Section({
            n: 2,
            title: 'Di mana masalahnya',
            hint: location ? `→ ${location}` : 'pilih Region atau Branch, lalu Kanal',
            children: (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block font-semibold text-slate-700">
                  Region
                  <select value={form.region} onChange={(e) => setLocationPart('region', e.target.value)} className={inputCls}>
                    <option value="">— Pilih region —</option>
                    {ISSUE_REGIONS.map((r) => (
                      <option key={r} value={r}>
                        {r === 'AREA 1' ? 'AREA 1 (seluruh area)' : r}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block font-semibold text-slate-700">
                  Branch <span className="font-normal text-slate-400">(opsional)</span>
                  <select value={form.branch} onChange={(e) => setLocationPart('branch', e.target.value)} className={inputCls}>
                    <option value="">— Semua branch —</option>
                    {(form.branch && !branches.includes(form.branch) ? [form.branch, ...branches] : branches).map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block font-semibold text-slate-700">
                  Kanal / unit kerja *
                  <select value={form.channel} onChange={(e) => setField('channel', e.target.value)} className={inputCls}>
                    <option value="">— Pilih kanal —</option>
                    {(form.channel && !channels.includes(form.channel) ? [form.channel, ...channels] : channels).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ),
          })}

          {/* 3. Kategori & akar masalah */}
          {Section({
            n: 3,
            title: 'Kategori & akar masalah',
            children: (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block font-semibold text-slate-700">
                  Kategori *
                  <select value={form.category} onChange={(e) => setField('category', e.target.value)} className={inputCls}>
                    <option value="" disabled>
                      Pilih kategori…
                    </option>
                    {ISSUE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block font-semibold text-slate-700">
                  Akar masalah utama *
                  <select value={form.rootCause} onChange={(e) => setField('rootCause', e.target.value)} className={inputCls}>
                    <option value="" disabled>
                      Pilih akar masalah…
                    </option>
                    {(form.rootCause && !ROOT_CAUSES.includes(form.rootCause) ? [form.rootCause, ...ROOT_CAUSES] : ROOT_CAUSES).map((rc) => (
                      <option key={rc} value={rc}>
                        {rc}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ),
          })}

          {/* 4. Indikator hasil */}
          {Section({
            n: 4,
            title: 'Indikator hasil',
            hint: 'opsional — tanpa angka, issue dinilai dari action selesai & bukti',
            children: (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                {hasCatalog && (
                  <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5 text-[11px] font-bold">
                    {[
                      ['system', 'Dari data sistem'],
                      ['manual', 'Isi manual'],
                    ].map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setIndMode(mode)}
                        className={`rounded-md px-3 py-1 ${form.indMode === mode ? 'bg-teal-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}

                {form.indMode === 'system' && hasCatalog ? (
                  <>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="block font-semibold text-slate-700">
                        KPI sistem
                        <select value={form.kpiKey} onChange={(e) => chooseKpi(e.target.value)} className={inputCls}>
                          <option value="">— Pilih KPI —</option>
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
                        Cakupan <span className="font-normal text-slate-400">(ikut lokasi)</span>
                        <select
                          value={form.kpiScope}
                          onChange={(e) => setForm((prev) => applyKpi(prev, kpi, prev.kpiKey, e.target.value))}
                          disabled={!form.kpiKey}
                          className={`${inputCls} disabled:bg-slate-50`}
                        >
                          {(scopes.length ? scopes : ['area']).map((sc) => (
                            <option key={sc} value={sc}>
                              {scopeLabel(sc)}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    {linked && (
                      <div className="grid grid-cols-3 gap-3">
                        <div>
                          <div className="font-semibold text-slate-700">Baseline</div>
                          <div className="mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2 font-bold text-slate-900">
                            {hasNumber(String(form.baseline ?? '').trim()) ? formatKpiNumber(form.baseline, linked.unit) : 'belum ada data'}
                          </div>
                          {existingIssue && live && Number.isFinite(live.value) && (
                            <span className="mt-1 block text-[11px] text-slate-500">Sekarang {formatKpiNumber(live.value, linked.unit)}</span>
                          )}
                        </div>
                        <label className="block font-semibold text-slate-700">
                          Target ({linked.unit})
                          <input type="number" step="any" value={form.target} onChange={(e) => setField('target', e.target.value)} className={inputCls} />
                          <span className="mt-1 block text-[11px] font-normal text-slate-500">
                            {live && Number.isFinite(live.targetValue) ? `Target resmi ${formatKpiNumber(live.targetValue, linked.unit)}` : 'Tidak ada target resmi — isi sendiri'}
                          </span>
                        </label>
                        <div>
                          <div className="font-semibold text-slate-700">Arah baik</div>
                          <div className="mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-700">
                            {(autoDirection || form.direction) === 'down' ? 'Turun (makin kecil makin baik)' : 'Naik (makin besar makin baik)'}
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                      <label className="col-span-2 block font-semibold text-slate-700">
                        Indikator
                        <input type="text" value={form.metric} onChange={(e) => setField('metric', e.target.value)} placeholder="Misal: Agent aktif harian" className={inputCls} />
                      </label>
                      <label className="block font-semibold text-slate-700">
                        Baseline
                        <input type="number" step="any" value={form.baseline} onChange={(e) => setField('baseline', e.target.value)} className={inputCls} />
                      </label>
                      <label className="block font-semibold text-slate-700">
                        Target
                        <input type="number" step="any" value={form.target} onChange={(e) => setField('target', e.target.value)} className={inputCls} />
                      </label>
                      <label className="block font-semibold text-slate-700">
                        Satuan
                        <input type="text" value={form.unit} onChange={(e) => setField('unit', e.target.value)} placeholder="orang / %" className={inputCls} />
                      </label>
                    </div>
                    {hasTargetOnly && (
                      <label className="block max-w-xs font-semibold text-slate-700">
                        Arah pencapaian target *
                        <select value={form.direction} onChange={(e) => setField('direction', e.target.value)} className={inputCls}>
                          <option value="">— Pilih —</option>
                          <option value="up">Naik · minimal (≥ target)</option>
                          <option value="down">Turun · maksimal (≤ target)</option>
                        </select>
                      </label>
                    )}
                    {autoDirection && (
                      <p className="text-[11px] text-slate-500">
                        Arah otomatis dari baseline → target: {autoDirection === 'up' ? 'baik jika angka makin besar' : 'baik jika angka makin kecil'}.
                      </p>
                    )}
                  </>
                )}
              </div>
            ),
          })}

          {/* 5. Bukti & syarat close */}
          {Section({
            n: 5,
            title: 'Bukti & syarat close',
            children: (
              <>
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="issue-evidence" className="font-semibold text-slate-700">
                      Bukti awal &amp; kondisi masalah (tanpa data pribadi nasabah) *
                    </label>
                    {linked && live && (
                      <button type="button" onClick={pasteEvidence} className="rounded-md border border-teal-300 bg-white px-2 py-0.5 text-[11px] font-bold text-teal-800 hover:bg-teal-50">
                        Tempel kondisi dari sistem
                      </button>
                    )}
                  </div>
                  <textarea id="issue-evidence" rows={3} value={form.evidence} onChange={(e) => setField('evidence', e.target.value)} placeholder="Angka kondisi saat ini dan dampaknya ke operasional…" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="issue-close-criteria" className="font-semibold text-slate-700">
                      Syarat close yang harus dibuktikan *
                    </label>
                    {linked && hasNumber(String(form.target ?? '').trim()) && (
                      <button type="button" onClick={suggestClose} className="rounded-md border border-teal-300 bg-white px-2 py-0.5 text-[11px] font-bold text-teal-800 hover:bg-teal-50">
                        Usulkan dari target
                      </button>
                    )}
                  </div>
                  <textarea id="issue-close-criteria" rows={2} value={form.closeCriteria} onChange={(e) => setField('closeCriteria', e.target.value)} placeholder="Contoh: %RR Branch MEDAN ≥ 28,30% di data sistem dan dikonfirmasi SPV." className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
                </div>
              </>
            ),
          })}

          {/* 6. Pelaksana, tenggat, ritme */}
          {Section({
            n: 6,
            title: 'Pelaksana, tenggat & ritme evaluasi',
            children: (
              <>
                <label className="block font-semibold text-slate-700">
                  Pelaksana issue *
                  <select value={form.owner} onChange={(e) => setField('owner', e.target.value)} className={inputCls}>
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
                    Hanya bawahan langsung {assigner?.name || 'pembuat issue'}. Pemeriksa close: <strong className="text-slate-700">{reviewerName}</strong> (otomatis, pembuat issue).
                  </span>
                </label>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                  <label className="block font-semibold text-slate-700">
                    Tenggat issue *
                    <input type="date" value={form.due} min={existingIssue ? undefined : today} onChange={(e) => setDue(e.target.value)} className={inputCls} />
                  </label>
                    <span className="mt-1 flex flex-wrap gap-1">
                      {dueOptions.map((o) => (
                        <button
                          key={o.label}
                          type="button"
                          onClick={() => setDue(o.value)}
                          className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${form.due === o.value ? 'border-teal-500 bg-teal-50 text-teal-800' : 'border-slate-300 text-slate-600 hover:bg-slate-100'}`}
                        >
                          {o.label}
                        </button>
                      ))}
                    </span>
                  </div>
                  <label className="block font-semibold text-slate-700">
                    Ritme evaluasi *
                    <select
                      value={form.cadence}
                      onChange={(e) => {
                        const cad = Number(e.target.value);
                        setForm((prev) => {
                          const next = existingIssue ? prev.nextReview : shiftDay(today, cad);
                          return { ...prev, cadence: cad, nextReview: next > prev.due ? prev.due : next };
                        });
                      }}
                      className={inputCls}
                    >
                      {Object.entries(CADENCE_OPTIONS).map(([k, cfg]) => (
                        <option key={k} value={k}>
                          {cfg.label} ({k} hari)
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block font-semibold text-slate-700">
                    Evaluasi berikutnya *
                    <input type="date" value={form.nextReview} max={form.due} onChange={(e) => setField('nextReview', e.target.value)} className={inputCls} />
                  </label>
                </div>
              </>
            ),
          })}

          {/* 7. Prioritas */}
          {Section({
            n: 7,
            title: 'Prioritas',
            hint: prioReady ? undefined : 'isi dampak & urgensi',
            children: (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-start">
                  {scoreSelect('impact')}
                  {scoreSelect('urgency')}
                  <div className="pt-5">
                    <span className="rounded-md bg-slate-900 px-2.5 py-1 text-xs font-bold text-white">{prioReady ? previewPrio : '—'}</span>
                  </div>
                </div>
                <details className="rounded-lg border border-slate-200 px-3 py-2" open={Boolean(form.readiness || form.effort)}>
                  <summary className="cursor-pointer font-semibold text-slate-600">Penilaian tambahan (opsional): kesiapan & beban usaha</summary>
                  <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {scoreSelect('readiness', { optional: true })}
                    {scoreSelect('effort', { optional: true })}
                  </div>
                </details>
              </div>
            ),
          })}

          {existingIssue && (
            <label className="block rounded-lg border border-amber-200 bg-amber-50 p-3 font-semibold text-amber-900">
              Alasan perubahan issue / revisi target (dicatat di riwayat audit) *
              <input
                type="text"
                value={form.reason}
                onChange={(e) => setField('reason', e.target.value)}
                placeholder="Jelaskan alasan revisi target, tenggat, atau PIC..."
                className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-slate-900"
              />
            </label>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          {existingIssue && onDelete && existingIssue.status !== 'closed' && ['Admin', 'OM'].includes(actor.role) && (
            <div className="mr-auto flex min-w-0 flex-1">
              <DeleteWithReason label="Hapus issue" onDelete={(reason) => onDelete(existingIssue.id, reason)} />
            </div>
          )}
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
            Batal
          </button>
          <button type="submit" disabled={saving} className="rounded-lg bg-teal-600 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60">
            {saving ? 'Menyimpan…' : existingIssue ? 'Simpan Perubahan Issue' : 'Simpan & Petakan Issue'}
          </button>
        </div>
      </form>
      <SaveNotice notice={notice} onClose={() => setNotice(null)} onConfirm={save} />
    </ConfirmationModal>
  );
}
