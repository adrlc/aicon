// src/services/facilitatorReassignmentService.ts
// Progress-Preserving Facilitator Reassignment Service for AICON 2027.
// Core Principles:
// 1. CHANGE THE FACILITATOR, NOT THE CIRCLE. Never resets Circle ID, Participation ID,
//    Members, Risalah 8-Step evidence, historical review decisions, or Risalah Full Version snapshots.
// 2. SINGLE SOURCE OF TRUTH: Reads employee master data directly from the existing connected
//    Master Data Spreadsheet ("Personal Profile") via existing action `master.getEmployees`
//    with in-memory caching to avoid redundant spreadsheet reads during search.
// 3. ROLE ELIGIBILITY & ORGANIZATIONAL MATCHING: Enforces BOTH mandatory criteria
//    simultaneously (logical AND):
//    - Minimum organizational level: Sub Seksi (Sub Seksi, Seksi, Departemen, Sub Divisi,
//      Divisi, Direksi / higher) based on Master Data level attribute (Pangkat / Level Jabatan).
//    - Exact department match: candidate's Departemen MUST match the active Circle's Departemen.
//    Excludes current Facilitator, Circle Leader, and active Circle Members.

import type { CircleParticipation, CircleUser, Employee } from '../types/circle';
import {
  gasGetEmployees,
  gasGetWorkspace,
  gasReassignFacilitator,
  gasUpdateCircleFacilitatorViaProfile,
  isGasBackendConfigured,
  type GasFacilitatorCandidate,
  type GasFacilitatorReassignmentRecord,
  type GasReassignFacilitatorResponse
} from './gasApi';
import { EMPLOYEE_MASTER } from './circleService';
import { emitStatusSyncEvent } from './realtimeStatusSync';

const LOCAL_FACILITATOR_ASSIGNMENT_PREFIX = 'aicon:facilitator-assignment:v1:';
const LOCAL_FACILITATOR_HISTORY_PREFIX = 'aicon:facilitator-history:v1:';

// In-memory cache for Master Data Spreadsheet ("Personal Profile") so search filtering is instant
// and never hits the spreadsheet repeatedly on every keystroke.
const MASTER_EMPLOYEES_CACHE_TTL_MS = 5 * 60 * 1000;
const MASTER_EMPLOYEES_FETCH_LIMIT = 10000;

interface MasterEmployeesCacheEntry {
  fetchedAt: number;
  source: string;
  employees: Employee[];
}

let masterEmployeesCache: MasterEmployeesCacheEntry | null = null;

export function clearMasterEmployeesCache(): void {
  masterEmployeesCache = null;
}

export function normalizeFacilitatorEmpKey(rawId?: string | null): string {
  const s = String(rawId || '').trim();
  if (!s) return '';
  const stripped = s.replace(/^EMP-/i, '').trim();
  if (/^\d+$/.test(stripped)) {
    return stripped.replace(/^0+/, '') || '0';
  }
  return stripped.toLowerCase();
}

export interface LocalFacilitatorOverride {
  participationId: string;
  facilitatorEmployeeId: string;
  facilitatorEmployee: Employee;
  updatedAt: string;
}

