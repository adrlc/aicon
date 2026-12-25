// src/types/risalahFullVersion.ts
// Domain types for AICON 2027 — Circle Workspace — Risalah 8-Step — Risalah Full Version.

export type FullVersionCompilationStatus =
  | 'MENUNGGU_KOMPILASI'
  | 'SEDANG_DIKOMPILASI'
  | 'BERHASIL_DIKOMPILASI'
  | 'GAGAL_DIKOMPILASI'
  | 'BELUM_LENGKAP';

export type FullVersionOutputFormat = 'PDF' | 'ZIP' | 'NONE';

export type SourceAccessStatus =
  | 'ACCESSIBLE'
  | 'NOT_FOUND'
  | 'PERMISSION_DENIED'
  | 'AUTHENTICATION_FAILED'
  | 'API_ERROR'
  | 'UNSUPPORTED_FORMAT'
  | 'DOWNLOAD_FAILED'
  | 'PROCESSING_FAILED';

export interface StepSourceValidationResult {
  step: number;
  stepTitle: string;
  stepVersionTag: string;
  evidenceId: string | null;
  driveFileId: string;
  status: SourceAccessStatus;
  statusLabel: string;
  reason: string;
  httpStatus?: number;
  mimeType?: string;
  sizeBytes?: number;
  sourceChannel?: 'LOCAL_CACHE' | 'GAS_DRIVE_API' | 'SERVER_DRIVE_PROXY' | 'NONE';
}

/**
 * Immutable Step reference captured at the exact moment a Full Version snapshot was created.
 * Uploading a newer version on a Step NEVER mutates this entry in older Full Versions.
 */
export interface FullVersionStepSnapshot {
  step: number; // 0 = Abstrak (Page 1), 1..8 = Risalah 8-Step
  phase: 'FINALISASI' | 'PLAN' | 'DO' | 'CHECK' | 'ACTION';
  stepTitle: string;
  available: boolean;
  evidenceId: string | null;
  stepVersionNumber: number | null; // e.g. 1, 2, 3
  stepVersionTag: string; // e.g. "V1", "V2", or "-" when missing
  fileId: string;
  fileName: string;
  mimeType: string;
  fileTypeLabel: string; // "PDF" | "PPTX" | "PPT" | "-"
  sizeBytes: number;
  viewUrl: string;
  uploadedBy: string;
  uploadedAt: string;
}

/**
 * Immutable Full Version Snapshot persisted per Circle (isolated by participationId).
 */
export interface RisalahFullVersionRecord {
  fullVersionId: string;
  participationId: string;
  circleId: string;
  circleName: string;
  majorVersion: number; // Starts at 1
  minorVersion: number; // 0..9; rolls over to (major+1).0
  versionTag: string; // e.g. "V1.0", "V1.1", ..., "V1.9", "V2.0"
  createdAt: string;
  createdBy: string;
  triggeringStep: number; // 0 = Abstrak, 1..8 = Step 1..8
  triggeringStepTitle: string;
  triggeringStepVersionNumber: number;
  triggeringStepVersionTag: string; // e.g. "V1", "V2"
  triggeringEvidenceId: string; // Idempotency key: one upload -> at most one Full Version
  triggeringFileName: string;
  uploadedStepsCount: number; // 0..8 (STRICTLY Steps 1..8; NEVER includes Abstrak)
  missingStepsCount: number; // 0..8
  isComplete: boolean; // uploadedStepsCount === 8
  /** Optional immutable Abstrak reference (compiled strictly as Page 1 before Step 1 when available). */
  abstractDoc?: FullVersionStepSnapshot | null;
  /** Convenience flag indicating whether this immutable snapshot includes an uploaded Abstrak. */
  hasAbstract?: boolean;
  /** Always ordered Step 1 -> Step 8 (exact length 8). */
  steps: FullVersionStepSnapshot[];
  compilationStatus: FullVersionCompilationStatus;
  compiledFormat: FullVersionOutputFormat;
  compiledFileId?: string;
  compiledFileName?: string;
  compiledViewUrl?: string;
  compiledAt?: string;
  compiledPageCount?: number;
  compilationError?: string;
  compilationNote?: string;
}

export interface CompiledStepBlobEntry {
  step: number; // 0 = Abstrak, 1..8 = Step 1..8
  stepVersionTag: string;
  fileName: string;
  mimeType: string;
  isPdf: boolean;
  blobUrl: string;
  sizeBytes: number;
}

export interface CompiledFullVersionArtifact {
  fullVersionId: string;
  participationId: string;
  versionTag: string;
  format: FullVersionOutputFormat;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  blob: Blob;
  blobUrl: string;
  pageCount: number | null;
  /** True when the compiled artifact starts with Abstrak as Page 1. */
  includesAbstract?: boolean;
  includedSteps: number[];
  missingSteps: number[];
  warnings: string[];
  compiledAt: string;
  perStepBlobs: Record<number, CompiledStepBlobEntry>;
}
