// Helper murni untuk form action: ide action per akar masalah, pilihan PIC, tenggat cepat, dan sisa gap issue.
import { directReports, hasNumber, shiftDay } from '@/lib/domain/opsEngine';
import { formatKpiNumber, formatPp, kpiValue } from '@/lib/domain/kpiLive';

const t = (title, impactLevel, effortLevel, checklist) => ({ title, impactLevel, effortLevel, checklist });

/** Ide action siap pakai, dikelompokkan menurut akar masalah issue (kunci = awal teks ROOT_CAUSES). */
const TEMPLATES = [
  [
    'Jangkauan / Kontak Rendah',
    [
      t('Caring ulang akun yang belum punya hasil caring', 'high', 'low', [
        'Tarik daftar akun tanpa status caring dari sistem',
        'Bagi daftar akun per agent / TL untuk dikerjakan per hari',
        'Telepon ulang dan input hasil caring di hari yang sama',
        'Cek kenaikan % contacted di Data Live',
      ]),
      t('Validasi & perbarui nomor telepon yang tidak aktif', 'medium', 'medium', [
        'Kumpulkan akun dengan nomor mati / tidak aktif',
        'Cari nomor alternatif (data pelanggan, sales, hasil kunjungan)',
        'Perbarui nomor di sistem',
        'Caring ulang akun dengan nomor baru',
      ]),
      t('Pindahkan jam telepon ke jam paling efektif', 'medium', 'low', [
        'Cek jam dengan tingkat contacted tertinggi',
        'Geser jadwal caring ke jam tersebut',
        'Bandingkan % contacted seminggu sesudahnya',
      ]),
    ],
  ],
  [
    'Closing / Negosiasi Lemah',
    [
      t('Review percakapan pelanggan yang dihubungi tapi tidak bayar', 'high', 'low', [
        'Ambil sampel 10 rekaman / catatan contacted tapi unpaid',
        'Catat alasan pelanggan tidak bayar',
        'Bahas di briefing dan sepakati jawaban standar',
      ]),
      t('Tiru cara kerja branch dengan % paid tertinggi', 'high', 'medium', [
        'Wawancara TL branch terbaik',
        'Tulis 3–5 kebiasaan / kalimat negosiasi yang membedakan',
        'Terapkan di tim dan pantau % paid tiap minggu',
      ]),
      t('Follow-up janji bayar (PTP) H-1 dan hari H', 'high', 'low', [
        'Daftar pelanggan yang sudah janji bayar',
        'Ingatkan H-1 dan pada hari H',
        'Catat yang ingkar janji untuk dieskalasi',
      ]),
    ],
  ],
  [
    'Kualitas Data Pelanggan',
    [
      t('Perbaiki data pelanggan yang salah atau kosong', 'medium', 'medium', [
        'Tarik daftar akun dengan data bermasalah',
        'Konfirmasi ke pemilik data / IT',
        'Perbarui data di sistem',
        'Cek ulang di penarikan data berikutnya',
      ]),
      t('Laporkan pola error data ke IT / pemilik data', 'medium', 'low', [
        'Kumpulkan contoh akun yang error',
        'Kirim ke IT dengan tenggat perbaikan',
        'Pastikan perbaikan masuk di import berikutnya',
      ]),
    ],
  ],
  [
    'Kemampuan Bayar Pelanggan',
    [
      t('Pisahkan pelanggan "tidak mampu" vs "tidak mau" bayar', 'medium', 'low', [
        'Tandai alasan tidak bayar pada setiap caring',
        'Rekap jumlah per alasan',
        'Tentukan perlakuan berbeda untuk tiap kelompok',
      ]),
      t('Tawarkan opsi pembayaran sesuai kebijakan', 'medium', 'medium', [
        'Pastikan opsi pembayaran yang diizinkan',
        'Siapkan kalimat penawaran untuk agent',
        'Pantau jumlah pelanggan yang memakai opsi tersebut',
      ]),
    ],
  ],
  [
    'Kapasitas / Pemenuhan SDM',
    [
      t('Hitung kebutuhan vs jumlah agent / visitor aktif', 'high', 'low', [
        'Hitung beban akun per agent / visitor',
        'Bandingkan dengan jumlah yang aktif hari ini',
        'Ajukan penambahan atau realokasi ke OM / HR',
      ]),
      t('Pinjam sementara agent / visitor dari branch lain', 'high', 'medium', [
        'Pilih branch dengan beban paling ringan',
        'Sepakati jumlah dan durasi dengan Koordinator',
        'Pantau hasil harian selama realokasi',
      ]),
    ],
  ],
  [
    'Metode / Alur Kerja Belum Standar',
    [
      t('Buat & sosialisasikan SOP singkat (1 halaman)', 'medium', 'medium', [
        'Tulis alur kerja yang disepakati',
        'Sosialisasikan saat briefing',
        'Cek kepatuhan seminggu sesudahnya',
      ]),
    ],
  ],
  [
    'Keterlambatan Data / Akses Tools',
    [
      t('Eskalasi akses / keterlambatan data ke IT', 'medium', 'low', [
        'Catat data / akses apa yang terlambat dan dampaknya',
        'Kirim ke IT dengan tenggat',
        'Konfirmasi data / akses sudah normal',
      ]),
    ],
  ],
  [
    'Disiplin Eksekusi & Follow-up',
    [
      t('Kontrol harian TL: target caring / visit per orang', 'high', 'low', [
        'Tetapkan target harian per orang',
        'Cek pencapaian di akhir hari',
        'Bahas yang tidak tercapai saat briefing pagi',
      ]),
    ],
  ],
  [
    'Ketergantungan Pihak Lain',
    [
      t('Eskalasi ke pihak terkait dengan tenggat jelas', 'medium', 'low', [
        'Tulis permintaan dan dampaknya ke operasional',
        'Kirim ke pihak terkait dengan tenggat',
        'Follow-up sampai ada jawaban',
      ]),
    ],
  ],
];

