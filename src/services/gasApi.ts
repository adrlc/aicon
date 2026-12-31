// src/services/gasApi.ts
// Frontend client for AICON 2026 Google Apps Script Backend (Google Sheets + Google Drive).
// Uses Content-Type: text/plain;charset=utf-8 to avoid browser CORS preflight rejections on GAS Web Apps.

import type {
  CircleMember,
  CircleParticipation,
  CircleUser,
  Employee,
  OrganizationStructure,
  ProjectData
} from '../types/circle';
import type { RisalahWorkflowState } from '../types/risalahDomain';
import type { HcQccSettings } from '../types/hcSettings';
import {
  CACHE_KEYS,
  CACHE_TTL,
  getOrFetchCached,
  invalidateCache
} from './dataCache';

const GAS_URL_OVERRIDE_KEY = 'aicon_gas_api_url_override';

export interface GasResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}

export interface GasHealthResult {
  service: string;
  timestamp: string;
  spreadsheetName?: string;
  driveRootFolder?: string;
}

export interface GasWorkspaceResult {
  participation: CircleParticipation;
  leaderEmployee: Employee | null;
  facilitatorEmployee: Employee | null;
  members: { member: CircleMember; employee: Employee }[];
  project: ProjectData | null;
  versionsCount: number;
  files?: GasEvidenceFile[];
  reviews: Record<string, unknown>[];
  serverTimestamp?: string;
}

export interface GasEvidenceFile {
  evidenceId: string;
  fileId: string;
  driveFileId?: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  viewUrl: string;
  driveViewUrl?: string;
  uploadedAt: string;
  uploadedBy?: string;
  step?: number;
  label?: string;
}

export interface GasReviewRecord {
  recordId: string;
  recordType: 'FACILITATOR_REVIEW' | 'COMMITTEE_REVIEW' | string;
  sequence: number;
  participationId: string;
  versionId: string;
  decision: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  comment: string;
  timestamp: string;
}

export interface GasReviewerCircleItem {
  participation: CircleParticipation;
  leaderEmployee: Employee | null;
  facilitatorEmployee: Employee | null;
  members: { member: CircleMember; employee: Employee }[];
  files: GasEvidenceFile[];
  stepVideos?: GasStepVideoFile[];
  reviews: GasReviewRecord[];
  lokasi?: string;
  picUnit?: string;
  theme?: string;
  projectTitle?: string;
}

// Default Google Apps Script Web App URL (dipakai otomatis jika VITE_GAS_API_URL tidak diset, mis. di AI Studio)
export const DEFAULT_GAS_API_URL =
  'https://script.google.com/macros/s/AKfycbyOEr_cAicktZOXViD1hNSloanQzvYzMDPqYubb_Q-paPpFEgKuvrA8r-kM3X2Sp56R/exec';

/**
 * Returns the active Google Apps Script Web App URL from local override, env, or default fallback.
 */
export function getGasApiUrl(): string {
  try {
    const override = localStorage.getItem(GAS_URL_OVERRIDE_KEY);
    if (override && override.trim()) return override.trim();
  } catch {
    // Ignore storage access errors
  }
  const envUrl = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_GAS_API_URL;
  return (envUrl || DEFAULT_GAS_API_URL).trim();
}

export function setGasApiUrlOverride(url: string): void {
  try {
    const trimmed = url.trim();
    if (!trimmed) {
      localStorage.removeItem(GAS_URL_OVERRIDE_KEY);
    } else {
      localStorage.setItem(GAS_URL_OVERRIDE_KEY, trimmed);
    }
  } catch {
    // Ignore
  }
}

export function isGasBackendConfigured(): boolean {
  return Boolean(getGasApiUrl());
}

function getGasApiKey(): string {
  const envKey = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_GAS_API_KEY;
  return (envKey || '').trim();
}

