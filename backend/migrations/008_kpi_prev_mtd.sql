-- Pembanding "bulan lalu, tanggal sama" (MTD setara) untuk KPI yang tanggal bayarnya diketahui.
-- prev_value = nilai KPI periode sebelumnya, dihitung sampai tanggal yang setara dengan
-- tanggal bayar terakhir di periode berjalan (aturan sama dengan dashboard PraNPC / Mobile).
ALTER TABLE kpi_snapshots
  ADD COLUMN prev_value DOUBLE NULL;
