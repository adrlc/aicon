-- Additive database migration for AICON 2027 Role-Based FAQ System (Panduan Pengguna).
-- Isolated from operational QCC/QCP business tables.
-- Supports Controlled Content Reuse (many-to-many FAQ <-> Workspace with per-workspace category & order),
-- Publication Lifecycle (Draft -> Review -> Published -> Archived), mandatory governance metadata,
-- manageable Search Keywords & Synonyms, safe media references, and immutable version history.

CREATE TABLE IF NOT EXISTS faq_categories (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL CHECK (
    workspace_id IN (
      'circle',
      'facilitator',
      'business_unit_committee',
      'central_committee_hc'
    )
  ),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  display_order INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (workspace_id, name)
);

CREATE TABLE IF NOT EXISTS faqs (
  id TEXT PRIMARY KEY,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  question_type TEXT NOT NULL CHECK (question_type IN ('How-to', 'Troubleshooting', 'Information')),
  search_keywords_json TEXT NOT NULL DEFAULT '[]',
  synonyms_json TEXT NOT NULL DEFAULT '[]',
  tags_json TEXT NOT NULL DEFAULT '[]',
  media_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'Draft' CHECK (
    status IN ('Draft', 'Review', 'Published', 'Archived')
  ),
  content_owner TEXT NOT NULL DEFAULT '',
  reviewer TEXT,
  publisher TEXT,
  last_reviewed_at TEXT,
  next_review_date TEXT,
  source_reference TEXT NOT NULL DEFAULT '',
  content_version TEXT NOT NULL DEFAULT '1.0',
  review_notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS faq_workspace_mappings (
  id TEXT PRIMARY KEY,
  faq_id TEXT NOT NULL REFERENCES faqs(id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL CHECK (
    workspace_id IN (
      'circle',
      'facilitator',
      'business_unit_committee',
      'central_committee_hc'
    )
  ),
  category_id TEXT NOT NULL REFERENCES faq_categories(id),
  display_order INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1,
  UNIQUE (faq_id, workspace_id)
);

CREATE TABLE IF NOT EXISTS faq_versions (
  id TEXT PRIMARY KEY,
  faq_id TEXT NOT NULL REFERENCES faqs(id) ON DELETE CASCADE,
  version_number TEXT NOT NULL,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  question_type TEXT NOT NULL,
  search_keywords_json TEXT NOT NULL DEFAULT '[]',
  synonyms_json TEXT NOT NULL DEFAULT '[]',
  tags_json TEXT NOT NULL DEFAULT '[]',
  media_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL,
  editor TEXT NOT NULL,
  reviewer TEXT,
  publisher TEXT,
  change_summary TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  reviewed_at TEXT,
  published_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_faq_categories_workspace
  ON faq_categories (workspace_id, display_order);

CREATE INDEX IF NOT EXISTS idx_faqs_status
  ON faqs (status);

CREATE INDEX IF NOT EXISTS idx_faq_mappings_workspace
  ON faq_workspace_mappings (workspace_id, active, category_id, display_order);

CREATE INDEX IF NOT EXISTS idx_faq_versions_faq
  ON faq_versions (faq_id, created_at DESC);
