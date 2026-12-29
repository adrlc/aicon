// server/faqStore.ts
// Transactional SQLite persistence layer for AICON 2027 Role-Based FAQ System (Panduan Pengguna).
// Uses Node.js built-in node:sqlite (DatabaseSync) with strictly parameterized statements,
// additive-only migrations, and strict separation from operational QCC/QCP business tables.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import {
  containsForbiddenExpectedResultSection,
  isSafeHttpOrRelativeUrl,
  isValidFaqQuestionType,
  isValidFaqStatus,
  type FaqCategory,
  type FaqGovernanceRole,
  type FaqMediaReference,
  type FaqQuestionType,
  type FaqStatus,
  type FaqVersionRecord,
  type FaqWorkspaceId,
  type FaqWorkspaceMapping,
  type ManagedFaqRecord,
  type WorkspaceFaqItem,
  type WorkspaceFaqQueryResponse
} from '../src/types/faq.ts';
import { isValidGuidedTourWorkspaceId } from '../src/types/guidedTour.ts';
import { searchWorkspaceFaqs, type SearchableFaqCandidate } from './faqSearch.ts';
import { INITIAL_FAQ_CATEGORIES, INITIAL_FAQ_RECORDS } from './faqSeedData.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MIGRATION_002_PATH = path.resolve(__dirname, 'migrations/002_role_based_faq.sql');
const MIGRATION_003_PATH = path.resolve(__dirname, 'migrations/003_faq_developer_governance.sql');
const CONTENT_SYNC_V2_KEY = 'v2-verified-clean-bank-2027';
const CONTENT_SYNC_V3_KEY = 'v3-role-accuracy-sync-2027';
const CONTENT_SYNC_V4_KEY = 'v4-pdf-only-sync-2027';
const CONTENT_SYNC_V5_KEY = 'v5-video-and-register-sync-2027';
const CONTENT_SYNC_V5_FAQ_IDS = new Set([
  'faq-circle-upload-step',
  'faq-circle-login-access',
  'faq-fac-revision-cascade'
]);
const CONTENT_SYNC_V4_FAQ_IDS = new Set([
  'faq-shared-preview-history',
  'faq-circle-upload-step',
  'faq-circle-replace-document',
  'faq-circle-abstrak-template',
  'faq-circle-follow-up-revision',
  'faq-circle-upload-troubleshoot'
]);
const CONTENT_SYNC_V3_FAQ_IDS = new Set([
  'faq-circle-review-status',
  'faq-fac-sequential-approval',
  'faq-bu-dashboard-followup',
  'faq-hc-schedule-wa',
  'faq-hc-program-governance'
]);

export interface FaqMappingInput {
  workspace_id: FaqWorkspaceId;
  category_id?: string;
  display_order: number;
  active?: boolean;
}

export interface CreateFaqInput {
  question: string;
  answer: string;
  question_type: FaqQuestionType;
  search_keywords: string[];
  synonyms: string[];
  tags: string[];
  media: FaqMediaReference[];
  content_owner: string;
  source_reference: string;
  next_review_date?: string | null;
  review_notes?: string | null;
  mappings: FaqMappingInput[];
  editor: string;
}

export interface UpdateFaqInput {
  question?: string;
  answer?: string;
  question_type?: FaqQuestionType;
  search_keywords?: string[];
  synonyms?: string[];
  tags?: string[];
  media?: FaqMediaReference[];
  content_owner?: string;
  reviewer?: string | null;
  source_reference?: string;
  next_review_date?: string | null;
  review_notes?: string | null;
  mappings?: FaqMappingInput[];
  change_summary?: string;
  minor_edit?: boolean;
  editor: string;
}

export interface TransitionFaqInput {
  faqId: string;
  targetStatus: FaqStatus;
  actor: string;
  governanceRoles: FaqGovernanceRole[];
  reviewer?: string | null;
  content_owner?: string;
  source_reference?: string;
  next_review_date?: string | null;
  review_notes?: string | null;
}

export interface CategoryMutationInput {
  workspace_id: FaqWorkspaceId;
  name: string;
  description?: string;
  display_order?: number;
  status?: 'active' | 'inactive';
}

export type StoreResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      code: 'INVALID_INPUT' | 'NOT_FOUND' | 'FORBIDDEN' | 'INVALID_TRANSITION' | 'CONFLICT';
      message: string;
    };

function safeParseStringArray(raw: unknown): string[] {
  if (typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => String(item || '').trim())
      .filter((item) => item.length > 0 && item.length <= 160);
  } catch {
    return [];
  }
}

function safeParseWorkspaceArray(raw: unknown): FaqWorkspaceId[] {
  return safeParseStringArray(raw).filter((item): item is FaqWorkspaceId =>
    isValidGuidedTourWorkspaceId(item)
  );
}

function safeParseMediaArray(raw: unknown): FaqMediaReference[] {
  if (typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cleaned: FaqMediaReference[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const mediaType =
        obj.media_type === 'video' ? 'video' : obj.media_type === 'image' ? 'image' : null;
      const url = String(obj.url || '').trim();
      const alt = String(obj.alt || '').trim();
      if (!mediaType || !isSafeHttpOrRelativeUrl(url) || !alt) continue;
      cleaned.push({
        id: String(obj.id || crypto.randomUUID()),
        media_type: mediaType,
        url,
        alt: alt.slice(0, 240),
        caption: obj.caption ? String(obj.caption).trim().slice(0, 300) : undefined
      });
    }
    return cleaned;
  } catch {
    return [];
  }
}

function sanitizeStringList(input: unknown, maxItems = 40): string[] {
  if (!Array.isArray(input)) return [];
  const unique = new Set<string>();
  const out: string[] = [];
  for (const raw of input) {
    const cleaned = String(raw || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (unique.has(key)) continue;
    unique.add(key);
    out.push(cleaned);
    if (out.length >= maxItems) break;
  }
  return out;
}

function findUnsafeMarkdownLink(answer: string): string | null {
  const linkRegex = /\[[^\]]+\]\(([^)]+)\)/g;
  let match: RegExpExecArray | null = linkRegex.exec(answer);
  while (match !== null) {
    const rawUrl = String(match[1] || '').trim();
    if (!isSafeHttpOrRelativeUrl(rawUrl)) {
      return rawUrl;
    }
    match = linkRegex.exec(answer);
  }
  return null;
}

function validateAndSanitizeMedia(
  mediaInput: unknown
): { ok: true; media: FaqMediaReference[] } | { ok: false; message: string } {
  if (mediaInput === undefined || mediaInput === null) {
    return { ok: true, media: [] };
  }
  if (!Array.isArray(mediaInput)) {
    return { ok: false, message: 'Daftar media harus berupa array.' };
  }
  if (mediaInput.length > 8) {
    return { ok: false, message: 'Maksimal 8 referensi media per FAQ.' };
  }
  const result: FaqMediaReference[] = [];
  for (const item of mediaInput) {
    if (!item || typeof item !== 'object') {
      return { ok: false, message: 'Format item media tidak valid.' };
    }
    const obj = item as Record<string, unknown>;
    const mediaType =
      obj.media_type === 'image' || obj.media_type === 'video' ? obj.media_type : null;
    if (!mediaType) {
      return { ok: false, message: 'Tipe media harus image atau video.' };
    }
    const url = String(obj.url || '').trim();
    if (!isSafeHttpOrRelativeUrl(url)) {
      return {
        ok: false,
        message:
          'URL media tidak valid. Hanya URL https://, http://, atau path relatif yang diizinkan.'
      };
    }
    const alt = String(obj.alt || '').trim();
    if (!alt) {
      return {
        ok: false,
        message:
          'Setiap gambar atau video wajib memiliki teks alternatif (alt) untuk aksesibilitas.'
      };
    }
    result.push({
      id: String(obj.id || `med-${crypto.randomUUID().slice(0, 8)}`),
      media_type: mediaType,
      url,
      alt: alt.slice(0, 240),
      caption: obj.caption ? String(obj.caption).trim().slice(0, 300) : undefined
    });
  }
  return { ok: true, media: result };
}

