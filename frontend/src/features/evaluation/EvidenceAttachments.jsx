import React, { useRef, useState } from 'react';
import { FileText, ImageIcon, Paperclip, Trash2, Upload } from 'lucide-react';
import { EVIDENCE_ACCEPT, formatBytes, isImageAttachment, validateEvidenceFile } from '@/lib/domain/attachments';
import { findUser, formatDateTimeID } from '@/lib/domain/opsEngine';

/**
 * Evidence files of one evaluation: photo thumbnails and document chips that open in a new tab,
 * plus "Tambah lampiran" and delete (when allowed).
 */
export default function EvidenceAttachments({ attachments, users, canAdd, canDeleteItem, onUpload, onDelete }) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmId, setConfirmId] = useState(null);

  // Late evidence is only offered while the evaluation has none; once files exist they are shown read-only.
  const showAdd = canAdd && attachments.length === 0;
  if (!attachments.length && !showAdd) return null;

  const handlePick = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    const problems = files.map(validateEvidenceFile).filter(Boolean);
    if (problems.length) {
      setError(problems.join(' '));
      return;
    }
    setError('');
    setBusy(true);
    try {
      await onUpload(files);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (att) => {
    setBusy(true);
    try {
      await onDelete(att.id);
    } finally {
      setBusy(false);
      setConfirmId(null);
    }
  };

  return (
    <div className="mt-2.5 space-y-2">
      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="Lampiran bukti">
          {attachments.map((att) => {
            const uploader = findUser(users, att.uploadedBy);
            const deletable = canDeleteItem(att);
            return (
              <div key={att.id} className="group relative">
                <a
                  href={att.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`${att.fileName} · ${formatBytes(att.size)} · diunggah ${uploader.name}, ${formatDateTimeID(att.uploadedAt)}`}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-1.5 pr-3 text-[11px] font-semibold text-slate-700 hover:border-teal-400 hover:text-teal-800"
                >
                  {isImageAttachment(att) ? (
                    <img src={att.url} alt={att.fileName} loading="lazy" className="h-10 w-10 rounded object-cover bg-slate-100" />
                  ) : (
                    <span className="flex h-10 w-10 items-center justify-center rounded bg-slate-100 text-slate-500">
                      <FileText className="h-5 w-5" />
                    </span>
                  )}
                  <span className="max-w-[11rem]">
                    <span className="block truncate">{att.fileName}</span>
                    <span className="block font-normal text-slate-500">{formatBytes(att.size)}</span>
                  </span>
                </a>
                {deletable && confirmId !== att.id && (
                  <button
                    type="button"
                    onClick={() => setConfirmId(att.id)}
                    disabled={busy}
                    aria-label={`Hapus lampiran ${att.fileName}`}
                    className="absolute -right-1.5 -top-1.5 rounded-full border border-slate-200 bg-white p-1 text-slate-400 shadow-sm hover:text-rose-600"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
                {confirmId === att.id && (
                  <div className="absolute left-0 top-full z-10 mt-1 flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white p-1.5 text-[11px] shadow-md">
                    <span className="font-semibold text-rose-800">Hapus?</span>
                    <button type="button" disabled={busy} onClick={() => handleDelete(att)} className="rounded bg-rose-600 px-2 py-0.5 font-bold text-white">
                      Ya
                    </button>
                    <button type="button" onClick={() => setConfirmId(null)} className="rounded border border-slate-300 px-2 py-0.5 font-semibold text-slate-600">
                      Batal
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showAdd && (
        <div>
          <input ref={inputRef} type="file" multiple accept={EVIDENCE_ACCEPT} className="hidden" onChange={handlePick} />
          <button
            type="button"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-teal-800 hover:underline disabled:opacity-60"
          >
            {busy ? <Upload className="h-3.5 w-3.5 animate-pulse" /> : <Paperclip className="h-3.5 w-3.5" />}
            {busy ? 'Memproses…' : 'Tambah bukti susulan'}
          </button>
        </div>
      )}
      {error && <p className="text-[11px] font-semibold text-rose-700">{error}</p>}
    </div>
  );
}

/** Small picker used inside the evaluation form before the evaluation exists. */
export function EvidenceFilePicker({ files, onChange, disabled, hint }) {
  const inputRef = useRef(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const expanded = open || files.length > 0;

  const addFiles = (picked) => {
    const problems = picked.map(validateEvidenceFile).filter(Boolean);
    setError(problems.join(' '));
    const valid = picked.filter((f) => !validateEvidenceFile(f));
    const merged = [...files];
    for (const f of valid) {
      if (!merged.some((m) => m.name === f.name && m.size === f.size)) merged.push(f);
    }
    if (merged.length > 10) {
      setError('Maksimal 10 lampiran per evaluasi.');
      onChange(merged.slice(0, 10));
      return;
    }
    onChange(merged);
  };

  if (!expanded) {
    return (
      <div>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={EVIDENCE_ACCEPT}
          className="hidden"
          data-testid="evidence-input"
          onChange={(e) => {
            addFiles(Array.from(e.target.files || []));
            e.target.value = '';
          }}
        />
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:underline"
        >
          <Paperclip className="h-3.5 w-3.5" /> Lampirkan foto / dokumen bukti
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <p className="font-semibold text-slate-700">Lampiran Bukti (opsional)</p>
      {hint && <p className="font-normal text-slate-500">{hint}</p>}
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={EVIDENCE_ACCEPT}
        className="hidden"
        data-testid="evidence-input"
        onChange={(e) => {
          addFiles(Array.from(e.target.files || []));
          e.target.value = '';
        }}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-teal-500 hover:text-teal-800"
      >
        <Paperclip className="h-3.5 w-3.5" /> Pilih foto / dokumen
      </button>
      {files.length > 0 && (
        <ul className="space-y-1">
          {files.map((f) => (
            <li key={`${f.name}-${f.size}`} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
              <span className="flex min-w-0 items-center gap-1.5">
                {/^image\//.test(f.type) ? <ImageIcon className="h-3.5 w-3.5 shrink-0 text-teal-600" /> : <FileText className="h-3.5 w-3.5 shrink-0 text-slate-500" />}
                <span className="truncate">{f.name}</span>
                <span className="shrink-0 text-slate-500">{formatBytes(f.size)}</span>
              </span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChange(files.filter((x) => x !== f))}
                aria-label={`Batal lampirkan ${f.name}`}
                className="text-slate-400 hover:text-rose-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="text-[11px] font-semibold text-rose-700">{error}</p>}
    </div>
  );
}
