// src/services/risalahWorkflowEngine.ts
// Controlled Workflow Versioning & Approval Integrity Engine for AICON QCC Risalah Digital.
//
// Architectural Security / Persistence Boundary Note:
// In the current frontend-only Vite/React architecture, workflow versions are persisted in
// browser localStorage. Within runtime memory, submitted/approved snapshots are deeply cloned,
// recursively frozen (Object.freeze), and verified via canonical content hashes (contentHash).
// True server-side immutability and multi-user concurrency enforcement require backend storage.

import { computeStableFingerprint, deepClone, deepFreeze, generateStableId } from '../lib/stableId';
import {
  DeptHeadApprovalRecord,
  DeptHeadDecision,
  FacilitatorDecision,
  FacilitatorReviewRecord,
  RisalahRawPayload,
  RisalahVersionRecord,
  RisalahWorkflowState,
  WorkflowActor
} from '../types/risalahDomain';
import { normalizeRisalahToDomain } from './risalahDomainAdapter';
import { detectCascadingImpacts } from './dependencyEngine';

export const WORKFLOW_SCHEMA_VERSION = 2;

export function getWorkflowStorageKey(participationId: string, projectId?: string | null): string {
  return `aicon:risalah-workflow:v2:${participationId}:${projectId || 'new'}`;
}

function buildVersionRecord(params: {
  versionNumber: number;
  status: RisalahVersionRecord['status'];
  rawPayload: RisalahRawPayload;
  parentVersionId: string | null;
  previousApprovedVersionId: string | null;
  isFrozen: boolean;
  timestamp: string;
}): RisalahVersionRecord {
  const clonedRaw = deepClone(params.rawPayload);
  const domainSnapshot = normalizeRisalahToDomain(clonedRaw);
  const contentHash = computeStableFingerprint(clonedRaw);

  const record: RisalahVersionRecord = {
    versionId: generateStableId(`ver-v${params.versionNumber}`),
    versionNumber: params.versionNumber,
    status: params.status,
    createdAt: params.timestamp,
    updatedAt: params.timestamp,
    submittedAt: params.status === 'SUBMITTED' ? params.timestamp : undefined,
    frozenAt: params.isFrozen ? params.timestamp : undefined,
    isFrozen: params.isFrozen,
    contentHash,
    parentVersionId: params.parentVersionId,
    previousApprovedVersionId: params.previousApprovedVersionId,
    rawPayload: clonedRaw,
    domainSnapshot
  };

  return params.isFrozen ? (deepFreeze(record) as RisalahVersionRecord) : record;
}

/**
 * Creates initial versioned workflow state from existing draft payload.
 */
export function createInitialWorkflowState(
  participationId: string,
  projectId: string,
  initialPayload: RisalahRawPayload,
  actor?: WorkflowActor
): RisalahWorkflowState {
  const now = new Date().toISOString();
  const initialVersion = buildVersionRecord({
    versionNumber: 1,
    status: 'DRAFT',
    rawPayload: initialPayload,
    parentVersionId: null,
    previousApprovedVersionId: null,
    isFrozen: false,
    timestamp: now
  });

  const initActor: WorkflowActor = actor ?? {
    actorId: 'system',
    actorName: 'Circle Workspace',
    role: 'CIRCLE_LEADER'
  };

  return {
    schemaVersion: WORKFLOW_SCHEMA_VERSION,
    participationId,
    projectId,
    status: 'DRAFT',
    latestVersionId: initialVersion.versionId,
    currentEditableVersionId: initialVersion.versionId,
    submittedVersionId: null,
    approvedVersionId: null,
    historicalApprovedVersionIds: [],
    versions: {
      [initialVersion.versionId]: initialVersion
    },
    facilitatorReviews: [],
    deptHeadApprovals: [],
    dependencies: [],
    auditLog: [
      {
        auditId: generateStableId('aud'),
        timestamp: now,
        action: 'INIT_DRAFT_VERSION',
        versionId: initialVersion.versionId,
        actorId: initActor.actorId,
        actorName: initActor.actorName,
        actorRole: initActor.role,
        detail: `Inisialisasi Risalah versi v1 (${initialVersion.versionId}).`
      }
    ]
  };
}