function bumpMinorVersion(currentVersion: string): string {
  const parts = String(currentVersion || '1.0')
    .trim()
    .split('.')
    .map((n) => Number.parseInt(n, 10));
  if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
    return `${parts[0]}.${parts[1] + 1}`;
  }
  return '1.1';
}

function promoteToPublishedVersion(currentVersion: string): string {
  const parts = String(currentVersion || '0.1')
    .trim()
    .split('.')
    .map((n) => Number.parseInt(n, 10));
  if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
    if (parts[0] === 0) return '1.0';
    return `${parts[0]}.${parts[1]}`;
  }
  return '1.0';
}

export class FaqStore {
  private readonly db: DatabaseSync;

  constructor(dbPath: string, options?: { skipInitialSeed?: boolean }) {
    if (dbPath !== ':memory:') {
      const dir = path.dirname(dbPath);
      fs.mkdirSync(dir, { recursive: true });
    }

    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA foreign_keys = ON;');
    if (dbPath !== ':memory:') {
      this.db.exec('PRAGMA journal_mode = WAL;');
    }

    // Additive-only migrations
    this.db.exec(fs.readFileSync(MIGRATION_002_PATH, 'utf8'));
    this.db.exec(fs.readFileSync(MIGRATION_003_PATH, 'utf8'));
    this.ensureAdditiveVersionColumns();

    if (!options?.skipInitialSeed) {
      this.ensureInitialSeed();
      this.ensureV2VerifiedContentSync();
      this.ensureV3RoleAccuracySync();
      this.ensureV4PdfOnlySync();
      this.ensureV5VideoAndRegisterSync();
    }
  }

  public getDatabase(): DatabaseSync {
    return this.db;
  }

  public close(): void {
    this.db.close();
  }

  private ensureAdditiveVersionColumns(): void {
    const cols = this.db.prepare('PRAGMA table_info(faq_versions)').all() as Array<{
      name: string;
    }>;
    const names = new Set(cols.map((c) => String(c.name)));
    if (!names.has('change_type')) {
      this.db.exec("ALTER TABLE faq_versions ADD COLUMN change_type TEXT NOT NULL DEFAULT 'update'");
    }
    if (!names.has('affected_workspaces_json')) {
      this.db.exec(
        "ALTER TABLE faq_versions ADD COLUMN affected_workspaces_json TEXT NOT NULL DEFAULT '[]'"
      );
    }
  }

