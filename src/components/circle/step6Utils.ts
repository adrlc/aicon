// src/components/circle/step6Utils.ts
// Pure business logic, types, and validation helpers for Step 6 — Pelaksanaan Perbaikan

import { computeStableFingerprint } from '../../lib/stableId';

export type ImplementationStatus =
  | 'Belum Dimulai'
  | 'Dalam Proses'
  | 'Selesai'
  | 'Terhambat';

export interface Step6BeforeData {
  indicatorId?: string;
  indicator: string;
  baseline: string;
  target: string;
  unit: string;
  direction: string;
  period: string;
  description: string;
  evidenceUrl: string;
  notes: string;
}

export interface Step6ProposeImproveItem {
  actionPlanId: string;
  actionName: string;
  rootCauseNames: string[];
  plannedPic: string;
  plannedDate: string;
  proposedCondition: string;
  designDescription: string;
  designEvidenceUrl: string;
  trialPlan: string;
  needsReview?: boolean;
  reviewReason?: string;
  isOrphaned?: boolean;
  sourceSnapshotHash?: string;
}

export interface Step6TrialRecord {
  hasTrial: boolean;
  trialDate: string;
  trialPic: string;
  trialParameters: string;
  trialResult: string;
  trialFollowUp: string;
  trialEvidenceUrl: string;
}

export interface Step6ImplementationItem {
  id: string;
  actionPlanId: string;
  actionName: string;
  rootCauseNames: string[];
  plannedPic: string;
  plannedDate: string;
  actualPic: string;
  actualDate: string;
  status: ImplementationStatus;
  actualResult: string;
  obstacles: string;
  followUp: string;
  evidenceUrl: string;
  trial: Step6TrialRecord;
  needsReview?: boolean;
  reviewReason?: string;
  isOrphaned?: boolean;
  legacyReferenceFlag?: boolean;
  sourceSnapshotHash?: string;
  reviewedAt?: string;
}

export interface Step6AfterData {
  indicatorId?: string;
  indicator: string;
  afterValue: string;
  baselineValue: string;
  targetValue: string;
  unit: string;
  period: string;
  source: string;
  evidenceUrl: string;
  notes: string;
}

export interface Step6ReviewItem {
  id: string;
  title: string;
  status: 'complete' | 'warning' | 'optional';
  label: string;
  detail: string;
}

export const IMPLEMENTATION_STATUSES: ImplementationStatus[] = [
  'Belum Dimulai',
  'Dalam Proses',
  'Selesai',
  'Terhambat'
];

/**
 * Computes a deterministic fingerprint of a Step 5 action plan's key source attributes
 * so Step 6 can detect upstream edits and flag affected items as needsReview without losing data.
 */
export const computeStep5PlanFingerprint = (plan: any): string => {
  const rootCauses: string[] = Array.isArray(plan?.rootCauseNames) && plan.rootCauseNames.length > 0
    ? plan.rootCauseNames
    : plan?.rootCause
      ? [String(plan.rootCause)]
      : [];
  return computeStableFingerprint({
    what: String(plan?.what ?? '').trim(),
    who: String(plan?.who ?? '').trim(),
    when: String(plan?.when ?? '').trim(),
    how: String(plan?.how ?? '').trim(),
    rootCauses: [...rootCauses].map(r => r.trim()).sort()
  });
};

/**
 * Normalizes status strings from English or legacy formats to standardized Indonesian status.
 */
export const normalizeImplementationStatus = (raw: string | undefined): ImplementationStatus => {
  if (!raw) return 'Belum Dimulai';
  const val = raw.trim().toLowerCase();
  if (val === 'done' || val === 'selesai' || val === 'completed') return 'Selesai';
  if (val === 'in progress' || val === 'dalam proses' || val === 'ongoing') return 'Dalam Proses';
  if (val === 'blocked' || val === 'terhambat' || val === 'pending') return 'Terhambat';
  return 'Belum Dimulai';
};

/**
 * Returns color classes and human-readable badge label for each status.
 */
