-- Evidence files attached to evaluations, and the log of automatic daily reminders.
--
-- attachments has no foreign keys to issues/evaluations on purpose: operational records are
-- rewritten (delete + insert) inside each command transaction. Orphaned rows are pruned by the
-- application right after that rewrite, together with their files on disk.

CREATE TABLE IF NOT EXISTS attachments (
  id VARCHAR(40) NOT NULL,
  issue_id VARCHAR(40) NOT NULL,
  evaluation_id VARCHAR(40) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  size_bytes INT UNSIGNED NOT NULL,
  sha256 CHAR(64) NOT NULL,
  storage_key VARCHAR(255) NOT NULL,
  uploaded_by VARCHAR(64) NOT NULL,
  uploaded_at VARCHAR(40) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_attachments_issue (issue_id),
  KEY idx_attachments_evaluation (evaluation_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per scheduled run. The unique key makes the daily digest idempotent even when the
-- app restarts or several backend processes run at once.
CREATE TABLE IF NOT EXISTS reminder_runs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  run_date CHAR(10) NOT NULL,
  run_kind VARCHAR(20) NOT NULL,
  trigger_source VARCHAR(20) NOT NULL,
  triggered_by VARCHAR(64) NULL,
  channel VARCHAR(20) NOT NULL,
  started_at VARCHAR(40) NOT NULL,
  finished_at VARCHAR(40) NULL,
  status VARCHAR(20) NOT NULL,
  sent_count INT UNSIGNED NOT NULL DEFAULT 0,
  skipped_count INT UNSIGNED NOT NULL DEFAULT 0,
  failed_count INT UNSIGNED NOT NULL DEFAULT 0,
  note VARCHAR(500) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_reminder_runs_daily (run_date, run_kind)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reminder_deliveries (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  run_id BIGINT UNSIGNED NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  channel VARCHAR(20) NOT NULL,
  recipient VARCHAR(160) NOT NULL,
  mine_count INT UNSIGNED NOT NULL DEFAULT 0,
  team_count INT UNSIGNED NOT NULL DEFAULT 0,
  status VARCHAR(20) NOT NULL,
  error VARCHAR(500) NULL,
  sent_at VARCHAR(40) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_reminder_deliveries_run (run_id),
  CONSTRAINT fk_deliveries_run FOREIGN KEY (run_id) REFERENCES reminder_runs (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