async function callGasAction<T>(
  action: string,
  payload: Record<string, unknown> = {},
  options?: { timeoutMs?: number }
): Promise<GasResponse<T>> {
  const url = getGasApiUrl();
  if (!url) {
    return {
      ok: false,
      error: 'VITE_GAS_API_URL belum dikonfigurasi. Aplikasi berjalan dalam mode lokal/prototipe.'
    };
  }

  const timeoutMs =
    options?.timeoutMs && Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
      ? Math.round(options.timeoutMs)
      : 35000;
  const timeoutSec = Math.max(1, Math.round(timeoutMs / 1000));
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const apiKey = getGasApiKey();
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        // text/plain avoids CORS OPTIONS preflight which Google Apps Script Web Apps reject
        'Content-Type': 'text/plain;charset=utf-8'
      },
      redirect: 'follow',
      signal: controller.signal,
      body: JSON.stringify({
        action,
        ...(apiKey ? { apiKey } : {}),
        payload
      })
    });

    const text = await res.text();
    let parsed: GasResponse<T>;
    try {
      parsed = JSON.parse(text) as GasResponse<T>;
    } catch {
      return {
        ok: false,
        error: `Respon tidak valid dari Google Apps Script (HTTP ${res.status}). Pastikan Web App di-deploy dengan akses "Anyone".`
      };
    }
    return parsed;
  } catch (err) {
    const isAbortError =
      (err instanceof DOMException || err instanceof Error) && err.name === 'AbortError';
    if (isAbortError) {
      return {
        ok: false,
        error: `Koneksi ke Google Sheets/Drive melebihi batas waktu (${timeoutSec} detik). Silakan coba lagi.`
      };
    }
    return {
      ok: false,
      error: `Gagal terhubung ke Google Sheets/Drive backend: ${err instanceof Error ? err.message : String(err)}`
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

// ============================================================================
// Public API Methods
// ============================================================================

export async function checkGasHealth(): Promise<GasResponse<GasHealthResult>> {
  const res = await callGasAction<GasHealthResult>('health');
  // Kompatibel baik jika GAS mengembalikan { ok: true, data: {...} } maupun flat { ok: true, service, timestamp }
  if (res.ok && !res.data) {
    const raw = res as unknown as Record<string, unknown>;
    return {
      ok: true,
      data: {
        service: String(raw.service || 'AICON 2026 GAS Backend'),
        timestamp: String(raw.timestamp || new Date().toISOString()),
        spreadsheetName: raw.spreadsheetName ? String(raw.spreadsheetName) : undefined,
        driveRootFolder: raw.driveRootFolder ? String(raw.driveRootFolder) : undefined
      }
    };
  }
  return res;
}

export function gasLogin(params: {
  username: string;
  password: string;
  role?: string;
  program?: 'QCC' | 'QCP';
  committeeScope?: 'UNIT' | 'HC';
}): Promise<GasResponse<{ user: CircleUser }>> {
  return callGasAction<{ user: CircleUser }>('auth.login', params);
}

export function gasChangePassword(params: {
  userId: string;
  oldPassword: string;
  newPassword: string;
}): Promise<GasResponse<{ message: string }>> {
  return callGasAction<{ message: string }>('auth.changePassword', params);
}

const HEADER_NOISE_VALUES = new Set([
  '',
  '-',
  'DIVISI',
  'DIVISION',
  'SUB DIVISI',
  'SUB-DIVISI',
  'SUBDIVISI',
  'SUB DIVISION',
  'DEPARTEMEN',
  'DEPARTMENT',
  'DEPT',
  'NIP',
  'N I P',
  'NAMA',
  'NAMA LENGKAP',
  'NAMA KARYAWAN'
]);

function isHeaderNoise(val: string | undefined | null): boolean {
  return HEADER_NOISE_VALUES.has(String(val || '').trim().toUpperCase());
}

function sanitizeEmployees(list: Employee[]): Employee[] {
  return list.filter(
    (emp) => !isHeaderNoise(emp.namaLengkap) && !isHeaderNoise(emp.nip)
  );
}

function sanitizeOrganization(org: OrganizationStructure[]): OrganizationStructure[] {
  return org
    .filter((d) => !isHeaderNoise(d.divisi))
    .map((d) => ({
      ...d,
      subDivisiList: (d.subDivisiList || [])
        .filter((s) => !isHeaderNoise(s.subDivisi))
        .map((s) => ({
          ...s,
          departemenList: (s.departemenList || []).filter((dept) => !isHeaderNoise(dept))
        }))
        .filter((s) => s.departemenList.length > 0)
    }))
    .filter((d) => d.subDivisiList.length > 0);
}

export async function gasGetEmployees(params?: {
  departemen?: string;
  limit?: number;
  forceRefresh?: boolean;
}): Promise<GasResponse<{ source?: string; total?: number; employees: Employee[] }>> {
  const res = await callGasAction<{ source?: string; total?: number; employees: Employee[] }>(
    'master.getEmployees',
    params || {}
  );
  if (res.ok && res.data?.employees) {
    return {
      ...res,
      data: {
        ...res.data,
        employees: sanitizeEmployees(res.data.employees)
      }
    };
  }
  return res;
}

/**
 * Fetch-once cached loader for the full Personal Profile employee directory (TTL 15 min).
 * All department, search, and role filtering is performed 100% client-side on the cached list.
 */
export function getEmployeeDirectoryCached(options?: {
  forceRefresh?: boolean;
}): Promise<GasResponse<{ source?: string; total?: number; employees: Employee[] }>> {
  return getOrFetchCached(
    CACHE_KEYS.EMPLOYEES_DIRECTORY,
    () => gasGetEmployees({ limit: 0, forceRefresh: Boolean(options?.forceRefresh) }),
    {
      ttlMs: CACHE_TTL.EMPLOYEES,
      forceRefresh: Boolean(options?.forceRefresh),
      shouldCache: (res) => Boolean(res.ok && res.data && Array.isArray(res.data.employees) && res.data.employees.length > 0)
    }
  );
}

export async function gasSearchEmployees(params: {
  query: string;
  departemen?: string;
  limit?: number;
}): Promise<GasResponse<{ source?: string; totalMatched: number; employees: Employee[] }>> {
  const res = await callGasAction<{ source?: string; totalMatched: number; employees: Employee[] }>(
    'master.searchEmployees',
    params
  );
  if (res.ok && res.data?.employees) {
    const clean = sanitizeEmployees(res.data.employees);
    return {
      ...res,
      data: {
        ...res.data,
        totalMatched: clean.length,
        employees: clean
      }
    };
  }
  return res;
}

export function gasGetOrganization(options?: {
  forceRefresh?: boolean;
}): Promise<GasResponse<{ source?: string; organization: OrganizationStructure[] }>> {
  return getOrFetchCached(
    CACHE_KEYS.ORG_HIERARCHY,
    async () => {
      const res = await callGasAction<{ source?: string; organization: OrganizationStructure[] }>(
        'master.getOrganization',
        options?.forceRefresh ? { forceRefresh: true } : {}
      );
      if (res.ok && res.data?.organization) {
        return {
          ...res,
          data: {
            ...res.data,
            organization: sanitizeOrganization(res.data.organization)
          }
        };
      }
      return res;
    },
    {
      ttlMs: CACHE_TTL.EMPLOYEES,
      forceRefresh: Boolean(options?.forceRefresh),
      shouldCache: (res) =>
        Boolean(res.ok && res.data && Array.isArray(res.data.organization) && res.data.organization.length > 0)
    }
  );
}

export async function gasRegisterCircle(params: {
  circleName: string;
  periode?: 'Periode 1' | 'Periode 2' | string;
  username: string;
  password: string;
  divisi: string;
  subDivisi: string;
  departemen: string;
  leaderEmployeeId: string;
  facilitatorEmployeeId: string;
  email?: string;
  contactPhone?: string;
  facilitatorPhone?: string;
  classification?: string;
  memberEmployeeIds: string[];
}): Promise<GasResponse<{
  circleId: string;
  participationId: string;
  projectId: string;
  userId: string;
  username: string;
  facilitatorUsername?: string;
}>> {
  const res = await callGasAction<{
    circleId: string;
    participationId: string;
    projectId: string;
    userId: string;
    username: string;
    facilitatorUsername?: string;
  }>('circle.register', params);
  if (res.ok) {
    invalidateCache(CACHE_KEYS.DASHBOARD_CIRCLES_PREFIX);
  }
  return res;
}

export function gasGetWorkspace(
  targetId: string,
  options?: { forceRefresh?: boolean }
): Promise<GasResponse<GasWorkspaceResult>> {
  const cacheKey = `${CACHE_KEYS.CIRCLE_WORKSPACE_PREFIX}${String(targetId || '').trim()}`;
  return getOrFetchCached(
    cacheKey,
    () =>
      callGasAction<GasWorkspaceResult>('circle.getWorkspace', {
        participationId: targetId,
        circleId: targetId
      }),
    {
      ttlMs: CACHE_TTL.DASHBOARD,
      forceRefresh: Boolean(options?.forceRefresh),
      shouldCache: (res) => Boolean(res.ok && res.data)
    }
  );
}

export function gasUpdateProfile(params: {
  participationId: string;
  circleNameSnapshot: string;
  divisi: string;
  subDivisi: string;
  departemen: string;
  actorId?: string;
  actorName?: string;
}): Promise<GasResponse<{ updatedAt: string }>> {
  return callGasAction('circle.updateProfile', params);
}

/**
 * Compatibility persistence helper using the existing deployed `circle.updateProfile` action
 * sending ONLY `facilitatorEmployeeId` so no other Circle field, progress, or history is touched.
 */
export function gasUpdateCircleFacilitatorViaProfile(params: {
  participationId: string;
  facilitatorEmployeeId: string;
  actorId?: string;
  actorName?: string;
}): Promise<GasResponse<{ updatedAt: string }>> {
  return callGasAction('circle.updateProfile', params);
}

export function gasAddMember(params: {
  participationId: string;
  employeeId: string;
  addedBy?: string;
}): Promise<GasResponse<{ addedAt: string }>> {
  return callGasAction('circle.addMember', params);
}

export function gasRemoveMember(params: {
  participationId: string;
  employeeId: string;
  removedBy?: string;
}): Promise<GasResponse<{ removed: boolean }>> {
  return callGasAction('circle.removeMember', params);
}

export function gasLoadRisalah(
  participationId: string,
  projectId?: string | null
): Promise<GasResponse<{
  found: boolean;
  workflowState: RisalahWorkflowState | null;
  driveFileId?: string;
  driveFileUrl?: string;
  lastUpdated?: string;
}>> {
  return callGasAction('risalah.load', {
    participationId,
    projectId: projectId || 'new'
  });
}

export function gasSyncRisalahWorkflow(
  participationId: string,
  projectId: string | null | undefined,
  workflowState: RisalahWorkflowState
): Promise<GasResponse<{
  syncedAt: string;
  driveFileId: string;
  driveFileUrl: string;
  workflowStatus: string;
}>> {
  return callGasAction('risalah.syncWorkflow', {
    participationId,
    projectId: projectId || 'new',
    workflowState
  });
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Gagal membaca file lokal.'));
    reader.readAsDataURL(file);
  });
}

