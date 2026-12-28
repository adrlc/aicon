// server/guidedTourStore.ts
// Additive SQLite persistence store for First-Time Guided Tour onboarding records.
// Uses Node.js built-in node:sqlite (DatabaseSync) with parameterized queries and
// UNIQUE(user_id, workspace_id, tour_version) constraint for idempotent writes.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  isValidGuidedTourPersistableStatus,
  isValidGuidedTourWorkspaceId,
  isValidTourVersion,
  type GuidedTourOnboardingRecord,
  type GuidedTourPersistableStatus,
  type GuidedTourWorkspaceId
} from '../src/types/guidedTour.ts';

interface SqliteTourRow {
  id: string;
  user_id: string;
  workspace_id: GuidedTourWorkspaceId;
  tour_version: string;
  status: GuidedTourOnboardingRecord['status'];
  started_at: string | null;
  completed_at: string | null;
  skipped_at: string | null;
  updated_at: string;
}

export interface UpsertTourStatusInput {
  userId: string;
  workspaceId: GuidedTourWorkspaceId;
  tourVersion: string;
  status: GuidedTourPersistableStatus;
  nowIso?: string;
}

export type UpsertTourStatusResult =
  | { ok: true; record: GuidedTourOnboardingRecord; idempotent: boolean }
  | { ok: false; code: 'INVALID_INPUT' | 'INVALID_TRANSITION' | 'STORE_ERROR'; message: string };

const SCHEMA_SQL = `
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
`;

export class GuidedTourStore {
  private readonly db: DatabaseSync;

