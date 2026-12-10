# MySQL Lokal & Backend Python untuk Momentum Ops

Lingkungan full-stack **React (Next.js) + Python (FastAPI) + MySQL 8.4.3** sudah aktif dan terintegrasi penuh:

| Komponen | Nilai |
|---|---|
| Frontend Web | Next.js 15 (`http://localhost:3000`, halaman Login di `/login`) |
| Backend API | Python FastAPI + Uvicorn (`http://127.0.0.1:8000`) |
| Database Lokal | Laragon MySQL Community Server 8.4.3 (`D:\laragon`) |
| Host & Port DB | `127.0.0.1:3306` |
| Nama Database | `momentum_ops` (`utf8mb4` / `utf8mb4_unicode_ci`) |
| User Aplikasi DB | `momentum_app` |
| Password DB Lokal | Lihat `%USERPROFILE%\.momentum-ops\mysql-app.ini` |
| Akun Login Aplikasi | Lihat `%USERPROFILE%\.momentum-ops\login-accounts.md` |

---

## 1. Cara Menjalankan Seluruh Stack (1 Perintah)

Dari folder proyek `D:\brainstorm`, cukup jalankan:

```powershell
npm.cmd run dev
```

Perintah `npm.cmd run dev` (`scripts/dev-stack.mjs`) secara otomatis akan:
1. Memeriksa apakah MySQL lokal (`127.0.0.1:3306`) sudah aktif; jika belum, otomatis menyalakan `D:\laragon\start-momentum-mysql.cmd`.
2. Menjalankan seluruh migrasi SQL di `backend/migrations/` yang belum diterapkan, lalu memastikan akun awal ada (`python -m backend.app.seed`, sama dengan `npm run db:migrate`).
3. Menjalankan backend **Python FastAPI** di `http://127.0.0.1:8000`.
4. Menjalankan frontend **Next.js** di `http://localhost:3000`.

Buka **`http://localhost:3000`** — Anda akan langsung diarahkan ke halaman **Login** jika belum memiliki sesi aktif.

---

## 2. Daftar Tabel Relasional di DBeaver (`momentum_ops`)

Seluruh data aplikasi sekarang disimpan secara relasional di MySQL (bukan lagi di file JSON):

1. `users` — 17 akun organisasi Area 1 (`username`, `password_hash` PBKDF2-SHA256, `name`, `title`, `role`, `channel`, `site`, `is_active`).
2. `auth_sessions` — sesi login aktif dengan token ter-hash SHA-256 (`HttpOnly` cookie).
3. `issues` — daftar 60 issue operasional beserta baseline, target, arah, skor prioritas, jadwal review, dan data verifikasi penutupan (`closure_*`).
4. `actions` — rencana tindakan perbaikan terhubung ke `issues.id` dan `users.id` (`pic_id`), lengkap dengan estimasi dampak & effort.
5. `action_checklists` — item checklist terbuka vs *close* terhubung ke `actions.id`.
6. `evaluations` — riwayat pengukuran aktual berkala (*Daily, Weekly, Biweekly*) beserta bukti dan keputusan.
7. `audit_logs` — jejak dokumentasi seluruh perubahan beserta waktu dan pelaku.
8. `workspace_meta` — metadata workspace dan nomor revisi. Setiap command mengunci baris ini (`SELECT … FOR UPDATE`) sehingga perubahan dari banyak pengguna diproses berurutan tanpa saling menimpa.
9. `schema_migrations` — daftar versi file migrasi SQL yang telah diterapkan.
10. `attachments` — metadata lampiran bukti evaluasi (nama file, jenis, ukuran, hash SHA-256, pengunggah). Isi file disimpan di folder `storage/uploads` (atau `MOMENTUM_UPLOAD_DIR`), **bukan** di database. Backup keduanya bersama-sama.
11. `reminder_runs` — satu baris per pengiriman pengingat otomatis. Kunci unik (tanggal, jenis) menjamin email harian hanya terkirim sekali per hari.
12. `reminder_deliveries` — hasil per penerima: terkirim, dilewati (email masih bawaan), atau gagal beserta alasannya.