export async function gasUploadEvidence(params: {
  participationId: string;
  step: number;
  label?: string;
  file: File;
  uploadedBy?: string;
}): Promise<GasResponse<GasEvidenceFile>> {
  if (params.file.size > 10 * 1024 * 1024) {
    return {
      ok: false,
      error: 'Ukuran file maksimal 10 MB untuk upload ke Google Drive.'
    };
  }
  const base64Data = await fileToBase64(params.file);
  return callGasAction<GasEvidenceFile>(
    'drive.uploadEvidence',
    {
      participationId: params.participationId,
      step: params.step,
      label: params.label || `Step ${params.step} Evidence`,
      fileName: params.file.name,
      mimeType: params.file.type || 'application/octet-stream',
      base64Data,
      uploadedBy: params.uploadedBy || 'circle'
    },
    { timeoutMs: 60000 }
  );
}

export function gasListEvidence(
  participationId: string
): Promise<GasResponse<{ files: GasEvidenceFile[] }>> {
  return callGasAction('drive.listEvidence', { participationId });
}

export interface GasStepVideoFile extends GasEvidenceFile {
  step: number;
  description?: string;
}

export interface StepVideoActorContext {
  actorRole?: 'CIRCLE' | 'FACILITATOR' | 'DEPT_HEAD' | 'COMMITTEE';
  actorEmployeeId?: string;
  actorParticipationId?: string;
  actorCircleId?: string;
  actorPicUnit?: string;
  actorCommitteeScope?: 'UNIT' | 'HC';
}

