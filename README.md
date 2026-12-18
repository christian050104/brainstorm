# Momentum Ops

**Aplikasi tracking operasional Collection — Telkomsel Segment 3 × Infomedia, Operation Area 1.**

Momentum Ops membantu tim memetakan masalah operasional, menentukan action yang paling berdampak, memantau checklist setiap PIC, dan menjaga evaluasi tetap konsisten. Alurnya: **Issue → Action Improvement → Evaluasi → Close**. Tidak ada pekerjaan yang hilang begitu saja: setiap tugas punya PIC dan tenggat, dan atasan otomatis diberi tahu bila tugas terlambat.

---

## Daftar isi

1. [Masalah yang diselesaikan](#1-masalah-yang-diselesaikan)
2. [Panduan pengguna](#2-panduan-pengguna)
3. [Menjalankan aplikasi](#3-menjalankan-aplikasi)
4. [Panduan developer](#4-panduan-developer)
5. [Keamanan & data](#5-keamanan--data)
6. [Roadmap](#6-roadmap)

---

## 1. Masalah yang diselesaikan

| Masalah dari OM (Bang Jolly) | Solusi di aplikasi |
|---|---|
| **Issue tidak termapping dengan baik** | Menu **1 · Pemetaan Issue**. Setiap issue wajib punya sumber temuan (data/tools atau interview SPV/TL/Agent), kategori, lokasi, akar masalah, indikator, baseline → target, pemilik, dan pemeriksa. Issue bisa dilihat sebagai tabel, Papan Alur (Kanban), atau Peta Sebaran per kategori, lokasi, akar masalah, dan sumber. |
| **Action tidak termapping (mana prioritas & berdampak besar)** | Menu **2 · Prioritas Action**. Setiap action diberi nilai **dampak** dan **effort**, lalu otomatis dikelompokkan ke 4 kuadran: *Quick Win*, *Major Impact*, *Taktis / Rutin*, dan *Pendukung / Tinjau Ulang*. Prioritas issue (P1/P2/P3) dihitung dari skor dampak, urgensi, dan sebaran. |
| **Evaluasi tidak konsisten** | Menu **3 · Evaluasi Berkala**. Setiap issue punya ritme **Daily / Weekly / Biweekly** dan tanggal evaluasi berikutnya. Evaluasi wajib berisi angka aktual, bukti, dan keputusan, dan bisa dilengkapi **lampiran foto/dokumen bukti**. Issue hanya bisa ditutup bila seluruh action selesai, checklist 100%, ada bukti evaluasi, dan target tercapai. Penutupan disetujui oleh orang yang berbeda dari pemohon. |
| **Tracking per PIC (harian/mingguan/2 mingguan)** | Menu **Tugas Saya** dan **Checklist per PIC** menampilkan action, checklist terbuka/selesai, keterlambatan, dan kendala per orang. |
| **Semua terdokumentasi** | Setiap perubahan tercatat di riwayat audit beserta pelaku dan waktunya. Bukti evaluasi (foto lapangan, screenshot dashboard, rekap Excel, notulen) tersimpan sebagai lampiran. Laporan bisa diunduh sebagai Excel. |
| **Reminder per PIC** | Pengingat otomatis untuk tugas terlambat, mendekati tenggat, terhambat, belum di-update, evaluasi jatuh tempo, dan issue yang belum punya action. **Email ringkasan otomatis setiap pagi** ke tiap PIC tanpa klik manual. Pesan WhatsApp siap kirim dengan satu klik. AI opsional dapat merapikan kalimatnya. |
| **Studi kasus: OM lupa permintaan SDM di lokasi A, SPV juga tidak sadar** | **Eskalasi otomatis.** Bila action terlambat, terhambat, atau lama tidak di-update, pengingat muncul di **Tugas Saya** milik PIC, **dan** di bagian **"Pantau tim Anda"** milik pemilik issue (SPV/TL) serta pemeriksanya (OM). Issue yang dibiarkan tanpa action juga dieskalasi. |

---

## 2. Panduan pengguna

### 2.1 Masuk ke aplikasi

1. Buka `http://localhost:3000`. Bila belum masuk, Anda diarahkan ke halaman **Login**.
2. Masukkan **email** (contoh `jhon@momentum.ops`) dan password. Username lama seperti `jhon` juga diterima.
3. Bila ada yang salah, kolom yang salah ditandai dengan pesan yang jelas:
   - Email tidak terdaftar → kolom **Email**
   - Akun dinonaktifkan → kolom **Email**
   - Password salah → kolom **Password**, dan email diberi tanda ✓ *terdaftar*

**Profil:** klik avatar bulat di kanan atas untuk mengganti foto, nama, email login, atau password, dan untuk keluar.

> Daftar akun dan password awal diberikan oleh Admin. Segera ganti password setelah login pertama.

### 2.2 Menu aplikasi

| Kelompok | Menu | Untuk apa |
|---|---|---|
| **Harian** | **Tugas Saya** | Halaman pertama setelah login. Berisi semua yang perlu Anda tindak lanjuti hari ini, ditambah eskalasi dari tim Anda. |
| | **Checklist per PIC** | Mencentang langkah, memperbarui status, dan melaporkan kendala per action. |
| **Issue → Action → Evaluasi** | **1 · Pemetaan Issue** | Mencatat dan menelusuri issue (tabel, Papan Alur, Peta Sebaran). |
| | **2 · Prioritas Action** | Matriks dampak × effort: action mana yang dikerjakan lebih dulu. |
| | **3 · Evaluasi Berkala** | Agenda evaluasi Daily/Weekly/Biweekly dan pencatatan hasil. |
| **Monitoring** | **Dashboard Tim** | Ringkasan untuk OM dan Management: issue aktif, keterlambatan, kesehatan evaluasi. |
| | **Data Operasional Live** | KPI PraNPC, Collection Mobile, dan C3MR yang ditarik otomatis tiap 60 menit, per area/region/branch, plus issue yang dipantau dengan data sistem. Lihat [docs/DATA_LIVE.md](docs/DATA_LIVE.md). |
| | **Reminder & Laporan** | Menyusun pesan pengingat PIC (WhatsApp) dan mengunduh laporan Excel. |
| **Tim** | **Struktur Tim** | Bagan organisasi dan beban kerja tiap PIC. |
| | **Manajemen Akun** *(khusus Admin)* | Menambah, mengubah, menonaktifkan, dan menghapus akun, serta mereset password. |

### 2.3 Alur kerja harian

```
 1. PETAKAN ISSUE      → sumber temuan, indikator, baseline → target, pemilik & pemeriksa
 2. TENTUKAN ACTION    → dampak/effort, PIC, tenggat, checklist langkah
 3. PIC UPDATE HARIAN  → centang checklist · Mulai dikerjakan · Laporkan kendala · Tandai selesai
 4. EVALUASI BERKALA   → aktual + bukti + keputusan (lanjut / revisi / ajukan close)
 5. VERIFIKASI CLOSE   → pemeriksa (≠ pemohon) menyetujui atau mengembalikan
```

**Untuk PIC (TL, SPV, Support, Agent, dll.)**
1. Buka **Tugas Saya**. Kartu merah berarti terlambat atau terhambat, kuning berarti tenggat ≤ 2 hari.
2. Klik **Update checklist** untuk membuka action. Centang langkah yang sudah selesai.
3. Gunakan tombol cepat pada kartu action:
   - **Mulai dikerjakan**
   - **Laporkan kendala**: tulis kendalanya, dan atasan langsung melihatnya.
   - **Kendala teratasi**
   - **Tandai selesai**: aktif setelah semua checklist dicentang.

**Untuk pemilik issue (SPV/TL) dan OM**
1. Pantau bagian **"Pantau tim Anda"** di **Tugas Saya**. Bagian ini berisi action anggota tim yang terlambat, terhambat, atau lama tidak di-update.
2. Bantu buka blocker, atau klik **Ingatkan** untuk menyiapkan pesan ke PIC.
3. Saat jadwal evaluasi tiba, klik **Catat evaluasi**, isi angka aktual dan bukti, **lampirkan foto/dokumen bukti** bila ada, lalu pilih keputusan.
4. Bila target tercapai dan semua action selesai, pilih **Ajukan close**. Pemeriksa akan menerima permintaan persetujuan.

**Untuk Analyst / OM / Management**
- Catat issue baru dari hasil analisis data atau interview dengan tombol **+ Issue**.
- Gunakan **Prioritas Action** untuk memutuskan action mana yang didahulukan.
- Gunakan **Dashboard Tim** dan **Laporan Excel** sebagai bahan rapat.

### 2.4 Hak akses per peran

| Peran | Yang bisa dilakukan |
|---|---|
| **Semua pengguna** | Melihat seluruh data, melaporkan issue baru, mengunduh laporan, mengubah profil sendiri. |
| **PIC action** | Memperbarui action miliknya: checklist, status, kendala. PIC tidak bisa memindahkan action ke PIC lain. |
| **Pemilik issue** | Mengelola issue miliknya beserta action-nya, mencatat evaluasi, mengajukan close. PIC action hanya dirinya sendiri atau bawahan langsungnya; pelaksana tanpa bawahan mengerjakan action sendiri. |
| **OM** | Membuat issue untuk bawahan langsung (Koordinator, Analyst, Expert, IT). Mengelola semua issue dan action. Menghapus issue. |
| **Koordinator (SPV)** | Membuat issue turunan untuk Leader di timnya. |
| **Analyst** | Pemantau data: melihat semua, tarik data, export, dan **menulis catatan di issue mana pun**. Tidak mengubah, menambah action, atau menghapus issue milik orang lain. |
| **Management** | Mengelola semua issue dan action. |
| **Pemeriksa issue, OM, Management, Admin** | Menyetujui atau mengembalikan pengajuan close (tidak boleh menyetujui pengajuan sendiri). |
| **Admin** | Semua hal di atas, ditambah **Manajemen Akun**, impor/restore data, dan pembersihan workspace. |

Semua hak di atas **diturunkan dari peran + atasan langsung** tiap akun, bukan disetel per orang. Atasan langsung dipilih dari daftar akun di **Manajemen Akun** (boleh lebih dari satu) dan disimpan sebagai ID akun, jadi mengganti nama tidak memutus struktur. Sebelum menyimpan perubahan atasan/peran, Admin melihat dampaknya (siapa kehilangan hak menugaskan, action aktif yang terdampak). Halaman **Struktur Tim** menampilkan siapa menugaskan siapa, hak per peran, dan peringatan struktur (akun tanpa atasan, atasan nonaktif, Koordinator tanpa bawahan).

Hak akses diperiksa di **server**, bukan hanya di tampilan. Peran diambil dari database, sehingga pengguna tidak bisa menaikkan hak aksesnya sendiri.

### 2.5 Lampiran bukti evaluasi

- Saat **Catat evaluasi**, klik **Pilih foto / dokumen**. Bisa memilih beberapa file sekaligus.
- Jenis file: foto (JPG/PNG/WEBP), PDF, Excel, CSV, Word, PowerPoint, dan TXT.
- Batas: maks. **10 MB per file** dan **10 file per evaluasi**.
- Lampiran tampil di riwayat evaluasi (**Detail issue → 3. Evaluasi Berkala**). Foto muncul sebagai gambar kecil; klik untuk membuka.
- Bukti susulan: klik **Tambah lampiran** pada evaluasi yang sudah tercatat.
- Yang boleh menambah lampiran: owner issue, PIC action-nya, dan pengelola (OM/Management/Admin). Yang boleh menghapus: pengunggahnya atau pengelola issue. **Pengecualian: reviewer issue itu** hanya boleh melihat dan menilai bukti, tidak boleh menambah atau menghapus (pemisahan tugas).
- Tombol tambah lampiran pada riwayat evaluasi hanya muncul di evaluasi terbaru; evaluasi lama hanya menampilkan lampirannya.
- Setelah issue Closed, lampiran terkunci sebagai arsip.
- **Jangan unggah data pribadi nasabah.**

### 2.6 Pengingat & laporan

**Pengingat otomatis harian (email).** Setiap hari kerja pada jam yang diatur (default **Senin–Sabtu 07:30 WIB**), setiap anggota tim menerima satu email berisi:
- **Perlu tindakan Anda:** tugas yang terlambat, jatuh tempo, terhambat, belum di-update, evaluasi jatuh tempo, dan persetujuan close.
- **Pantau tim Anda:** pekerjaan anggota tim yang dieskalasi kepadanya sebagai SPV/TL/OM.

Orang yang tidak punya pengingat hari itu tidak dikirimi email. Isi email sama persis dengan yang tampil di menu **Tugas Saya**.

Admin dan OM mengelolanya di **Reminder & Laporan → Pengingat Otomatis Harian**. Di sana bisa:
- melihat jadwal dan status;
- **melihat pratinjau** email tiap orang;
- **Kirim uji ke email saya** (email milik seorang PIC dikirim ke Anda, bukan ke PIC);
- **Kirim pengingat hari ini sekarang**;
- melihat **riwayat pengiriman** per orang (terkirim, dilewati, atau gagal).

Agar email sampai, setiap akun perlu **email kerja asli**. Akun yang masih memakai email bawaan `@momentum.ops` dilewati dan ditampilkan di panel, sehingga Admin tahu siapa yang belum mengisi. Cara mengaktifkan ada di [3.3](#33-konfigurasi-envlocal).

> Selama server masih di laptop, email hanya terkirim bila aplikasi sedang berjalan. Bila laptop baru dinyalakan setelah jam kirim, email hari itu **dikirim susulan otomatis** dan tidak pernah terkirim dua kali. Setelah aplikasi di-hosting, email terkirim setiap hari tanpa bergantung pada laptop.

**Pengingat manual (WhatsApp):**

- Menu **Reminder & Laporan** → pilih PIC → periksa draf pesan → **Salin Pesan** atau **Buka di WhatsApp** → klik **Catat Sudah Diingatkan ke Riwayat** agar tercatat di riwayat.
- **Rapikan dengan AI:** tombol ini muncul bila Admin mengaktifkan AI di server (lihat [konfigurasi](#33-konfigurasi-envlocal)).
- **Laporan Excel (.xlsx):** berisi sheet Ringkasan, Issue, Action, Evaluasi (termasuk nama file lampiran bukti), dan Checklist. Bisa diunduh oleh semua pengguna dari sidebar atau dari menu Reminder & Laporan.
- **Snapshot JSON:** salinan lengkap workspace untuk arsip. Restore dari JSON hanya bisa dilakukan Admin.

### 2.7 Data selalu sinkron

Setiap perubahan langsung disimpan ke server. Status penyimpanan terlihat di sidebar: *Menyimpan…* lalu *Tersimpan · sinkron otomatis*. Perubahan dari pengguna lain dimuat otomatis setiap 20 detik dan setiap kali tab aplikasi dibuka kembali. Banyak orang bisa bekerja bersamaan tanpa saling menimpa pekerjaan.

---

## 3. Menjalankan aplikasi

### 3.1 Prasyarat

| Kebutuhan | Versi |
|---|---|
| Node.js | 20 atau lebih baru |
| Python | 3.11 atau lebih baru |
| MySQL | 8.x (lokal memakai Laragon di `127.0.0.1:3306`) |

### 3.2 Instalasi pertama kali

```powershell
# 1. Dependensi
npm install
python -m pip install -r backend/requirements.txt

# 2. Buat database & user aplikasi (sekali saja, sebagai root MySQL)
#    Ganti PASSWORD_KUAT dengan password Anda sendiri.
mysql -u root -p -e "CREATE DATABASE momentum_ops CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; CREATE USER 'momentum_app'@'localhost' IDENTIFIED BY 'PASSWORD_KUAT'; GRANT ALL ON momentum_ops.* TO 'momentum_app'@'localhost';"

# 3. Konfigurasi
copy .env.example .env.local     # lalu isi DATABASE_URL dengan password di atas

# 4. Jalankan
npm run dev
```

Buka **http://localhost:3000**. Saat pertama dijalankan, tabel dibuat otomatis dan akun awal dibuat. Daftar akun beserta password awalnya ditulis ke `%USERPROFILE%\.momentum-ops\login-accounts.md`, di luar folder proyek dan tidak masuk Git.

Detail Laragon, koneksi DBeaver, dan daftar tabel ada di [docs/MYSQL_LOCAL.md](docs/MYSQL_LOCAL.md).

### 3.3 Konfigurasi `.env.local`

| Variabel | Wajib | Keterangan |
|---|---|---|
| `DATABASE_URL` | ✅ | `mysql://user:password@host:port/momentum_ops` |
| `PYTHON_API_URL` | – | Alamat backend. Default `http://127.0.0.1:8000`. |
| `APP_UTC_OFFSET_HOURS` | – | Zona waktu untuk menentukan "hari ini". Default `7` (WIB). |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | – | Mengaktifkan tombol **Rapikan dengan AI**. Key hanya dibaca server. |
| `MOMENTUM_UPLOAD_DIR` | – | Folder lampiran bukti. Default `storage/uploads`. **Backup bersama database.** |
| `REMINDER_ENABLED` | – | `true` untuk menyalakan email pengingat harian. |
| `REMINDER_TIME`, `REMINDER_DAYS` | – | Jam kirim (default `07:30`) dan hari kirim (`1`=Senin … `7`=Minggu; default `1,2,3,4,5,6`). |
| `REMINDER_CHANNEL` | – | `email` (kirim sungguhan) atau `log` (uji coba, hanya dicatat di riwayat). |
| `REMINDER_TEST_RECIPIENT` | – | Selama uji coba: **semua** email dialihkan ke alamat ini, tidak ke PIC. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURITY`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | – | Server email untuk pengingat. `SMTP_SECURITY`: `starttls`, `ssl`, atau `none`. |
| `APP_BASE_URL` | – | Link "Buka Momentum Ops" di dalam email. Default `http://localhost:3000`. |
| `TEST_DATABASE_URL` | – | Database khusus test. Default: nama database + `_test`. |
| `SOURCE_PRANPC_URL`, `SOURCE_MOBILE_URL`, `SOURCE_C3MR_URL` | – | Koneksi read-only ke tiga sistem sumber untuk **Data Operasional Live**. Detail di [docs/DATA_LIVE.md](docs/DATA_LIVE.md). |
| `KPI_PULL_MINUTES`, `KPI_PULL_ENABLED`, `KPI_RETENTION_DAYS` | – | Interval tarik KPI (default 60 menit), saklar, dan umur snapshot (default 90 hari). |

**Mengaktifkan email pengingat (langkah aman):**
1. Isi pengaturan SMTP. Untuk Gmail:
   - `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`
   - `SMTP_USER` = alamat Gmail
   - `SMTP_PASSWORD` = **App Password** dari Google Account → Security, bukan password biasa
   - `SMTP_FROM` = alamat yang sama
2. Isi `REMINDER_TEST_RECIPIENT` dengan email Anda dan `REMINDER_ENABLED=true`, lalu jalankan ulang `npm run dev`.
3. Di panel **Pengingat Otomatis Harian**:
   - pilih seorang PIC dan klik **Kirim uji ke email saya**;
   - periksa isi email di kotak masuk Anda.
4. Pastikan setiap anggota tim sudah mengisi email kerja asli (panel menampilkan siapa yang belum).
5. Kosongkan `REMINDER_TEST_RECIPIENT`, lalu jalankan ulang. Sejak saat itu email dikirim ke masing-masing PIC.

### 3.4 Perintah

| Perintah | Fungsi |
|---|---|
| `npm run dev` | **Satu perintah untuk semuanya:** cek MySQL → migrasi → backend (port 8000) → frontend (port 3000). |
| `npm run dev:lan` | Sama, tetapi bisa diakses dari perangkat lain di jaringan yang sama. |
| `npm run build` | Build produksi frontend. |
| `npm start` / `npm run start:lan` | Mode produksi (build otomatis bila belum ada). |
| `npm run dev:web` / `npm run dev:api` | Menjalankan frontend atau backend saja. |
| `npm run db:migrate` | Menjalankan migrasi SQL dan seed akun secara manual. |
| `npm test` | Test frontend (Vitest). |
| `npm run test:backend` | Test backend (pytest, memakai database `_test` terpisah). |
| `npm run test:all` | Semua test. |

> Di PowerShell yang memblokir skrip, gunakan `npm.cmd run dev`.

---

## 4. Panduan developer

### 4.1 Arsitektur

```
Browser (React 19)
   │  fetch /api/*  (cookie HttpOnly "momentum_session")
   ▼
Next.js 15 – frontend/        → halaman + proxy tipis ke Python
   │  HTTP
   ▼
FastAPI – backend/app/         → autentikasi, hak akses, aturan bisnis
   │  PyMySQL (transaksi + SELECT … FOR UPDATE)
   ▼
MySQL 8 – momentum_ops
```

**Prinsip utama:** semua perubahan data dikirim sebagai **command** kecil, misalnya `POST /api/workspace/commands {type, payload}`. Server lalu:
1. mengunci workspace;
2. memeriksa hak akses aktor (berdasarkan data di database);
3. menjalankan aturan bisnis;
4. menyimpan perubahan;
5. menaikkan nomor revisi;
6. mengembalikan workspace terbaru.

Karena itu klien tidak pernah mengirim seluruh workspace, dan dua pengguna tidak saling menimpa.

### 4.2 Struktur folder

```
brainstorm/
├── frontend/                     # Aplikasi Next.js (UI)
│   ├── next.config.mjs
│   ├── postcss.config.mjs        # Tailwind CSS v4
│   ├── jsconfig.json             # alias import "@/..." → frontend/src
│   └── src/
│       ├── app/                  # Routing Next.js (App Router)
│       │   ├── page.jsx          #   halaman utama (cek sesi → WorkspaceApp)
│       │   ├── login/page.jsx    #   halaman login
│       │   ├── layout.jsx, globals.css
│       │   └── api/              #   route handler = proxy ke FastAPI
│       ├── WorkspaceApp.jsx      # Shell aplikasi: navigasi, modal, handler command
│       ├── components/
│       │   ├── layout/           #   AppSidebar, AppTopbar
│       │   └── ui/               #   Modal, ConfirmDialog, DeleteWithReason, Badge, Pagination, UserAvatar
│       ├── features/             # Satu folder per fitur/halaman
│       │   ├── auth/             #   LoginForm
│       │   ├── my-work/          #   Tugas Saya + eskalasi tim
│       │   ├── pic-tasks/        #   Checklist per PIC + tombol status cepat
│       │   ├── issues/           #   Pemetaan, Kanban, detail, form issue, keputusan close
│       │   ├── actions/          #   Matriks prioritas + form action
│       │   ├── evaluation/       #   Agenda evaluasi + form evaluasi
│       │   ├── dashboard/        #   Dashboard Tim
│       │   ├── reminders/        #   Pengingat PIC, WhatsApp, AI, data workspace
│       │   ├── reports/          #   Ekspor Excel
│       │   ├── profile/          #   Menu avatar & pengaturan profil
│       │   └── team/             #   Struktur Tim & Manajemen Akun
│       ├── hooks/useWorkspace.js # State workspace, kirim command, polling revisi
│       └── lib/
│           ├── api/workspaceClient.js   # Fungsi fetch ke /api/*
│           ├── domain/           #   Logika murni (tanpa UI): prioritas, reminder, filter, seed, lampiran
│           └── server/pythonApiProxy.js # Proxy Next.js → FastAPI
│
├── backend/                      # API Python FastAPI
│   ├── requirements.txt
│   ├── migrations/               # File SQL bernomor, dijalankan otomatis berurutan
│   │                             #   (003 = lampiran bukti + riwayat pengingat otomatis)
│   ├── app/
│   │   ├── main.py               #   Membuat app FastAPI + daftar router
│   │   ├── seed.py               #   Migrasi + akun awal (npm run db:migrate)
│   │   ├── core/                 #   config, database, security (hash/sesi), errors
│   │   ├── domain/
│   │   │   ├── rules.py          #   Validasi, status, hak akses per peran
│   │   │   ├── commands.py       #   Semua command workspace (aturan bisnis)
│   │   │   └── reminders.py      #   Aturan pengingat (sama persis dengan opsEngine.js)
│   │   ├── services/             #   auth, user, workspace (baca/simpan), ai,
│   │   │                         #   attachment_service (lampiran), reminder_service
│   │   │                         #   (email harian + penjadwal), notifier (SMTP/log)
│   │   └── api/
│   │       ├── deps.py           #   require_user (cek sesi)
│   │       ├── schemas.py        #   Model request Pydantic
│   │       └── routes/           #   health, auth, users, workspace, attachments, reminders, ai
│   └── tests/                    # pytest (database _test terpisah)
│
├── storage/uploads/              # File lampiran bukti (tidak masuk Git; WAJIB di-backup)
├── scripts/dev-stack.mjs         # Penggerak "npm run dev"
├── docs/                         # MYSQL_LOCAL.md, gambar flowchart
├── .env.example                  # Contoh konfigurasi (salin → .env.local)
├── package.json, vitest.config.mjs
└── README.md
```

### 4.3 Daftar command workspace

`POST /api/workspace/commands` dengan body `{ "type": "...", "payload": {...} }`:

| Command | Siapa | Keterangan |
|---|---|---|
| `issue.save` | Semua (buat) · pengelola (ubah) | Buat atau ubah issue. ID `ISS-###` dibuat server. |
| `issue.delete` | Admin, OM | Hanya issue yang belum closed. Alasan wajib diisi. |
| `issue.decide` | Pemeriksa / OM / Management | `approve` · `reject` · `reopen`. Pemohon tidak boleh menyetujui pengajuannya sendiri. |
| `action.save` | Pengelola issue · PIC (action sendiri) | ID `ACT-###`. PIC tidak bisa mengganti PIC. |
| `action.delete` | Pengelola issue | Alasan wajib diisi. |
| `action.status` | Pengelola · PIC | `todo` · `doing` · `blocked` (kendala wajib diisi) · `done` (semua checklist harus selesai). |
| `checklist.toggle` / `checklist.add` | Pengelola · PIC | Mencentang atau menambah langkah. |
| `evaluation.add` | Pengelola issue | Tanggal evaluasi berikutnya harus setelah hari ini. Keputusan `request` hanya bisa dipilih bila syarat close terpenuhi. |
| `reminder.log` | Semua | Mencatat bahwa PIC sudah diingatkan. |
| `attachment.delete` | Pengunggah · pengelola issue | Menghapus lampiran bukti. Tidak bisa dilakukan setelah issue Closed. |
| `workspace.replace` | Admin | `clean` · `import` · `sample`. Akun pengguna tidak ikut diganti. |

Endpoint lain:
- `GET /api/workspace` dan `GET /api/workspace/revision`
- `POST /api/attachments?issueId=&evaluationId=&name=` (body = isi file) dan `GET /api/attachments/{id}`
- `/api/reminders/automation`: status, `preview`, `test`, `run-today`, `runs/{id}` (Admin & OM)
- `/api/auth/*`: login, logout, me, profile, change-password
- `/api/users/*`: Admin, plus `GET /api/users/{id}/avatar`
- `POST /api/ai/reminder-polish`
- `GET /api/health`

Dokumentasi interaktif tersedia di `http://127.0.0.1:8000/docs` saat backend berjalan.

### 4.4 Menambah fitur

- **Halaman baru:** buat folder di `frontend/src/features/<nama>/`, lalu daftarkan di `navGroups` dan render-nya di `WorkspaceApp.jsx`.
- **Perubahan data baru:**
  1. Tambah fungsi `cmd_<nama>` di `backend/app/domain/commands.py` dan daftarkan di `COMMANDS`.
  2. Panggil dari UI dengan `run('<tipe>', payload)` (dari `useWorkspace`).
  3. Tambah test di `backend/tests/`.
- **Perubahan tabel:** tambah file `backend/migrations/00X_<nama>.sql`. File ini dijalankan otomatis sekali saat `npm run dev`.
- **Logika murni** (perhitungan, filter, reminder) diletakkan di `frontend/src/lib/domain/`, beserta file `.test.js` di sebelahnya.
- Gunakan alias `@/` untuk import, misalnya `import Modal from '@/components/ui/Modal'`.
- Semua modal memakai `components/ui/Modal.jsx`, yang sudah menangani portal, kunci scroll, fokus keyboard, dan Escape.

### 4.5 Testing

```powershell
npm run test:all
```

- **Frontend (Vitest + Testing Library):** logika domain, render halaman, filter, pagination, login, Tugas Saya & eskalasi, lampiran bukti, panel pengingat otomatis.
- **Backend (pytest + MySQL nyata):**
  - login dan pesan error per kolom;
  - hak akses (PUT ditolak, PIC dibatasi);
  - penyimpanan bersamaan;
  - alur penuh issue → action → kendala → checklist → evaluasi → close → reopen;
  - manajemen tim dan restore data;
  - lampiran: jenis/ukuran/isi file, hak akses, penghapusan file;
  - pengingat otomatis: hanya terkirim sekali per hari, eskalasi sampai ke atasan, mode uji, dan SMTP gagal yang dicoba ulang;
  - kesamaan aturan pengingat Python dengan `opsEngine.js` (butuh Node.js).

  Test memakai database **`momentum_ops_test`**, yang **dikosongkan setiap kali test dijalankan**. Database utama tidak tersentuh. Buat sekali saja:

  ```sql
  CREATE DATABASE momentum_ops_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  GRANT ALL ON momentum_ops_test.* TO 'momentum_app'@'localhost';
  ```

---

## 5. Keamanan & data

- Password disimpan sebagai hash **PBKDF2-SHA256**. Sesi memakai token acak dalam cookie **HttpOnly**; yang disimpan di database hanya hash token.
- Semua aturan hak akses dan validasi dijalankan di backend. Tampilan hanya menyembunyikan tombol yang memang tidak boleh dipakai.
- File rahasia tidak masuk Git:
  - `.env.local`
  - folder `%USERPROFILE%\.momentum-ops\` (password MySQL dan password awal akun)
- API key AI dan password SMTP hanya dibaca server dan tidak pernah dikirim ke browser.
- Lampiran hanya menerima jenis file pada daftar izin, dan isi file harus cocok dengan ekstensinya. HTML, SVG, dan file program ditolak. File disajikan dengan `nosniff` dan hanya untuk pengguna yang login.
- **Backup:** salin database **dan** folder `storage/uploads` bersama-sama.
- Akun yang dinonaktifkan Admin langsung tidak bisa login atau mengubah data. Tugas aktifnya dapat diserahkan ke PIC pengganti.
- Data contoh (*sample*) adalah skenario latihan, bukan data realisasi operasional.

---

## 6. Roadmap

- [ ] **Hosting:** pindah ke server (MySQL Straza), HTTPS, dan proses berjalan permanen (lihat bagian akhir [docs/MYSQL_LOCAL.md](docs/MYSQL_LOCAL.md)).
- [x] **Pengingat otomatis terjadwal (email):** ringkasan harian per PIC tanpa klik manual.
- [ ] **Kanal WhatsApp Business API:** kanal kedua untuk pengingat otomatis. Butuh nomor bisnis dan template pesan yang disetujui Meta; tidak boleh memakai library WhatsApp tidak resmi.
- [ ] **Data operasional live (prototipe):** KPI dari PraNPC, Mobile, dan C3MR; issue terhubung ke KPI; angka evaluasi otomatis. Menunggu keputusan PIC soal KPI, frekuensi, dan akses DB produksi.
- [ ] **AI asisten:** ringkasan mingguan otomatis dan saran action berdasarkan riwayat evaluasi.
- [x] Lampiran file bukti (foto/dokumen) pada evaluasi.
- [ ] Saat hosting: pindahkan `storage/uploads` ke penyimpanan server/objek dan jadwalkan backup otomatis.
