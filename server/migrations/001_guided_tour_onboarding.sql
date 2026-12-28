-- Additive migration: Guided Tour Onboarding Status Persistence (AICON 2027)
-- Safe additive table: does not modify, drop, or affect any existing business tables or data.

CREATE TABLE IF NOT EXISTS guided_tour_onboarding (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  workspace_id TEXT NOT NULL CHECK (
    workspace_id IN (
      'circle',
      'facilitator',
      'business_unit_committee',
      'central_committee_hc'
    )
  ),
  tour_version TEXT NOT NULL,
  status TEXT NOT NULL CHECK (
    status IN ('Not Started', 'In Progress', 'Skipped', 'Completed')
  ),
  started_at TEXT,
  completed_at TEXT,
  skipped_at TEXT,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, workspace_id, tour_version)
);

CREATE INDEX IF NOT EXISTS idx_guided_tour_user_workspace
  ON guided_tour_onboarding (user_id, workspace_id, tour_version);
