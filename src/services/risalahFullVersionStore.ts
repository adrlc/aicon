// src/services/risalahFullVersionStore.ts
// Dual-mode Circle-isolated persistence for Risalah Full Version immutable snapshots.
// Uses Google Apps Script (Risalah_Full_Versions sheet) when Cloud Mode is active,
// and localStorage keyed strictly by participationId in local mode (and as fast local mirror).

import type {
  FullVersionCompilationStatus,
  FullVersionOutputFormat,
  FullVersionStepSnapshot,
  RisalahFullVersionRecord
} from '../types/risalahFullVersion';
import {
  type GasEvidenceFile,
  type GasFullVersionPayload,
  gasCreateFullVersion,
  gasListFullVersions,
  gasUpdateFullVersionCompilation,
  isGasBackendConfigured
} from './gasApi';
import type { RawDocumentRecord } from '../utils/risalahDocumentVersioning';
import {
  compareFullVersionsDesc,
  createImmutableFullVersionSnapshot,
  reconcileFullVersionHistory
} from '../utils/risalahFullVersionEngine';

function getLocalFullVersionsKey(participationId: string): string {
  return `aicon:risalah-full-versions:v1:${String(participationId).trim()}`;
}

function toGasPayload(rec: RisalahFullVersionRecord): GasFullVersionPayload {
  const serializedEntries: FullVersionStepSnapshot[] = [
    ...(rec.abstractDoc?.available ? [rec.abstractDoc] : []),
    ...(rec.steps || [])
  ];
  return {
    fullVersionId: rec.fullVersionId,
    participationId: rec.participationId,
    circleId: rec.circleId,
    circleName: rec.circleName,
    majorVersion: rec.majorVersion,
    minorVersion: rec.minorVersion,
    versionTag: rec.versionTag,
    createdAt: rec.createdAt,
    createdBy: rec.createdBy,
    triggeringStep: rec.triggeringStep,
    triggeringStepTitle: rec.triggeringStepTitle,
    triggeringStepVersionNumber: rec.triggeringStepVersionNumber,
    triggeringStepVersionTag: rec.triggeringStepVersionTag,
    triggeringEvidenceId: rec.triggeringEvidenceId,
    triggeringFileName: rec.triggeringFileName,
    uploadedStepsCount: rec.uploadedStepsCount,
    missingStepsCount: rec.missingStepsCount,
    isComplete: rec.isComplete,
    stepsJson: JSON.stringify(serializedEntries),
    compilationStatus: rec.compilationStatus,
    compiledFormat: rec.compiledFormat,
    compiledFileId: rec.compiledFileId,
    compiledFileName: rec.compiledFileName,
    compiledViewUrl: rec.compiledViewUrl,
    compiledAt: rec.compiledAt,
    compiledPageCount: rec.compiledPageCount,
    compilationError: rec.compilationError,
    compilationNote: rec.compilationNote
  };
}

