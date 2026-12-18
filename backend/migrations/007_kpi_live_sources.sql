-- Data operasional live: KPI ditarik berkala (read-only) dari dashboard PraNPC, Mobile, dan C3MR.
-- kpi_pull_runs  = satu baris per penarikan (otomatis/manual) + status tiap sumber.
-- kpi_snapshots  = nilai KPI per cakupan (area / region / branch) hasil penarikan itu.
-- issues.kpi_*   = issue boleh dihubungkan ke satu KPI + cakupan (opsional).
-- evaluations.actual_source = keterangan bila angka aktual diambil otomatis dari sistem.

CREATE TABLE IF NOT EXISTS kpi_pull_runs (
  id BIGINT NOT NULL AUTO_INCREMENT,
  started_at DATETIME(3) NOT NULL,
  finished_at DATETIME(3) NULL,
  trigger_kind VARCHAR(16) NOT NULL,
  triggered_by VARCHAR(64) NULL,
  status VARCHAR(16) NOT NULL,
  detail_json TEXT NULL,
  PRIMARY KEY (id),
  KEY idx_kpi_runs_started (started_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS kpi_snapshots (
  id BIGINT NOT NULL AUTO_INCREMENT,
  run_id BIGINT NOT NULL,
  pulled_at DATETIME(3) NOT NULL,
  kpi_key VARCHAR(64) NOT NULL,
  scope VARCHAR(160) NOT NULL,
  period VARCHAR(16) NOT NULL,
  value DOUBLE NULL,
  numerator DOUBLE NULL,
  denominator DOUBLE NULL,
  PRIMARY KEY (id),
  KEY idx_kpi_snap_lookup (kpi_key, scope, pulled_at),
  KEY idx_kpi_snap_run (run_id),
  KEY idx_kpi_snap_pulled (pulled_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE issues
  ADD COLUMN kpi_key VARCHAR(64) NULL,
  ADD COLUMN kpi_scope VARCHAR(160) NULL;

ALTER TABLE evaluations
  ADD COLUMN actual_source VARCHAR(255) NULL;
