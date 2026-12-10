import React, { useState } from 'react';
import ConfirmationModal from '@/components/ui/Modal';

export default function DecisionModal({ issue, kind, onClose, onConfirm }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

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

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!note.trim()) {
      setError('Catatan keputusan / alasan wajib diisi untuk dokumentasi.');
      return;
    }
    setSaving(true);
    try {
      await onConfirm(note.trim());
    } catch (err) {
      setSaving(false);
      setError(err.message);
    }
  };

  return (
    <ConfirmationModal title={meta.title} subtitle={meta.subtitle} onClose={onClose} maxWidth="max-w-md">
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
          <button type="submit" disabled={saving} className={`rounded-lg px-4 py-2 text-xs font-semibold disabled:opacity-60 ${meta.btnClass}`}>
            {saving ? 'Menyimpan…' : meta.cta}
          </button>
        </div>
      </form>
    </ConfirmationModal>
  );
}
