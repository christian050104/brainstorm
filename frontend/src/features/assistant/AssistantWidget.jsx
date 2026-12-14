import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, Copy, Maximize2, Minimize2, Trash2, X } from 'lucide-react';

export const ASSISTANT_NAME = 'LAJU';

const SUGGESTIONS = [
  { icon: '🔥', text: 'Issue apa yang paling perlu perhatian hari ini?' },
  { icon: '⏰', text: 'Siapa PIC dengan action terlambat atau terhambat?' },
  { icon: '🎯', text: 'Rangkum issue P1 yang belum close.' },
  { icon: '👥', text: 'Siapa saja yang ada di struktur tim dan atasannya?' },
  { icon: '💬', text: 'Buatkan draf WA pengingat untuk semua PIC yang terlambat.' },
];

/** LAJU's face: a friendly headset-wearing bot drawn in SVG so it needs no image file. */
export function LajuAvatar({ size = 40, ring = false, className = '' }) {
  return (
    <span
      className={`relative inline-grid shrink-0 place-items-center rounded-full ${ring ? 'laju-ring' : ''} ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" width={size} height={size} className="rounded-full">
        <defs>
          <linearGradient id="laju-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ff4d5e" />
            <stop offset="1" stopColor="#b3001b" />
          </linearGradient>
          <linearGradient id="laju-face" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#ffe3e6" />
          </linearGradient>
        </defs>
        <circle cx="32" cy="32" r="32" fill="url(#laju-bg)" />
        <path d="M32 6 L34 12 L40 14 L34 16 L32 22 L30 16 L24 14 L30 12 Z" fill="#fff" opacity=".9" transform="translate(14 -2) scale(.55)" />
        <path d="M12 34 a20 20 0 0 1 40 0" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" />
        <rect x="8.5" y="31" width="7" height="12" rx="3.5" fill="#fff" />
        <rect x="48.5" y="31" width="7" height="12" rx="3.5" fill="#fff" />
        <path d="M52 42 q0 8 -12 9" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="38" cy="51" r="2.4" fill="#fff" />
        <rect x="15" y="22" width="34" height="27" rx="13" fill="url(#laju-face)" />
        <g className="laju-eyes">
          <ellipse cx="26" cy="35" rx="3" ry="4" fill="#1f2937" />
          <ellipse cx="38" cy="35" rx="3" ry="4" fill="#1f2937" />
          <circle cx="27" cy="33.6" r="1" fill="#fff" />
          <circle cx="39" cy="33.6" r="1" fill="#fff" />
        </g>
        <path d="M27 43 q5 4.5 10 0" fill="none" stroke="#e11d48" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="21.5" cy="41" r="2.6" fill="#fb7185" opacity=".35" />
        <circle cx="42.5" cy="41" r="2.6" fill="#fb7185" opacity=".35" />
      </svg>
    </span>
  );
}

const INLINE = /(\*\*[^*\n]+\*\*|\*[^*\n]+\*|`[^`\n]+`|\b(?:ISS|ACT)-[A-Z0-9-]+\b)/g;

/** Inline: **bold**, *bold*, `code`, and known issue IDs as links. Everything else stays plain text. */
function Inline({ text, issueIds, onOpenIssue }) {
  return String(text).split(INLINE).map((part, i) => {
    if (!part) return null;
    if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={i}><Inline text={part.slice(2, -2)} issueIds={issueIds} onOpenIssue={onOpenIssue} /></strong>;
    if (/^\*[^*]+\*$/.test(part)) return <strong key={i}><Inline text={part.slice(1, -1)} issueIds={issueIds} onOpenIssue={onOpenIssue} /></strong>;
    if (/^`[^`]+`$/.test(part)) return <code key={i} className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11px]">{part.slice(1, -1)}</code>;
    if (/^ISS-/.test(part) && issueIds.has(part)) {
      return (
        <button key={i} type="button" onClick={() => onOpenIssue(part)} className="rounded bg-teal-50 px-1 font-mono font-semibold text-teal-700 underline decoration-dotted hover:bg-teal-100">
          {part}
        </button>
      );
    }
    return <React.Fragment key={i}>{part.replace(/\*\*/g, '')}</React.Fragment>;
  });
}

const splitRow = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());

/** Small markdown subset: headings, bullet/numbered lists, tables, paragraphs. */
export function Markdown({ text, issueIds, onOpenIssue }) {
  const lines = String(text).replace(/\r/g, '').split('\n');
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i += 1; continue; }
    if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1] || '')) {
      const head = splitRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { rows.push(splitRow(lines[i])); i += 1; }
      blocks.push({ type: 'table', head, rows });
      continue;
    }
    const heading = line.match(/^#{1,4}\s+(.*)$/);
    if (heading) { blocks.push({ type: 'h', text: heading[1] }); i += 1; continue; }
    if (/^\s*[-*•]\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line);
      const items = [];
      while (i < lines.length && (ordered ? /^\s*\d+[.)]\s+/ : /^\s*[-*•]\s+/).test(lines[i])) {
        items.push(lines[i].replace(ordered ? /^\s*\d+[.)]\s+/ : /^\s*[-*•]\s+/, ''));
        i += 1;
      }
      blocks.push({ type: ordered ? 'ol' : 'ul', items });
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^\s*([-*•]|\d+[.)])\s+/.test(lines[i]) && !/^#{1,4}\s/.test(lines[i]) && !/^\s*\|.*\|\s*$/.test(lines[i])) { para.push(lines[i]); i += 1; }
    if (para.length) blocks.push({ type: 'p', text: para.join(' ') });
    else i += 1;
  }
  const inline = (t) => <Inline text={t} issueIds={issueIds} onOpenIssue={onOpenIssue} />;
  return (
    <div className="space-y-2">
      {blocks.map((b, k) => {
        if (b.type === 'h') return <p key={k} className="font-bold text-slate-900">{inline(b.text)}</p>;
        if (b.type === 'p') return <p key={k}>{inline(b.text)}</p>;
        if (b.type === 'ul') return <ul key={k} className="list-disc space-y-1 pl-5 marker:text-rose-400">{b.items.map((t, n) => <li key={n}>{inline(t)}</li>)}</ul>;
        if (b.type === 'ol') return <ol key={k} className="list-decimal space-y-1 pl-5 marker:font-semibold marker:text-rose-500">{b.items.map((t, n) => <li key={n}>{inline(t)}</li>)}</ol>;
        return (
          <div key={k} className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full border-collapse text-[11px]">
              <thead className="bg-slate-100 text-left text-slate-600"><tr>{b.head.map((h, n) => <th key={n} className="px-2 py-1.5 font-bold">{inline(h)}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">{b.rows.map((r, n) => <tr key={n}>{r.map((c, m) => <td key={m} className="px-2 py-1.5 align-top">{inline(c)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}

export default function AssistantWidget({ issueIds, onOpenIssue, onToast, userName = '', urgentCount = 0 }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [wide, setWide] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' });
  }, [messages, busy, open]);

  const send = async (raw) => {
    const text = String(raw ?? input).trim();
    if (!text || busy) return;
    const next = [...messages, { role: 'user', text }];
    setMessages(next);
    setInput('');
    setBusy(true);
    try {
      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) throw new Error(data?.error || data?.detail || `HTTP ${res.status}`);
      setMessages([...next, { role: 'assistant', text: data.text }]);
    } catch (err) {
      setMessages([...next, { role: 'assistant', text: `Maaf, belum bisa menjawab: ${err.message}`, error: true }]);
    } finally {
      setBusy(false);
    }
  };

  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast?.('Jawaban disalin.');
    } catch {
      onToast?.('Blok teks lalu tekan Ctrl+C untuk menyalin.');
    }
  };

  if (!open) {
    return (
      // Compact corner button: just the avatar + an urgent badge, so it hides as little content as possible.
      // The label only slides out on hover/focus.
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Buka asisten AI"
        title={`Tanya ${ASSISTANT_NAME}`}
        className="laju-pop no-print group fixed bottom-3 right-3 z-40 flex items-center rounded-full bg-white p-1 shadow-xl ring-1 ring-rose-200 transition hover:ring-rose-400 focus-visible:ring-2 focus-visible:ring-rose-500"
      >
        <span className="pointer-events-none max-w-0 overflow-hidden whitespace-nowrap text-left leading-tight opacity-0 transition-all duration-200 group-hover:max-w-[14rem] group-hover:pl-3 group-hover:pr-2 group-hover:opacity-100 group-focus-visible:max-w-[14rem] group-focus-visible:pl-3 group-focus-visible:pr-2 group-focus-visible:opacity-100">
          <span className="block text-sm font-extrabold text-slate-900">Tanya {ASSISTANT_NAME}</span>
          <span className="block text-[11px] font-medium text-slate-500">{urgentCount > 0 ? `${urgentCount} item mendesak hari ini` : 'Asisten Momentum Ops'}</span>
        </span>
        <span className="relative">
          <LajuAvatar size={40} ring />
          {urgentCount > 0 && (
            <span
              aria-label={`${urgentCount} item mendesak`}
              className="absolute -right-1 -top-1 min-w-[1.25rem] rounded-full bg-red-600 px-1 text-center text-[10px] font-bold leading-5 text-white ring-2 ring-white"
            >
              {urgentCount > 99 ? '99+' : urgentCount}
            </span>
          )}
        </span>
      </button>
    );
  }

  const suggestions = urgentCount > 0
    ? [{ icon: '🚨', text: `Ada ${urgentCount} item mendesak — apa saja dan siapa PIC-nya?` }, ...SUGGESTIONS.slice(0, 4)]
    : SUGGESTIONS;
  const firstName = String(userName).split(' ')[0];

  return (
    <div
      role="region"
      aria-label="Asisten AI"
      className={`laju-pop no-print fixed bottom-5 right-5 z-40 flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_20px_60px_-10px_rgba(15,23,42,.45)] transition-[width,height] duration-200 ${
        wide ? 'h-[calc(100vh-2.5rem)] w-[min(46rem,calc(100vw-2.5rem))]' : 'h-[min(41rem,calc(100vh-2.5rem))] w-[min(30rem,calc(100vw-2.5rem))]'
      }`}
    >
      <div className="relative flex items-center gap-3 overflow-hidden bg-gradient-to-r from-red-700 via-red-600 to-rose-500 px-4 py-3 text-white">
        <span className="pointer-events-none absolute -right-6 -top-10 h-32 w-32 rounded-full bg-white/10" />
        <span className="pointer-events-none absolute right-16 top-6 h-16 w-16 rounded-full bg-white/10" />
        <LajuAvatar size={42} className="ring-2 ring-white/70" />
        <div className="relative min-w-0 flex-1 leading-tight">
          <div className="text-base font-extrabold tracking-wide">{ASSISTANT_NAME}</div>
          <div className="flex items-center gap-1.5 text-[11px] text-white/85"><span className="h-1.5 w-1.5 rounded-full bg-emerald-300" /> Asisten Momentum Ops · online</div>
        </div>
        <div className="relative flex items-center gap-0.5">
          {messages.length > 0 && (
            <button type="button" aria-label="Mulai percakapan baru" title="Percakapan baru" onClick={() => setMessages([])} className="rounded-lg p-2 hover:bg-white/20">
              <Trash2 className="h-4 w-4" />
            </button>
          )}
          <button type="button" aria-label={wide ? 'Perkecil' : 'Perlebar'} title={wide ? 'Perkecil' : 'Perlebar'} onClick={() => setWide((v) => !v)} className="rounded-lg p-2 hover:bg-white/20">
            {wide ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <button type="button" aria-label="Tutup asisten" onClick={() => setOpen(false)} className="rounded-lg p-2 hover:bg-white/20">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-3.5 overflow-y-auto bg-gradient-to-b from-rose-50/60 to-slate-50 p-4 text-xs">
        {messages.length === 0 && (
          <div className="flex flex-col items-center pt-2 text-center">
            <LajuAvatar size={84} ring />
            <h2 className="mt-3 text-xl font-extrabold text-slate-900">Hai{firstName ? `, ${firstName}` : ''}! Aku {ASSISTANT_NAME} 👋</h2>
            <p className="mt-1 max-w-xs text-[13px] text-slate-500">Tanya apa saja soal issue, action, PIC, evaluasi, dan struktur tim. Aku jawab dari data terbaru.</p>
            <div className="mt-4 w-full space-y-2">
              {suggestions.map((sg) => (
                <button
                  key={sg.text}
                  type="button"
                  onClick={() => send(sg.text)}
                  className="flex w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-left text-[13px] font-medium text-slate-700 shadow-xs transition hover:-translate-y-px hover:border-rose-300 hover:bg-rose-50 hover:shadow-sm"
                >
                  <span className="text-base">{sg.icon}</span>
                  <span>{sg.text}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`flex items-start gap-2 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            {m.role === 'assistant' && <LajuAvatar size={28} className="mt-0.5" />}
            <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed shadow-xs ${
              m.role === 'user'
                ? 'whitespace-pre-wrap rounded-tr-sm bg-gradient-to-br from-red-600 to-rose-500 text-white'
                : m.error ? 'rounded-tl-sm border border-rose-200 bg-rose-50 text-rose-800' : 'rounded-tl-sm border border-slate-200 bg-white text-slate-800'
            }`}>
              {m.role === 'user' ? m.text : m.error ? m.text : <Markdown text={m.text} issueIds={issueIds} onOpenIssue={onOpenIssue} />}
              {m.role === 'assistant' && !m.error && (
                <button type="button" onClick={() => copy(m.text)} className="mt-2 flex items-center gap-1 border-t border-slate-100 pt-1.5 text-[11px] font-semibold text-slate-400 hover:text-slate-700">
                  <Copy className="h-3 w-3" /> Salin
                </button>
              )}
            </div>
          </div>
        ))}
        {busy && (
          <div className="flex items-center gap-2 text-slate-500" role="status">
            <LajuAvatar size={28} />
            <span className="inline-flex items-center gap-1 rounded-2xl rounded-tl-sm border border-slate-200 bg-white px-3.5 py-3">
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-rose-400" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-rose-400 [animation-delay:150ms]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-rose-400 [animation-delay:300ms]" />
              <span className="sr-only">Menyusun jawaban…</span>
            </span>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        className="border-t border-slate-100 bg-white p-3"
      >
        <div className="flex items-center gap-2 rounded-2xl bg-slate-100 py-1.5 pl-4 pr-1.5 ring-1 ring-transparent focus-within:bg-white focus-within:ring-rose-300">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={1500}
            aria-label="Pertanyaan untuk asisten"
            placeholder={`Tanya ${ASSISTANT_NAME}…`}
            className="flex-1 bg-transparent py-1.5 text-[13px] text-slate-900 outline-none placeholder:text-slate-400"
          />
          <button type="submit" disabled={busy || !input.trim()} aria-label="Kirim pertanyaan" className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-red-600 to-rose-500 text-white shadow-sm transition hover:brightness-110 disabled:opacity-40">
            <ArrowUp className="h-4.5 w-4.5" />
          </button>
        </div>
        <p className="mt-1.5 text-center text-[10px] text-slate-400">{ASSISTANT_NAME} bisa keliru — periksa angka penting. Hanya membaca data, tidak mengubahnya.</p>
      </form>
    </div>
  );
}
