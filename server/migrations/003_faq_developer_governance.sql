-- 003_faq_developer_governance.sql
-- Additive-only migration for Developer-Only FAQ Management & idempotent content pack tracking.
-- Does NOT modify or drop any existing FAQ or operational tables.

CREATE TABLE IF NOT EXISTS faq_developer_auth (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  developer_name TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  claimed_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS faq_content_migrations (
  migration_key TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT ''
);