function fromGasPayload(raw: GasFullVersionPayload): RisalahFullVersionRecord {
  let parsedEntries: FullVersionStepSnapshot[] = [];
  try {
    parsedEntries = JSON.parse(String(raw.stepsJson || '[]')) as FullVersionStepSnapshot[];
  } catch {
    parsedEntries = [];
  }

  const abstractEntry = parsedEntries.find((entry) => Number(entry?.step) === 0 && entry?.available) || null;
  const parsedSteps = parsedEntries.filter((entry) => Number(entry?.step) >= 1 && Number(entry?.step) <= 8);
  const rawTrigStep = raw.triggeringStep;
  const triggeringStep =
    rawTrigStep === 0 || String(rawTrigStep).trim() === '0'
      ? 0
      : Number(rawTrigStep || 1);

  return {
    fullVersionId: String(raw.fullVersionId || ''),
    participationId: String(raw.participationId || ''),
    circleId: String(raw.circleId || ''),
    circleName: String(raw.circleName || ''),
    majorVersion: Math.max(1, Number(raw.majorVersion || 1)),
    minorVersion: Math.max(0, Math.min(9, Number(raw.minorVersion || 0))),
    versionTag: String(raw.versionTag || `V${raw.majorVersion || 1}.${raw.minorVersion || 0}`),
    createdAt: String(raw.createdAt || ''),
    createdBy: String(raw.createdBy || 'Tim Circle'),
    triggeringStep,
    triggeringStepTitle: String(raw.triggeringStepTitle || (triggeringStep === 0 ? 'Abstrak' : '')),
    triggeringStepVersionNumber: Number(raw.triggeringStepVersionNumber || 1),
    triggeringStepVersionTag: String(raw.triggeringStepVersionTag || 'V1'),
    triggeringEvidenceId: String(raw.triggeringEvidenceId || ''),
    triggeringFileName: String(raw.triggeringFileName || ''),
    uploadedStepsCount: Number(raw.uploadedStepsCount || 0),
    missingStepsCount: Number(raw.missingStepsCount || 8),
    isComplete: Boolean(raw.isComplete) || String(raw.isComplete).toUpperCase() === 'TRUE',
    abstractDoc: abstractEntry,
    hasAbstract: Boolean(abstractEntry?.available),
    steps: parsedSteps,
    compilationStatus: (String(raw.compilationStatus || 'MENUNGGU_KOMPILASI') as FullVersionCompilationStatus),
    compiledFormat: (String(raw.compiledFormat || 'NONE') as FullVersionOutputFormat),
    compiledFileId: raw.compiledFileId ? String(raw.compiledFileId) : undefined,
    compiledFileName: raw.compiledFileName ? String(raw.compiledFileName) : undefined,
    compiledViewUrl: raw.compiledViewUrl ? String(raw.compiledViewUrl) : undefined,
    compiledAt: raw.compiledAt ? String(raw.compiledAt) : undefined,
    compiledPageCount: raw.compiledPageCount ? Number(raw.compiledPageCount) : undefined,
    compilationError: raw.compilationError ? String(raw.compilationError) : undefined,
    compilationNote: raw.compilationNote ? String(raw.compilationNote) : undefined
  };
}

