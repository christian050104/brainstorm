# Momentum Ops — Aplikasi React Tracking Operasional (`Issue → Action Improvement → Evaluasi`)

Aplikasi web **Full-Stack React (Next.js App Router + React 19 + Tailwind CSS)** terpadu untuk membantu **Operation Manager (OM), Supervisor (SPV), Team Leader (TL), dan Collection Agent** memetakan masalah operasional, memprioritaskan *action improvement* yang paling berdampak, memantau *checklist* terbuka vs *close* di tiap PIC, serta menjaga konsistensi evaluasi **Daily, Weekly, dan Biweekly** lengkap dengan **Reminder** tenggat.

Seluruh kode aplikasi berbasis **komponen React (`.jsx`)** dan dilengkapi penyimpanan *server-side* melalui **Next.js API Route (`/api/workspace` → `data/workspace.json`)** sehingga tidak menggunakan file HTML statis terpisah.


## Flowchart Penggunaan Aplikasi

### Menelusuri dan membaca issue

**Workspace harian per PIC:** halaman Monitoring Progres & Checklist memisahkan **Tugas Saya / tugas satu PIC** dari **Ringkasan Tim**. PIC/Analyst mulai pada tugas PIC aktif; OM/Management mulai pada ringkasan tim jika tidak ada PIC yang dipilih secara khusus. Ringkasan Tim menampilkan PIC yang memiliki penugasan dalam tabel 8 baris per halaman; tombol **Lihat tugas** membuka workspace PIC tersebut.

Daftar tugas default hanya **Perlu dikerjakan**. **Terlambat** dan **Terhambat** adalah penanda untuk tugas aktif yang bisa saling tumpang tindih. **Menunggu verifikasi**, **Action selesai**, dan **Arsip Closed** dipisahkan berdasarkan status action dan issue induknya. Satu checklist yang dicentang tidak memindahkan action ke selesai; action harus ditandai Selesai melalui form update. Tugas pada issue review/Closed terkunci.

Tugas memakai pagination 8 action, pencarian action/issue/checklist, serta urutan perhatian/tenggat/prioritas. Satu checklist tugas dibuka pada satu waktu. PIC dapat mencentang langkah, menambah checklist, membuka **Update status / kendala**, atau masuk ke modal detail issue untuk evaluasi. Hak ubah mengikuti **Peran Aktif**, bukan sekadar nama PIC yang dipilih. **Siapkan pengingat PIC** membuka draf pengingat untuk PIC tersebut, bukan mengirim pesan otomatis.

- **Papan Alur:** tinggi kolom dibatasi dan hanya daftar kartu di dalamnya yang dapat digulir; judul status serta navigasi halaman tetap terlihat. Tiap status memiliki pagination sendiri, default **8 kartu**, dengan pilihan **4 / 8 / 12 kartu**. Berpindah halaman pada satu kolom tidak mengubah kolom lain. Klik chip status untuk fokus pada satu status dengan area kartu lebih lebar, atau **Semua Status** untuk kembali. Tersedia **Hanya terlambat**, urutan prioritas/tenggat/update terbaru, serta **Reset semua filter**. Angka keterlambatan menghitung tenggat issue sebelum hari ini dan mengecualikan Closed. Filter/pengurutan baru mengembalikan pagination ke halaman pertama. Klik kartu untuk modal detail; menutup modal mempertahankan halaman dan posisi daftar kartu.
- Kartu menampilkan ID/prioritas, judul, PIC, satu progres checklist, aktual terhadap target jika sudah dievaluasi, dan tenggat. Sumber temuan, ritme, lokasi, dan rincian indikator tersedia pada modal detail. Checklist dan pencapaian hasil tetap dibedakan; hasil tanpa evaluasi ditulis **Hasil belum diukur**.
- **Detail issue:** klik judul atau kartu issue dari dashboard, register, Kanban, peta, atau matriks untuk membuka **modal Detail Issue** di atas halaman saat ini. Tutup melalui tombol X, **Tutup Detail**, atau Escape. Halaman, filter, kategori terpilih, dan posisi scroll tetap dipertahankan. Tombol ubah issue/action, evaluasi, dan keputusan membuka form; setelah form ditutup atau disimpan, modal detail ditampilkan kembali.
- **Peta Sebaran:** klik kategori, lokasi/site, akar masalah, atau sumber temuan untuk membuka **modal daftar issue**, tanpa scroll otomatis ke bagian bawah halaman. Kelompok kosong tidak dapat diklik. Daftar mengikuti seluruh filter aktif, termasuk status, dan memakai pagination 8 baris. Klik judul issue untuk membuka modal detail di atasnya; menutup detail mengembalikan modal daftar. Tombol **Kembali ke Peta**, X, Escape, atau klik latar modal daftar mengembalikan peta dengan filter yang sama.
- **Prioritas & Dampak Action:** empat kuadran tampil 2×2 pada layar lebar dan satu kolom pada layar kecil. Tinggi panel dibatasi; header dan pagination tetap terlihat ketika daftar kartu digulir. Default 4 action per halaman kuadran, bisa diubah menjadi 8; pagination tiap kuadran berdiri sendiri. Klik chip kuadran untuk fokus pada satu kelompok. Cari berdasarkan ID/judul action, issue, PIC, lokasi, estimasi, atau checklist; gabungkan dengan filter PIC. Default menyembunyikan action selesai dan issue Closed; centang **Sertakan action selesai / issue Closed** untuk menyertakannya. Kartu menunjukkan ID, prioritas issue, judul action, PIC, dampak/effort, estimasi, satu progres checklist, status, dan tenggat. Klik kartu untuk membuka modal detail issue. **Reset filter matriks** mengembalikan semua pengaturan matriks ke default.