export const getImplementationStatusBadge = (status: ImplementationStatus) => {
  switch (status) {
    case 'Selesai':
      return {
        bg: 'bg-[#10B981]/15',
        text: 'text-[#34D399]',
        border: 'border-[#34D399]/35',
        dot: 'bg-emerald-500',
        label: 'Selesai'
      };
    case 'Dalam Proses':
      return {
        bg: 'bg-[#38BDF8]/15',
        text: 'text-blue-700',
        border: 'border-blue-200',
        dot: 'bg-sky-500',
        label: 'Dalam Proses'
      };
    case 'Terhambat':
      return {
        bg: 'bg-[#F43F5E]/15',
        text: 'text-[#FB7185]',
        border: 'border-[#FB7185]/35',
        dot: 'bg-rose-500',
        label: 'Terhambat'
      };
    case 'Belum Dimulai':
    default:
      return {
        bg: 'bg-[#161233]',
        text: 'text-[#B8B2D6]',
        border: 'border-[#332A63]',
        dot: 'bg-slate-400',
        label: 'Belum Dimulai'
      };
  }
};

function hasUserExecutionProgress(item: Step6ImplementationItem): boolean {
  return Boolean(
    item.status !== 'Belum Dimulai' ||
    item.actualResult.trim() ||
    item.actualDate.trim() ||
    item.obstacles.trim() ||
    item.followUp.trim() ||
    item.evidenceUrl.trim() ||
    item.trial?.hasTrial
  );
}

/**
 * Synchronizes Step 5 Action Plans into Step 6 Implementation Items non-destructively:
 * - Uses Step 5 actionPlanId as primary stable foreign key.
 * - Detects upstream Step 5 modifications and flags affected Step 6 items with needsReview=true
 *   instead of overwriting or deleting user execution/trial data.
 * - Preserves orphaned Step 6 records whose Step 5 action was deleted with isOrphaned=true & needsReview=true
 *   (NEVER silently drops user execution records).
 */