export function readLocalFullVersions(participationId: string): RisalahFullVersionRecord[] {
  try {
    const raw = localStorage.getItem(getLocalFullVersionsKey(participationId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RisalahFullVersionRecord[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => String(item.participationId) === String(participationId))
      .sort(compareFullVersionsDesc);
  } catch {
    return [];
  }
}

export function writeLocalFullVersions(
  participationId: string,
  records: RisalahFullVersionRecord[]
): void {
  try {
    const isolated = (records || [])
      .filter((item) => String(item.participationId) === String(participationId))
      .sort(compareFullVersionsDesc);
    localStorage.setItem(getLocalFullVersionsKey(participationId), JSON.stringify(isolated));
  } catch {
    // Ignore storage quota warning
  }
}

/**
 * Loads Full Version history strictly for the given Circle and reconciles with actual uploaded files.
 * - Preserves every existing immutable snapshot.
 * - Does NOT increment versions on refresh/re-render; only backfills unrecorded historical uploads once.
 */
export async function loadFullVersionsForCircle(params: {
  participationId: string;
  circleId: string;
  circleName: string;
  allFiles: (GasEvidenceFile | RawDocumentRecord)[];
}): Promise<RisalahFullVersionRecord[]> {
  const { participationId, circleId, circleName, allFiles } = params;
  let persisted = readLocalFullVersions(participationId);

  if (isGasBackendConfigured()) {
    const remoteRes = await gasListFullVersions(participationId);
    if (remoteRes.ok && remoteRes.data?.versions && remoteRes.data.versions.length > 0) {
      const remoteRecords = remoteRes.data.versions.map(fromGasPayload);
      // Merge by triggeringEvidenceId (preferring remote authoritative metadata)
      const byEvidence = new Map<string, RisalahFullVersionRecord>();
      persisted.forEach((loc) => {
        if (loc.triggeringEvidenceId) byEvidence.set(loc.triggeringEvidenceId, loc);
      });
      remoteRecords.forEach((rem) => {
        if (rem.triggeringEvidenceId) byEvidence.set(rem.triggeringEvidenceId, rem);
      });
      persisted = Array.from(byEvidence.values()).sort(compareFullVersionsDesc);
    }
  }

  const { snapshotsDesc, addedSnapshots } = reconcileFullVersionHistory({
    participationId,
    circleId,
    circleName,
    persistedSnapshots: persisted,
    allFiles
  });

  if (addedSnapshots.length > 0 || snapshotsDesc.length !== persisted.length) {
    writeLocalFullVersions(participationId, snapshotsDesc);
    if (isGasBackendConfigured() && addedSnapshots.length > 0) {
      // Best-effort sequential backfill to GAS sheet in ascending order
      const ascending = [...addedSnapshots].sort((a, b) => -compareFullVersionsDesc(a, b));
      for (const snap of ascending) {
        try {
          await gasCreateFullVersion(toGasPayload(snap));
        } catch {
          // Non-fatal: local mirror stays intact
        }
      }
    }
  }

  return snapshotsDesc;
}

/**
 * Strictly read-only Full Version loader for Facilitator Workspace (and other read-only roles).
 * - Fetches the exact authoritative Circle snapshots from the shared Full Version store.
 * - Reconciles deterministically in memory if historical uploads predate Full Version persistence.
 * - NEVER creates snapshots, NEVER writes to GAS/database, NEVER writes to localStorage, and NEVER increments versions.
 */
export async function loadFullVersionsReadOnlyForCircle(params: {
  participationId: string;
  circleId: string;
  circleName: string;
  allFiles: (GasEvidenceFile | RawDocumentRecord)[];
  actorRole?: 'FACILITATOR' | 'DEPT_HEAD' | 'COMMITTEE';
  actorEmployeeId?: string;
  actorPicUnit?: string;
  actorCommitteeScope?: 'UNIT' | 'HC';
  gasListImpl?: typeof gasListFullVersions;
  isGasConfiguredImpl?: () => boolean;
}): Promise<{
  ok: boolean;
  snapshots: RisalahFullVersionRecord[];
  accessDenied?: boolean;
  error?: string;
}> {
  const {
    participationId,
    circleId,
    circleName,
    allFiles,
    actorRole = 'FACILITATOR',
    actorEmployeeId,
    actorPicUnit,
    actorCommitteeScope,
    gasListImpl = gasListFullVersions,
    isGasConfiguredImpl = isGasBackendConfigured
  } = params;

  let persisted: RisalahFullVersionRecord[] = [];

  if (isGasConfiguredImpl()) {
    const remoteRes = await gasListImpl(participationId, {
      actorRole,
      actorEmployeeId,
      actorPicUnit,
      actorCommitteeScope
    });

    if (!remoteRes.ok) {
      const errLower = String(remoteRes.error || '').toLowerCase();
      if (
        errLower.includes('akses ditolak') ||
        errLower.includes('kewenangan') ||
        errLower.includes('wewenang') ||
        errLower.includes('permission')
      ) {
        return {
          ok: false,
          snapshots: [],
          accessDenied: true,
          error: remoteRes.error || 'Akses ditolak: Circle ini berada di luar kewenangan pendampingan Anda.'
        };
      }
    }

    if (remoteRes.ok && remoteRes.data?.versions && remoteRes.data.versions.length > 0) {
      persisted = remoteRes.data.versions.map(fromGasPayload).sort(compareFullVersionsDesc);
    }
  } else {
    persisted = readLocalFullVersions(participationId);
  }

  // Deterministic in-memory reconciliation ONLY — zero DB writes, zero localStorage writes!
  const { snapshotsDesc } = reconcileFullVersionHistory({
    participationId,
    circleId,
    circleName,
    persistedSnapshots: persisted,
    allFiles
  });

  return {
    ok: true,
    snapshots: snapshotsDesc
  };
}

/**
 * Records a brand-new immutable Full Version snapshot immediately after a successful Step upload.
 * Strictly idempotent by `triggeringEvidenceId`. Never called on failed uploads or refreshes.
 */
export async function recordFullVersionAfterUpload(params: {
  participationId: string;
  circleId: string;
  circleName: string;
  existingSnapshots: RisalahFullVersionRecord[];
  allFilesIncludingNew: (GasEvidenceFile | RawDocumentRecord)[];
  triggeringEvidenceId: string;
  createdBy?: string;
}): Promise<{
  snapshot: RisalahFullVersionRecord;
  createdNew: boolean;
  allSnapshotsDesc: RisalahFullVersionRecord[];
}> {
  const result = createImmutableFullVersionSnapshot(params);

  let finalSnapshot = result.snapshot;
  let finalList = result.allSnapshotsDesc;

  if (result.createdNew && isGasBackendConfigured()) {
    try {
      const res = await gasCreateFullVersion(toGasPayload(result.snapshot));
      if (res.ok && res.data?.version) {
        finalSnapshot = fromGasPayload(res.data.version);
        finalList = [
          finalSnapshot,
          ...params.existingSnapshots.filter(
            (s) => s.triggeringEvidenceId !== finalSnapshot.triggeringEvidenceId
          )
        ].sort(compareFullVersionsDesc);
      }
    } catch {
      // Fallback safely to local mirror if GAS endpoint isn't redeployed yet
    }
  }

  writeLocalFullVersions(params.participationId, finalList);
  return {
    snapshot: finalSnapshot,
    createdNew: result.createdNew,
    allSnapshotsDesc: finalList
  };
}

/**
 * Updates compilation status & compiled metadata on an existing immutable Full Version snapshot.
 * NEVER alters version number, createdAt, or Step 1..8 document references.
 */
export async function updateFullVersionCompilationMetadata(params: {
  participationId: string;
  existingSnapshots: RisalahFullVersionRecord[];
  fullVersionId: string;
  compilationStatus: FullVersionCompilationStatus;
  compiledFormat: FullVersionOutputFormat;
  compiledFileName?: string;
  compiledAt?: string;
  compiledPageCount?: number | null;
  compilationError?: string;
  compilationNote?: string;
}): Promise<RisalahFullVersionRecord[]> {
  const {
    participationId,
    existingSnapshots,
    fullVersionId,
    compilationStatus,
    compiledFormat,
    compiledFileName,
    compiledAt,
    compiledPageCount,
    compilationError,
    compilationNote
  } = params;

  const updatedList = existingSnapshots.map((snap) => {
    if (snap.fullVersionId !== fullVersionId) return snap;
    return {
      ...snap,
      compilationStatus,
      compiledFormat,
      compiledFileName: compiledFileName ?? snap.compiledFileName,
      compiledAt: compiledAt ?? snap.compiledAt,
      compiledPageCount:
        compiledPageCount !== undefined ? (compiledPageCount ?? undefined) : snap.compiledPageCount,
      compilationError: compilationError ?? '',
      compilationNote: compilationNote ?? snap.compilationNote
    };
  });

  writeLocalFullVersions(participationId, updatedList);

  if (isGasBackendConfigured()) {
    try {
      await gasUpdateFullVersionCompilation({
        participationId,
        fullVersionId,
        compilationStatus,
        compiledFormat,
        compiledFileName,
        compiledAt,
        compiledPageCount,
        compilationError,
        compilationNote
      });
    } catch {
      // Best-effort remote status sync
    }
  }

  return updatedList;
}
