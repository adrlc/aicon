// src/utils/risalahFullVersionEngine.ts
// Pure, deterministic engine for Risalah Full Version numbering (V1.0 -> V1.9 -> V2.0),
// immutable 8-Step snapshot construction, idempotent reconciliation, and status helpers.

import type { GasEvidenceFile } from '../services/gasApi';
import type {
  FullVersionCompilationStatus,
  FullVersionStepSnapshot,
  RisalahFullVersionRecord,
  SourceAccessStatus
} from '../types/risalahFullVersion';
import {
  ABSTRAK_DOCUMENT_TYPE_LABEL,
  ABSTRAK_STEP_NUMBER,
  type ConsolidatedReviewResult,
  type RawDocumentRecord,
  getFileTypeLabel,
  isAbstrakDocument,
  isStepVideoFile,
  normalizeDocumentType
} from './risalahDocumentVersioning';

export interface FullVersionStepDefinition {
  step: number;
  phase: 'PLAN' | 'DO' | 'CHECK' | 'ACTION';
  title: string;
}

export const FULL_VERSION_EIGHT_STEPS: FullVersionStepDefinition[] = [
  { step: 1, phase: 'PLAN', title: 'Menentukan Tema' },
  { step: 2, phase: 'PLAN', title: 'Analisis Kondisi yang Ada' },
  { step: 3, phase: 'PLAN', title: 'Menetapkan Target' },
  { step: 4, phase: 'PLAN', title: 'Analisis Sebab Akibat' },
  { step: 5, phase: 'PLAN', title: 'Rencana Penanggulangan' },
  { step: 6, phase: 'DO', title: 'Penerapan Program' },
  { step: 7, phase: 'CHECK', title: 'Evaluasi Hasil' },
  { step: 8, phase: 'ACTION', title: 'Standarisasi dan Rencana Berikutnya' }
];

export function getFullVersionStepTitle(step: number): string {
  if (step === ABSTRAK_STEP_NUMBER) return ABSTRAK_DOCUMENT_TYPE_LABEL;
  return FULL_VERSION_EIGHT_STEPS.find((s) => s.step === step)?.title || `Step ${step}`;
}

export function formatFullVersionTag(majorVersion: number, minorVersion: number): string {
  const safeMajor = Math.max(1, Math.floor(Number(majorVersion) || 1));
  const safeMinor = Math.max(0, Math.min(9, Math.floor(Number(minorVersion) || 0)));
  return `V${safeMajor}.${safeMinor}`;
}

/**
 * Advances a Major.Minor Full Version number strictly by +0.1 with base-10 minor rollover:
 * (none) -> 1.0
 * 1.0 -> 1.1 ... 1.8 -> 1.9 -> 2.0 -> 2.1 ... 2.9 -> 3.0
 */
export function computeNextFullVersion(
  existingSnapshots: Pick<RisalahFullVersionRecord, 'majorVersion' | 'minorVersion'>[]
): { majorVersion: number; minorVersion: number; versionTag: string } {
  if (!existingSnapshots || existingSnapshots.length === 0) {
    return { majorVersion: 1, minorVersion: 0, versionTag: 'V1.0' };
  }

  let maxMajor = 1;
  let maxMinor = -1;

  for (const snap of existingSnapshots) {
    const maj = Math.max(1, Math.floor(Number(snap.majorVersion) || 1));
    const min = Math.max(0, Math.min(9, Math.floor(Number(snap.minorVersion) || 0)));
    if (maj > maxMajor || (maj === maxMajor && min > maxMinor)) {
      maxMajor = maj;
      maxMinor = min;
    }
  }

  if (maxMinor < 0) {
    return { majorVersion: 1, minorVersion: 0, versionTag: 'V1.0' };
  }

  if (maxMinor >= 9) {
    const nextMajor = maxMajor + 1;
    return {
      majorVersion: nextMajor,
      minorVersion: 0,
      versionTag: formatFullVersionTag(nextMajor, 0)
    };
  }

  const nextMinor = maxMinor + 1;
  return {
    majorVersion: maxMajor,
    minorVersion: nextMinor,
    versionTag: formatFullVersionTag(maxMajor, nextMinor)
  };
}

