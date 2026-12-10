import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';

/**
 * Small two-step delete control for form footers: "Hapus" → reason field → confirm.
 * Every deletion needs a reason so it is recorded in the audit log.
 */
export default function DeleteWithReason({ label = 'Hapus', confirmLabel = 'Ya, hapus', onDelete }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50">
        <Trash2 size={13} /> {label}
      </button>
    );
  }

  const confirm = async () => {
    if (!reason.trim()) {
      setError('Tulis alasan penghapusan.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onDelete(reason.trim());
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
      <input
        autoFocus
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Alasan penghapusan (wajib)"
        aria-label="Alasan penghapusan"
        className="h-9 min-w-0 flex-1 rounded-lg border border-rose-300 px-3 text-xs"
      />
      <button type="button" disabled={busy} onClick={confirm} className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60">
        {busy ? 'Menghapus…' : confirmLabel}
      </button>
      <button type="button" onClick={() => { setOpen(false); setError(''); }} className="text-xs font-semibold text-slate-500 hover:underline">
        Batal hapus
      </button>
      {error && <p className="w-full text-[11px] font-semibold text-rose-700">{error}</p>}
    </div>
  );
}