  constructor(dbFilePath: string) {
    if (dbFilePath !== ':memory:') {
      const dir = path.dirname(dbFilePath);
      fs.mkdirSync(dir, { recursive: true });
    }
    this.db = new DatabaseSync(dbFilePath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec(SCHEMA_SQL);
  }

  getStatus(params: {
    userId: string;
    workspaceId: GuidedTourWorkspaceId;
    tourVersion: string;
  }): GuidedTourOnboardingRecord {
    const stmt = this.db.prepare(
      `SELECT id, user_id, workspace_id, tour_version, status, started_at, completed_at, skipped_at, updated_at
       FROM guided_tour_onboarding
       WHERE user_id = ? AND workspace_id = ? AND tour_version = ?
       LIMIT 1`
    );
    const row = stmt.get(params.userId, params.workspaceId, params.tourVersion) as
      | SqliteTourRow
      | undefined;

    if (row) {
      return {
        id: row.id,
        user_id: row.user_id,
        workspace_id: row.workspace_id,
        tour_version: row.tour_version,
        status: row.status,
        started_at: row.started_at ?? null,
        completed_at: row.completed_at ?? null,
        skipped_at: row.skipped_at ?? null,
        updated_at: row.updated_at
      };
    }

    return {
      id: '',
      user_id: params.userId,
      workspace_id: params.workspaceId,
      tour_version: params.tourVersion,
      status: 'Not Started',
      started_at: null,
      completed_at: null,
      skipped_at: null,
      updated_at: ''
    };
  }

  upsertStatus(input: UpsertTourStatusInput): UpsertTourStatusResult {
    const userId = String(input.userId || '').trim();
    if (
      !userId ||
      !isValidGuidedTourWorkspaceId(input.workspaceId) ||
      !isValidTourVersion(input.tourVersion) ||
      !isValidGuidedTourPersistableStatus(input.status)
    ) {
      return {
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Parameter status Guided Tour tidak valid.'
      };
    }

    const nowIso = input.nowIso || new Date().toISOString();

    try {
      this.db.exec('BEGIN IMMEDIATE');
      const selectStmt = this.db.prepare(
        `SELECT id, user_id, workspace_id, tour_version, status, started_at, completed_at, skipped_at, updated_at
         FROM guided_tour_onboarding
         WHERE user_id = ? AND workspace_id = ? AND tour_version = ?
         LIMIT 1`
      );
      const existing = selectStmt.get(userId, input.workspaceId, input.tourVersion) as
        | SqliteTourRow
        | undefined;

      if (!existing) {
        const id = `gt_${crypto.randomUUID()}`;
        const startedAt = nowIso;
        const completedAt = input.status === 'Completed' ? nowIso : null;
        const skippedAt = input.status === 'Skipped' ? nowIso : null;

        const insertStmt = this.db.prepare(
          `INSERT INTO guided_tour_onboarding
            (id, user_id, workspace_id, tour_version, status, started_at, completed_at, skipped_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        insertStmt.run(
          id,
          userId,
          input.workspaceId,
          input.tourVersion,
          input.status,
          startedAt,
          completedAt,
          skippedAt,
          nowIso
        );
        this.db.exec('COMMIT');

        return {
          ok: true,
          idempotent: false,
          record: {
            id,
            user_id: userId,
            workspace_id: input.workspaceId,
            tour_version: input.tourVersion,
            status: input.status,
            started_at: startedAt,
            completed_at: completedAt,
            skipped_at: skippedAt,
            updated_at: nowIso
          }
        };
      }

      // Idempotent handling: same status requested again (e.g. double click or retry)
      if (existing.status === input.status) {
        this.db.exec('COMMIT');
        return {
          ok: true,
          idempotent: true,
          record: {
            id: existing.id,
            user_id: existing.user_id,
            workspace_id: existing.workspace_id,
            tour_version: existing.tour_version,
            status: existing.status,
            started_at: existing.started_at ?? null,
            completed_at: existing.completed_at ?? null,
            skipped_at: existing.skipped_at ?? null,
            updated_at: existing.updated_at
          }
        };
      }

      // Terminal states (Completed / Skipped) must NEVER downgrade back to In Progress
      // or overwrite each other silently.
      if (existing.status === 'Completed' || existing.status === 'Skipped') {
        this.db.exec('COMMIT');
        return {
          ok: false,
          code: 'INVALID_TRANSITION',
          message: `Status onboarding sudah final (${existing.status}) dan tidak dapat diubah ke ${input.status}.`
        };
      }

      // Transition from 'Not Started' or 'In Progress' -> 'Skipped' | 'Completed'
      // Preserve original started_at!
      const preservedStartedAt = existing.started_at || nowIso;
      const completedAt = input.status === 'Completed' ? nowIso : null;
      const skippedAt = input.status === 'Skipped' ? nowIso : null;

      const updateStmt = this.db.prepare(
        `UPDATE guided_tour_onboarding
         SET status = ?, started_at = ?, completed_at = ?, skipped_at = ?, updated_at = ?
         WHERE id = ?`
      );
      updateStmt.run(
        input.status,
        preservedStartedAt,
        completedAt,
        skippedAt,
        nowIso,
        existing.id
      );
      this.db.exec('COMMIT');

      return {
        ok: true,
        idempotent: false,
        record: {
          id: existing.id,
          user_id: existing.user_id,
          workspace_id: existing.workspace_id,
          tour_version: existing.tour_version,
          status: input.status,
          started_at: preservedStartedAt,
          completed_at: completedAt,
          skipped_at: skippedAt,
          updated_at: nowIso
        }
      };
    } catch {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // ignore rollback error
      }
      return {
        ok: false,
        code: 'STORE_ERROR',
        message: 'Gagal menyimpan status onboarding ke database.'
      };
    }
  }

  close(): void {
    this.db.close();
  }
}

let defaultStoreInstance: GuidedTourStore | null = null;

export function getDefaultGuidedTourStore(): GuidedTourStore {
  if (!defaultStoreInstance) {
    const dbPath = path.resolve(process.cwd(), 'data', 'guided_tour_onboarding.sqlite');
    defaultStoreInstance = new GuidedTourStore(dbPath);
  }
  return defaultStoreInstance;
}