Pencarian mencakup seluruh data sebelum pagination: ID/judul issue, lokasi/kategori, sumber temuan, akar masalah, indikator, nama/jabatan PIC, judul/ID action, blocker, langkah berikutnya, serta teks checklist. Kata kunci dapat digabung dengan spasi (semuanya harus cocok), tidak membedakan kapital/aksen, dan ID seperti `ISS-001` atau `iss001` menghasilkan issue yang sama. Tombol **Hapus pencarian** hanya mengosongkan kata kunci.

Pada Papan Alur, status dipilih lewat chip di atas kolom; dropdown status ganda dihapus. Pilihan ini tersinkron dengan status pada Register/Peta saat berpindah tampilan. Filter sumber, kategori, PIC terkait, prioritas, kata kunci, dan keterlambatan digabung dengan aturan AND. **PIC terkait** berarti pemilik issue, pemeriksa, atau PIC action; daftar hanya menawarkan anggota yang memiliki keterkaitan pada workspace. Ringkasan hasil mengikuti seluruh filter aktif, termasuk fokus status dan keterlambatan. **Reset semua filter** sekaligus mengembalikan pencarian, dropdown, status, keterlambatan, urutan, dan ukuran halaman ke default. Mengubah filter/urutan mengembalikan halaman dan scroll dalam kolom ke awal.

### Komponen modal bersama

Semua modal memakai `src/components/ConfirmationModal.jsx`: daftar kelompok Peta Sebaran, detail issue, form issue/action/evaluasi, keputusan close, ekspor, dan konfirmasi tindakan. Isi ditentukan melalui `children`; tidak perlu membuat overlay atau penguncian scroll baru.

```jsx
import { useState } from 'react';
import ConfirmationModal from './ConfirmationModal';

function ContohKontenModal() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Buka informasi</button>
      {open && (
        <ConfirmationModal
          title="Informasi Issue"
          subtitle="Ringkasan dan tindak lanjut"
          onClose={() => setOpen(false)}
          maxWidth="max-w-4xl"
        >
          <div className="p-5">Letakkan konten detail, daftar, atau form di sini.</div>
        </ConfirmationModal>
      )}
    </>
  );
}
```

Properti opsional: `subtitle`, `footer`, `maxWidth`, `id`, dan `closeOnBackdrop` (default `false`, agar form tidak tertutup karena klik latar). Komponen memakai portal ke `document.body`, mengunci scroll, menonaktifkan halaman/modal di belakang, menjaga fokus keyboard, dan mengembalikan fokus ketika ditutup. Untuk modal bertingkat, hanya modal paling atas yang menangani Escape dan Tab.

Flowchart ditampilkan sebagai gambar PNG agar dapat dilihat langsung tanpa dukungan Mermaid. Alur operasional mengikuti **fitur yang tersedia saat ini**; rancangan login ditampilkan terpisah.

### Alur operasional saat ini

![Flowchart penggunaan operasional: pemetaan issue, action, evaluasi, dan verifikasi close](docs/images/alur-operasional.png)

Catatan penggunaan:

- **Pengelola issue:** pemilik issue, Analyst, OM, atau Management. **PIC action** memperbarui pekerjaan yang ditugaskan kepadanya. Persetujuan close memerlukan pemeriksa berwenang yang berbeda dari pemohon.
- **Checklist selesai tidak otomatis menutup issue.** Setelah seluruh checklist dicentang, ubah status action menjadi **Selesai**, ukur hasil, lalu ajukan verifikasi close.
- **Blocked bukan tahap wajib.** Catat kendala ketika muncul; evaluasi tetap dapat dilakukan selama issue masih berjalan, termasuk ketika ada blocker. Penyelesaian kendala dikonfirmasi melalui update action.
- Jika evaluasi memilih **Revisi / Tambah action**, pengelola menindaklanjutinya melalui form action; sistem tidak membuat action revisi secara otomatis. Jika pengajuan close dikembalikan, issue kembali aktif untuk diperbaiki.
- Perubahan disimpan otomatis. Pastikan indikator **Perubahan tersimpan** muncul. Jika terjadi konflik, ekspor Snapshot JSON, lakukan **Sync**, lalu terapkan kembali perubahan yang masih diperlukan.
- Untuk pengingat: buka **Reminder & Tim**, pilih PIC, salin draf, kirim manual melalui WhatsApp/Teams, lalu catat pengingat ke riwayat. Belum ada pengiriman otomatis.
- Evaluasi mengikuti ritme **Daily (1 hari), Weekly (7 hari), atau Biweekly (14 hari)**. Issue yang menunggu verifikasi dipantau terpisah dari jadwal evaluasi berjalan.

### Rencana alur login, admin, dan beberapa peran

**Diagram ini merupakan rancangan pengembangan, belum fitur yang tersedia.** Saat ini belum ada login username/password, admin akun, atau pembatasan peran berdasarkan akun login.

![Rencana flowchart login, admin, dan pemilihan peran aktif; belum diimplementasikan](docs/images/rencana-login-peran.png)

Satu akun dapat memiliki beberapa peran, tetapi hanya satu peran digunakan sebagai konteks aktif pada suatu waktu. Hak mengelola akun tidak otomatis memberikan hak menyetujui close atau bertindak atas nama pengguna lain; izin operasional tetap mengikuti peran yang diberikan.

## Laporan Excel Operasional (.xlsx)

Klik **Unduh Laporan** di sidebar atau **Unduh Laporan Excel (.xlsx)** di menu Reminder & Tim. Setelah ringkasan sumber dan jumlah data muncul, pilih **Unduh Excel (.xlsx)**. File langsung terbuka dengan kolom terpisah tanpa mengatur delimiter atau menjalankan impor CSV.

Laporan memakai tampilan tabel sederhana mengikuti referensi: satu baris kosong di atas, header putih tebal pada baris 2, tombol filter, data mulai baris 3, teks hitam, garis sel abu tipis, serta tinggi baris ringkas. Tidak ada banner judul besar, warna status, atau warna selang-seling. Header dan dua kolom pertama tetap terlihat saat digulir; file dibuka pada sheet Issue. Teks panjang tetap lengkap dalam sel dan dapat dibaca melalui formula bar atau dengan melebarkan kolom/mengaktifkan Wrap Text. Tanggal, angka, dan persentase disimpan sesuai jenis datanya. Waktu snapshot tersedia pada Ringkasan dan footer cetak; cetakan landscape mengulang header.

| Sheet | Isi dan cara membaca |
|---|---|
| **Ringkasan** | Nama workspace, jumlah issue aktif/closed, action, keterlambatan, pengajuan close, jumlah evaluasi, waktu snapshot, dan panduan membaca. Total dihitung langsung dari data, tanpa menghitung ulang issue karena memiliki banyak action. |
| **Issue** | Satu baris per issue, termasuk issue tanpa action: judul, prioritas/status, lokasi, pemilik/pemeriksa, tenggat, ritme evaluasi, indikator, baseline, aktual terbaru, arah/target/satuan, progres checklist, sumber temuan, bukti awal, dan syarat close. |
| **Action** | Satu baris per action: ID Issue terkait, PIC, tenggat/status, dampak/effort, kuadran prioritas, hasil yang diharapkan, jumlah checklist selesai/belum selesai, persentase progres, blocker, langkah berikutnya, dan waktu update. |
| **Evaluasi** | Seluruh evaluasi yang tercatat: ID Issue, indikator, aktual/satuan, pengamatan, bukti, keputusan, pencatat, waktu pencatatan, dan jadwal berikutnya. |
| **Checklist** | Satu baris per item: ID Action dan ID Issue terkait, PIC, teks langkah, status selesai/belum selesai, dan tenggat action. |

