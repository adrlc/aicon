// src/services/risalahFullVersionCompiler.ts
// Production Document Access Validation & Compilation Engine for AICON 2027 Risalah Full Version.
// Features:
// - Strictly compiles documents in Step 1 -> Step 8 order using the exact immutable snapshot references.
// - Multi-layer source resolution: IndexedDB Cache -> GAS Drive API v3/DriveApp -> Server-Side /api/drive/content proxy.
// - Explicit 8-state SourceAccessStatus classification for every Step (never collapses errors into a single generic label).
// - Real PDF merging via pdf-lib (with per-step corruption detection) and ordered ZIP packaging via JSZip for PPT/mixed snapshots.
// - In-flight promise deduplication lock so rapid clicks never run duplicate concurrent compilations.
// - Idempotent retry: re-validates & recompiles the exact same snapshot without incrementing Full Version numbers.

import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import type {
  CompiledFullVersionArtifact,
  CompiledStepBlobEntry,
  FullVersionStepSnapshot,
  RisalahFullVersionRecord,
  SourceAccessStatus,
  StepSourceValidationResult
} from '../types/risalahFullVersion';
import {
  getCompiledFullVersionBlob,
  getEvidenceBlob,
  saveCompiledFullVersionBlob,
  saveEvidenceBlob
} from './risalahBlobStore';
import { gasGetEvidenceContent, isGasBackendConfigured } from './gasApi';
import {
  extractGoogleDriveFileId,
  getFailureSummaryForAccessStatus,
  getSourceAccessStatusLabel,
  sanitizeDownloadSlug
} from '../utils/risalahFullVersionEngine';
import { formatDateTimeId } from '../utils/risalahDocumentVersioning';

export interface CompileFullVersionResult {
  ok: boolean;
  artifact?: CompiledFullVersionArtifact;
  error?: string;
  primaryFailureStatus?: SourceAccessStatus;
  validationResults?: StepSourceValidationResult[];
  diagnosticDetails?: string[];
}

export interface CompilerRuntimeDeps {
  fetchImpl?: typeof fetch;
  gasGetEvidenceContentImpl?: typeof gasGetEvidenceContent;
  isGasConfiguredImpl?: () => boolean;
  readOnly?: boolean;
  actorRole?: 'CIRCLE' | 'FACILITATOR' | 'DEPT_HEAD' | 'COMMITTEE';
  actorEmployeeId?: string;
}

function isReadOnlyExternalActor(deps?: CompilerRuntimeDeps): boolean {
  return Boolean(deps?.readOnly || (deps?.actorRole && deps.actorRole !== 'CIRCLE'));
}

interface ResolvedStepBinary {
  stepSnap: FullVersionStepSnapshot;
  bytes: Uint8Array;
  mimeType: string;
  fileName: string;
  isPdf: boolean;
  convertedFromPpt: boolean;
  sourceChannel: 'LOCAL_CACHE' | 'GAS_DRIVE_API' | 'SERVER_DRIVE_PROXY';
}

type StepResolutionOutcome =
  | {
      ok: true;
      data: ResolvedStepBinary;
      validation: StepSourceValidationResult;
    }
  | {
      ok: false;
      validation: StepSourceValidationResult;
    };

// In-flight deduplication lock: prevents duplicate concurrent compilations for the same snapshot
const inFlightCompilations = new Map<string, Promise<CompileFullVersionResult>>();

const ALLOWED_EXTENSIONS = ['.pdf', '.ppt', '.pptx'];

function isPdfSignature(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  );
}

function isPptxSignature(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  );
}

function isLegacyPptSignature(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0
  );
}

function isHtmlOrJsonBytes(bytes: Uint8Array): boolean {
  if (!bytes || bytes.length < 4) return false;
  const sampleLen = Math.min(bytes.length, 128);
  let text = '';
  for (let i = 0; i < sampleLen; i += 1) {
    text += String.fromCharCode(bytes[i]);
  }
  const trimmed = text.trimStart().toLowerCase();
  return (
    trimmed.startsWith('<!doctype') ||
    trimmed.startsWith('<html') ||
    trimmed.startsWith('<head') ||
    (trimmed.startsWith('{') && trimmed.includes('"error"'))
  );
}

function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/\s+/g, '');
  if (typeof atob === 'function') {
    const binary = atob(clean);
    const len = binary.length;
    const out = new Uint8Array(len);
    for (let i = 0; i < len; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  }
  const buf = Buffer.from(clean, 'base64');
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}

function isPresentationStep(stepSnap: FullVersionStepSnapshot): boolean {
  const lower = String(stepSnap.fileName || '').toLowerCase();
  const mime = String(stepSnap.mimeType || '').toLowerCase();
  return (
    lower.endsWith('.ppt') ||
    lower.endsWith('.pptx') ||
    mime.includes('presentation') ||
    mime.includes('powerpoint')
  );
}

function hasSupportedExtensionOrMime(fileName: string, mimeType: string): boolean {
  const lower = String(fileName || '').toLowerCase();
  const mime = String(mimeType || '').toLowerCase();
  if (ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext))) return true;
  if (
    mime.includes('pdf') ||
    mime.includes('powerpoint') ||
    mime.includes('presentation') ||
    mime.includes('google-apps.presentation') ||
    mime.includes('google-apps.document')
  ) {
    return true;
  }
  return false;
}

