import React, { useCallback, useEffect, useState } from 'react';
import { AlarmClock, AlertTriangle, CheckCircle2, ChevronDown, Eye, Mail, RefreshCw, Send } from 'lucide-react';
import {
  fetchReminderAutomation,
  fetchReminderRun,
  previewReminderDigest,
  runReminderToday,
  sendReminderTest,
} from '@/lib/api/workspaceClient';
import { formatDateID, formatDateTimeID } from '@/lib/domain/opsEngine';

const DAY_SHORT = ['', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const STATUS_LABEL = {
  done: ['Selesai', 'bg-emerald-100 text-emerald-800'],
  partial: ['Sebagian gagal', 'bg-amber-100 text-amber-800'],
  failed: ['Gagal', 'bg-rose-100 text-rose-800'],
  running: ['Berjalan', 'bg-indigo-100 text-indigo-800'],
};
const DELIVERY_LABEL = {
  sent: ['Terkirim', 'text-emerald-700'],
  logged: ['Dicatat (uji coba)', 'text-indigo-700'],
  skipped: ['Dilewati', 'text-amber-700'],
  failed: ['Gagal', 'text-rose-700'],
};
const TRIGGER_LABEL = { schedule: 'Terjadwal', manual: 'Manual', test: 'Uji kirim' };

function describeDays(days = []) {
  const set = days.join(',');
  if (set === '1,2,3,4,5,6') return 'Senin–Sabtu';
  if (set === '1,2,3,4,5') return 'Senin–Jumat';
  if (set === '1,2,3,4,5,6,7') return 'Setiap hari';
  return days.map((d) => DAY_SHORT[d]).join(', ');
}

/** Admin & OM: status, preview, test send, and history of the automatic daily reminder email. */
export default function ReminderAutomationPanel({ state, actor, onToast }) {
  const [status, setStatus] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState('');
  const [previewUser, setPreviewUser] = useState('');
  const [preview, setPreview] = useState(null);
  const [openRun, setOpenRun] = useState(null);
  const [deliveries, setDeliveries] = useState({});
  const [showMissing, setShowMissing] = useState(false);
  const [confirmRun, setConfirmRun] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await fetchReminderAutomation();
      setStatus(data);
      setLoadError('');
    } catch (error) {
      setLoadError(error.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const activeUsers = state.users.filter((u) => u.isActive !== false);

  const handlePreview = async (userId) => {
    setPreviewUser(userId);
    setPreview(null);
    if (!userId) return;
    try {
      setPreview(await previewReminderDigest(userId));
    } catch (error) {
      onToast(error.message);
    }
  };

  const handleTest = async () => {
    if (!previewUser) return;
    setBusy('test');
    try {
      const res = await sendReminderTest(previewUser);
      onToast(
        res.channel === 'log'
          ? 'Uji coba dicatat (kanal "log": tidak ada email terkirim).'
          : `Email uji dikirim ke ${actor.email}. Periksa kotak masuk (dan folder spam).`
      );
      await load();
    } catch (error) {
      onToast(error.message);
    } finally {
      setBusy('');
    }
  };

  const handleRunToday = async () => {
    setBusy('run');
    setConfirmRun(false);
    try {
      const res = await runReminderToday();
      onToast(`Pengingat hari ini: ${res.sent} terkirim, ${res.skipped} dilewati, ${res.failed} gagal.`);
      await load();
    } catch (error) {
      onToast(error.message);
      await load();
    } finally {
      setBusy('');
    }
  };

  const toggleRun = async (runId) => {
    if (openRun === runId) {
      setOpenRun(null);
      return;
    }
    setOpenRun(runId);
    if (!deliveries[runId]) {
      try {
        const data = await fetchReminderRun(runId);
        setDeliveries((prev) => ({ ...prev, [runId]: data.deliveries }));
      } catch (error) {
        onToast(error.message);
      }
    }
  };

  if (loadError) {
    return (
      <section className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-xs text-rose-800 no-print">
        Gagal memuat pengaturan pengingat otomatis: {loadError}
      </section>
    );
  }
  if (!status) {
    return <section className="rounded-xl border border-slate-200 bg-white p-5 text-xs text-slate-500 no-print">Memuat pengingat otomatis…</section>;
  }

  const channelLabel = status.channel === 'email' ? 'Email' : status.channel === 'log' ? 'Uji coba (tidak mengirim)' : status.channel;
  const misconfigured = status.enabled && status.channel === 'email' && !status.smtpConfigured;

  return (
    <section aria-label="Pengingat otomatis" className="rounded-xl border border-teal-200 bg-white p-5 shadow-xs space-y-4 text-xs no-print">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <AlarmClock className="h-4 w-4 text-teal-600" /> Pengingat Otomatis Harian
          </h2>
          <p className="mt-1 max-w-2xl text-slate-500">
            Setiap pagi tiap PIC menerima satu email: tugas yang terlambat, jatuh tempo, atau terhambat, ditambah eskalasi
            timnya. Tidak perlu klik manual.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`rounded-full px-2.5 py-1 font-bold ${status.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
            {status.enabled ? 'Aktif' : 'Nonaktif'}
          </span>
          <button type="button" onClick={load} aria-label="Muat ulang status pengingat" className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50">
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-lg bg-slate-50 p-3">
          <dt className="text-slate-500">Jadwal</dt>
          <dd className="font-bold text-slate-900">{describeDays(status.days)} · {status.time} WIB</dd>
        </div>
        <div className="rounded-lg bg-slate-50 p-3">
          <dt className="text-slate-500">Kanal</dt>
          <dd className="font-bold text-slate-900">{channelLabel}{status.testMode ? ' · mode uji' : ''}</dd>
        </div>
        <div className="rounded-lg bg-slate-50 p-3">
          <dt className="text-slate-500">Kirim berikutnya</dt>
          <dd className="font-bold text-slate-900">
            {status.nextRunAt ? `${formatDateID(status.nextRunAt.slice(0, 10))} ${status.nextRunAt.slice(11)}` : '—'}
          </dd>
        </div>
        <div className="rounded-lg bg-slate-50 p-3">
          <dt className="text-slate-500">Hari ini</dt>
          <dd className="font-bold text-slate-900">{status.ranToday ? 'Sudah dikirim' : 'Belum dikirim'}</dd>
        </div>
      </dl>

      {!status.enabled && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-slate-600">
          <strong className="text-slate-800">Cara mengaktifkan (Admin server):</strong> isi di file <code>.env.local</code>{' '}
          <code>REMINDER_ENABLED=true</code>, pengaturan SMTP (<code>SMTP_HOST</code>, <code>SMTP_USER</code>,{' '}
          <code>SMTP_PASSWORD</code>, <code>SMTP_FROM</code>), lalu jalankan ulang <code>npm run dev</code>. Selama uji coba, isi{' '}
          <code>REMINDER_TEST_RECIPIENT</code> dengan email Anda agar semua email masuk ke Anda saja.
        </div>
      )}
      {misconfigured && (
        <p className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 font-semibold text-rose-800">
          <AlertTriangle className="h-4 w-4 shrink-0" /> Pengingat aktif tetapi SMTP belum diisi, sehingga email belum bisa dikirim.
        </p>
      )}
      {status.lastError && (
        <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 font-semibold text-amber-800">
          <AlertTriangle className="h-4 w-4 shrink-0" /> Percobaan terakhir gagal: {status.lastError} (dicoba lagi otomatis tiap 10 menit).
        </p>
      )}
      {status.testMode && (
        <p className="rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-indigo-900">
          <strong>Mode uji aktif:</strong> semua email dialihkan ke <strong>{status.testRecipient}</strong>, tidak ke PIC. Kosongkan{' '}
          <code>REMINDER_TEST_RECIPIENT</code> bila sudah siap dipakai tim.
        </p>
      )}

      {status.usersWithoutEmail.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">
          <button type="button" onClick={() => setShowMissing((v) => !v)} className="flex w-full items-center justify-between gap-2 text-left font-semibold">
            <span>
              {status.usersWithoutEmail.length} akun masih memakai email bawaan (@momentum.ops) dan akan dilewati. Isi email kerja asli
              lewat Profil masing-masing atau menu Manajemen Akun.
            </span>
            <ChevronDown className={`h-4 w-4 shrink-0 transition ${showMissing ? 'rotate-180' : ''}`} />
          </button>
          {showMissing && <p className="mt-2">{status.usersWithoutEmail.map((u) => u.name).join(', ')}</p>}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <label className="block font-semibold text-slate-700">
            Pratinjau email untuk
            <select
              value={previewUser}
              onChange={(e) => handlePreview(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
            >
              <option value="">— Pilih anggota tim —</option>
              {activeUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} · {u.title || u.role}
                </option>
              ))}
            </select>
          </label>
          {preview && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              {preview.subject && <p className="font-bold text-slate-900">{preview.subject}</p>}
              <p className="mt-0.5 text-slate-500">
                Ke: {preview.recipient}
                {!preview.hasRealEmail && ' (email bawaan, akan dilewati)'}
              </p>
              <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap font-sans text-[11px] leading-relaxed text-slate-700">{preview.text}</pre>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!previewUser || busy !== ''}
              onClick={handleTest}
              title="Kirim email pengingat milik anggota ini ke email Anda sendiri"
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 px-3 py-2 font-semibold text-teal-800 hover:bg-teal-100 disabled:opacity-50"
            >
              <Mail className="h-3.5 w-3.5" /> {busy === 'test' ? 'Mengirim…' : 'Kirim uji ke email saya'}
            </button>
            {!confirmRun ? (
              <button
                type="button"
                disabled={busy !== '' || status.ranToday}
                onClick={() => setConfirmRun(true)}
                title={status.ranToday ? 'Pengingat hari ini sudah dikirim' : 'Kirim pengingat hari ini ke seluruh tim sekarang'}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-2 font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" /> {busy === 'run' ? 'Mengirim…' : 'Kirim pengingat hari ini sekarang'}
              </button>
            ) : (
              <span className="inline-flex items-center gap-2 rounded-lg border border-teal-300 bg-teal-50 px-2.5 py-1.5">
                <span className="font-semibold text-teal-900">Kirim ke seluruh tim sekarang?</span>
                <button type="button" onClick={handleRunToday} className="rounded bg-teal-600 px-2 py-0.5 font-bold text-white">
                  Ya, kirim
                </button>
                <button type="button" onClick={() => setConfirmRun(false)} className="rounded border border-slate-300 bg-white px-2 py-0.5 font-semibold text-slate-600">
                  Batal
                </button>
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-500">
            <Eye className="mr-1 inline h-3 w-3" />
            Pengingat harian hanya dikirim sekali per hari. Bila dikirim manual, jadwal otomatis hari itu tidak mengirim ulang.
          </p>
        </div>

        <div>
          <h3 className="mb-2 font-bold text-slate-800">Riwayat pengiriman</h3>
          {status.runs.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-slate-500">Belum ada pengiriman.</p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {status.runs.map((r) => {
                const [label, cls] = STATUS_LABEL[r.status] || [r.status, 'bg-slate-100 text-slate-700'];
                return (
                  <li key={r.id}>
                    <button type="button" onClick={() => toggleRun(r.id)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-slate-50">
                      <span>
                        <span className="font-semibold text-slate-800">{formatDateID(r.date)}</span>{' '}
                        <span className="text-slate-500">· {TRIGGER_LABEL[r.trigger] || r.trigger} · {formatDateTimeID(r.startedAt)}</span>
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="text-slate-600">
                          {r.sent} kirim · {r.skipped} lewat · {r.failed} gagal
                        </span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${cls}`}>{label}</span>
                      </span>
                    </button>
                    {r.note && <p className="px-3 pb-2 text-rose-700">{r.note}</p>}
                    {openRun === r.id && (
                      <ul className="space-y-1 bg-slate-50 px-3 py-2">
                        {(deliveries[r.id] || []).map((d, i) => {
                          const [dl, dcls] = DELIVERY_LABEL[d.status] || [d.status, 'text-slate-700'];
                          return (
                            <li key={`${d.userId}-${i}`} className="flex flex-wrap justify-between gap-2">
                              <span>
                                {d.status === 'sent' || d.status === 'logged' ? (
                                  <CheckCircle2 className="mr-1 inline h-3 w-3 text-emerald-600" />
                                ) : (
                                  <AlertTriangle className="mr-1 inline h-3 w-3 text-amber-600" />
                                )}
                                <strong>{d.name}</strong> → {d.recipient} ({d.mine} tugas, {d.team} eskalasi)
                              </span>
                              <span className={`font-semibold ${dcls}`} title={d.error || ''}>
                                {dl}
                              </span>
                            </li>
                          );
                        })}
                        {deliveries[r.id]?.length === 0 && <li className="text-slate-500">Tidak ada penerima dengan pengingat.</li>}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