**Tujuan:** bahan rapat, follow-up PIC, dan arsip progres. Data berasal dari pencatatan dan pembaruan yang sudah tersimpan di server aplikasi (`data/workspace.json` melalui `/api/workspace`), bukan penarikan transaksi pembayaran/kunjungan dari sistem lain. Data bawaan workspace adalah skenario awal, bukan bukti realisasi operasional yang telah diverifikasi.

**Cakupan:** seluruh data termasuk issue closed, tanpa mengikuti filter, pagination, PIC aktif, atau periode rapat di layar. Aplikasi menunggu antrean penyimpanan selesai lalu membaca data server; perubahan lokal yang gagal disimpan tidak masuk laporan. Jika server tidak dapat diakses, unduhan dinonaktifkan. Data file sesuai snapshot yang diringkas pada dialog, sehingga perubahan setelahnya memerlukan unduhan ulang.

Aktual kosong berarti belum ada evaluasi; aktual **0** tetap angka nol. Target tetap angka, dengan arah dan satuan pada kolom terpisah. Tanggal memakai format tanggal Excel; waktu snapshot/update ditampilkan dalam **WIB**. Teks pengguna disimpan sebagai teks, bukan formula Excel. Riwayat audit tidak disertakan; gunakan **Ekspor Snapshot Tim (JSON)** untuk salinan workspace lengkap.

Gunakan **Unduh Laporan** untuk menghasilkan file Excel .xlsx terbaru dari data tersimpan. Ekspor CSV lama sudah dihapus; laporan dibuat langsung saat diunduh, tanpa menyimpan salinan statis di folder proyek.

## Pembaruan Alur & Tampilan (9 Desember 2026)

Tampilan mengikuti palet referensi Straza: merah untuk identitas dan navigasi aktif, navy untuk teks dan ringkasan, teal untuk progres positif, serta latar abu muda dan kartu putih. Sidebar tetap tersedia di desktop dan menjadi drawer di ponsel. Tabel lebar dapat digeser di dalam panel; dialog memiliki area gulir, navigasi keyboard, tombol Escape, dan pengembalian fokus.

Workspace bawaan berisi **60 issue** (12 kasus inti dan tambahan skenario untuk meninjau papan dengan banyak data), tersebar 12 issue per status. Data workspace yang sudah ada dipertahankan saat penambahan skenario; data tambahan ditandai pada sumber/bukti sebagai skenario awal. Tabel register issue, daftar issue aktif pada dashboard, dan agenda evaluasi menampilkan maksimal **8 baris per halaman**, dengan tombol Sebelumnya/Berikutnya dan rentang baris. Filter mengembalikan daftar ke halaman pertama. Kanban dan peta sebaran tetap menghitung seluruh hasil filter.

Alur penggunaan:

1. **Petakan issue:** dokumentasikan sumber data/interview, pemilik, pemeriksa berbeda, indikator, baseline, target, dan jadwal.
2. **Jalankan action:** tentukan dampak, effort, PIC, tenggat, langkah berikutnya, dan checklist. Status **Terhambat** adalah kondisi eksekusi yang membutuhkan eskalasi, bukan tahap wajib berikutnya.
3. **Evaluasi hasil:** ukur aktual dan lampirkan bukti. Pilih lanjutkan, revisi action, atau ajukan verifikasi. Jadwal evaluasi berikutnya harus setelah hari ini. Filter Daily, Weekly, dan Biweekly hanya menampilkan ritme yang dipilih.
4. **Verifikasi:** pengajuan close membutuhkan seluruh action berstatus selesai, checklist 100%, bukti evaluasi, dan target tercapai. Selama menunggu verifikasi atau setelah closed, issue/action/checklist dikunci. Pemohon tidak dapat menyetujui pengajuannya sendiri. Jika dikembalikan, PIC melanjutkan perbaikan; issue closed dapat dibuka kembali oleh pengelola dengan alasan.

**Arti indikator:** Jadwal Evaluasi Terkendali = jumlah issue berjalan dengan jadwal evaluasi hari ini atau mendatang dibagi jumlah issue berjalan. Issue menunggu verifikasi dan closed dikecualikan. Ini mengukur kondisi jadwal saat ini, bukan kepatuhan historis evaluasi. Progress checklist dan hasil bisnis tetap dipisahkan.