/**
 * Verifies that a version snapshot's payload still matches its recorded canonical contentHash.
 */
export function verifyVersionSnapshotIntegrity(version: RisalahVersionRecord | undefined | null): boolean {
  if (!version) return false;
  const computed = computeStableFingerprint(version.rawPayload);
  return computed === version.contentHash;
}

/**
 * Single Source of Truth resolver for the active or valid approved Risalah version.
 *
 * CRITICAL INTEGRITY RULES:
 * 1. NEVER returns a stale approvedVersionId when status is PERLU_REAPPROVAL, PERLU_REVISI, or DRAFT.
 * 2. When status === APPROVED, returns approvedVersionId ONLY if it matches latestVersionId and is valid.
 * 3. When status === SUBMITTED or LULUS_REVIEW, returns submittedVersionId.
 * 4. Otherwise returns currentEditableVersionId (the active working draft).
 */
export function getActiveOrApprovedVersion(state: RisalahWorkflowState): RisalahVersionRecord {
  if (
    state.status === 'APPROVED' &&
    state.approvedVersionId &&
    state.approvedVersionId === state.latestVersionId &&
    state.versions[state.approvedVersionId]
  ) {
    return state.versions[state.approvedVersionId];
  }

  if (
    (state.status === 'SUBMITTED' || state.status === 'LULUS_REVIEW') &&
    state.submittedVersionId &&
    state.versions[state.submittedVersionId]
  ) {
    return state.versions[state.submittedVersionId];
  }

  if (state.versions[state.currentEditableVersionId]) {
    return state.versions[state.currentEditableVersionId];
  }

  return state.versions[state.latestVersionId];
}

/**
 * Returns the latest Facilitator review specifically for the given versionId (by sequence).
 * NEVER uses .some() across historical reviews.
 */
export function getLatestFacilitatorReview(
  state: RisalahWorkflowState,
  versionId: string
): FacilitatorReviewRecord | null {
  const matching = state.facilitatorReviews.filter(r => r.versionId === versionId);
  if (matching.length === 0) return null;
  return matching.reduce((latest, cur) => (cur.sequence >= latest.sequence ? cur : latest), matching[0]);
}

/**
 * Returns the latest Dept Head approval record specifically for the given versionId.
 */
export function getLatestDeptHeadApproval(
  state: RisalahWorkflowState,
  versionId: string
): DeptHeadApprovalRecord | null {
  const matching = state.deptHeadApprovals.filter(a => a.versionId === versionId);
  if (matching.length === 0) return null;
  return matching.reduce((latest, cur) => (cur.sequence >= latest.sequence ? cur : latest), matching[0]);
}

/**
 * Evaluates whether Department Head is strictly permitted to approve a specific versionId.
 */
export function canDeptHeadApprove(
  state: RisalahWorkflowState,
  versionId: string
): { allowed: boolean; reason?: string; latestFacilitatorReview: FacilitatorReviewRecord | null } {
  const version = state.versions[versionId];
  if (!version) {
    return {
      allowed: false,
      reason: `Versi "${versionId}" tidak ditemukan.`,
      latestFacilitatorReview: null
    };
  }

  if (!version.isFrozen) {
    return {
      allowed: false,
      reason: 'Department Head hanya dapat menyetujui snapshot versi yang sudah diajukan (frozen).',
      latestFacilitatorReview: null
    };
  }

  if (!verifyVersionSnapshotIntegrity(version)) {
    return {
      allowed: false,
      reason: 'Integritas snapshot versi gagal diverifikasi (hash payload tidak sesuai).',
      latestFacilitatorReview: null
    };
  }

  if (state.status === 'PERLU_REAPPROVAL') {
    return {
      allowed: false,
      reason: 'Dokumen berada dalam status PERLU_REAPPROVAL. Ajukan versi baru dan selesaikan review Fasilitator terlebih dahulu.',
      latestFacilitatorReview: null
    };
  }

  if (state.submittedVersionId !== versionId) {
    return {
      allowed: false,
      reason: `Versi "${versionId}" bukan versi pengajuan aktif (${state.submittedVersionId ?? 'tidak ada'}).`,
      latestFacilitatorReview: null
    };
  }

  const latestReview = getLatestFacilitatorReview(state, versionId);
  if (!latestReview) {
    return {
      allowed: false,
      reason: 'Belum ada review Fasilitator untuk versi pengajuan ini.',
      latestFacilitatorReview: null
    };
  }

  if (latestReview.decision !== 'LULUS_REVIEW') {
    return {
      allowed: false,
      reason: `Keputusan review Fasilitator terbaru untuk versi ini adalah "${latestReview.decision}", bukan LULUS_REVIEW.`,
      latestFacilitatorReview: latestReview
    };
  }

  if (state.status === 'PERLU_REVISI') {
    return {
      allowed: false,
      reason: 'Status workflow saat ini adalah PERLU_REVISI. Approval Department Head diblokir.',
      latestFacilitatorReview: latestReview
    };
  }

  return {
    allowed: true,
    latestFacilitatorReview: latestReview
  };
}

