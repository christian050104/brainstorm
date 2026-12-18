-- Target resmi dari sistem sumber per cakupan.
-- PraNPC: Target SSL dibagi Total SND. Mobile: 30 persen dari Outstanding.
ALTER TABLE kpi_snapshots
  ADD COLUMN target_value DOUBLE NULL;
