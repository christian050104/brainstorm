-- Free-text discussion notes on an issue (separate from the automatic audit log).
-- No foreign keys on purpose: operational records are rewritten (delete + insert) inside each command.

CREATE TABLE IF NOT EXISTS issue_notes (
  id VARCHAR(40) NOT NULL,
  issue_id VARCHAR(64) NOT NULL,
  actor_id VARCHAR(64) NOT NULL,
  note_text VARCHAR(1000) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_issue_notes_issue (issue_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
