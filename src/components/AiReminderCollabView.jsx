import React, { useEffect, useRef, useState } from 'react';
import {
  BellRing,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  KeyRound,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  ROLES,
  composeAiReminderDraft,
  findUser,
  formatDateID,
  generateReminders,
  uid,
} from '../domain/opsEngine';
import { PriorityBadge, RoleBadge } from './Badge';

export default function AiReminderCollabView({
  state,
  today,
  initialTargetPic = 'all',
  onOpenIssue,
  onLogReminderSent,
  onExportJson,
  onExportReport,
  onImportJsonFile,
  onResetDemo,
  onStartCleanWorkspace,
  onAddUser,
  onToast,
}) {
  const [targetPic, setTargetPic] = useState(initialTargetPic || 'all');
  const [tone, setTone] = useState('collaborative'); // 'collaborative' | 'firm' | 'escalation'
  const [kindFilter, setKindFilter] = useState('');
  const [draftText, setDraftText] = useState('');
  const [copied, setCopied] = useState(false);

  // Optional Gemini API Key enhancement
  const [showApiConfig, setShowApiConfig] = useState(false);
  const [geminiKey, setGeminiKey] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        setGeminiKey(window.localStorage.getItem('momentum-optional-gemini-key') || '');
      } catch {
        // ignore storage restrictions
      }
    }
  }, []);

  // Team management form
  const [newUserName, setNewUserName] = useState('');
  const [newUserRole, setNewUserRole] = useState('TL');
  const [newUserSite, setNewUserSite] = useState('Lokasi A · Medan (OBC)');

  const fileInputRef = useRef(null);

  useEffect(() => {
    if (initialTargetPic) {
      setTargetPic(initialTargetPic);
    }
  }, [initialTargetPic]);

  useEffect(() => {
    setDraftText(composeAiReminderDraft({ state, targetPicId: targetPic, tone, today }));
  }, [state, targetPic, tone, today]);

  const reminders = generateReminders(state, today);
  const filteredReminders = reminders.filter((r) => {
    if (targetPic !== 'all' && r.picId !== targetPic) return false;
    if (kindFilter && r.kind !== kindFilter) return false;
    return true;
  });

  const handleCopyDraft = async () => {
    try {
      await navigator.clipboard.writeText(draftText);
      setCopied(true);
      onToast('Pesan AI Reminder disalin! Siap ditempel ke WhatsApp atau Microsoft Teams.');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      onToast('Silakan blok teks pesan dan tekan Ctrl+C untuk menyalin.');
    }
  };

  const handlePolishWithGemini = async () => {
    const cleanKey = geminiKey.trim();
    if (!cleanKey) {
      setShowApiConfig(true);
      onToast('Masukkan Gemini API Key opsional jika ingin memakai generasi LLM live.');
      return;
    }
    setAiLoading(true);
    try {
      try {
        localStorage.setItem('momentum-optional-gemini-key', cleanKey);
      } catch {
        // ignore storage restrictions
      }
      const prompt = `Kamu adalah asisten Operation Manager Collection bernama Momentum AI. Rapikan dan pertajam draf pengingat WhatsApp operasional Bahasa Indonesia berikut agar ringkas, jelas, sopan, berorientasi solusi, dan menjaga akuntabilitas checklist tiap PIC tanpa mengubah angka/ID issue:\n\n${draftText}`;
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(cleanKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
          }),
        }
      );
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      const generated = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!generated) throw new Error('Respons AI kosong.');
      setDraftText(generated.trim());
      onToast('Draf pesan berhasil diperkaya dengan Live AI!');
    } catch (err) {
      onToast(`Gagal memanggil Live API (${err.message}). Mesin Smart AI lokal tetap aktif digunakan.`);
    } finally {
      setAiLoading(false);
    }
  };

  const handleMarkReminded = () => {
    const relevantIssues = Array.from(new Set(filteredReminders.map((r) => r.issueId)));
    if (!relevantIssues.length) {
      onToast('Tidak ada issue terlambat/jatuh tempo pada target ini untuk dicatat.');
      return;
    }
    const targetLabel = targetPic === 'all' ? 'Seluruh Tim (Briefing Grup)' : findUser(state.users, targetPic).name;
    onLogReminderSent(relevantIssues, targetLabel);
  };

  const handleCreateUser = (e) => {
    e.preventDefault();
    if (!newUserName.trim() || !newUserSite.trim()) return;
    const roleLabel = ROLES[newUserRole]?.label || newUserRole;
    onAddUser({
      id: uid('PIC').toLowerCase(),
      name: newUserName.trim(),
      title: roleLabel,
      role: newUserRole,
      site: newUserSite.trim(),
    });
    setNewUserName('');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">
          AI Reminder Tenggat &amp; Kolaborasi Tim Bersama
        </span>
        <h1 className="text-2xl font-bold text-slate-900 mt-0.5">
          AI Reminder Studio, Manajemen PIC &amp; Sinkronisasi Bersama
        </h1>
        <p className="text-sm text-slate-600 mt-1 max-w-3xl">
          Otomatis mendeteksi tenggat yang terlewat, blocker, dan jadwal evaluasi, lalu menyusun pesan pengingat siap
          kirim ke WhatsApp/Teams tiap PIC serta mencatat jejak pengingatnya.
        </p>
      </div>

      {/* Top Two-Column Studio: AI Composer + Trigger Queue */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left 6 cols: AI Message Composer */}
        <section className="xl:col-span-6 rounded-xl border border-indigo-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="rounded-lg bg-indigo-600 p-2 text-white">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-base font-bold text-slate-900">Generator Pengingat AI (WhatsApp / Teams)</h2>
                <p className="text-xs text-slate-500">Siap pakai otomatis tanpa server · Bisa diedit sebelum disalin</p>
              </div>
            </div>
            <button
              onClick={() => setShowApiConfig((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 no-print"
            >
              <KeyRound className="h-3.5 w-3.5" /> Live LLM (Opsional)
            </button>
          </div>

          {showApiConfig && (
            <div className="rounded-lg border border-indigo-200 bg-indigo-50/60 p-3 text-xs space-y-2 no-print">
              <p className="text-slate-700">
                <strong>Mesin Smart AI Lokal sudah aktif secara bawaan.</strong> Jika ingin memoles gaya bahasa dengan
                Gemini API secara langsung dari browser, masukkan API Key di bawah (disimpan hanya di perangkat ini):
              </p>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={geminiKey}
                  onChange={(e) => setGeminiKey(e.target.value)}
                  placeholder="AIzaSy... (Opsional Gemini API Key)"
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={handlePolishWithGemini}
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {aiLoading ? 'Memproses...' : 'Poles dengan Gemini'}
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-slate-700">
              Target Penerima Pengingat
              <select
                value={targetPic}
                onChange={(e) => setTargetPic(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
              >
                <option value="all">📢 Seluruh Tim (Rekap Grup Operasional)</option>
                {state.users.map((u) => (
                  <option key={u.id} value={u.id}>
                    👤 {u.name} — {u.title || u.role}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-semibold text-slate-700">
              Gaya Bahasa Pengingat
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
              >
                <option value="collaborative">Ramah, Suportif &amp; Jaga Momentum</option>
                <option value="firm">Tegas &amp; Fokus Disiplin Tenggat</option>
                <option value="escalation">Fokus Penyelesaian Blocker / Eskalasi</option>
              </select>
            </label>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
              <span>Pratinjau Pesan (Format Tebal &amp; Bullet WhatsApp)</span>
              <button
                type="button"
                onClick={() => setDraftText(composeAiReminderDraft({ state, targetPicId: targetPic, tone, today }))}
                className="inline-flex items-center gap-1 text-[11px] text-indigo-700 hover:underline"
              >
                <RefreshCw className="h-3 w-3" /> Reset Draf
              </button>
            </div>
            <textarea
              rows={13}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3.5 font-mono text-xs leading-relaxed text-slate-800 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-2.5 no-print">
            <button
              type="button"
              onClick={handleCopyDraft}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 transition"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Tersalin ke Clipboard!' : 'Salin Pesan ke WhatsApp / Teams'}
            </button>
            <button
              type="button"
              onClick={handleMarkReminded}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-teal-600 bg-teal-50 px-3.5 py-2.5 text-xs font-semibold text-teal-800 hover:bg-teal-100 transition"
            >
              <Send className="h-3.5 w-3.5" /> Catat Sudah Diingatkan ke Riwayat
            </button>
          </div>
          <p className="text-[11px] text-slate-500">Pesan tidak dikirim otomatis. Setelah mengirim lewat WhatsApp/Teams, catat pengingat ke riwayat.</p>
        </section>

        {/* Right 6 cols: Live Follow-up Queue */}
        <section className="xl:col-span-6 rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <BellRing className="h-4 w-4 text-rose-600" />
                Deteksi Otomatis Tenggat &amp; Eskalasi ({filteredReminders.length})
              </h2>
              <p className="text-xs text-slate-500">
                Diurutkan dari tingkat urgensi tertinggi agar tidak ada yang terlupa
              </p>
            </div>
            <select
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 no-print"
            >
              <option value="">Semua Pemicu ({reminders.length})</option>
              <option value="overdue">Terlambat Tenggat</option>
              <option value="blocked">Terhambat / Blocker</option>
              <option value="due_soon">Mendekati Tenggat (H-2)</option>
              <option value="eval_due">Jadwal Evaluasi Jatuh Tempo</option>
              <option value="stale_update">Belum Update Sesuai Ritme</option>
              <option value="approval_waiting">Menunggu Approval Close</option>
            </select>
          </div>

          <div className="space-y-2.5 max-h-[470px] overflow-y-auto pr-1 flex-1">
            {filteredReminders.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 p-10 text-center text-xs text-slate-500">
                Tidak ada item pengingat untuk filter saat ini.
              </div>
            ) : (
              filteredReminders.map((r) => {
                const pic = findUser(state.users, r.picId);
                return (
                  <div
                    key={r.id}
                    className="rounded-lg border border-slate-200 p-3.5 hover:border-indigo-300 transition space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            r.severity === 0
                              ? 'bg-rose-100 text-rose-800'
                              : r.severity === 1
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-indigo-100 text-indigo-800'
                          }`}
                        >
                          {r.badge}
                        </span>
                        <PriorityBadge issue={r.priority} />
                        <span className="text-[11px] font-semibold text-slate-500">{r.quadrant}</span>
                      </div>
                      <button
                        onClick={() => setTargetPic(r.picId)}
                        className="text-xs font-bold text-indigo-700 hover:underline"
                      >
                        {pic.name}
                      </button>
                    </div>

                    <button
                      onClick={() => onOpenIssue(r.issueId)}
                      className="text-left text-xs font-bold text-slate-900 hover:text-teal-700 hover:underline block"
                    >
                      {r.issueId} — {r.headline}
                    </button>
                    <p className="text-xs text-slate-600">{r.detail}</p>
                    <div className="text-[11px] text-slate-400">Tenggat acuan: {formatDateID(r.due)}</div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Bottom Two-Column Section: Team Directory Management & Data Sync/Export */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 no-print">
        {/* Manage Team / Real PICs */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Users className="h-4 w-4 text-teal-700" />
              Daftar PIC &amp; Struktur Tim Operasional ({state.users.length} Orang)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tambahkan nama OM, SPV, TL, atau Agent tim asli Anda agar siap dipakai tracking bersama.
            </p>
          </div>

          <form onSubmit={handleCreateUser} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
            <input
              type="text"
              value={newUserName}
              onChange={(e) => setNewUserName(e.target.value)}
              placeholder="Nama panggilan (misal: Budi)"
              className="sm:col-span-4 rounded-lg border border-slate-300 px-3 py-2 text-xs"
              required
            />
            <select
              value={newUserRole}
              onChange={(e) => setNewUserRole(e.target.value)}
              className="sm:col-span-3 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
            >
              {Object.entries(ROLES).map(([k, cfg]) => (
                <option key={k} value={k}>
                  {cfg.short}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newUserSite}
              onChange={(e) => setNewUserSite(e.target.value)}
              placeholder="Lokasi / Tim"
              className="sm:col-span-3 rounded-lg border border-slate-300 px-3 py-2 text-xs"
              required
            />
            <button
              type="submit"
              className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-lg bg-teal-600 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-700"
            >
              <UserPlus className="h-3.5 w-3.5" /> Tambah
            </button>
          </form>

          <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg px-3">
            {state.users.map((u) => (
              <div key={u.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold text-slate-900">{u.name}</span>
                  <span className="ml-2 text-slate-600">{u.title || ROLES[u.role]?.label}</span>
                  <span className="ml-2 text-slate-400">· {u.site}</span>
                </div>
                <RoleBadge role={u.role} />
              </div>
            ))}
          </div>
        </section>

        {/* Shared Tracking Export / Import / Mode Workspace */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Ekspor, Impor &amp; Pengelolaan Workspace
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Bagikan laporan issue dan action tersimpan dalam file Excel (.xlsx) maupun file snapshot (.json) di
              OneDrive/WhatsApp/Teams.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={onExportReport}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100 transition"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
              Unduh Laporan Excel (.xlsx)
            </button>

            <button
              type="button"
              onClick={onExportJson}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 transition"
            >
              <Download className="h-4 w-4 text-slate-600" />
              Ekspor Snapshot Tim (.JSON)
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 transition"
            >
              <Upload className="h-4 w-4 text-slate-600" />
              Impor Snapshot Tim (.JSON)
            </button>

            <button
              type="button"
              onClick={onResetDemo}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100 transition"
            >
              <RefreshCw className="h-4 w-4" />
              Pulihkan Data Awal
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportJsonFile(file);
              e.target.value = '';
            }}
          />

          <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3.5 text-xs space-y-2">
            <div className="font-bold text-amber-950">Kosongkan Workspace</div>
            <p className="text-amber-900 leading-relaxed">
              Hapus seluruh issue, action, evaluasi, dan riwayat dengan tetap mempertahankan daftar PIC.
              Ekspor Snapshot JSON terlebih dahulu untuk menyimpan pekerjaan Anda.
            </p>
            <button
              type="button"
              onClick={onStartCleanWorkspace}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" /> Kosongkan Workspace
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