export function compareFullVersionsDesc(
  a: Pick<RisalahFullVersionRecord, 'majorVersion' | 'minorVersion' | 'createdAt'>,
  b: Pick<RisalahFullVersionRecord, 'majorVersion' | 'minorVersion' | 'createdAt'>
): number {
  if (a.majorVersion !== b.majorVersion) return b.majorVersion - a.majorVersion;
  if (a.minorVersion !== b.minorVersion) return b.minorVersion - a.minorVersion;
  return parseIsoTimeMs(b.createdAt) - parseIsoTimeMs(a.createdAt);
}

interface NormalizedUploadEntry {
  id: string;
  step: number;
  fileId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  viewUrl: string;
  uploadedBy: string;
  uploadedAt: string;
  uploadedAtMs: number;
  originalIdx: number;
}

function parseIsoTimeMs(raw?: string): number {
  if (!raw) return 0;
  const direct = new Date(raw).getTime();
  return Number.isNaN(direct) ? 0 : direct;
}

function normalizeUploadEntries(
  allFiles: (GasEvidenceFile | RawDocumentRecord)[]
): NormalizedUploadEntry[] {
  const seen = new Set<string>();
  const normalized: NormalizedUploadEntry[] = [];

  (allFiles || []).forEach((raw, idx) => {
    const rec = raw as RawDocumentRecord;
    // Supporting videos (STEP_VIDEO / video/*) are strictly separated from Risalah PDF documents
    if (isStepVideoFile(rec)) return;
    const isAbstrak = isAbstrakDocument(rec);
    const stepNum = isAbstrak ? ABSTRAK_STEP_NUMBER : Number(rec.step || 0);
    if (!isAbstrak && (stepNum < 1 || stepNum > 8)) return;

    const id = String(
      rec.id || rec.evidenceId || rec.driveFileId || rec.fileId || `doc-${stepNum}-${idx}`
    ).trim();
    if (!id || seen.has(id)) return;
    seen.add(id);

    // Ensure document type normalization stays aligned with Per Step grouping
    if (!isAbstrak) {
      normalizeDocumentType(stepNum, rec.label, rec.documentType);
    }

    const viewUrl = String(rec.driveViewUrl || rec.viewUrl || '').trim();
    const fileId = extractGoogleDriveFileId(
      String(rec.driveFileId || rec.fileId || '').trim(),
      viewUrl
    );
    const uploadedAt = String(rec.uploadedAt || '');

    normalized.push({
      id,
      step: stepNum,
      fileId,
      fileName: String(
        rec.fileName || (isAbstrak ? 'Abstrak' : `Risalah Step ${stepNum}`)
      ),
      mimeType: String(rec.mimeType || ''),
      sizeBytes: Number(rec.sizeBytes || 0),
      viewUrl,
      uploadedBy: String(rec.uploadedBy || 'Tim Circle'),
      uploadedAt,
      uploadedAtMs: parseIsoTimeMs(uploadedAt),
      originalIdx: idx
    });
  });

  // Sort chronologically ascending (oldest first) so Step Version (V1, V2, ...) & Full Version sequence are deterministic
  normalized.sort((a, b) => {
    if (a.uploadedAtMs !== b.uploadedAtMs) return a.uploadedAtMs - b.uploadedAtMs;
    return a.originalIdx - b.originalIdx;
  });

  return normalized;
}

/**
 * Freezes the exact Step 1..8 document references from an ascending list of uploads up to a given point.
 * Always returns exactly 8 entries in strict Step 1 -> Step 8 order.
 */
