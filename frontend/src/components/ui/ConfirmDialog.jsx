import React, { useState } from 'react';
import Modal from '@/components/ui/Modal';

/** Yes/no confirmation. `onConfirm` may be async; errors are shown inside the dialog. */
export default function ConfirmModal({ title, message, confirmLabel = 'Ya, Lanjutkan', danger = false, onClose, onConfirm }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const confirm = async () => {
    setBusy(true);
    setError('');
    try {
      await onConfirm();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Modal title={title} onClose={onClose} maxWidth="max-w-md">
      <div className="space-y-3 p-6 text-xs leading-relaxed text-slate-700">
        <p>{message}</p>
        {error && <p role="alert" className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 font-semibold text-rose-800">{error}</p>}
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
        <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700">
          Batal
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={confirm}
          className={`rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 ${danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-teal-600 hover:bg-teal-700'}`}
        >
          {busy ? 'Memproses…' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