### Koneksi DBeaver Lokal
- **Host:** `127.0.0.1` | **Port:** `3306` | **Database:** `momentum_ops` | **Username:** `momentum_app`
- **Password:** lihat baris `password=` pada `%USERPROFILE%\.momentum-ops\mysql-app.ini`
- *(Terpisah sepenuhnya dari tunnel Straza `127.0.0.1:3307`).*

---

## 3. Akun Login Aplikasi & Super Admin (`admin`)

- **Akun Super Admin Khusus (`username: admin`)**:
  - Memiliki akses penuh ke seluruh fitur operasional (*issue, action, checklist, evaluasi, close, laporan Excel, reset/impor workspace*) **ditambah** menu khusus **Manajemen Akun & Tim** di sidebar kiri.
  - Melalui menu **Manajemen Akun & Tim**, `admin` dapat:
    1. **Tim Baru:** Menambah akun anggota tim baru lengkap dengan username, password, role wewenang, jabatan spesifik, channel (`CTB Household`, `OBC Dunning`, `Mobile Visitor`, dll.), regional/lokasi, dan atasan.
    2. **Perubahan Struktur Tim:** Mengedit nama, username, mutasi jabatan/role, perpindahan channel/regional, atau mereset password PIC (otomatis tersinkron ke bagan **Organization Setup**).
    3. **Pengurangan Tim:** Menonaktifkan akun (*Offboarding*) disertai **Serah Terima Tugas Aktif otomatis** (*issue* terbuka, *action/checklist* belum selesai, & jadwal *review close* dipindahkan ke PIC pengganti dalam 1 transaksi MySQL tanpa menghapus histori audit lama), mengaktifkan kembali akun, atau menghapus akun permanen.
- Daftar lengkap **18 username** (`admin` + 17 akun organisasi Area 1 seperti `jhon`, `jolly`, `firdaus`, `astri`, `harry`, `azhrina`, `apul`, `tri`, `wawan`, dll.) beserta **password awal lokal** tersimpan aman di luar Git pada:
  `%USERPROFILE%\.momentum-ops\login-accounts.md`
- Setelah login, setiap pengguna dapat mengganti foto, nama, email, dan password sendiri lewat **avatar profil** di kanan atas.

---

## 4. Cara Migrasi ke MySQL Server Straza Nantinya

Saat sudah siap dipindahkan ke server Straza (bersama C3MR, PRANPC, dan My Vista):
1. Buat database baru yang terpisah di MySQL Straza:
   ```sql
   CREATE DATABASE momentum_ops CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
2. Arahkan `DATABASE_URL` pada environment server ke host, port, user, dan password MySQL Straza.
3. Jalankan migrasi tabel:
   ```bash
   python -m backend.app.seed
   ```
4. Jalankan `npm start` (build produksi otomatis bila belum ada, lalu backend + frontend). Untuk server permanen, jalankan backend (`python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000`) dan frontend (`npx next start frontend`) sebagai service, lalu pasang reverse proxy HTTPS di depannya.

---

## 5. Database Test Otomatis (`momentum_ops_test`)

`npm run test:backend` memakai database terpisah yang **seluruh tabelnya dihapus dan dibuat ulang setiap kali test dijalankan**. Database utama `momentum_ops` tidak pernah disentuh. Test menolak berjalan bila nama database tidak berakhiran `_test`.

Buat sekali saja dengan akun root/admin MySQL:

```sql
CREATE DATABASE momentum_ops_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
GRANT ALL ON momentum_ops_test.* TO 'momentum_app'@'localhost';
```

Alamatnya diturunkan otomatis dari `DATABASE_URL` (nama database + `_test`), atau atur `TEST_DATABASE_URL` di `.env.local`.
