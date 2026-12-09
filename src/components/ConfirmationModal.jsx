'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

// All modal content shares one stack, so only the top dialog handles Escape/Tab.
const stack = [];
const backgrounds = new Map();
let originalOverflow = '';

function updateLayers() {
  if (!stack.length) {
    for (const [element, original] of backgrounds) {
      element.inert = original.inert;
      if (original.hidden == null) element.removeAttribute('aria-hidden');
      else element.setAttribute('aria-hidden', original.hidden);
    }
    backgrounds.clear();
    document.body.style.overflow = originalOverflow;
    return;
  }
  for (const element of document.body.children) {
    if (element.hasAttribute('data-confirmation-modal') || ['SCRIPT', 'STYLE', 'LINK'].includes(element.tagName)) continue;
    if (!backgrounds.has(element)) backgrounds.set(element, { inert: Boolean(element.inert), hidden: element.getAttribute('aria-hidden') });
    element.inert = true;
    element.setAttribute('aria-hidden', 'true');
  }
  stack.forEach((entry, index) => {
    entry.element.style.zIndex = String(50 + index * 10);
    entry.element.inert = index !== stack.length - 1;
    if (index === stack.length - 1) entry.element.removeAttribute('aria-hidden');
    else entry.element.setAttribute('aria-hidden', 'true');
  });
}

function focusableElements(root) {
  return Array.from(root.querySelectorAll('button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])'))
    .filter((element) => {
      for (let current = element; current && current !== root; current = current.parentElement) {
        const style = window.getComputedStyle(current);
        if (current.hidden || current.inert || style.display === 'none' || style.visibility === 'hidden') return false;
      }
      return true;
    });
}

/** Reusable modal for details, grouped lists, forms, reports, or confirmation actions. */
export default function ConfirmationModal({ title, subtitle, children, footer, onClose, maxWidth = 'max-w-2xl', id, closeOnBackdrop = false }) {
  const modalId = useId();
  const dialogRef = useRef(null);
  const closeRef = useRef(onClose);
  const [mounted, setMounted] = useState(false);
  closeRef.current = onClose;
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!mounted) return undefined;
    const element = dialogRef.current;
    const previous = document.activeElement;
    if (!stack.length) originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const entry = { id: modalId, element };
    stack.push(entry);
    updateLayers();
    (focusableElements(element)[0] || element).focus({ preventScroll: true });
    const onKeyDown = (event) => {
      if (stack.at(-1) !== entry) return;
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeRef.current(); }
      if (event.key !== 'Tab') return;
      const items = focusableElements(element);
      const first = items[0];
      const last = items.at(-1);
      if (!first) { event.preventDefault(); element.focus({ preventScroll: true }); }
      else if (event.shiftKey && (document.activeElement === first || !element.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !element.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      const wasTop = stack.at(-1) === entry;
      const index = stack.indexOf(entry);
      if (index !== -1) stack.splice(index, 1);
      document.removeEventListener('keydown', onKeyDown);
      updateLayers();
      if (wasTop) {
        const top = stack.at(-1)?.element;
        if (previous?.isConnected && (!top || top.contains(previous))) previous.focus({ preventScroll: true });
        else if (top) (focusableElements(top)[0] || top).focus({ preventScroll: true });
      }
    };
  }, [mounted, modalId]);

  const content = (
    <div
      data-confirmation-modal=""
      id={id}
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      aria-labelledby={`${modalId}-title`}
      aria-describedby={subtitle ? `${modalId}-subtitle` : undefined}
      tabIndex={-1}
      onClick={(event) => { if (closeOnBackdrop && event.target === event.currentTarget && stack.at(-1)?.id === modalId) closeRef.current(); }}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/60 p-3 backdrop-blur-[2px] sm:p-4"
    >
      <div className={`w-full ${maxWidth} overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl`}>
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
          <div>
            <h2 id={`${modalId}-title`} className="text-lg font-bold text-slate-900">{title}</h2>
            {subtitle && <p id={`${modalId}-subtitle`} className="mt-1 text-xs text-slate-500">{subtitle}</p>}
          </div>
          <button type="button" onClick={() => closeRef.current()} aria-label="Tutup dialog" className="shrink-0 rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"><X size={20} /></button>
        </div>
        {children}
        {footer && <div className="sticky bottom-0 border-t border-slate-200 bg-white px-4 py-3 sm:px-6">{footer}</div>}
      </div>
    </div>
  );
  // Inline fallback keeps server rendering deterministic; live dialogs use a portal.
  return mounted ? createPortal(content, document.body) : content;
}
