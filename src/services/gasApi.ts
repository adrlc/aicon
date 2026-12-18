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
  reviews: GasReviewRecord[];
  lokasi?: string;
  picUnit?: string;
  theme?: string;
  projectTitle?: string;
}

/**
 * Returns the active Google Apps Script Web App URL from env or local override.
 */
export function getGasApiUrl(): string {
  try {
    const override = localStorage.getItem(GAS_URL_OVERRIDE_KEY);
    if (override && override.trim()) return override.trim();
  } catch {
    // Ignore storage access errors
  }
  const envUrl = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_GAS_API_URL;
  return (envUrl || '').trim();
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

async function callGasAction<T>(action: string, payload: Record<string, unknown> = {}): Promise<GasResponse<T>> {
  const url = getGasApiUrl();
  if (!url) {
    return {
      ok: false,
      error: 'VITE_GAS_API_URL belum dikonfigurasi. Aplikasi berjalan dalam mode lokal/prototipe.'
    };
  }

  try {
    const apiKey = getGasApiKey();
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        // text/plain avoids CORS OPTIONS preflight which Google Apps Script Web Apps reject
        'Content-Type': 'text/plain;charset=utf-8'
      },
      redirect: 'follow',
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
    return {
      ok: false,
      error: `Gagal terhubung ke Google Sheets/Drive backend: ${err instanceof Error ? err.message : String(err)}`
    };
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

export async function gasGetOrganization(): Promise<
  GasResponse<{ source?: string; organization: OrganizationStructure[] }>
> {
  const res = await callGasAction<{ source?: string; organization: OrganizationStructure[] }>(
    'master.getOrganization'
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
}

export function gasRegisterCircle(params: {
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
  classification?: string;
  memberEmployeeIds: string[];
}): Promise<GasResponse<{
  circleId: string;
  participationId: string;
  projectId: string;
  userId: string;
  username: string;
}>> {
  return callGasAction('circle.register', params);
}

export function gasGetWorkspace(targetId: string): Promise<GasResponse<GasWorkspaceResult>> {
  return callGasAction<GasWorkspaceResult>('circle.getWorkspace', {
    participationId: targetId,
    circleId: targetId
  });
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
  return callGasAction<GasEvidenceFile>('drive.uploadEvidence', {
    participationId: params.participationId,
    step: params.step,
    label: params.label || `Step ${params.step} Evidence`,
    fileName: params.file.name,
    mimeType: params.file.type || 'application/octet-stream',
    base64Data,
    uploadedBy: params.uploadedBy || 'circle'
  });
}

export function gasListEvidence(
  participationId: string
): Promise<GasResponse<{ files: GasEvidenceFile[] }>> {
  return callGasAction('drive.listEvidence', { participationId });
}

export function gasGetReviewerCircles(params: {
  employeeId: string;
  role: 'FACILITATOR' | 'COMMITTEE';
}): Promise<
  GasResponse<{
    role: string;
    employeeId: string;
    assignedPicUnit?: string;
    circles: GasReviewerCircleItem[];
  }>
> {
  return callGasAction('reviewer.getCircles', params);
}

export function gasSubmitReviewerDecision(params: {
  participationId: string;
  role: 'FACILITATOR' | 'COMMITTEE';
  decision: 'LULUS_REVIEW' | 'PERLU_REVISI' | 'APPROVED';
  comment: string;
  actorId: string;
  actorName: string;
  stepLabel?: string;
}): Promise<GasResponse<{ record: GasReviewRecord; cascadedRecords?: GasReviewRecord[] }>> {
  return callGasAction('reviewer.submitDecision', params);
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