function buildFrozenStepSnapshots(
  uploadsUpToPointAsc: NormalizedUploadEntry[]
): {
  abstractDoc: FullVersionStepSnapshot | null;
  hasAbstract: boolean;
  steps: FullVersionStepSnapshot[];
  uploadedStepsCount: number;
  missingStepsCount: number;
  stepVersionByEvidenceId: Map<string, number>;
} {
  const countByStep = new Map<number, number>();
  const latestByStep = new Map<
    number,
    { entry: NormalizedUploadEntry; versionNumber: number }
  >();
  const stepVersionByEvidenceId = new Map<string, number>();

  for (const entry of uploadsUpToPointAsc) {
    const nextStepVer = (countByStep.get(entry.step) || 0) + 1;
    countByStep.set(entry.step, nextStepVer);
    stepVersionByEvidenceId.set(entry.id, nextStepVer);
    latestByStep.set(entry.step, { entry, versionNumber: nextStepVer });
  }

  const latestAbstract = latestByStep.get(ABSTRAK_STEP_NUMBER);
  const abstractDoc: FullVersionStepSnapshot | null = latestAbstract
    ? {
        step: ABSTRAK_STEP_NUMBER,
        phase: 'FINALISASI',
        stepTitle: ABSTRAK_DOCUMENT_TYPE_LABEL,
        available: true,
        evidenceId: latestAbstract.entry.id,
        stepVersionNumber: latestAbstract.versionNumber,
        stepVersionTag: `V${latestAbstract.versionNumber}`,
        fileId: latestAbstract.entry.fileId,
        fileName: latestAbstract.entry.fileName,
        mimeType: latestAbstract.entry.mimeType,
        fileTypeLabel: getFileTypeLabel(
          latestAbstract.entry.fileName,
          latestAbstract.entry.mimeType
        ),
        sizeBytes: latestAbstract.entry.sizeBytes,
        viewUrl: latestAbstract.entry.viewUrl,
        uploadedBy: latestAbstract.entry.uploadedBy,
        uploadedAt: latestAbstract.entry.uploadedAt
      }
    : null;

  let uploadedStepsCount = 0;

  const steps: FullVersionStepSnapshot[] = FULL_VERSION_EIGHT_STEPS.map((meta) => {
    const latest = latestByStep.get(meta.step);
    if (!latest) {
      return {
        step: meta.step,
        phase: meta.phase,
        stepTitle: meta.title,
        available: false,
        evidenceId: null,
        stepVersionNumber: null,
        stepVersionTag: '-',
        fileId: '',
        fileName: '',
        mimeType: '',
        fileTypeLabel: '-',
        sizeBytes: 0,
        viewUrl: '',
        uploadedBy: '',
        uploadedAt: ''
      };
    }

    uploadedStepsCount += 1;
    const { entry, versionNumber } = latest;
    return {
      step: meta.step,
      phase: meta.phase,
      stepTitle: meta.title,
      available: true,
      evidenceId: entry.id,
      stepVersionNumber: versionNumber,
      stepVersionTag: `V${versionNumber}`,
      fileId: entry.fileId,
      fileName: entry.fileName,
      mimeType: entry.mimeType,
      fileTypeLabel: getFileTypeLabel(entry.fileName, entry.mimeType),
      sizeBytes: entry.sizeBytes,
      viewUrl: entry.viewUrl,
      uploadedBy: entry.uploadedBy,
      uploadedAt: entry.uploadedAt
    };
  });

  return {
    abstractDoc,
    hasAbstract: Boolean(abstractDoc?.available),
    steps,
    uploadedStepsCount,
    missingStepsCount: 8 - uploadedStepsCount,
    stepVersionByEvidenceId
  };
}

/**
 * Creates a brand-new immutable Full Version snapshot triggered by a single successful Step upload.
 * Idempotent: if `triggeringEvidenceId` already exists in `existingSnapshots`, returns the existing
 * snapshot unchanged without incrementing version numbers.
 */
