-- Issue form v2
-- Kesiapan (readiness) dan usaha (effort) menjadi opsional, hanya dampak dan urgensi yang wajib.
-- Lokasi terstruktur: region, branch, kanal. Kolom location tetap diisi teks gabungan agar tampilan lama tetap jalan.

ALTER TABLE issues
  MODIFY readiness TINYINT NULL,
  MODIFY effort TINYINT NULL,
  ADD COLUMN region VARCHAR(60) NULL,
  ADD COLUMN branch VARCHAR(80) NULL,
  ADD COLUMN channel VARCHAR(80) NULL;
