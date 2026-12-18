import React, { useState } from 'react';
import { Lightbulb, Plus, Trash2 } from 'lucide-react';
import ConfirmationModal from '@/components/ui/Modal';
import DeleteWithReason from '@/components/ui/DeleteWithReason';
import SaveNotice from '@/components/ui/SaveNotice';
import { ACTION_STATUS, EFFORT_LEVELS, IMPACT_LEVELS, classifyActionQuadrant, localDay, uid, validDay, canManageIssue } from '@/lib/domain/opsEngine';
import { actionDueOptions, actionTemplates, issueGap, picGroups } from '@/lib/domain/actionForm';

const inputCls = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2';

// Pegangan penilaian supaya dua orang menilai action yang sama dengan hasil yang sama.
const IMPACT_HELP = {
  high: 'Langsung menggerakkan angka KPI issue',
  medium: 'Membantu, tapi efeknya tidak langsung',
  low: 'Pendukung / persiapan',
};
const EFFORT_HELP = {
  low: 'Tim sendiri, selesai ≤ 3 hari',
  medium: '1–2 minggu atau butuh bantuan tim lain',
  high: 'Lintas fungsi, butuh approval / anggaran',
};

const blankChecklist = () => [
  { id: uid('CHK'), text: '', done: false },
  { id: uid('CHK'), text: '', done: false },
];