const DIRECT_VIDEO_UPLOAD_THRESHOLD = 20 * 1024 * 1024; // 20 MB

/**
 * Mengunggah video pendukung Step ke Google Drive (Evidence/<participationId>/Video/).
 * - <= 20 MB: upload langsung melalui Apps Script (base64).
 * - > 20 MB: membuat Resumable Upload Session Google Drive v3 lewat Apps Script,
 *   lalu streaming binary langsung dari browser ke Google Drive 5 TB tanpa batas payload GAS.
 */
export async function gasUploadStepVideo(params: {
  participationId: string;
  step: number;
  file: File;
  uploadedBy?: string;
  actorRole?: 'CIRCLE';
  actorEmployeeId?: string;
  actorParticipationId?: string;
  actorCircleId?: string;
  onProgress?: (pct: number) => void;
}): Promise<GasResponse<GasStepVideoFile>> {
  const mimeType = params.file.type || 'video/mp4';
  const actorPayload = {
    actorRole: params.actorRole || 'CIRCLE',
    ...(params.actorEmployeeId ? { actorEmployeeId: params.actorEmployeeId } : {}),
    ...(params.actorParticipationId ? { actorParticipationId: params.actorParticipationId } : {}),
    ...(params.actorCircleId ? { actorCircleId: params.actorCircleId } : {})
  };

  if (params.file.size <= DIRECT_VIDEO_UPLOAD_THRESHOLD) {
    params.onProgress?.(25);
    const base64Data = await fileToBase64(params.file);
    params.onProgress?.(60);
    const res = await callGasAction<GasStepVideoFile>(
      'drive.uploadVideo',
      {
        participationId: params.participationId,
        step: params.step,
        fileName: params.file.name,
        mimeType,
        base64Data,
        uploadedBy: params.uploadedBy || 'circle',
        ...actorPayload
      },
      { timeoutMs: 60000 }
    );
    params.onProgress?.(100);
    return res;
  }

  // Video besar (> 20 MB): gunakan Resumable Upload langsung ke Google Drive 5 TB
  const initRes = await callGasAction<{
    uploadUrl: string;
    safeName: string;
    folderId: string;
  }>('drive.initResumableVideoUpload', {
    participationId: params.participationId,
    step: params.step,
    fileName: params.file.name,
    mimeType,
    fileSize: params.file.size,
    origin: typeof window !== 'undefined' ? window.location.origin : '',
    ...actorPayload
  });

  if (!initRes.ok || !initRes.data?.uploadUrl) {
    return {
      ok: false,
      error: initRes.error || 'Gagal memulai sesi unggah video besar ke Google Drive.'
    };
  }

  const uploadedDriveFile = await new Promise<{ ok: boolean; fileId?: string; error?: string }>(
    resolve => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', initRes.data!.uploadUrl, true);
      xhr.setRequestHeader('Content-Type', mimeType);

      xhr.upload.onprogress = evt => {
        if (evt.lengthComputable && evt.total > 0) {
          params.onProgress?.(Math.min(95, Math.round((evt.loaded / evt.total) * 100)));
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const json = JSON.parse(xhr.responseText || '{}') as { id?: string };
            if (json.id) {
              resolve({ ok: true, fileId: json.id });
              return;
            }
          } catch {
            // Fall through
          }
          resolve({ ok: false, error: 'Respons Google Drive tidak memuat File ID.' });
          return;
        }
        resolve({
          ok: false,
          error: `Unggah langsung ke Google Drive gagal (HTTP ${xhr.status}).`
        });
      };

      xhr.onerror = () => {
        resolve({
          ok: false,
          error: 'Koneksi terputus saat mengunggah video besar ke Google Drive.'
        });
      };

      xhr.send(params.file);
    }
  );

  if (!uploadedDriveFile.ok || !uploadedDriveFile.fileId) {
    return { ok: false, error: uploadedDriveFile.error || 'Unggah video gagal.' };
  }

  const finRes = await callGasAction<GasStepVideoFile>('drive.finalizeResumableVideoUpload', {
    participationId: params.participationId,
    step: params.step,
    fileId: uploadedDriveFile.fileId,
    mimeType,
    uploadedBy: params.uploadedBy || 'circle',
    ...actorPayload
  });
  params.onProgress?.(100);
  return finRes;
}

