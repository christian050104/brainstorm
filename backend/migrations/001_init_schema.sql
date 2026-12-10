-- Momentum Ops — Normalized Relational Schema for MySQL 8.4+
-- Compatible with local Laragon MySQL (momentum_ops) and Straza MySQL hosting.

CREATE TABLE IF NOT EXISTS schema_migrations (
  version VARCHAR(64) NOT NULL,
  applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS workspace_meta (
  id INT NOT NULL DEFAULT 1,
  schema_version INT NOT NULL DEFAULT 2,
  org_version VARCHAR(80) NOT NULL DEFAULT 'telkomsel-infomedia-area1-jhon-v1',
  demo TINYINT(1) NOT NULL DEFAULT 0,
  workspace_name VARCHAR(180) NOT NULL DEFAULT 'Telkomsel Segment 3 × Infomedia — Operation Area 1',
  created_at VARCHAR(40) NOT NULL,
  updated_on_server_at VARCHAR(40) NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) NOT NULL,
  username VARCHAR(64) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  name VARCHAR(120) NOT NULL,
  title VARCHAR(160) NOT NULL DEFAULT '',
  role VARCHAR(32) NOT NULL,
  channel VARCHAR(140) NOT NULL DEFAULT '',
  site VARCHAR(160) NOT NULL DEFAULT '',
  reports_to VARCHAR(160) NOT NULL DEFAULT '',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_username (username),
  KEY idx_users_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash CHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  last_seen_at DATETIME(3) NOT NULL,
  ip_address VARCHAR(64) NOT NULL DEFAULT '',
  user_agent VARCHAR(255) NOT NULL DEFAULT '',
  PRIMARY KEY (token_hash),
  KEY idx_sessions_user (user_id),
  KEY idx_sessions_expires (expires_at),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS issues (
  id VARCHAR(64) NOT NULL,
  title VARCHAR(320) NOT NULL,
  category VARCHAR(100) NOT NULL,
  location VARCHAR(180) NOT NULL,
  source_type VARCHAR(40) NOT NULL,
  source_detail TEXT NOT NULL,
  root_cause VARCHAR(180) NOT NULL,
  owner_id VARCHAR(64) NOT NULL,
  reviewer_id VARCHAR(64) NOT NULL,
  metric VARCHAR(220) NOT NULL,
  baseline DOUBLE NOT NULL,
  target DOUBLE NOT NULL,
  direction VARCHAR(10) NOT NULL,
  unit VARCHAR(40) NOT NULL,
  due_date CHAR(10) NOT NULL,
  impact TINYINT NOT NULL,
  urgency TINYINT NOT NULL,
  readiness TINYINT NOT NULL,
  effort TINYINT NOT NULL,
  evidence TEXT NOT NULL,
  close_criteria TEXT NOT NULL,
  status VARCHAR(24) NOT NULL,
  cadence SMALLINT NOT NULL,
  next_review CHAR(10) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  closure_requested_by VARCHAR(64) NULL,
  closure_requested_at VARCHAR(40) NULL,
  closure_evaluation_id VARCHAR(64) NULL,
  closure_approved_by VARCHAR(64) NULL,
  closure_approved_at VARCHAR(40) NULL,
  closure_note TEXT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_issues_status (status),
  KEY idx_issues_owner (owner_id),
  KEY idx_issues_reviewer (reviewer_id),
  KEY idx_issues_due (due_date),
  CONSTRAINT fk_issues_owner FOREIGN KEY (owner_id) REFERENCES users (id),
  CONSTRAINT fk_issues_reviewer FOREIGN KEY (reviewer_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS actions (
  id VARCHAR(64) NOT NULL,
  issue_id VARCHAR(64) NOT NULL,
  title VARCHAR(320) NOT NULL,
  pic_id VARCHAR(64) NOT NULL,
  due_date CHAR(10) NOT NULL,
  status VARCHAR(24) NOT NULL,
  impact_level VARCHAR(20) NOT NULL,
  effort_level VARCHAR(20) NOT NULL,
  expected_impact TEXT NOT NULL,
  blocker TEXT NOT NULL,
  next_step TEXT NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_actions_issue (issue_id),
  KEY idx_actions_pic (pic_id),
  KEY idx_actions_status (status),
  CONSTRAINT fk_actions_issue FOREIGN KEY (issue_id) REFERENCES issues (id) ON DELETE CASCADE,
  CONSTRAINT fk_actions_pic FOREIGN KEY (pic_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS action_checklists (
  id VARCHAR(96) NOT NULL,
  action_id VARCHAR(64) NOT NULL,
  item_text VARCHAR(500) NOT NULL,
  is_done TINYINT(1) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_checklists_action (action_id),
  CONSTRAINT fk_checklists_action FOREIGN KEY (action_id) REFERENCES actions (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS evaluations (
  id VARCHAR(64) NOT NULL,
  issue_id VARCHAR(64) NOT NULL,
  actual_value DOUBLE NOT NULL,
  observation TEXT NOT NULL,
  evidence TEXT NOT NULL,
  decision VARCHAR(24) NOT NULL,
  next_review CHAR(10) NOT NULL,
  actor_id VARCHAR(64) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_evaluations_issue (issue_id),
  CONSTRAINT fk_evaluations_issue FOREIGN KEY (issue_id) REFERENCES issues (id) ON DELETE CASCADE,
  CONSTRAINT fk_evaluations_actor FOREIGN KEY (actor_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(96) NOT NULL,
  issue_id VARCHAR(64) NOT NULL,
  actor_id VARCHAR(64) NOT NULL,
  log_text TEXT NOT NULL,
  logged_at VARCHAR(40) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_logs_issue (issue_id),
  CONSTRAINT fk_logs_issue FOREIGN KEY (issue_id) REFERENCES issues (id) ON DELETE CASCADE,
  CONSTRAINT fk_logs_actor FOREIGN KEY (actor_id) REFERENCES users (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
