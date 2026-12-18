# Data Operasional Live (prototipe)

Momentum Ops menarik KPI agregat secara berkala dari tiga sistem collection, lalu memakainya untuk
memantau issue dan mengisi angka evaluasi secara otomatis.

> Status: **prototipe**. Sejak 18 Des 2026 tersambung ke DB produksi lewat SSH tunnel dengan user
> read-only (hanya SELECT). Definisi KPI dan frekuensi tarik masih menunggu keputusan PIC (lihat [Pertanyaan terbuka](#pertanyaan-terbuka-untuk-pic)).

## Alur

```
PraNPC  (db_collection)     ┐
Mobile  (coll_mobile_fact)  ├─ SELECT agregat per region×branch, read-only, tiap 60 menit
C3MR    (c3mr_data_serah)   ┘          │
                                       ▼
                         kpi_snapshots (momentum_ops)  ──►  menu "Data Operasional Live"
                                       │                    detail issue (nilai live vs target)
                                       ▼
                     Catat Evaluasi → "Pakai nilai sistem" → angka aktual diisi server dari snapshot
```

- **Hanya agregat.** Query menghitung COUNT/SUM per region dan branch. Nama, nomor HP, alamat, dan data
  pelanggan lain tidak dibaca dan tidak disimpan.
- **Ringan untuk sumber.** Satu query per sumber per penarikan, dengan `MAX_EXECUTION_TIME` 20 detik dan
  sesi `READ ONLY`. Di produksi: PraNPC & Mobile < 1 detik, C3MR ±9 detik (±600 ribu baris, hanya membaca index).
- **Tahan sumber down.** Aplikasi membaca dari snapshot. Kalau satu sumber gagal, sumber lain tetap
  tersimpan, angka terakhir tetap tampil dengan jam penarikannya, dan muncul peringatan bila data sudah
  lebih tua dari 2× interval.
- **Angka evaluasi terkunci.** Saat "Pakai nilai sistem" dipilih, server sendiri yang mengambil nilai
  dari snapshot terbaru (angka dari browser diabaikan) dan menyimpan keterangan sumbernya di
  `evaluations.actual_source`. Nilai itu tidak berubah walaupun data sumber berubah sesudahnya.

## KPI yang tersedia

| Kunci | Sumber | KPI | Arah |
|---|---|---|---|
| `pranpc.rr` | PraNPC | % Paid PraNPC (RR): `status bayar` = PAID / seluruh SND | naik |
| `pranpc.contacted` | PraNPC | % Contacted: `Status_Caring` = Contacted / seluruh SND | naik |
| `pranpc.unpaid` | PraNPC | Jumlah SND belum bayar | turun |
| `mobile.rr` | Mobile | %RR rupiah: `dibayar_diakui` / `osbalance`, target 30% | naik |
| `mobile.paid` | Mobile | Paid Rate (cacah MSISDN): `is_paid` = 1 / seluruh pelanggan | naik |
| `mobile.contacted` | Mobile | % Contacted: `is_contacted` = 1 | naik |
| `mobile.visit` | Mobile | % pelanggan dikunjungi: `visit` = 1 | naik |
| `c3mr.fr_paid` | C3MR | % Paid First Reminder: `is_paid` = 1 / SND serah FR | naik |
| `c3mr.sr_paid` | C3MR | % Paid Second Reminder | naik |
| `c3mr.sr_contacted` | C3MR | % Contacted SR: `status_caring` = Contacted | naik |
| `c3mr.sr_unpaid` | C3MR | SND SR belum bayar (calon PraNPC) | turun |
| `c3mr.sr_outstanding` | C3MR | `bill_amount_1_num` SND SR belum bayar (Rp juta) | turun |

Cakupan setiap KPI: seluruh area, per region, per branch. Periode: PraNPC memakai siklus
tanggal 6 s/d 5 (tanggal 1–5 masih periode bulan lalu); Mobile bulan kalender; C3MR `periode` terakhir
yang ada di `c3mr_data_serah` (data serah C3MR biasanya baru masuk setelah bulannya berjalan).
**Pembanding "bulan lalu, tanggal sama"** (`pranpc.rr`, `mobile.paid`): periode sebelumnya dihitung
sampai tanggal yang setara dengan tanggal bayar terakhir periode berjalan, aturan yang sama dengan
dashboard PraNPC (`features/overview.py`, `_equivalent_prev_index`). Disimpan di
`kpi_snapshots.prev_value` (migrasi 008). Contoh 18 Des 2026: PraNPC 8,36% vs 8,97% s/d 17 Nov (−0,61 pp),
sama dengan dashboard resmi.

**Target resmi** (`kpi_snapshots.target_value`, migrasi 009): `pranpc.rr` memakai `target_pranpc_branch`
(Target SSL dibagi Total SND, per branch lalu digulung ke region/area); `mobile.rr` memakai 30% dari
Outstanding (sama dengan `TARGET_PCT` dashboard mobile). Target C3MR (`monitoring_call.c3mr_target`) berlaku
untuk collection rate `c3mr_master` (rupiah, seluruh populasi C3MR), bukan untuk KPI FR/SR di sini, dan
query `c3mr_master` butuh beberapa menit, jadi belum ditarik.

Katalog ada di `backend/app/services/kpi_sources.py` (`KPIS`, `SOURCES`).

## Konfigurasi (`.env.local`)

| Variabel | Keterangan |
|---|---|
| `SOURCE_PRANPC_URL` | `mysql://user:pass@host:port/myvistai_collection` |
| `SOURCE_MOBILE_URL` | `mysql://user:pass@host:port/collection_mobile` |
| `SOURCE_C3MR_URL` | `mysql://user:pass@host:port/monitoring_call` |
| `SOURCE_C3MR_AREA` | Filter area C3MR, default kosong (semua). Lokal: `AREA 1`. |
| `KPI_PULL_ENABLED` | `true`/`false`. Default aktif bila ada minimal satu `SOURCE_*_URL`. |
| `KPI_PULL_MINUTES` | Interval tarik otomatis, default `60` (minimal 5). |
| `KPI_RETENTION_DAYS` | Umur snapshot yang disimpan, default `90`. |

Sumber yang `SOURCE_*_URL`-nya kosong ditampilkan "Belum dikonfigurasi" dan dilewati.

### Produksi (sekarang, 18 Des 2026)

| Sumber | DB.tabel produksi |
|---|---|
| PraNPC | `myvistai_collection.db_collection` |
| Mobile | `collection_mobile.coll_mobile_fact` |
| C3MR | `monitoring_call.c3mr_data_serah` (+ `c3mr_import_job` untuk waktu impor terakhir) |

Tabel `data_serah_c3mr` milik dashboard-c3mr **tidak ada** di produksi, dan `myvistai_collection.serah_c3mr`
kosong; data C3MR yang dipakai tim ada di DB `monitoring_call`.

Tunnel dibuka manual oleh pengguna (`ssh -N -L 3307:127.0.0.1:3306 <user>@<vps>`), lalu ketiga
`SOURCE_*_URL` menunjuk ke `127.0.0.1:3307` dengan user produksi yang hanya punya `SELECT`.
Selama tunnel tertutup, penarikan gagal dan angka terakhir tetap tampil.

### Lokal dummy (sebelumnya)

Catatan: query C3MR sekarang mengikuti skema produksi (`c3mr_data_serah`), jadi DB dummy lama tidak lagi
cocok untuk sumber C3MR.

Ketiga sumber menunjuk ke DB dummy di MySQL 8.4 lokal (`D:\PROGRAM OBC\_localdb`), memakai user
`momentum_reader` yang **hanya** punya izin `SELECT` pada tiga tabel sumber:

```sql
GRANT SELECT ON myvistai_collection.db_collection   TO 'momentum_reader'@'localhost';
GRANT SELECT ON myvistai_collection.data_serah_c3mr TO 'momentum_reader'@'localhost';
GRANT SELECT ON collection_mobile.coll_mobile_fact  TO 'momentum_reader'@'localhost';
```

### Ke server produksi (setelah disetujui)

Usulan paling aman, menunggu persetujuan pemilik DB:

1. Pemilik DB membuat **view agregat** (tanpa kolom pelanggan) dan user read-only yang hanya boleh
   membaca view itu, misalnya `momentum_reader`.
2. Selama Momentum Ops masih di laptop: buka tunnel
   `ssh -N -L 3307:127.0.0.1:3306 <user>@<vps>` lalu arahkan `SOURCE_*_URL` ke `127.0.0.1:3307`.
   Setelah Momentum Ops di-hosting di VPS yang sama, tunnel tidak diperlukan.
3. Bila memakai view, ganti nama tabel di query `SOURCES` (satu tempat).

## API

- `GET /api/kpi`: katalog, status tiap sumber, nilai terbaru per KPI × cakupan, riwayat 48 titik
  (cakupan area). Semua pengguna yang login.
- `POST /api/kpi/pull`: tarik sekarang. Hanya Admin, OM, Analyst.
- `evaluation.add` menerima `fromKpi: true`.
- `issue.save` menerima `kpiKey` + `kpiScope` (opsional).

## Pertanyaan terbuka untuk PIC

1. Data dipakai untuk apa: (a) isi otomatis angka evaluasi, (b) dashboard KPI live,
   (c) membuat issue otomatis saat KPI turun? Prototipe ini = (a) + (b).
2. Daftar KPI per sistem sudah benar? Mana yang wajib, mana yang perlu ditambah (PTP, absensi SDM, dll.)?
3. Sampai level apa: area, region, branch, atau per petugas?
4. Frekuensi tarik: 15 menit / 1 jam / 1–2 kali sehari?
5. Angka evaluasi dikunci saat dicatat (seperti prototipe) atau selalu mengikuti angka terbaru?
6. Periode: siklus tgl 6 s/d 5 atau bulan kalender?
7. Cara akses produksi yang disetujui: user read-only + view agregat (usulan), API dashboard, atau push dari sumber?
8. Siapa yang berwenang membuat user/view di server?
9. Momentum Ops boleh di-hosting di VPS Straza yang sama?
10. Perlu ambang peringatan otomatis (mis. RR branch turun > 5% seminggu)? Berapa angkanya dan dikirim ke siapa?
11. Koordinator hanya melihat KPI wilayahnya sendiri?
12. Target waktu dan prioritas fitur.

## Buat issue langsung dari Data Live

Di halaman **Data Operasional Live**, pilih KPI. Di tabel per region & branch, tombol **+ Issue** (atau **+ Buat issue (seluruh area)**) membuka form issue yang sudah terisi:

- judul, KPI + cakupan, baseline (nilai sekarang) dan target resmi
- lokasi (region/branch dari cakupan; kanal otomatis untuk Mobile & C3MR)
- sumber "Momentum Ops Data Live · <sistem> · <KPI>"
- bukti awal (nilai sekarang, bulan lalu s/d tanggal setara, selisih ke target) dan usulan syarat close

Form issue (v2):

- Lokasi dipilih terstruktur: **Region · Branch (opsional) · Kanal**. Kolom `location` tetap berisi teks gabungannya, dan `region`/`branch`/`channel` disimpan terpisah (migrasi 010).
- Kategori & akar masalah tidak punya default dan wajib dipilih. Akar masalah sekarang mencakup penyebab funnel collection (kontak, closing, data pelanggan, kemampuan bayar).
- Prioritas cukup dari **Dampak + Urgensi**. Kesiapan & usaha opsional ("Belum dinilai").
- Tenggat cepat: akhir periode PraNPC (tgl 5) atau akhir bulan.
