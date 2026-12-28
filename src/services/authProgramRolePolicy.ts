// src/services/authProgramRolePolicy.ts
// Strict separation of Program, Role, and Workspace mapping & authorization policy for AICON 2027.
// IMPORTANT:
// - Program availability strictly follows existing operational configuration (QCC = active, QCP = Coming Soon).
// - UI Role selection NEVER grants or escalates privileges; actual role & unit assignment from backend is authoritative.

import type { AppUserRole, CircleUser } from '../types/circle';
import { getCommitteeRoleType, resolvePicUnit, type CommitteeRoleType } from '../utils/committeeUnits';

export type ProgramId = 'qcc' | 'qcp';

export type LoginRoleOptionId =
  | 'circle'
  | 'facilitator'
  | 'business_unit_committee'
  | 'central_committee_hc';

export interface ProgramMeta {
  id: ProgramId;
  code: 'QCC' | 'QCP';
  name: string;
  fullLabel: string;
  shortDescription: string;
  isAvailable: boolean;
}

export interface LoginRoleOption {
  id: LoginRoleOptionId;
  label: string;
  internalRole: AppUserRole;
  committeeScope?: CommitteeRoleType;
  targetWorkspaceLabel: string;
}

export const AICON_PROGRAMS: Record<ProgramId, ProgramMeta> = {
  qcc: {
    id: 'qcc',
    code: 'QCC',
    name: 'Quality Control Circle',
    fullLabel: 'QCC – Quality Control Circle',
    shortDescription: 'Improvement berkelanjutan pada area kerja.',
    isAvailable: true
  },
  qcp: {
    id: 'qcp',
    code: 'QCP',
    name: 'Quality Control Project',
    fullLabel: 'QCP – Quality Control Project',
    shortDescription: 'Menyelesaikan masalah strategis di tingkat bisnis.',
    isAvailable: false
  }
};

/**
 * Exact 4 Role options for Login Page dropdown, strictly decoupled from internal technical workspace names.
 */
export const LOGIN_ROLE_OPTIONS: LoginRoleOption[] = [
  {
    id: 'circle',
    label: 'Circle',
    internalRole: 'CIRCLE',
    targetWorkspaceLabel: 'Circle Workspace'
  },
  {
    id: 'facilitator',
    label: 'Facilitator',
    internalRole: 'FACILITATOR',
    targetWorkspaceLabel: 'Facilitator Workspace'
  },
  {
    id: 'business_unit_committee',
    label: 'Business Unit Committee',
    internalRole: 'COMMITTEE',
    committeeScope: 'UNIT',
    targetWorkspaceLabel: 'Committee QCC Unit'
  },
  {
    id: 'central_committee_hc',
    label: 'Central Committee - Human Capital',
    internalRole: 'COMMITTEE',
    committeeScope: 'HC',
    targetWorkspaceLabel: 'Committee HC Pusat'
  }
];

export interface ProgramScopedRoleOption extends LoginRoleOption {
  isAvailableForProgram: boolean;
  unavailableReason?: string;
}

export type DevPreviewCommitteeType = 'UNIT' | 'HC';

/**
 * Strictly gates Temporary Development Preview for Committee roles to development/staging ONLY.
 * In production builds (import.meta.env.DEV === false and VITE_ENABLE_DEV_PREVIEW !== 'true'),
 * this ALWAYS returns false so no unauthenticated preview entry point exists in production.
 */
export function isCommitteeDevPreviewEnabled(
  envOverride?: Record<string, string | boolean | undefined>
): boolean {
  const env =
    envOverride ??
    (import.meta as unknown as { env?: Record<string, string | boolean | undefined> }).env;
  if (!env) return false;

  const explicitFlag = String(env.VITE_ENABLE_DEV_PREVIEW ?? '').trim().toLowerCase();
  if (explicitFlag === 'false' || explicitFlag === '0') {
    return false;
  }
  if (explicitFlag === 'true' || explicitFlag === '1') {
    return true;
  }
  return Boolean(env.DEV);
}

/**
 * Builds an isolated, non-sensitive simulation user strictly for Development Preview.
 * Never persisted to sessionStorage and never granted access to real live employee/Circle records.
 */
export function getDevPreviewCommitteeProfile(type: DevPreviewCommitteeType): {
  roleLabel: string;
  targetWorkspaceLabel: string;
  user: CircleUser;
} {
  if (type === 'HC') {
    return {
      roleLabel: 'Central Committee - Human Capital',
      targetWorkspaceLabel: 'Committee HC Pusat',
      user: {
        userId: 'DEV-PREVIEW-COMMITTEE-HC',
        username: 'dev_preview_committee_hc',
        role: 'COMMITTEE',
        circleId: 'ALL',
        participationId: 'PREVIEW-HC',
        leaderEmployeeId: 'PREVIEW-HC-SIM',
        email: 'preview-hc@simulation.local',
        circleName: 'Preview Central Committee - HC',
        picUnit: 'ALL',
        lokasi: 'ALL'
      }
    };
  }

  return {
    roleLabel: 'Business Unit Committee',
    targetWorkspaceLabel: 'Committee QCC Unit',
    user: {
      userId: 'DEV-PREVIEW-COMMITTEE-UNIT',
      username: 'dev_preview_committee_unit',
      role: 'COMMITTEE',
      circleId: 'SSF SPIN ON',
      participationId: 'PREVIEW-UNIT',
      leaderEmployeeId: 'PREVIEW-UNIT-SIM',
      email: 'preview-unit@simulation.local',
      circleName: 'Preview Business Unit Committee',
      picUnit: 'SSF SPIN ON',
      lokasi: 'SS-TGR'
    }
  };
}