export const syncStep6Implementations = (
  step5ActionPlans: any[],
  existingImplementations: Step6ImplementationItem[]
): Step6ImplementationItem[] => {
  const safeExisting = Array.isArray(existingImplementations) ? existingImplementations : [];

  if (!Array.isArray(step5ActionPlans) || step5ActionPlans.length === 0) {
    return safeExisting.map(item => ({
      ...item,
      isOrphaned: true,
      needsReview: true,
      reviewReason:
        item.reviewReason ||
        'Referensi rencana tindakan Step 5 tidak ditemukan atau telah dihapus.'
    }));
  }

  const existingByPlanId = new Map<string, Step6ImplementationItem>();
  const existingByNameLower = new Map<string, Step6ImplementationItem>();
  safeExisting.forEach(item => {
    if (item.actionPlanId) existingByPlanId.set(item.actionPlanId, item);
    if (item.actionName) existingByNameLower.set(item.actionName.trim().toLowerCase(), item);
  });

  const matchedExistingIds = new Set<string>();

  const syncedFromStep5: Step6ImplementationItem[] = step5ActionPlans.map((plan, idx) => {
    const hasExplicitPlanId = typeof plan?.id === 'string' && plan.id.trim().length > 0;
    const planId = hasExplicitPlanId ? plan.id.trim() : `plan-${idx + 1}`;
    const planName = (plan?.what || '').trim();
    const keyByName = planName.toLowerCase();

    const byId = existingByPlanId.get(planId);
    const byName = !byId && keyByName ? existingByNameLower.get(keyByName) : undefined;
    // Prevent rebinding a Step 6 item that already explicitly belongs to a different existing Step 5 plan
    const matchedByLegacyName =
      byName && (!byName.actionPlanId || !step5ActionPlans.some(p => p?.id === byName.actionPlanId))
        ? byName
        : undefined;

    const existing = byId || matchedByLegacyName;
    const matchedViaLegacyFallback = Boolean(!byId && matchedByLegacyName);

    const rootCauses: string[] = Array.isArray(plan?.rootCauseNames) && plan.rootCauseNames.length > 0
      ? plan.rootCauseNames
      : plan?.rootCause
        ? [String(plan.rootCause)]
        : [];

    const currentPlanHash = computeStep5PlanFingerprint(plan);

    if (existing) {
      matchedExistingIds.add(existing.id);

      const nameChanged = Boolean(planName && existing.actionName && existing.actionName.trim() !== planName);
      const picChanged = Boolean((plan?.who || '').trim() && existing.plannedPic && existing.plannedPic.trim() !== (plan?.who || '').trim());
      const dateChanged = Boolean((plan?.when || '').trim() && existing.plannedDate && existing.plannedDate.trim() !== (plan?.when || '').trim());
      const hashChanged = Boolean(existing.sourceSnapshotHash && existing.sourceSnapshotHash !== currentPlanHash);
      const sourceModified = hashChanged || ((nameChanged || picChanged || dateChanged) && hasUserExecutionProgress(existing));

      const nextNeedsReview = sourceModified ? true : Boolean(existing.needsReview);
      const nextReviewReason = sourceModified
        ? 'Rencana tindakan Step 5 berubah setelah pencatatan Step 6 dimulai. Verifikasi kesesuaian pelaksanaan aktual.'
        : existing.needsReview
          ? existing.reviewReason
          : undefined;

      return {
        ...existing,
        actionPlanId: planId,
        actionName: planName || existing.actionName,
        rootCauseNames: rootCauses.length > 0 ? rootCauses : existing.rootCauseNames,
        plannedPic: plan?.who || existing.plannedPic,
        plannedDate: plan?.when || existing.plannedDate,
        isOrphaned: false,
        legacyReferenceFlag: existing.legacyReferenceFlag || matchedViaLegacyFallback || !hasExplicitPlanId,
        needsReview: nextNeedsReview,
        reviewReason: nextReviewReason,
        sourceSnapshotHash: existing.sourceSnapshotHash && sourceModified ? existing.sourceSnapshotHash : currentPlanHash
      };
    }

    return {
      id: `impl-${planId}`,
      actionPlanId: planId,
      actionName: planName || `Tindakan #${idx + 1}`,
      rootCauseNames: rootCauses,
      plannedPic: plan?.who || '',
      plannedDate: plan?.when || '',
      actualPic: plan?.who || '',
      actualDate: '',
      status: 'Belum Dimulai',
      actualResult: '',
      obstacles: '',
      followUp: '',
      evidenceUrl: '',
      trial: {
        hasTrial: false,
        trialDate: '',
        trialPic: '',
        trialParameters: '',
        trialResult: '',
        trialFollowUp: '',
        trialEvidenceUrl: ''
      },
      needsReview: false,
      isOrphaned: false,
      legacyReferenceFlag: !hasExplicitPlanId,
      sourceSnapshotHash: currentPlanHash
    };
  });

  // Preserve orphaned Step 6 records whose Step 5 action plan was deleted (NEVER silently drop!)
  const orphanedRecords: Step6ImplementationItem[] = safeExisting
    .filter(item => !matchedExistingIds.has(item.id))
    .map(item => ({
      ...item,
      isOrphaned: true,
      needsReview: true,
      reviewReason:
        'Referensi tindakan Step 5 tidak ditemukan atau telah dihapus. Data pelaksanaan tetap dipertahankan untuk ditinjau.'
    }));

  return [...syncedFromStep5, ...orphanedRecords];
};

/**
 * Marks a non-orphaned Step 6 implementation item as reviewed and updates its sourceSnapshotHash.
 */
export const acknowledgeStep6ItemReviewed = (
  item: Step6ImplementationItem,
  latestStep5Plan?: any
): Step6ImplementationItem => {
  if (item.isOrphaned) {
    return item;
  }
  return {
    ...item,
    needsReview: false,
    reviewReason: undefined,
    reviewedAt: new Date().toISOString(),
    sourceSnapshotHash: latestStep5Plan ? computeStep5PlanFingerprint(latestStep5Plan) : item.sourceSnapshotHash
  };
};

/**
 * Synchronizes Step 5 Action Plans into Step 6 Propose Improve Items non-destructively.
 */
