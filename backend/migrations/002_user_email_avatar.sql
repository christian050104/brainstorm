-- Add email and avatar_url columns to users table for email-based login & profile photo management

ALTER TABLE users
  ADD COLUMN email VARCHAR(160) NULL AFTER username,
  ADD COLUMN avatar_url MEDIUMTEXT NULL AFTER reports_to;

UPDATE users
SET email = CONCAT(username, '@momentum.ops')
WHERE email IS NULL OR email = '';

ALTER TABLE users
  MODIFY COLUMN email VARCHAR(160) NOT NULL,
  ADD UNIQUE KEY uq_users_email (email);