**Penyimpanan bersama:** perubahan disimpan berurutan dan diperiksa terhadap revisi server. Jika pengguna lain sudah menyimpan lebih dahulu, server menolak perubahan lama dengan status 409 sehingga tidak menimpa pekerjaan terbaru. Pesan peringatan muncul dan penyimpanan otomatis dijeda. Ekspor Snapshot JSON melalui menu **Reminder & Tim** untuk mempertahankan perubahan lokal, lalu pilih **Sync**, tinjau data terbaru, dan terapkan kembali perubahan yang diperlukan. Sync saat perubahan belum tersimpan meminta konfirmasi. Sistem ini ditujukan untuk satu proses server Next.js dengan file JSON bersama; beberapa instance server memerlukan database dengan transaksi.

**Pengingat:** deteksi dan penyusunan draf berjalan saat aplikasi dibuka. Salin pesan ke WhatsApp/Teams, kirim secara manual, kemudian catat bahwa PIC sudah diingatkan. Aplikasi belum mengirim pesan otomatis atau menjalankan scheduler. Pemilih Peran Aktif adalah simulasi peran kerja; belum merupakan login pengguna atau autentikasi API.

Validasi: jalankan `npm.cmd test` dan `npm.cmd run build`. Pengujian mencakup logika target, validasi backup/checklist, render komponen React, serta dua penyimpanan bersamaan dan penolakan revisi lama tanpa mengubah data server.

---

## 1. Crosscheck Kebutuhan Senior (Bang Jolly) vs Solusi Aplikasi

