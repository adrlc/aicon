// src/services/risalahContinuousPdfLoader.ts
// Independent per-Step PDF source loader for AICON 2027 Continuous Full Version Preview.
// - Fetches original source PDF bytes for each Step (1 -> 8) independently.
// - Zero PDF merging, zero PDF compilation, zero DB/Drive writes.
// - Strictly isolated per participationId + Step + evidenceId/fileId + versionTag.
// - Reuses existing IndexedDB cache, GAS backend (with RBAC actor metadata), and /api/drive/content proxy.

import type {
  FullVersionStepSnapshot,
  RisalahFullVersionRecord
} from '../types/risalahFullVersion';
import {
  ABSTRAK_DOCUMENT_TYPE_LABEL,
  ABSTRAK_STEP_NUMBER,
  RISALAH_EIGHT_STEPS,
  isPresentationFile,
  isStepVideoFile
} from '../utils/risalahDocumentVersioning';
import { extractGoogleDriveFileId } from '../utils/risalahFullVersionEngine';
import { getEvidenceBlob, saveEvidenceBlob } from './risalahBlobStore';
import {
  gasGetEvidenceContent,
  gasListStepVideos,
  isGasBackendConfigured,
  type GasEvidenceFile,
  type GasStepVideoFile
} from './gasApi';
import {
  buildDrivePreviewUrl,
  loadStepVideoMap,
  syncStepVideoCacheFromCloud,
  type StepVideoAttachment
} from '../components/circle/StepVideoAttachmentSection';

export type FullVersionPresentationDocKey =
  | 'ABSTRAK'
  | 'STEP_1'
  | 'STEP_2'
  | 'STEP_3'
  | 'STEP_4'
  | 'STEP_5'
  | 'STEP_6'
  | 'STEP_7'
  | 'STEP_8';

export interface FullVersionPresentationEntry {
  docKey: FullVersionPresentationDocKey;
  /** 1..9 display sequence in Full Version Preview (presentation-only, independent of upload/approval order) */
  displayOrder: number;
  /** 0 for Abstrak, 1..8 for Step 1..8 */
  step: number;
  /** Short primary label shown in navigation & viewer bar (e.g. "Abstrak", "Step 1") */
  label: string;
  /** Descriptive title (e.g. "Finalisasi QCC", "Menentukan Tema") */
  subtitle: string;
  /** Underlying authentic document snapshot (or unavailable placeholder when not uploaded yet) */
  snapshot: FullVersionStepSnapshot;
}

export interface DocumentPageRange {
  startPage: number;
  endPage: number;
  pageCount: number;
}

export interface DynamicFullVersionPageLayout {
  rangesByDocKey: Record<FullVersionPresentationDocKey, DocumentPageRange | null>;
  totalPages: number;
  availableDocCount: number;
  totalDocSlots: 9;
}

export type StepPdfErrorCode =
  | 'ACCESS_DENIED'
  | 'NOT_FOUND'
  | 'UNSUPPORTED_FORMAT'
  | 'LOAD_FAILED';

export type StepPdfLoadResult =
  | {
      ok: true;
      bytes: Uint8Array;
      cacheKey: string;
      sourceChannel: 'MEMORY_CACHE' | 'LOCAL_CACHE' | 'GAS_DRIVE_API' | 'SERVER_DRIVE_PROXY' | 'DIRECT_URL';
    }
  | {
      ok: false;
      code: StepPdfErrorCode;
      userMessage: string;
      canOpenInNewTab: boolean;
      openUrl?: string;
    };

export interface StepPdfLoaderContext {
  participationId: string;
  readOnly?: boolean;
  actorRole?: 'CIRCLE' | 'FACILITATOR' | 'DEPT_HEAD' | 'COMMITTEE';
  actorEmployeeId?: string;
  bypassMemoryCache?: boolean;
}

export interface StepPdfLoaderDeps {
  fetchImpl?: typeof fetch;
  gasGetEvidenceContentImpl?: typeof gasGetEvidenceContent;
  isGasConfiguredImpl?: () => boolean;
  getEvidenceBlobImpl?: typeof getEvidenceBlob;
}

const MAX_MEMORY_CACHE_ENTRIES = 24;
const memoryPdfCache = new Map<string, Uint8Array>();

export function clearContinuousPdfMemoryCache(): void {
  memoryPdfCache.clear();
}

export function buildStepPdfCacheKey(
  participationId: string,
  stepSnap: FullVersionStepSnapshot
): string {
  const driveId = extractGoogleDriveFileId(stepSnap.fileId, stepSnap.viewUrl);
  const sourceToken = stepSnap.evidenceId || driveId || stepSnap.fileName || 'none';
  return `${String(participationId).trim()}::step-${stepSnap.step}::${sourceToken}::${stepSnap.stepVersionTag || '-'}`;
}

/**
 * Normalizes snapshot steps into a guaranteed strict Step 1 -> Step 8 ordered array.
 */