export function gasListStepVideos(
  participationId: string,
  actor?: StepVideoActorContext
): Promise<GasResponse<{ videos: GasStepVideoFile[] }>> {
  return callGasAction('drive.listStepVideos', {
    participationId,
    ...(actor?.actorRole ? { actorRole: actor.actorRole } : {}),
    ...(actor?.actorEmployeeId ? { actorEmployeeId: actor.actorEmployeeId } : {}),
    ...(actor?.actorParticipationId ? { actorParticipationId: actor.actorParticipationId } : {}),
    ...(actor?.actorCircleId ? { actorCircleId: actor.actorCircleId } : {}),
    ...(actor?.actorPicUnit ? { actorPicUnit: actor.actorPicUnit } : {}),
    ...(actor?.actorCommitteeScope ? { actorCommitteeScope: actor.actorCommitteeScope } : {})
  });
}

export function gasDeleteStepVideo(params: {
  participationId: string;
  step: number;
  actorId?: string;
  actorName?: string;
  actorRole?: 'CIRCLE' | 'FACILITATOR';
  actorEmployeeId?: string;
  actorParticipationId?: string;
  actorCircleId?: string;
}): Promise<GasResponse<{ deletedCount: number; deletedIds: string[] }>> {
  return callGasAction('drive.deleteStepVideo', params);
}

/**
 * Deduplicates reviewer/committee Circle records by `participationId`.
 * When duplicate rows exist in Google Sheets for the same `participationId`,
 * retains the richer / most recently updated entry while preserving original order.
 */