export const syncStep6Proposals = (
  step5ActionPlans: any[],
  existingProposals: Step6ProposeImproveItem[]
): Step6ProposeImproveItem[] => {
  const safeExisting = Array.isArray(existingProposals) ? existingProposals : [];
  if (!Array.isArray(step5ActionPlans) || step5ActionPlans.length === 0) {
    return safeExisting.map(item => ({
      ...item,
      isOrphaned: true,
      needsReview: true,
      reviewReason: item.reviewReason || 'Referensi rencana tindakan Step 5 tidak ditemukan.'
    }));
  }

  const existingByPlanId = new Map<string, Step6ProposeImproveItem>();
  const existingByName = new Map<string, Step6ProposeImproveItem>();
  safeExisting.forEach(item => {
    if (item.actionPlanId) existingByPlanId.set(item.actionPlanId, item);
    if (item.actionName) existingByName.set(item.actionName.trim().toLowerCase(), item);
  });

  const matchedPlanIds = new Set<string>();

  const synced = step5ActionPlans.map((plan, idx) => {
    const planId = (plan?.id || '').trim() || `plan-${idx + 1}`;
    const planName = (plan?.what || '').trim();
    const keyByName = planName.toLowerCase();
    const existing = existingByPlanId.get(planId) || (keyByName ? existingByName.get(keyByName) : undefined);

    const rootCauses: string[] = Array.isArray(plan?.rootCauseNames) && plan.rootCauseNames.length > 0
      ? plan.rootCauseNames
      : plan?.rootCause
        ? [String(plan.rootCause)]
        : [];
    const currentHash = computeStep5PlanFingerprint(plan);

    if (existing) {
      matchedPlanIds.add(existing.actionPlanId);
      const changed = Boolean(existing.sourceSnapshotHash && existing.sourceSnapshotHash !== currentHash);
      return {
        ...existing,
        actionPlanId: planId,
        actionName: planName || existing.actionName,
        rootCauseNames: rootCauses.length > 0 ? rootCauses : existing.rootCauseNames,
        plannedPic: plan?.who || existing.plannedPic,
        plannedDate: plan?.when || existing.plannedDate,
        isOrphaned: false,
        needsReview: changed ? true : Boolean(existing.needsReview),
        reviewReason: changed
          ? 'Rencana tindakan Step 5 berubah; periksa kembali rancangan perbaikan.'
          : existing.reviewReason,
        sourceSnapshotHash: existing.sourceSnapshotHash && changed ? existing.sourceSnapshotHash : currentHash
      };
    }

    return {
      actionPlanId: planId,
      actionName: planName || `Tindakan #${idx + 1}`,
      rootCauseNames: rootCauses,
      plannedPic: plan?.who || '',
      plannedDate: plan?.when || '',
      proposedCondition: plan?.how ? `Metode pelaksanaan: ${plan.how}` : '',
      designDescription: '',
      designEvidenceUrl: '',
      trialPlan: '',
      needsReview: false,
      isOrphaned: false,
      sourceSnapshotHash: currentHash
    };
  });

  const orphaned = safeExisting
    .filter(item => !matchedPlanIds.has(item.actionPlanId))
    .map(item => ({
      ...item,
      isOrphaned: true,
      needsReview: true,
      reviewReason: 'Referensi tindakan Step 5 tidak ditemukan atau telah dihapus.'
    }));

  return [...synced, ...orphaned];
};

/**
 * Generates audit checklist items for the Review Pelaksanaan tab (8 items).
 */
