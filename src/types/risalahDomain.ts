// src/types/risalahDomain.ts
// Stable, explicit domain model for AICON QCC Risalah Digital (backward-compatible with existing localStorage drafts).

export type RisalahDraftValues = Record<number, Record<string, string>>;
export type RisalahStructuredRow = Record<string, any>;
export type RisalahStructuredTables = Record<number, Record<string, RisalahStructuredRow[]>>;

export interface RisalahRawPayload {
  draftValues: RisalahDraftValues;
  structuredTables: RisalahStructuredTables;
  selectedParetoParents?: Record<number, string>;
}

// ---------------------------------------------------------------------------
// Step Domain Entities (Steps 1–8)
// ---------------------------------------------------------------------------

export interface Step1KpiEntity {
  id: string;
  name: string;
  target: string;
  actual: string;
  unit: string;
  direction: string;
  period: string;
  source: string;
  isFocus: boolean;
}

export interface Step1ParetoEntity {
  id: string;
  level: number;
  parent: string;
  category: string;
  value: string;
  unit: string;
}

export interface Step2ObservationEntity {
  id: string;
  factor: string;
  object: string;
  standard: string;
  actual: string;
  placeDate: string;
  pic: string;
  influential: boolean;
  evidence: string;
}

export interface Step3IndicatorEntity {
  id: string;
  kind: 'MAIN' | 'SUPPORTING';
  name: string;
  baseline: string;
  target: string;
  unit: string;
  direction: string;
  period: string;
  source: string;
  reason?: string;
}

export interface Step4RootCauseEntity {
  id: string;
  sourceActualId: string;
  sourceActualText: string;
  whyPathId: string;
  whyChain: string;
  rootCause: string;
  status: string;
  verificationEvidence: string;
  needsReview: boolean;
  hasValidSourceActualRef: boolean;
}

export interface Step5SolutionAlternativeEntity {
  id: string;
  rootCauseId: string;
  title: string;
  description: string;
  scores: Record<string, number>;
  averageScore: number | null;
  hasValidRootCauseRef: boolean;
}

export interface Step5DecisionEntity {
  rootCauseId: string;
  selectedAlternativeIds: string[];
  selectionReason: string;
  hasValidRootCauseRef: boolean;
  invalidAlternativeIds: string[];
}

export interface Step5ActionPlanEntity {
  id: string;
  rootCauseIds: string[];
  rootCauseNames: string[];
  selectedSolutionIds: string[];
  selectedSolutionNames: string[];
  what: string;
  why: string;
  where: string;
  when: string;
  who: string;
  how: string;
  howMuch: string;
  sourceHash: string;
  invalidRootCauseIds: string[];
  invalidSolutionIds: string[];
}

export type Step6ExecutionStatus =
  | 'Belum Dimulai'
  | 'Dalam Proses'
  | 'Selesai'
  | 'Terhambat';

export interface Step6TrialEntity {
  hasTrial: boolean;
  trialDate: string;
  trialPic: string;
  trialParameters: string;
  trialResult: string;
  trialFollowUp: string;
  trialEvidenceUrl: string;
}

export interface Step6ExecutionEntity {
  id: string;
  actionPlanId: string;
  actionName: string;
  rootCauseNames: string[];
  plannedPic: string;
  plannedDate: string;
  actualPic: string;
  actualDate: string;
  status: Step6ExecutionStatus;
  actualResult: string;
  obstacles: string;
  followUp: string;
  evidenceUrl: string;
  trial: Step6TrialEntity;
  needsReview: boolean;
  reviewReason?: string;
  isOrphaned: boolean;
  legacyReferenceFlag: boolean;
  sourceSnapshotHash?: string;
  reviewedAt?: string;
  hasValidActionPlanRef: boolean;
}

export interface Step6MeasurementEntity {
  id: string;
  phase: 'BEFORE' | 'AFTER';
  indicatorId: string;
  indicatorName: string;
  value: string;
  baselineValue?: string;
  targetValue?: string;
  unit: string;
  period: string;
  source: string;
  evidenceUrl: string;
  notes: string;
  hasValidIndicatorRef: boolean;
}

export interface Step7TargetAchievementEntity {
  id: string;
  indicatorId: string;
  indicator: string;
  baseline: string;
  target: string;
  actual: string;
  unit: string;
  formulaSource: string;
  hasValidIndicatorRef: boolean;
}

export interface Step7DirectImpactEntity {
  id: string;
  rootCauseAction: string;
  before: string;
  after: string;
  unit: string;
  evidence: string;
}

export interface Step7BenefitEntity {
  id: string;
  aspect: string;
  benefit: string;
  quantified: boolean;
  value: string;
  unit: string;
  basisEvidence: string;
}

export interface Step8StandardEntity {
  id: string;
  standardType: string;
  reference: string;
  owner: string;
  scope: string;
  effectiveDate: string;
}