export function deduplicateReviewerCircles(
  circles: GasReviewerCircleItem[]
): GasReviewerCircleItem[] {
  if (!Array.isArray(circles) || circles.length <= 1) {
    return Array.isArray(circles) ? circles : [];
  }

  const getScore = (item: GasReviewerCircleItem): number =>
    (item.files?.length || 0) * 100 +
    (item.reviews?.length || 0) * 20 +
    (item.members?.length || 0) * 5 +
    (item.participation?.circleNameSnapshot ? 1 : 0);

  const getUpdatedMs = (item: GasReviewerCircleItem): number => {
    const raw = item.participation?.updatedAt || item.participation?.createdAt || '';
    const ms = Date.parse(String(raw));
    return Number.isNaN(ms) ? 0 : ms;
  };

  const result: GasReviewerCircleItem[] = [];
  const indexByPid = new Map<string, number>();

  for (let i = 0; i < circles.length; i += 1) {
    const item = circles[i];
    if (!item || !item.participation) continue;

    const rawPid = String(item.participation.participationId || '').trim();
    const pidKey = rawPid || `__missing_pid_${item.participation.circleId || i}_${i}`;
    const existingIdx = indexByPid.get(pidKey);

    if (existingIdx === undefined) {
      indexByPid.set(pidKey, result.length);
      result.push(item);
      continue;
    }

    const existing = result[existingIdx];
    const incomingScore = getScore(item);
    const existingScore = getScore(existing);
    if (
      incomingScore > existingScore ||
      (incomingScore === existingScore && getUpdatedMs(item) > getUpdatedMs(existing))
    ) {
      result[existingIdx] = item;
    }
  }

  return result;
}

export async function gasGetReviewerCircles(params: {
  employeeId: string;
  role: 'FACILITATOR' | 'COMMITTEE';
  forceRefresh?: boolean;
}): Promise<
  GasResponse<{
    role: string;
    employeeId: string;
    assignedPicUnit?: string;
    circles: GasReviewerCircleItem[];
  }>
> {
  const cacheKey = `${CACHE_KEYS.DASHBOARD_CIRCLES_PREFIX}${params.role}_${String(
    params.employeeId || 'ALL'
  ).trim()}`;
  return getOrFetchCached(
    cacheKey,
    async () => {
      const res = await callGasAction<{
        role: string;
        employeeId: string;
        assignedPicUnit?: string;
        circles: GasReviewerCircleItem[];
      }>('reviewer.getCircles', {
        employeeId: params.employeeId,
        role: params.role
      });

      if (res.ok && res.data) {
        return {
          ...res,
          data: {
            ...res.data,
            circles: Array.isArray(res.data.circles)
              ? deduplicateReviewerCircles(res.data.circles)
              : []
          }
        };
      }

      return res;
    },
    {
      ttlMs: CACHE_TTL.DASHBOARD,
      forceRefresh: Boolean(params.forceRefresh),
      shouldCache: (res) => Boolean(res.ok && res.data)
    }
  );
}

export async function gasSubmitReviewerDecision(params: {
  participationId: string;
  role: 'FACILITATOR' | 'COMMITTEE';
  decision: 'LULUS_REVIEW' | 'PERLU_REVISI' | 'APPROVED';
  comment: string;
  actorId: string;
  actorName: string;
  stepLabel?: string;
}): Promise<GasResponse<{ record: GasReviewRecord; cascadedRecords?: GasReviewRecord[] }>> {
  const res = await callGasAction<{ record: GasReviewRecord; cascadedRecords?: GasReviewRecord[] }>(
    'reviewer.submitDecision',
    params
  );
  if (res.ok) {
    invalidateCache(CACHE_KEYS.DASHBOARD_CIRCLES_PREFIX);
    invalidateCache(`${CACHE_KEYS.CIRCLE_WORKSPACE_PREFIX}${params.participationId}`);
  }
  return res;
}

export function gasGetCommitteeSettings(): Promise<
  GasResponse<{ settings: Partial<HcQccSettings> | null }>
> {
  return callGasAction<{ settings: Partial<HcQccSettings> | null }>('committee.getSettings');
}

export function gasSaveCommitteeSettings(params: {
  settings: HcQccSettings;
  actorName?: string;
}): Promise<GasResponse<{ savedAt: string }>> {
  return callGasAction<{ savedAt: string }>('committee.saveSettings', params);
}

// ============================================================================
// WhatsApp Gateway APIs (Fonnte / Wablas / Custom Webhook + Weekly Trigger)
// ============================================================================

export type WaGatewayProvider = 'meta_cloud' | 'fonnte' | 'wablas' | 'webhook';
export type MetaWaMessageMode = 'template' | 'text';

export interface GasWaGatewayStatus {
  configured: boolean;
  isWaGatewayEnabled?: boolean;
  schedule?: string;
  provider: WaGatewayProvider;
  url: string;
  hasToken: boolean;
  maskedToken: string;
  triggerActive: boolean;
  triggerAuthRequired?: boolean;
  sendHourWib?: number;
  metaPhoneNumberId?: string;
  metaApiVersion?: string;
  metaMessageMode?: MetaWaMessageMode;
  metaTemplateName?: string;
  metaTemplateLang?: string;
  warning?: string;
}

