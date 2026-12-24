-- 2026_12_24_001_users_otp_attempt_limit.sql
--
-- WHY
-- ───
-- A 6-digit OTP can be guessed by brute force: the only limit was the per-IP
-- rate limiter, which does not stop a patient attacker. This adds a per-account
-- attempt counter and a lockout timestamp.
--
-- WHAT THIS DOES
-- ──────────────
--   otp_attempts      : wrong codes submitted against the current OTP.
--   otp_locked_until  : while set and in the future, no OTP can be verified or
--                       issued for the account. Set after 5 wrong codes.
--
-- Both columns are additive and have safe defaults (0 / NULL). Existing rows
-- and existing users are not modified in any other way, and rolling the CODE
-- back leaves these columns harmlessly unused.
--
-- RUN BEFORE DEPLOYING the backend. The backend now writes to these columns;
-- without them, login and OTP saves fail with an SQL error.
--
-- PRE-CHECK (should return 0 rows; if it returns a row, skip the ALTER):
--   SELECT COLUMN_NAME FROM information_schema.COLUMNS
--    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users'
--      AND COLUMN_NAME IN ('otp_attempts', 'otp_locked_until');
--
-- ROLLBACK
-- ────────
--   ALTER TABLE `users` DROP COLUMN `otp_locked_until`, DROP COLUMN `otp_attempts`;
--   (Only needed if the schema must be returned exactly to its old shape. The
--    previous code runs fine with these columns present.)

ALTER TABLE `users`
  ADD COLUMN `otp_attempts`     TINYINT UNSIGNED NOT NULL DEFAULT 0    AFTER `otp_expires_at`,
  ADD COLUMN `otp_locked_until` DATETIME         NULL DEFAULT NULL     AFTER `otp_attempts`;
