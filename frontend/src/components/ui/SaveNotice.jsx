import React from 'react';
import Modal from '@/components/ui/Modal';

/**
 * Dialog peringatan saat menyimpan form.
 * notice = { kind: 'error' | 'confirm', title, items: string[] }
 * - error: ada isian yang wajib dibetulkan → satu tombol "Perbaiki".
 * - confirm: hal yang patut dicek ulang, boleh tetap disimpan → "Kembali" / confirmLabel.
 */
export default function SaveNotice({ notice, confirmLabel = 'Tetap Simpan', onClose, onConfirm }) {
  if (!notice) return null;
  const isError = notice.kind === 'error';
  return (
    <Modal title={notice.title} onClose={onClose} maxWidth="max-w-md">
      <div className="p-6 text-xs leading-relaxed text-slate-700">
        {!isError && <p className="mb-2">Mohon cek dulu:</p>}
        <ul role={isError ? 'alert' : undefined} className={`list-disc space-y-1 pl-5 ${isError ? 'text-rose-800' : 'text-amber-900'}`}>
          {notice.items.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
        {isError ? (
          <button type="button" onClick={onClose} className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700">
            Perbaiki
          </button>
        ) : (
          <>
            <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100">
              Kembali
            </button>
            <button type="button" onClick={onConfirm} className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700">
              {confirmLabel}
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}