export interface GasWaSendDirectResult {
  sent: boolean;
  phone: string;
  provider?: string;
  detail?: string;
  via?: string;
}

export interface GasWaDigestResult {
  sentCount: number;
  skippedCount: number;
  skippedNoPhoneCount?: number;
  date: string;
  details?: Array<{ unit: string; phone: string; ok: boolean; error?: string }>;
}

export function gasGetWaGatewayStatus(): Promise<GasResponse<GasWaGatewayStatus>> {
  return callGasAction<GasWaGatewayStatus>('wa.getGatewayStatus');
}

export function gasSaveWaGatewayConfig(params: {
  provider: WaGatewayProvider;
  url: string;
  token?: string;
  clearToken?: boolean;
  isWaGatewayEnabled?: boolean;
  enableWeeklyTrigger?: boolean;
  schedule?: 'monthly_day_1_0800';
  sendHourWib?: number;
  metaPhoneNumberId?: string;
  metaApiVersion?: string;
  metaMessageMode?: MetaWaMessageMode;
  metaTemplateName?: string;
  metaTemplateLang?: string;
  actorName?: string;
}): Promise<GasResponse<GasWaGatewayStatus>> {
  return callGasAction<GasWaGatewayStatus>('wa.saveGatewayConfig', params);
}

export function gasSendWaDirect(params: {
  phone: string;
  message: string;
  unit?: string;
  picName?: string;
  actorName?: string;
  metaMessageMode?: MetaWaMessageMode;
  metaTemplateName?: string;
  metaTemplateLang?: string;
  templateParams?: string[];
}): Promise<GasResponse<GasWaSendDirectResult>> {
  return callGasAction<GasWaSendDirectResult>('wa.sendDirect', params);
}

export function gasSendWeeklyWaDigestNow(params?: {
  unit?: string;
  actorName?: string;
}): Promise<GasResponse<GasWaDigestResult>> {
  return callGasAction<GasWaDigestResult>('wa.sendWeeklyDigestNow', params || {});
}