export const buildStep6ReviewChecklist = (
  step5ActionPlans: any[],
  implementations: Step6ImplementationItem[],
  beforeData: Step6BeforeData,
  afterData: Step6AfterData
): Step6ReviewItem[] => {
  const items: Step6ReviewItem[] = [];

  // 1. All Step 5 actions listed & valid references
  const totalStep5 = (step5ActionPlans ?? []).length;
  const activeImpls = implementations.filter(i => !i.isOrphaned);
  const orphanedCount = implementations.filter(i => i.isOrphaned).length;
  const needsReviewCount = implementations.filter(i => i.needsReview && !i.isOrphaned).length;

  if (totalStep5 === 0) {
    items.push({
      id: 'step5-actions',
      title: 'Tindakan dari Step 5',
      status: 'warning',
      label: 'Belum ada tindakan Step 5',
      detail: 'Belum ditemukan rencana tindakan 5W2H dari Step 5. Lengkapi Step 5 terlebih dahulu.'
    });
  } else if (orphanedCount > 0 || needsReviewCount > 0) {
    items.push({
      id: 'step5-actions',
      title: 'Tindakan dari Step 5',
      status: 'warning',
      label: 'Perlu peninjauan',
      detail: `${orphanedCount > 0 ? `${orphanedCount} catatan kehilangan referensi Step 5. ` : ''}${needsReviewCount > 0 ? `${needsReviewCount} tindakan perlu ditinjau karena perubahan Step 5.` : ''}`.trim()
    });
  } else if (activeImpls.length >= totalStep5) {
    items.push({
      id: 'step5-actions',
      title: 'Tindakan dari Step 5',
      status: 'complete',
      label: 'Lengkap',
      detail: `Seluruh ${totalStep5} tindakan dari Step 5 tercantum lengkap dan terhubung stabil di Step 6.`
    });
  } else {
    items.push({
      id: 'step5-actions',
      title: 'Tindakan dari Step 5',
      status: 'warning',
      label: 'Perlu disinkronkan',
      detail: `Baru ${activeImpls.length} dari ${totalStep5} tindakan Step 5 yang tercatat.`
    });
  }

  // 2. Action execution statuses
  const withoutStatus = implementations.filter(i => !i.status);
  if (implementations.length === 0) {
    items.push({
      id: 'action-statuses',
      title: 'Status Pelaksanaan Tindakan',
      status: 'warning',
      label: 'Belum diisi',
      detail: 'Belum ada tindakan untuk diperiksa statusnya.'
    });
  } else if (withoutStatus.length === 0) {
    const doneCount = implementations.filter(i => i.status === 'Selesai').length;
    const inProgressCount = implementations.filter(i => i.status === 'Dalam Proses').length;
    const notStartedCount = implementations.filter(i => i.status === 'Belum Dimulai').length;
    const blockedCount = implementations.filter(i => i.status === 'Terhambat').length;

    items.push({
      id: 'action-statuses',
      title: 'Status Pelaksanaan Tindakan',
      status: 'complete',
      label: 'Lengkap',
      detail: `Semua tindakan memiliki status (${doneCount} Selesai, ${inProgressCount} Dalam Proses, ${notStartedCount} Belum Dimulai, ${blockedCount} Terhambat).`
    });
  } else {
    items.push({
      id: 'action-statuses',
      title: 'Status Pelaksanaan Tindakan',
      status: 'warning',
      label: 'Perlu dilengkapi',
      detail: `${withoutStatus.length} tindakan belum memiliki status pelaksanaan.`
    });
  }

  // 3. Execution realization details for Selesai actions
  const completedWithoutDetails = implementations.filter(
    i => i.status === 'Selesai' && (!i.actualResult.trim() || !i.actualDate.trim())
  );
  if (completedWithoutDetails.length > 0) {
    items.push({
      id: 'execution-results',
      title: 'Catatan Hasil Pelaksanaan',
      status: 'warning',
      label: 'Perlu dilengkapi',
      detail: `${completedWithoutDetails.length} tindakan berstatus Selesai belum mencatat tanggal aktual atau hasil pelaksanaan.`
    });
  } else {
    items.push({
      id: 'execution-results',
      title: 'Catatan Hasil Pelaksanaan',
      status: 'complete',
      label: 'Lengkap',
      detail: 'Catatan hasil pelaksanaan aktual terdokumentasi dengan baik.'
    });
  }

  // 4. Before data available & linked to Step 3
  if (beforeData.baseline || beforeData.description.trim()) {
    items.push({
      id: 'before-data',
      title: 'Kondisi Sebelum Perbaikan (Before)',
      status: 'complete',
      label: 'Tersedia',
      detail: `Baseline terhubung dengan Step 3 (${beforeData.baseline || '—'} ${beforeData.unit || ''}${beforeData.indicatorId ? ` · ID: ${beforeData.indicatorId}` : ''}).`
    });
  } else {
    items.push({
      id: 'before-data',
      title: 'Kondisi Sebelum Perbaikan (Before)',
      status: 'warning',
      label: 'Perlu dilengkapi',
      detail: 'Data baseline atau uraian kondisi awal sebelum perbaikan belum terisi.'
    });
  }

  // 5. Trial recorded if conducted
  const trialActions = implementations.filter(i => i.trial.hasTrial);
  if (trialActions.length > 0) {
    const trialComplete = trialActions.every(i => i.trial.trialResult.trim() && i.trial.trialDate.trim());
    items.push({
      id: 'trial-records',
      title: 'Dokumentasi Trial / Uji Coba',
      status: trialComplete ? 'complete' : 'warning',
      label: trialComplete ? 'Tercatat lengkap' : 'Perlu dilengkapi',
      detail: trialComplete
        ? `${trialActions.length} tindakan mencatat pelaksanaan trial dengan hasil yang dibedakan dari implementasi final.`
        : `${trialActions.length} tindakan mengaktifkan trial, namun hasil atau tanggal trial belum lengkap.`
    });
  } else {
    items.push({
      id: 'trial-records',
      title: 'Dokumentasi Trial / Uji Coba',
      status: 'optional',
      label: 'Tidak ada trial',
      detail: 'Tidak ada tindakan yang membutuhkan trial pengujian awal (opsional).'
    });
  }

  // 6. After data traceability
  if (afterData.afterValue.trim()) {
    items.push({
      id: 'after-data',
      title: 'Kondisi Sesudah Perbaikan (After)',
      status: 'complete',
      label: 'Tercatat',
      detail: `Pengukuran realisasi sesudah perbaikan tercatat: ${afterData.afterValue} ${afterData.unit} (Sumber: ${afterData.source || 'Belum dicatat'}).`
    });
  } else {
    items.push({
      id: 'after-data',
      title: 'Kondisi Sesudah Perbaikan (After)',
      status: 'optional',
      label: 'Dalam pengukuran',
      detail: 'Nilai aktual sesudah perbaikan belum tercatat (dapat diisi bertahap saat pengukuran selesai).'
    });
  }

  // 7. Evidence references
  const hasEvidence =
    beforeData.evidenceUrl.trim() ||
    afterData.evidenceUrl.trim() ||
    implementations.some(i => i.evidenceUrl.trim() || i.trial.trialEvidenceUrl.trim());
  items.push({
    id: 'evidence-ref',
    title: 'Referensi Bukti Pendukung',
    status: hasEvidence ? 'complete' : 'optional',
    label: hasEvidence ? 'Tersedia' : 'Opsional',
    detail: hasEvidence
      ? 'Terdapat referensi foto, dokumen, atau logbook pendukung perbaikan.'
      : 'Referensi bukti foto/dokumen belum ditautkan (disarankan jika tersedia).'
  });

  // 8. Slide preview readiness
  items.push({
    id: 'slide-preview',
    title: 'Kesiapan Slide Presentasi 16:9',
    status: 'complete',
    label: 'Siap',
    detail: 'Tata letak Before-After dan matriks pelaksanaan siap ditampilkan pada slide Step 6.'
  });

  return items;
};

