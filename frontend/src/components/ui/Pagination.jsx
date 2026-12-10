import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export const PAGE_SIZE = 8;

export function paginateRows(rows, requestedPage = 1, requestedSize = PAGE_SIZE) {
  const pageSize = Number.isFinite(requestedSize) && requestedSize > 0 ? Math.max(1, Math.floor(requestedSize)) : PAGE_SIZE;
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const page = Math.min(totalPages, Math.max(1, Math.trunc(requestedPage) || 1));
  const start = (page - 1) * pageSize;
  return { rows: rows.slice(start, start + pageSize), page, totalPages,
    total: rows.length, from: rows.length ? start + 1 : 0, to: Math.min(start + pageSize, rows.length) };
}

export function usePagination(rows, resetKey = '', pageSize = PAGE_SIZE) {
  const [selection, setSelection] = useState({ key: resetKey, page: 1 });
  const result = paginateRows(rows, selection.key === resetKey ? selection.page : 1, pageSize);
  return { ...result, onPageChange: (page) => setSelection({ key: resetKey, page }) };
}

export default function Pagination({ page, totalPages, total, from, to, onPageChange, itemLabel = 'issue', ariaLabel = 'Halaman daftar issue' }) {
  if (!total) return null;
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-xs text-slate-600">
      <p aria-live="polite">Menampilkan <strong>{from}–{to}</strong> dari <strong>{total}</strong> {itemLabel}</p>
      <nav aria-label={ariaLabel} className="flex flex-wrap items-center gap-2 no-print">
        <button type="button" disabled={page === 1} onClick={() => onPageChange(page - 1)} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 font-semibold hover:bg-slate-50">
          <ChevronLeft size={14} /> Sebelumnya
        </button>
        <span className="px-1 font-semibold">Halaman {page} dari {totalPages}</span>
        <button type="button" disabled={page === totalPages} onClick={() => onPageChange(page + 1)} className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 font-semibold hover:bg-slate-50">
          Berikutnya <ChevronRight size={14} />
        </button>
      </nav>
    </div>
  );
}
