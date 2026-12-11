import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import ConfirmationModal from '@/components/ui/Modal';
import DeleteWithReason from '@/components/ui/DeleteWithReason';
import {
  ACTION_STATUS,
  EFFORT_LEVELS,
  IMPACT_LEVELS,
  classifyActionQuadrant,
  localDay,
  uid,
  validDay,
  canManageIssue,
} from '@/lib/domain/opsEngine';

export default function ActionModal({ state, issue, actor, existingAction = null, onClose, onSave, onDelete }) {
  const activeOpsUsers = state.users.filter((u) => u.isActive !== false && u.role !== 'Admin');
  const defaultPic = actor.role === 'Admin' ? issue.owner || activeOpsUsers[0]?.id || actor.id : actor.id;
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
          due: issue.due,
          status: 'todo',
          impactLevel: '',
          effortLevel: '',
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
  const [saving, setSaving] = useState(false);

  const setField = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));

  const quad = classifyActionQuadrant(form);
  const today = localDay();
  const isBlocked = form.status === 'blocked';
  const dueChanged = Boolean(existingAction) && form.due !== existingAction.due;
  const pastIssueDue = validDay(form.due) && validDay(issue.due) && form.due > issue.due;
  const statusOptions = Object.entries(ACTION_STATUS).filter(([k]) => existingAction || k !== 'done');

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

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (!form.title.trim()) throw new Error('Judul action wajib diisi.');
      if (!validDay(form.due)) throw new Error('Tanggal tenggat action tidak valid.');
      if (!existingAction && form.due < today) throw new Error('Tenggat action baru tidak boleh sebelum hari ini.');
      if (!form.nextStep.trim()) throw new Error('Langkah berikutnya wajib diisi agar PIC memiliki arah jelas.');

      const cleanedChecks = form.checklist
        .map((c) => ({ ...c, text: c.text.trim() }))
        .filter((c) => c.text.length > 0);

      if (!form.impactLevel || !form.effortLevel) {
        throw new Error('Pilih estimasi dampak dan tingkat usaha agar action masuk kuadran yang tepat.');
      }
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

      setSaving(true);
      await onSave({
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
      setSaving(false);
      setError(err.message);
    }
  };

  return (
    <ConfirmationModal
      title={existingAction ? `Edit Action (${existingAction.id})` : `Tambah Action Improvement untuk ${issue.id}`}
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
              maxLength={200}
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
                disabled={Boolean(existingAction) && !canManageIssue(issue, actor)}
                title={existingAction && !canManageIssue(issue, actor) ? 'Hanya pemilik issue atau manajer yang dapat memindahkan PIC' : undefined}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                {state.users
                  .filter((u) => (u.isActive !== false && u.role !== 'Admin') || u.id === form.pic)
                  .map((u) => (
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
                min={existingAction ? undefined : today}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                required
              />
              {pastIssueDue && (
                <span className="mt-1 block text-[11px] font-normal text-amber-700">
                  Melewati tenggat issue ({issue.due}). Pertimbangkan merevisi tenggat issue.
                </span>
              )}
              {dueChanged && existingAction.extension && (
                <span className="mt-1 block text-[11px] font-normal text-amber-700">
                  Mengubah tenggat akan membatalkan permintaan perpanjangan yang sedang berjalan.
                </span>
              )}
            </label>

            <label className="block font-semibold text-slate-700">
              Status Eksekusi *
              <select
                value={form.status}
                onChange={(e) => setField('status', e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                {statusOptions.map(([k, v]) => (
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
                  <option value="" disabled>
                    Pilih dampak…
                  </option>
                  {Object.entries(IMPACT_LEVELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <span className="mt-1 block text-[11px] font-normal text-slate-500">
                  Seberapa besar action ini menggerakkan angka indikator issue.
                </span>
              </label>

              <label className="block font-semibold text-slate-700">
                Tingkat Usaha / Kompleksitas
                <select
                  value={form.effortLevel}
                  onChange={(e) => setField('effortLevel', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  <option value="" disabled>
                    Pilih usaha…
                  </option>
                  {Object.entries(EFFORT_LEVELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <span className="mt-1 block text-[11px] font-normal text-slate-500">
                  Waktu, biaya, dan koordinasi lintas tim yang dibutuhkan.
                </span>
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
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (idx === form.checklist.length - 1 && item.text.trim()) addCheckRow();
                      }
                    }}
                    maxLength={200}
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
              maxLength={300}
              placeholder="Apa tindakan konkret berikutnya yang akan dilakukan PIC?"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              required
            />
          </label>

          <label className="block font-semibold text-slate-700">
            Kendala / Blocker {isBlocked ? '*' : '(wajib diisi jika status Terhambat)'}
            <input
              required={isBlocked}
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

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          {existingAction && onDelete && canManageIssue(issue, actor) && (
            <div className="mr-auto flex min-w-0 flex-1">
              <DeleteWithReason label="Hapus action" onDelete={(reason) => onDelete(existingAction.id, reason)} />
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
            {saving ? 'Menyimpan…' : existingAction ? 'Simpan Update Action' : 'Tambahkan Action'}
          </button>
        </div>
      </form>
    </ConfirmationModal>
  );
}
