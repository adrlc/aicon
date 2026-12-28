// server/guidedTourDevReplayStore.ts
// Completely isolated SQLite store for Developer-Only Guided Tour Development Replay Mode.
// Stored in a dedicated file (data/guided_tour_dev_replay.sqlite) so normal production
// onboarding records in data/guided_tour_onboarding.sqlite are NEVER touched, deleted, or overwritten.
// Uses parameterized prepared statements and atomic transactions exclusively.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  VALID_GUIDED_TOUR_WORKSPACES,
  isValidGuidedTourPersistableStatus,
  isValidGuidedTourWorkspaceId,
  isValidTourVersion,
  type GuidedTourDevReplayOverview,
  type GuidedTourDevReplayWorkspaceStatus,
  type GuidedTourOnboardingRecord,
  type GuidedTourPersistableStatus,
  type GuidedTourWorkspaceId
} from '../src/types/guidedTour.ts';

interface SqliteCycleRow {
  developer_id: string;
  replay_cycle_id: string;
  activated_at: string;
  reset_count: number;
  tour_version: string;
}

interface SqliteDevStatusRow {
  developer_id: string;
  replay_cycle_id: string;
  workspace_id: GuidedTourWorkspaceId;
  tour_version: string;
  status: GuidedTourOnboardingRecord['status'];
  started_at: string | null;
  completed_at: string | null;
  skipped_at: string | null;
  updated_at: string;
}

export type UpsertDevReplayStatusResult =
  | {
      ok: true;
      replayCycleId: string;
      idempotent: boolean;
      record: GuidedTourOnboardingRecord;
    }
  | {
      ok: false;
      code: 'INVALID_INPUT' | 'NO_ACTIVE_CYCLE' | 'INVALID_TRANSITION' | 'STORE_ERROR';
      message: string;
    };

const DEV_REPLAY_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS dev_replay_cycles (
  developer_id TEXT PRIMARY KEY,
  replay_cycle_id TEXT NOT NULL,
  activated_at TEXT NOT NULL,
  reset_count INTEGER NOT NULL DEFAULT 1,
  tour_version TEXT NOT NULL DEFAULT 'v1.0'
);

CREATE TABLE IF NOT EXISTS dev_replay_workspace_status (
  developer_id TEXT NOT NULL,
  replay_cycle_id TEXT NOT NULL,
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
  PRIMARY KEY (developer_id, replay_cycle_id, workspace_id, tour_version)
);

CREATE INDEX IF NOT EXISTS idx_dev_replay_lookup
  ON dev_replay_workspace_status (developer_id, replay_cycle_id, workspace_id, tour_version);