function Choice({ label, options, help, value, onChange }) {
  return (
    <fieldset>
      <legend className="font-semibold text-slate-700">{label} *</legend>
      <div className="mt-1 grid grid-cols-3 gap-1.5">
        {Object.entries(options).map(([k, v]) => (
          <button
            key={k}
            type="button"
            aria-pressed={value === k}
            onClick={() => onChange(k)}
            className={`rounded-lg border px-2 py-1.5 text-left transition ${
              value === k ? 'border-teal-600 bg-teal-50 ring-1 ring-teal-600' : 'border-slate-300 bg-white hover:bg-slate-50'
            }`}
          >
            <span className="block text-[11px] font-bold text-slate-800">{v.label.replace(/^(Dampak|Usaha) /, '').replace(/ \(.*\)$/, '')}</span>
            <span className="block text-[10px] leading-snug text-slate-500">{help[k]}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export default function ActionModal({ state, issue, actor, existingAction = null, kpi = null, onClose, onSave, onDelete }) {
  const { team } = picGroups(state.users, issue);
  const defaultPic = team[0]?.id || '';
  const [form, setForm] = useState(() =>
    existingAction
      ? {
          title: existingAction.title,
          pic: existingAction.pic,
          due: existingAction.due,
          status: existingAction.status,
          impactLevel: existingAction.impactLevel || '',
          effortLevel: existingAction.effortLevel || '',
          expectedImpact: existingAction.expectedImpact || '',
          blocker: existingAction.blocker || '',
          nextStep: existingAction.nextStep || '',
          checklist: existingAction.checklist.map((c) => ({ ...c })),
          reason: '',
        }
      : {
          title: '',
          pic: defaultPic,
          due: issue.nextReview && issue.nextReview >= localDay() ? issue.nextReview : issue.due,
          status: 'todo',
          impactLevel: '',
          effortLevel: '',
          expectedImpact: '',
          blocker: '',
          nextStep: '',
          checklist: blankChecklist(),
          reason: '',
        }
  );
  // 'error' = isian wajib dibetulkan, 'confirm' = peringatan yang boleh tetap disimpan.
  const [notice, setNotice] = useState(null);
  const [saving, setSaving] = useState(false);

  const setField = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));

  const quad = classifyActionQuadrant(form);
  const today = localDay();
  const isBlocked = form.status === 'blocked';
  const dueChanged = Boolean(existingAction) && form.due !== existingAction.due;
  const pastIssueDue = validDay(form.due) && validDay(issue.due) && form.due > issue.due;
  const gap = issueGap(issue, kpi);
  const templates = existingAction ? [] : actionTemplates(issue.rootCause);
  const dueOptions = actionDueOptions(today, issue);
  const autoNextStep = form.checklist.find((c) => !c.done && c.text.trim())?.text.trim() || '';
  // A PIC already outside the groups (legacy or inactive) stays selectable.
  const picKnown = team.some((u) => u.id === form.pic);
  const legacyPic = !picKnown ? state.users.find((u) => u.id === form.pic) : null;

  const applyTemplate = (tpl) =>
    setForm((prev) => ({
      ...prev,
      title: tpl.title,
      impactLevel: tpl.impactLevel,
      effortLevel: tpl.effortLevel,
      checklist: tpl.checklist.map((text) => ({ id: uid('CHK'), text, done: false })),
    }));

  const updateCheckItem = (idx, patch) =>
    setForm((prev) => ({ ...prev, checklist: prev.checklist.map((item, i) => (i === idx ? { ...item, ...patch } : item)) }));
  const addCheckRow = () => setForm((prev) => ({ ...prev, checklist: [...prev.checklist, { id: uid('CHK'), text: '', done: false }] }));
  const removeCheckRow = (idx) => setForm((prev) => ({ ...prev, checklist: prev.checklist.filter((_, i) => i !== idx) }));

  const cleanedChecks = form.checklist.map((c) => ({ ...c, text: c.text.trim() })).filter((c) => c.text.length > 0);

  // Semua isian yang wajib dibetulkan, ditampilkan sekaligus.
  const blockingProblems = () => {
    const problems = [];
    if (!form.title.trim()) problems.push('Isi apa yang akan dikerjakan (judul action), atau klik salah satu ide action.');
    if (!form.pic) problems.push('Pilih PIC action.');
    if (!validDay(form.due)) problems.push('Tanggal tenggat action tidak valid.');
    else if (!existingAction && form.due < today) problems.push('Tenggat action baru tidak boleh sebelum hari ini.');
    if (!form.impactLevel || !form.effortLevel) problems.push('Pilih dampak dan usaha agar action masuk prioritas yang tepat.');
    if (cleanedChecks.length === 0) problems.push('Tambahkan minimal 1 langkah checklist untuk PIC.');
    else if (new Set(cleanedChecks.map((c) => c.text.toLowerCase())).size !== cleanedChecks.length) problems.push('Langkah checklist tidak boleh kembar dalam satu action.');
    if (isBlocked && !form.blocker.trim()) problems.push('Tulis kendalanya jika status action Terhambat.');
    if (form.status === 'done' && cleanedChecks.some((c) => !c.done)) problems.push('Seluruh checklist harus dicentang sebelum menandai action Selesai.');
    if (existingAction && !form.reason.trim()) problems.push('Isi ringkasan update supaya terekam di riwayat.');
    return problems;
  };

  // Hal yang patut dicek ulang, tapi pengguna boleh tetap menyimpan.
  const softWarnings = () => {
    const warnings = [];
    const title = form.title.trim().toLowerCase();
    const twin = state.actions.find((a) => a.issue === issue.id && a.id !== existingAction?.id && a.status !== 'done' && a.title.trim().toLowerCase() === title);
    if (twin) warnings.push(`Sudah ada action berjalan dengan judul yang sama (${twin.id}).`);
    if (pastIssueDue) warnings.push(`Tenggat action (${form.due}) melewati tenggat issue (${issue.due}).`);
    if (dueChanged && existingAction.extension) warnings.push('Mengubah tenggat membatalkan permintaan perpanjangan yang sedang berjalan.');
    if (!existingAction || form.pic !== existingAction.pic) {
      const load = state.actions.filter((a) => a.pic === form.pic && a.status !== 'done' && a.id !== existingAction?.id).length;
      if (load >= 5) warnings.push(`${state.users.find((u) => u.id === form.pic)?.name || 'PIC ini'} sedang memegang ${load} action yang belum selesai.`);
    }
    if (quad.label === 'Tinjau Ulang') warnings.push('Dampak rendah tapi usaha tinggi, action ini masuk "Tinjau Ulang". Pastikan memang perlu dikerjakan.');
    if (existingAction && form.status === 'done' && existingAction.status !== 'done') warnings.push('Action akan ditandai Selesai.');
    return warnings;
  };

  const save = async () => {
    setNotice(null);
    setSaving(true);
    try {
      await onSave({
        title: form.title.trim(),
        pic: form.pic,
        due: form.due,
        status: form.status,
        impactLevel: form.impactLevel,
        effortLevel: form.effortLevel,
        expectedImpact: form.expectedImpact.trim(),
        blocker: isBlocked ? form.blocker.trim() : '',
        nextStep: form.nextStep.trim(),
        checklist: cleanedChecks,
        reason: existingAction ? form.reason.trim() : '',
      });
    } catch (err) {
      setSaving(false);
      setNotice({ kind: 'error', title: 'Action gagal disimpan', items: [err.message] });
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const problems = blockingProblems();
    if (problems.length) {
      setNotice({ kind: 'error', title: existingAction ? 'Update belum bisa disimpan' : 'Action belum bisa ditambahkan', items: problems });
      return;
    }
    const warnings = softWarnings();
    if (warnings.length) {
      setNotice({ kind: 'confirm', title: 'Periksa sebelum menyimpan', items: warnings });
      return;
    }
    save();
  };

  const picOption = (u) => (
    <option key={u.id} value={u.id}>
      {u.name} — {u.title || u.role}
    </option>
  );

  return (
    <ConfirmationModal
      title={existingAction ? `Ubah Action (${existingAction.id})` : `Tambah Action untuk ${issue.id}`}
      subtitle={issue.title}
      onClose={onClose}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} noValidate>
        <div className="p-6 space-y-4 max-h-[72vh] overflow-y-auto text-xs">
          {gap && (
            <p className={`rounded-lg px-3 py-2 font-semibold ${gap.met ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>{gap.text}</p>
          )}

          {templates.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
              <p className="flex items-center gap-1.5 font-bold text-amber-900">
                <Lightbulb className="h-3.5 w-3.5" /> Ide action untuk akar masalah "{issue.rootCause}"
              </p>
              <p className="mt-0.5 text-[11px] text-amber-900/80">Klik salah satu untuk mengisi judul, penilaian & checklist, lalu sesuaikan.</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {templates.map((tpl) => (
                  <button
                    key={tpl.title}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                      form.title === tpl.title ? 'border-teal-600 bg-teal-600 text-white' : 'border-amber-300 bg-white text-slate-700 hover:bg-amber-100'
                    }`}
                  >
                    {tpl.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          <label className="block font-semibold text-slate-700">
            Apa yang akan dikerjakan *
            <input
              type="text"
              value={form.title}
              maxLength={200}
              onChange={(e) => setField('title', e.target.value)}
              placeholder="Contoh: Caring ulang akun yang belum punya hasil caring"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>

          <div className={`grid grid-cols-1 gap-3 ${existingAction ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
            <label className="block font-semibold text-slate-700">
              PIC *
              <select
                value={form.pic}
                onChange={(e) => setField('pic', e.target.value)}
                disabled={Boolean(existingAction) && !canManageIssue(issue, actor)}
                title={existingAction && !canManageIssue(issue, actor) ? 'Hanya pemilik issue atau manajer yang dapat memindahkan PIC' : undefined}
                className={inputCls}
              >
                {legacyPic && picOption(legacyPic)}
                {team.map(picOption)}
              </select>
              <span className="mt-1 block text-[11px] font-normal text-slate-500">
                {team.length > 1 ? `Pelaksana issue atau bawahan langsungnya.` : 'Pelaksana issue ini tidak punya bawahan, jadi action dikerjakan sendiri.'}
              </span>
            </label>

            <div>
              <label className="block font-semibold text-slate-700">
                Tenggat *
                <input type="date" value={form.due} onChange={(e) => setField('due', e.target.value)} min={existingAction ? undefined : today} className={inputCls} />
              </label>
              <span className="mt-1 flex flex-wrap gap-1">
                {dueOptions.map((o) => (
                  <button
                    key={o.label}
                    type="button"
                    onClick={() => setField('due', o.value)}
                    title={o.value}
                    className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                      form.due === o.value ? 'border-teal-500 bg-teal-50 text-teal-800' : 'border-slate-300 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </span>
              {pastIssueDue && <span className="mt-1 block text-[11px] text-amber-700">Melewati tenggat issue ({issue.due}).</span>}
              {dueChanged && existingAction.extension && (
                <span className="mt-1 block text-[11px] text-amber-700">Mengubah tenggat membatalkan permintaan perpanjangan yang berjalan.</span>
              )}
            </div>

            {existingAction && (
              <label className="block font-semibold text-slate-700">
                Status *
                <select value={form.status} onChange={(e) => setField('status', e.target.value)} className={inputCls}>
                  {Object.entries(ACTION_STATUS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {isBlocked && (
            <label className="block font-semibold text-rose-800">
              Kendala *
              <input
                type="text"
                value={form.blocker}
                onChange={(e) => setField('blocker', e.target.value)}
                placeholder="Apa yang menghambat dan butuh bantuan siapa?"
                className="mt-1 w-full rounded-lg border border-rose-300 bg-white px-3 py-2 text-slate-900"
              />
            </label>
          )}

          <div className="space-y-3 rounded-xl border border-slate-200 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-800">Prioritas action</span>
              <span className={`rounded-md border px-2.5 py-0.5 text-xs font-bold ${quad.badge}`}>{quad.label}</span>
            </div>
            <Choice label="Dampak" options={IMPACT_LEVELS} help={IMPACT_HELP} value={form.impactLevel} onChange={(v) => setField('impactLevel', v)} />
            <Choice label="Usaha" options={EFFORT_LEVELS} help={EFFORT_HELP} value={form.effortLevel} onChange={(v) => setField('effortLevel', v)} />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-800">Langkah checklist PIC *</span>
              <button
                type="button"
                onClick={addCheckRow}
                className="inline-flex items-center gap-1 rounded-md border border-teal-600 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-100"
              >
                <Plus className="h-3 w-3" /> Tambah langkah
              </button>
            </div>
            {form.checklist.map((item, idx) => (
              <div key={item.id} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={item.done}
                  onChange={(e) => updateCheckItem(idx, { done: e.target.checked })}
                  className="h-4 w-4 accent-teal-600"
                  aria-label={`Langkah ${idx + 1} selesai`}
                />
                <input
                  type="text"
                  value={item.text}
                  aria-label={`Langkah checklist ${idx + 1}`}
                  onChange={(e) => updateCheckItem(idx, { text: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      if (idx === form.checklist.length - 1 && item.text.trim()) addCheckRow();
                    }
                  }}
                  maxLength={200}
                  placeholder={`Langkah ${idx + 1}…`}
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5"
                />
                {form.checklist.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeCheckRow(idx)}
                    className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Hapus langkah"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block font-semibold text-slate-700">
              Perkiraan hasil <span className="font-normal text-slate-400">(opsional)</span>
              <input
                type="text"
                value={form.expectedImpact}
                onChange={(e) => setField('expectedImpact', e.target.value)}
                placeholder={issue.unit === '%' ? 'Misal: +3 pp, atau 1.000 akun di-caring ulang' : 'Misal: 1.000 akun di-caring ulang'}
                className={inputCls}
              />
            </label>
            <label className="block font-semibold text-slate-700">
              Langkah berikutnya <span className="font-normal text-slate-400">(opsional)</span>
              <input
                type="text"
                value={form.nextStep}
                onChange={(e) => setField('nextStep', e.target.value)}
                maxLength={300}
                placeholder={autoNextStep ? `Otomatis: ${autoNextStep}` : 'Otomatis dari langkah checklist pertama'}
                className={inputCls}
              />
            </label>
          </div>

          {existingAction && (
            <label className="block rounded-lg border border-indigo-200 bg-indigo-50 p-3 font-semibold text-indigo-900">
              Ringkasan update (masuk riwayat) *
              <input
                type="text"
                value={form.reason}
                onChange={(e) => setField('reason', e.target.value)}
                placeholder="Contoh: 600 akun sudah di-caring ulang, sisa 1.400"
                className="mt-1 w-full rounded-lg border border-indigo-300 bg-white px-3 py-2 text-slate-900"
              />
            </label>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          {existingAction && onDelete && canManageIssue(issue, actor) && (
            <div className="mr-auto flex min-w-0 flex-1">
              <DeleteWithReason label="Hapus action" onDelete={(reason) => onDelete(existingAction.id, reason)} />
            </div>
          )}
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
            Batal
          </button>
          <button type="submit" disabled={saving} className="rounded-lg bg-teal-600 px-5 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60">
            {saving ? 'Menyimpan…' : existingAction ? 'Simpan Update' : 'Tambahkan Action'}
          </button>
        </div>
      </form>
      <SaveNotice notice={notice} onClose={() => setNotice(null)} onConfirm={save} />
    </ConfirmationModal>
  );
}
