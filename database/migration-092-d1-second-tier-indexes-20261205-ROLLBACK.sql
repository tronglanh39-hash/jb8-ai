-- ROLLBACK for migration 092 (D1 second-tier covering indexes, 2026-12-05)
-- Drops the three indexes created by migration-092. Safe: indexes only,
-- no data changes. Re-running migration 092 afterwards recreates them.

DROP INDEX IF EXISTS idx_pt_locale_status;
DROP INDEX IF EXISTS idx_eut_update_status;
DROP INDEX IF EXISTS idx_eut_locale_status_update;