function normalizeStatusFromBackend(raw?: string): SourceAccessStatus | null {
  const upper = String(raw || '').trim().toUpperCase();
  const valid: SourceAccessStatus[] = [
    'ACCESSIBLE',
    'NOT_FOUND',
    'PERMISSION_DENIED',
    'AUTHENTICATION_FAILED',
    'API_ERROR',
    'UNSUPPORTED_FORMAT',
    'DOWNLOAD_FAILED',
    'PROCESSING_FAILED'
  ];
  return (valid as string[]).includes(upper) ? (upper as SourceAccessStatus) : null;
}

function classifyErrorMessage(errorMsg: string): SourceAccessStatus {
  const lower = String(errorMsg || '').toLowerCase();
  if (
    lower.includes('unauthorized') ||
    lower.includes('401') ||
    lower.includes('autentikasi') ||
    lower.includes('token') ||
    lower.includes('api key')
  ) {
    return 'AUTHENTICATION_FAILED';
  }
  if (
    lower.includes('akses ditolak') ||
    lower.includes('izin') ||
    lower.includes('permission') ||
    lower.includes('forbidden') ||
    lower.includes('403')
  ) {
    return 'PERMISSION_DENIED';
  }
  if (
    lower.includes('tidak ditemukan') ||
    lower.includes('not found') ||
    lower.includes('trash') ||
    lower.includes('404')
  ) {
    return 'NOT_FOUND';
  }
  if (lower.includes('format') || lower.includes('didukung') || lower.includes('unsupported')) {
    return 'UNSUPPORTED_FORMAT';
  }
  if (
    lower.includes('gangguan') ||
    lower.includes('limit') ||
    lower.includes('quota') ||
    lower.includes('timeout') ||
    lower.includes('500') ||
    lower.includes('502') ||
    lower.includes('503') ||
    lower.includes('gagal terhubung') ||
    lower.includes('unknown action')
  ) {
    return 'API_ERROR';
  }
  if (lower.includes('diproses') || lower.includes('rusak') || lower.includes('melebihi batas')) {
    return 'PROCESSING_FAILED';
  }
  return 'DOWNLOAD_FAILED';
}

function makeValidation(params: {
  stepSnap: FullVersionStepSnapshot;
  driveFileId: string;
  status: SourceAccessStatus;
  reason: string;
  httpStatus?: number;
  mimeType?: string;
  sizeBytes?: number;
  sourceChannel?: StepSourceValidationResult['sourceChannel'];
}): StepSourceValidationResult {
  return {
    step: params.stepSnap.step,
    stepTitle: params.stepSnap.stepTitle,
    stepVersionTag: params.stepSnap.stepVersionTag,
    evidenceId: params.stepSnap.evidenceId,
    driveFileId: params.driveFileId,
    status: params.status,
    statusLabel: getSourceAccessStatusLabel(params.status),
    reason: params.reason,
    httpStatus: params.httpStatus,
    mimeType: params.mimeType,
    sizeBytes: params.sizeBytes,
    sourceChannel: params.sourceChannel || 'NONE'
  };
}

function validateBinaryBytesForStep(params: {
  stepSnap: FullVersionStepSnapshot;
  driveFileId: string;
  bytes: Uint8Array;
  mimeType: string;
  fileName: string;
  convertedFromPpt: boolean;
  sourceChannel: 'LOCAL_CACHE' | 'GAS_DRIVE_API' | 'SERVER_DRIVE_PROXY';
}): StepResolutionOutcome {
  const { stepSnap, driveFileId, bytes, mimeType, fileName, convertedFromPpt, sourceChannel } =
    params;

  if (!bytes || bytes.length === 0) {
    return {
      ok: false,
      validation: makeValidation({
        stepSnap,
        driveFileId,
        status: 'DOWNLOAD_FAILED',
        reason: 'Dokumen yang diterima kosong (0 byte).',
        sourceChannel
      })
    };
  }

  if (isHtmlOrJsonBytes(bytes)) {
    return {
      ok: false,
      validation: makeValidation({
        stepSnap,
        driveFileId,
        status: 'DOWNLOAD_FAILED',
        reason: 'Respons dari penyimpanan berupa HTML/JSON, bukan file biner dokumen.',
        sourceChannel
      })
    };
  }

  const isPdf = isPdfSignature(bytes);
  const isPptx = isPptxSignature(bytes);
  const isPpt = isLegacyPptSignature(bytes);

  if (!isPdf && !isPptx && !isPpt) {
    if (!hasSupportedExtensionOrMime(fileName, mimeType)) {
      return {
        ok: false,
        validation: makeValidation({
          stepSnap,
          driveFileId,
          status: 'UNSUPPORTED_FORMAT',
          reason: 'Format file tidak didukung (hanya PDF, PPT, atau PPTX).',
          mimeType,
          sizeBytes: bytes.length,
          sourceChannel
        })
      };
    }
    return {
      ok: false,
      validation: makeValidation({
        stepSnap,
        driveFileId,
        status: 'PROCESSING_FAILED',
        reason: 'Struktur biner dokumen tidak sesuai standar PDF/PPT atau file rusak.',
        mimeType,
        sizeBytes: bytes.length,
        sourceChannel
      })
    };
  }

  const resolvedMime = isPdf
    ? 'application/pdf'
    : isPptx
      ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      : 'application/vnd.ms-powerpoint';

  return {
    ok: true,
    data: {
      stepSnap,
      bytes,
      mimeType: resolvedMime,
      fileName,
      isPdf,
      convertedFromPpt,
      sourceChannel
    },
    validation: makeValidation({
      stepSnap,
      driveFileId,
      status: 'ACCESSIBLE',
      reason: 'Dokumen sumber valid dan siap dikompilasi.',
      httpStatus: 200,
      mimeType: resolvedMime,
      sizeBytes: bytes.length,
      sourceChannel
    })
  };
}