  private ensureInitialSeed(): void {
    const existingCountRow = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM faq_categories')
      .get() as { cnt: number };
    if (existingCountRow && Number(existingCountRow.cnt) > 0) {
      return;
    }

    const now = new Date().toISOString();
    const insertCat = this.db.prepare(
      `INSERT OR IGNORE INTO faq_categories (
         id, workspace_id, name, description, display_order, status, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`
    );
    const insertFaq = this.db.prepare(
      `INSERT OR IGNORE INTO faqs (
         id, question, answer, question_type,
         search_keywords_json, synonyms_json, tags_json, media_json,
         status, content_owner, reviewer, publisher,
         last_reviewed_at, next_review_date, source_reference, content_version,
         review_notes, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertMapping = this.db.prepare(
      `INSERT OR IGNORE INTO faq_workspace_mappings (
         id, faq_id, workspace_id, category_id, display_order, active
       ) VALUES (?, ?, ?, ?, ?, 1)`
    );
    const insertVersion = this.db.prepare(
      `INSERT OR IGNORE INTO faq_versions (
         id, faq_id, version_number, question, answer, question_type,
         search_keywords_json, synonyms_json, tags_json, media_json,
         status, editor, reviewer, publisher, change_summary,
         change_type, affected_workspaces_json,
         created_at, reviewed_at, published_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const cat of INITIAL_FAQ_CATEGORIES) {
        insertCat.run(
          cat.id,
          cat.workspace_id,
          cat.name,
          cat.description,
          cat.display_order,
          now,
          now
        );
      }

      for (const faq of INITIAL_FAQ_RECORDS) {
        const kwJson = JSON.stringify(faq.search_keywords);
        const synJson = JSON.stringify(faq.synonyms);
        const tagJson = JSON.stringify(faq.tags);
        const medJson = JSON.stringify(faq.media);
        const workspacesJson = JSON.stringify(faq.mappings.map((m) => m.workspace_id));

        insertFaq.run(
          faq.id,
          faq.question,
          faq.answer,
          faq.question_type,
          kwJson,
          synJson,
          tagJson,
          medJson,
          faq.status,
          faq.content_owner,
          faq.reviewer,
          faq.publisher,
          faq.last_reviewed_at,
          faq.next_review_date,
          faq.source_reference,
          faq.content_version,
          faq.review_notes,
          now,
          now
        );

        for (const map of faq.mappings) {
          insertMapping.run(
            `map-${faq.id}-${map.workspace_id}`,
            faq.id,
            map.workspace_id,
            map.category_id,
            map.display_order
          );
        }

        insertVersion.run(
          `ver-${faq.id}-${faq.content_version}`,
          faq.id,
          faq.content_version,
          faq.question,
          faq.answer,
          faq.question_type,
          kwJson,
          synJson,
          tagJson,
          medJson,
          faq.status,
          faq.content_owner,
          faq.reviewer,
          faq.publisher,
          faq.status === 'Published'
            ? 'Publikasi awal konten terverifikasi AICON 2027.'
            : `Inisialisasi konten status ${faq.status}.`,
          'initial_seed',
          workspacesJson,
          now,
          faq.last_reviewed_at,
          faq.status === 'Published' ? faq.last_reviewed_at : null
        );
      }

      this.db
        .prepare(
          'INSERT OR IGNORE INTO faq_content_migrations (migration_key, applied_at, notes) VALUES (?, ?, ?)'
        )
        .run(CONTENT_SYNC_V2_KEY, now, 'Initial v2 verified FAQ bank seeded.');

      this.db
        .prepare(
          'INSERT OR IGNORE INTO faq_content_migrations (migration_key, applied_at, notes) VALUES (?, ?, ?)'
        )
        .run(CONTENT_SYNC_V3_KEY, now, 'Initial v3 role-accuracy FAQ records seeded.');

      this.db
        .prepare(
          'INSERT OR IGNORE INTO faq_content_migrations (migration_key, applied_at, notes) VALUES (?, ?, ?)'
        )
        .run(CONTENT_SYNC_V4_KEY, now, 'Initial v4 PDF-only FAQ records seeded.');

      this.db
        .prepare(
          'INSERT OR IGNORE INTO faq_content_migrations (migration_key, applied_at, notes) VALUES (?, ?, ?)'
        )
        .run(CONTENT_SYNC_V5_KEY, now, 'Initial v5 video and registration FAQ records seeded.');

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Idempotent additive content sync for existing v1 SQLite databases on disk.
   * Upgrades unmodified v1 seeded FAQs (removing forbidden "Hasil yang diharapkan" sections
   * and refining plain-language clarity) and inserts newly added verified FAQs without deleting
   * or resetting any custom FAQ records created by developers.
   */
  private ensureV2VerifiedContentSync(): void {
    const alreadyApplied = this.db
      .prepare('SELECT migration_key FROM faq_content_migrations WHERE migration_key = ? LIMIT 1')
      .get(CONTENT_SYNC_V2_KEY) as { migration_key: string } | undefined;
    if (alreadyApplied) {
      return;
    }

    const now = new Date().toISOString();
    const insertCat = this.db.prepare(
      `INSERT OR IGNORE INTO faq_categories (
         id, workspace_id, name, description, display_order, status, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`
    );
    const selectFaq = this.db.prepare('SELECT id, content_version, answer FROM faqs WHERE id = ? LIMIT 1');
    const insertFaq = this.db.prepare(
      `INSERT OR IGNORE INTO faqs (
         id, question, answer, question_type,
         search_keywords_json, synonyms_json, tags_json, media_json,
         status, content_owner, reviewer, publisher,
         last_reviewed_at, next_review_date, source_reference, content_version,
         review_notes, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const updateFaqV2 = this.db.prepare(
      `UPDATE faqs
       SET question = ?, answer = ?, question_type = ?,
           search_keywords_json = ?, synonyms_json = ?, tags_json = ?,
           content_owner = ?, reviewer = ?, publisher = ?,
           last_reviewed_at = ?, next_review_date = ?, source_reference = ?,
           content_version = ?, review_notes = ?, updated_at = ?
       WHERE id = ?`
    );
    const upsertMapping = this.db.prepare(
      `INSERT INTO faq_workspace_mappings (id, faq_id, workspace_id, category_id, display_order, active)
       VALUES (?, ?, ?, ?, ?, 1)
       ON CONFLICT(faq_id, workspace_id) DO UPDATE SET
         category_id = excluded.category_id,
         display_order = excluded.display_order,
         active = 1`
    );
    const insertVersion = this.db.prepare(
      `INSERT OR IGNORE INTO faq_versions (
         id, faq_id, version_number, question, answer, question_type,
         search_keywords_json, synonyms_json, tags_json, media_json,
         status, editor, reviewer, publisher, change_summary,
         change_type, affected_workspaces_json,
         created_at, reviewed_at, published_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const cat of INITIAL_FAQ_CATEGORIES) {
        insertCat.run(
          cat.id,
          cat.workspace_id,
          cat.name,
          cat.description,
          cat.display_order,
          now,
          now
        );
      }

      for (const faq of INITIAL_FAQ_RECORDS) {
        const existing = selectFaq.get(faq.id) as
          | { id: string; content_version: string; answer: string }
          | undefined;
        const kwJson = JSON.stringify(faq.search_keywords);
        const synJson = JSON.stringify(faq.synonyms);
        const tagJson = JSON.stringify(faq.tags);
        const medJson = JSON.stringify(faq.media);
        const workspacesJson = JSON.stringify(faq.mappings.map((m) => m.workspace_id));

        if (!existing) {
          insertFaq.run(
            faq.id,
            faq.question,
            faq.answer,
            faq.question_type,
            kwJson,
            synJson,
            tagJson,
            medJson,
            faq.status,
            faq.content_owner,
            faq.reviewer,
            faq.publisher,
            faq.last_reviewed_at,
            faq.next_review_date,
            faq.source_reference,
            faq.content_version,
            faq.review_notes,
            now,
            now
          );
          for (const map of faq.mappings) {
            upsertMapping.run(
              `map-${faq.id}-${map.workspace_id}`,
              faq.id,
              map.workspace_id,
              map.category_id,
              map.display_order
            );
          }
          insertVersion.run(
            `ver-${faq.id}-${faq.content_version}`,
            faq.id,
            faq.content_version,
            faq.question,
            faq.answer,
            faq.question_type,
            kwJson,
            synJson,
            tagJson,
            medJson,
            faq.status,
            faq.content_owner,
            faq.reviewer,
            faq.publisher,
            'Penambahan konten Panduan Pengguna terverifikasi v2 AICON 2027.',
            'content_sync_v2',
            workspacesJson,
            now,
            faq.last_reviewed_at,
            faq.status === 'Published' ? faq.last_reviewed_at : null
          );
        } else if (
          existing.content_version === '1.0' ||
          existing.content_version === '0.1' ||
          existing.content_version === '0.9' ||
          containsForbiddenExpectedResultSection(existing.answer)
        ) {
          updateFaqV2.run(
            faq.question,
            faq.answer,
            faq.question_type,
            kwJson,
            synJson,
            tagJson,
            faq.content_owner,
            faq.reviewer,
            faq.publisher,
            faq.last_reviewed_at,
            faq.next_review_date,
            faq.source_reference,
            faq.content_version,
            faq.review_notes,
            now,
            faq.id
          );
          for (const map of faq.mappings) {
            upsertMapping.run(
              `map-${faq.id}-${map.workspace_id}`,
              faq.id,
              map.workspace_id,
              map.category_id,
              map.display_order
            );
          }
          insertVersion.run(
            `ver-${faq.id}-sync-${faq.content_version}`,
            faq.id,
            faq.content_version,
            faq.question,
            faq.answer,
            faq.question_type,
            kwJson,
            synJson,
            tagJson,
            medJson,
            faq.status,
            'Developer AICON 2027',
            faq.reviewer,
            faq.publisher,
            'Pembaruan standar jawaban v2 (bahasa ringkas tanpa bagian Hasil yang diharapkan).',
            'content_sync_v2',
            workspacesJson,
            now,
            faq.last_reviewed_at,
            faq.status === 'Published' ? faq.last_reviewed_at : null
          );
        }
      }

      this.db
        .prepare(
          'INSERT OR IGNORE INTO faq_content_migrations (migration_key, applied_at, notes) VALUES (?, ?, ?)'
        )
        .run(
          CONTENT_SYNC_V2_KEY,
          now,
          'Upgraded v1 seeded records and added expanded verified FAQ bank.'
        );

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Idempotent targeted sync for the 5 role-accuracy FAQ refinements (v2.1).
   * Updates only those 5 specific FAQ records on existing SQLite databases.
   */
  private ensureV3RoleAccuracySync(): void {
    const alreadyApplied = this.db
      .prepare('SELECT migration_key FROM faq_content_migrations WHERE migration_key = ? LIMIT 1')
      .get(CONTENT_SYNC_V3_KEY) as { migration_key: string } | undefined;
    if (alreadyApplied) {
      return;
    }

    const now = new Date().toISOString();
    const updateFaq = this.db.prepare(
      `UPDATE faqs
       SET question = ?,
           answer = ?,
           search_keywords_json = ?,
           synonyms_json = ?,
           tags_json = ?,
           source_reference = ?,
           content_version = ?,
           review_notes = ?,
           updated_at = ?
       WHERE id = ? AND content_version = '2.0'`
    );

    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const faq of INITIAL_FAQ_RECORDS) {
        if (!CONTENT_SYNC_V3_FAQ_IDS.has(faq.id)) continue;
        updateFaq.run(
          faq.question,
          faq.answer,
          JSON.stringify(faq.search_keywords),
          JSON.stringify(faq.synonyms),
          JSON.stringify(faq.tags),
          faq.source_reference,
          faq.content_version,
          faq.review_notes,
          now,
          faq.id
        );
      }

      this.db
        .prepare(
          'INSERT OR IGNORE INTO faq_content_migrations (migration_key, applied_at, notes) VALUES (?, ?, ?)'
        )
        .run(
          CONTENT_SYNC_V3_KEY,
          now,
          'Updated 5 role-accuracy FAQ records (v2.1).'
        );

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Idempotent targeted sync updating FAQ answers/synonyms to PDF-only (no PPT/PPTX).
   */
  private ensureV4PdfOnlySync(): void {
    const alreadyApplied = this.db
      .prepare('SELECT migration_key FROM faq_content_migrations WHERE migration_key = ? LIMIT 1')
      .get(CONTENT_SYNC_V4_KEY) as { migration_key: string } | undefined;
    if (alreadyApplied) {
      return;
    }

    const now = new Date().toISOString();
    const updateFaq = this.db.prepare(
      `UPDATE faqs
       SET answer = ?,
           synonyms_json = ?,
           updated_at = ?
       WHERE id = ?`
    );

    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const faq of INITIAL_FAQ_RECORDS) {
        if (!CONTENT_SYNC_V4_FAQ_IDS.has(faq.id)) continue;
        updateFaq.run(
          faq.answer,
          JSON.stringify(faq.synonyms),
          now,
          faq.id
        );
      }

      this.db
        .prepare(
          'INSERT OR IGNORE INTO faq_content_migrations (migration_key, applied_at, notes) VALUES (?, ?, ?)'
        )
        .run(CONTENT_SYNC_V4_KEY, now, 'Updated FAQ text to strictly PDF-only (removed PPT/PPTX).');

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Idempotent targeted sync for optional Step video (no size limit + auto-trash on revisi)
   * and updated registration flow (confirm password, Staff+ leader, Facilitator phone).
   */
  private ensureV5VideoAndRegisterSync(): void {
    const alreadyApplied = this.db
      .prepare('SELECT migration_key FROM faq_content_migrations WHERE migration_key = ? LIMIT 1')
      .get(CONTENT_SYNC_V5_KEY) as { migration_key: string } | undefined;
    if (alreadyApplied) {
      return;
    }

    const now = new Date().toISOString();
    const updateFaq = this.db.prepare(
      `UPDATE faqs
       SET answer = ?,
           updated_at = ?
       WHERE id = ?`
    );

    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const faq of INITIAL_FAQ_RECORDS) {
        if (!CONTENT_SYNC_V5_FAQ_IDS.has(faq.id)) continue;
        updateFaq.run(faq.answer, now, faq.id);
      }

      this.db
        .prepare(
          'INSERT OR IGNORE INTO faq_content_migrations (migration_key, applied_at, notes) VALUES (?, ?, ?)'
        )
        .run(
          CONTENT_SYNC_V5_KEY,
          now,
          'Updated FAQ text for optional Step video (no size limit + auto-delete on revisi) and registration changes.'
        );

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  private mapCategoryRow(row: Record<string, unknown>): FaqCategory {
    return {
      id: String(row.id),
      workspace_id: String(row.workspace_id) as FaqWorkspaceId,
      name: String(row.name),
      description: String(row.description || ''),
      display_order: Number(row.display_order || 1),
      status: row.status === 'inactive' ? 'inactive' : 'active',
      created_at: String(row.created_at),
      updated_at: String(row.updated_at)
    };
  }

  private resolveDefaultCategoryIdForWorkspace(workspaceId: FaqWorkspaceId): string | null {
    const row = this.db
      .prepare(
        `SELECT id FROM faq_categories
         WHERE workspace_id = ? AND status = 'active'
         ORDER BY display_order ASC, id ASC
         LIMIT 1`
      )
      .get(workspaceId) as { id: string } | undefined;
    if (row) return row.id;

    const anyRow = this.db
      .prepare('SELECT id FROM faq_categories WHERE workspace_id = ? ORDER BY display_order ASC LIMIT 1')
      .get(workspaceId) as { id: string } | undefined;
    if (anyRow) return anyRow.id;

    // Auto-create a fallback category if an empty DB was initialized with skipInitialSeed
    const id = `cat-${workspaceId.slice(0, 6)}-default`;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT OR IGNORE INTO faq_categories (
           id, workspace_id, name, description, display_order, status, created_at, updated_at
         ) VALUES (?, ?, 'Umum', 'Kategori default workspace', 1, 'active', ?, ?)`
      )
      .run(id, workspaceId, now, now);
    return id;
  }

  /**
   * Workspace-scoped read API for authenticated business workspace users.
   * Strictly filters: status = 'Published' AND mapping.active = 1 AND mapping.workspace_id = ?.
   * Always returns can_manage_faq = false (FAQ Management is strictly Developer-Only).
   */
  public queryWorkspaceFaqs(params: {
    workspaceId: FaqWorkspaceId;
    query?: string;
    categoryId?: string | null;
    governanceRoles?: FaqGovernanceRole[];
  }): WorkspaceFaqQueryResponse {
    const cleanQuery = String(params.query || '').trim().slice(0, 200);
    const cleanCategoryId = params.categoryId ? String(params.categoryId).trim() : null;

    const categoryRows = this.db
      .prepare(
        `SELECT id, workspace_id, name, description, display_order, status, created_at, updated_at
         FROM faq_categories
         WHERE workspace_id = ? AND status = 'active'
         ORDER BY display_order ASC, name ASC`
      )
      .all(params.workspaceId) as Array<Record<string, unknown>>;

    const categories = categoryRows.map((row) => this.mapCategoryRow(row));
    const validCategoryIds = new Set(categories.map((c) => c.id));
    const effectiveCategoryId =
      cleanCategoryId && validCategoryIds.has(cleanCategoryId) ? cleanCategoryId : null;

    const sql = effectiveCategoryId
      ? `SELECT
           f.id, f.question, f.answer, f.question_type,
           f.search_keywords_json, f.synonyms_json, f.tags_json, f.media_json,
           f.content_version, f.last_reviewed_at, f.source_reference,
           m.workspace_id, m.category_id, m.display_order,
           c.name AS category_name, c.display_order AS category_display_order
         FROM faqs f
         INNER JOIN faq_workspace_mappings m
           ON m.faq_id = f.id AND m.active = 1 AND m.workspace_id = ?
         INNER JOIN faq_categories c
           ON c.id = m.category_id AND c.workspace_id = m.workspace_id AND c.status = 'active'
         WHERE f.status = 'Published' AND m.category_id = ?
         ORDER BY m.display_order ASC, c.display_order ASC, f.question ASC`
      : `SELECT
           f.id, f.question, f.answer, f.question_type,
           f.search_keywords_json, f.synonyms_json, f.tags_json, f.media_json,
           f.content_version, f.last_reviewed_at, f.source_reference,
           m.workspace_id, m.category_id, m.display_order,
           c.name AS category_name, c.display_order AS category_display_order
         FROM faqs f
         INNER JOIN faq_workspace_mappings m
           ON m.faq_id = f.id AND m.active = 1 AND m.workspace_id = ?
         INNER JOIN faq_categories c
           ON c.id = m.category_id AND c.workspace_id = m.workspace_id AND c.status = 'active'
         WHERE f.status = 'Published'
         ORDER BY m.display_order ASC, c.display_order ASC, f.question ASC`;

    const rows = (
      effectiveCategoryId
        ? this.db.prepare(sql).all(params.workspaceId, effectiveCategoryId)
        : this.db.prepare(sql).all(params.workspaceId)
    ) as Array<Record<string, unknown>>;

    const candidates: SearchableFaqCandidate[] = rows.map((row) => ({
      id: String(row.id),
      question: String(row.question),
      answer: String(row.answer),
      question_type: String(row.question_type) as FaqQuestionType,
      search_keywords: safeParseStringArray(row.search_keywords_json),
      synonyms: safeParseStringArray(row.synonyms_json),
      tags: safeParseStringArray(row.tags_json),
      media: safeParseMediaArray(row.media_json),
      workspace_id: String(row.workspace_id) as FaqWorkspaceId,
      category_id: String(row.category_id),
      category_name: String(row.category_name),
      display_order: Number(row.display_order || 1),
      content_version: String(row.content_version || '1.0'),
      last_reviewed_at: row.last_reviewed_at ? String(row.last_reviewed_at) : null,
      source_reference: String(row.source_reference || '')
    }));

    const isSearchMode = cleanQuery.length > 0;
    const items: WorkspaceFaqItem[] = isSearchMode
      ? searchWorkspaceFaqs(candidates, cleanQuery)
      : candidates.map((c) => ({
          id: c.id,
          question: c.question,
          answer: c.answer,
          question_type: c.question_type,
          tags: c.tags,
          media: c.media,
          workspace_id: c.workspace_id,
          category_id: c.category_id,
          category_name: c.category_name,
          display_order: c.display_order,
          content_version: c.content_version,
          last_reviewed_at: c.last_reviewed_at,
          source_reference: c.source_reference
        }));

    return {
      workspace_id: params.workspaceId,
      query: cleanQuery,
      selected_category_id: effectiveCategoryId,
      is_search_mode: isSearchMode,
      total_results: items.length,
      categories,
      items,
      can_manage_faq: false,
      governance_roles: []
    };
  }

  public getPublishedFaqByIdForWorkspace(
    faqId: string,
    workspaceId: FaqWorkspaceId
  ): WorkspaceFaqItem | null {
    const row = this.db
      .prepare(
        `SELECT
           f.id, f.question, f.answer, f.question_type,
           f.tags_json, f.media_json,
           f.content_version, f.last_reviewed_at, f.source_reference,
           m.workspace_id, m.category_id, m.display_order,
           c.name AS category_name
         FROM faqs f
         INNER JOIN faq_workspace_mappings m
           ON m.faq_id = f.id AND m.active = 1 AND m.workspace_id = ?
         INNER JOIN faq_categories c
           ON c.id = m.category_id AND c.workspace_id = m.workspace_id AND c.status = 'active'
         WHERE f.id = ? AND f.status = 'Published'
         LIMIT 1`
      )
      .get(workspaceId, faqId) as Record<string, unknown> | undefined;

    if (!row) return null;

    return {
      id: String(row.id),
      question: String(row.question),
      answer: String(row.answer),
      question_type: String(row.question_type) as FaqQuestionType,
      tags: safeParseStringArray(row.tags_json),
      media: safeParseMediaArray(row.media_json),
      workspace_id: String(row.workspace_id) as FaqWorkspaceId,
      category_id: String(row.category_id),
      category_name: String(row.category_name),
      display_order: Number(row.display_order || 1),
      content_version: String(row.content_version || '1.0'),
      last_reviewed_at: row.last_reviewed_at ? String(row.last_reviewed_at) : null,
      source_reference: String(row.source_reference || '')
    };
  }

  // ===========================================================================
  // DEVELOPER-ONLY FAQ MANAGEMENT QUERIES & MUTATIONS
  // ===========================================================================

  public listAllCategories(workspaceFilter?: FaqWorkspaceId): FaqCategory[] {
    const rows = (
      workspaceFilter
        ? this.db
            .prepare(
              `SELECT id, workspace_id, name, description, display_order, status, created_at, updated_at
               FROM faq_categories
               WHERE workspace_id = ?
               ORDER BY workspace_id ASC, display_order ASC, name ASC`
            )
            .all(workspaceFilter)
        : this.db
            .prepare(
              `SELECT id, workspace_id, name, description, display_order, status, created_at, updated_at
               FROM faq_categories
               ORDER BY workspace_id ASC, display_order ASC, name ASC`
            )
            .all()
    ) as Array<Record<string, unknown>>;

    return rows.map((row) => this.mapCategoryRow(row));
  }

  private getMappingsForFaqIds(faqIds: string[]): Map<string, FaqWorkspaceMapping[]> {
    const map = new Map<string, FaqWorkspaceMapping[]>();
    if (faqIds.length === 0) return map;

    const rows = this.db
      .prepare(
        `SELECT m.id, m.faq_id, m.workspace_id, m.category_id, m.display_order, m.active, c.name AS category_name
         FROM faq_workspace_mappings m
         LEFT JOIN faq_categories c ON c.id = m.category_id
         ORDER BY m.workspace_id ASC, m.display_order ASC`
      )
      .all() as Array<Record<string, unknown>>;

    const idSet = new Set(faqIds);
    for (const row of rows) {
      const fid = String(row.faq_id);
      if (!idSet.has(fid)) continue;
      const list = map.get(fid) || [];
      list.push({
        id: String(row.id),
        faq_id: fid,
        workspace_id: String(row.workspace_id) as FaqWorkspaceId,
        category_id: String(row.category_id),
        category_name: row.category_name ? String(row.category_name) : undefined,
        display_order: Number(row.display_order || 1),
        active: Number(row.active) === 1
      });
      map.set(fid, list);
    }
    return map;
  }

  private mapManagedFaqRow(
    row: Record<string, unknown>,
    mappings: FaqWorkspaceMapping[]
  ): ManagedFaqRecord {
    return {
      id: String(row.id),
      question: String(row.question),
      answer: String(row.answer),
      question_type: String(row.question_type) as FaqQuestionType,
      search_keywords: safeParseStringArray(row.search_keywords_json),
      synonyms: safeParseStringArray(row.synonyms_json),
      tags: safeParseStringArray(row.tags_json),
      media: safeParseMediaArray(row.media_json),
      status: String(row.status) as FaqStatus,
      content_owner: String(row.content_owner || ''),
      reviewer: row.reviewer ? String(row.reviewer) : null,
      publisher: row.publisher ? String(row.publisher) : null,
      last_reviewed_at: row.last_reviewed_at ? String(row.last_reviewed_at) : null,
      next_review_date: row.next_review_date ? String(row.next_review_date) : null,
      source_reference: String(row.source_reference || ''),
      content_version: String(row.content_version || '0.1'),
      review_notes: row.review_notes ? String(row.review_notes) : null,
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
      mappings
    };
  }

  public getManagedFaqById(faqId: string): ManagedFaqRecord | null {
    const row = this.db
      .prepare('SELECT * FROM faqs WHERE id = ? LIMIT 1')
      .get(faqId) as Record<string, unknown> | undefined;
    if (!row) return null;
    const mappingMap = this.getMappingsForFaqIds([faqId]);
    return this.mapManagedFaqRow(row, mappingMap.get(faqId) || []);
  }

  public listManagedFaqs(filters?: {
    status?: FaqStatus;
    workspaceId?: FaqWorkspaceId;
    query?: string;
  }): ManagedFaqRecord[] {
    const rows = (
      filters?.status
        ? this.db
            .prepare('SELECT * FROM faqs WHERE status = ? ORDER BY updated_at DESC, question ASC')
            .all(filters.status)
        : this.db
            .prepare('SELECT * FROM faqs ORDER BY updated_at DESC, question ASC')
            .all()
    ) as Array<Record<string, unknown>>;

    const ids = rows.map((r) => String(r.id));
    const mappingMap = this.getMappingsForFaqIds(ids);

    let result = rows.map((r) => this.mapManagedFaqRow(r, mappingMap.get(String(r.id)) || []));
    if (filters?.workspaceId) {
      result = result.filter((item) =>
        item.mappings.some((m) => m.workspace_id === filters.workspaceId && m.active)
      );
    }
    const q = String(filters?.query || '').trim().toLowerCase();
    if (q) {
      result = result.filter((item) => {
        const haystack = [
          item.id,
          item.question,
          item.answer,
          ...item.search_keywords,
          ...item.synonyms,
          ...item.tags,
          item.content_owner,
          item.source_reference
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      });
    }
    return result;
  }

  public getFaqVersions(faqId: string): FaqVersionRecord[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM faq_versions
         WHERE faq_id = ?
         ORDER BY created_at DESC, rowid DESC`
      )
      .all(faqId) as Array<Record<string, unknown>>;

    return rows.map((row) => ({
      id: String(row.id),
      faq_id: String(row.faq_id),
      version_number: String(row.version_number),
      question: String(row.question),
      answer: String(row.answer),
      question_type: String(row.question_type) as FaqQuestionType,
      search_keywords: safeParseStringArray(row.search_keywords_json),
      synonyms: safeParseStringArray(row.synonyms_json),
      tags: safeParseStringArray(row.tags_json),
      media: safeParseMediaArray(row.media_json),
      status: String(row.status) as FaqStatus,
      editor: String(row.editor),
      reviewer: row.reviewer ? String(row.reviewer) : null,
      publisher: row.publisher ? String(row.publisher) : null,
      change_summary: String(row.change_summary || ''),
      change_type: row.change_type ? String(row.change_type) : undefined,
      affected_workspaces: safeParseWorkspaceArray(row.affected_workspaces_json),
      created_at: String(row.created_at),
      reviewed_at: row.reviewed_at ? String(row.reviewed_at) : null,
      published_at: row.published_at ? String(row.published_at) : null
    }));
  }

  private validateMappings(
    mappings: FaqMappingInput[]
  ): { ok: true; clean: Array<Required<FaqMappingInput>> } | { ok: false; message: string } {
    if (!Array.isArray(mappings)) {
      return { ok: false, message: 'Pemetaan workspace harus berupa array.' };
    }
    const seenWorkspaces = new Set<FaqWorkspaceId>();
    const clean: Array<Required<FaqMappingInput>> = [];

    for (const m of mappings) {
      if (!m || !isValidGuidedTourWorkspaceId(m.workspace_id)) {
        return { ok: false, message: 'Workspace pada mapping FAQ tidak valid.' };
      }
      if (seenWorkspaces.has(m.workspace_id)) {
        return {
          ok: false,
          message: `Duplikasi pemetaan untuk workspace ${m.workspace_id} tidak diperbolehkan.`
        };
      }
      seenWorkspaces.add(m.workspace_id);

      let catId = String(m.category_id || '').trim();
      if (!catId) {
        const defaultCat = this.resolveDefaultCategoryIdForWorkspace(m.workspace_id);
        if (!defaultCat) {
          return {
            ok: false,
            message: `Gagal menentukan kategori default untuk workspace ${m.workspace_id}.`
          };
        }
        catId = defaultCat;
      } else {
        const catRow = this.db
          .prepare('SELECT id, workspace_id FROM faq_categories WHERE id = ? LIMIT 1')
          .get(catId) as { id: string; workspace_id: string } | undefined;

        if (!catRow) {
          return { ok: false, message: `Kategori ${catId} tidak ditemukan.` };
        }
        if (catRow.workspace_id !== m.workspace_id) {
          return {
            ok: false,
            message: `Kategori ${catId} tidak sesuai dengan workspace ${m.workspace_id}.`
          };
        }
      }

      const orderNum = Number.isFinite(Number(m.display_order))
        ? Math.max(1, Math.min(9999, Math.round(Number(m.display_order))))
        : 1;

      clean.push({
        workspace_id: m.workspace_id,
        category_id: catId,
        display_order: orderNum,
        active: m.active !== false
      });
    }

    return { ok: true, clean };
  }

  public createFaq(input: CreateFaqInput): StoreResult<ManagedFaqRecord> {
    const question = String(input.question || '').trim();
    const answer = String(input.answer || '').trim();
    if (question.length < 8 || question.length > 400) {
      return {
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Pertanyaan FAQ harus terdiri dari 8 hingga 400 karakter.'
      };
    }
    if (answer.length < 15 || answer.length > 15000) {
      return {
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Jawaban FAQ harus terdiri dari 15 hingga 15.000 karakter.'
      };
    }
    if (containsForbiddenExpectedResultSection(answer)) {
      return {
        ok: false,
        code: 'INVALID_INPUT',
        message:
          'Jawaban FAQ tidak boleh mencantumkan bagian "Hasil yang diharapkan", "Expected Result", atau "Output yang diharapkan".'
      };
    }
    if (!isValidFaqQuestionType(input.question_type)) {
      return {
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Tipe pertanyaan harus How-to, Troubleshooting, atau Information.'
      };
    }

    const unsafeLink = findUnsafeMarkdownLink(answer);
    if (unsafeLink !== null) {
      return {
        ok: false,
        code: 'INVALID_INPUT',
        message:
          'Tautan di dalam jawaban FAQ wajib menggunakan protokol https://, http://, atau path relatif yang aman.'
      };
    }

    const mediaValidated = validateAndSanitizeMedia(input.media);
    if (!mediaValidated.ok) {
      return { ok: false, code: 'INVALID_INPUT', message: mediaValidated.message };
    }

    const mappingValidated = this.validateMappings(input.mappings || []);
    if (!mappingValidated.ok) {
      return { ok: false, code: 'INVALID_INPUT', message: mappingValidated.message };
    }

    const keywords = sanitizeStringList(input.search_keywords);
    const synonyms = sanitizeStringList(input.synonyms);
    const tags = sanitizeStringList(input.tags, 15);
    const contentOwner = String(input.content_owner || input.editor || '')
      .trim()
      .slice(0, 160);
    const sourceReference = String(input.source_reference || '').trim().slice(0, 300);
    const nextReviewDate = input.next_review_date
      ? String(input.next_review_date).trim().slice(0, 40)
      : null;
    const reviewNotes = input.review_notes
      ? String(input.review_notes).trim().slice(0, 1000)
      : null;

    const id = `faq-${crypto.randomUUID().slice(0, 12)}`;
    const now = new Date().toISOString();
    const versionNumber = '0.1';
    const affectedWorkspacesJson = JSON.stringify(
      mappingValidated.clean.filter((m) => m.active).map((m) => m.workspace_id)
    );

    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db
        .prepare(
          `INSERT INTO faqs (
             id, question, answer, question_type,
             search_keywords_json, synonyms_json, tags_json, media_json,
             status, content_owner, reviewer, publisher,
             last_reviewed_at, next_review_date, source_reference, content_version,
             review_notes, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Draft', ?, NULL, NULL, NULL, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id,
          question,
          answer,
          input.question_type,
          JSON.stringify(keywords),
          JSON.stringify(synonyms),
          JSON.stringify(tags),
          JSON.stringify(mediaValidated.media),
          contentOwner,
          nextReviewDate,
          sourceReference,
          versionNumber,
          reviewNotes,
          now,
          now
        );

      const insertMapping = this.db.prepare(
        `INSERT INTO faq_workspace_mappings (id, faq_id, workspace_id, category_id, display_order, active)
         VALUES (?, ?, ?, ?, ?, ?)`
      );
      for (const m of mappingValidated.clean) {
        insertMapping.run(
          `map-${id}-${m.workspace_id}`,
          id,
          m.workspace_id,
          m.category_id,
          m.display_order,
          m.active ? 1 : 0
        );
      }

      this.db
        .prepare(
          `INSERT INTO faq_versions (
             id, faq_id, version_number, question, answer, question_type,
             search_keywords_json, synonyms_json, tags_json, media_json,
             status, editor, reviewer, publisher, change_summary,
             change_type, affected_workspaces_json,
             created_at, reviewed_at, published_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Draft', ?, NULL, NULL, ?, ?, ?, ?, NULL, NULL)`
        )
        .run(
          `ver-${crypto.randomUUID().slice(0, 12)}`,
          id,
          versionNumber,
          question,
          answer,
          input.question_type,
          JSON.stringify(keywords),
          JSON.stringify(synonyms),
          JSON.stringify(tags),
          JSON.stringify(mediaValidated.media),
          input.editor.slice(0, 160),
          'Pembuatan draf FAQ baru.',
          'create',
          affectedWorkspacesJson,
          now
        );

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return { ok: true, data: this.getManagedFaqById(id)! };
  }

  public updateFaq(faqId: string, input: UpdateFaqInput): StoreResult<ManagedFaqRecord> {
    const existing = this.getManagedFaqById(faqId);
    if (!existing) {
      return { ok: false, code: 'NOT_FOUND', message: 'FAQ tidak ditemukan.' };
    }

    const question =
      input.question !== undefined ? String(input.question).trim() : existing.question;
    const answer = input.answer !== undefined ? String(input.answer).trim() : existing.answer;
    const questionType =
      input.question_type !== undefined ? input.question_type : existing.question_type;

    if (question.length < 8 || question.length > 400) {
      return {
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Pertanyaan FAQ harus terdiri dari 8 hingga 400 karakter.'
      };
    }
    if (answer.length < 15 || answer.length > 15000) {
      return {
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Jawaban FAQ harus terdiri dari 15 hingga 15.000 karakter.'
      };
    }
    if (containsForbiddenExpectedResultSection(answer)) {
      return {
        ok: false,
        code: 'INVALID_INPUT',
        message:
          'Jawaban FAQ tidak boleh mencantumkan bagian "Hasil yang diharapkan", "Expected Result", atau "Output yang diharapkan".'
      };
    }
    if (!isValidFaqQuestionType(questionType)) {
      return {
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Tipe pertanyaan tidak valid.'
      };
    }

    const unsafeLink = findUnsafeMarkdownLink(answer);
    if (unsafeLink !== null) {
      return {
        ok: false,
        code: 'INVALID_INPUT',
        message:
          'Tautan di dalam jawaban FAQ wajib menggunakan protokol https://, http://, atau path relatif yang aman.'
      };
    }

    const mediaValidated =
      input.media !== undefined
        ? validateAndSanitizeMedia(input.media)
        : { ok: true as const, media: existing.media };
    if (!mediaValidated.ok) {
      return { ok: false, code: 'INVALID_INPUT', message: mediaValidated.message };
    }

    let nextMappings: Array<Required<FaqMappingInput>> | null = null;
    if (input.mappings !== undefined) {
      const mappingValidated = this.validateMappings(input.mappings);
      if (!mappingValidated.ok) {
        return { ok: false, code: 'INVALID_INPUT', message: mappingValidated.message };
      }
      nextMappings = mappingValidated.clean;
    }

    const keywords =
      input.search_keywords !== undefined
        ? sanitizeStringList(input.search_keywords)
        : existing.search_keywords;
    const synonyms =
      input.synonyms !== undefined ? sanitizeStringList(input.synonyms) : existing.synonyms;
    const tags = input.tags !== undefined ? sanitizeStringList(input.tags, 15) : existing.tags;

    const contentOwner =
      input.content_owner !== undefined
        ? String(input.content_owner).trim().slice(0, 160)
        : existing.content_owner;
    const reviewer =
      input.reviewer !== undefined
        ? input.reviewer
          ? String(input.reviewer).trim().slice(0, 160)
          : null
        : existing.reviewer;
    const sourceReference =
      input.source_reference !== undefined
        ? String(input.source_reference).trim().slice(0, 300)
        : existing.source_reference;
    const nextReviewDate =
      input.next_review_date !== undefined
        ? input.next_review_date
          ? String(input.next_review_date).trim().slice(0, 40)
          : null
        : existing.next_review_date;
    const reviewNotes =
      input.review_notes !== undefined
        ? input.review_notes
          ? String(input.review_notes).trim().slice(0, 1000)
          : null
        : existing.review_notes;

    const isSubstantialChange =
      question !== existing.question ||
      answer !== existing.answer ||
      questionType !== existing.question_type ||
      JSON.stringify(mediaValidated.media) !== JSON.stringify(existing.media);

    const isMinorEdit = Boolean(input.minor_edit);
    const nextStatus: FaqStatus =
      existing.status === 'Published' && isSubstantialChange && !isMinorEdit
        ? 'Review'
        : existing.status;
    const nextVersion = bumpMinorVersion(existing.content_version);
    const now = new Date().toISOString();

    const changeType = isMinorEdit ? 'minor_edit' : isSubstantialChange ? 'substantive_edit' : 'metadata_edit';
    const changeSummary =
      String(input.change_summary || '').trim().slice(0, 300) ||
      (existing.status === 'Published' && isSubstantialChange && !isMinorEdit
        ? 'Perubahan substansial pada konten Published — dikembalikan ke tahap Review.'
        : isMinorEdit
          ? 'Perbaikan minor (typo/redaksi) pada konten FAQ.'
          : 'Pembaruan konten/metadata FAQ.');

    const affectedWorkspaces = (nextMappings ?? existing.mappings)
      .filter((m) => m.active)
      .map((m) => m.workspace_id);

    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db
        .prepare(
          `UPDATE faqs
           SET question = ?, answer = ?, question_type = ?,
               search_keywords_json = ?, synonyms_json = ?, tags_json = ?, media_json = ?,
               status = ?, content_owner = ?, reviewer = ?, source_reference = ?,
               next_review_date = ?, content_version = ?, review_notes = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(
          question,
          answer,
          questionType,
          JSON.stringify(keywords),
          JSON.stringify(synonyms),
          JSON.stringify(tags),
          JSON.stringify(mediaValidated.media),
          nextStatus,
          contentOwner,
          reviewer,
          sourceReference,
          nextReviewDate,
          nextVersion,
          reviewNotes,
          now,
          faqId
        );

      if (nextMappings !== null) {
        this.db.prepare('DELETE FROM faq_workspace_mappings WHERE faq_id = ?').run(faqId);
        const insertMapping = this.db.prepare(
          `INSERT INTO faq_workspace_mappings (id, faq_id, workspace_id, category_id, display_order, active)
           VALUES (?, ?, ?, ?, ?, ?)`
        );
        for (const m of nextMappings) {
          insertMapping.run(
            `map-${faqId}-${m.workspace_id}`,
            faqId,
            m.workspace_id,
            m.category_id,
            m.display_order,
            m.active ? 1 : 0
          );
        }
      }

      this.db
        .prepare(
          `INSERT INTO faq_versions (
             id, faq_id, version_number, question, answer, question_type,
             search_keywords_json, synonyms_json, tags_json, media_json,
             status, editor, reviewer, publisher, change_summary,
             change_type, affected_workspaces_json,
             created_at, reviewed_at, published_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          `ver-${crypto.randomUUID().slice(0, 12)}`,
          faqId,
          nextVersion,
          question,
          answer,
          questionType,
          JSON.stringify(keywords),
          JSON.stringify(synonyms),
          JSON.stringify(tags),
          JSON.stringify(mediaValidated.media),
          nextStatus,
          input.editor.slice(0, 160),
          reviewer,
          nextStatus === 'Published' ? existing.publisher : null,
          changeSummary,
          changeType,
          JSON.stringify(affectedWorkspaces),
          now,
          existing.last_reviewed_at,
          nextStatus === 'Published' ? existing.last_reviewed_at : null
        );

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return { ok: true, data: this.getManagedFaqById(faqId)! };
  }

  public deleteFaq(faqId: string): StoreResult<{ id: string; question: string }> {
    const existing = this.getManagedFaqById(faqId);
    if (!existing) {
      return { ok: false, code: 'NOT_FOUND', message: 'FAQ tidak ditemukan.' };
    }

    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.prepare('DELETE FROM faq_workspace_mappings WHERE faq_id = ?').run(faqId);
      this.db.prepare('DELETE FROM faq_versions WHERE faq_id = ?').run(faqId);
      this.db.prepare('DELETE FROM faqs WHERE id = ?').run(faqId);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return { ok: true, data: { id: existing.id, question: existing.question } };
  }

  public transitionFaqStatus(input: TransitionFaqInput): StoreResult<ManagedFaqRecord> {
    if (!isValidFaqStatus(input.targetStatus)) {
      return { ok: false, code: 'INVALID_INPUT', message: 'Status tujuan tidak valid.' };
    }

    const existing = this.getManagedFaqById(input.faqId);
    if (!existing) {
      return { ok: false, code: 'NOT_FOUND', message: 'FAQ tidak ditemukan.' };
    }

    const roles = new Set(input.governanceRoles);
    const from = existing.status;
    const to = input.targetStatus;

    if (from === to) {
      return { ok: true, data: existing };
    }

    const isAllowedTransition =
      (from === 'Draft' && to === 'Review') ||
      (from === 'Review' && to === 'Draft') ||
      (from === 'Review' && to === 'Published') ||
      ((from === 'Draft' || from === 'Review' || from === 'Published') && to === 'Archived') ||
      (from === 'Archived' && to === 'Draft');

    if (!isAllowedTransition) {
      return {
        ok: false,
        code: 'INVALID_TRANSITION',
        message: `Transisi status dari ${from} ke ${to} tidak diperbolehkan. Konten harus melewati tahap Review sebelum Published.`
      };
    }

    if (to === 'Review' && !roles.has('faq_admin')) {
      return {
        ok: false,
        code: 'FORBIDDEN',
        message: 'Hanya Developer berwenang yang dapat mengajukan konten ke tahap Review.'
      };
    }
    if (
      from === 'Review' &&
      to === 'Draft' &&
      !roles.has('content_reviewer') &&
      !roles.has('faq_admin')
    ) {
      return {
        ok: false,
        code: 'FORBIDDEN',
        message: 'Hanya Developer berwenang yang dapat mengembalikan konten ke Draft.'
      };
    }
    if (to === 'Published' && !roles.has('publisher')) {
      return {
        ok: false,
        code: 'FORBIDDEN',
        message: 'Hanya Developer berwenang yang dapat mempublikasikan FAQ.'
      };
    }
    if (to === 'Archived' && !roles.has('faq_admin') && !roles.has('publisher')) {
      return {
        ok: false,
        code: 'FORBIDDEN',
        message: 'Hanya Developer berwenang yang dapat mengarsipkan FAQ.'
      };
    }
    if (from === 'Archived' && to === 'Draft' && !roles.has('faq_admin')) {
      return {
        ok: false,
        code: 'FORBIDDEN',
        message: 'Hanya Developer berwenang yang dapat membuka kembali konten arsip ke Draft.'
      };
    }

    const now = new Date().toISOString();
    const contentOwner =
      input.content_owner !== undefined
        ? String(input.content_owner).trim()
        : existing.content_owner;
    const reviewer =
      input.reviewer !== undefined
        ? input.reviewer
          ? String(input.reviewer).trim()
          : null
        : existing.reviewer;
    const sourceReference =
      input.source_reference !== undefined
        ? String(input.source_reference).trim()
        : existing.source_reference;
    const nextReviewDate =
      input.next_review_date !== undefined
        ? input.next_review_date
          ? String(input.next_review_date).trim()
          : null
        : existing.next_review_date;
    const reviewNotes =
      input.review_notes !== undefined
        ? input.review_notes
          ? String(input.review_notes).trim().slice(0, 1000)
          : null
        : existing.review_notes;

    let lastReviewedAt = existing.last_reviewed_at;
    let publisher = existing.publisher;
    let contentVersion = existing.content_version;

    if (to === 'Published') {
      if (containsForbiddenExpectedResultSection(existing.answer)) {
        return {
          ok: false,
          code: 'INVALID_INPUT',
          message:
            'FAQ tidak dapat dipublikasikan karena masih mencantumkan bagian terlarang "Hasil yang diharapkan".'
        };
      }
      const activeMappings = existing.mappings.filter((m) => m.active);
      if (activeMappings.length === 0) {
        return {
          ok: false,
          code: 'INVALID_INPUT',
          message: 'FAQ tidak dapat dipublikasikan sebelum dipetakan minimal ke 1 workspace aktif.'
        };
      }
      if (!contentOwner) {
        return {
          ok: false,
          code: 'INVALID_INPUT',
          message: 'Metadata content_owner wajib diisi sebelum publikasi.'
        };
      }
      if (!reviewer) {
        return {
          ok: false,
          code: 'INVALID_INPUT',
          message: 'Metadata reviewer (verifikator konten) wajib diisi sebelum publikasi.'
        };
      }
      if (!sourceReference) {
        return {
          ok: false,
          code: 'INVALID_INPUT',
          message: 'Metadata source_reference (rujukan sistem/SOP resmi) wajib diisi sebelum publikasi.'
        };
      }
      if (existing.question_type === 'How-to' && !nextReviewDate) {
        return {
          ok: false,
          code: 'INVALID_INPUT',
          message: 'FAQ bertipe How-to wajib memiliki jadwal next_review_date sebelum publikasi.'
        };
      }

      lastReviewedAt = now;
      publisher = input.actor.slice(0, 160);
      contentVersion = promoteToPublishedVersion(existing.content_version);
    }

    const changeSummary =
      to === 'Published'
        ? `Dipublikasikan oleh ${input.actor} (Reviewer: ${reviewer}).`
        : to === 'Archived'
          ? `Diarsipkan oleh ${input.actor}.${reviewNotes ? ` Catatan: ${reviewNotes}` : ''}`
          : to === 'Review'
            ? `Diajukan ke tahap Review oleh ${input.actor}.`
            : `Dikembalikan ke Draft oleh ${input.actor}.${reviewNotes ? ` Catatan: ${reviewNotes}` : ''}`;

    const affectedWorkspaces = existing.mappings
      .filter((m) => m.active)
      .map((m) => m.workspace_id);

    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db
        .prepare(
          `UPDATE faqs
           SET status = ?, content_owner = ?, reviewer = ?, publisher = ?,
               last_reviewed_at = ?, next_review_date = ?, source_reference = ?,
               content_version = ?, review_notes = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(
          to,
          contentOwner,
          reviewer,
          publisher,
          lastReviewedAt,
          nextReviewDate,
          sourceReference,
          contentVersion,
          reviewNotes,
          now,
          existing.id
        );

      this.db
        .prepare(
          `INSERT INTO faq_versions (
             id, faq_id, version_number, question, answer, question_type,
             search_keywords_json, synonyms_json, tags_json, media_json,
             status, editor, reviewer, publisher, change_summary,
             change_type, affected_workspaces_json,
             created_at, reviewed_at, published_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          `ver-${crypto.randomUUID().slice(0, 12)}`,
          existing.id,
          contentVersion,
          existing.question,
          existing.answer,
          existing.question_type,
          JSON.stringify(existing.search_keywords),
          JSON.stringify(existing.synonyms),
          JSON.stringify(existing.tags),
          JSON.stringify(existing.media),
          to,
          input.actor.slice(0, 160),
          reviewer,
          publisher,
          changeSummary.slice(0, 350),
          `status_${to.toLowerCase()}`,
          JSON.stringify(affectedWorkspaces),
          now,
          lastReviewedAt,
          to === 'Published' ? now : null
        );

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    return { ok: true, data: this.getManagedFaqById(existing.id)! };
  }

  public createCategory(input: CategoryMutationInput): StoreResult<FaqCategory> {
    if (!isValidGuidedTourWorkspaceId(input.workspace_id)) {
      return { ok: false, code: 'INVALID_INPUT', message: 'Workspace kategori tidak valid.' };
    }
    const name = String(input.name || '').trim().slice(0, 120);
    if (name.length < 3) {
      return {
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Nama kategori minimal 3 karakter.'
      };
    }
    const description = String(input.description || '').trim().slice(0, 300);
    const displayOrder = Number.isFinite(Number(input.display_order))
      ? Math.max(1, Math.min(999, Math.round(Number(input.display_order))))
      : 10;
    const status = input.status === 'inactive' ? 'inactive' : 'active';
    const id = `cat-${input.workspace_id.slice(0, 6)}-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();

    try {
      this.db
        .prepare(
          `INSERT INTO faq_categories (
             id, workspace_id, name, description, display_order, status, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(id, input.workspace_id, name, description, displayOrder, status, now, now);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('UNIQUE')) {
        return {
          ok: false,
          code: 'CONFLICT',
          message: 'Nama kategori sudah digunakan di workspace tersebut.'
        };
      }
      throw err;
    }

    const row = this.db
      .prepare('SELECT * FROM faq_categories WHERE id = ? LIMIT 1')
      .get(id) as Record<string, unknown>;
    return { ok: true, data: this.mapCategoryRow(row) };
  }

  public updateCategory(
    categoryId: string,
    input: Partial<CategoryMutationInput>
  ): StoreResult<FaqCategory> {
    const existingRow = this.db
      .prepare('SELECT * FROM faq_categories WHERE id = ? LIMIT 1')
      .get(categoryId) as Record<string, unknown> | undefined;
    if (!existingRow) {
      return { ok: false, code: 'NOT_FOUND', message: 'Kategori tidak ditemukan.' };
    }

    const existing = this.mapCategoryRow(existingRow);
    const name =
      input.name !== undefined ? String(input.name).trim().slice(0, 120) : existing.name;
    if (name.length < 3) {
      return { ok: false, code: 'INVALID_INPUT', message: 'Nama kategori minimal 3 karakter.' };
    }
    const description =
      input.description !== undefined
        ? String(input.description).trim().slice(0, 300)
        : existing.description;
    const displayOrder =
      input.display_order !== undefined && Number.isFinite(Number(input.display_order))
        ? Math.max(1, Math.min(999, Math.round(Number(input.display_order))))
        : existing.display_order;
    const status =
      input.status === 'inactive'
        ? 'inactive'
        : input.status === 'active'
          ? 'active'
          : existing.status;
    const now = new Date().toISOString();

    try {
      this.db
        .prepare(
          `UPDATE faq_categories
           SET name = ?, description = ?, display_order = ?, status = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(name, description, displayOrder, status, now, categoryId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('UNIQUE')) {
        return {
          ok: false,
          code: 'CONFLICT',
          message: 'Nama kategori sudah digunakan di workspace tersebut.'
        };
      }
      throw err;
    }

    const updated = this.db
      .prepare('SELECT * FROM faq_categories WHERE id = ? LIMIT 1')
      .get(categoryId) as Record<string, unknown>;
    return { ok: true, data: this.mapCategoryRow(updated) };
  }
}

let defaultFaqStore: FaqStore | null = null;

export function getDefaultFaqStore(): FaqStore {
  if (!defaultFaqStore) {
    const dbPath =
      process.env.FAQ_DB_PATH || path.resolve(process.cwd(), 'data', 'role_based_faq.sqlite');
    defaultFaqStore = new FaqStore(dbPath);
  }
  return defaultFaqStore;
}