export function createImmutableFullVersionSnapshot(params: {
  participationId: string;
  circleId: string;
  circleName: string;
  existingSnapshots: RisalahFullVersionRecord[];
  allFilesIncludingNew: (GasEvidenceFile | RawDocumentRecord)[];
  triggeringEvidenceId: string;
  createdBy?: string;
}): {
  snapshot: RisalahFullVersionRecord;
  createdNew: boolean;
  allSnapshotsDesc: RisalahFullVersionRecord[];
} {
  const {
    participationId,
    circleId,
    circleName,
    existingSnapshots,
    allFilesIncludingNew,
    triggeringEvidenceId,
    createdBy
  } = params;

  const existingMatch = existingSnapshots.find(
    (snap) => snap.triggeringEvidenceId === triggeringEvidenceId
  );
  if (existingMatch) {
    return {
      snapshot: existingMatch,
      createdNew: false,
      allSnapshotsDesc: [...existingSnapshots].sort(compareFullVersionsDesc)
    };
  }

  const normalizedAsc = normalizeUploadEntries(allFilesIncludingNew);
  const triggerIdx = normalizedAsc.findIndex((e) => e.id === triggeringEvidenceId);
  const triggerEntry =
    triggerIdx >= 0 ? normalizedAsc[triggerIdx] : normalizedAsc[normalizedAsc.length - 1];

  if (!triggerEntry) {
    throw new Error('Tidak ditemukan dokumen pemicu untuk membentuk Full Version.');
  }

  const sliceUpToTrigger =
    triggerIdx >= 0 ? normalizedAsc.slice(0, triggerIdx + 1) : normalizedAsc;

  const {
    abstractDoc,
    hasAbstract,
    steps,
    uploadedStepsCount,
    missingStepsCount,
    stepVersionByEvidenceId
  } = buildFrozenStepSnapshots(sliceUpToTrigger);

  const nextVer = computeNextFullVersion(existingSnapshots);
  const triggerStepVer = stepVersionByEvidenceId.get(triggerEntry.id) || 1;
  const isComplete = uploadedStepsCount === 8;

  const snapshot: RisalahFullVersionRecord = {
    fullVersionId: `FV-${participationId}-${nextVer.majorVersion}_${nextVer.minorVersion}-${Date.now()}`,
    participationId,
    circleId,
    circleName,
    majorVersion: nextVer.majorVersion,
    minorVersion: nextVer.minorVersion,
    versionTag: nextVer.versionTag,
    createdAt: triggerEntry.uploadedAt || new Date().toISOString(),
    createdBy: createdBy || triggerEntry.uploadedBy || circleName || 'Tim Circle',
    triggeringStep: triggerEntry.step,
    triggeringStepTitle: getFullVersionStepTitle(triggerEntry.step),
    triggeringStepVersionNumber: triggerStepVer,
    triggeringStepVersionTag: `V${triggerStepVer}`,
    triggeringEvidenceId: triggerEntry.id,
    triggeringFileName: triggerEntry.fileName,
    uploadedStepsCount,
    missingStepsCount,
    isComplete,
    abstractDoc,
    hasAbstract,
    steps,
    compilationStatus: isComplete ? 'MENUNGGU_KOMPILASI' : 'BELUM_LENGKAP',
    compiledFormat: 'NONE'
  };

  const nextList = [snapshot, ...existingSnapshots].sort(compareFullVersionsDesc);
  return {
    snapshot,
    createdNew: true,
    allSnapshotsDesc: nextList
  };
}

/**
 * Reconciles persisted Full Version snapshots with actual uploaded evidence files for a Circle.
 * - Preserves EVERY existing persisted snapshot strictly untouched (immutable).
 * - Deterministically backfills snapshots for any historical uploads that predate this feature
 *   or arrived from another session, assigning sequential Major.Minor versions without duplicates.
 * - Never creates a version when `allFiles` is empty.
 */
