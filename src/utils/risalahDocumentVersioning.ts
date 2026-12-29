// src/utils/risalahDocumentVersioning.ts
// Shared Single Active File + Version History + Consolidated Review Status engine for AICON 2027 Risalah 8-Step.
// Used consistently across Circle Workspace, Facilitator, and Committee Dashboards.

import type { GasEvidenceFile, GasReviewRecord } from '../services/gasApi';
import type { WorkspaceMockConfig } from '../data/mockCircleWorkspace';
import type { BelumApproveSubStatus, CanonicalStepStatus } from '../types/risalahDomain';

export type DocumentVersionStatus = 'ACTIVE' | 'SUPERSEDED';

export type DocumentReviewStatus =
  | 'BELUM_DIUNGGAH'
  | 'MENUNGGU_REVIEW'
  | 'PERLU_REVISI'
  | 'REVISI_DIUNGGAH'
  | 'DISETUJUI';

/**
 * Authoritative consolidated aggregate status for each of the 8 Risalah Steps.
 * Every Step always resolves to exactly one of these four states.
 */
export type ConsolidatedStepStatus =
  | 'BELUM_DIUNGGAH'
  | 'MENUNGGU_REVIEW'
  | 'PERLU_REVISI'
  | 'DISETUJUI';

export type ReviewerRoleKey = 'FACILITATOR' | 'COMMITTEE' | 'OTHER';

export type FacilitatorVersionReviewStatus =
  | 'BELUM_DIUNGGAH'
  | 'MENUNGGU_REVIEW'
  | 'PERLU_REVISI'
  | 'LULUS_REVIEW';

export interface FacilitatorVersionReviewState {
  status: FacilitatorVersionReviewStatus;
  /** True when this exact document version is currently approved (Lulus Review) and not invalidated by cascade. */
  isApproved: boolean;
  /** Legacy alias kept for compatibility; false because Perlu Revisi is always allowed on uploaded steps. */
  isLocked: boolean;
  canRequestRevision: boolean;
  canApprove: boolean;
  /** True when a prior approval on this version was automatically returned to Menunggu Review due to an earlier step revision. */
  wasResetByCascade: boolean;
  /** Earliest/triggering prior step number that invalidated this step's approval, if identifiable. */
  resetByStep: number | null;
  approvalRecord: NormalizedReviewItem | null;
  latestRevisionRecord: NormalizedReviewItem | null;
  revisionCount: number;
}

export type FeedbackResolutionStatus = 'UNRESOLVED' | 'RESOLVED' | 'INFO';

export interface RisalahStepMeta {
  step: number;
  phase: 'PLAN' | 'DO' | 'CHECK' | 'ACTION';
  title: string;
}

export const RISALAH_EIGHT_STEPS: RisalahStepMeta[] = [
  { step: 1, phase: 'PLAN', title: 'Menentukan Tema' },
  { step: 2, phase: 'PLAN', title: 'Analisis Kondisi yang Ada' },
  { step: 3, phase: 'PLAN', title: 'Menetapkan Target' },
  { step: 4, phase: 'PLAN', title: 'Analisis Sebab Akibat' },
  { step: 5, phase: 'PLAN', title: 'Rencana Penanggulangan' },
  { step: 6, phase: 'DO', title: 'Penerapan Program' },
  { step: 7, phase: 'CHECK', title: 'Evaluasi Hasil' },
  { step: 8, phase: 'ACTION', title: 'Standarisasi dan Rencana ke Depan' }
];

export interface RawDocumentRecord {
  id?: string;
  evidenceId?: string;
  step?: number;
  label?: string;
  documentType?: string;
  fileId?: string;
  driveFileId?: string;
  fileName: string;
  mimeType?: string;
  sizeBytes?: number;
  viewUrl?: string;
  driveViewUrl?: string;
  uploadedBy?: string;
  uploadedAt?: string;
}

export interface NormalizedReviewItem {
  id: string;
  step: number;
  /** True when this review record explicitly targets the Abstrak finalization stage (not Steps 1..8 and not general admin notes). */
  isAbstrak?: boolean;
  reviewerRoleKey: ReviewerRoleKey;
  reviewerRole: string;
  reviewerName: string;
  decision: 'APPROVED' | 'LULUS_REVIEW' | 'PERLU_REVISI' | 'REJECTED' | 'MENUNGGU_REVIEW' | 'NOTE';
  comment: string;
  timestamp: string;
  timestampMs: number;
  versionTagHint: string | null;
  evidenceIdHint: string | null;
}

export interface RisalahDocumentVersion {
  id: string;
  step: number;
  documentTypeKey: string;
  documentTypeLabel: string;
  versionNumber: number;
  versionTag: string; // e.g. "V1", "V2", "V3"
  versionStatus: DocumentVersionStatus;
  reviewStatus: DocumentReviewStatus;
  associatedReviews: NormalizedReviewItem[];
  fileId: string;
  fileName: string;
  mimeType: string;
  fileTypeLabel: string; // e.g. "PDF", "PPTX", "PPT"
  sizeBytes: number;
  viewUrl: string;
  uploadedBy: string;
  uploadedAt: string;
  uploadedAtMs: number;
}

export interface DocumentTypeGroup {
  step: number;
  documentTypeKey: string;
  documentTypeLabel: string;
  activeVersion: RisalahDocumentVersion;
  /** Sorted newest first (Vn ... V1) */
  versions: RisalahDocumentVersion[];
  totalVersions: number;
}

export interface StepReviewHistoryItem extends NormalizedReviewItem {
  /** Historical status recorded by this specific review event (distinct from current aggregate Step status). */
  historicalStatus: 'DISETUJUI' | 'PERLU_REVISI' | 'CATATAN';
  /** Document version tag associated with this review event, if identifiable. */
  associatedVersionTag: string | null;
  /** Resolution state: revision requests stay UNRESOLVED until explicitly approved/resolved by review workflow. */
  resolutionStatus: FeedbackResolutionStatus;
  resolvedBy?: string;
  resolvedRole?: string;
  resolvedAt?: string;
  resolvedOnVersionTag?: string | null;
}

export interface ReviewerFeedbackGroup {
  reviewerKey: string;
  reviewerName: string;
  reviewerRole: string;
  reviewerRoleKey: ReviewerRoleKey;
  latestFeedback: StepReviewHistoryItem;
  items: StepReviewHistoryItem[];
}

export interface ConsolidatedStepReview {
  step: number;
  phase: 'PLAN' | 'DO' | 'CHECK' | 'ACTION';
  stepTitle: string;
  /** Exactly one authoritative current aggregate status for this Step. */
  aggregateStatus: ConsolidatedStepStatus;
  hasUploadedDocument: boolean;
  activeVersion: RisalahDocumentVersion | null;
  totalVersions: number;
  /** True when a revised document was uploaded after a revision request and awaits reviewer re-evaluation. */
  hasNewRevisionAwaitingReview: boolean;
  /** All historical review records for this Step, sorted newest first (read-only audit trail). */
  allReviews: StepReviewHistoryItem[];
  /** All currently unresolved revision feedback items, sorted newest first. */
  unresolvedFeedbacks: StepReviewHistoryItem[];
  /** Unresolved feedback grouped by reviewer (preserves multi-reviewer feedback clarity). */
  unresolvedByReviewer: ReviewerFeedbackGroup[];
  /** Most prominent actionable feedback for quick scanning on the Step card. */
  latestActionableFeedback: StepReviewHistoryItem | null;
  /** Latest approval record (for approved Step metadata). */
  latestApprovalRecord: StepReviewHistoryItem | null;
  /** Latest non-decisive informational note (if any). */
  latestNoteRecord: StepReviewHistoryItem | null;
}

export interface ConsolidatedReviewSummary {
  totalSteps: 8;
  approvedCount: number;
  revisionRequiredCount: number;
  awaitingReviewCount: number;
  notUploadedCount: number;
}

export interface ConsolidatedReviewResult {
  /** Guaranteed length 8, ordered Step 1..8, each Step appearing exactly once. */
  steps: ConsolidatedStepReview[];
  summary: ConsolidatedReviewSummary;
  /** Non-step-specific administrative/registration review notes (step === 0), kept separate from the 8-step counts. */
  generalReviews: StepReviewHistoryItem[];
}

export const PRIMARY_DOCUMENT_TYPE_KEY = 'DOKUMEN_RISALAH';
export const PRIMARY_DOCUMENT_TYPE_LABEL = 'Dokumen Risalah';

export const ABSTRAK_STEP_NUMBER = 0;
export const ABSTRAK_DOCUMENT_TYPE_KEY = 'ABSTRAK';
export const ABSTRAK_DOCUMENT_TYPE_LABEL = 'Abstrak';
export const ABSTRAK_APPROVAL_LOCK_MESSAGE =
  'Abstrak dapat direview dan disetujui setelah seluruh Step 1–8 memperoleh Lulus Approve.';

/**
 * Identifies whether a raw evidence file represents the QCC Finalization Abstrak document
 * (strictly separated from Risalah Step 1..8 documents).
 */
export function isStepVideoFile(raw: Partial<RawDocumentRecord> | null | undefined): boolean {
  if (!raw) return false;
  const label = String(raw.label || '').trim().toUpperCase();
  const docType = String(raw.documentType || '').trim().toUpperCase();
  const mime = String(raw.mimeType || '').trim().toLowerCase();
  const fileName = String(raw.fileName || '').trim().toLowerCase();
  const evId = String(raw.evidenceId || raw.id || '').trim().toUpperCase();
  if (label === 'STEP_VIDEO' || docType === 'STEP_VIDEO') return true;
  if (evId.startsWith('VID-')) return true;
  if (mime.startsWith('video/')) return true;
  if (/\.(mp4|mov|webm|m4v|mkv|avi)$/i.test(fileName)) return true;
  return false;
}

export function filterDocumentEvidenceFiles<T extends Partial<RawDocumentRecord>>(files: T[]): T[] {
  return (files || []).filter((raw) => !isStepVideoFile(raw));
}

export function isAbstrakDocument(raw: Partial<RawDocumentRecord> | null | undefined): boolean {
  if (!raw || isStepVideoFile(raw)) return false;
  const rawStep = raw.step;
  const hasExplicitStep = rawStep !== undefined && rawStep !== null && String(rawStep).trim() !== '';
  const stepNum = hasExplicitStep ? Number(rawStep) : Number.NaN;
  const descriptor = `${String(raw.documentType || '')} ${String(raw.label || '')}`.trim();

  if (/\babstrak\b/i.test(descriptor)) {
    return stepNum === ABSTRAK_STEP_NUMBER || Number.isNaN(stepNum);
  }
  return stepNum === ABSTRAK_STEP_NUMBER;
}

export function buildAbstrakUploadLabel(): string {
  return 'Abstrak - Finalisasi QCC';
}

export function buildAbstrakReviewStepLabel(versionTag: string): string {
  const cleanTag = String(versionTag || 'V1').trim().toUpperCase();
  return `Abstrak (${cleanTag}) - Finalisasi QCC`;
}