/**
 * Fetches binary content through our server-side Express proxy (/api/drive/content),
 * avoiding browser CORS restrictions while preserving Google Drive access controls.
 */
async function tryFetchViaServerProxy(
  participationId: string,
  stepSnap: FullVersionStepSnapshot,
  driveFileId: string,
  requestPdfExport: boolean,
  fetchFn: typeof fetch,
  skipLocalCacheWrite = false
): Promise<StepResolutionOutcome> {
  try {
    const res = await fetchFn('/api/drive/content', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        participationId,
        driveFileId,
        viewUrl: stepSnap.viewUrl,
        fileName: stepSnap.fileName,
        mimeType: stepSnap.mimeType,
        exportPdf: requestPdfExport
      })
    });

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        validation: makeValidation({
          stepSnap,
          driveFileId,
          status: 'API_ERROR',
          httpStatus: res.status,
          reason: 'Endpoint backend pengambilan dokumen Google Drive belum tersedia pada server saat ini.',
          sourceChannel: 'SERVER_DRIVE_PROXY'
        })
      };
    }

    const payload = (await res.json()) as {
      ok?: boolean;
      status?: string;
      httpStatus?: number;
      reason?: string;
      data?: {
        driveFileId: string;
        fileName: string;
        mimeType: string;
        sizeBytes: number;
        base64Data: string;
        convertedToPdf?: boolean;
      };
    };

    if (!payload.ok || !payload.data?.base64Data) {
      const status =
        normalizeStatusFromBackend(payload.status) ||
        classifyErrorMessage(payload.reason || '');
      return {
        ok: false,
        validation: makeValidation({
          stepSnap,
          driveFileId,
          status,
          httpStatus: payload.httpStatus || res.status,
          reason: payload.reason || 'Gagal mengunduh dokumen sumber melalui backend Google Drive.',
          sourceChannel: 'SERVER_DRIVE_PROXY'
        })
      };
    }

    const bytes = base64ToUint8Array(payload.data.base64Data);
    const validated = validateBinaryBytesForStep({
      stepSnap,
      driveFileId,
      bytes,
      mimeType: payload.data.mimeType || stepSnap.mimeType,
      fileName: payload.data.fileName || stepSnap.fileName,
      convertedFromPpt: Boolean(payload.data.convertedToPdf),
      sourceChannel: 'SERVER_DRIVE_PROXY'
    });

    if (!skipLocalCacheWrite && validated.ok && !payload.data.convertedToPdf && stepSnap.evidenceId) {
      try {
        await saveEvidenceBlob({
          participationId,
          evidenceId: stepSnap.evidenceId,
          file: new Blob([bytes.slice().buffer], { type: validated.data.mimeType }),
          fileName: stepSnap.fileName,
          mimeType: validated.data.mimeType
        });
      } catch {
        // Best-effort local binary cache
      }
    }

    return validated;
  } catch {
    return {
      ok: false,
      validation: makeValidation({
        stepSnap,
        driveFileId,
        status: 'API_ERROR',
        reason: 'Koneksi ke endpoint backend Google Drive gagal.',
        sourceChannel: 'SERVER_DRIVE_PROXY'
      })
    };
  }
}

/**
 * Fetches binary content via existing Google Apps Script backend (`drive.getEvidenceContent`).
 */
async function tryFetchViaGasBackend(
  participationId: string,
  stepSnap: FullVersionStepSnapshot,
  driveFileId: string,
  requestPdfExport: boolean,
  gasFetchFn: typeof gasGetEvidenceContent,
  actor?: { actorRole?: 'CIRCLE' | 'FACILITATOR' | 'DEPT_HEAD' | 'COMMITTEE'; actorEmployeeId?: string },
  skipLocalCacheWrite = false
): Promise<{ outcome: StepResolutionOutcome; shouldFallbackToServerProxy: boolean }> {
  const res = await gasFetchFn({
    participationId,
    driveFileId,
    evidenceId: stepSnap.evidenceId || undefined,
    viewUrl: stepSnap.viewUrl || undefined,
    exportPdf: requestPdfExport,
    ...(actor?.actorRole ? { actorRole: actor.actorRole } : {}),
    ...(actor?.actorEmployeeId ? { actorEmployeeId: actor.actorEmployeeId } : {})
  });

  if (res.ok && res.data?.base64Data) {
    const bytes = base64ToUint8Array(res.data.base64Data);
    const validated = validateBinaryBytesForStep({
      stepSnap,
      driveFileId,
      bytes,
      mimeType: res.data.mimeType || stepSnap.mimeType,
      fileName: res.data.fileName || stepSnap.fileName,
      convertedFromPpt: Boolean(res.data.convertedToPdf),
      sourceChannel: 'GAS_DRIVE_API'
    });

    if (!skipLocalCacheWrite && validated.ok && !res.data.convertedToPdf && stepSnap.evidenceId) {
      try {
        await saveEvidenceBlob({
          participationId,
          evidenceId: stepSnap.evidenceId,
          file: new Blob([bytes.slice().buffer], { type: validated.data.mimeType }),
          fileName: stepSnap.fileName,
          mimeType: validated.data.mimeType
        });
      } catch {
        // Best-effort cache
      }
    }

    return { outcome: validated, shouldFallbackToServerProxy: false };
  }

  const errText = String(res.error || '');
  const lowerErr = errText.toLowerCase();
  const explicitStatus = normalizeStatusFromBackend(res.data?.accessStatus);

  // If the deployed GAS script has not yet been redeployed with drive.getEvidenceContent,
  // timed out, or returned a non-JSON HTML/network error, fallback seamlessly to our server-side Drive proxy!
  const isUndeployedOrTransientGas =
    !explicitStatus &&
    (lowerErr.includes('unknown action') ||
      lowerErr.includes('respon tidak valid') ||
      lowerErr.includes('gagal terhubung') ||
      lowerErr.includes('melebihi batas waktu') ||
      lowerErr.includes('timeout') ||
      lowerErr.includes('timed out') ||
      lowerErr.includes('abort') ||
      lowerErr.includes('sedang sibuk') ||
      lowerErr.includes('failed to fetch'));

  const status = explicitStatus || classifyErrorMessage(errText);
  return {
    outcome: {
      ok: false,
      validation: makeValidation({
        stepSnap,
        driveFileId,
        status,
        httpStatus: res.data?.httpStatus,
        reason: errText || 'Gagal mengambil dokumen sumber dari backend Google Apps Script.',
        sourceChannel: 'GAS_DRIVE_API'
      })
    },
    shouldFallbackToServerProxy: isUndeployedOrTransientGas
  };
}