| Tantangan / Kebutuhan Operasional | Solusi di Momentum Ops (React + Next.js) | Modul React |
|---|---|---|
| **1. Issue tidak termapping dengan baik** & perlu memanfaatkan **data/tools yang ada + hasil interview (SPV, TL, Agent)** | Setiap issue memetakan **Sumber Temuan** (`Data & Tools Eksisting` seperti OBC/PTP/Payment/Roster/Serah Mobile vs `Interview SPV`, `Interview TL`, `Interview Agent`, `QC/Briefing`), **Lokasi/Site**, **Kategori**, **Akar Masalah**, serta indikator terukur (**Baseline → Target**). Tersedia 3 tampilan: **Tabel Register**, **Papan Kanban**, dan **Peta Sebaran**. | `src/components/IssueMappingView.jsx` |
| **2. Action tidak termapping dengan baik** (*mana yang prioritas dan memiliki dampak lebih besar*) | Selain skor prioritas issue (`P1 / P2 / P3`), setiap **Action** dipetakan menurut **Estimasi Dampak** × **Tingkat Usaha (Effort)** ke dalam matriks kuadran 2×2: **⚡ Quick Win (Prioritas #1)**, **🎯 Major Impact**, **🛠️ Taktis/Rutin**, dan **⏳ Pendukung** agar tim kecil fokus mengerjakan *action* berdampak terbesar lebih dulu. | `src/components/ActionMatrixView.jsx` |
| **3. Evaluasi tidak konsisten** (*harus terpantau Daily, Weekly, Biweekly*) | Setiap issue memiliki ritme evaluasi terjadwal (**Daily 1 hari**, **Weekly 7 hari**, **Biweekly 14 hari**), lengkap dengan **Jadwal Evaluasi Terkendali (%)**, visualisasi tren perubahan angka (**Baseline → Evaluasi #1 → Evaluasi #2 → Target**), dan pemisahan tegas antara *kemajuan checklist aktivitas* vs *pencapaian dampak bisnis*. | `src/components/CadenceEvaluationView.jsx` & `src/components/IssueDetailView.jsx` |
| **4. Tim kecil memegang banyak hal sehingga mudah lupa** (*contoh kasus permintaan pemenuhan SDM Lokasi A yang tidak terpantau oleh OM/SPV/TL*) | Tersedia **Kartu Skor & Workspace per PIC** yang memisahkan secara eksplisit jumlah **Checklist Belum Close (Terbuka)** vs **Checklist Sudah Close (Selesai)**, status keterlambatan, dan catatan kendala (*blocker* menunggu HR/IT) agar setiap TL & SPV tahu tanggung jawab masing-masing. | `src/components/PicChecklistView.jsx` |
| **5. Pengingat berbasis AI untuk mengingatkan PIC masing-masing** & semua terdokumentasi | **AI Reminder Studio** otomatis mendeteksi *action* lewat tenggat, H-2 tenggat, *blocked*, belum *update* melewati ritme, serta evaluasi jatuh tempo — lalu menyusun draf pesan **WhatsApp / Microsoft Teams** personal per PIC maupun rekap grup pagi dalam 1 klik, serta mencatat pengiriman pengingat ke **Riwayat Audit**. | `src/components/AiReminderCollabView.jsx` |
| **6. Mudah dipakai tracking bersama oleh Analis & OM** | Data tersimpan otomatis di database server (`data/workspace.json`) melalui API `/api/workspace`. Dapat dibuka bersama lewat jaringan kantor/Wi-Fi (`npm run dev:lan`), dilengkapi tombol **Sync**, **Kelola Daftar PIC Tim Asli**, **Unduh Laporan Excel (`.xlsx`)**, **Ekspor/Impor Snapshot (`.JSON`)**, serta tombol **Mulai Workspace Kosong**. | `src/app/api/workspace/route.js` & `src/App.jsx` |

---

## 2. Cara Menjalankan Aplikasi React

### Prasyarat
Pastikan **Node.js LTS (v20 atau v22+)** sudah terpasang di komputer Anda. Jika belum terpasang di Windows, jalankan perintah ini satu kali di terminal lalu buka ulang terminal:
```powershell
winget install OpenJS.NodeJS.LTS
```

### Langkah Menjalankan (Mode Development)
1. Masuk ke folder proyek dan pasang dependensi:
   ```powershell
   cd D:\brainstorm
   npm install
   ```
   *(Catatan PowerShell Windows: jika muncul pembatasan ExecutionPolicy untuk skrip `.ps1`, gunakan `npm.cmd install` dan `npm.cmd run dev`, atau jalankan lewat Command Prompt `cmd`).*

2. Jalankan aplikasi React:
   ```powershell
   npm run dev
   ```
3. Buka browser ke **`http://localhost:3000`**.

### Tracking Bersama secara Live di Jaringan Kantor / Wi-Fi (LAN)
Karena aplikasi ini menggunakan **Next.js API Route (`/api/workspace`)** yang menyimpan data langsung ke `data/workspace.json`, Anda dan Bang Jolly bisa mengakses **workspace yang sama secara bersamaan** dalam satu jaringan Wi-Fi/LAN kantor:
1. Jalankan server dengan mode LAN:
   ```powershell
   npm run dev:lan
   ```
   *(Atau untuk performa produksi: `npm run build` lalu `npm run start:lan`)*.
2. Cek IP komputer Anda (`ipconfig`, misalnya `192.168.1.25`).
3. Bang Jolly cukup membuka **`http://192.168.1.25:3000`** dari laptop beliau — setiap penambahan *issue*, centang *checklist* PIC, maupun catatan evaluasi langsung tersimpan di server dan bisa disegarkan kapan saja dengan tombol **Sync** di kanan atas.

### Menjalankan Unit Test
```powershell
npm test
```

---

## 3. Struktur Organisasi Area 1 & Peran Aktif (`Telkomsel Segment 3 × Infomedia`)

Pemilih **Peran Aktif** di kanan atas serta menu **Organization Setup** sudah disesuaikan penuh dengan struktur organisasi resmi Area 1 (dengan **Jhon** sebagai **Analyst**):

- **Steering & Operation Management**:
  - **Astri Dewi Lestari** — *VP Telkomsel Operation*
  - **Firdaus Juliansyah** — *Manager Operation Telkomsel Segment 3*
  - **Jolly Fitrah Biltomi** — *Operation Manager*
- **Functional Analyst, Expert & IT Support**:
  - **Jhon** — *Analyst* *(Peran Aktif default)*
  - **Tri** — *OBC Expert*
  - **Wawan** — *IT Development*
- **Koordinator Area 1 & Admin Support Medan**:
  - **Harry Kurniawan R** — *Koordinator HH Area 1*
  - **Azhrina N** — *Koordinator Mobile Area 1*
  - **Rahmat Setiawan** & **Ismail** — *Admin Support Medan*
- **Operational Leaders (3 Stream Area 1)**:
  - **CTB Household**: **Antra** (*Sumbagut*), **M Ridho** (*Sumbagteng*), **Ricky** (*Sumbagsel*)
  - **OBC Dunning Area 1**: **Apul** (*OBC Mobile Mdn & OBC HH Mdn*)
  - **Mobile Visitor**: **Hamzah** (*Sumbagut*), **M Arif Y** (*Sumbagteng*), **Chea** (*Sumbagsel*)

### Panduan Simulasi Studi Kasus Pemenuhan SDM (`ISS-001`)

Saat aplikasi dijalankan, database `data/workspace.json` terisi dengan **12 kasus contoh operasional Area 1** (termasuk skenario pemenuhan SDM OBC Dunning Medan):

1. **Lihat Posisi di Dashboard (`Jhon — Analyst` / `Jolly Fitrah Biltomi — Operation Manager`)**:
   - Buka **`ISS-001: Pemenuhan SDM kurang 3 agent aktif di OBC Dunning Medan (OBC Mobile & OBC HH)`** berstatus **P1**.
   - Terlihat *Baseline* **7 orang**, *Target* **10 orang**, dan hasil *Evaluasi Mingguan #1* baru mencapai **8 orang** (progres dampak 33%), sementara `ACT-001` terlambat H+1 menunggu konfirmasi kandidat *batch* ke-2 dari HR.
2. **Cek Transparansi Checklist Leader & Koordinator**:
   - Buka menu **Checklist per PIC**, klik kartu **`Apul` (Leader OBC Dunning)**: terlihat **2 checklist CLOSE** dan **1 checklist BELUM CLOSE** (*Follow-up kepastian nama & tanggal masuk kandidat batch ke-2 dari HR*).
   - Klik kartu **`Azhrina N` (Koordinator Mobile Area 1)**: terlihat **1 checklist CLOSE** dan **3 checklist BELUM CLOSE** (interview gelombang 2, aktivasi dialer & briefing bersama Tri OBC Expert, verifikasi 10 agent di roster Admin Support Medan).
3. **Kirim AI Reminder ke PIC**:
   - Klik tombol **Ingatkan** pada kartu `Apul` (atau buka menu **AI Reminder & Tim**).
   - Sistem langsung menyusun pesan WhatsApp siap kirim berisi daftar *checklist* yang belum *close* beserta tenggatnya. Klik **Salin Pesan ke WhatsApp / Teams**, lalu klik **Catat Sudah Diingatkan ke Riwayat**.
4. **Simulasikan Penyelesaian & Verifikasi Close**:
   - Ubah **Peran Aktif** di kanan atas (atau lewat menu **Organization Setup**) menjadi **`Apul — Leader OBC Dunning`**, centang sisa *checklist* `ACT-001` → ubah status menjadi **Selesai**.
   - Ubah **Peran Aktif** menjadi **`Azhrina N — Koordinator Mobile Area 1`**, centang seluruh *checklist* `ACT-002` → ubah status menjadi **Selesai**, lalu klik **Catat Evaluasi Hasil** (`10` orang) dan pilih **Ajukan Verifikasi Close**.
   - Ubah **Peran Aktif** ke **`Jolly Fitrah Biltomi — Operation Manager`**, periksa bukti evaluasi, lalu klik **Setujui Close**.

*(Untuk mencoba alur persetujuan Close dengan cepat, Anda juga bisa langsung membuka **`ISS-005`** yang sudah berstatus **Menunggu Verifikasi Close**).*

---

## 4. SOP / Ritme Tracking Bersama (Playbook Operasional)

Gunakan ritme 3 lapis berikut agar tim tetap disiplin tanpa kehilangan fokus operasional harian:

### A. Ritme Harian — *Daily Check-in* (10–15 Menit · TL & Agent / PIC)
- **Menu yang dibuka:** **Checklist per PIC** → filter **`Belum Close (Terbuka)`** dan **`Terlambat / Terhambat`**.
- **Agenda:**
  1. PIC mencentang langkah *checklist* yang sudah selesai hari itu.
  2. Jika tertahan pihak lain (misal menunggu HR atau IT Data), ubah status *action* menjadi **Terhambat** dan tulis jelas *blocker*-nya agar segera terlihat di radar SPV & OM.
  3. Salin draf dari **AI Reminder & Tim** ke grup WhatsApp operasional pagi.

### B. Ritme Mingguan — *Weekly Evaluation* (30–45 Menit · SPV & TL)
- **Menu yang dibuka:** **Prioritas & Dampak Action** lalu **Evaluasi Berkala → Weekly (SPV)**.
- **Agenda:**
  1. Pastikan seluruh *action* di Kuadran #1 (**⚡ Quick Win**) berjalan lancar tanpa hambatan.
  2. Klik **Catat Evaluasi** pada setiap issue mingguan: bandingkan angka **Aktual Minggu Ini** terhadap **Baseline** dan **Target**.
  3. Bila angka belum bergerak mendekati target meskipun *checklist* berjalan, pilih keputusan **Revisi / Tambah Action Baru**.

### C. Ritme Dua Mingguan — *Biweekly Strategic Review* (45–60 Menit · OM & SPV)
- **Menu yang dibuka:** **Dashboard OM & Tim** lalu **Evaluasi Berkala → Biweekly (OM)**.
- **Agenda:**
  1. Tinjau **Jadwal Evaluasi Terkendali (%)** dan penyelesaian masalah `P1`.
  2. Putuskan eskalasi lintas divisi untuk seluruh item berstatus **Terhambat**.
  3. Verifikasi bukti hasil dan setujui **Close** pada issue yang targetnya sudah tercapai.
  4. Klik **Unduh Laporan** di sidebar kiri bawah untuk mengunduh rekap seluruh issue dan action tersimpan pada saat laporan diambil. File ini tidak otomatis memfilter periode dua mingguan.

---

## 5. Beralih ke Data Operasional Nyata

Saat siap mulai memakai aplikasi ini untuk pekerjaan tim sesungguhnya:
1. Buka menu **AI Reminder & Tim** → bagian **Daftar PIC & Struktur Tim Operasional**.
2. Tambahkan nama-nama SPV, TL, dan Agent asli beserta lokasi/site masing-masing.
3. Klik **Mulai Workspace Kosong (Data Tim Nyata)** — seluruh kasus simulasi akan dihapus dari `data/workspace.json`, sementara daftar anggota tim Anda tetap dipertahankan.
4. **Catatan Keamanan Data Collection:** Jangan memasukkan data pribadi/PII nasabah (nama debitur, nomor HP, NIK, nomor rekening). Cukup cantumkan angka agregat dan kode laporan/tiket internal.

---

## 6. Struktur Proyek React (Next.js App Router)

```text
D:\brainstorm
├── package.json                        # Skrip Next.js (dev, dev:lan, build, start, test)
├── next.config.mjs                     # Konfigurasi Next.js
├── postcss.config.mjs                  # Konfigurasi Tailwind CSS v4
├── vitest.config.mjs                   # Konfigurasi Vitest untuk komponen React & domain
├── data/
│   └── workspace.json                  # Database JSON persisten di sisi server (dibuat otomatis)
└── src/
    ├── App.jsx                         # State klien utama, sinkronisasi API & navigasi modul
    ├── app/
    │   ├── layout.jsx                  # RootLayout React (menggantikan dokumen HTML statis)
    │   ├── page.jsx                    # Server Component pemuat data awal workspace
    │   ├── globals.css                 # Styling Tailwind CSS & media cetak laporan
    │   └── api/
    │       └── workspace/
    │           └── route.js            # Endpoint REST API (GET & PUT) penyimpanan workspace
    ├── domain/
    │   ├── opsEngine.js                # Mesin aturan bisnis: skor prioritas, kuadran dampak, evaluasi, AI draft
    │   ├── seedData.js                 # Data simulasi operasional (termasuk kasus SDM Lokasi A) & workspace bersih
    │   ├── workspaceStore.js           # Modul baca/tulis atomik database JSON server
    │   └── opsEngine.test.js           # Pengujian unit & render seluruh komponen React (Vitest)
    └── components/
        ├── Badge.jsx                   # Komponen badge status, prioritas, kuadran & dual progress bar
        ├── DashboardView.jsx           # Dashboard OM, KPI interaktif, peta siklus & tabel PIC
        ├── IssueMappingView.jsx        # Register issue, papan Kanban & analitik sumber data/interview
        ├── IssueDetailView.jsx         # Workspace 360° detail issue, checklist, tren evaluasi & kontrol close
        ├── ActionMatrixView.jsx        # Matriks 2x2 Prioritas & Estimasi Dampak Action (Quick Win vs Major Impact)
        ├── PicChecklistView.jsx        # Kartu skor PIC & filter checklist terbuka vs sudah close
        ├── CadenceEvaluationView.jsx   # Jadwal & skor konsistensi evaluasi Daily, Weekly, Biweekly
        ├── AiReminderCollabView.jsx    # Studio AI Reminder WhatsApp/Teams, kelola PIC & ekspor Excel/JSON
        └── Modals.jsx                  # Dialog form tervalidasi untuk Issue, Action, Evaluasi & Keputusan Close
```