export function reconcileFullVersionHistory(params: {
  participationId: string;
  circleId: string;
  circleName: string;
  persistedSnapshots: RisalahFullVersionRecord[];
  allFiles: (GasEvidenceFile | RawDocumentRecord)[];
}): {
  snapshotsDesc: RisalahFullVersionRecord[];
  addedSnapshots: RisalahFullVersionRecord[];
} {
  const { participationId, circleId, circleName, persistedSnapshots, allFiles } = params;

  const normalizedAsc = normalizeUploadEntries(allFiles);
  const latestDocSnapshotByStep = buildFrozenStepSnapshots(normalizedAsc);

  // Keep only snapshots belonging strictly to this Circle (data isolation guard)
  // Also strip/heal any legacy snapshots that were inadvertently polluted by STEP_VIDEO rows
  const isolatedPersisted = (persistedSnapshots || [])
    .filter((snap) => {
      if (String(snap.participationId) !== String(participationId)) return false;
      if (
        isStepVideoFile({
          evidenceId: snap.triggeringEvidenceId,
          fileName: snap.triggeringFileName
        })
      ) {
        return false;
      }
      return true;
    })
    .map((snap) => {
      const cleanedSteps = ensureOrderedEightSteps(snap.steps, latestDocSnapshotByStep.steps);
      const uploadedStepsCount = cleanedSteps.filter((s) => s.available).length;
      const validAbstract =
        snap.abstractDoc?.available &&
        !isStepVideoFile({
          evidenceId: snap.abstractDoc.evidenceId || undefined,
          fileName: snap.abstractDoc.fileName,
          mimeType: snap.abstractDoc.mimeType
        })
          ? {
              ...snap.abstractDoc,
              step: ABSTRAK_STEP_NUMBER,
              phase: 'FINALISASI' as const,
              stepTitle: ABSTRAK_DOCUMENT_TYPE_LABEL,
              fileId: extractGoogleDriveFileId(snap.abstractDoc.fileId, snap.abstractDoc.viewUrl)
            }
          : null;

      return {
        ...snap,
        uploadedStepsCount,
        missingStepsCount: 8 - uploadedStepsCount,
        isComplete: uploadedStepsCount === 8,
        abstractDoc: validAbstract,
        hasAbstract: Boolean(validAbstract?.available),
        steps: cleanedSteps
      };
    });

  if (normalizedAsc.length === 0) {
    return {
      snapshotsDesc: [...isolatedPersisted].sort(compareFullVersionsDesc),
      addedSnapshots: []
    };
  }

  const knownEvidenceIds = new Set(
    isolatedPersisted.map((s) => s.triggeringEvidenceId).filter(Boolean)
  );
  const workingList: RisalahFullVersionRecord[] = [...isolatedPersisted];
  const addedSnapshots: RisalahFullVersionRecord[] = [];

  for (let i = 0; i < normalizedAsc.length; i += 1) {
    const entry = normalizedAsc[i];
    if (knownEvidenceIds.has(entry.id)) continue;

    const sliceUpToI = normalizedAsc.slice(0, i + 1);
    const {
      abstractDoc,
      hasAbstract,
      steps,
      uploadedStepsCount,
      missingStepsCount,
      stepVersionByEvidenceId
    } = buildFrozenStepSnapshots(sliceUpToI);

    const nextVer = computeNextFullVersion(workingList);
    const triggerStepVer = stepVersionByEvidenceId.get(entry.id) || 1;
    const isComplete = uploadedStepsCount === 8;

    const backfilled: RisalahFullVersionRecord = {
      fullVersionId: `FV-${participationId}-${nextVer.majorVersion}_${nextVer.minorVersion}-${entry.id}`,
      participationId,
      circleId,
      circleName,
      majorVersion: nextVer.majorVersion,
      minorVersion: nextVer.minorVersion,
      versionTag: nextVer.versionTag,
      createdAt: entry.uploadedAt || new Date().toISOString(),
      createdBy: entry.uploadedBy || circleName || 'Tim Circle',
      triggeringStep: entry.step,
      triggeringStepTitle: getFullVersionStepTitle(entry.step),
      triggeringStepVersionNumber: triggerStepVer,
      triggeringStepVersionTag: `V${triggerStepVer}`,
      triggeringEvidenceId: entry.id,
      triggeringFileName: entry.fileName,
      uploadedStepsCount,
      missingStepsCount,
      isComplete,
      abstractDoc,
      hasAbstract,
      steps,
      compilationStatus: isComplete ? 'MENUNGGU_KOMPILASI' : 'BELUM_LENGKAP',
      compiledFormat: 'NONE'
    };

    workingList.push(backfilled);
    addedSnapshots.push(backfilled);
    knownEvidenceIds.add(entry.id);
  }

  workingList.sort(compareFullVersionsDesc);
  return {
    snapshotsDesc: workingList,
    addedSnapshots
  };
}