/**
 * Resolves and strictly validates a single immutable snapshot Step document.
 */
async function resolveAndValidateStepSource(
  participationId: string,
  stepSnap: FullVersionStepSnapshot,
  deps?: CompilerRuntimeDeps
): Promise<StepResolutionOutcome> {
  const driveFileId = extractGoogleDriveFileId(stepSnap.fileId, stepSnap.viewUrl);

  if (!stepSnap.available || !stepSnap.evidenceId) {
    return {
      ok: false,
      validation: makeValidation({
        stepSnap,
        driveFileId,
        status: 'NOT_FOUND',
        reason:
          stepSnap.step === 0
            ? 'Dokumen Abstrak belum diunggah.'
            : `Dokumen Step ${stepSnap.step} belum diunggah.`
      })
    };
  }

  // Format pre-check (if filename & mime are present and explicitly unsupported)
  if (
    stepSnap.fileName &&
    !hasSupportedExtensionOrMime(stepSnap.fileName, stepSnap.mimeType)
  ) {
    return {
      ok: false,
      validation: makeValidation({
        stepSnap,
        driveFileId,
        status: 'UNSUPPORTED_FORMAT',
        mimeType: stepSnap.mimeType,
        reason: 'Format file bukan PDF atau PowerPoint (PPT/PPTX).'
      })
    };
  }

  const fetchFn = deps?.fetchImpl || fetch;
  const gasFetchFn = deps?.gasGetEvidenceContentImpl || gasGetEvidenceContent;
  const gasConfigured = deps?.isGasConfiguredImpl
    ? deps.isGasConfiguredImpl()
    : isGasBackendConfigured();
  const readOnlyExternal = isReadOnlyExternalActor(deps);
  // For Facilitator/non-CIRCLE actors when GAS backend is active with a Drive file,
  // never shortcut through shared browser IndexedDB cache before verifying backend RBAC.
  const bypassLocalCacheForRbac = readOnlyExternal && gasConfigured && Boolean(driveFileId);

  // 1. Check Circle-isolated IndexedDB cache first (only accept valid binary bytes!)
  if (!bypassLocalCacheForRbac) {
    const cached = await getEvidenceBlob(participationId, stepSnap.evidenceId);
    if (cached && cached.buffer && cached.buffer.byteLength > 0) {
      const bytes = new Uint8Array(cached.buffer);
      const localValidated = validateBinaryBytesForStep({
        stepSnap,
        driveFileId,
        bytes,
        mimeType: cached.mimeType || stepSnap.mimeType,
        fileName: cached.fileName || stepSnap.fileName,
        convertedFromPpt: false,
        sourceChannel: 'LOCAL_CACHE'
      });
      if (localValidated.ok) {
        // If cached file is PPTX and GAS backend supports PDF export, opportunistically try PDF export
        if (!localValidated.data.isPdf && driveFileId && gasConfigured) {
          const gasExport = await tryFetchViaGasBackend(
            participationId,
            stepSnap,
            driveFileId,
            true,
            gasFetchFn,
            { actorRole: deps?.actorRole, actorEmployeeId: deps?.actorEmployeeId },
            readOnlyExternal
          );
          if (gasExport.outcome.ok && gasExport.outcome.data.isPdf) {
            return gasExport.outcome;
          }
        }
        return localValidated;
      }
    }
  }

  // 2. Local session blob: URL (only for freshly uploaded local-mode files)
  if (!bypassLocalCacheForRbac && stepSnap.viewUrl && stepSnap.viewUrl.startsWith('blob:')) {
    try {
      const res = await fetchFn(stepSnap.viewUrl);
      if (res.ok) {
        const blob = await res.blob();
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const validated = validateBinaryBytesForStep({
          stepSnap,
          driveFileId,
          bytes,
          mimeType: blob.type || stepSnap.mimeType,
          fileName: stepSnap.fileName,
          convertedFromPpt: false,
          sourceChannel: 'LOCAL_CACHE'
        });
        if (validated.ok) {
          if (!readOnlyExternal) {
            try {
              await saveEvidenceBlob({
                participationId,
                evidenceId: stepSnap.evidenceId,
                file: blob,
                fileName: stepSnap.fileName,
                mimeType: validated.data.mimeType
              });
            } catch {
              // Best-effort persist
            }
          }
          return validated;
        }
      }
    } catch {
      // Fall through to Drive / error classification
    }
  }

  // 3. Google Drive retrieval (GAS Drive API v3 / DriveApp -> fallback to Server-Side /api/drive/content proxy)
  if (driveFileId) {
    const wantPdfExport = isPresentationStep(stepSnap);

    if (gasConfigured) {
      const gasAttempt = await tryFetchViaGasBackend(
        participationId,
        stepSnap,
        driveFileId,
        wantPdfExport,
        gasFetchFn,
        { actorRole: deps?.actorRole, actorEmployeeId: deps?.actorEmployeeId },
        readOnlyExternal
      );
      if (gasAttempt.outcome.ok) {
        return gasAttempt.outcome;
      }

      // If GAS action isn't deployed yet on the live Web App, automatically resolve via server-side Drive proxy!
      if (gasAttempt.shouldFallbackToServerProxy) {
        const proxyAttempt = await tryFetchViaServerProxy(
          participationId,
          stepSnap,
          driveFileId,
          wantPdfExport,
          fetchFn,
          readOnlyExternal
        );
        if (proxyAttempt.ok) {
          return proxyAttempt;
        }
        // Return the specific Drive status from proxy (e.g. PERMISSION_DENIED, NOT_FOUND, AUTHENTICATION_FAILED)
        return proxyAttempt;
      }

      // Authoritative GAS error (e.g. PERMISSION_DENIED, NOT_FOUND, AUTHENTICATION_FAILED)
      return gasAttempt.outcome;
    }

    // Even if GAS URL isn't configured in env, if a canonical Google Drive File ID exists on the record,
    // resolve cleanly via server-side /api/drive/content proxy
    return tryFetchViaServerProxy(
      participationId,
      stepSnap,
      driveFileId,
      wantPdfExport,
      fetchFn,
      readOnlyExternal
    );
  }

  // 4. Local-mode record with neither Drive File ID nor cached binary bytes
  return {
    ok: false,
    validation: makeValidation({
      stepSnap,
      driveFileId: '',
      status: 'NOT_FOUND',
      reason: 'Referensi file Google Drive tidak ditemukan dan biner lokal tidak tersedia di browser.'
    })
  };
}