/**
 * Saves working draft changes into the workflow state WITHOUT ever mutating any frozen,
 * submitted, or approved snapshot.
 *
 * - If editing after APPROVED: transitions status to PERLU_REAPPROVAL, clears active
 *   approvedVersionId (while retaining historicalApprovedVersionIds), and forks a new editable version.
 * - If currentEditableVersion is frozen (e.g., after SUBMITTED / PERLU_REVISI): forks a new editable version.
 * - Automatically detects direct & cascading entity dependency impacts against the previous snapshot.
 */
export function saveWorkingDraft(
  state: RisalahWorkflowState,
  nextPayload: RisalahRawPayload,
  actor: WorkflowActor
): RisalahWorkflowState {
  const now = new Date().toISOString();
  const currentEditable = state.versions[state.currentEditableVersionId];
  const nextCloned = deepClone(nextPayload);
  const nextHash = computeStableFingerprint(nextCloned);

  // No-op if content is identical to current mutable working version
  if (currentEditable && !currentEditable.isFrozen && currentEditable.contentHash === nextHash) {
    return state;
  }

  const nextDomainSnapshot = normalizeRisalahToDomain(nextCloned);
  const prevSnapshot = currentEditable?.domainSnapshot;

  // Determine if we must fork a new editable version
  const mustFork =
    !currentEditable ||
    currentEditable.isFrozen ||
    state.status === 'APPROVED' ||
    state.status === 'SUBMITTED' ||
    state.status === 'LULUS_REVIEW' ||
    state.status === 'PERLU_REVISI';

  const maxVersionNum = Object.values(state.versions).reduce(
    (max, v) => Math.max(max, v.versionNumber),
    0
  );

  if (mustFork) {
    const wasApproved = state.status === 'APPROVED' || Boolean(state.approvedVersionId);
    const prevApprovedId =
      state.approvedVersionId ??
      (state.historicalApprovedVersionIds.length > 0
        ? state.historicalApprovedVersionIds[state.historicalApprovedVersionIds.length - 1]
        : null);

    const nextStatus = wasApproved ? 'PERLU_REAPPROVAL' : 'DRAFT';
    const nextVersionNumber = maxVersionNum + 1;
    const newVersion = buildVersionRecord({
      versionNumber: nextVersionNumber,
      status: nextStatus,
      rawPayload: nextCloned,
      parentVersionId: currentEditable?.versionId ?? state.latestVersionId,
      previousApprovedVersionId: prevApprovedId,
      isFrozen: false,
      timestamp: now
    });

    const historicalApproved = state.approvedVersionId
      ? Array.from(new Set([...state.historicalApprovedVersionIds, state.approvedVersionId]))
      : [...state.historicalApprovedVersionIds];

    const updatedDependencies = prevSnapshot
      ? detectCascadingImpacts(prevSnapshot, nextDomainSnapshot, newVersion.versionId, state.dependencies, actor)
      : state.dependencies;

    return {
      ...state,
      status: nextStatus,
      latestVersionId: newVersion.versionId,
      currentEditableVersionId: newVersion.versionId,
      // Editing after approval invalidates active approval eligibility; old approval stays historical only!
      approvedVersionId: wasApproved ? null : state.approvedVersionId,
      historicalApprovedVersionIds: historicalApproved,
      versions: {
        ...state.versions,
        [newVersion.versionId]: newVersion
      },
      dependencies: updatedDependencies,
      auditLog: [
        ...state.auditLog,
        {
          auditId: generateStableId('aud'),
          timestamp: now,
          action: wasApproved ? 'EDIT_AFTER_APPROVAL_REQUIRES_REAPPROVAL' : 'FORK_NEW_DRAFT_VERSION',
          versionId: newVersion.versionId,
          actorId: actor.actorId,
          actorName: actor.actorName,
          actorRole: actor.role,
          detail: wasApproved
            ? `Perubahan pasca-approval membuat versi baru v${nextVersionNumber} (${newVersion.versionId}) dengan status PERLU_REAPPROVAL. Versi disetujui sebelumnya (${prevApprovedId}) dipertahankan sebagai arsip historis.`
            : `Membuat draft versi baru v${nextVersionNumber} (${newVersion.versionId}) dari versi ${currentEditable?.versionId ?? 'awal'} tanpa mengubah snapshot sebelumnya.`
        }
      ]
    };
  }

  // Update existing mutable draft version in place (never frozen)
  const updatedVersion: RisalahVersionRecord = {
    ...currentEditable,
    updatedAt: now,
    contentHash: nextHash,
    rawPayload: nextCloned,
    domainSnapshot: nextDomainSnapshot
  };

  const updatedDependencies = prevSnapshot
    ? detectCascadingImpacts(prevSnapshot, nextDomainSnapshot, updatedVersion.versionId, state.dependencies, actor)
    : state.dependencies;

  return {
    ...state,
    versions: {
      ...state.versions,
      [updatedVersion.versionId]: updatedVersion
    },
    dependencies: updatedDependencies
  };
}