export function buildOrderedEightStepList(
  snapshot: RisalahFullVersionRecord
): FullVersionStepSnapshot[] {
  const byStep = new Map<number, FullVersionStepSnapshot>();
  (snapshot.steps || []).forEach((s) => {
    if (s.step >= 1 && s.step <= 8 && !byStep.has(s.step)) {
      byStep.set(s.step, s);
    }
  });

  return RISALAH_EIGHT_STEPS.map((meta) => {
    const found = byStep.get(meta.step);
    if (found) return found;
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

/**
 * Pure presentation-layer ordering for Full Version Preview ONLY:
 *   1. Abstrak -> 2. Step 1 -> 3. Step 2 -> ... -> 9. Step 8
 *
 * Strictly decoupled from upload sequence, review rules, approval locks, and storage order.
 * Missing documents are represented with `available: false` and never fabricated or substituted.
 */
export function buildFullVersionPresentationOrder(
  snapshot: RisalahFullVersionRecord
): FullVersionPresentationEntry[] {
  const abstractSnap: FullVersionStepSnapshot = snapshot.abstractDoc?.available
    ? {
        ...snapshot.abstractDoc,
        step: ABSTRAK_STEP_NUMBER,
        phase: 'FINALISASI',
        stepTitle: snapshot.abstractDoc.stepTitle || ABSTRAK_DOCUMENT_TYPE_LABEL
      }
    : {
        step: ABSTRAK_STEP_NUMBER,
        phase: 'FINALISASI',
        stepTitle: ABSTRAK_DOCUMENT_TYPE_LABEL,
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

  const eightSteps = buildOrderedEightStepList(snapshot);

  const entries: FullVersionPresentationEntry[] = [
    {
      docKey: 'ABSTRAK',
      displayOrder: 1,
      step: ABSTRAK_STEP_NUMBER,
      label: ABSTRAK_DOCUMENT_TYPE_LABEL,
      subtitle: 'Ringkasan Akhir QCC',
      snapshot: abstractSnap
    }
  ];

  eightSteps.forEach((stepSnap) => {
    const docKey = `STEP_${stepSnap.step}` as FullVersionPresentationDocKey;
    entries.push({
      docKey,
      displayOrder: stepSnap.step + 1,
      step: stepSnap.step,
      label: `Step ${stepSnap.step}`,
      subtitle: stepSnap.stepTitle,
      snapshot: stepSnap
    });
  });

  return entries;
}

/**
 * Dynamically computes actual cumulative page ranges across the 9 presentation slots.
 * Unavailable or failed documents produce `null` range (zero blank/fictional pages),
 * and subsequent documents automatically shift to their true continuous page numbers.
 */
export function computeDynamicPageRanges(
  entries: FullVersionPresentationEntry[],
  pageCountByDocKey: Partial<Record<FullVersionPresentationDocKey, number>>
): DynamicFullVersionPageLayout {
  const rangesByDocKey = {} as Record<FullVersionPresentationDocKey, DocumentPageRange | null>;
  let cursor = 1;
  let availableDocCount = 0;

  entries.forEach((entry) => {
    if (entry.snapshot.available) {
      availableDocCount += 1;
    }
    const rawCount = entry.snapshot.available ? Number(pageCountByDocKey[entry.docKey] || 0) : 0;
    if (rawCount > 0 && Number.isFinite(rawCount)) {
      const pageCount = Math.floor(rawCount);
      rangesByDocKey[entry.docKey] = {
        startPage: cursor,
        endPage: cursor + pageCount - 1,
        pageCount
      };
      cursor += pageCount;
    } else {
      rangesByDocKey[entry.docKey] = null;
    }
  });

  return {
    rangesByDocKey,
    totalPages: cursor - 1,
    availableDocCount,
    totalDocSlots: 9
  };
}

export function isPdfMagicHeader(bytes: Uint8Array): boolean {
  if (!bytes || bytes.length < 5) return false;
  // Allow rare leading whitespace/BOM before %PDF-
  const maxOffset = Math.min(bytes.length - 5, 16);
  for (let offset = 0; offset <= maxOffset; offset += 1) {
    if (
      bytes[offset] === 0x25 && // %
      bytes[offset + 1] === 0x50 && // P
      bytes[offset + 2] === 0x44 && // D
      bytes[offset + 3] === 0x46 && // F
      bytes[offset + 4] === 0x2d // -
    ) {
      return true;
    }
  }
  return false;
}

function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/\s+/g, '');
  if (typeof atob === 'function') {
    const binary = atob(clean);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  }
  const buf = Buffer.from(clean, 'base64');
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}

function putMemoryCache(key: string, bytes: Uint8Array): void {
  if (memoryPdfCache.has(key)) {
    memoryPdfCache.delete(key);
  }
  memoryPdfCache.set(key, bytes.slice());
  while (memoryPdfCache.size > MAX_MEMORY_CACHE_ENTRIES) {
    const oldestKey = memoryPdfCache.keys().next().value;
    if (oldestKey === undefined) break;
    memoryPdfCache.delete(oldestKey);
  }
}

function getSafeOpenUrl(stepSnap: FullVersionStepSnapshot, driveFileId: string): string | undefined {
  if (stepSnap.viewUrl && !stepSnap.viewUrl.startsWith('blob:')) {
    return stepSnap.viewUrl;
  }
  if (driveFileId) {
    return `https://drive.google.com/file/d/${driveFileId}/view`;
  }
  return undefined;
}

function classifyBackendFailure(
  rawStatus?: string,
  rawReason?: string
): { code: StepPdfErrorCode; userMessage: string } {
  const upper = String(rawStatus || '').toUpperCase();
  const lower = String(rawReason || '').toLowerCase();

  if (
    upper === 'PERMISSION_DENIED' ||
    upper === 'AUTHENTICATION_FAILED' ||
    lower.includes('akses ditolak') ||
    lower.includes('izin') ||
    lower.includes('permission') ||
    lower.includes('forbidden') ||
    lower.includes('403') ||
    lower.includes('401')
  ) {
    return {
      code: 'ACCESS_DENIED',
      userMessage: 'Akses ke dokumen Step ini tidak tersedia untuk akun Anda.'
    };
  }

  if (
    upper === 'NOT_FOUND' ||
    lower.includes('tidak ditemukan') ||
    lower.includes('not found') ||
    lower.includes('trash') ||
    lower.includes('404')
  ) {
    return {
      code: 'NOT_FOUND',
      userMessage: 'Dokumen sumber tidak ditemukan pada penyimpanan.'
    };
  }

  if (
    upper === 'UNSUPPORTED_FORMAT' ||
    lower.includes('format') ||
    lower.includes('unsupported')
  ) {
    return {
      code: 'UNSUPPORTED_FORMAT',
      userMessage: 'Format dokumen ini tidak dapat dirender langsung sebagai halaman PDF.'
    };
  }

  return {
    code: 'LOAD_FAILED',
    userMessage: 'Dokumen gagal dimuat dari penyimpanan. Silakan coba lagi.'
  };
}

function isGasTimeoutMessage(rawReason?: string): boolean {
  const lower = String(rawReason || '').toLowerCase();
  return (
    lower.includes('melebihi batas waktu') ||
    lower.includes('timeout') ||
    lower.includes('timed out') ||
    lower.includes('abort')
  );
}

function isTransientGasFailure(rawReason?: string, rawAccessStatus?: string): boolean {
  const upperStatus = String(rawAccessStatus || '').trim().toUpperCase();
  if (
    upperStatus === 'PERMISSION_DENIED' ||
    upperStatus === 'AUTHENTICATION_FAILED' ||
    upperStatus === 'NOT_FOUND' ||
    upperStatus === 'UNSUPPORTED_FORMAT'
  ) {
    return false;
  }
  const lower = String(rawReason || '').toLowerCase();
  return (
    lower.includes('unknown action') ||
    lower.includes('respon tidak valid') ||
    lower.includes('gagal terhubung') ||
    lower.includes('sedang sibuk') ||
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('load failed') ||
    isGasTimeoutMessage(lower)
  );
}

async function fetchJsonWithTimeout(
  fetchFn: typeof fetch,
  input: string,
  init: RequestInit,
  timeoutMs = 30000
): Promise<Response> {
  if (typeof AbortController === 'undefined') {
    return fetchFn(input, init);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchFn(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Loads original PDF bytes for a single Step independently without compiling or modifying any file.
 * Always returns a fresh copy of bytes (safe to transfer to PDF.js worker).
 */
export async function loadStepPdfBytes(
  stepSnap: FullVersionStepSnapshot,
  context: StepPdfLoaderContext,
  deps?: StepPdfLoaderDeps
): Promise<StepPdfLoadResult> {
  const { participationId, readOnly, actorRole, actorEmployeeId, bypassMemoryCache } = context;
  const cacheKey = buildStepPdfCacheKey(participationId, stepSnap);
  const driveFileId = extractGoogleDriveFileId(stepSnap.fileId, stepSnap.viewUrl);
  const openUrl = getSafeOpenUrl(stepSnap, driveFileId);

  if (!stepSnap.available) {
    return {
      ok: false,
      code: 'NOT_FOUND',
      userMessage: `Dokumen Step ${stepSnap.step} belum tersedia.`,
      canOpenInNewTab: false
    };
  }

  // Hard architectural boundary: Supporting Videos must NEVER enter the PDF loader/renderer pipeline
  if (
    isStepVideoFile({
      evidenceId: stepSnap.evidenceId || undefined,
      fileName: stepSnap.fileName,
      mimeType: stepSnap.mimeType
    })
  ) {
    return {
      ok: false,
      code: 'UNSUPPORTED_FORMAT',
      userMessage: `Video pendukung Step ${stepSnap.step} tidak diproses melalui renderer PDF.`,
      canOpenInNewTab: false
    };
  }

  const fetchFn = deps?.fetchImpl || fetch;
  const gasFetchFn = deps?.gasGetEvidenceContentImpl || gasGetEvidenceContent;
  const gasConfigured = deps?.isGasConfiguredImpl
    ? deps.isGasConfiguredImpl()
    : isGasBackendConfigured();
  const getBlobFn = deps?.getEvidenceBlobImpl || getEvidenceBlob;
  const isReadOnlyExternal = Boolean(readOnly || (actorRole && actorRole !== 'CIRCLE'));

  // Enforce backend RBAC check for external read-only roles when GAS backend is active with Drive file
  const bypassLocalCacheForRbac = isReadOnlyExternal && gasConfigured && Boolean(driveFileId);

  // 0. Version-safe in-memory cache (Circle + Step + Evidence + Version scoped)
  if (!bypassMemoryCache && !bypassLocalCacheForRbac) {
    const cachedMem = memoryPdfCache.get(cacheKey);
    if (cachedMem && isPdfMagicHeader(cachedMem)) {
      return {
        ok: true,
        bytes: cachedMem.slice(),
        cacheKey,
        sourceChannel: 'MEMORY_CACHE'
      };
    }
  }

  const isPpt = isPresentationFile(stepSnap.fileName, stepSnap.mimeType);

  // 1. Circle-isolated IndexedDB cache
  if (!bypassLocalCacheForRbac && stepSnap.evidenceId) {
    try {
      const rec = await getBlobFn(participationId, stepSnap.evidenceId);
      if (rec && rec.participationId === participationId && rec.buffer?.byteLength) {
        const bytes = new Uint8Array(rec.buffer);
        if (isPdfMagicHeader(bytes)) {
          putMemoryCache(cacheKey, bytes);
          return {
            ok: true,
            bytes: bytes.slice(),
            cacheKey,
            sourceChannel: 'LOCAL_CACHE'
          };
        }
      }
    } catch (err) {
      console.error(`[ContinuousPreview] Gagal membaca cache lokal Step ${stepSnap.step}:`, err);
    }
  }

  // 2. Active session local blob: URL
  if (!bypassLocalCacheForRbac && stepSnap.viewUrl && stepSnap.viewUrl.startsWith('blob:')) {
    try {
      const res = await fetchFn(stepSnap.viewUrl);
      if (res.ok) {
        const buf = await res.arrayBuffer();
        const bytes = new Uint8Array(buf);
        if (isPdfMagicHeader(bytes)) {
          putMemoryCache(cacheKey, bytes);
          return {
            ok: true,
            bytes: bytes.slice(),
            cacheKey,
            sourceChannel: 'LOCAL_CACHE'
          };
        }
      }
    } catch (err) {
      console.error(`[ContinuousPreview] Gagal membaca blob sesi Step ${stepSnap.step}:`, err);
    }
  }

  const persistToLocalCacheBestEffort = async (bytes: Uint8Array) => {
    if (isReadOnlyExternal || !stepSnap.evidenceId || deps?.getEvidenceBlobImpl) return;
    try {
      await saveEvidenceBlob({
        participationId,
        evidenceId: stepSnap.evidenceId,
        file: new Blob([bytes.slice().buffer], { type: 'application/pdf' }),
        fileName: stepSnap.fileName || `Step_${stepSnap.step}.pdf`,
        mimeType: 'application/pdf'
      });
    } catch {
      // Best-effort local persistence
    }
  };

  // 3. Google Drive retrieval via existing GAS backend -> fallback to existing /api/drive/content proxy
  if (driveFileId) {
    let shouldTryServerProxy = !gasConfigured;
    let gasTimedOut = false;
    let authoritativeGasFailure: { code: StepPdfErrorCode; userMessage: string } | null = null;

    const requestGasContent = (timeoutMs?: number) =>
      gasFetchFn({
        participationId,
        driveFileId,
        evidenceId: stepSnap.evidenceId || undefined,
        viewUrl: stepSnap.viewUrl || undefined,
        exportPdf: isPpt,
        ...(actorRole ? { actorRole } : {}),
        ...(actorEmployeeId ? { actorEmployeeId } : {}),
        ...(timeoutMs ? { timeoutMs } : {})
      });

    if (gasConfigured) {
      try {
        const gasRes = await requestGasContent();

        if (gasRes.ok && gasRes.data?.base64Data) {
          const bytes = base64ToUint8Array(gasRes.data.base64Data);
          if (isPdfMagicHeader(bytes)) {
            if (!isReadOnlyExternal) {
              putMemoryCache(cacheKey, bytes);
              void persistToLocalCacheBestEffort(bytes);
            }
            return {
              ok: true,
              bytes: bytes.slice(),
              cacheKey,
              sourceChannel: 'GAS_DRIVE_API'
            };
          }
          if (isPpt) {
            return {
              ok: false,
              code: 'UNSUPPORTED_FORMAT',
              userMessage:
                'Dokumen presentasi (PPT/PPTX) pada Step ini tidak memiliki salinan PDF untuk pratinjau kontinu.',
              canOpenInNewTab: Boolean(openUrl),
              openUrl
            };
          }
        }

        const errText = String(gasRes.error || '');
        const isTimeout = isGasTimeoutMessage(errText);
        if (isTransientGasFailure(errText, gasRes.data?.accessStatus)) {
          shouldTryServerProxy = true;
          gasTimedOut = isTimeout;
          if (isTimeout) {
            console.warn(
              `[ContinuousPreview] GAS timeout memuat Step ${stepSnap.step} (${stepSnap.stepVersionTag}), beralih ke proxy Drive.`
            );
          }
        } else {
          authoritativeGasFailure = classifyBackendFailure(gasRes.data?.accessStatus, errText);
          console.error(
            `[ContinuousPreview] GAS gagal memuat Step ${stepSnap.step} (${stepSnap.stepVersionTag}):`,
            gasRes.data?.accessStatus || errText
          );
        }
      } catch (err) {
        console.warn(`[ContinuousPreview] Error jaringan GAS Step ${stepSnap.step}, beralih ke proxy Drive:`, err);
        shouldTryServerProxy = true;
      }
    }

    let proxyFailure: { code: StepPdfErrorCode; userMessage: string } | null = null;

    if (shouldTryServerProxy) {
      try {
        const res = await fetchJsonWithTimeout(
          fetchFn,
          '/api/drive/content',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              participationId,
              driveFileId,
              viewUrl: stepSnap.viewUrl,
              fileName: stepSnap.fileName,
              mimeType: stepSnap.mimeType,
              exportPdf: isPpt
            })
          },
          30000
        );

        const ct = res.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
          const payload = (await res.json()) as {
            ok?: boolean;
            status?: string;
            reason?: string;
            data?: {
              base64Data?: string;
              mimeType?: string;
            };
          };

          if (payload.ok && payload.data?.base64Data) {
            const bytes = base64ToUint8Array(payload.data.base64Data);
            if (isPdfMagicHeader(bytes)) {
              if (!isReadOnlyExternal) {
                putMemoryCache(cacheKey, bytes);
                void persistToLocalCacheBestEffort(bytes);
              }
              return {
                ok: true,
                bytes: bytes.slice(),
                cacheKey,
                sourceChannel: 'SERVER_DRIVE_PROXY'
              };
            }
            if (isPpt) {
              return {
                ok: false,
                code: 'UNSUPPORTED_FORMAT',
                userMessage:
                  'Dokumen presentasi (PPT/PPTX) pada Step ini belum dapat dirender langsung sebagai halaman PDF.',
                canOpenInNewTab: Boolean(openUrl),
                openUrl
              };
            }
          }

          proxyFailure = classifyBackendFailure(payload.status, payload.reason);
          if (!gasTimedOut) {
            console.error(
              `[ContinuousPreview] Drive proxy gagal memuat Step ${stepSnap.step} (${stepSnap.stepVersionTag}):`,
              payload.status || payload.reason
            );
            return {
              ok: false,
              code: proxyFailure.code,
              userMessage: proxyFailure.userMessage,
              canOpenInNewTab: proxyFailure.code !== 'ACCESS_DENIED' && Boolean(openUrl),
              openUrl: proxyFailure.code !== 'ACCESS_DENIED' ? openUrl : undefined
            };
          }
        }
      } catch (err) {
        if (!gasTimedOut) {
          console.error(`[ContinuousPreview] Gagal mengakses /api/drive/content Step ${stepSnap.step}:`, err);
        }
      }
    }

    // If GAS timed out (e.g. cold start / heavy PDF) and unauthenticated Drive proxy couldn't read a domain-restricted file,
    // retry GAS once with an extended 60s timeout before reporting a recoverable timeout error.
    if (gasConfigured && gasTimedOut) {
      try {
        await new Promise((resolve) => setTimeout(resolve, 400));
        const retryRes = await requestGasContent(60000);
        if (retryRes.ok && retryRes.data?.base64Data) {
          const bytes = base64ToUint8Array(retryRes.data.base64Data);
          if (isPdfMagicHeader(bytes)) {
            if (!isReadOnlyExternal) {
              putMemoryCache(cacheKey, bytes);
              void persistToLocalCacheBestEffort(bytes);
            }
            return {
              ok: true,
              bytes: bytes.slice(),
              cacheKey,
              sourceChannel: 'GAS_DRIVE_API'
            };
          }
        }
        const retryErrText = String(retryRes.error || '');
        if (!isTransientGasFailure(retryErrText, retryRes.data?.accessStatus)) {
          const classified = classifyBackendFailure(retryRes.data?.accessStatus, retryErrText);
          return {
            ok: false,
            code: classified.code,
            userMessage: classified.userMessage,
            canOpenInNewTab: classified.code !== 'ACCESS_DENIED' && Boolean(openUrl),
            openUrl: classified.code !== 'ACCESS_DENIED' ? openUrl : undefined
          };
        }
      } catch {
        // Fall through to clean retryable LOAD_FAILED response
      }

      return {
        ok: false,
        code: 'LOAD_FAILED',
        userMessage:
          'Waktu muat dokumen dari Google Drive habis karena koneksi sibuk. Klik "Coba Lagi" atau buka di tab baru.',
        canOpenInNewTab: Boolean(openUrl),
        openUrl
      };
    }

    if (authoritativeGasFailure) {
      return {
        ok: false,
        code: authoritativeGasFailure.code,
        userMessage: authoritativeGasFailure.userMessage,
        canOpenInNewTab: authoritativeGasFailure.code !== 'ACCESS_DENIED' && Boolean(openUrl),
        openUrl: authoritativeGasFailure.code !== 'ACCESS_DENIED' ? openUrl : undefined
      };
    }

    if (proxyFailure) {
      return {
        ok: false,
        code: proxyFailure.code,
        userMessage: proxyFailure.userMessage,
        canOpenInNewTab: proxyFailure.code !== 'ACCESS_DENIED' && Boolean(openUrl),
        openUrl: proxyFailure.code !== 'ACCESS_DENIED' ? openUrl : undefined
      };
    }

    return {
      ok: false,
      code: 'LOAD_FAILED',
      userMessage: 'Dokumen gagal dimuat dari Google Drive. Silakan coba lagi.',
      canOpenInNewTab: Boolean(openUrl),
      openUrl
    };
  }

  // 4. Direct non-Drive HTTP/HTTPS PDF URL
  if (
    !isPpt &&
    stepSnap.viewUrl &&
    /^https?:\/\//i.test(stepSnap.viewUrl) &&
    !stepSnap.viewUrl.includes('drive.google.com')
  ) {
    try {
      const res = await fetchFn(stepSnap.viewUrl);
      if (res.ok) {
        const buf = await res.arrayBuffer();
        const bytes = new Uint8Array(buf);
        if (isPdfMagicHeader(bytes)) {
          putMemoryCache(cacheKey, bytes);
          return {
            ok: true,
            bytes: bytes.slice(),
            cacheKey,
            sourceChannel: 'DIRECT_URL'
          };
        }
      }
    } catch (err) {
      console.error(`[ContinuousPreview] Gagal memuat URL langsung Step ${stepSnap.step}:`, err);
    }
  }

  if (isPpt) {
    return {
      ok: false,
      code: 'UNSUPPORTED_FORMAT',
      userMessage:
        'Format dokumen presentasi (PPT/PPTX) pada Step ini tidak dapat ditampilkan sebagai halaman PDF kontinu.',
      canOpenInNewTab: Boolean(openUrl),
      openUrl
    };
  }

  console.error(
    `[ContinuousPreview] Sumber dokumen Step ${stepSnap.step} (${stepSnap.stepVersionTag}) tidak ditemukan.`
  );
  return {
    ok: false,
    code: 'NOT_FOUND',
    userMessage: 'Dokumen sumber tidak ditemukan pada penyimpanan.',
    canOpenInNewTab: Boolean(openUrl),
    openUrl
  };
}

export interface FullVersionStepVideoItem {
  step: number;
  fileId?: string;
  fileName: string;
  /** Optional authentic description ONLY when stored on source metadata; never fabricated */
  description?: string;
  watchUrl: string;
  embedUrl?: string;
  isGoogleDrive: boolean;
  uploadedAt?: string;
  fileSizeBytes?: number;
  mimeType?: string;
  accessDenied?: boolean;
  loadError?: string;
}

export interface FullVersionStepVideoLoadResult {
  videosByStep: Partial<Record<number, FullVersionStepVideoItem>>;
  accessDenied: boolean;
  accessDeniedMessage?: string;
  loadError?: string;
}

export interface StepVideoLoaderContext {
  participationId: string;
  circleId?: string;
  circlePicUnit?: string;
  readOnly?: boolean;
  actorRole?: 'CIRCLE' | 'FACILITATOR' | 'DEPT_HEAD' | 'COMMITTEE';
  actorEmployeeId?: string;
  actorParticipationId?: string;
  actorCircleId?: string;
  actorPicUnit?: string;
  actorCommitteeScope?: 'UNIT' | 'HC';
  /** Optional authoritative list of Participation IDs this workspace session is allowed to view */
  authorizedParticipationIds?: string[];
  /** Optional pre-authorized Circle evidence files (for compatibility before GAS redeploy) */
  evidenceFilesFallback?: Array<GasEvidenceFile | Record<string, unknown>>;
  /** Optional pre-authorized separated stepVideos returned by reviewer.getCircles */
  stepVideosFallback?: GasStepVideoFile[];
  /** Set true only when running in isolated Demo/Development Preview mode without live backend */
  isDevelopmentPreview?: boolean;
}

export interface StepVideoLoaderDeps {
  loadLocalVideoMapImpl?: (participationId: string) => Record<number, StepVideoAttachment>;
  gasListStepVideosImpl?: typeof gasListStepVideos;
  isGasConfiguredImpl?: () => boolean;
}

/**
 * Validates and normalizes an authentic supporting-video watch URL.
 * Rejects empty or unsafe protocols (e.g. javascript:, data:) and resolves Google Drive fileId links.
 * Never returns a forced-download (export=download) URL.
 */
export function sanitizeSafeVideoWatchUrl(
  rawUrl?: string,
  fileId?: string
): { watchUrl: string; isGoogleDrive: boolean } | null {
  const trimmedUrl = String(rawUrl || '').trim();
  const trimmedId = String(fileId || '').trim();
  const driveId = extractGoogleDriveFileId(trimmedId, trimmedUrl);

  if (driveId) {
    if (
      trimmedUrl &&
      /^https:\/\/drive\.google\.com\//i.test(trimmedUrl) &&
      !/export=download/i.test(trimmedUrl)
    ) {
      return { watchUrl: trimmedUrl, isGoogleDrive: true };
    }
    return {
      watchUrl: `https://drive.google.com/file/d/${driveId}/view`,
      isGoogleDrive: true
    };
  }

  if (/^https?:\/\//i.test(trimmedUrl)) {
    return {
      watchUrl: trimmedUrl,
      isGoogleDrive: /drive\.google\.com/i.test(trimmedUrl)
    };
  }

  if (/^blob:/i.test(trimmedUrl)) {
    return {
      watchUrl: trimmedUrl,
      isGoogleDrive: false
    };
  }

  return null;
}

export function buildDriveVideoEmbedUrl(rawUrl?: string, fileId?: string): string | undefined {
  return buildDrivePreviewUrl(fileId, rawUrl);
}

function isVideoAccessDeniedError(rawError?: string): boolean {
  const lower = String(rawError || '').toLowerCase();
  return (
    lower.includes('akses ditolak') ||
    lower.includes('izin') ||
    lower.includes('permission') ||
    lower.includes('forbidden') ||
    lower.includes('unauthorized') ||
    lower.includes('403') ||
    lower.includes('401')
  );
}

/**
 * Enforces client-side workspace scope boundary (defense-in-depth alongside server-side GAS RBAC).
 * Prevents cross-Circle, cross-Facilitator, and cross-Unit-Usaha video data access.
 */
export function verifyStepVideoWorkspaceScope(
  context: StepVideoLoaderContext
): { ok: boolean; message?: string } {
  const pid = String(context.participationId || '').trim();
  if (!pid) return { ok: false, message: 'ID partisipasi Circle tidak valid.' };

  if (context.actorRole === 'CIRCLE') {
    if (
      context.actorParticipationId &&
      String(context.actorParticipationId).trim() !== pid
    ) {
      return {
        ok: false,
        message: 'Akses ditolak: Anda hanya dapat melihat video pendukung milik Circle Anda sendiri.'
      };
    }
    if (
      context.actorCircleId &&
      context.circleId &&
      String(context.actorCircleId).trim() !== String(context.circleId).trim()
    ) {
      return {
        ok: false,
        message: 'Akses ditolak: Circle ini berada di luar akun Anda.'
      };
    }
  }

  if (Array.isArray(context.authorizedParticipationIds)) {
    const allowed = context.authorizedParticipationIds.some(
      id => String(id || '').trim() === pid
    );
    if (!allowed) {
      return {
        ok: false,
        message:
          context.actorRole === 'FACILITATOR'
            ? 'Akses ditolak: Circle ini berada di luar kewenangan pendampingan Anda.'
            : 'Akses ditolak: Circle ini berada di luar cakupan wewenang Anda.'
      };
    }
  }

  if (
    context.actorRole === 'COMMITTEE' &&
    context.actorCommitteeScope === 'UNIT' &&
    context.actorPicUnit &&
    context.circlePicUnit &&
    String(context.actorPicUnit).trim().toUpperCase() !==
      String(context.circlePicUnit).trim().toUpperCase()
  ) {
    return {
      ok: false,
      message: 'Akses ditolak: Circle ini berada di luar cakupan Unit Usaha Anda.'
    };
  }

  return { ok: true };
}

function buildMapFromLocalAttachments(
  localMap: Record<number, StepVideoAttachment>
): Partial<Record<number, FullVersionStepVideoItem>> {
  const out: Partial<Record<number, FullVersionStepVideoItem>> = {};
  for (const [key, item] of Object.entries(localMap || {})) {
    const stepNum = Number(item?.step ?? key);
    if (!Number.isInteger(stepNum) || stepNum < 1 || stepNum > 8) continue;
    if (!item) continue;
    const safe = sanitizeSafeVideoWatchUrl(item.url, item.fileId);
    if (!safe) continue;
    const rawDesc = typeof item.description === 'string' ? item.description.trim() : '';
    const embedUrl =
      item.embedUrl ||
      (safe.isGoogleDrive ? buildDriveVideoEmbedUrl(safe.watchUrl, item.fileId) : undefined);
    out[stepNum] = {
      step: stepNum,
      fileId: item.fileId || undefined,
      fileName: item.fileName || `Video Step ${stepNum}`,
      ...(rawDesc ? { description: rawDesc } : {}),
      watchUrl: safe.watchUrl,
      ...(embedUrl ? { embedUrl } : {}),
      isGoogleDrive: safe.isGoogleDrive,
      uploadedAt: item.uploadedAt,
      fileSizeBytes: item.fileSizeBytes,
      mimeType: item.mimeType
    };
  }
  return out;
}

function buildMapFromGasStepVideos(
  rawVideos: Array<GasStepVideoFile | GasEvidenceFile | Record<string, unknown>>
): Partial<Record<number, FullVersionStepVideoItem>> {
  const latestByStep: Record<number, { ts: number; order: number; item: FullVersionStepVideoItem }> =
    {};

  (rawVideos || []).forEach((raw, idx) => {
    const v = raw as Partial<GasStepVideoFile> & Record<string, unknown>;
    const stepNum = Number(v.step || 0);
    if (!Number.isInteger(stepNum) || stepNum < 1 || stepNum > 8) return;
    const resolvedFileId = String(v.driveFileId || v.fileId || '').trim();
    const resolvedRawUrl = String(v.driveViewUrl || v.viewUrl || '').trim();
    const safe = sanitizeSafeVideoWatchUrl(resolvedRawUrl, resolvedFileId);
    if (!safe) return;

    const uploadedAt = String(v.uploadedAt || '').trim();
    const ts = uploadedAt ? Date.parse(uploadedAt) || 0 : 0;
    const existing = latestByStep[stepNum];
    if (existing && (ts < existing.ts || (ts === existing.ts && idx < existing.order))) {
      return;
    }

    const rawDesc = typeof v.description === 'string' ? v.description.trim() : '';
    const embedUrl = safe.isGoogleDrive
      ? buildDriveVideoEmbedUrl(safe.watchUrl, resolvedFileId)
      : undefined;

    latestByStep[stepNum] = {
      ts,
      order: idx,
      item: {
        step: stepNum,
        fileId: resolvedFileId || undefined,
        fileName: String(v.fileName || '').trim() || `Video Step ${stepNum}`,
        ...(rawDesc ? { description: rawDesc } : {}),
        watchUrl: safe.watchUrl,
        ...(embedUrl ? { embedUrl } : {}),
        isGoogleDrive: safe.isGoogleDrive,
        uploadedAt: uploadedAt || undefined,
        fileSizeBytes: Number(v.sizeBytes || 0) || undefined,
        mimeType: String(v.mimeType || '').trim() || undefined
      }
    };
  });

  const out: Partial<Record<number, FullVersionStepVideoItem>> = {};
  for (const [k, entry] of Object.entries(latestByStep)) {
    out[Number(k)] = entry.item;
  }
  return out;
}

function extractStepVideosFromFallback(
  stepVideosFallback?: GasStepVideoFile[],
  evidenceFilesFallback?: Array<GasEvidenceFile | Record<string, unknown>>
): Partial<Record<number, FullVersionStepVideoItem>> {
  const candidates: Array<GasStepVideoFile | GasEvidenceFile | Record<string, unknown>> = [];
  if (Array.isArray(stepVideosFallback) && stepVideosFallback.length > 0) {
    candidates.push(...stepVideosFallback);
  }
  if (Array.isArray(evidenceFilesFallback) && evidenceFilesFallback.length > 0) {
    for (const row of evidenceFilesFallback) {
      if (isStepVideoFile(row as Record<string, unknown>)) {
        candidates.push(row);
      }
    }
  }
  return buildMapFromGasStepVideos(candidates);
}

/**
 * Resolves supporting videos for Steps 1..8 exclusively from existing Circle Workspace data sources
 * (Google Drive via gasListStepVideos, authorized reviewer.getCircles video rows, and per-participation cache).
 * - Never creates duplicate storage or new upload endpoints.
 * - Strictly isolated by participationId & workspace RBAC scope.
 * - Never leaks raw URLs on access denial.
 */
export async function loadStepVideosForFullVersion(
  context: StepVideoLoaderContext,
  deps?: StepVideoLoaderDeps
): Promise<FullVersionStepVideoLoadResult> {
  const participationId = String(context.participationId || '').trim();
  if (!participationId) {
    return { videosByStep: {}, accessDenied: false };
  }

  // 1. Enforce workspace authorization scope BEFORE touching any backend or cache
  const scopeCheck = verifyStepVideoWorkspaceScope(context);
  if (!scopeCheck.ok) {
    return {
      videosByStep: {},
      accessDenied: true,
      accessDeniedMessage:
        scopeCheck.message || 'Akses video pendukung tidak tersedia untuk akun Anda.'
    };
  }

  const loadLocalFn = deps?.loadLocalVideoMapImpl || loadStepVideoMap;
  const gasListFn = deps?.gasListStepVideosImpl || gasListStepVideos;
  const gasConfigured = deps?.isGasConfiguredImpl
    ? deps.isGasConfiguredImpl()
    : isGasBackendConfigured();
  const isReadOnlyExternal = Boolean(
    context.readOnly || (context.actorRole && context.actorRole !== 'CIRCLE')
  );
  const fallbackMap = extractStepVideosFromFallback(
    context.stepVideosFallback,
    context.evidenceFilesFallback
  );

  // 2. Live Google Apps Script single source of truth (skipped only in isolated demo preview)
  if (gasConfigured && !context.isDevelopmentPreview) {
    try {
      const res = await gasListFn(participationId, {
        actorRole: context.actorRole,
        actorEmployeeId: context.actorEmployeeId,
        actorParticipationId: context.actorParticipationId,
        actorCircleId: context.actorCircleId,
        actorPicUnit: context.actorPicUnit,
        actorCommitteeScope: context.actorCommitteeScope
      });

      if (res.ok && Array.isArray(res.data?.videos)) {
        const videosByStep = buildMapFromGasStepVideos(res.data.videos);
        if (!deps?.loadLocalVideoMapImpl) {
          syncStepVideoCacheFromCloud(participationId, res.data.videos);
        }
        return { videosByStep, accessDenied: false };
      }

      const errText = String(res.error || '');
      if (isVideoAccessDeniedError(errText)) {
        return {
          videosByStep: {},
          accessDenied: true,
          accessDeniedMessage: 'Akses video pendukung tidak tersedia untuk akun Anda.'
        };
      }

      const isUndeployedAction = errText.toLowerCase().includes('unknown action');

      // Backward compatibility when live GAS hasn't been redeployed yet or transient failure:
      // prefer already-authorized reviewer.getCircles video rows first.
      if (Object.keys(fallbackMap).length > 0) {
        return { videosByStep: fallbackMap, accessDenied: false };
      }

      // If Circle owner OR undeployed endpoint on already-verified workspace, allow Circle-scoped local cache
      if (!isReadOnlyExternal || isUndeployedAction) {
        return {
          videosByStep: buildMapFromLocalAttachments(loadLocalFn(participationId)),
          accessDenied: false
        };
      }

      return {
        videosByStep: {},
        accessDenied: false,
        loadError: 'Gagal memuat daftar video pendukung dari penyimpanan. Silakan coba lagi.'
      };
    } catch {
      if (Object.keys(fallbackMap).length > 0) {
        return { videosByStep: fallbackMap, accessDenied: false };
      }
      if (!isReadOnlyExternal) {
        return {
          videosByStep: buildMapFromLocalAttachments(loadLocalFn(participationId)),
          accessDenied: false
        };
      }
      return {
        videosByStep: {},
        accessDenied: false,
        loadError: 'Koneksi ke penyimpanan video pendukung terganggu. Silakan coba lagi.'
      };
    }
  }

  // 3. Offline / Demo / Development Preview mode: merge authorized fallback rows with Circle-scoped cache
  const localVideos = buildMapFromLocalAttachments(loadLocalFn(participationId));
  return {
    videosByStep: {
      ...fallbackMap,
      ...localVideos
    },
    accessDenied: false
  };
}
