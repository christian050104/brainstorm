-- Perangkat HP yang menerima notifikasi push (token Firebase Cloud Messaging per akun).
-- Satu akun boleh punya beberapa HP, satu token hanya milik satu akun (login ulang memindahkannya).

CREATE TABLE IF NOT EXISTS push_devices (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  token VARCHAR(512) NOT NULL,
  platform VARCHAR(16) NOT NULL DEFAULT 'android',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_error VARCHAR(255) NULL,
  UNIQUE KEY uq_push_token (token(255)),
  KEY idx_push_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
