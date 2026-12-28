// server/guidedTourSession.ts
// Server-side signed Bearer session tokens for workspace onboarding authorization.
// Secret is loaded from process.env.GUIDED_TOUR_SESSION_SECRET with an ephemeral
// CSPRNG fallback (never hardcoded, never exposed to client bundles).

import crypto from 'node:crypto';
import type { FaqGovernanceRole } from '../src/types/faq.ts';
import type { GuidedTourWorkspaceId } from '../src/types/guidedTour.ts';
import { getCommitteeRoleType, resolvePicUnit } from '../src/utils/committeeUnits.ts';

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');
const SESSION_TTL_SECONDS = 12 * 60 * 60; // 12 hours

export interface WorkspaceSessionPayload {
  userId: string;
  username: string;
  role: 'CIRCLE' | 'FACILITATOR' | 'COMMITTEE';
  authorizedWorkspaces: GuidedTourWorkspaceId[];
  faqGovernanceRoles: FaqGovernanceRole[];
  iat: number;
  exp: number;
}

function getSigningSecret(): string {
  const configured = String(process.env.GUIDED_TOUR_SESSION_SECRET || '').trim();
  return configured.length >= 16 ? configured : EPHEMERAL_FALLBACK_SECRET;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

function signSegment(encodedPayload: string): string {
  const hmac = crypto.createHmac('sha256', getSigningSecret());
  hmac.update(encodedPayload);
  return base64UrlEncode(hmac.digest());
}

/**
 * Resolves the authoritative workspace(s) a user is permitted to access
 * based strictly on their role and committee unit assignment.
 */
export function resolveAuthorizedWorkspacesForRole(params: {
  role: string;
  picUnit?: string;
  lokasi?: string;
  circleId?: string;
  participationId?: string;
}): GuidedTourWorkspaceId[] {
  const normalizedRole = String(params.role || '').trim().toUpperCase();
  if (normalizedRole === 'CIRCLE') {
    return ['circle'];
  }
  if (normalizedRole === 'FACILITATOR') {
    return ['facilitator'];
  }
  if (normalizedRole === 'COMMITTEE') {
    const resolvedUnit = resolvePicUnit(params.lokasi, params.picUnit);
    const scope = getCommitteeRoleType(undefined, resolvedUnit);
    return scope === 'HC' ? ['central_committee_hc'] : ['business_unit_committee'];
  }
  return [];
}

/**
 * Derives FAQ content governance roles for business workspace sessions.
 * Per AICON 2027 governance policy, FAQ Management is strictly Developer-Only
 * and NEVER granted to Circle, Facilitator, Business Unit Committee, or Central Committee - HC.
 */
export function resolveFaqGovernanceRoles(
  _authorizedWorkspaces: GuidedTourWorkspaceId[]
): FaqGovernanceRole[] {
  return [];
}

export function normalizeCanonicalUserId(rawUserId?: string, rawUsername?: string): string {
  const primary = String(rawUserId || '').trim();
  if (primary && primary.length <= 128) return primary;
  const fallback = String(rawUsername || '').trim();
  if (fallback && fallback.length <= 128) return fallback;
  return '';
}

export function issueWorkspaceSessionToken(params: {
  userId?: string;
  username?: string;
  role: string;
  picUnit?: string;
  lokasi?: string;
  circleId?: string;
  participationId?: string;
  /** Server-internal only (e.g. unit/multi-role authorization test harnesses). Never pass from HTTP request bodies. */
  internalExtraWorkspaces?: GuidedTourWorkspaceId[];
  /** Server-internal only for testing granular RBAC roles. Never pass from HTTP request bodies. */
  internalGovernanceRolesOverride?: FaqGovernanceRole[];
}): { ok: true; token: string; payload: WorkspaceSessionPayload } | { ok: false; error: string } {
  const userId = normalizeCanonicalUserId(params.userId, params.username);
  if (!userId) {
    return { ok: false, error: 'Identitas pengguna tidak valid.' };
  }

  const normalizedRole = String(params.role || '').trim().toUpperCase();
  if (
    normalizedRole !== 'CIRCLE' &&
    normalizedRole !== 'FACILITATOR' &&
    normalizedRole !== 'COMMITTEE'
  ) {
    return { ok: false, error: 'Role pengguna tidak diizinkan.' };
  }

  const baseWorkspaces = resolveAuthorizedWorkspacesForRole(params);
  const authorizedWorkspaces = Array.from(
    new Set([...baseWorkspaces, ...(params.internalExtraWorkspaces || [])])
  );
  if (authorizedWorkspaces.length === 0) {
    return { ok: false, error: 'Workspace untuk pengguna ini tidak ditemukan.' };
  }

  const faqGovernanceRoles =
    params.internalGovernanceRolesOverride !== undefined
      ? [...params.internalGovernanceRolesOverride]
      : resolveFaqGovernanceRoles(authorizedWorkspaces);

  const nowSec = Math.floor(Date.now() / 1000);
  const payload: WorkspaceSessionPayload = {
    userId,
    username: String(params.username || userId).trim().slice(0, 128),
    role: normalizedRole,
    authorizedWorkspaces,
    faqGovernanceRoles,
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SECONDS
  };

  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = signSegment(encodedPayload);
  return {
    ok: true,
    token: `${encodedPayload}.${signature}`,
    payload
  };
}

export function verifyWorkspaceSessionToken(
  authorizationHeader?: string | null
): WorkspaceSessionPayload | null {
  const raw = String(authorizationHeader || '').trim();
  if (!raw.startsWith('Bearer ')) return null;
  const token = raw.slice('Bearer '.length).trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1) return null;

  const encodedPayload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  const expectedSig = signSegment(encodedPayload);

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(encodedPayload)) as Partial<WorkspaceSessionPayload>;
    if (
      !parsed ||
      typeof parsed.userId !== 'string' ||
      !parsed.userId.trim() ||
      !Array.isArray(parsed.authorizedWorkspaces) ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (parsed.exp < nowSec) {
      return null;
    }
    const safeGovRoles: FaqGovernanceRole[] = Array.isArray(parsed.faqGovernanceRoles)
      ? parsed.faqGovernanceRoles.filter(
          (r): r is FaqGovernanceRole =>
            r === 'faq_admin' || r === 'content_reviewer' || r === 'publisher'
        )
      : resolveFaqGovernanceRoles(parsed.authorizedWorkspaces);

    return {
      ...(parsed as WorkspaceSessionPayload),
      faqGovernanceRoles: safeGovRoles
    };
  } catch {
    return null;
  }
}