export function readLocalFacilitatorOverride(
  participationId: string
): LocalFacilitatorOverride | null {
  if (typeof window === 'undefined' || !participationId) return null;
  try {
    const raw = localStorage.getItem(
      `${LOCAL_FACILITATOR_ASSIGNMENT_PREFIX}${participationId}`
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalFacilitatorOverride;
    return parsed && parsed.facilitatorEmployeeId ? parsed : null;
  } catch {
    return null;
  }
}

export function readLocalFacilitatorHistory(
  participationId: string
): GasFacilitatorReassignmentRecord[] {
  if (typeof window === 'undefined' || !participationId) return [];
  try {
    const raw = localStorage.getItem(
      `${LOCAL_FACILITATOR_HISTORY_PREFIX}${participationId}`
    );
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as GasFacilitatorReassignmentRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalFacilitatorOverride(override: LocalFacilitatorOverride): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(
    `${LOCAL_FACILITATOR_ASSIGNMENT_PREFIX}${override.participationId}`,
    JSON.stringify(override)
  );
}

function appendLocalFacilitatorHistory(
  participationId: string,
  record: GasFacilitatorReassignmentRecord
): GasFacilitatorReassignmentRecord[] {
  const existing = readLocalFacilitatorHistory(participationId);
  const next = [record, ...existing];
  if (typeof window !== 'undefined') {
    localStorage.setItem(
      `${LOCAL_FACILITATOR_HISTORY_PREFIX}${participationId}`,
      JSON.stringify(next)
    );
  }
  return next;
}

/**
 * Checks whether the current user is authorized to perform Facilitator reassignment
 * on the given Circle participation.
 */
export function canUserReassignFacilitator(
  user: CircleUser | null | undefined,
  participation: CircleParticipation | null | undefined,
  isLocked: boolean
): boolean {
  if (!user || !participation || isLocked) return false;
  const role = String(user.role || '').toUpperCase();
  if (role !== 'CIRCLE') return false;

  const samePid =
    Boolean(user.participationId) &&
    String(user.participationId).trim() === String(participation.participationId).trim();
  const sameCid =
    Boolean(user.circleId) &&
    String(user.circleId).trim().toUpperCase() === String(participation.circleId).trim().toUpperCase();
  const sameLeader =
    Boolean(user.leaderEmployeeId) &&
    normalizeFacilitatorEmpKey(user.leaderEmployeeId) ===
      normalizeFacilitatorEmpKey(participation.leaderEmployeeId);

  return samePid || sameCid || sameLeader;
}

export const MIN_FACILITATOR_LEVEL_RANK = 2; // Sub Seksi

/**
 * Normalizes a department name into a canonical comparison key
 * (trimmed, collapsed internal whitespace, case-insensitive).
 * Used strictly for exact department equality — never substring matching.
 */
export function normalizeDepartmentKey(departemen?: string | null): string {
  return String(departemen || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

/**
 * Checks whether an employee's department strictly matches the active Circle's department.
 * Same Divisi or Sub Divisi alone is NOT sufficient.
 */
export function isSameDepartmentAsCircle(
  empDepartemen?: string | null,
  circleDepartemen?: string | null
): boolean {
  const empKey = normalizeDepartmentKey(empDepartemen);
  const circleKey = normalizeDepartmentKey(circleDepartemen);
  if (!empKey || !circleKey) return false;
  return empKey === circleKey;
}

/**
 * Maps the Master Data organizational level attribute (`levelJabatan`, sourced from
 * `Pangkat` / `Level Jabatan` in Personal Profile) to a strict hierarchical rank.
 * NEVER infers rank from job title (`jabatan`) text.
 *
 * Hierarchy:
 * - 0: Unclassified / Operator / Helper / Pelaksana / Non-Staff (Ineligible)
 * - 1: Staff / Staf / Admin / Teknisi / Inspector (Ineligible — below Sub Seksi)
 * - 2: Sub Seksi (Minimum Eligible Level)
 * - 3: Seksi / Supervisor / Assistant Manager (Eligible)
 * - 4: Departemen / Manager (Eligible)
 * - 5: Sub Divisi (Eligible)
 * - 6: Divisi / General Manager / VP (Eligible)
 * - 7: Direksi / Director / Executive (Eligible)
 */
export function getOrganizationalLevelRank(levelJabatan?: string | null): number {
  const normalized = String(levelJabatan || '')
    .trim()
    .replace(/[-_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .toUpperCase();

  if (!normalized || normalized === '-' || normalized === 'TIDAK DIKETAHUI') {
    return 0;
  }

  // Strictly ineligible levels below Sub Seksi
  if (
    normalized === 'OPERATOR' ||
    normalized === 'HELPER' ||
    normalized === 'PELAKSANA' ||
    normalized === 'MAGANG' ||
    normalized === 'TRAINEE' ||
    normalized === 'OUTSOURCE' ||
    normalized === 'NON STAFF' ||
    normalized === 'NON STAF'
  ) {
    return 0;
  }

  if (
    normalized === 'STAFF' ||
    normalized === 'STAF' ||
    normalized === 'ADMIN' ||
    normalized === 'ADMINISTRASI' ||
    normalized === 'CLERK' ||
    normalized === 'TECHNICIAN' ||
    normalized === 'TEKNISI' ||
    normalized === 'INSPECTOR' ||
    normalized === 'ANALYST' ||
    normalized === 'OFFICER' ||
    /\b(OPERATOR|HELPER|PELAKSANA|MAGANG|TRAINEE|STAFF|STAF)\b/.test(normalized)
  ) {
    return /\b(OPERATOR|HELPER|PELAKSANA|MAGANG|TRAINEE)\b/.test(normalized) ? 0 : 1;
  }

  // Rank 7: Direksi / Executive / BOD
  if (
    /\b(DIREKSI|DIREKTUR|DIRECTOR|BOD|CEO|COO|CFO|CTO|PRESIDEN DIREKTUR|EXECUTIVE)\b/.test(
      normalized
    )
  ) {
    return 7;
  }

  // Rank 5: Sub Divisi (must be evaluated BEFORE Divisi)
  if (/\b(SUB DIVISI|SUBDIVISI|SUB DIVISION|SUB DIV|DEPUTY DIVISION)\b/.test(normalized)) {
    return 5;
  }

  // Rank 6: Divisi / General Manager / VP (must be evaluated BEFORE Manager)
  if (/\b(DIVISI|DIVISION|KADIV|GENERAL MANAGER|GM|VICE PRESIDENT|VP)\b/.test(normalized)) {
    return 6;
  }

  // Rank 3: Assistant Manager (must be evaluated BEFORE Manager / Departemen)
  if (/\b(ASSISTANT MANAGER|ASST MANAGER|AST MANAGER|ASMAN)\b/.test(normalized)) {
    return 3;
  }

  // Rank 4: Departemen / Manager
  if (/\b(DEPARTEMEN|DEPARTMENT|DEPT|KADEP|MANAGER|MGR)\b/.test(normalized)) {
    return 4;
  }

  // Rank 2: Sub Seksi (must be evaluated BEFORE Seksi)
  if (/\b(SUB SEKSI|SUBSEKSI|SUB SECTION|SUBSECTION|REGU|FOREMAN|LEADER)\b/.test(normalized)) {
    return 2;
  }

  // Rank 3: Seksi / Section / Supervisor / Superintendent
  if (/\b(SEKSI|SECTION|KASI|SUPERVISOR|SPV|SUPERINTENDENT)\b/.test(normalized)) {
    return 3;
  }

  // Unknown / unclassified levels default to ineligible for strict enforcement
  return 0;
}

export function meetsMinimumFacilitatorLevel(levelJabatan?: string | null): boolean {
  return getOrganizationalLevelRank(levelJabatan) >= MIN_FACILITATOR_LEVEL_RANK;
}

export interface FacilitatorEligibilityEvaluation {
  eligible: boolean;
  meetsLevel: boolean;
  matchesDepartment: boolean;
  error?: string;
}

/**
 * Evaluates whether an employee from Master Data Spreadsheet ("Personal Profile")
 * satisfies BOTH mandatory AICON 2027 Facilitator eligibility criteria (strict logical AND):
 * A. Minimum organizational level: Sub Seksi (Sub Seksi, Seksi, Departemen, or higher).
 * B. Exact department match: employee's Departemen MUST match the active Circle's Departemen.
 */
export function evaluateFacilitatorEligibility(
  emp: Employee | null | undefined,
  circleDepartemen?: string | null
): FacilitatorEligibilityEvaluation {
  if (!emp) {
    return {
      eligible: false,
      meetsLevel: false,
      matchesDepartment: false,
      error: 'Data karyawan kandidat Facilitator tidak ditemukan.'
    };
  }

  const nip = String(emp.nip || '').trim();
  const nama = String(emp.namaLengkap || '').trim();
  if (!nip || !nama) {
    return {
      eligible: false,
      meetsLevel: false,
      matchesDepartment: false,
      error: 'Identitas karyawan (NIP dan Nama Lengkap) tidak lengkap.'
    };
  }

  const circleDeptClean = String(circleDepartemen || '').trim();
  const empDeptClean = String(emp.departemen || '').trim();
  const empLevelClean = String(emp.levelJabatan || '').trim();

  if (!normalizeDepartmentKey(circleDeptClean)) {
    return {
      eligible: false,
      meetsLevel: meetsMinimumFacilitatorLevel(empLevelClean),
      matchesDepartment: false,
      error: 'Departemen Circle belum ditetapkan sehingga kelayakan Facilitator tidak dapat divalidasi.'
    };
  }

  const meetsLevel = meetsMinimumFacilitatorLevel(empLevelClean);
  const matchesDepartment = isSameDepartmentAsCircle(empDeptClean, circleDeptClean);

  if (meetsLevel && matchesDepartment) {
    return { eligible: true, meetsLevel: true, matchesDepartment: true };
  }

  if (!meetsLevel && !matchesDepartment) {
    return {
      eligible: false,
      meetsLevel: false,
      matchesDepartment: false,
      error: `Kandidat tidak memenuhi kriteria Facilitator: level jabatan minimal Sub Seksi (saat ini: ${
        empLevelClean || 'Tidak Diketahui'
      }) dan wajib berasal dari departemen yang sama dengan Circle (${circleDeptClean}).`
    };
  }

  if (!meetsLevel) {
    return {
      eligible: false,
      meetsLevel: false,
      matchesDepartment: true,
      error: `Kandidat tidak memenuhi syarat level jabatan minimal Sub Seksi untuk menjadi Facilitator (level saat ini: ${
        empLevelClean || 'Tidak Diketahui'
      }).`
    };
  }

  return {
    eligible: false,
    meetsLevel: true,
    matchesDepartment: false,
    error: `Kandidat berasal dari departemen berbeda (${
      empDeptClean || '-'
    }). Facilitator wajib berasal dari departemen yang sama dengan Circle (${circleDeptClean}).`
  };
}

/**
 * Boolean helper enforcing BOTH minimum Sub Seksi level AND exact Circle department match.
 */
export function isEmployeeEligibleAsFacilitator(
  emp: Employee | null | undefined,
  circleDepartemen?: string | null
): boolean {
  return evaluateFacilitatorEligibility(emp, circleDepartemen).eligible;
}

/**
 * Converts eligible Master Data Spreadsheet employees into Facilitator candidate records,
 * enforcing BOTH minimum Sub Seksi organizational level AND exact Circle department match,
 * while excluding current Facilitator, Circle Leader, and active Circle Members.
 */
function buildEligibleFacilitatorCandidates(params: {
  employees: Employee[];
  participation: CircleParticipation;
  memberEmployeeIds: string[];
  maxCapacity?: number;
}): GasFacilitatorCandidate[] {
  const { employees, participation, memberEmployeeIds, maxCapacity = 0 } = params;
  const circleDepartemen = String(participation.departemen || '').trim();
  if (!normalizeDepartmentKey(circleDepartemen)) {
    return [];
  }

  const currentFacKey = normalizeFacilitatorEmpKey(participation.facilitatorEmployeeId);
  const leaderKey = normalizeFacilitatorEmpKey(participation.leaderEmployeeId);
  const memberKeySet = new Set(memberEmployeeIds.map(normalizeFacilitatorEmpKey).filter(Boolean));
  const seen = new Set<string>();

  const candidates: GasFacilitatorCandidate[] = [];

  for (const emp of employees) {
    if (!isEmployeeEligibleAsFacilitator(emp, circleDepartemen)) continue;

    const cleanNip = String(emp.nip || '').trim();
    const canonicalEmpId = String(emp.employeeId || '').trim() || `EMP-${cleanNip}`;
    const key = normalizeFacilitatorEmpKey(canonicalEmpId || cleanNip);

    if (!key || seen.has(key)) continue;
    if (currentFacKey && key === currentFacKey) continue;
    if (leaderKey && key === leaderKey) continue;
    if (memberKeySet.has(key)) continue;

    seen.add(key);
    candidates.push({
      userId: `USR-FAC-${cleanNip}`,
      employeeId: canonicalEmpId,
      nip: cleanNip,
      namaLengkap: String(emp.namaLengkap || '').trim(),
      namaPanggilan: String(emp.namaPanggilan || emp.namaLengkap || '').trim(),
      jabatan: String(emp.jabatan || '').trim() || 'Facilitator',
      levelJabatan: String(emp.levelJabatan || '').trim(),
      divisi: String(emp.divisi || '').trim(),
      subDivisi: String(emp.subDivisi || '').trim(),
      departemen: String(emp.departemen || '').trim(),
      isActive: true,
      conventionId: participation.conventionId || 'AICON-2027',
      activeCirclesCount: 0,
      maxCapacity,
      isAtCapacity: false
    });
  }

  candidates.sort((a, b) => a.namaLengkap.localeCompare(b.namaLengkap));
  return candidates;
}

export interface FacilitatorReassignmentDeps {
  isGasConfiguredImpl?: () => boolean;
  gasGetEmployeesImpl?: typeof gasGetEmployees;
  gasReassignImpl?: typeof gasReassignFacilitator;
  gasUpdateFacilitatorViaProfileImpl?: typeof gasUpdateCircleFacilitatorViaProfile;
  gasGetWorkspaceImpl?: typeof gasGetWorkspace;
}

export interface LoadFacilitatorCandidatesResult {
  ok: boolean;
  source: string;
  totalMasterEmployees: number;
  candidates: GasFacilitatorCandidate[];
  history: GasFacilitatorReassignmentRecord[];
  maxCapacity: number;
  error?: string;
}

/**
 * Loads eligible Facilitator candidates directly from the existing connected
 * Master Data Spreadsheet ("Personal Profile") via existing action `master.getEmployees`.
 * - Uses in-memory caching unless `forceRefresh: true` is requested.
 * - Never masks integration errors as "0 candidates".
 */
export async function loadFacilitatorCandidatesForCircle(params: {
  participation: CircleParticipation;
  memberEmployeeIds: string[];
  forceRefresh?: boolean;
  deps?: FacilitatorReassignmentDeps;
}): Promise<LoadFacilitatorCandidatesResult> {
  const { participation, memberEmployeeIds, forceRefresh = false, deps } = params;
  const gasConfigured = deps?.isGasConfiguredImpl
    ? deps.isGasConfiguredImpl()
    : isGasBackendConfigured();

  if (gasConfigured) {
    const now = Date.now();
    const canUseCache =
      !forceRefresh &&
      !deps?.gasGetEmployeesImpl &&
      masterEmployeesCache !== null &&
      now - masterEmployeesCache.fetchedAt < MASTER_EMPLOYEES_CACHE_TTL_MS;

    let masterEmployees: Employee[];
    let sourceLabel: string;

    if (canUseCache && masterEmployeesCache) {
      masterEmployees = masterEmployeesCache.employees;
      sourceLabel = masterEmployeesCache.source;
    } else {
      const getEmployeesFn = deps?.gasGetEmployeesImpl || gasGetEmployees;
      const res = await getEmployeesFn({ limit: MASTER_EMPLOYEES_FETCH_LIMIT });

      if (!res.ok || !res.data || !Array.isArray(res.data.employees)) {
        return {
          ok: false,
          source: 'Personal Profile',
          totalMasterEmployees: 0,
          candidates: [],
          history: [],
          maxCapacity: 0,
          error:
            res.error ||
            'Gagal memuat data karyawan dari Master Data Spreadsheet (Personal Profile). Periksa koneksi sistem lalu klik Muat Ulang Daftar.'
        };
      }

      masterEmployees = res.data.employees;
      sourceLabel = res.data.source || 'Personal Profile';

      if (!deps?.gasGetEmployeesImpl) {
        masterEmployeesCache = {
          fetchedAt: now,
          source: sourceLabel,
          employees: masterEmployees
        };
      }
    }

    const candidates = buildEligibleFacilitatorCandidates({
      employees: masterEmployees,
      participation,
      memberEmployeeIds,
      maxCapacity: 0
    });

    return {
      ok: true,
      source: sourceLabel,
      totalMasterEmployees: masterEmployees.length,
      candidates,
      history: readLocalFacilitatorHistory(participation.participationId),
      maxCapacity: 0
    };
  }

  // Offline / local prototype mode (only when VITE_GAS_API_URL is not configured)
  return {
    ok: true,
    source: 'Personal Profile (Lokal)',
    totalMasterEmployees: EMPLOYEE_MASTER.length,
    candidates: buildEligibleFacilitatorCandidates({
      employees: EMPLOYEE_MASTER,
      participation,
      memberEmployeeIds,
      maxCapacity: 0
    }),
    history: readLocalFacilitatorHistory(participation.participationId),
    maxCapacity: 0
  };
}

function isUnknownActionError(errorMessage?: string): boolean {
  const msg = String(errorMessage || '').toLowerCase();
  return msg.includes('unknown action') || msg.includes('unsupported');
}

export async function executeFacilitatorReassignment(params: {
  participation: CircleParticipation;
  currentFacilitatorEmployee?: Employee;
  candidate: GasFacilitatorCandidate;
  memberEmployeeIds: string[];
  actorUser: CircleUser;
  isLocked: boolean;
  reason?: string;
  deps?: FacilitatorReassignmentDeps;
}): Promise<{
  ok: boolean;
  data?: GasReassignFacilitatorResponse;
  error?: string;
}> {
  const {
    participation,
    currentFacilitatorEmployee,
    candidate,
    memberEmployeeIds,
    actorUser,
    isLocked,
    reason,
    deps
  } = params;

  // 1. Authorization & Pre-Flight Validation (never mutates state on failure)
  if (isLocked) {
    return {
      ok: false,
      error: 'Circle sudah berstatus final/terkunci sehingga pergantian Facilitator tidak dapat dilakukan.'
    };
  }

  if (!canUserReassignFacilitator(actorUser, participation, isLocked)) {
    return {
      ok: false,
      error: 'Akses ditolak: Anda tidak memiliki izin untuk mengganti Facilitator pada Circle ini.'
    };
  }

  if (!candidate || !candidate.employeeId || !candidate.nip || !candidate.namaLengkap) {
    return {
      ok: false,
      error: 'Identitas Facilitator pengganti tidak valid atau tidak lengkap.'
    };
  }

  if (!candidate.isActive) {
    return {
      ok: false,
      error: 'Akun Facilitator pengganti saat ini tidak aktif.'
    };
  }

  if (
    candidate.isAtCapacity ||
    (candidate.maxCapacity > 0 && candidate.activeCirclesCount >= candidate.maxCapacity)
  ) {
    return {
      ok: false,
      error: `Facilitator pengganti telah mencapai batas kapasitas penugasan (${candidate.maxCapacity} Circle).`
    };
  }

  const candidateAsEmployee: Employee = {
    employeeId: candidate.employeeId,
    nip: candidate.nip,
    namaLengkap: candidate.namaLengkap,
    namaPanggilan: candidate.namaPanggilan || candidate.namaLengkap,
    divisi: candidate.divisi,
    subDivisi: candidate.subDivisi,
    departemen: candidate.departemen,
    jabatan: candidate.jabatan || 'Facilitator',
    levelJabatan: candidate.levelJabatan
  };

  // Strict pre-flight re-validation of BOTH mandatory eligibility criteria (AND):
  // A. Minimum organizational level: Sub Seksi
  // B. Exact department match with active Circle's department
  const eligibilityCheck = evaluateFacilitatorEligibility(
    candidateAsEmployee,
    participation.departemen
  );
  if (!eligibilityCheck.eligible) {
    return {
      ok: false,
      error:
        eligibilityCheck.error ||
        'Kandidat harus memiliki level jabatan minimal Sub Seksi dan berasal dari departemen yang sama dengan Circle.'
    };
  }

  const currentFacKey = normalizeFacilitatorEmpKey(participation.facilitatorEmployeeId);
  const newFacKey = normalizeFacilitatorEmpKey(candidate.employeeId || candidate.nip);
  const leaderKey = normalizeFacilitatorEmpKey(participation.leaderEmployeeId);
  const memberSet = new Set(memberEmployeeIds.map(normalizeFacilitatorEmpKey).filter(Boolean));

  // Cross-check against cached Master Data Spreadsheet record when available
  // so stale or tampered client candidate attributes cannot bypass eligibility rules
  if (masterEmployeesCache && Array.isArray(masterEmployeesCache.employees)) {
    const authoritativeEmp = masterEmployeesCache.employees.find(
      (e) =>
        normalizeFacilitatorEmpKey(e.employeeId || e.nip) === newFacKey ||
        normalizeFacilitatorEmpKey(e.nip) === newFacKey
    );
    if (authoritativeEmp) {
      const authEligibility = evaluateFacilitatorEligibility(
        authoritativeEmp,
        participation.departemen
      );
      if (!authEligibility.eligible) {
        return {
          ok: false,
          error:
            authEligibility.error ||
            'Data Master Karyawan menunjukkan kandidat tidak memenuhi syarat level jabatan minimal Sub Seksi atau berbeda departemen dengan Circle.'
        };
      }
    }
  }

  if (currentFacKey && newFacKey === currentFacKey) {
    return {
      ok: false,
      error: 'Facilitator pengganti tidak boleh sama dengan Facilitator saat ini.'
    };
  }

  if (leaderKey && newFacKey === leaderKey) {
    return {
      ok: false,
      error: 'Circle Leader tidak dapat ditunjuk sebagai Facilitator untuk Circle yang sama.'
    };
  }

  if (memberSet.has(newFacKey)) {
    return {
      ok: false,
      error: 'Anggota Circle tidak dapat ditunjuk sebagai Facilitator untuk Circle yang sama.'
    };
  }

  if (
    candidate.conventionId &&
    participation.conventionId &&
    candidate.conventionId !== participation.conventionId
  ) {
    return {
      ok: false,
      error: 'Facilitator pengganti tidak berada dalam cakupan Convention yang sesuai.'
    };
  }

  const gasConfigured = deps?.isGasConfiguredImpl
    ? deps.isGasConfiguredImpl()
    : isGasBackendConfigured();

  if (gasConfigured) {
    const reassignFn = deps?.gasReassignImpl || gasReassignFacilitator;
    const res = await reassignFn({
      participationId: participation.participationId,
      newFacilitatorEmployeeId: candidate.employeeId,
      expectedCurrentFacilitatorId: participation.facilitatorEmployeeId,
      actorRole: 'CIRCLE',
      actorUserId: actorUser.userId,
      actorEmployeeId: actorUser.leaderEmployeeId || participation.leaderEmployeeId,
      actorName: actorUser.circleName || actorUser.username || 'Circle Leader',
      reason: reason?.trim() || undefined
    });

    if (res.ok && res.data) {
      appendLocalFacilitatorHistory(participation.participationId, res.data);
      emitStatusSyncEvent({
        type: 'FACILITATOR_REASSIGNED',
        participationId: participation.participationId,
        actorRole: 'CIRCLE',
        previousFacilitatorId: res.data.previousFacilitatorId,
        previousFacilitatorName: res.data.previousFacilitatorName,
        newFacilitatorId: res.data.newFacilitatorId,
        newFacilitatorName: res.data.newFacilitatorName,
        circleName: participation.circleNameSnapshot
      });
      return { ok: true, data: res.data };
    }

    // If live GAS deployment has NOT been re-deployed with `circle.reassignFacilitator` yet,
    // use the verified existing `circle.updateProfile` endpoint sending ONLY `facilitatorEmployeeId`,
    // then immediately verify persistence via `circle.getWorkspace` so partial/unpersisted updates fail cleanly.
    if (isUnknownActionError(res.error)) {
      const updateViaProfileFn =
        deps?.gasUpdateFacilitatorViaProfileImpl || gasUpdateCircleFacilitatorViaProfile;
      const workspaceFn = deps?.gasGetWorkspaceImpl || gasGetWorkspace;

      // Re-verify the authoritative Circle department on Google Sheets before persisting
      const preCheckWorkspace = await workspaceFn(participation.participationId);
      if (preCheckWorkspace.ok && preCheckWorkspace.data?.participation) {
        const liveDept = String(preCheckWorkspace.data.participation.departemen || '').trim();
        const liveCheck = evaluateFacilitatorEligibility(
          candidateAsEmployee,
          liveDept || participation.departemen
        );
        if (!liveCheck.eligible) {
          return {
            ok: false,
            error:
              liveCheck.error ||
              'Kandidat tidak memenuhi kriteria Facilitator untuk departemen Circle saat ini. Facilitator sebelumnya tetap dipertahankan.'
          };
        }
      }

      const compatRes = await updateViaProfileFn({
        participationId: participation.participationId,
        facilitatorEmployeeId: candidate.employeeId,
        actorId: actorUser.userId,
        actorName: actorUser.circleName || actorUser.username || 'Circle Leader'
      });

      if (!compatRes.ok) {
        return {
          ok: false,
          error:
            compatRes.error ||
            'Gagal menyimpan pergantian Facilitator ke Google Sheets. Facilitator sebelumnya tetap dipertahankan.'
        };
      }

      // Verify the Facilitator column was actually persisted on Google Sheets
      const verifyRes = await workspaceFn(participation.participationId);
      const persistedFacId = verifyRes.ok
        ? String(verifyRes.data?.participation?.facilitatorEmployeeId || '').trim()
        : '';

      if (!verifyRes.ok || normalizeFacilitatorEmpKey(persistedFacId) !== newFacKey) {
        return {
          ok: false,
          error:
            'Backend Google Apps Script belum menyimpan perubahan Facilitator pada database. Mohon pastikan deployment Apps Script terbaru sudah aktif.'
        };
      }

      const now = compatRes.data?.updatedAt || new Date().toISOString();
      const verifiedEmp = verifyRes.data?.facilitatorEmployee || candidateAsEmployee;
      const compatRecord: GasReassignFacilitatorResponse = {
        reassignmentId: `FREAS-${Date.now()}`,
        participationId: participation.participationId,
        circleId: participation.circleId,
        circleName: participation.circleNameSnapshot,
        conventionId: participation.conventionId || 'AICON-2027',
        previousFacilitatorId: participation.facilitatorEmployeeId,
        previousFacilitatorName:
          currentFacilitatorEmployee?.namaLengkap ||
          participation.facilitatorEmployeeId ||
          'Belum ditetapkan',
        newFacilitatorId: verifiedEmp.employeeId || candidate.employeeId,
        newFacilitatorName: verifiedEmp.namaLengkap || candidate.namaLengkap,
        newFacilitatorEmployee: verifiedEmp,
        changedBy: actorUser.userId,
        changedByName: actorUser.circleName || actorUser.username || 'Circle Leader',
        changedAt: now,
        reassignmentStatus: 'COMPLETED',
        reason: reason?.trim() || ''
      };

      appendLocalFacilitatorHistory(participation.participationId, compatRecord);
      emitStatusSyncEvent({
        type: 'FACILITATOR_REASSIGNED',
        participationId: participation.participationId,
        actorRole: 'CIRCLE',
        previousFacilitatorId: compatRecord.previousFacilitatorId,
        previousFacilitatorName: compatRecord.previousFacilitatorName,
        newFacilitatorId: compatRecord.newFacilitatorId,
        newFacilitatorName: compatRecord.newFacilitatorName,
        circleName: participation.circleNameSnapshot
      });

      return { ok: true, data: compatRecord };
    }

    return {
      ok: false,
      error:
        res.error ||
        'Gagal mengganti Facilitator pada database. Facilitator sebelumnya tetap dipertahankan.'
    };
  }

  // Local prototype transactional persistence (with rollback if storage write throws)
  const now = new Date().toISOString();
  const prevOverride = readLocalFacilitatorOverride(participation.participationId);

  const record: GasReassignFacilitatorResponse = {
    reassignmentId: `FREAS-LOCAL-${Date.now()}`,
    participationId: participation.participationId,
    circleId: participation.circleId,
    circleName: participation.circleNameSnapshot,
    conventionId: participation.conventionId || 'AICON-2027',
    previousFacilitatorId: participation.facilitatorEmployeeId,
    previousFacilitatorName:
      currentFacilitatorEmployee?.namaLengkap || participation.facilitatorEmployeeId || 'Belum ditetapkan',
    newFacilitatorId: candidate.employeeId,
    newFacilitatorName: candidate.namaLengkap,
    newFacilitatorEmployee: candidateAsEmployee,
    changedBy: actorUser.userId,
    changedByName: actorUser.circleName || actorUser.username || 'Circle Leader',
    changedAt: now,
    reassignmentStatus: 'COMPLETED',
    reason: reason?.trim() || ''
  };

  try {
    writeLocalFacilitatorOverride({
      participationId: participation.participationId,
      facilitatorEmployeeId: candidate.employeeId,
      facilitatorEmployee: candidateAsEmployee,
      updatedAt: now
    });
    appendLocalFacilitatorHistory(participation.participationId, record);
  } catch {
    try {
      if (prevOverride) {
        writeLocalFacilitatorOverride(prevOverride);
      } else if (typeof window !== 'undefined') {
        localStorage.removeItem(
          `${LOCAL_FACILITATOR_ASSIGNMENT_PREFIX}${participation.participationId}`
        );
      }
    } catch {
      // Ignore rollback failure
    }
    return {
      ok: false,
      error: 'Gagal menyimpan perubahan penugasan Facilitator. Data sebelumnya tetap utuh.'
    };
  }

  emitStatusSyncEvent({
    type: 'FACILITATOR_REASSIGNED',
    participationId: participation.participationId,
    actorRole: 'CIRCLE',
    previousFacilitatorId: record.previousFacilitatorId,
    previousFacilitatorName: record.previousFacilitatorName,
    newFacilitatorId: record.newFacilitatorId,
    newFacilitatorName: record.newFacilitatorName,
    circleName: participation.circleNameSnapshot
  });

  return { ok: true, data: record };
}