export function parseProgramFromSearch(search?: string): ProgramId {
  try {
    const params = new URLSearchParams(search || '');
    const raw = String(params.get('program') || '').trim().toLowerCase();
    if (raw === 'qcp') return 'qcp';
    return 'qcc';
  } catch {
    return 'qcc';
  }
}

export function getLoginRoleOption(roleId: LoginRoleOptionId | ''): LoginRoleOption | null {
  if (!roleId) return null;
  return LOGIN_ROLE_OPTIONS.find((item) => item.id === roleId) || null;
}

/**
 * Returns the 4 standard role options annotated with their availability for the active program.
 * Preserves QCP Coming Soon operational status so unauthorized QCP roles cannot be used to log in.
 */
export function getRoleOptionsForProgram(program: ProgramId): ProgramScopedRoleOption[] {
  const programMeta = AICON_PROGRAMS[program];
  const programAvailable = Boolean(programMeta?.isAvailable);

  return LOGIN_ROLE_OPTIONS.map((role) => ({
    ...role,
    isAvailableForProgram: programAvailable,
    unavailableReason: programAvailable
      ? undefined
      : 'Belum tersedia (Program QCP masih Coming Soon)'
  }));
}

/**
 * Validates whether the requested Program × Role combination is operational in the existing system.
 * Preserves QCP Coming Soon protection and prevents cross-program fallback.
 */
export function validateProgramRoleAvailability(
  program: ProgramId,
  roleId: LoginRoleOptionId | ''
): { ok: boolean; error?: string } {
  const programMeta = AICON_PROGRAMS[program];
  if (!programMeta || !programMeta.isAvailable) {
    return {
      ok: false,
      error:
        'Program QCP – Quality Control Project saat ini berstatus Coming Soon dan belum dibuka untuk akses Workspace. Anda tidak dapat masuk ke workspace QCC melalui konteks QCP; silakan pilih program QCC untuk mengakses Workspace QCC.'
    };
  }

  if (!roleId || !getLoginRoleOption(roleId)) {
    return {
      ok: false,
      error: 'Silakan pilih role terlebih dahulu sebelum masuk.'
    };
  }

  return { ok: true };
}

/**
 * Resolves the authoritative Committee scope ('HC' vs 'UNIT') from an authenticated CircleUser
 * and optional server-verified assignedPicUnit.
 */
export function resolveActualCommitteeScope(
  user: CircleUser,
  serverAssignedPicUnit?: string | null
): { scope: CommitteeRoleType; resolvedPicUnit: string } {
  const effectivePicUnit =
    serverAssignedPicUnit !== undefined && serverAssignedPicUnit !== null
      ? resolvePicUnit(undefined, serverAssignedPicUnit)
      : resolvePicUnit(user.lokasi, user.picUnit || user.circleId || user.participationId);

  return {
    scope: getCommitteeRoleType(undefined, effectivePicUnit),
    resolvedPicUnit: effectivePicUnit
  };
}

/**
 * Verifies that an authenticated backend user actually owns the role & committee scope
 * requested during login, preventing any privilege escalation or mismatched workspace access.
 */
export function verifyAuthenticatedUserMatchesLoginSelection(params: {
  program: ProgramId;
  selectedRoleId: LoginRoleOptionId;
  authenticatedUser: CircleUser;
  serverAssignedPicUnit?: string | null;
}): { ok: boolean; error?: string; normalizedUser?: CircleUser } {
  const { program, selectedRoleId, authenticatedUser, serverAssignedPicUnit } = params;

  const availability = validateProgramRoleAvailability(program, selectedRoleId);
  if (!availability.ok) {
    return { ok: false, error: availability.error };
  }

  const roleOption = getLoginRoleOption(selectedRoleId);
  if (!roleOption) {
    return { ok: false, error: 'Role yang dipilih tidak valid.' };
  }

  const actualRole = String(authenticatedUser.role || '').trim().toUpperCase();
  if (actualRole !== roleOption.internalRole) {
    return {
      ok: false,
      error: `Akses ditolak: Akun Anda tidak memiliki izin untuk role "${roleOption.label}". Silakan pilih role yang sesuai dengan penugasan akun Anda.`
    };
  }

  // Enforce strict separation between Business Unit Committee (Committee QCC Unit)
  // and Central Committee - Human Capital (Committee HC Pusat).
  if (roleOption.internalRole === 'COMMITTEE' && roleOption.committeeScope) {
    const { scope: actualScope, resolvedPicUnit } = resolveActualCommitteeScope(
      authenticatedUser,
      serverAssignedPicUnit
    );

    if (actualScope !== roleOption.committeeScope) {
      if (roleOption.committeeScope === 'HC') {
        return {
          ok: false,
          error: `Akses ditolak: Akun Anda terdaftar sebagai Business Unit Committee (${
            resolvedPicUnit || 'Unit Usaha'
          }), bukan Central Committee - Human Capital.`
        };
      }
      return {
        ok: false,
        error:
          'Akses ditolak: Akun Anda terdaftar sebagai Central Committee - Human Capital, bukan Business Unit Committee.'
      };
    }

    return {
      ok: true,
      normalizedUser: {
        ...authenticatedUser,
        picUnit: resolvedPicUnit || 'ALL'
      }
    };
  }

  return {
    ok: true,
    normalizedUser: authenticatedUser
  };
}

/**
 * Returns the single authorized workspace path for an authenticated user based strictly
 * on their server-verified role (never on client URL or dropdown state).
 */
export function getAuthorizedWorkspacePath(user: CircleUser): '/circle' | '/facilitator' | '/committee' {
  if (user.role === 'FACILITATOR') return '/facilitator';
  if (user.role === 'COMMITTEE') return '/committee';
  return '/circle';
}