/**
 * Submits the current working draft for review by creating an immutable, deep-frozen snapshot.
 */
export function submitVersionForReview(
  state: RisalahWorkflowState,
  actor: WorkflowActor
): { ok: boolean; error?: string; state: RisalahWorkflowState; submittedVersion?: RisalahVersionRecord } {
  const editable = state.versions[state.currentEditableVersionId];
  if (!editable) {
    return { ok: false, error: 'Versi draft aktif tidak ditemukan.', state };
  }

  const now = new Date().toISOString();
  // Create a completely detached, frozen snapshot of the submitted payload
  const frozenPayload = deepClone(editable.rawPayload);
  const frozenSnapshot: RisalahVersionRecord = deepFreeze({
    ...editable,
    status: 'SUBMITTED' as const,
    updatedAt: now,
    submittedAt: now,
    frozenAt: now,
    isFrozen: true,
    contentHash: computeStableFingerprint(frozenPayload),
    rawPayload: frozenPayload,
    domainSnapshot: normalizeRisalahToDomain(frozenPayload)
  }) as RisalahVersionRecord;

  const nextState: RisalahWorkflowState = {
    ...state,
    status: 'SUBMITTED',
    latestVersionId: frozenSnapshot.versionId,
    submittedVersionId: frozenSnapshot.versionId,
    // Keep active approvedVersionId null while a newly submitted version awaits approval
    approvedVersionId: null,
    versions: {
      ...state.versions,
      [frozenSnapshot.versionId]: frozenSnapshot
    },
    auditLog: [
      ...state.auditLog,
      {
        auditId: generateStableId('aud'),
        timestamp: now,
        action: 'SUBMIT_VERSION_SNAPSHOT',
        versionId: frozenSnapshot.versionId,
        actorId: actor.actorId,
        actorName: actor.actorName,
        actorRole: actor.role,
        detail: `Versi v${frozenSnapshot.versionNumber} (${frozenSnapshot.versionId}) diajukan untuk review dan dikunci sebagai snapshot immutable (hash: ${frozenSnapshot.contentHash}).`
      }
    ]
  };

  return { ok: true, state: nextState, submittedVersion: frozenSnapshot };
}

/**
 * Records a Facilitator review explicitly bound to a submitted versionId.
 */