export function isPresentationFile(fileName: string, mimeType = ''): boolean {
  const lower = String(fileName || '').toLowerCase();
  const mime = String(mimeType || '').toLowerCase();
  return (
    lower.endsWith('.ppt') ||
    lower.endsWith('.pptx') ||
    mime.includes('presentation') ||
    mime.includes('powerpoint')
  );
}

export function getFileTypeLabel(fileName: string, mimeType = ''): string {
  const lower = String(fileName || '').toLowerCase();
  if (lower.endsWith('.pptx')) return 'PPTX';
  if (lower.endsWith('.ppt')) return 'PPT';
  if (lower.endsWith('.pdf') || String(mimeType || '').toLowerCase().includes('pdf')) return 'PDF';
  if (isPresentationFile(fileName, mimeType)) return 'PPT';
  return 'DOKUMEN';
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDateTimeId(iso?: string): string {
  if (!iso) return '-';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return String(iso);
  return parsed.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export function formatDateShortId(iso?: string): string {
  if (!iso) return '-';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return String(iso);
  return parsed.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

function isLegacyRemovedReviewerRole(rawRole: string, rawRecordType?: string): boolean {
  const upperRole = String(rawRole || '').toUpperCase();
  const upperType = String(rawRecordType || '').toUpperCase();
  return (
    upperRole.includes('DEPT_HEAD') ||
    upperRole.includes('DEPT HEAD') ||
    upperRole.includes('DEPT. HEAD') ||
    upperRole.includes('DEPARTMENT HEAD') ||
    upperRole.includes('SPONSOR') ||
    upperType.includes('DEPT_HEAD')
  );
}

function resolveReviewerRoleKey(rawRole: string): ReviewerRoleKey {
  const upper = String(rawRole || '').toUpperCase();
  if (upper.includes('COMMITTEE') || upper.includes('KOMITE')) return 'COMMITTEE';
  if (upper.includes('FACILITATOR') || upper.includes('FASILITATOR')) return 'FACILITATOR';
  return 'OTHER';
}

/**
 * Workflow approval authority hierarchy:
 * Facilitator (1) < Committee (2)
 * Higher-authority explicit approval can resolve lower-authority revision requests;
 * lower-authority approval cannot override an unresolved higher-authority revision request.
 */
function getReviewerAuthorityTier(roleKey: ReviewerRoleKey): number {
  switch (roleKey) {
    case 'COMMITTEE':
      return 2;
    case 'FACILITATOR':
      return 1;
    default:
      return 1;
  }
}

function isApprovalDecision(decision: NormalizedReviewItem['decision']): boolean {
  return decision === 'APPROVED' || decision === 'LULUS_REVIEW';
}

function isRevisionDecision(decision: NormalizedReviewItem['decision']): boolean {
  return decision === 'PERLU_REVISI' || decision === 'REJECTED';
}

function isResetToAwaitingDecision(decision: NormalizedReviewItem['decision']): boolean {
  return decision === 'MENUNGGU_REVIEW';
}

function canApprovalResolveRevision(
  revisionItem: NormalizedReviewItem,
  approvalItem: NormalizedReviewItem
): boolean {
  if (!isApprovalDecision(approvalItem.decision)) return false;
  if (approvalItem.reviewerRoleKey === revisionItem.reviewerRoleKey) return true;
  return (
    getReviewerAuthorityTier(approvalItem.reviewerRoleKey) >
    getReviewerAuthorityTier(revisionItem.reviewerRoleKey)
  );
}

/**
 * Resolves a canonical document type key & display label for a file upload.
 * All uploads per step unify cleanly under the primary "Dokumen Risalah" type.
 */
export function normalizeDocumentType(
  step: number,
  rawLabel?: string,
  explicitDocumentType?: string
): { key: string; label: string } {
  const explicit = String(explicitDocumentType || '').trim();
  let candidate = explicit;

  if (!candidate) {
    const label = String(rawLabel || '').trim();
    if (label.includes('::')) {
      const parts = label.split('::');
      candidate = parts[parts.length - 1].trim();
    } else if (
      !label ||
      /^evidence$/i.test(label) ||
      /^step\s*\d+\s*evidence$/i.test(label) ||
      /^step\s*\d+\s*[-–—:]/i.test(label) ||
      /^revisi\s+risalah/i.test(label) ||
      /^dokumen\s+risalah$/i.test(label)
    ) {
      candidate = PRIMARY_DOCUMENT_TYPE_LABEL;
    } else {
      candidate = label;
    }
  }

  if (!candidate || /^dokumen\s+risalah$/i.test(candidate)) {
    return {
      key: PRIMARY_DOCUMENT_TYPE_KEY,
      label: PRIMARY_DOCUMENT_TYPE_LABEL
    };
  }

  const normalizedKey = candidate
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  if (!normalizedKey || normalizedKey === `STEP_${step}` || normalizedKey === PRIMARY_DOCUMENT_TYPE_KEY) {
    return {
      key: PRIMARY_DOCUMENT_TYPE_KEY,
      label: PRIMARY_DOCUMENT_TYPE_LABEL
    };
  }

  return {
    key: PRIMARY_DOCUMENT_TYPE_KEY,
    label: PRIMARY_DOCUMENT_TYPE_LABEL
  };
}

/**
 * Builds the GAS upload label preserving step context and document type.
 */
export function buildUploadLabel(step: number, stepTitle: string, documentTypeLabel: string): string {
  const cleanType = documentTypeLabel.trim();
  if (!cleanType || /^dokumen\s+risalah$/i.test(cleanType)) {
    return `Step ${step} - ${stepTitle}`;
  }
  return `Step ${step} :: ${cleanType}`;
}

function parseTimestampMs(raw?: string): number {
  if (!raw) return 0;
  const direct = new Date(raw).getTime();
  if (!Number.isNaN(direct)) return direct;

  // Handle common Indonesian month names e.g. "15 Apr 2026" or "07 Des 2026, 16:45 WIB"
  const monthMap: Record<string, string> = {
    jan: 'Jan',
    feb: 'Feb',
    mar: 'Mar',
    apr: 'Apr',
    mei: 'May',
    jun: 'Jun',
    jul: 'Jul',
    agu: 'Aug',
    agt: 'Aug',
    sep: 'Sep',
    okt: 'Oct',
    nov: 'Nov',
    des: 'Dec'
  };
  const cleaned = String(raw)
    .replace(/\bWIB\b|\bWITA\b|\bWIT\b/gi, '')
    .replace(/\b(jan|feb|mar|apr|mei|jun|jul|agu|agt|sep|okt|nov|des)\b/gi, (m) => monthMap[m.toLowerCase()] || m)
    .trim();
  const parsed = new Date(cleaned).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function normalizeGasReviews(reviews: GasReviewRecord[]): NormalizedReviewItem[] {
  return (reviews || [])
    .filter((r) => !isLegacyRemovedReviewerRole(r.actorRole, r.recordType))
    .map((r, idx) => {
      const versionText = String(r.versionId || '');
      const stepMatch = versionText.match(/Step\s*(\d)/i);
      const isAbstrak = !stepMatch && /\babstrak\b/i.test(versionText);
      const versionTagMatch = versionText.match(/\b(V\d+)\b/i);
      const evdMatch = versionText.match(/\b(EVD-\d+)\b/i);
      const decRaw = String(r.decision || '').toUpperCase();
      const decision: NormalizedReviewItem['decision'] =
        decRaw === 'APPROVED'
          ? 'APPROVED'
          : decRaw === 'LULUS_REVIEW'
            ? 'LULUS_REVIEW'
            : decRaw === 'PERLU_REVISI'
              ? 'PERLU_REVISI'
              : decRaw === 'REJECTED'
                ? 'REJECTED'
                : decRaw === 'MENUNGGU_REVIEW' || decRaw === 'RESET_MENUNGGU_REVIEW'
                  ? 'MENUNGGU_REVIEW'
                  : 'NOTE';

      const roleRaw = String(r.actorRole || '').toUpperCase();
      const reviewerRoleKey = resolveReviewerRoleKey(roleRaw);
      const reviewerRole =
        reviewerRoleKey === 'COMMITTEE'
          ? 'Committee QCC'
          : reviewerRoleKey === 'FACILITATOR'
            ? 'Facilitator QCC'
            : String(r.actorRole || 'Reviewer');

      return {
        id: String(r.recordId || `rev-${idx}`),
        step: stepMatch ? Number(stepMatch[1]) : 0,
        isAbstrak,
        reviewerRoleKey,
        reviewerRole,
        reviewerName: String(r.actorName || reviewerRole),
        decision,
        comment: String(r.comment || ''),
        timestamp: String(r.timestamp || ''),
        timestampMs: parseTimestampMs(r.timestamp),
        versionTagHint: versionTagMatch ? versionTagMatch[1].toUpperCase() : null,
        evidenceIdHint: evdMatch ? evdMatch[1] : null
      };
    });
}

export function normalizeMockReviews(
  feedbacks: WorkspaceMockConfig['reviewFeedbacks'] | undefined
): NormalizedReviewItem[] {
  return (feedbacks || [])
    .filter((f) => !isLegacyRemovedReviewerRole(f.reviewerRole))
    .map((f, idx) => {
      const stepText = String(f.relatedStep || '');
      const stepNum = Number(f.stepNumber || 0);
      const isAbstrak = stepNum === 0 && /\babstrak\b/i.test(stepText);
      const versionTagMatch = stepText.match(/\b(V\d+)\b/i);
      const decision: NormalizedReviewItem['decision'] =
        f.status === 'APPROVED'
          ? 'APPROVED'
          : f.status === 'REVISION_REQUIRED'
            ? 'PERLU_REVISI'
            : 'NOTE';

      return {
        id: String(f.id || `mock-rev-${idx}`),
        step: stepNum,
        isAbstrak,
        reviewerRoleKey: resolveReviewerRoleKey(f.reviewerRole),
        reviewerRole: f.reviewerRole,
        reviewerName: f.reviewerName,
        decision,
        comment: f.message,
        timestamp: f.date,
        timestampMs: parseTimestampMs(f.date),
        versionTagHint: versionTagMatch ? versionTagMatch[1].toUpperCase() : null,
        evidenceIdHint: null
      };
    });
}

/**
 * Evaluates all reviews attached to a single document version using role & authority rules:
 * - Newer revision request supersedes earlier approval.
 * - Informational NOTE never clears a revision request or grants approval.
 * - Lower-tier approval cannot override an unresolved higher-tier revision request.
 */
function resolveVersionReviewStatus(
  associatedReviewsAsc: NormalizedReviewItem[],
  versionNumber: number,
  previousReviewStatus: DocumentReviewStatus | null
): DocumentReviewStatus {
  if (associatedReviewsAsc.length === 0) {
    if (versionNumber > 1 && previousReviewStatus === 'PERLU_REVISI') {
      return 'REVISI_DIUNGGAH';
    }
    return 'MENUNGGU_REVIEW';
  }

  let hasUnresolvedRevision = false;
  let hasEffectiveApproval = false;

  for (let i = 0; i < associatedReviewsAsc.length; i += 1) {
    const rev = associatedReviewsAsc[i];
    if (isResetToAwaitingDecision(rev.decision)) {
      // Cascading status reset returns prior approval on this version back to Menunggu Review
      hasEffectiveApproval = false;
    } else if (isApprovalDecision(rev.decision)) {
      hasEffectiveApproval = true;
    } else if (isRevisionDecision(rev.decision)) {
      const resolvedLaterOnSameVersion = associatedReviewsAsc
        .slice(i + 1)
        .some((later) => canApprovalResolveRevision(rev, later));
      if (!resolvedLaterOnSameVersion) {
        hasUnresolvedRevision = true;
        hasEffectiveApproval = false;
      }
    }
  }

  if (hasUnresolvedRevision) return 'PERLU_REVISI';
  if (hasEffectiveApproval) return 'DISETUJUI';

  // Only NOTE or cascading reset records remain active on this version
  if (versionNumber > 1 && previousReviewStatus === 'PERLU_REVISI') {
    return 'REVISI_DIUNGGAH';
  }
  return 'MENUNGGU_REVIEW';
}

/**
 * Evaluates Facilitator QCC's review workflow state for a single document version:
 * - Menunggu Review: both "Perlu Revisi" and "Lulus Review" enabled (Lulus Review subject to sequential gate).
 * - Perlu Revisi: both "Perlu Revisi" (repeatable) and "Lulus Review" enabled (Lulus Review subject to sequential gate).
 * - Lulus Review: "Perlu Revisi" REMAINS ACTIVE so Facilitator can issue revisions at any time (triggering cascade reset on later steps);
 *   "Lulus Review" is disabled because this version is already approved.
 * - New Document Version: never inherits previous version's approval; starts fresh at Menunggu Review.
 */
export function getFacilitatorVersionReviewState(
  version: RisalahDocumentVersion | null,
  cascadeResetByStep: number | null = null
): FacilitatorVersionReviewState {
  if (!version) {
    return {
      status: 'BELUM_DIUNGGAH',
      isApproved: false,
      isLocked: false,
      canRequestRevision: false,
      canApprove: false,
      wasResetByCascade: false,
      resetByStep: null,
      approvalRecord: null,
      latestRevisionRecord: null,
      revisionCount: 0
    };
  }

  const facReviews = (version.associatedReviews || []).filter(
    (rev) => rev.reviewerRoleKey === 'FACILITATOR'
  );

  let latestDecisionType: 'NONE' | 'LULUS_REVIEW' | 'PERLU_REVISI' | 'MENUNGGU_REVIEW' = 'NONE';
  let latestApprovalRecord: NormalizedReviewItem | null = null;
  let latestRevisionRecord: NormalizedReviewItem | null = null;
  let latestResetRecord: NormalizedReviewItem | null = null;
  let revisionCount = 0;

  for (let i = 0; i < facReviews.length; i += 1) {
    const rev = facReviews[i];
    if (isApprovalDecision(rev.decision)) {
      latestDecisionType = 'LULUS_REVIEW';
      latestApprovalRecord = rev;
    } else if (isRevisionDecision(rev.decision)) {
      latestDecisionType = 'PERLU_REVISI';
      latestRevisionRecord = rev;
      revisionCount += 1;
    } else if (isResetToAwaitingDecision(rev.decision)) {
      latestDecisionType = 'MENUNGGU_REVIEW';
      latestResetRecord = rev;
    }
  }

  if (latestDecisionType === 'LULUS_REVIEW' && latestApprovalRecord) {
    if (cascadeResetByStep !== null) {
      return {
        status: 'MENUNGGU_REVIEW',
        isApproved: false,
        isLocked: false,
        canRequestRevision: true,
        canApprove: true,
        wasResetByCascade: true,
        resetByStep: cascadeResetByStep,
        approvalRecord: null,
        latestRevisionRecord,
        revisionCount
      };
    }

    return {
      status: 'LULUS_REVIEW',
      isApproved: true,
      isLocked: false,
      canRequestRevision: true,
      canApprove: false,
      wasResetByCascade: false,
      resetByStep: null,
      approvalRecord: latestApprovalRecord,
      latestRevisionRecord,
      revisionCount
    };
  }

  if (latestDecisionType === 'PERLU_REVISI') {
    return {
      status: 'PERLU_REVISI',
      isApproved: false,
      isLocked: false,
      canRequestRevision: true,
      canApprove: true,
      wasResetByCascade: false,
      resetByStep: null,
      approvalRecord: null,
      latestRevisionRecord,
      revisionCount
    };
  }

  const parsedResetStep = latestResetRecord
    ? (() => {
        const m = String(latestResetRecord.comment || '').match(/Step\s*(\d)\s+dinyatakan\s+Perlu\s+Revisi/i);
        return m ? Number(m[1]) : null;
      })()
    : null;

  return {
    status: 'MENUNGGU_REVIEW',
    isApproved: false,
    isLocked: false,
    canRequestRevision: true,
    canApprove: true,
    wasResetByCascade: Boolean(latestResetRecord),
    resetByStep: parsedResetStep,
    approvalRecord: null,
    latestRevisionRecord,
    revisionCount
  };
}

export interface FacilitatorSequentialGate {
  /** True when all prior steps (1..step-1) have an active Facilitator LULUS_REVIEW decision. */
  isPriorSequenceApproved: boolean;
  /** Earliest prior step (1..step-1) that has NOT yet obtained Facilitator LULUS_REVIEW, or null if clear. */
  firstBlockingStep: number | null;
  /** All prior steps (1..step-1) that have NOT yet obtained Facilitator LULUS_REVIEW. */
  blockingSteps: number[];
  /** Human-readable explanation when approval is sequentially blocked. */
  lockReason: string | null;
}

export interface EvaluatedFacilitatorStepItem {
  step: number;
  docGroups: DocumentTypeGroup[];
  activeVersion: RisalahDocumentVersion | null;
  facState: FacilitatorVersionReviewState;
  seqGate: FacilitatorSequentialGate;
}

export const TOTAL_RISALAH_STEPS = 8;

/**
 * Centralized Single Source of Truth for Circle 8-Step progress percentage.
 * Strictly calculated from Facilitator-approved steps (Lulus Review):
 *   Progress = (approvedCount / 8) * 100
 * Exact standardized values: 0, 12.5, 25, 37.5, 50, 62.5, 75, 87.5, 100.
 */
export function calculateApprovedProgressPct(approvedCount: number): number {
  const safeCount = Number.isFinite(approvedCount)
    ? Math.max(0, Math.min(TOTAL_RISALAH_STEPS, Math.floor(approvedCount)))
    : 0;
  return (safeCount / TOTAL_RISALAH_STEPS) * 100;
}

/**
 * Centralized average progress percentage across multiple Circles.
 * Preserves 1-decimal precision (e.g. 12.5, 37.5, 62.5, 33.3) consistently across dashboards.
 */
export function calculateAverageProgressPct(progressValues: number[]): number {
  if (!progressValues || progressValues.length === 0) return 0;
  const total = progressValues.reduce((acc, v) => acc + (Number.isFinite(v) ? v : 0), 0);
  return Math.round((total / progressValues.length) * 10) / 10;
}

/**
 * Standardized Indonesian progress percentage formatter across all AICON 2027 roles:
 *   0 -> "0%", 12.5 -> "12,5%", 25 -> "25%", 37.5 -> "37,5%", ..., 100 -> "100%"
 */
export function formatProgressPct(pct: number): string {
  const safe = Number.isFinite(pct) ? Math.max(0, Math.min(100, pct)) : 0;
  const rounded = Math.round(safe * 10) / 10;
  if (Number.isInteger(rounded)) {
    return `${rounded}%`;
  }
  return `${rounded.toFixed(1).replace('.', ',')}%`;
}

export interface FacilitatorEightStepWorkflowResult {
  steps: EvaluatedFacilitatorStepItem[];
  approvedSteps: number[];
  approvedCount: number;
  approvedProgressPct: number;
  uploadedSteps: number[];
  uploadedCount: number;
  revisionSteps: number[];
  awaitingReviewSteps: number[];
  notUploadedSteps: number[];
}

/**
 * Single authoritative evaluator for all 8 Risalah Steps under Facilitator QCC workflow:
 * 1. Independent Revision: Facilitator can issue PERLU_REVISI on any uploaded Step 1..8 (including already LULUS_REVIEW steps).
 * 2. Cascading Status Reset: When Step K receives PERLU_REVISI, every subsequent Step S > K whose approval predates
 *    that revision (or while any prior step is currently PERLU_REVISI) is automatically returned to MENUNGGU_REVIEW.
 *    Uploaded documents and historical reviews are never deleted.
 * 3. Sequential Approval Gate: LULUS_REVIEW on Step N requires every prior Step 1..(N-1) to currently be LULUS_REVIEW.
 */
export function evaluateFacilitatorEightStepWorkflow(
  allFiles: (GasEvidenceFile | RawDocumentRecord)[],
  reviews: NormalizedReviewItem[] = []
): FacilitatorEightStepWorkflowResult {
  const reviewOrderMap = new Map<string, number>();
  (reviews || []).forEach((rev, idx) => {
    reviewOrderMap.set(rev.id, idx);
  });

  // Track latest Facilitator PERLU_REVISI per step across all versions (for cascading invalidation)
  const latestRevisionByStep = new Map<
    number,
    { timestampMs: number; orderIdx: number }
  >();

  (reviews || []).forEach((rev, idx) => {
    if (
      rev.reviewerRoleKey === 'FACILITATOR' &&
      isRevisionDecision(rev.decision) &&
      rev.step >= 1 &&
      rev.step <= 8
    ) {
      const prev = latestRevisionByStep.get(rev.step);
      if (
        !prev ||
        rev.timestampMs > prev.timestampMs ||
        (rev.timestampMs === prev.timestampMs && idx > prev.orderIdx)
      ) {
        latestRevisionByStep.set(rev.step, {
          timestampMs: rev.timestampMs,
          orderIdx: idx
        });
      }
    }
  });

  // Pass 1: Build groups and evaluate each step with cascading invalidation from prior steps 1..(step-1)
  const intermediate: Array<{
    step: number;
    docGroups: DocumentTypeGroup[];
    activeVersion: RisalahDocumentVersion | null;
    facState: FacilitatorVersionReviewState;
  }> = [];

  let latestPriorRevision: { step: number; timestampMs: number; orderIdx: number } | null = null;
  let earliestCurrentRevisionStep: number | null = null;

  for (let stepNum = 1; stepNum <= 8; stepNum += 1) {
    const docGroups = buildStepDocumentGroups(stepNum, allFiles, reviews);
    const activeVersion = docGroups[0]?.activeVersion || null;
    const rawState = getFacilitatorVersionReviewState(activeVersion, null);

    let cascadeTriggerStep: number | null = null;

    if (rawState.status === 'LULUS_REVIEW' && rawState.approvalRecord) {
      const approvalMs = rawState.approvalRecord.timestampMs;
      const approvalOrder = reviewOrderMap.get(rawState.approvalRecord.id) ?? -1;

      if (earliestCurrentRevisionStep !== null) {
        // Strict invariant: no step after a currently PERLU_REVISI step may remain LULUS_REVIEW
        cascadeTriggerStep = earliestCurrentRevisionStep;
      } else if (latestPriorRevision) {
        const invalidatedByTime =
          latestPriorRevision.timestampMs > 0 &&
          approvalMs > 0 &&
          (latestPriorRevision.timestampMs > approvalMs ||
            (latestPriorRevision.timestampMs === approvalMs &&
              latestPriorRevision.orderIdx > approvalOrder));
        const invalidatedByOrder =
          (latestPriorRevision.timestampMs === 0 || approvalMs === 0) &&
          latestPriorRevision.orderIdx > approvalOrder;

        if (invalidatedByTime || invalidatedByOrder) {
          cascadeTriggerStep = latestPriorRevision.step;
        }
      }
    }

    const effectiveState =
      cascadeTriggerStep !== null
        ? getFacilitatorVersionReviewState(activeVersion, cascadeTriggerStep)
        : rawState;

    intermediate.push({
      step: stepNum,
      docGroups,
      activeVersion,
      facState: effectiveState
    });

    // Update prior revision trackers for subsequent steps (stepNum + 1 .. 8)
    if (effectiveState.status === 'PERLU_REVISI' && earliestCurrentRevisionStep === null) {
      earliestCurrentRevisionStep = stepNum;
    }

    const stepRev = latestRevisionByStep.get(stepNum);
    if (stepRev) {
      if (
        !latestPriorRevision ||
        stepRev.timestampMs > latestPriorRevision.timestampMs ||
        (stepRev.timestampMs === latestPriorRevision.timestampMs &&
          stepRev.orderIdx > latestPriorRevision.orderIdx)
      ) {
        latestPriorRevision = {
          step: stepNum,
          timestampMs: stepRev.timestampMs,
          orderIdx: stepRev.orderIdx
        };
      }
    }
  }

  // Pass 2: Compute sequential approval gates from post-cascade effective statuses
  const steps: EvaluatedFacilitatorStepItem[] = intermediate.map((entry) => {
    if (entry.step <= 1) {
      return {
        ...entry,
        seqGate: {
          isPriorSequenceApproved: true,
          firstBlockingStep: null,
          blockingSteps: [],
          lockReason: null
        }
      };
    }

    const blockingSteps: number[] = [];
    for (let prior = 1; prior < entry.step; prior += 1) {
      if (intermediate[prior - 1].facState.status !== 'LULUS_REVIEW') {
        blockingSteps.push(prior);
      }
    }

    if (blockingSteps.length === 0) {
      return {
        ...entry,
        seqGate: {
          isPriorSequenceApproved: true,
          firstBlockingStep: null,
          blockingSteps: [],
          lockReason: null
        }
      };
    }

    const firstBlockingStep = blockingSteps[0];
    const lockReason =
      blockingSteps.length === 1
        ? `Lulus Review terkunci: Step ${firstBlockingStep} belum dinyatakan Lulus Review oleh Fasilitator.`
        : `Lulus Review terkunci: Step ${firstBlockingStep} dan ${blockingSteps.length - 1} step sebelumnya belum dinyatakan Lulus Review oleh Fasilitator.`;

    return {
      ...entry,
      seqGate: {
        isPriorSequenceApproved: false,
        firstBlockingStep,
        blockingSteps,
        lockReason
      }
    };
  });

  const approvedSteps = steps
    .filter((s) => s.facState.status === 'LULUS_REVIEW')
    .map((s) => s.step);
  const uploadedSteps = steps.filter((s) => Boolean(s.activeVersion)).map((s) => s.step);
  const revisionSteps = steps
    .filter((s) => s.facState.status === 'PERLU_REVISI')
    .map((s) => s.step);
  const awaitingReviewSteps = steps
    .filter((s) => s.facState.status === 'MENUNGGU_REVIEW')
    .map((s) => s.step);
  const notUploadedSteps = steps
    .filter((s) => s.facState.status === 'BELUM_DIUNGGAH')
    .map((s) => s.step);

  return {
    steps,
    approvedSteps,
    approvedCount: approvedSteps.length,
    approvedProgressPct: calculateApprovedProgressPct(approvedSteps.length),
    uploadedSteps,
    uploadedCount: uploadedSteps.length,
    revisionSteps,
    awaitingReviewSteps,
    notUploadedSteps
  };
}

/**
 * Evaluates whether Facilitator QCC is allowed to grant LULUS_REVIEW on a given Step (1..8).
 * Delegates to evaluateFacilitatorEightStepWorkflow so cascading status resets are always respected.
 */
export function getFacilitatorSequentialApprovalGate(
  step: number,
  allFiles: (GasEvidenceFile | RawDocumentRecord)[],
  reviews: NormalizedReviewItem[] = []
): FacilitatorSequentialGate {
  if (step <= 1 || step > 8) {
    return {
      isPriorSequenceApproved: true,
      firstBlockingStep: null,
      blockingSteps: [],
      lockReason: null
    };
  }
  const workflow = evaluateFacilitatorEightStepWorkflow(allFiles, reviews);
  return workflow.steps[step - 1].seqGate;
}

/**
 * Builds document type groups for a single Risalah step (1..8).
 * Guarantees:
 * - Only ONE active version per document type (latest successfully uploaded).
 * - All historical versions preserved and labeled Superseded Version.
 * - Document review status is kept strictly separate from version status and
 *   never inherited across a replacement upload.
 */
export function buildStepDocumentGroups(
  step: number,
  allFiles: (GasEvidenceFile | RawDocumentRecord)[],
  reviews: NormalizedReviewItem[] = []
): DocumentTypeGroup[] {
  const stepFiles = (allFiles || [])
    .filter((raw) => !isStepVideoFile(raw as RawDocumentRecord) && !isAbstrakDocument(raw as RawDocumentRecord))
    .map((raw, originalIdx) => {
      const rec = raw as RawDocumentRecord;
      const parsedStep = Number(rec.step || 1);
      const id = String(rec.id || rec.evidenceId || rec.driveFileId || rec.fileId || `doc-${originalIdx}`);
      const fileId = String(rec.driveFileId || rec.fileId || '');
      const viewUrl = String(rec.driveViewUrl || rec.viewUrl || '');
      const uploadedAt = String(rec.uploadedAt || '');
      const uploadedAtMs = parseTimestampMs(uploadedAt);
      const docType = normalizeDocumentType(parsedStep, rec.label, rec.documentType);

      return {
        id,
        step: parsedStep >= 1 && parsedStep <= 8 ? parsedStep : 1,
        documentTypeKey: docType.key,
        documentTypeLabel: docType.label,
        fileId,
        fileName: String(rec.fileName || 'Risalah'),
        mimeType: String(rec.mimeType || ''),
        sizeBytes: Number(rec.sizeBytes || 0),
        viewUrl,
        uploadedBy: String(rec.uploadedBy || 'Tim Circle'),
        uploadedAt,
        uploadedAtMs,
        originalIdx
      };
    })
    .filter((item) => item.step === step);

  if (stepFiles.length === 0) return [];

  // Group by documentTypeKey
  const byType = new Map<string, typeof stepFiles>();
  stepFiles.forEach((item) => {
    const existing = byType.get(item.documentTypeKey) || [];
    existing.push(item);
    byType.set(item.documentTypeKey, existing);
  });

  // Reviews targeting this step, sorted chronologically ascending (preserving original order on ties)
  const stepReviews = reviews
    .map((rev, idx) => ({ rev, idx }))
    .filter(({ rev }) => rev.step === step)
    .sort((a, b) => {
      if (a.rev.timestampMs !== b.rev.timestampMs) return a.rev.timestampMs - b.rev.timestampMs;
      return a.idx - b.idx;
    })
    .map(({ rev }) => rev);

  const groups: DocumentTypeGroup[] = [];

  byType.forEach((items, docTypeKey) => {
    // Sort chronologically ascending (oldest = V1, newest = Vn)
    const chronological = [...items].sort((a, b) => {
      if (a.uploadedAtMs !== b.uploadedAtMs) return a.uploadedAtMs - b.uploadedAtMs;
      return a.originalIdx - b.originalIdx;
    });

    const latestIdx = chronological.length - 1;
    let previousReviewStatus: DocumentReviewStatus | null = null;

    const versionsAsc: RisalahDocumentVersion[] = chronological.map((item, idx) => {
      const versionNumber = idx + 1;
      const versionTag = `V${versionNumber}`;
      const isLatest = idx === latestIdx;
      const versionStatus: DocumentVersionStatus = isLatest ? 'ACTIVE' : 'SUPERSEDED';

      const windowStart = item.uploadedAtMs;
      const windowEnd = idx < latestIdx ? chronological[idx + 1].uploadedAtMs : Number.POSITIVE_INFINITY;

      // Associate reviews explicitly targeting this version OR occurring within this version's active window
      const associatedReviews = stepReviews.filter((rev) => {
        if (rev.evidenceIdHint && rev.evidenceIdHint === item.id) return true;
        if (rev.versionTagHint) {
          return rev.versionTagHint === versionTag;
        }
        if (docTypeKey !== PRIMARY_DOCUMENT_TYPE_KEY) return false;
        if (rev.timestampMs > 0 && windowStart > 0) {
          return rev.timestampMs >= windowStart && rev.timestampMs < windowEnd;
        }
        return idx === 0 && rev.timestampMs === 0;
      });

      const reviewStatus = resolveVersionReviewStatus(
        associatedReviews,
        versionNumber,
        previousReviewStatus
      );

      previousReviewStatus = reviewStatus;

      return {
        id: item.id,
        step: item.step,
        documentTypeKey: item.documentTypeKey,
        documentTypeLabel: item.documentTypeLabel,
        versionNumber,
        versionTag,
        versionStatus,
        reviewStatus,
        associatedReviews,
        fileId: item.fileId,
        fileName: item.fileName,
        mimeType: item.mimeType,
        fileTypeLabel: getFileTypeLabel(item.fileName, item.mimeType),
        sizeBytes: item.sizeBytes,
        viewUrl: item.viewUrl,
        uploadedBy: item.uploadedBy,
        uploadedAt: item.uploadedAt,
        uploadedAtMs: item.uploadedAtMs
      };
    });

    // Sort newest first for Version History display
    const versionsDesc = [...versionsAsc].reverse();
    const activeVersion = versionsDesc[0];

    groups.push({
      step,
      documentTypeKey: docTypeKey,
      documentTypeLabel: activeVersion.documentTypeLabel,
      activeVersion,
      versions: versionsDesc,
      totalVersions: versionsDesc.length
    });
  });

  // Ensure primary "Dokumen Risalah" always appears first
  groups.sort((a, b) => {
    if (a.documentTypeKey === PRIMARY_DOCUMENT_TYPE_KEY) return -1;
    if (b.documentTypeKey === PRIMARY_DOCUMENT_TYPE_KEY) return 1;
    return a.documentTypeLabel.localeCompare(b.documentTypeLabel);
  });

  return groups;
}

/**
 * Builds the authoritative "One Step, One Current Status" consolidated model for all 8 Risalah Steps.
 * Guarantees:
 * - Exactly 8 steps returned (Steps 1..8), zero duplication per step.
 * - Sum of summary counts across all 4 states ALWAYS equals 8.
 * - Uploading a revised document NEVER automatically resolves earlier feedback;
 *   feedback is only marked RESOLVED when explicitly established by a subsequent
 *   qualifying approval according to reviewer role/authority rules.
 * - All historical review records are preserved intact for Review History.
 */
export function buildConsolidatedStepReviews(
  allFiles: (GasEvidenceFile | RawDocumentRecord)[],
  reviews: NormalizedReviewItem[] = []
): ConsolidatedReviewResult {
  const indexedReviews = (reviews || []).map((rev, idx) => ({ rev, idx }));

  const sortAsc = (list: { rev: NormalizedReviewItem; idx: number }[]) =>
    [...list]
      .sort((a, b) => {
        if (a.rev.timestampMs !== b.rev.timestampMs) return a.rev.timestampMs - b.rev.timestampMs;
        return a.idx - b.idx;
      })
      .map((entry) => entry.rev);

  // Non-step administrative reviews (step === 0, excluding Abstrak finalization reviews)
  const generalReviewsAsc = sortAsc(
    indexedReviews.filter(({ rev }) => (rev.step < 1 || rev.step > 8) && !rev.isAbstrak)
  );
  const generalReviews: StepReviewHistoryItem[] = generalReviewsAsc
    .map((rev) => ({
      ...rev,
      historicalStatus: isApprovalDecision(rev.decision)
        ? ('DISETUJUI' as const)
        : isRevisionDecision(rev.decision)
          ? ('PERLU_REVISI' as const)
          : ('CATATAN' as const),
      associatedVersionTag: rev.versionTagHint,
      resolutionStatus: isRevisionDecision(rev.decision)
        ? ('UNRESOLVED' as const)
        : ('INFO' as const)
    }))
    .reverse();

  // Evaluate Facilitator cascading status reset across Steps 1..8 so Circle Workspace Overview & Review/Feedback
  // stay 100% synchronized with Facilitator Workspace Data Circle & Overview.
  const facWorkflow = evaluateFacilitatorEightStepWorkflow(allFiles, reviews);

  const steps: ConsolidatedStepReview[] = RISALAH_EIGHT_STEPS.map((meta) => {
    const facStepEntry = facWorkflow.steps[meta.step - 1];
    const groups = facStepEntry ? facStepEntry.docGroups : buildStepDocumentGroups(meta.step, allFiles, reviews);
    const primaryGroup =
      groups.find((g) => g.documentTypeKey === PRIMARY_DOCUMENT_TYPE_KEY) || groups[0] || null;
    const activeVersion = primaryGroup ? primaryGroup.activeVersion : null;
    const versionsAsc = primaryGroup ? [...primaryGroup.versions].reverse() : [];

    // Build reverse lookup: review id -> associated document version tag
    const versionTagByReviewId = new Map<string, string>();
    versionsAsc.forEach((ver) => {
      ver.associatedReviews.forEach((rev) => {
        versionTagByReviewId.set(rev.id, ver.versionTag);
      });
    });

    const stepReviewsAsc = sortAsc(indexedReviews.filter(({ rev }) => rev.step === meta.step));

    // Resolve each historical review record's resolution status without mutating history.
    // Uploading a newer document version NEVER marks a revision request resolved;
    // only a subsequent qualifying approval (same reviewer role or higher authority) resolves it.
    const historyAsc: StepReviewHistoryItem[] = stepReviewsAsc.map((rev, idx) => {
      const associatedVersionTag = versionTagByReviewId.get(rev.id) || rev.versionTagHint || null;
      const historicalStatus: StepReviewHistoryItem['historicalStatus'] = isApprovalDecision(rev.decision)
        ? 'DISETUJUI'
        : isRevisionDecision(rev.decision)
          ? 'PERLU_REVISI'
          : 'CATATAN';

      if (isRevisionDecision(rev.decision)) {
        const resolver = stepReviewsAsc
          .slice(idx + 1)
          .find((later) => canApprovalResolveRevision(rev, later));

        if (resolver) {
          return {
            ...rev,
            historicalStatus,
            associatedVersionTag,
            resolutionStatus: 'RESOLVED',
            resolvedBy: resolver.reviewerName,
            resolvedRole: resolver.reviewerRole,
            resolvedAt: resolver.timestamp,
            resolvedOnVersionTag: versionTagByReviewId.get(resolver.id) || resolver.versionTagHint || null
          };
        }

        return {
          ...rev,
          historicalStatus,
          associatedVersionTag,
          resolutionStatus: 'UNRESOLVED'
        };
      }

      return {
        ...rev,
        historicalStatus,
        associatedVersionTag,
        resolutionStatus: 'INFO'
      };
    });

    // Newest first for UI display
    const allReviews = [...historyAsc].reverse();
    const unresolvedFeedbacks = allReviews.filter((r) => r.resolutionStatus === 'UNRESOLVED');

    // Group unresolved feedbacks by reviewer so multi-reviewer feedback is clearly structured
    const reviewerMap = new Map<string, ReviewerFeedbackGroup>();
    unresolvedFeedbacks.forEach((item) => {
      const reviewerKey = `${item.reviewerRoleKey}::${item.reviewerName.trim().toLowerCase()}`;
      const existing = reviewerMap.get(reviewerKey);
      if (existing) {
        existing.items.push(item);
      } else {
        reviewerMap.set(reviewerKey, {
          reviewerKey,
          reviewerName: item.reviewerName,
          reviewerRole: item.reviewerRole,
          reviewerRoleKey: item.reviewerRoleKey,
          latestFeedback: item,
          items: [item]
        });
      }
    });
    const unresolvedByReviewer = Array.from(reviewerMap.values());

    const latestActionableFeedback = unresolvedFeedbacks[0] || null;
    const latestApprovalRecord = allReviews.find((r) => r.historicalStatus === 'DISETUJUI') || null;
    const latestNoteRecord = allReviews.find((r) => r.historicalStatus === 'CATATAN') || null;

    // Determine authoritative aggregate status for this Step
    let aggregateStatus: ConsolidatedStepStatus;
    let hasNewRevisionAwaitingReview = false;

    if (activeVersion) {
      if (
        facStepEntry?.facState.status === 'PERLU_REVISI' ||
        activeVersion.reviewStatus === 'PERLU_REVISI'
      ) {
        aggregateStatus = 'PERLU_REVISI';
      } else if (activeVersion.reviewStatus === 'REVISI_DIUNGGAH') {
        // Revised version uploaded after revision request -> awaiting reviewer re-evaluation.
        // Prior feedback stays UNRESOLVED until reviewer evaluates this new version.
        aggregateStatus = 'MENUNGGU_REVIEW';
        hasNewRevisionAwaitingReview = true;
      } else if (facStepEntry?.facState.status === 'LULUS_REVIEW') {
        // Strictly requires active Facilitator LULUS_REVIEW (already respects cascading resets).
        if (unresolvedFeedbacks.length > 0) {
          aggregateStatus = 'MENUNGGU_REVIEW';
          hasNewRevisionAwaitingReview = true;
        } else {
          aggregateStatus = 'DISETUJUI';
        }
      } else {
        // Fresh upload, cascading reset record, non-Facilitator-only note, or replacement of previously approved version -> MENUNGGU_REVIEW
        aggregateStatus = 'MENUNGGU_REVIEW';
      }
    } else {
      // No document file uploaded for this Step yet.
      // Support demo/prototype states that carry explicit review decisions even before local file upload.
      if (unresolvedFeedbacks.length > 0) {
        aggregateStatus = 'PERLU_REVISI';
      } else if (latestApprovalRecord && !facStepEntry?.facState.wasResetByCascade) {
        aggregateStatus = 'DISETUJUI';
      } else {
        aggregateStatus = 'BELUM_DIUNGGAH';
      }
    }

    return {
      step: meta.step,
      phase: meta.phase,
      stepTitle: meta.title,
      aggregateStatus,
      hasUploadedDocument: Boolean(activeVersion),
      activeVersion,
      totalVersions: primaryGroup ? primaryGroup.totalVersions : 0,
      hasNewRevisionAwaitingReview,
      allReviews,
      unresolvedFeedbacks,
      unresolvedByReviewer,
      latestActionableFeedback,
      latestApprovalRecord: aggregateStatus === 'DISETUJUI' ? latestApprovalRecord : null,
      latestNoteRecord
    };
  });

  const summary: ConsolidatedReviewSummary = {
    totalSteps: 8,
    approvedCount: steps.filter((s) => s.aggregateStatus === 'DISETUJUI').length,
    revisionRequiredCount: steps.filter((s) => s.aggregateStatus === 'PERLU_REVISI').length,
    awaitingReviewCount: steps.filter((s) => s.aggregateStatus === 'MENUNGGU_REVIEW').length,
    notUploadedCount: steps.filter((s) => s.aggregateStatus === 'BELUM_DIUNGGAH').length
  };

  return {
    steps,
    summary,
    generalReviews
  };
}

export function getReviewStatusMeta(status: DocumentReviewStatus): {
  label: string;
  badgeClass: string;
  status: CanonicalStepStatus;
  subStatus: BelumApproveSubStatus | null;
  parentLabel: string;
  subLabel: string | null;
  subBadgeClass: string | null;
} {
  switch (status) {
    case 'DISETUJUI':
      return {
        label: 'Approved',
        badgeClass: 'bg-[#E6F8EE] border-[#C6F0D8] text-[#15803D]',
        status: 'APPROVED',
        subStatus: null,
        parentLabel: 'Approved',
        subLabel: null,
        subBadgeClass: null
      };
    case 'PERLU_REVISI':
      return {
        label: 'Belum Approve • Revisi',
        badgeClass: 'bg-[#FEF5E7] border-[#FDE68A] text-[#B45309]',
        status: 'BELUM_APPROVE',
        subStatus: 'REVISI',
        parentLabel: 'Belum Approve',
        subLabel: 'Revisi',
        subBadgeClass: 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E]'
      };
    case 'REVISI_DIUNGGAH':
      return {
        label: 'Belum Approve • Belum Direview',
        badgeClass: 'bg-[#F1EAF8] border-[#DDC9EB] text-[#4B1C75]',
        status: 'BELUM_APPROVE',
        subStatus: 'BELUM_DIREVIEW',
        parentLabel: 'Belum Approve',
        subLabel: 'Belum Direview',
        subBadgeClass: 'bg-[#F8F5FD] border-[#DDC9EB] text-[#4B1C75]'
      };
    case 'MENUNGGU_REVIEW':
      return {
        label: 'Belum Approve • Belum Direview',
        badgeClass: 'bg-[#F1EAF8] border-[#DDC9EB] text-[#4B1C75]',
        status: 'BELUM_APPROVE',
        subStatus: 'BELUM_DIREVIEW',
        parentLabel: 'Belum Approve',
        subLabel: 'Belum Direview',
        subBadgeClass: 'bg-[#F8F5FD] border-[#DDC9EB] text-[#4B1C75]'
      };
    case 'BELUM_DIUNGGAH':
    default:
      return {
        label: 'Belum Submit',
        badgeClass: 'bg-[#F8F5FD] border-[#E8E1EF] text-[#756B7D]',
        status: 'BELUM_SUBMIT',
        subStatus: null,
        parentLabel: 'Belum Submit',
        subLabel: null,
        subBadgeClass: null
      };
  }
}

export function getVersionStatusMeta(status: DocumentVersionStatus): {
  label: string;
  badgeClass: string;
} {
  if (status === 'ACTIVE') {
    return {
      label: 'Active Version',
      badgeClass: 'bg-[#F1EAF8] border-[#DDC9EB] text-[#4B1C75]'
    };
  }
  return {
    label: 'Superseded Version',
    badgeClass: 'bg-[#F8F5FD] border-[#E8E1EF] text-[#756B7D]'
  };
}

// ============================================================================
// Single Source of Truth — Circle-Level Completion Status (All Workspaces)
// ============================================================================

export type CircleCompletionStatus =
  | 'TERLAMBAT'
  | 'PERLU_REVIEW'
  | 'PERLU_REVISI'
  | 'ON_TRACK'
  | 'SELESAI';

export const CIRCLE_STATUS_PRIORITY_RANK: Record<CircleCompletionStatus, number> = {
  TERLAMBAT: 1,
  PERLU_REVIEW: 2,
  PERLU_REVISI: 3,
  ON_TRACK: 4,
  SELESAI: 5
};

export interface CircleStatusVisualStyle {
  label: string;
  accentHex: string;
  bgHex: string;
  textHex: string;
  badgeClass: string;
}

export const CIRCLE_STATUS_STYLE_MAP: Record<CircleCompletionStatus, CircleStatusVisualStyle> = {
  TERLAMBAT: {
    label: 'Terlambat',
    accentHex: '#DC2626',
    bgHex: '#FEE2E2',
    textHex: '#991B1B',
    badgeClass: 'bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]'
  },
  PERLU_REVIEW: {
    label: 'Perlu Review',
    accentHex: '#D97706',
    bgHex: '#FEF3C7',
    textHex: '#92400E',
    badgeClass: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]'
  },
  PERLU_REVISI: {
    label: 'Perlu Revisi',
    accentHex: '#D97706',
    bgHex: '#FEF3C7',
    textHex: '#92400E',
    badgeClass: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]'
  },
  ON_TRACK: {
    label: 'On-Track',
    accentHex: '#9333EA',
    bgHex: '#F3E8FF',
    textHex: '#6B21A8',
    badgeClass: 'bg-[#F3E8FF] text-[#6B21A8] border-[#E9D5FF]'
  },
  SELESAI: {
    label: 'Selesai',
    accentHex: '#059669',
    bgHex: '#D1FAE5',
    textHex: '#065F46',
    badgeClass: 'bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]'
  }
};

// ============================================================================
// QCC Finalization — Abstrak Versioning, Facilitator Approval Gate & Sync
// ============================================================================

export type AbstrakStatus =
  | 'BELUM_DIUNGGAH'
  | 'MENUNGGU_REVIEW'
  | 'PERLU_REVISI'
  | 'LULUS_APPROVE';

export interface AbstrakStatusMeta {
  status: AbstrakStatus;
  label: string;
  badgeClass: string;
}

export function getAbstrakStatusMeta(status: AbstrakStatus): AbstrakStatusMeta {
  switch (status) {
    case 'LULUS_APPROVE':
      return {
        status,
        label: 'Lulus Approve',
        badgeClass: 'bg-[#E6F8EE] border-[#C6F0D8] text-[#15803D]'
      };
    case 'PERLU_REVISI':
      return {
        status,
        label: 'Perlu Revisi',
        badgeClass: 'bg-[#FEF5E7] border-[#FDE68A] text-[#B45309]'
      };
    case 'MENUNGGU_REVIEW':
      return {
        status,
        label: 'Menunggu Review',
        badgeClass: 'bg-[#F1EAF8] border-[#DDC9EB] text-[#4B1C75]'
      };
    case 'BELUM_DIUNGGAH':
    default:
      return {
        status: 'BELUM_DIUNGGAH',
        label: 'Belum Diunggah',
        badgeClass: 'bg-[#F8F5FD] border-[#E8E1EF] text-[#756B7D]'
      };
  }
}

export interface EvaluatedAbstrakState {
  status: AbstrakStatus;
  label: string;
  badgeClass: string;
  docGroup: DocumentTypeGroup | null;
  activeVersion: RisalahDocumentVersion | null;
  versions: RisalahDocumentVersion[];
  totalVersions: number;
  /** True when the latest uploaded Abstrak version has Facilitator LULUS_REVIEW/APPROVED decision. */
  hasActiveVersionApproval: boolean;
  /**
   * True ONLY when ALL Steps 1–8 are currently Lulus Approve AND the latest Abstrak version
   * is currently Lulus Approve (with no subsequent Step 1–8 revision invalidating finalization).
   */
  isApprovedForFinalization: boolean;
  /** True when Abstrak was approved previously, then a Step 1–8 approval was revoked/revised. */
  isFinalizationSuspendedByStepChange: boolean;
  /** True when all 8 Steps currently hold Facilitator Lulus Approve. */
  isEightStepsAllApproved: boolean;
  /** True when Facilitator can submit Lulus Approve on the active Abstrak version. */
  canFacilitatorApprove: boolean;
  /** True when Facilitator can review/decide (Perlu Revisi or Lulus Approve) on Abstrak. */
  canFacilitatorReview: boolean;
  /** Brief lock explanation shown when Step 1–8 are not all approved yet. */
  approvalLockReason: string | null;
  /** Concise Circle user awareness message (especially when 8/8 Steps are Approved). */
  awarenessNotice: string | null;
  /** Complete read-only audit trail of all Facilitator reviews for Abstrak (newest first). */
  allReviews: StepReviewHistoryItem[];
  /** Latest approval record (preserved in audit trail even if Step 1–8 later changes). */
  latestApprovalRecord: StepReviewHistoryItem | null;
  /** Latest Facilitator revision record (with comment). */
  latestRevisionRecord: StepReviewHistoryItem | null;
}

/**
 * Builds the immutable versioned document group (V1, V2, ...) strictly for Abstrak uploads.
 * Never overwrites or deletes historical versions; never mixes with Steps 1..8.
 */
export function buildAbstrakDocumentGroup(
  allFiles: (GasEvidenceFile | RawDocumentRecord)[],
  reviews: NormalizedReviewItem[] = []
): DocumentTypeGroup | null {
  const abstrakFiles = (allFiles || [])
    .filter((raw) => !isStepVideoFile(raw as RawDocumentRecord) && isAbstrakDocument(raw as RawDocumentRecord))
    .map((raw, originalIdx) => {
      const rec = raw as RawDocumentRecord;
      const id = String(
        rec.id || rec.evidenceId || rec.driveFileId || rec.fileId || `abstrak-${originalIdx}`
      );
      const fileId = String(rec.driveFileId || rec.fileId || '');
      const viewUrl = String(rec.driveViewUrl || rec.viewUrl || '');
      const uploadedAt = String(rec.uploadedAt || '');
      const uploadedAtMs = parseTimestampMs(uploadedAt);

      return {
        id,
        step: ABSTRAK_STEP_NUMBER,
        documentTypeKey: ABSTRAK_DOCUMENT_TYPE_KEY,
        documentTypeLabel: ABSTRAK_DOCUMENT_TYPE_LABEL,
        fileId,
        fileName: String(rec.fileName || 'Abstrak'),
        mimeType: String(rec.mimeType || ''),
        sizeBytes: Number(rec.sizeBytes || 0),
        viewUrl,
        uploadedBy: String(rec.uploadedBy || 'Tim Circle'),
        uploadedAt,
        uploadedAtMs,
        originalIdx
      };
    });

  if (abstrakFiles.length === 0) return null;

  const abstrakReviewsAsc = (reviews || [])
    .map((rev, idx) => ({ rev, idx }))
    .filter(({ rev }) => Boolean(rev.isAbstrak))
    .sort((a, b) => {
      if (a.rev.timestampMs !== b.rev.timestampMs) return a.rev.timestampMs - b.rev.timestampMs;
      return a.idx - b.idx;
    })
    .map(({ rev }) => rev);

  const chronological = [...abstrakFiles].sort((a, b) => {
    if (a.uploadedAtMs !== b.uploadedAtMs) return a.uploadedAtMs - b.uploadedAtMs;
    return a.originalIdx - b.originalIdx;
  });

  const latestIdx = chronological.length - 1;
  let previousReviewStatus: DocumentReviewStatus | null = null;

  const versionsAsc: RisalahDocumentVersion[] = chronological.map((item, idx) => {
    const versionNumber = idx + 1;
    const versionTag = `V${versionNumber}`;
    const isLatest = idx === latestIdx;
    const versionStatus: DocumentVersionStatus = isLatest ? 'ACTIVE' : 'SUPERSEDED';

    const windowStart = item.uploadedAtMs;
    const windowEnd =
      idx < latestIdx ? chronological[idx + 1].uploadedAtMs : Number.POSITIVE_INFINITY;

    const associatedReviews = abstrakReviewsAsc.filter((rev) => {
      if (rev.evidenceIdHint && rev.evidenceIdHint === item.id) return true;
      if (rev.versionTagHint) return rev.versionTagHint === versionTag;
      if (rev.timestampMs > 0 && windowStart > 0) {
        return rev.timestampMs >= windowStart && rev.timestampMs < windowEnd;
      }
      return idx === 0 && rev.timestampMs === 0;
    });

    const reviewStatus = resolveVersionReviewStatus(
      associatedReviews,
      versionNumber,
      previousReviewStatus
    );
    previousReviewStatus = reviewStatus;

    return {
      id: item.id,
      step: ABSTRAK_STEP_NUMBER,
      documentTypeKey: ABSTRAK_DOCUMENT_TYPE_KEY,
      documentTypeLabel: ABSTRAK_DOCUMENT_TYPE_LABEL,
      versionNumber,
      versionTag,
      versionStatus,
      reviewStatus,
      associatedReviews,
      fileId: item.fileId,
      fileName: item.fileName,
      mimeType: item.mimeType,
      fileTypeLabel: getFileTypeLabel(item.fileName, item.mimeType),
      sizeBytes: item.sizeBytes,
      viewUrl: item.viewUrl,
      uploadedBy: item.uploadedBy,
      uploadedAt: item.uploadedAt,
      uploadedAtMs: item.uploadedAtMs
    };
  });

  const versionsDesc = [...versionsAsc].reverse();
  const activeVersion = versionsDesc[0];

  return {
    step: ABSTRAK_STEP_NUMBER,
    documentTypeKey: ABSTRAK_DOCUMENT_TYPE_KEY,
    documentTypeLabel: ABSTRAK_DOCUMENT_TYPE_LABEL,
    activeVersion,
    versions: versionsDesc,
    totalVersions: versionsDesc.length
  };
}

/**
 * Single Source of Truth evaluator for the Abstrak finalization stage.
 * Enforces:
 * 1. Circle can upload/re-upload Abstrak at any time (independent of Step 1..8 progress).
 * 2. Facilitator can ONLY review & approve Abstrak when ALL 8 Steps have Facilitator Lulus Approve.
 * 3. Re-uploading Abstrak creates a new version (V2, ...) starting fresh at Menunggu Review.
 * 4. If any Step 1..8 approval is later revoked/revised, Abstrak files, versions, and audit trail
 *    are NEVER deleted, while finalization validity is automatically revalidated (cannot stay valid).
 */
export function evaluateAbstrakWorkflow(
  allFiles: (GasEvidenceFile | RawDocumentRecord)[],
  reviews: NormalizedReviewItem[] = [],
  existingEightStepWorkflow?: FacilitatorEightStepWorkflowResult
): EvaluatedAbstrakState {
  const workflow =
    existingEightStepWorkflow || evaluateFacilitatorEightStepWorkflow(allFiles, reviews);
  const isEightStepsAllApproved = workflow.approvedCount >= TOTAL_RISALAH_STEPS;
  const docGroup = buildAbstrakDocumentGroup(allFiles, reviews);
  const activeVersion = docGroup?.activeVersion || null;
  const versions = docGroup?.versions || [];
  const totalVersions = docGroup?.totalVersions || 0;

  const reviewOrderMap = new Map<string, number>();
  (reviews || []).forEach((rev, idx) => reviewOrderMap.set(rev.id, idx));

  // Build chronological Facilitator Abstrak audit trail
  const abstrakReviewsAsc = (reviews || [])
    .map((rev, idx) => ({ rev, idx }))
    .filter(({ rev }) => Boolean(rev.isAbstrak) && rev.reviewerRoleKey === 'FACILITATOR')
    .sort((a, b) => {
      if (a.rev.timestampMs !== b.rev.timestampMs) return a.rev.timestampMs - b.rev.timestampMs;
      return a.idx - b.idx;
    })
    .map(({ rev }) => rev);

  const versionTagByReviewId = new Map<string, string>();
  if (docGroup) {
    docGroup.versions.forEach((ver) => {
      ver.associatedReviews.forEach((rev) => versionTagByReviewId.set(rev.id, ver.versionTag));
    });
  }

  const historyAsc: StepReviewHistoryItem[] = abstrakReviewsAsc.map((rev, idx) => {
    const associatedVersionTag = versionTagByReviewId.get(rev.id) || rev.versionTagHint || null;
    const historicalStatus: StepReviewHistoryItem['historicalStatus'] = isApprovalDecision(rev.decision)
      ? 'DISETUJUI'
      : isRevisionDecision(rev.decision)
        ? 'PERLU_REVISI'
        : 'CATATAN';

    if (isRevisionDecision(rev.decision)) {
      const resolver = abstrakReviewsAsc
        .slice(idx + 1)
        .find((later) => isApprovalDecision(later.decision));
      if (resolver) {
        return {
          ...rev,
          historicalStatus,
          associatedVersionTag,
          resolutionStatus: 'RESOLVED',
          resolvedBy: resolver.reviewerName,
          resolvedRole: resolver.reviewerRole,
          resolvedAt: resolver.timestamp,
          resolvedOnVersionTag:
            versionTagByReviewId.get(resolver.id) || resolver.versionTagHint || null
        };
      }
      return {
        ...rev,
        historicalStatus,
        associatedVersionTag,
        resolutionStatus: 'UNRESOLVED'
      };
    }

    return {
      ...rev,
      historicalStatus,
      associatedVersionTag,
      resolutionStatus: 'INFO'
    };
  });

  const allReviews = [...historyAsc].reverse();
  const latestApprovalHistory = allReviews.find((r) => r.historicalStatus === 'DISETUJUI') || null;
  const latestRevisionHistory = allReviews.find((r) => r.historicalStatus === 'PERLU_REVISI') || null;

  // Determine latest Step 1..8 Facilitator revision (used for Section 4.3 revalidation)
  let latestStepRevision: { timestampMs: number; orderIdx: number } | null = null;
  const reviewList = reviews || [];
  for (let idx = 0; idx < reviewList.length; idx += 1) {
    const rev = reviewList[idx];
    if (
      rev.reviewerRoleKey === 'FACILITATOR' &&
      isRevisionDecision(rev.decision) &&
      rev.step >= 1 &&
      rev.step <= 8
    ) {
      if (
        !latestStepRevision ||
        rev.timestampMs > latestStepRevision.timestampMs ||
        (rev.timestampMs === latestStepRevision.timestampMs && idx > latestStepRevision.orderIdx)
      ) {
        latestStepRevision = { timestampMs: rev.timestampMs, orderIdx: idx };
      }
    }
  }

  // Evaluate active Abstrak version's Facilitator review state
  let status: AbstrakStatus = 'BELUM_DIUNGGAH';
  let hasActiveVersionApproval = false;
  let isFinalizationSuspendedByStepChange = false;
  let activeApprovalRecord: StepReviewHistoryItem | null = null;
  let activeRevisionRecord: StepReviewHistoryItem | null = null;

  if (activeVersion) {
    const activeFacReviews = (activeVersion.associatedReviews || []).filter(
      (rev) => rev.reviewerRoleKey === 'FACILITATOR'
    );
    let latestType: 'NONE' | 'APPROVED' | 'REVISION' = 'NONE';
    let latestApp: NormalizedReviewItem | null = null;
    let latestRev: NormalizedReviewItem | null = null;

    for (const rev of activeFacReviews) {
      if (isApprovalDecision(rev.decision)) {
        latestType = 'APPROVED';
        latestApp = rev;
      } else if (isRevisionDecision(rev.decision)) {
        latestType = 'REVISION';
        latestRev = rev;
      } else if (isResetToAwaitingDecision(rev.decision)) {
        latestType = 'NONE';
      }
    }

    if (latestApp) {
      activeApprovalRecord = allReviews.find((r) => r.id === latestApp!.id) || latestApprovalHistory;
    }
    if (latestRev) {
      activeRevisionRecord = allReviews.find((r) => r.id === latestRev!.id) || latestRevisionHistory;
    }

    if (latestType === 'APPROVED' && latestApp) {
      hasActiveVersionApproval = true;
      const appMs = latestApp.timestampMs;
      const appOrder = reviewOrderMap.get(latestApp.id) ?? -1;
      const invalidatedByLaterStepRevision = Boolean(
        latestStepRevision &&
          ((latestStepRevision.timestampMs > 0 &&
            appMs > 0 &&
            (latestStepRevision.timestampMs > appMs ||
              (latestStepRevision.timestampMs === appMs &&
                latestStepRevision.orderIdx > appOrder))) ||
            ((latestStepRevision.timestampMs === 0 || appMs === 0) &&
              latestStepRevision.orderIdx > appOrder))
      );

      if (!isEightStepsAllApproved || invalidatedByLaterStepRevision) {
        isFinalizationSuspendedByStepChange = true;
        status = 'MENUNGGU_REVIEW';
      } else {
        status = 'LULUS_APPROVE';
      }
    } else if (latestType === 'REVISION') {
      status = 'PERLU_REVISI';
    } else {
      status = 'MENUNGGU_REVIEW';
    }
  }

  const isApprovedForFinalization = isEightStepsAllApproved && status === 'LULUS_APPROVE';
  const canFacilitatorReview = Boolean(activeVersion) && isEightStepsAllApproved;
  const canFacilitatorApprove = canFacilitatorReview && status !== 'LULUS_APPROVE';
  const approvalLockReason = !isEightStepsAllApproved ? ABSTRAK_APPROVAL_LOCK_MESSAGE : null;

  let awarenessNotice: string | null = null;
  if (isEightStepsAllApproved) {
    if (status === 'BELUM_DIUNGGAH') {
      awarenessNotice =
        'Progres Risalah 8-Step telah mencapai 100%. Unggah dan selesaikan approval Abstrak untuk menyelesaikan QCC.';
    } else if (status === 'MENUNGGU_REVIEW') {
      awarenessNotice = 'Abstrak sedang menunggu review Facilitator.';
    } else if (status === 'PERLU_REVISI') {
      awarenessNotice = 'Abstrak memerlukan revisi sebelum QCC dapat dinyatakan selesai.';
    } else if (status === 'LULUS_APPROVE') {
      awarenessNotice = 'Abstrak telah disetujui. QCC telah selesai.';
    }
  } else if (isFinalizationSuspendedByStepChange) {
    awarenessNotice =
      'Prasyarat Step 1–8 berubah sehingga finalisasi QCC dievaluasi ulang. File dan riwayat Abstrak tetap tersimpan.';
  }

  const meta = getAbstrakStatusMeta(status);

  return {
    status,
    label: meta.label,
    badgeClass: meta.badgeClass,
    docGroup,
    activeVersion,
    versions,
    totalVersions,
    hasActiveVersionApproval,
    isApprovedForFinalization,
    isFinalizationSuspendedByStepChange,
    isEightStepsAllApproved,
    canFacilitatorApprove,
    canFacilitatorReview,
    approvalLockReason,
    awarenessNotice,
    allReviews,
    latestApprovalRecord: activeApprovalRecord || latestApprovalHistory,
    latestRevisionRecord: activeRevisionRecord || latestRevisionHistory
  };
}

export interface CircleCompletionEvalOptions {
  /** Optional program deadline ISO string; when passed and Circle is not finalized, marks Circle as TERLAMBAT without hiding review/revision context. */
  deadlineIso?: string | null;
  /** Optional explicit schedule-overdue flag (e.g. from program timeline configuration). */
  hasOverdueSchedule?: boolean;
  /** Reference timestamp in ms for deterministic deadline checks (defaults to Date.now()). */
  nowMs?: number;
}

export interface CircleCompletionStatusResult {
  status: CircleCompletionStatus;
  priorityRank: number;
  label: string;
  accentHex: string;
  badgeClass: string;
  statusTitle: string;
  /** Count of Steps currently approved (LULUS_REVIEW) by Facilitator (0..8). */
  approvedCount: number;
  /** Authoritative progress percentage (0..100) derived strictly from approvedCount / 8 (NEVER includes Abstrak). */
  progressPct: number;
  /** Count of Steps with at least one uploaded document (0..8). */
  uploadedCount: number;
  /** All Steps currently in MENUNGGU_REVIEW (including cascade-reset steps). */
  awaitingReviewSteps: number[];
  /** Steps currently actionable for Facilitator review (excludes steps temporarily cascade-blocked behind an unresolved PERLU_REVISI step). */
  actionableAwaitingReviewSteps: number[];
  /** All Steps currently in PERLU_REVISI awaiting participant re-upload. */
  revisionSteps: number[];
  /** Steps with no uploaded document yet. */
  notUploadedSteps: number[];
  /** Preserved secondary flag: true when documents are awaiting Facilitator review (even if Circle is TERLAMBAT). */
  hasPendingReview: boolean;
  /** Preserved secondary flag: true when at least one Step requires participant revision (even if Circle is TERLAMBAT or PERLU_REVIEW). */
  hasPendingRevision: boolean;
  /** True when the program deadline has passed while Circle is not yet SELESAI. */
  isPastDeadline: boolean;
  /** True ONLY when Step 1–8 are ALL approved AND latest Abstrak version is Lulus Approve. */
  isFinalized: boolean;
  /** Single Source of Truth Abstrak finalization state. */
  abstrak: EvaluatedAbstrakState;
  /** Standardized 3-status UI model for Role Circle & Role Facilitator. */
  canonicalStatus: CanonicalStepStatus;
  canonicalSubStatus: BelumApproveSubStatus | null;
  canonicalParentLabel: string;
  canonicalSubLabel: string | null;
  canonicalLabel: string;
  canonicalBadgeClass: string;
  canonicalSubBadgeClass: string | null;
  workflow: FacilitatorEightStepWorkflowResult;
}

/**
 * Single authoritative evaluator for Circle-level completion status across the entire AICON 2027 website
 * (Circle Workspace, Facilitator Overview, Facilitator Data Circle, Business Unit Committee, and Central Committee - HC).
 *
 * Distinct status definitions:
 * 1. SELESAI (Hijau): Step 1–8 ALL Approved by Facilitator AND Abstrak uploaded & Lulus Approve by Facilitator.
 * 2. TERLAMBAT (Merah): Circle has passed the program deadline (when configured) while not finalized OR has zero 8-Step uploads.
 *    Secondary review/revision flags are ALWAYS preserved so pending actions are never hidden.
 * 3. PERLU_REVIEW (Kuning): At least one uploaded Step document (or Abstrak when 8/8 Steps are Approved) awaits Facilitator decision.
 * 4. PERLU_REVISI (Kuning): At least one Step (or Abstrak when 8/8 Steps are Approved) is marked Perlu Revisi.
 * 5. ON_TRACK (Ungu): Circle is progressing within schedule (including 8/8 Steps Approved awaiting Abstrak upload).
 */
export function evaluateCircleCompletionStatus(
  allFiles: (GasEvidenceFile | RawDocumentRecord)[],
  reviews: NormalizedReviewItem[] = [],
  options?: CircleCompletionEvalOptions
): CircleCompletionStatusResult {
  const workflow = evaluateFacilitatorEightStepWorkflow(allFiles, reviews);
  const abstrak = evaluateAbstrakWorkflow(allFiles, reviews, workflow);
  const approvedCount = workflow.approvedCount;
  const progressPct = workflow.approvedProgressPct;
  const uploadedCount = workflow.uploadedCount;
  const revisionSteps = workflow.revisionSteps;
  const awaitingReviewSteps = workflow.awaitingReviewSteps;
  const notUploadedSteps = workflow.notUploadedSteps;

  // Point 11: Abstrak masuk ke Risalah Full Version tetapi TIDAK wajib di-approve untuk status Selesai (8/8 Step Approved)
  const isFinalized = approvedCount >= TOTAL_RISALAH_STEPS;

  // Distinguish newly uploaded / directly reviewable steps from steps that were automatically
  // cascade-reset and remain sequentially blocked until an earlier PERLU_REVISI step is revised.
  const directAwaitingSteps = workflow.steps
    .filter((s) => s.facState.status === 'MENUNGGU_REVIEW' && !s.facState.wasResetByCascade)
    .map((s) => s.step);

  const actionableAwaitingReviewSteps =
    revisionSteps.length > 0 ? directAwaitingSteps : awaitingReviewSteps;

  const hasAbstrakPendingReview =
    approvedCount >= TOTAL_RISALAH_STEPS && abstrak.status === 'MENUNGGU_REVIEW';
  const hasAbstrakPendingRevision =
    approvedCount >= TOTAL_RISALAH_STEPS && abstrak.status === 'PERLU_REVISI';

  const hasPendingReview = actionableAwaitingReviewSteps.length > 0 || hasAbstrakPendingReview;
  const hasPendingRevision = revisionSteps.length > 0 || hasAbstrakPendingRevision;

  const nowMs = options?.nowMs ?? Date.now();
  const deadlineMs = options?.deadlineIso ? parseTimestampMs(options.deadlineIso) : 0;
  const isPastDeadline =
    !isFinalized &&
    (Boolean(options?.hasOverdueSchedule) || (deadlineMs > 0 && nowMs > deadlineMs));

  let status: CircleCompletionStatus;
  let statusTitle: string;

  if (isFinalized) {
    status = 'SELESAI';
    statusTitle = 'Abstrak telah disetujui. QCC telah selesai.';
  } else if (isPastDeadline) {
    status = 'TERLAMBAT';
    const secondaryNotes: string[] = [];
    if (actionableAwaitingReviewSteps.length > 0) {
      secondaryNotes.push(`${actionableAwaitingReviewSteps.length} Step perlu direview`);
    }
    if (revisionSteps.length > 0) {
      secondaryNotes.push(`${revisionSteps.length} Step perlu revisi`);
    }
    if (approvedCount >= TOTAL_RISALAH_STEPS && !abstrak.isApprovedForFinalization) {
      secondaryNotes.push(`Abstrak ${abstrak.label}`);
    }
    statusTitle =
      secondaryNotes.length > 0
        ? `Melewati tenggat waktu penyelesaian (${secondaryNotes.join(', ')}).`
        : 'Melewati tenggat waktu penyelesaian berdasarkan jadwal program.';
  } else if (uploadedCount === 0) {
    status = 'TERLAMBAT';
    statusTitle = 'Belum ada progres unggahan dokumen dalam Risalah 8-Step.';
  } else if (hasPendingReview) {
    status = 'PERLU_REVIEW';
    if (actionableAwaitingReviewSteps.length === 0 && hasAbstrakPendingReview) {
      statusTitle = 'Abstrak sedang menunggu review Facilitator.';
    } else {
      statusTitle = hasPendingRevision
        ? `Terdapat ${actionableAwaitingReviewSteps.length} Step yang menunggu review Fasilitator dan ${revisionSteps.length} Step perlu revisi.`
        : `Terdapat ${actionableAwaitingReviewSteps.length} Step yang telah diunggah dan menunggu keputusan Fasilitator.`;
    }
  } else if (hasPendingRevision) {
    status = 'PERLU_REVISI';
    if (revisionSteps.length === 0 && hasAbstrakPendingRevision) {
      statusTitle = 'Abstrak memerlukan revisi sebelum QCC dapat dinyatakan selesai.';
    } else {
      statusTitle = `Terdapat ${revisionSteps.length} Step yang dinyatakan Perlu Revisi oleh Fasilitator dan menunggu unggahan ulang dari peserta.`;
    }
  } else if (approvedCount >= TOTAL_RISALAH_STEPS) {
    status = 'ON_TRACK';
    statusTitle =
      abstrak.awarenessNotice ||
      'Progres Risalah 8-Step telah mencapai 100%. Unggah dan selesaikan approval Abstrak untuk menyelesaikan QCC.';
  } else {
    status = 'ON_TRACK';
    statusTitle = `${approvedCount} dari 8 Step telah dinyatakan Lulus Review oleh Fasilitator dan masih dalam jadwal penyelesaian.`;
  }

  const style = CIRCLE_STATUS_STYLE_MAP[status];

  const canonicalStatus: CanonicalStepStatus =
    isFinalized ? 'APPROVED' : uploadedCount === 0 ? 'BELUM_SUBMIT' : 'BELUM_APPROVE';
  const canonicalSubStatus: BelumApproveSubStatus | null =
    canonicalStatus !== 'BELUM_APPROVE'
      ? null
      : hasPendingRevision && !hasPendingReview
        ? 'REVISI'
        : 'BELUM_DIREVIEW';
  const canonicalParentLabel =
    canonicalStatus === 'APPROVED'
      ? 'Approved'
      : canonicalStatus === 'BELUM_SUBMIT'
        ? 'Belum Submit'
        : 'Belum Approve';
  const canonicalSubLabel =
    canonicalSubStatus === 'REVISI'
      ? 'Revisi'
      : canonicalSubStatus === 'BELUM_DIREVIEW'
        ? 'Belum Direview'
        : null;
  const canonicalLabel = canonicalSubLabel
    ? `${canonicalParentLabel} • ${canonicalSubLabel}`
    : canonicalParentLabel;
  const canonicalBadgeClass =
    canonicalStatus === 'APPROVED'
      ? 'bg-[#E6F8EE] border-[#C6F0D8] text-[#15803D]'
      : canonicalStatus === 'BELUM_SUBMIT'
        ? 'bg-[#F8F5FD] border-[#E8E1EF] text-[#756B7D]'
        : canonicalSubStatus === 'REVISI'
          ? 'bg-[#FEF5E7] border-[#FDE68A] text-[#B45309]'
          : 'bg-[#F1EAF8] border-[#DDC9EB] text-[#4B1C75]';
  const canonicalSubBadgeClass =
    canonicalSubStatus === 'REVISI'
      ? 'bg-[#FFFBEB] border-[#FCD34D] text-[#92400E]'
      : canonicalSubStatus === 'BELUM_DIREVIEW'
        ? 'bg-[#F8F5FD] border-[#DDC9EB] text-[#4B1C75]'
        : null;

  return {
    status,
    priorityRank: CIRCLE_STATUS_PRIORITY_RANK[status],
    label: style.label,
    accentHex: style.accentHex,
    badgeClass: style.badgeClass,
    statusTitle,
    approvedCount,
    progressPct,
    uploadedCount,
    awaitingReviewSteps,
    actionableAwaitingReviewSteps,
    revisionSteps,
    notUploadedSteps,
    hasPendingReview,
    hasPendingRevision,
    isPastDeadline,
    isFinalized,
    abstrak,
    canonicalStatus,
    canonicalSubStatus,
    canonicalParentLabel,
    canonicalSubLabel,
    canonicalLabel,
    canonicalBadgeClass,
    canonicalSubBadgeClass,
    workflow
  };
}

/**
 * Resolves the authoritative DocumentReviewStatus for a Step's active version in Circle Workspace
 * (e.g., Risalah 8-Step tab), strictly synchronized with consolidated cascade & approval rules.
 */
export function getEffectiveDocumentReviewStatus(
  activeVersion: RisalahDocumentVersion | null,
  consolidatedStep: ConsolidatedStepReview | undefined
): DocumentReviewStatus {
  if (!activeVersion) {
    return consolidatedStep?.aggregateStatus === 'PERLU_REVISI'
      ? 'PERLU_REVISI'
      : 'BELUM_DIUNGGAH';
  }
  if (!consolidatedStep) {
    return activeVersion.reviewStatus;
  }
  if (consolidatedStep.aggregateStatus === 'PERLU_REVISI') {
    return 'PERLU_REVISI';
  }
  if (consolidatedStep.aggregateStatus === 'DISETUJUI') {
    return 'DISETUJUI';
  }
  if (consolidatedStep.aggregateStatus === 'MENUNGGU_REVIEW') {
    return activeVersion.reviewStatus === 'REVISI_DIUNGGAH'
      ? 'REVISI_DIUNGGAH'
      : 'MENUNGGU_REVIEW';
  }
  return 'BELUM_DIUNGGAH';
}