function ensureOrderedEightSteps(
  rawSteps: FullVersionStepSnapshot[] | undefined,
  fallbackValidSteps?: FullVersionStepSnapshot[]
): FullVersionStepSnapshot[] {
  const byStep = new Map<number, FullVersionStepSnapshot>();
  (rawSteps || []).forEach((s) => {
    if (s && s.step >= 1 && s.step <= 8) {
      byStep.set(s.step, s);
    }
  });

  const fallbackByStep = new Map<number, FullVersionStepSnapshot>();
  (fallbackValidSteps || []).forEach((s) => {
    if (s && s.step >= 1 && s.step <= 8 && s.available) {
      fallbackByStep.set(s.step, s);
    }
  });

  return FULL_VERSION_EIGHT_STEPS.map((meta) => {
    const found = byStep.get(meta.step);
    const isPollutedVideo =
      found &&
      isStepVideoFile({
        evidenceId: found.evidenceId || undefined,
        fileName: found.fileName,
        mimeType: found.mimeType
      });

    if (found && !isPollutedVideo) {
      return {
        ...found,
        step: meta.step,
        phase: meta.phase,
        stepTitle: meta.title,
        fileId: extractGoogleDriveFileId(found.fileId, found.viewUrl)
      };
    }

    if (isPollutedVideo) {
      const healed = fallbackByStep.get(meta.step);
      if (healed) {
        return {
          ...healed,
          step: meta.step,
          phase: meta.phase,
          stepTitle: meta.title,
          fileId: extractGoogleDriveFileId(healed.fileId, healed.viewUrl)
        };
      }
    }

    return {
      step: meta.step,
      phase: meta.phase,
      stepTitle: meta.title,
      available: false,
      evidenceId: null,
      stepVersionNumber: null,
      stepVersionTag: '-',
      fileId: '',
      fileName: '',
      mimeType: '',
      fileTypeLabel: '-',
      sizeBytes: 0,
      viewUrl: '',
      uploadedBy: '',
      uploadedAt: ''
    };
  });
}

export interface FullVersionReviewSummary {
  label: string;
  detail: string;
  badgeClass: string;
  tone: 'approved' | 'revision' | 'awaiting' | 'neutral';
}

/**
 * Derives overall Review Status strictly from actual Review & Feedback workflow state.
 * Completely independent from compilation status and version progression.
 */
