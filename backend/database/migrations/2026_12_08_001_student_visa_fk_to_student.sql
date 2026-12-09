-- 2026_12_08_001_student_visa_fk_to_student.sql
--
-- WHY
-- ───
-- `student_visa_records.fk_visa_student` still points at `student_Original`,
-- an old copy of the `student` table. Every student created after that copy
-- (id 23006 and up on the 2026-11-03 data) is missing from it, so saving a
-- visa or uploading the visa / passport document fails with error 1452:
--   "Failed to save visa: SQLSTATE[23000] … REFERENCES `student_Original` (`id`)"
--
-- WHAT THIS DOES
-- ──────────────
-- 1. Guard: if a visa row points at a student id missing from `student`,
--    stop and change nothing.
-- 2. Drop fk_visa_student if it points at any table other than `student`.
-- 3. Add fk_visa_student → `student` (`id`) ON DELETE CASCADE if it is missing
--    (same name, column and delete rule as before).
--
-- No rows are changed. Idempotent — a re-run is a no-op.
--
-- IF IT STOPS WITH "Table 'student_visa_fk_blocked_orphan_rows' doesn't exist"
-- Find the rows with:
--   SELECT v.id, v.student_id FROM student_visa_records v
--   LEFT JOIN student s ON s.id = v.student_id WHERE s.id IS NULL;

-- 1. Guard
SET @orphans := (SELECT COUNT(*) FROM `student_visa_records` v
                 LEFT JOIN `student` s ON s.`id` = v.`student_id`
                 WHERE s.`id` IS NULL);
SET @stmt := IF(@orphans > 0, 'SELECT 1 FROM `student_visa_fk_blocked_orphan_rows`', 'SELECT 1');
PREPARE s FROM @stmt; EXECUTE s; DEALLOCATE PREPARE s;

-- 2. Drop the key if it points anywhere but `student`
SET @fk := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS
            WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'student_visa_records'
              AND CONSTRAINT_NAME = 'fk_visa_student' AND REFERENCED_TABLE_NAME <> 'student');
SET @stmt := IF(@fk > 0, 'ALTER TABLE `student_visa_records` DROP FOREIGN KEY `fk_visa_student`', 'SELECT 1');
PREPARE s FROM @stmt; EXECUTE s; DEALLOCATE PREPARE s;

-- 3. Add it back on `student`
SET @fk := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS
            WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'student_visa_records'
              AND CONSTRAINT_NAME = 'fk_visa_student');
SET @stmt := IF(@fk = 0,
  'ALTER TABLE `student_visa_records` ADD CONSTRAINT `fk_visa_student` FOREIGN KEY (`student_id`) REFERENCES `student` (`id`) ON DELETE CASCADE',
  'SELECT 1');
PREPARE s FROM @stmt; EXECUTE s; DEALLOCATE PREPARE s;