export async function sendWaViaLocalProxy(params: {
  provider: WaGatewayProvider;
  url: string;
  token: string;
  phone: string;
  message: string;
  metaPhoneNumberId?: string;
  metaApiVersion?: string;
  metaMessageMode?: MetaWaMessageMode;
  metaTemplateName?: string;
  metaTemplateLang?: string;
  templateParams?: string[];
}): Promise<GasResponse<GasWaSendDirectResult>> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch('/api/wa/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify(params)
    });
    const text = await res.text();
    let parsed: GasResponse<GasWaSendDirectResult>;
    try {
      parsed = JSON.parse(text) as GasResponse<GasWaSendDirectResult>;
    } catch {
      return {
        ok: false,
        error: `Proxy lokal tidak mengembalikan JSON valid (HTTP ${res.status}). Pastikan dev server berjalan dengan npm run dev.`
      };
    }
    return parsed;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return {
        ok: false,
        error: 'Koneksi ke WA Gateway via proxy lokal melebihi batas waktu (20 detik).'
      };
    }
    return {
      ok: false,
      error: `Gagal menghubungi proxy lokal /api/wa/send: ${err instanceof Error ? err.message : String(err)}`
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

// ============================================================================
// Risalah Full Version Snapshots & Evidence Content (Additive Endpoints)
// ============================================================================

export interface GasFullVersionPayload {
  fullVersionId: string;
  participationId: string;
  circleId: string;
  circleName: string;
  majorVersion: number;
  minorVersion: number;
  versionTag: string;
  createdAt: string;
  createdBy: string;
  triggeringStep: number;
  triggeringStepTitle: string;
  triggeringStepVersionNumber: number;
  triggeringStepVersionTag: string;
  triggeringEvidenceId: string;
  triggeringFileName: string;
  uploadedStepsCount: number;
  missingStepsCount: number;
  isComplete: boolean;
  stepsJson: string;
  compilationStatus: string;
  compiledFormat: string;
  compiledFileId?: string;
  compiledFileName?: string;
  compiledViewUrl?: string;
  compiledAt?: string;
  compiledPageCount?: number;
  compilationError?: string;
  compilationNote?: string;
}

export interface GasActorContext {
  actorRole?: 'CIRCLE' | 'FACILITATOR' | 'DEPT_HEAD' | 'COMMITTEE';
  actorEmployeeId?: string;
  actorPicUnit?: string;
  actorCommitteeScope?: 'UNIT' | 'HC';
}

export function gasListFullVersions(
  participationId: string,
  actor?: GasActorContext
): Promise<GasResponse<{ versions: GasFullVersionPayload[] }>> {
  return callGasAction<{ versions: GasFullVersionPayload[] }>('risalah.listFullVersions', {
    participationId,
    ...(actor?.actorRole ? { actorRole: actor.actorRole } : {}),
    ...(actor?.actorEmployeeId ? { actorEmployeeId: actor.actorEmployeeId } : {}),
    ...(actor?.actorPicUnit ? { actorPicUnit: actor.actorPicUnit } : {}),
    ...(actor?.actorCommitteeScope ? { actorCommitteeScope: actor.actorCommitteeScope } : {})
  });
}

export function gasCreateFullVersion(
  snapshot: GasFullVersionPayload
): Promise<GasResponse<{ version: GasFullVersionPayload; created: boolean }>> {
  return callGasAction<{ version: GasFullVersionPayload; created: boolean }>(
    'risalah.createFullVersion',
    { ...snapshot }
  );
}

export function gasUpdateFullVersionCompilation(params: {
  participationId: string;
  fullVersionId: string;
  compilationStatus: string;
  compiledFormat: string;
  compiledFileName?: string;
  compiledAt?: string;
  compiledPageCount?: number | null;
  compilationError?: string;
  compilationNote?: string;
}): Promise<GasResponse<{ updated: boolean }>> {
  return callGasAction<{ updated: boolean }>('risalah.updateFullVersionCompilation', params);
}

export function gasGetEvidenceContent(params: {
  participationId: string;
  driveFileId: string;
  evidenceId?: string;
  viewUrl?: string;
  exportPdf?: boolean;
  actorRole?: 'CIRCLE' | 'FACILITATOR' | 'DEPT_HEAD' | 'COMMITTEE';
  actorEmployeeId?: string;
  timeoutMs?: number;
}): Promise<
  GasResponse<{
    accessStatus?: string;
    httpStatus?: number;
    driveFileId: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    base64Data: string;
    convertedToPdf?: boolean;
  }>
> {
  const { timeoutMs, ...requestPayload } = params;
  return callGasAction('drive.getEvidenceContent', requestPayload, {
    timeoutMs: timeoutMs ?? 45000
  });
}

export function gasValidateEvidenceAccess(params: {
  participationId: string;
  items: Array<{
    step: number;
    evidenceId?: string | null;
    driveFileId?: string;
    viewUrl?: string;
  }>;
}): Promise<
  GasResponse<{
    results: Array<{
      step: number;
      driveFileId: string;
      ok: boolean;
      status: string;
      mimeType?: string;
      sizeBytes?: number;
      reason: string;
    }>;
  }>
> {
  return callGasAction('drive.validateEvidenceAccess', params);
}

// ============================================================================
// Facilitator Reassignment APIs (Progress-Preserving Ownership Transfer)
// ============================================================================

export interface GasFacilitatorCandidate {
  userId: string;
  employeeId: string;
  nip: string;
  namaLengkap: string;
  namaPanggilan: string;
  jabatan: string;
  levelJabatan?: string;
  divisi: string;
  subDivisi: string;
  departemen: string;
  email?: string;
  isActive: boolean;
  conventionId: string;
  activeCirclesCount: number;
  maxCapacity: number;
  isAtCapacity: boolean;
}

export interface GasFacilitatorReassignmentRecord {
  reassignmentId: string;
  participationId: string;
  circleId: string;
  circleName: string;
  conventionId: string;
  previousFacilitatorId: string;
  previousFacilitatorName: string;
  newFacilitatorId: string;
  newFacilitatorName: string;
  changedBy: string;
  changedByName: string;
  changedAt: string;
  reassignmentStatus: 'COMPLETED' | 'FAILED' | string;
  reason?: string;
}

export interface GasReassignFacilitatorResponse extends GasFacilitatorReassignmentRecord {
  newFacilitatorEmployee: Employee;
}

export function gasListFacilitatorCandidates(params: {
  participationId: string;
  conventionId?: string;
}): Promise<
  GasResponse<{
    participationId: string;
    conventionId: string;
    maxCapacity: number;
    candidates: GasFacilitatorCandidate[];
    history: GasFacilitatorReassignmentRecord[];
  }>
> {
  return callGasAction('facilitator.listCandidates', params);
}

export function gasReassignFacilitator(params: {
  participationId: string;
  newFacilitatorEmployeeId: string;
  expectedCurrentFacilitatorId?: string;
  actorRole: 'CIRCLE' | 'CIRCLE_LEADER';
  actorUserId: string;
  actorEmployeeId?: string;
  actorName: string;
  reason?: string;
}): Promise<GasResponse<GasReassignFacilitatorResponse>> {
  return callGasAction<GasReassignFacilitatorResponse>('circle.reassignFacilitator', params);
}