export interface Step8SocializationEntity {
  id: string;
  material: string;
  date: string;
  audience: string;
  pic: string;
  evidence: string;
}

export interface Step8MonitoringEntity {
  id: string;
  parameter: string;
  limit: string;
  method: string;
  frequency: string;
  pic: string;
  period: string;
  deviationAction: string;
}

export interface Step8NextPlanEntity {
  id: string;
  planType: string;
  description: string;
  reason: string;
  pic: string;
  targetDate: string;
  area: string;
  reference: string;
}

// ---------------------------------------------------------------------------
// Data Integrity & Legacy Compatibility Markers
// ---------------------------------------------------------------------------

export interface LegacyUnresolvedMarker {
  id: string;
  step: number;
  entityType: string;
  entityId: string;
  reason: string;
  rawSummary: string;
}

export interface DataIntegrityIssue {
  code: string;
  step: number;
  entityType: string;
  entityId: string;
  severity: 'Critical' | 'Required' | 'Warning';
  message: string;
}

export interface RisalahDomainSnapshot {
  schemaVersion: number;
  fingerprint: string;
  step1: {
    theme: string;
    paretoPeriod: string;
    paretoUnit: string;
    kpis: Step1KpiEntity[];
    pareto: Step1ParetoEntity[];
  };
  step2: {
    processFlowCount: number;
    observations: Step2ObservationEntity[];
  };
  step3: {
    indicators: Step3IndicatorEntity[];
    mainIndicator: Step3IndicatorEntity | null;
  };
  step4: {
    whyPathCount: number;
    rootCauseVerification: string;
    rootCauses: Step4RootCauseEntity[];
  };
  step5: {
    alternatives: Step5SolutionAlternativeEntity[];
    decisions: Step5DecisionEntity[];
    actionPlans: Step5ActionPlanEntity[];
  };
  step6: {
    hasPersistedExecutions: boolean;
    executions: Step6ExecutionEntity[];
    beforeMeasurement: Step6MeasurementEntity | null;
    afterMeasurement: Step6MeasurementEntity | null;
    measurements: Step6MeasurementEntity[];
  };
  step7: {
    directImpacts: Step7DirectImpactEntity[];
    targetAchievements: Step7TargetAchievementEntity[];
    qcdsmpeBenefits: Step7BenefitEntity[];
    addedValueCount: number;
  };
  step8: {
    standardizations: Step8StandardEntity[];
    socializations: Step8SocializationEntity[];
    monitoringPlans: Step8MonitoringEntity[];
    nextPlans: Step8NextPlanEntity[];
  };
  legacyUnresolved: LegacyUnresolvedMarker[];
  integrityIssues: DataIntegrityIssue[];
  rawPayload: RisalahRawPayload;
}

// ---------------------------------------------------------------------------
// Workflow, Versioning, Review & Approval Domain Types
// ---------------------------------------------------------------------------

export type WorkflowActorRole =
  | 'CIRCLE_LEADER'
  | 'CIRCLE_MEMBER'
  | 'FACILITATOR'
  | 'COMMITTEE';

export interface WorkflowActor {
  actorId: string;
  actorName: string;
  role: WorkflowActorRole;
}

export type RisalahWorkflowStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'LULUS_REVIEW'
  | 'PERLU_REVISI'
  | 'APPROVED'
  | 'PERLU_REAPPROVAL';

/**
 * Standar 3 status utama yang seragam pada Role Circle & Role Facilitator:
 * - BELUM_SUBMIT: belum ada dokumen/risalah yang disubmit
 * - BELUM_APPROVE: sudah disubmit namun belum disetujui (subStatus: BELUM_DIREVIEW | REVISI)
 * - APPROVED: telah disetujui oleh Facilitator
 */
export type CanonicalStepStatus = 'BELUM_SUBMIT' | 'BELUM_APPROVE' | 'APPROVED';
export type BelumApproveSubStatus = 'BELUM_DIREVIEW' | 'REVISI';
export type CanonicalStepFilter =
  | 'ALL'
  | 'BELUM_SUBMIT'
  | 'BELUM_APPROVE'
  | 'BELUM_DIREVIEW'
  | 'REVISI'
  | 'APPROVED';

export interface NormalizedStepStatusDisplay {
  status: CanonicalStepStatus;
  subStatus: BelumApproveSubStatus | null;
  label: string;
  subLabel: string | null;
  combinedLabel: string;
  badgeClass: string;
  subBadgeClass: string | null;
}

export interface RisalahVersionRecord {
  versionId: string;
  versionNumber: number;
  status: RisalahWorkflowStatus;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string;
  approvedAt?: string;
  frozenAt?: string;
  isFrozen: boolean;
  contentHash: string;
  parentVersionId: string | null;
  previousApprovedVersionId: string | null;
  rawPayload: RisalahRawPayload;
  domainSnapshot: RisalahDomainSnapshot;
}

