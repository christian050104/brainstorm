-- Atasan langsung disimpan sebagai ID akun (dipisah koma), bukan teks nama.
-- NULL = belum dikonversi dari kolom reports_to lama, dikonversi otomatis saat server menyala.
-- Kolom reports_to tetap ada sebagai teks tampilan (nama atasan) dan diisi ulang otomatis.

ALTER TABLE users
  ADD COLUMN manager_ids VARCHAR(400) NULL;