`;

const DEFAULT_TOUR_VERSION = 'v1.0';

function buildEmptyWorkspacesMap(
  tourVersion: string
): Record<GuidedTourWorkspaceId, GuidedTourDevReplayWorkspaceStatus> {
  return {
    circle: {
      workspace_id: 'circle',
      tour_version: tourVersion,
      status: 'Not Started',
      started_at: null,
      completed_at: null,
      skipped_at: null,
      updated_at: ''
    },
    facilitator: {
      workspace_id: 'facilitator',
      tour_version: tourVersion,
      status: 'Not Started',
      started_at: null,
      completed_at: null,
      skipped_at: null,
      updated_at: ''
    },
    business_unit_committee: {
      workspace_id: 'business_unit_committee',
      tour_version: tourVersion,
      status: 'Not Started',
      started_at: null,
      completed_at: null,
      skipped_at: null,
      updated_at: ''
    },
    central_committee_hc: {
      workspace_id: 'central_committee_hc',
      tour_version: tourVersion,
      status: 'Not Started',
      started_at: null,
      completed_at: null,
      skipped_at: null,
      updated_at: ''
    }
  };
}

export class GuidedTourDevReplayStore {
  private readonly db: DatabaseSync;

  constructor(dbFilePath: string) {
    if (dbFilePath !== ':memory:') {
      const dir = path.dirname(dbFilePath);
      fs.mkdirSync(dir, { recursive: true });
    }
    this.db = new DatabaseSync(dbFilePath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec(DEV_REPLAY_SCHEMA_SQL);
  }

  getActiveCycle(developerId: string): SqliteCycleRow | null {
    const cleanDevId = String(developerId || '').trim();
    if (!cleanDevId) return null;

    const row = this.db
      .prepare(
        `SELECT developer_id, replay_cycle_id, activated_at, reset_count, tour_version
         FROM dev_replay_cycles
         WHERE developer_id = ?
         LIMIT 1`
      )
      .get(cleanDevId) as SqliteCycleRow | undefined;

    return row || null;
  }

  /**
   * Explicitly starts a new Development Replay Mode cycle for all 4 workspaces,
   * setting every workspace's development status to 'Not Started'.
   * Does NOT read or modify normal user onboarding records.
   */
  resetAllWorkspaces(params: {
    developerId: string;
    tourVersion?: string;
    nowIso?: string;
  }): GuidedTourDevReplayOverview {
    const cleanDevId = String(params.developerId || '').trim();
    if (!cleanDevId) {
      throw new Error('developerId wajib diisi untuk reset Development Replay Mode.');
    }
    const tourVersion =
      params.tourVersion && isValidTourVersion(params.tourVersion)
        ? params.tourVersion.trim()
        : DEFAULT_TOUR_VERSION;
    const nowIso = params.nowIso || new Date().toISOString();
    const replayCycleId = `replay_${crypto.randomUUID()}`;

    this.db.exec('BEGIN IMMEDIATE');
    try {
      const existingCycle = this.getActiveCycle(cleanDevId);
      const nextCount = (existingCycle?.reset_count ?? 0) + 1;

      this.db
        .prepare(
          `INSERT INTO dev_replay_cycles
            (developer_id, replay_cycle_id, activated_at, reset_count, tour_version)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(developer_id) DO UPDATE SET
             replay_cycle_id = excluded.replay_cycle_id,
             activated_at = excluded.activated_at,
             reset_count = excluded.reset_count,
             tour_version = excluded.tour_version`
        )
        .run(cleanDevId, replayCycleId, nowIso, nextCount, tourVersion);

      const insertWsStmt = this.db.prepare(
        `INSERT INTO dev_replay_workspace_status
          (developer_id, replay_cycle_id, workspace_id, tour_version, status, started_at, completed_at, skipped_at, updated_at)
         VALUES (?, ?, ?, ?, 'Not Started', NULL, NULL, NULL, ?)`
      );

      for (const workspaceId of VALID_GUIDED_TOUR_WORKSPACES) {
        insertWsStmt.run(cleanDevId, replayCycleId, workspaceId, tourVersion, nowIso);
      }

      this.db.exec('COMMIT');
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // ignore rollback failure
      }
      throw err;
    }

    return this.getOverview({ developerId: cleanDevId, tourVersion });
  }

  getOverview(params: {
    developerId: string;
    tourVersion?: string;
  }): GuidedTourDevReplayOverview {
    const cleanDevId = String(params.developerId || '').trim();
    const cycle = this.getActiveCycle(cleanDevId);
    const tourVersion =
      params.tourVersion && isValidTourVersion(params.tourVersion)
        ? params.tourVersion.trim()
        : cycle?.tour_version || DEFAULT_TOUR_VERSION;

    const workspaces = buildEmptyWorkspacesMap(tourVersion);

    if (!cycle) {
      return {
        active: false,
        developer_id: cleanDevId,
        replay_cycle_id: null,
        activated_at: null,
        reset_count: 0,
        tour_version: tourVersion,
        workspaces
      };
    }

    const rows = this.db
      .prepare(
        `SELECT developer_id, replay_cycle_id, workspace_id, tour_version, status, started_at, completed_at, skipped_at, updated_at
         FROM dev_replay_workspace_status
         WHERE developer_id = ? AND replay_cycle_id = ? AND tour_version = ?`
      )
      .all(cleanDevId, cycle.replay_cycle_id, tourVersion) as unknown as SqliteDevStatusRow[];

    for (const row of rows) {
      if (isValidGuidedTourWorkspaceId(row.workspace_id)) {
        workspaces[row.workspace_id] = {
          workspace_id: row.workspace_id,
          tour_version: row.tour_version,
          status: row.status,
          started_at: row.started_at ?? null,
          completed_at: row.completed_at ?? null,
          skipped_at: row.skipped_at ?? null,
          updated_at: row.updated_at
        };
      }
    }

    return {
      active: true,
      developer_id: cleanDevId,
      replay_cycle_id: cycle.replay_cycle_id,
      activated_at: cycle.activated_at,
      reset_count: cycle.reset_count,
      tour_version: tourVersion,
      workspaces
    };
  }

  /**
   * Reads development replay status for a single workspace if (and ONLY if)
   * the developer has an active Development Replay Mode cycle.
   * Returns null when Replay Mode has not been explicitly activated.
   */
  getReplayStatusForWorkspace(params: {
    developerId: string;
    workspaceId: GuidedTourWorkspaceId;
    tourVersion: string;
  }): { replayCycleId: string; record: GuidedTourOnboardingRecord } | null {
    const cleanDevId = String(params.developerId || '').trim();
    if (
      !cleanDevId ||
      !isValidGuidedTourWorkspaceId(params.workspaceId) ||
      !isValidTourVersion(params.tourVersion)
    ) {
      return null;
    }

    const cycle = this.getActiveCycle(cleanDevId);
    if (!cycle) {
      return null;
    }

    const row = this.db
      .prepare(
        `SELECT developer_id, replay_cycle_id, workspace_id, tour_version, status, started_at, completed_at, skipped_at, updated_at
         FROM dev_replay_workspace_status
         WHERE developer_id = ? AND replay_cycle_id = ? AND workspace_id = ? AND tour_version = ?
         LIMIT 1`
      )
      .get(cleanDevId, cycle.replay_cycle_id, params.workspaceId, params.tourVersion) as
      | SqliteDevStatusRow
      | undefined;

    if (row) {
      return {
        replayCycleId: cycle.replay_cycle_id,
        record: {
          id: `dev_${cycle.replay_cycle_id}_${row.workspace_id}`,
          user_id: cleanDevId,
          workspace_id: row.workspace_id,
          tour_version: row.tour_version,
          status: row.status,
          started_at: row.started_at ?? null,
          completed_at: row.completed_at ?? null,
          skipped_at: row.skipped_at ?? null,
          updated_at: row.updated_at
        }
      };
    }

    return {
      replayCycleId: cycle.replay_cycle_id,
      record: {
        id: `dev_${cycle.replay_cycle_id}_${params.workspaceId}`,
        user_id: cleanDevId,
        workspace_id: params.workspaceId,
        tour_version: params.tourVersion,
        status: 'Not Started',
        started_at: null,
        completed_at: null,
        skipped_at: null,
        updated_at: cycle.activated_at
      }
    };
  }

  /**
   * Updates development status ONLY within the developer's active replay cycle.
   * Enforces the same idempotent & terminal-state semantics per cycle so once
   * a workspace is Skipped or Completed during a cycle, it will not auto-open again
   * until the developer explicitly runs a new Reset.
   */
  upsertReplayStatus(params: {
    developerId: string;
    workspaceId: GuidedTourWorkspaceId;
    tourVersion: string;
    status: GuidedTourPersistableStatus;
    nowIso?: string;
  }): UpsertDevReplayStatusResult {
    const cleanDevId = String(params.developerId || '').trim();
    if (
      !cleanDevId ||
      !isValidGuidedTourWorkspaceId(params.workspaceId) ||
      !isValidTourVersion(params.tourVersion) ||
      !isValidGuidedTourPersistableStatus(params.status)
    ) {
      return {
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Parameter status Development Replay Mode tidak valid.'
      };
    }

    const cycle = this.getActiveCycle(cleanDevId);
    if (!cycle) {
      return {
        ok: false,
        code: 'NO_ACTIVE_CYCLE',
        message: 'Development Replay Mode belum diaktifkan melalui perintah reset eksplisit.'
      };
    }

    const nowIso = params.nowIso || new Date().toISOString();

    try {
      this.db.exec('BEGIN IMMEDIATE');
      const existing = this.db
        .prepare(
          `SELECT developer_id, replay_cycle_id, workspace_id, tour_version, status, started_at, completed_at, skipped_at, updated_at
           FROM dev_replay_workspace_status
           WHERE developer_id = ? AND replay_cycle_id = ? AND workspace_id = ? AND tour_version = ?
           LIMIT 1`
        )
        .get(cleanDevId, cycle.replay_cycle_id, params.workspaceId, params.tourVersion) as
        | SqliteDevStatusRow
        | undefined;

      if (!existing) {
        const startedAt = nowIso;
        const completedAt = params.status === 'Completed' ? nowIso : null;
        const skippedAt = params.status === 'Skipped' ? nowIso : null;

        this.db
          .prepare(
            `INSERT INTO dev_replay_workspace_status
              (developer_id, replay_cycle_id, workspace_id, tour_version, status, started_at, completed_at, skipped_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            cleanDevId,
            cycle.replay_cycle_id,
            params.workspaceId,
            params.tourVersion,
            params.status,
            startedAt,
            completedAt,
            skippedAt,
            nowIso
          );
        this.db.exec('COMMIT');

        return {
          ok: true,
          replayCycleId: cycle.replay_cycle_id,
          idempotent: false,
          record: {
            id: `dev_${cycle.replay_cycle_id}_${params.workspaceId}`,
            user_id: cleanDevId,
            workspace_id: params.workspaceId,
            tour_version: params.tourVersion,
            status: params.status,
            started_at: startedAt,
            completed_at: completedAt,
            skipped_at: skippedAt,
            updated_at: nowIso
          }
        };
      }

      if (existing.status === params.status) {
        this.db.exec('COMMIT');
        return {
          ok: true,
          replayCycleId: cycle.replay_cycle_id,
          idempotent: true,
          record: {
            id: `dev_${cycle.replay_cycle_id}_${existing.workspace_id}`,
            user_id: cleanDevId,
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

      if (existing.status === 'Completed' || existing.status === 'Skipped') {
        this.db.exec('COMMIT');
        return {
          ok: false,
          code: 'INVALID_TRANSITION',
          message: `Status replay untuk siklus ini sudah final (${existing.status}). Jalankan reset eksplisit untuk mengulang kembali.`
        };
      }

      const preservedStartedAt = existing.started_at || nowIso;
      const completedAt = params.status === 'Completed' ? nowIso : null;
      const skippedAt = params.status === 'Skipped' ? nowIso : null;

      this.db
        .prepare(
          `UPDATE dev_replay_workspace_status
           SET status = ?, started_at = ?, completed_at = ?, skipped_at = ?, updated_at = ?
           WHERE developer_id = ? AND replay_cycle_id = ? AND workspace_id = ? AND tour_version = ?`
        )
        .run(
          params.status,
          preservedStartedAt,
          completedAt,
          skippedAt,
          nowIso,
          cleanDevId,
          cycle.replay_cycle_id,
          params.workspaceId,
          params.tourVersion
        );
      this.db.exec('COMMIT');

      return {
        ok: true,
        replayCycleId: cycle.replay_cycle_id,
        idempotent: false,
        record: {
          id: `dev_${cycle.replay_cycle_id}_${params.workspaceId}`,
          user_id: cleanDevId,
          workspace_id: params.workspaceId,
          tour_version: params.tourVersion,
          status: params.status,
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
        message: 'Gagal menyimpan status Development Replay Mode.'
      };
    }
  }

  close(): void {
    this.db.close();
  }
}

let defaultDevReplayStore: GuidedTourDevReplayStore | null = null;

export function getDefaultGuidedTourDevReplayStore(): GuidedTourDevReplayStore {
  if (!defaultDevReplayStore) {
    const dbPath = path.resolve(process.cwd(), 'data', 'guided_tour_dev_replay.sqlite');
    defaultDevReplayStore = new GuidedTourDevReplayStore(dbPath);
  }
  return defaultDevReplayStore;
}