const GENERIC = [TEMPLATES[7][1][0]];

export function actionTemplates(rootCause) {
  const hit = TEMPLATES.find(([prefix]) => String(rootCause || '').startsWith(prefix));
  return hit ? hit[1] : GENERIC;
}

/** PIC dikelompokkan: pelaksana issue + timnya dulu, sisanya di "Lainnya". */
export function picGroups(users, issue) {
  const active = users.filter((u) => u.isActive !== false && u.role !== 'Admin');
  const owner = active.find((u) => u.id === issue.owner);
  const team = owner ? [owner, ...directReports(users, owner).filter((u) => u.isActive !== false)] : [];
  const teamIds = new Set(team.map((u) => u.id));
  return { team, others: active.filter((u) => !teamIds.has(u.id)) };
}

/** Pilihan tenggat cepat; hanya yang belum lewat dan tidak dobel. */
export function actionDueOptions(today, issue) {
  const opts = [
    { label: '+3 hari', value: shiftDay(today, 3) },
    { label: '+7 hari', value: shiftDay(today, 7) },
    { label: 'Evaluasi berikutnya', value: issue.nextReview },
    { label: 'Tenggat issue', value: issue.due },
  ];
  const seen = new Set();
  return opts.filter((o) => o.value && o.value >= today && !seen.has(o.value) && seen.add(o.value));
}

/** Sisa jarak issue ke target, pakai angka sistem terbaru jika issue terhubung ke KPI. */
export function issueGap(issue, kpi) {
  if (!hasNumber(issue.target) || !issue.direction) return null;
  const live = issue.kpiKey ? kpiValue(kpi, issue.kpiKey, issue.kpiScope) : null;
  const fromSystem = Boolean(live && Number.isFinite(live.value));
  const current = fromSystem ? Number(live.value) : hasNumber(issue.baseline) ? Number(issue.baseline) : null;
  if (current === null) return null;
  const gap = Number(issue.target) - current;
  const met = issue.direction === 'up' ? gap <= 0 : gap >= 0;
  const unit = issue.unit || '';
  return {
    current,
    fromSystem,
    met,
    text: met
      ? `Target sudah tercapai (${formatKpiNumber(current, unit)} vs target ${formatKpiNumber(issue.target, unit)}).`
      : `Sisa gap issue: ${unit === '%' ? formatPp(gap).replace(/^[+−-]/, '') : formatKpiNumber(Math.abs(gap), unit)} ` +
        `(${fromSystem ? 'sistem sekarang' : 'baseline'} ${formatKpiNumber(current, unit)} → target ${formatKpiNumber(issue.target, unit)}).`,
  };
}