export function deriveFullVersionReviewSummary(
  consolidatedReview: ConsolidatedReviewResult,
  snapshot: RisalahFullVersionRecord | null,
  isLatestSnapshot: boolean
): FullVersionReviewSummary {
  if (!snapshot || snapshot.uploadedStepsCount === 0) {
    return {
      label: 'Belum Submit',
      detail: 'Belum ada dokumen yang disubmit untuk review.',
      badgeClass: 'bg-[#F8F5FD] border-[#E8E1EF] text-[#756B7D]',
      tone: 'neutral'
    };
  }

  if (!isLatestSnapshot) {
    return {
      label: 'Arsip Versi Sebelumnya',
      detail: 'Status review aktif berlaku pada Risalah Full Version terbaru.',
      badgeClass: 'bg-[#F8F5FD] border-[#E8E1EF] text-[#756B7D]',
      tone: 'neutral'
    };
  }

  const { approvedCount, revisionRequiredCount, awaitingReviewCount } = consolidatedReview.summary;

  if (revisionRequiredCount > 0) {
    return {
      label: 'Belum Approve • Revisi',
      detail: `${revisionRequiredCount} Step Revisi · ${approvedCount}/8 Step Approved`,
      badgeClass: 'bg-[#FEF5E7] border-[#FDE68A] text-[#B45309]',
      tone: 'revision'
    };
  }

  if (approvedCount === 8 && snapshot.isComplete) {
    return {
      label: 'Approved',
      detail: '8/8 Step telah Approved oleh Facilitator.',
      badgeClass: 'bg-[#E6F8EE] border-[#C6F0D8] text-[#15803D]',
      tone: 'approved'
    };
  }

  if (awaitingReviewCount > 0) {
    return {
      label: 'Belum Approve • Belum Direview',
      detail: `${awaitingReviewCount} Step Belum Direview · ${approvedCount}/8 Step Approved`,
      badgeClass: 'bg-[#F1EAF8] border-[#DDC9EB] text-[#4B1C75]',
      tone: 'awaiting'
    };
  }

  if (approvedCount > 0) {
    return {
      label: `Belum Approve (${approvedCount}/8 Approved)`,
      detail: `${approvedCount} Step Approved · ${8 - approvedCount} Step Belum Submit`,
      badgeClass: 'bg-[#F1EAF8] border-[#DDC9EB] text-[#4B1C75]',
      tone: 'awaiting'
    };
  }

  return {
    label: 'Belum Approve • Belum Direview',
    detail: 'Menunggu pemeriksaan Facilitator pada Step yang telah disubmit.',
    badgeClass: 'bg-[#F1EAF8] border-[#DDC9EB] text-[#4B1C75]',
    tone: 'awaiting'
  };
}

export function getCompilationStatusMeta(
  status: FullVersionCompilationStatus
): {
  label: string;
  badgeClass: string;
  description: string;
} {
  switch (status) {
    case 'BERHASIL_DIKOMPILASI':
      return {
        label: 'Berhasil Dikompilasi',
        badgeClass: 'bg-[#E6F8EE] border-[#C6F0D8] text-[#15803D]',
        description: 'Dokumen gabungan siap untuk Preview dan Unduh.'
      };
    case 'SEDANG_DIKOMPILASI':
      return {
        label: 'Sedang Dikompilasi',
        badgeClass: 'bg-[#F1EAF8] border-[#DDC9EB] text-[#4B1C75]',
        description: 'Sistem sedang menyusun dokumen Step 1 hingga Step 8.'
      };
    case 'GAGAL_DIKOMPILASI':
      return {
        label: 'Gagal Dikompilasi',
        badgeClass: 'bg-[#FDECEC] border-[#F7C6C6] text-[#B91C1C]',
        description: 'Kompilasi gagal. Anda dapat mencoba kompilasi ulang tanpa mengubah nomor versi.'
      };
    case 'BELUM_LENGKAP':
      return {
        label: 'Belum Lengkap',
        badgeClass: 'bg-[#FEF5E7] border-[#FDE68A] text-[#B45309]',
        description: 'Sebagian Step belum diunggah. Step yang tersedia tetap dapat dikompilasi dan diunduh.'
      };
    case 'MENUNGGU_KOMPILASI':
    default:
      return {
        label: 'Menunggu Kompilasi',
        badgeClass: 'bg-[#F8F5FD] border-[#E8E1EF] text-[#756B7D]',
        description: 'Dokumen siap dikompilasi menjadi satu paket Risalah Full Version.'
      };
  }
}