/**
 * Selects the single highest-priority root cause status when one or more Steps fail validation.
 */
export function selectPrimaryFailureStatus(
  failedValidations: StepSourceValidationResult[]
): SourceAccessStatus {
  const priorityOrder: SourceAccessStatus[] = [
    'AUTHENTICATION_FAILED',
    'PERMISSION_DENIED',
    'API_ERROR',
    'NOT_FOUND',
    'UNSUPPORTED_FORMAT',
    'PROCESSING_FAILED',
    'DOWNLOAD_FAILED'
  ];

  for (const status of priorityOrder) {
    if (failedValidations.some((v) => v.status === status)) {
      return status;
    }
  }
  return 'DOWNLOAD_FAILED';
}

function formatStepDocLabel(step: number): string {
  return step === 0 ? 'Abstrak' : `Step ${step}`;
}

function formatDiagnosticLine(v: StepSourceValidationResult): string {
  return `${formatStepDocLabel(v.step)} (${v.stepVersionTag}) · ${v.statusLabel} — ${v.reason}`;
}

/**
 * Returns all available documents for compilation in strict canonical order:
 *   1. Abstrak (if available — NEVER fabricated if absent)
 *   2. Step 1 -> Step 8 (ascending by step number, never by upload timestamp)
 */
export function getOrderedCompileEntries(
  snapshot: RisalahFullVersionRecord
): FullVersionStepSnapshot[] {
  const orderedSteps = [...(snapshot.steps || [])]
    .filter((s) => s.step >= 1 && s.step <= 8 && s.available && Boolean(s.evidenceId))
    .sort((a, b) => a.step - b.step);

  if (snapshot.abstractDoc?.available && snapshot.abstractDoc.evidenceId) {
    return [snapshot.abstractDoc, ...orderedSteps];
  }
  return orderedSteps;
}

/**
 * Pure PDF merger with per-step parse error attribution so malformed PDFs produce PROCESSING_FAILED
 * identifying the exact document (Abstrak or Step N) that failed to parse.
 */
export async function mergePdfBuffersInOrder(
  pdfEntries: Array<{ step: number; stepTitle?: string; stepVersionTag?: string; bytes: Uint8Array }> | Uint8Array[]
): Promise<{ mergedBytes: Uint8Array; totalPages: number }> {
  const mergedPdf = await PDFDocument.create();
  let totalPages = 0;

  for (let i = 0; i < pdfEntries.length; i += 1) {
    const entry = pdfEntries[i];
    const bytes = entry instanceof Uint8Array ? entry : entry.bytes;
    const stepNum = entry instanceof Uint8Array ? i + 1 : entry.step;
    const stepLabel = formatStepDocLabel(stepNum);
    try {
      const srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const indices = srcDoc.getPageIndices();
      if (indices.length === 0) {
        throw new Error(`Dokumen PDF ${stepLabel} tidak memiliki halaman.`);
      }
      const copiedPages = await mergedPdf.copyPages(srcDoc, indices);
      for (const page of copiedPages) {
        mergedPdf.addPage(page);
        totalPages += 1;
      }
    } catch (err) {
      const error = new Error(
        `${stepLabel}: ${err instanceof Error ? err.message : 'PDF tidak dapat dibaca'}`
      ) as Error & { failedStep?: number };
      error.failedStep = stepNum;
      throw error;
    }
  }

  const mergedBytes = await mergedPdf.save();
  return { mergedBytes, totalPages };
}