export function recordFacilitatorReview(
  state: RisalahWorkflowState,
  params: {
    versionId: string;
    decision: FacilitatorDecision;
    actor: WorkflowActor;
    comment: string;
  }
): { ok: boolean; error?: string; state: RisalahWorkflowState; review?: FacilitatorReviewRecord } {
  if (params.actor.role !== 'FACILITATOR') {
    return {
      ok: false,
      error: `Hanya peran FACILITATOR yang dapat memberikan keputusan review Fasilitator (peran saat ini: ${params.actor.role}).`,
      state
    };
  }

  const version = state.versions[params.versionId];
  if (!version || !version.isFrozen) {
    return {
      ok: false,
      error: `Versi "${params.versionId}" belum diajukan sebagai snapshot resmi.`,
      state
    };
  }

  if (state.submittedVersionId !== params.versionId) {
    return {
      ok: false,
      error: `Review Fasilitator harus ditujukan ke versi pengajuan aktif (${state.submittedVersionId ?? 'tidak ada'}), bukan "${params.versionId}".`,
      state
    };
  }

  const now = new Date().toISOString();
  const nextSeq =
    state.facilitatorReviews.reduce((max, r) => Math.max(max, r.sequence), 0) + 1;

  const review: FacilitatorReviewRecord = {
    reviewId: generateStableId('frev'),
    sequence: nextSeq,
    versionId: params.versionId,
    decision: params.decision,
    reviewerId: params.actor.actorId,
    reviewerName: params.actor.actorName,
    reviewerRole: 'FACILITATOR',
    comment: (params.comment ?? '').trim(),
    timestamp: now
  };

  const nextStatus = params.decision === 'LULUS_REVIEW' ? 'LULUS_REVIEW' : 'PERLU_REVISI';
  const nextState: RisalahWorkflowState = {
    ...state,
    status: nextStatus,
    // If Facilitator issues PERLU_REVISI, ensure approvedVersionId cannot be active
    approvedVersionId: params.decision === 'PERLU_REVISI' ? null : state.approvedVersionId,
    facilitatorReviews: [...state.facilitatorReviews, review],
    auditLog: [
      ...state.auditLog,
      {
        auditId: generateStableId('aud'),
        timestamp: now,
        action: `FACILITATOR_${params.decision}`,
        versionId: params.versionId,
        actorId: params.actor.actorId,
        actorName: params.actor.actorName,
        actorRole: params.actor.role,
        detail: `Fasilitator menetapkan ${params.decision} pada versi v${version.versionNumber} (${params.versionId})${review.comment ? `: ${review.comment}` : '.'}`
      }
    ]
  };

  return { ok: true, state: nextState, review };
}

/**
 * Records a Department Head approval or rejection bound explicitly to versionId.
 * Strictly enforces canDeptHeadApprove() when decision === 'APPROVED'.
 */