export function sanitizeDownloadSlug(raw: string): string {
  return String(raw || 'Circle')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48) || 'Circle';
}

/**
 * Extracts a canonical Google Drive File ID from either an explicit fileId field
 * or a Drive URL (/file/d/<ID>/view, /d/<ID>/, ?id=<ID>).
 * Never returns a preview URL as a file ID.
 */
export function extractGoogleDriveFileId(rawFileId?: string, rawViewUrl?: string): string {
  const candidates = [String(rawFileId || '').trim(), String(rawViewUrl || '').trim()];

  for (const candidate of candidates) {
    if (!candidate || candidate.startsWith('blob:')) continue;

    // Direct clean Drive File ID (alphanumeric, hyphen, underscore; 10..120 chars, not a URL)
    if (!candidate.includes('/') && !candidate.includes('?') && /^[a-zA-Z0-9_-]{10,120}$/.test(candidate)) {
      return candidate;
    }

    // Standard Drive /file/d/<ID>/ or /presentation/d/<ID>/ or /document/d/<ID>/
    const slashMatch = candidate.match(/\/(?:file\/)?d\/([a-zA-Z0-9_-]{10,120})(?:[/?#]|$)/);
    if (slashMatch && slashMatch[1]) {
      return slashMatch[1];
    }

    // Query parameter ?id=<ID> or &id=<ID>
    const queryMatch = candidate.match(/[?&]id=([a-zA-Z0-9_-]{10,120})(?:[&#]|$)/);
    if (queryMatch && queryMatch[1]) {
      return queryMatch[1];
    }
  }

  return '';
}

export function getSourceAccessStatusLabel(status: SourceAccessStatus): string {
  switch (status) {
    case 'ACCESSIBLE':
      return 'Accessible';
    case 'NOT_FOUND':
      return 'Not Found';
    case 'PERMISSION_DENIED':
      return 'Permission Denied';
    case 'AUTHENTICATION_FAILED':
      return 'Authentication Failed';
    case 'API_ERROR':
      return 'API Error';
    case 'UNSUPPORTED_FORMAT':
      return 'Unsupported Format';
    case 'DOWNLOAD_FAILED':
      return 'Download Failed';
    case 'PROCESSING_FAILED':
      return 'Processing Failed';
    default:
      return 'Download Failed';
  }
}

/**
 * Returns the concise, user-facing Indonesian error summary tailored to the specific failure category.
 */
export function getFailureSummaryForAccessStatus(status: SourceAccessStatus): string {
  switch (status) {
    case 'AUTHENTICATION_FAILED':
      return 'Koneksi Google Drive mengalami masalah autentikasi. Silakan coba kembali setelah koneksi berhasil dipulihkan.';
    case 'PERMISSION_DENIED':
      return 'Sistem tidak memiliki izin untuk mengakses salah satu dokumen sumber.';
    case 'NOT_FOUND':
      return 'Salah satu dokumen sumber tidak ditemukan.';
    case 'DOWNLOAD_FAILED':
      return 'Salah satu dokumen gagal diunduh dari Google Drive.';
    case 'PROCESSING_FAILED':
      return 'Dokumen berhasil diakses, tetapi gagal diproses.';
    case 'UNSUPPORTED_FORMAT':
      return 'Salah satu dokumen sumber memiliki format yang tidak didukung (hanya PDF atau PPT/PPTX).';
    case 'API_ERROR':
      return 'Layanan Google Drive sedang mengalami gangguan. Silakan coba kembali.';
    default:
      return 'Kompilasi belum berhasil. Salah satu dokumen sumber tidak dapat diproses. Silakan coba kompilasi ulang.';
  }
}