/**
 * Pure ZIP packager for PPT/PPTX or mixed PDF+PPT snapshots.
 * Strict order: Abstrak (00_Abstrak_..., only when uploaded) -> Step 1 (01_Step1_...) -> Step 8 (08_Step8_...).
 */
export async function packageMixedStepsToZip(params: {
  snapshot: RisalahFullVersionRecord;
  resolvedFiles: Array<{
    stepSnap: FullVersionStepSnapshot;
    bytes: Uint8Array;
    fileName: string;
  }>;
}): Promise<Uint8Array> {
  const { snapshot, resolvedFiles } = params;
  const zip = new JSZip();

  const triggerText =
    snapshot.triggeringStep === 0
      ? `Abstrak · ${snapshot.triggeringStepVersionTag}`
      : `Step ${snapshot.triggeringStep} (${snapshot.triggeringStepTitle}) · ${snapshot.triggeringStepVersionTag}`;

  const manifestLines: string[] = [
    '====================================================================',
    'AICON 2027 — RISALAH FULL VERSION PACKAGE',
    '====================================================================',
    `Circle            : ${snapshot.circleName} (${snapshot.participationId})`,
    `Full Version      : ${snapshot.versionTag}`,
    `Tanggal Snapshot  : ${formatDateTimeId(snapshot.createdAt)}`,
    `Pemicu Versi      : ${triggerText}`,
    `Kelengkapan       : ${snapshot.uploadedStepsCount}/8 Step tersedia (${snapshot.missingStepsCount} belum diunggah)${snapshot.abstractDoc?.available ? ` + Abstrak (${snapshot.abstractDoc.stepVersionTag})` : ''}`,
    '--------------------------------------------------------------------',
    snapshot.abstractDoc?.available
      ? 'SUSUNAN DOKUMEN (HALAMAN 1: ABSTRAK -> STEP 1 -> STEP 8):'
      : 'SUSUNAN DOKUMEN (STEP 1 -> STEP 8):',
    ''
  ];

  const byStep = new Map<number, { stepSnap: FullVersionStepSnapshot; bytes: Uint8Array; fileName: string }>();
  resolvedFiles.forEach((rf) => byStep.set(rf.stepSnap.step, rf));

  if (snapshot.abstractDoc?.available) {
    const resolvedAbstrak = byStep.get(0);
    if (resolvedAbstrak) {
      const safeFileName = resolvedAbstrak.fileName.replace(/[\\/:*?"<>|]+/g, '_');
      const archiveEntryName = `00_Abstrak_${snapshot.abstractDoc.stepVersionTag}_${safeFileName}`;
      zip.file(archiveEntryName, resolvedAbstrak.bytes);
      manifestLines.push(
        `00. Abstrak (Halaman 1) | Versi ${snapshot.abstractDoc.stepVersionTag} | ${archiveEntryName}`
      );
    }
  }

  for (const stepSnap of snapshot.steps) {
    const prefix = String(stepSnap.step).padStart(2, '0');
    const resolved = byStep.get(stepSnap.step);
    if (!stepSnap.available || !resolved) {
      manifestLines.push(
        `${prefix}. Step ${stepSnap.step} - ${stepSnap.stepTitle} | [BELUM DIUNGGAH]`
      );
      continue;
    }

    const safeFileName = resolved.fileName.replace(/[\\/:*?"<>|]+/g, '_');
    const archiveEntryName = `${prefix}_Step${stepSnap.step}_${stepSnap.stepVersionTag}_${safeFileName}`;
    zip.file(archiveEntryName, resolved.bytes);
    manifestLines.push(
      `${prefix}. Step ${stepSnap.step} - ${stepSnap.stepTitle} | Versi ${stepSnap.stepVersionTag} | ${archiveEntryName}`
    );
  }

  zip.file(
    `00_DAFTAR_ISI_Risalah_${snapshot.versionTag}.txt`,
    manifestLines.join('\n')
  );

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

export async function loadCachedCompiledArtifact(
  snapshot: RisalahFullVersionRecord
): Promise<CompiledFullVersionArtifact | null> {
  const cached = await getCompiledFullVersionBlob(
    snapshot.participationId,
    snapshot.fullVersionId
  );
  if (!cached || !cached.buffer || cached.buffer.byteLength === 0) return null;

  const blob = new Blob([cached.buffer], { type: cached.mimeType });
  const blobUrl = URL.createObjectURL(blob);
  const perStepBlobs = await buildPerStepBlobMap(snapshot);

  return {
    fullVersionId: snapshot.fullVersionId,
    participationId: snapshot.participationId,
    versionTag: snapshot.versionTag,
    format: cached.format,
    mimeType: cached.mimeType,
    fileName: cached.fileName,
    sizeBytes: cached.sizeBytes,
    blob,
    blobUrl,
    pageCount: cached.pageCount,
    includedSteps: cached.includedSteps,
    missingSteps: cached.missingSteps,
    warnings: cached.warnings || [],
    compiledAt: cached.compiledAt,
    perStepBlobs
  };
}

async function buildPerStepBlobMap(
  snapshot: RisalahFullVersionRecord
): Promise<Record<number, CompiledStepBlobEntry>> {
  const map: Record<number, CompiledStepBlobEntry> = {};
  const entries = getOrderedCompileEntries(snapshot);
  for (const stepSnap of entries) {
    if (!stepSnap.available || !stepSnap.evidenceId) continue;
    const cached = await getEvidenceBlob(snapshot.participationId, stepSnap.evidenceId);
    if (cached && cached.buffer && cached.buffer.byteLength > 0) {
      const bytes = new Uint8Array(cached.buffer);
      const isPdf = isPdfSignature(bytes);
      const mimeType = isPdf
        ? 'application/pdf'
        : cached.mimeType || stepSnap.mimeType || 'application/octet-stream';
      const blob = new Blob([cached.buffer], { type: mimeType });
      map[stepSnap.step] = {
        step: stepSnap.step,
        stepVersionTag: stepSnap.stepVersionTag,
        fileName: cached.fileName || stepSnap.fileName,
        mimeType,
        isPdf,
        blobUrl: URL.createObjectURL(blob),
        sizeBytes: cached.buffer.byteLength
      };
    }
  }
  return map;
}

/**
 * Validates access for every available document (Abstrak + Steps 1..8) in the given immutable snapshot.
 */
export async function validateSnapshotSourceAccess(
  snapshot: RisalahFullVersionRecord,
  deps?: CompilerRuntimeDeps
): Promise<{
  allAccessible: boolean;
  results: StepSourceValidationResult[];
  primaryFailureStatus?: SourceAccessStatus;
}> {
  const availableEntries = getOrderedCompileEntries(snapshot);
  const results: StepSourceValidationResult[] = [];

  for (const stepSnap of availableEntries) {
    const outcome = await resolveAndValidateStepSource(snapshot.participationId, stepSnap, deps);
    results.push(outcome.validation);
  }

  const failed = results.filter((r) => r.status !== 'ACCESSIBLE');
  return {
    allAccessible: failed.length === 0,
    results,
    primaryFailureStatus: failed.length > 0 ? selectPrimaryFailureStatus(failed) : undefined
  };
}

async function executeCompilationPipeline(
  snapshot: RisalahFullVersionRecord,
  deps?: CompilerRuntimeDeps
): Promise<CompileFullVersionResult> {
  const orderedSteps = [...snapshot.steps].sort((a, b) => a.step - b.step);
  const availableEntries = getOrderedCompileEntries(snapshot);
  const missingSteps = orderedSteps.filter((s) => !s.available).map((s) => s.step);

  if (availableEntries.length === 0) {
    return {
      ok: false,
      primaryFailureStatus: 'NOT_FOUND',
      error: 'Belum ada dokumen Risalah atau Abstrak yang tersedia untuk dikompilasi.',
      validationResults: [],
      diagnosticDetails: []
    };
  }

  const resolvedList: ResolvedStepBinary[] = [];
  const validationResults: StepSourceValidationResult[] = [];
  const perStepBlobs: Record<number, CompiledStepBlobEntry> = {};
  const warnings: string[] = [];

  // Validate & download strictly in order: [Abstrak (if uploaded), Step 1, Step 2, ..., Step 8]
  for (const stepSnap of availableEntries) {
    const outcome = await resolveAndValidateStepSource(snapshot.participationId, stepSnap, deps);
    validationResults.push(outcome.validation);

    if (!outcome.ok) {
      continue;
    }

    resolvedList.push(outcome.data);

    const stepBlob = new Blob([outcome.data.bytes.slice().buffer], {
      type: outcome.data.isPdf ? 'application/pdf' : outcome.data.mimeType
    });
    perStepBlobs[stepSnap.step] = {
      step: stepSnap.step,
      stepVersionTag: stepSnap.stepVersionTag,
      fileName: outcome.data.fileName,
      mimeType: outcome.data.isPdf ? 'application/pdf' : outcome.data.mimeType,
      isPdf: outcome.data.isPdf,
      blobUrl: URL.createObjectURL(stepBlob),
      sizeBytes: outcome.data.bytes.byteLength
    };

    if (outcome.data.convertedFromPpt) {
      warnings.push(
        `${formatStepDocLabel(stepSnap.step)} (${stepSnap.stepVersionTag}) dikonversi ke PDF dari PowerPoint.`
      );
    }
  }

  // Strictly reject compilation if ANY uploaded source document failed validation/download
  const failedValidations = validationResults.filter((v) => v.status !== 'ACCESSIBLE');
  if (failedValidations.length > 0) {
    const primaryStatus = selectPrimaryFailureStatus(failedValidations);
    return {
      ok: false,
      primaryFailureStatus: primaryStatus,
      error: getFailureSummaryForAccessStatus(primaryStatus),
      validationResults,
      diagnosticDetails: failedValidations.map(formatDiagnosticLine)
    };
  }

  const circleSlug = sanitizeDownloadSlug(snapshot.circleName || snapshot.participationId);
  const compiledAt = new Date().toISOString();
  const includesAbstract = resolvedList.some((r) => r.stepSnap.step === 0);
  const includedSteps = resolvedList
    .map((r) => r.stepSnap.step)
    .filter((step) => step >= 1 && step <= 8);
  const allArePdf = resolvedList.every((r) => r.isPdf);

  try {
    if (allArePdf) {
      const { mergedBytes, totalPages } = await mergePdfBuffersInOrder(
        resolvedList.map((r) => ({
          step: r.stepSnap.step,
          stepTitle: r.stepSnap.stepTitle,
          stepVersionTag: r.stepSnap.stepVersionTag,
          bytes: r.bytes
        }))
      );

      if (missingSteps.length > 0) {
        warnings.push(
          includesAbstract
            ? `Dokumen gabungan memuat Abstrak (Halaman 1) dan ${includedSteps.length} dari 8 Step yang tersedia.`
            : `Dokumen gabungan memuat ${includedSteps.length} dari 8 Step yang tersedia.`
        );
      }

      const fileName = `Risalah_FullVersion_${circleSlug}_${snapshot.versionTag}.pdf`;
      const bufferCopy = mergedBytes.slice().buffer;
      const blob = new Blob([bufferCopy], { type: 'application/pdf' });
      const blobUrl = URL.createObjectURL(blob);

      if (!isReadOnlyExternalActor(deps)) {
        await saveCompiledFullVersionBlob({
          participationId: snapshot.participationId,
          fullVersionId: snapshot.fullVersionId,
          versionTag: snapshot.versionTag,
          format: 'PDF',
          fileName,
          mimeType: 'application/pdf',
          sizeBytes: mergedBytes.byteLength,
          pageCount: totalPages,
          includedSteps,
          missingSteps,
          warnings,
          buffer: bufferCopy,
          compiledAt
        });
      }

      return {
        ok: true,
        validationResults,
        artifact: {
          fullVersionId: snapshot.fullVersionId,
          participationId: snapshot.participationId,
          versionTag: snapshot.versionTag,
          format: 'PDF',
          mimeType: 'application/pdf',
          fileName,
          sizeBytes: mergedBytes.byteLength,
          blob,
          blobUrl,
          pageCount: totalPages,
          includesAbstract,
          includedSteps,
          missingSteps,
          warnings,
          compiledAt,
          perStepBlobs
        }
      };
    }

    // Ordered [Abstrak (optional) -> Step 1 -> Step 8] ZIP bundle for PPT/PPTX or mixed PDF+PPT snapshots
    const zipBytes = await packageMixedStepsToZip({
      snapshot,
      resolvedFiles: resolvedList
    });
    const fileName = `Risalah_FullVersion_${circleSlug}_${snapshot.versionTag}.zip`;
    const bufferCopy = zipBytes.slice().buffer;
    const blob = new Blob([bufferCopy], { type: 'application/zip' });
    const blobUrl = URL.createObjectURL(blob);

    if (!isReadOnlyExternalActor(deps)) {
      await saveCompiledFullVersionBlob({
        participationId: snapshot.participationId,
        fullVersionId: snapshot.fullVersionId,
        versionTag: snapshot.versionTag,
        format: 'ZIP',
        fileName,
        mimeType: 'application/zip',
        sizeBytes: zipBytes.byteLength,
        pageCount: null,
        includedSteps,
        missingSteps,
        warnings,
        buffer: bufferCopy,
        compiledAt
      });
    }

    return {
      ok: true,
      validationResults,
      artifact: {
        fullVersionId: snapshot.fullVersionId,
        participationId: snapshot.participationId,
        versionTag: snapshot.versionTag,
        format: 'ZIP',
        mimeType: 'application/zip',
        fileName,
        sizeBytes: zipBytes.byteLength,
        blob,
        blobUrl,
        pageCount: null,
        includesAbstract,
        includedSteps,
        missingSteps,
        warnings,
        compiledAt,
        perStepBlobs
      }
    };
  } catch (err) {
    const failedStep = (err as { failedStep?: number })?.failedStep;
    const failedSnap =
      failedStep !== undefined
        ? availableEntries.find((s) => s.step === failedStep)
        : undefined;
    const processingDiag = failedSnap
      ? `${formatStepDocLabel(failedSnap.step)} (${failedSnap.stepVersionTag}) · Processing Failed — Dokumen berhasil diunduh, tetapi struktur PDF gagal dibaca saat penggabungan.`
      : `Processing Failed — Dokumen berhasil diakses, tetapi gagal diproses saat kompilasi.`;

    const updatedValidations = validationResults.map((v) =>
      failedStep !== undefined && v.step === failedStep
        ? {
            ...v,
            status: 'PROCESSING_FAILED' as const,
            statusLabel: getSourceAccessStatusLabel('PROCESSING_FAILED'),
            reason: 'Dokumen berhasil diunduh, tetapi gagal diproses oleh engine PDF.'
          }
        : v
    );

    return {
      ok: false,
      primaryFailureStatus: 'PROCESSING_FAILED',
      error: getFailureSummaryForAccessStatus('PROCESSING_FAILED'),
      validationResults: updatedValidations,
      diagnosticDetails: [processingDiag]
    };
  }
}

/**
 * Compiles the exact immutable snapshot (Step 1 -> Step 8) with concurrency deduplication.
 * Safe and idempotent for retries: NEVER creates or increments a Full Version number.
 */
export function compileFullVersionSnapshot(
  snapshot: RisalahFullVersionRecord,
  deps?: CompilerRuntimeDeps
): Promise<CompileFullVersionResult> {
  const lockKey = `${snapshot.participationId}::${snapshot.fullVersionId}::${deps?.actorRole || 'CIRCLE'}::${deps?.actorEmployeeId || ''}::${deps?.readOnly ? 'ro' : 'rw'}`;
  const existingInFlight = inFlightCompilations.get(lockKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const runPromise = executeCompilationPipeline(snapshot, deps).finally(() => {
    inFlightCompilations.delete(lockKey);
  });

  inFlightCompilations.set(lockKey, runPromise);
  return runPromise;
}

export function triggerArtifactDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 5000);
}