/**
 * Validates Step 6 issues for RisalahTab.
 * Rules:
 * - Does NOT block draft saving or submission merely because actions are in progress.
 * - Verifies Step 5 actions are present and mapped to Step 6 executions.
 * - Requires both actualDate and actualResult when status is 'Selesai'.
 * - Flags orphaned Step 6 records (missing Step 5 reference) and items marked needsReview.
 * - Flags missing obstacles or follow-ups for 'Terhambat' actions.
 * - Flags Trial vs After measurement conflation.
 */
export const validateStep6Issues = (
  step5ActionPlans: any[],
  implementations: Step6ImplementationItem[],
  beforeData?: Step6BeforeData,
  afterData?: Step6AfterData
): string[] => {
  const issues: string[] = [];

  const totalStep5 = (step5ActionPlans ?? []).length;
  if (totalStep5 === 0) {
    issues.push('Belum ada rencana tindakan dari Step 5 yang masuk ke pelaksanaan Step 6.');
    return issues;
  }

  if (!Array.isArray(implementations) || implementations.length === 0) {
    issues.push('Daftar pelaksanaan tindakan Step 6 belum tercatat atau belum tersinkronisasi.');
    return issues;
  }

  const implByPlanId = new Set(implementations.map(i => i.actionPlanId).filter(Boolean));
  step5ActionPlans.forEach((plan, idx) => {
    const expectedId = (plan?.id || '').trim() || `plan-${idx + 1}`;
    if (!implByPlanId.has(expectedId)) {
      const label = (plan?.what || '').trim() || `Tindakan #${idx + 1}`;
      issues.push(`Tindakan Step 5 “${label}” belum memiliki catatan pelaksanaan di Step 6.`);
    }
  });

  // Check each implementation
  implementations.forEach((item, idx) => {
    const actionLabel = item.actionName || `Tindakan #${idx + 1}`;

    if (item.isOrphaned) {
      issues.push(
        `Catatan pelaksanaan “${actionLabel}” kehilangan referensi rencana tindakan Step 5 (${item.actionPlanId || 'tanpa ID'}). Tinjau dan rekonsiliasi data ini.`
      );
    } else if (item.needsReview) {
      issues.push(
        `Tindakan “${actionLabel}” ditandai perlu ditinjau ulang karena rencana tindakan Step 5 berubah.`
      );
    }

    if (!item.status) {
      issues.push(`Tindakan “${actionLabel}” belum memiliki status pelaksanaan.`);
    }

    if (item.status === 'Selesai') {
      if (!item.actualResult.trim()) {
        issues.push(`Tindakan “${actionLabel}” berstatus Selesai, namun hasil atau catatan pelaksanaan belum dicatat.`);
      }
      if (!item.actualDate.trim()) {
        issues.push(`Tindakan “${actionLabel}” berstatus Selesai, namun tanggal pelaksanaan aktual belum dicatat.`);
      }
    }

    if (item.status === 'Terhambat') {
      if (!item.obstacles.trim() && !item.followUp.trim()) {
        issues.push(`Tindakan “${actionLabel}” berstatus Terhambat, disarankan mencatat kendala dan rencana tindak lanjut.`);
      }
    }

    if (item.trial.hasTrial) {
      if (!item.trial.trialResult.trim() && !item.trial.trialParameters.trim()) {
        issues.push(`Tindakan “${actionLabel}” mengaktifkan trial, namun parameter atau hasil uji coba belum dicatat.`);
      }
      if (
        item.trial.trialResult.trim() &&
        item.actualResult.trim() &&
        item.trial.trialResult.trim().toLowerCase() === item.actualResult.trim().toLowerCase()
      ) {
        issues.push(
          `Tindakan “${actionLabel}”: hasil trial sama persis dengan hasil implementasi aktual. Bedakan hasil uji coba trial dari hasil implementasi final.`
        );
      }
    }
  });

  // Check Before/After indicator consistency when indicatorId is explicitly specified
  if (
    beforeData?.indicatorId &&
    afterData?.indicatorId &&
    afterData.afterValue.trim() &&
    beforeData.indicatorId !== afterData.indicatorId
  ) {
    issues.push(
      `Indikator pengukuran Before (${beforeData.indicatorId}) berbeda dengan indikator pengukuran After (${afterData.indicatorId}).`
    );
  }

  // Check After value vs Trial
  if (afterData && afterData.afterValue.trim()) {
    const matchingTrial = implementations.find(
      i => i.trial.hasTrial && i.trial.trialResult.trim() && i.trial.trialResult.trim() === afterData.afterValue.trim()
    );
    if (matchingTrial) {
      issues.push('Perhatian: Hasil trial tidak otomatis menjadi nilai After final tanpa penjelasan pengukuran aktual.');
    }
  }

  return issues;
};