export type FacilitatorDecision = 'LULUS_REVIEW' | 'PERLU_REVISI';

export interface FacilitatorReviewRecord {
  reviewId: string;
  sequence: number;
  versionId: string;
  decision: FacilitatorDecision;
  reviewerId: string;
  reviewerName: string;
  reviewerRole: 'FACILITATOR';
  comment: string;
  timestamp: string;
}

export interface WorkflowAuditEntry {
  auditId: string;
  timestamp: string;
  action: string;
  versionId: string;
  actorId: string;
  actorName: string;
  actorRole: WorkflowActorRole;
  detail: string;
}

// ---------------------------------------------------------------------------
// Dependency & Impact Engine Domain Types
// ---------------------------------------------------------------------------

export type DependencyType =
  | 'OBSERVATION_TO_ROOT_CAUSE'
  | 'ROOT_CAUSE_TO_SOLUTION'
  | 'ROOT_CAUSE_TO_ACTION'
  | 'SOLUTION_TO_ACTION'
  | 'ACTION_TO_STEP6_EXECUTION'
  | 'INDICATOR_TO_STEP6_MEASUREMENT'
  | 'STEP6_TO_STEP7_EVALUATION'
  | 'STEP7_TO_STEP8_STANDARDIZATION';

export interface DependencyEdge {
  sourceEntityId: string;
  sourceEntityType: string;
  sourceStep: number;
  sourceLabel: string;
  targetEntityId: string;
  targetEntityType: string;
  targetStep: number;
  targetLabel: string;
  dependencyType: DependencyType;
  versionId: string;
}

export interface DependencyResolutionEvidence {
  reviewNote: string;
  verifiedTargetAt?: string;
  verifiedTargetFingerprint?: string;
  reconciliationAction?: 'UPDATED_TARGET' | 'VERIFIED_STILL_VALID' | 'RECONCILED_ORPHAN';
}

export interface DependencyAuditItem {
  timestamp: string;
  event: 'DETECTED' | 'REOPENED' | 'RESOLVED' | 'RESOLUTION_REJECTED';
  actorId: string;
  actorName: string;
  actorRole: WorkflowActorRole;
  note: string;
}

export interface DependencyImpactRecord {
  id: string;
  sourceEntityId: string;
  sourceEntityType: string;
  sourceStep: number;
  sourceLabel: string;
  targetEntityId: string;
  targetEntityType: string;
  targetStep: number;
  targetLabel: string;
  dependencyType: DependencyType;
  versionId: string;
  cascadeDepth: number;
  triggerChange: 'UPDATED' | 'DELETED';
  status: 'OPEN' | 'RESOLVED';
  reason: string;
  detectedAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
  resolvedByName?: string;
  resolvedByRole?: WorkflowActorRole;
  resolutionEvidence?: DependencyResolutionEvidence;
  auditTrail: DependencyAuditItem[];
}

export interface RisalahWorkflowState {
  schemaVersion: number;
  participationId: string;
  projectId: string;
  status: RisalahWorkflowStatus;
  /** Latest created version in the timeline (working draft or submitted/approved). */
  latestVersionId: string;
  /** Version currently bound to the editable form workspace. */
  currentEditableVersionId: string;
  /** Active submitted snapshot currently under or completed review, if any. */
  submittedVersionId: string | null;
  /** Active valid approved version ONLY; explicitly cleared (null) when status is PERLU_REAPPROVAL. */
  approvedVersionId: string | null;
  /** Append-only list of historically approved version IDs preserved for audit & traceability. */
  historicalApprovedVersionIds: string[];
  versions: Record<string, RisalahVersionRecord>;
  facilitatorReviews: FacilitatorReviewRecord[];
  dependencies: DependencyImpactRecord[];
  auditLog: WorkflowAuditEntry[];
}

// ---------------------------------------------------------------------------
// Final Review Engine Types
// ---------------------------------------------------------------------------

export type FindingSeverity = 'Critical' | 'Required' | 'Recommended' | 'Warning';

export interface FinalReviewFinding {
  id: string;
  code: string;
  severity: FindingSeverity;
  step: number;
  entityType?: string;
  entityId?: string;
  title: string;
  message: string;
  actionHint?: string;
  blocksApproval: boolean;
}

export interface FinalReviewReport {
  evaluatedAt: string;
  evaluatedVersionId: string | null;
  evaluatedVersionNumber: number | null;
  workflowStatus: RisalahWorkflowStatus | 'UNVERSIONED_DRAFT';
  usedStaleApprovedVersion: boolean;
  summary: {
    criticalCount: number;
    requiredCount: number;
    warningCount: number;
    recommendedCount: number;
    totalCount: number;
    canSubmit: boolean;
    canApprove: boolean;
  };
  findings: FinalReviewFinding[];
  grouped: Record<FindingSeverity, FinalReviewFinding[]>;
}