export function recordDeptHeadApproval(
  state: RisalahWorkflowState,
  params: {
    versionId: string;
    decision: DeptHeadDecision;
    actor: WorkflowActor;
    comment: string;
  }
): { ok: boolean; error?: string; state: RisalahWorkflowState; approval?: DeptHeadApprovalRecord } {
  if (params.actor.role !== 'DEPT_HEAD') {
    return {
      ok: false,
      error: `Hanya peran DEPT_HEAD yang dapat memberikan keputusan approval Department Head (peran saat ini: ${params.actor.role}).`,
      state
    };
  }

  const version = state.versions[params.versionId];
  if (!version) {
    return { ok: false, error: `Versi "${params.versionId}" tidak ditemukan.`, state };
  }

  let facilitatorReviewId: string | null = null;
  if (params.decision === 'APPROVED') {
    const eligibility = canDeptHeadApprove(state, params.versionId);
    if (!eligibility.allowed) {
      return {
        ok: false,
        error: eligibility.reason || 'Approval Department Head tidak diizinkan pada kondisi saat ini.',
        state
      };
    }
    facilitatorReviewId = eligibility.latestFacilitatorReview?.reviewId ?? null;
  } else {
    if (state.submittedVersionId !== params.versionId) {
      return {
        ok: false,
        error: `Penolakan harus ditujukan pada versi pengajuan aktif (${state.submittedVersionId ?? 'tidak ada'}).`,
        state
      };
    }
  }

  const now = new Date().toISOString();
  const nextSeq =
    state.deptHeadApprovals.reduce((max, a) => Math.max(max, a.sequence), 0) + 1;

  const approval: DeptHeadApprovalRecord = {
    approvalId: generateStableId('dhap'),
    sequence: nextSeq,
    versionId: params.versionId,
    decision: params.decision,
    approverId: params.actor.actorId,
    approverName: params.actor.actorName,
    approverRole: 'DEPT_HEAD',
    facilitatorReviewId,
    comment: (params.comment ?? '').trim(),
    timestamp: now
  };

  if (params.decision === 'APPROVED') {
    const approvedVersion: RisalahVersionRecord = deepFreeze({
      ...deepClone(version),
      status: 'APPROVED' as const,
      approvedAt: now,
      isFrozen: true
    }) as RisalahVersionRecord;

    const historicalApproved = Array.from(
      new Set([...state.historicalApprovedVersionIds, params.versionId])
    );

    const nextState: RisalahWorkflowState = {
      ...state,
      status: 'APPROVED',
      approvedVersionId: params.versionId,
      historicalApprovedVersionIds: historicalApproved,
      versions: {
        ...state.versions,
        [params.versionId]: approvedVersion
      },
      deptHeadApprovals: [...state.deptHeadApprovals, approval],
      auditLog: [
        ...state.auditLog,
        {
          auditId: generateStableId('aud'),
          timestamp: now,
          action: 'DEPT_HEAD_APPROVED',
          versionId: params.versionId,
          actorId: params.actor.actorId,
          actorName: params.actor.actorName,
          actorRole: params.actor.role,
          detail: `Department Head menyetujui versi v${version.versionNumber} (${params.versionId}) berdasarkan review Fasilitator ${facilitatorReviewId}.`
        }
      ]
    };

    return { ok: true, state: nextState, approval };
  }

  const nextState: RisalahWorkflowState = {
    ...state,
    status: 'PERLU_REVISI',
    approvedVersionId: null,
    deptHeadApprovals: [...state.deptHeadApprovals, approval],
    auditLog: [
      ...state.auditLog,
      {
        auditId: generateStableId('aud'),
        timestamp: now,
        action: 'DEPT_HEAD_REJECTED',
        versionId: params.versionId,
        actorId: params.actor.actorId,
        actorName: params.actor.actorName,
        actorRole: params.actor.role,
        detail: `Department Head mengembalikan versi v${version.versionNumber} (${params.versionId}) untuk revisi${approval.comment ? `: ${approval.comment}` : '.'}`
      }
    ]
  };

  return { ok: true, state: nextState, approval };
}

/**
 * Persists workflow state to browser localStorage safely.
 */
export function saveWorkflowStateToStorage(state: RisalahWorkflowState): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    const key = getWorkflowStorageKey(state.participationId, state.projectId);
    window.localStorage.setItem(key, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/**
 * Hydrates workflow state from localStorage, re-freezing all frozen snapshots to preserve runtime immutability.
 */
export function loadWorkflowStateFromStorage(
  participationId: string,
  projectId: string
): RisalahWorkflowState | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const key = getWorkflowStorageKey(participationId, projectId);
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RisalahWorkflowState;
    if (!parsed || typeof parsed !== 'object' || !parsed.versions || !parsed.latestVersionId) {
      return null;
    }

    const hydratedVersions: Record<string, RisalahVersionRecord> = {};
    for (const [vid, ver] of Object.entries(parsed.versions)) {
      const normalizedVer: RisalahVersionRecord = {
        ...ver,
        domainSnapshot: normalizeRisalahToDomain(ver.rawPayload)
      };
      hydratedVersions[vid] = normalizedVer.isFrozen
        ? (deepFreeze(normalizedVer) as RisalahVersionRecord)
        : normalizedVer;
    }

    return {
      ...parsed,
      versions: hydratedVersions,
      historicalApprovedVersionIds: Array.isArray(parsed.historicalApprovedVersionIds)
        ? parsed.historicalApprovedVersionIds
        : [],
      facilitatorReviews: Array.isArray(parsed.facilitatorReviews) ? parsed.facilitatorReviews : [],
      deptHeadApprovals: Array.isArray(parsed.deptHeadApprovals) ? parsed.deptHeadApprovals : [],
      dependencies: Array.isArray(parsed.dependencies) ? parsed.dependencies : [],
      auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : []
    };
  } catch {
    return null;
  }
}
