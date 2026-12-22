// src/services/risalahDomainAdapter.ts
// Non-destructive adapter & normalizer bridging existing Risalah localStorage drafts
// (draftValues + structuredTables) to the stable RisalahDomainSnapshot model.

import { computeStableFingerprint, deepClone, generateStableId } from '../lib/stableId';
import {
  DataIntegrityIssue,
  LegacyUnresolvedMarker,
  RisalahDomainSnapshot,
  RisalahRawPayload,
  Step1KpiEntity,
  Step1ParetoEntity,
  Step2ObservationEntity,
  Step3IndicatorEntity,
  Step4RootCauseEntity,
  Step5ActionPlanEntity,
  Step5DecisionEntity,
  Step5SolutionAlternativeEntity,
  Step6ExecutionEntity,
  Step6ExecutionStatus,
  Step6MeasurementEntity,
  Step7BenefitEntity,
  Step7DirectImpactEntity,
  Step7TargetAchievementEntity,
  Step8MonitoringEntity,
  Step8NextPlanEntity,
  Step8SocializationEntity,
  Step8StandardEntity
} from '../types/risalahDomain';
import { computeAverageScore, STANDARD_ASPECTS } from '../components/circle/step5Utils';

export const RISALAH_DOMAIN_SCHEMA_VERSION = 2;
export const STEP3_MAIN_INDICATOR_ID = 'ind-step3-main';

function normalizeStep6Status(raw: string | undefined): Step6ExecutionStatus {
  if (!raw) return 'Belum Dimulai';
  const val = raw.trim().toLowerCase();
  if (val === 'done' || val === 'selesai' || val === 'completed') return 'Selesai';
  if (val === 'in progress' || val === 'dalam proses' || val === 'ongoing') return 'Dalam Proses';
  if (val === 'blocked' || val === 'terhambat' || val === 'pending') return 'Terhambat';
  return 'Belum Dimulai';
}

function isRowPopulated(row: Record<string, any> | undefined): boolean {
  if (!row || typeof row !== 'object') return false;
  return Object.entries(row).some(([key, value]) => {
    if (key === 'id' || key === 'actionPlanId' || key === 'indicatorId') return false;
    if (typeof value === 'string') return value.trim().length > 0;
    if (typeof value === 'number') return Number.isFinite(value);
    if (Array.isArray(value)) return value.length > 0;
    return false;
  });
}

function deterministicLegacyId(prefix: string, seed: string): string {
  return `${prefix}-legacy-${computeStableFingerprint(seed).replace(/^fp-/, '')}`;
}

export function computeStep5ActionSourceHash(plan: {
  what?: string;
  who?: string;
  when?: string;
  how?: string;
  where?: string;
  rootCauseIds?: string[];
  rootCauseNames?: string[];
  selectedSolutionIds?: string[];
}): string {
  return computeStableFingerprint({
    what: (plan.what ?? '').trim(),
    who: (plan.who ?? '').trim(),
    when: (plan.when ?? '').trim(),
    how: (plan.how ?? '').trim(),
    where: (plan.where ?? '').trim(),
    rootCauseIds: Array.isArray(plan.rootCauseIds) ? [...plan.rootCauseIds].sort() : [],
    rootCauseNames: Array.isArray(plan.rootCauseNames) ? [...plan.rootCauseNames].sort() : [],
    selectedSolutionIds: Array.isArray(plan.selectedSolutionIds) ? [...plan.selectedSolutionIds].sort() : []
  });
}

/**
 * Non-destructively ensures stable IDs on structured rows in a raw payload without deleting any legacy fields.
 */
export function migrateLegacyPayloadNonDestructive(raw: RisalahRawPayload): {
  payload: RisalahRawPayload;
  migratedCount: number;
} {
  const cloned = deepClone(raw);
  cloned.draftValues = cloned.draftValues ?? {};
  cloned.structuredTables = cloned.structuredTables ?? {};
  let migratedCount = 0;

  const ensureIdsOnTable = (step: number, tableKey: string, prefix: string) => {
    const rows = cloned.structuredTables[step]?.[tableKey];
    if (!Array.isArray(rows) || rows.length === 0) return;
    cloned.structuredTables[step][tableKey] = rows.map(row => {
      if (!row || typeof row !== 'object') return row;
      if (typeof row.id === 'string' && row.id.trim()) {
        return row;
      }
      migratedCount += 1;
      return { ...row, id: generateStableId(prefix) };
    });
  };

  ensureIdsOnTable(1, 'kpis', 'kpi');
  ensureIdsOnTable(1, 'pareto', 'par');
  ensureIdsOnTable(2, 'processFlow', 'proc');
  ensureIdsOnTable(2, 'observations', 'obs');
  ensureIdsOnTable(3, 'supportingMetrics', 'ind');
  ensureIdsOnTable(4, 'rootCauses', 'rc');
  ensureIdsOnTable(5, 'solutionAlternatives', 'alt');
  ensureIdsOnTable(5, 'actionPlan', 'act');
  ensureIdsOnTable(6, 'implementationStatus', 'impl');
  ensureIdsOnTable(7, 'directImpact', 'imp');
  ensureIdsOnTable(7, 'targetAchievement', 'eval');
  ensureIdsOnTable(7, 'qcdsmpe', 'ben');
  ensureIdsOnTable(8, 'standardization', 'std');
  ensureIdsOnTable(8, 'socialization', 'soc');
  ensureIdsOnTable(8, 'monitoringPlan', 'mon');
  ensureIdsOnTable(8, 'nextPlan', 'nxt');

  // Ensure Step 3 main indicator reference is recorded if Step 3 targetMetric exists and Step 6 lacks indicatorId
  if ((cloned.draftValues[3]?.targetMetric ?? '').trim()) {
    if (!cloned.draftValues[6]) cloned.draftValues[6] = {};
    if (!cloned.draftValues[6].beforeIndicatorId) {
      cloned.draftValues[6].beforeIndicatorId = STEP3_MAIN_INDICATOR_ID;
      migratedCount += 1;
    }
    if (!cloned.draftValues[6].afterIndicatorId) {
      cloned.draftValues[6].afterIndicatorId = STEP3_MAIN_INDICATOR_ID;
      migratedCount += 1;
    }
  }

  return { payload: cloned, migratedCount };
}

/**
 * Normalizes existing RisalahTab draftValues + structuredTables into a strongly-typed,
 * relationally verified RisalahDomainSnapshot without mutating or deleting legacy data.
 */
export function normalizeRisalahToDomain(raw: RisalahRawPayload): RisalahDomainSnapshot {
  const draftValues = raw?.draftValues ?? {};
  const structuredTables = raw?.structuredTables ?? {};
  const legacyUnresolved: LegacyUnresolvedMarker[] = [];
  const integrityIssues: DataIntegrityIssue[] = [];

  const checkDuplicateIds = (step: number, entityType: string, ids: string[]) => {
    const seen = new Set<string>();
    const reported = new Set<string>();
    for (const id of ids) {
      if (!id) continue;
      if (seen.has(id) && !reported.has(id)) {
        reported.add(id);
        integrityIssues.push({
          code: 'DUPLICATE_ENTITY_ID',
          step,
          entityType,
          entityId: id,
          severity: 'Critical',
          message: `Terdeteksi ID duplikat "${id}" pada ${entityType} di Step ${step}.`
        });
      }
      seen.add(id);
    }
  };

  // ---------------- Step 1 ----------------
  const rawKpis = Array.isArray(structuredTables[1]?.kpis) ? structuredTables[1].kpis : [];
  const kpis: Step1KpiEntity[] = rawKpis.filter(isRowPopulated).map((row, idx) => {
    const id = (row.id ?? '').trim() || deterministicLegacyId('kpi', `${idx}:${row.name ?? ''}`);
    return {
      id,
      name: (row.name ?? '').trim(),
      target: String(row.target ?? '').trim(),
      actual: String(row.actual ?? '').trim(),
      unit: (row.unit ?? '').trim(),
      direction: (row.direction ?? '').trim(),
      period: (row.period ?? '').trim(),
      source: (row.source ?? '').trim(),
      isFocus: row.focus === 'Ya'
    };
  });
  checkDuplicateIds(1, 'Step1KPI', kpis.map(k => k.id));

  const rawPareto = Array.isArray(structuredTables[1]?.pareto) ? structuredTables[1].pareto : [];
  const pareto: Step1ParetoEntity[] = rawPareto.filter(isRowPopulated).map((row, idx) => {
    const id = (row.id ?? '').trim() || deterministicLegacyId('par', `${idx}:${row.level ?? 1}:${row.category ?? ''}`);
    return {
      id,
      level: Number(row.level) || 1,
      parent: (row.parent ?? '').trim(),
      category: (row.category ?? '').trim(),
      value: String(row.value ?? '').trim(),
      unit: (row.unit ?? '').trim()
    };
  });
  checkDuplicateIds(1, 'Step1Pareto', pareto.map(p => p.id));

  // ---------------- Step 2 ----------------
  const rawProcessFlow = Array.isArray(structuredTables[2]?.processFlow) ? structuredTables[2].processFlow : [];
  const processFlowCount = rawProcessFlow.filter(isRowPopulated).length;

  const rawObs = Array.isArray(structuredTables[2]?.observations) ? structuredTables[2].observations : [];
  const observations: Step2ObservationEntity[] = rawObs.filter(isRowPopulated).map((row, idx) => {
    const id = (row.id ?? '').trim() || deterministicLegacyId('obs', `${idx}:${row.factor ?? ''}:${row.actual ?? row.object ?? ''}`);
    return {
      id,
      factor: (row.factor ?? '').trim(),
      object: (row.object ?? '').trim(),
      standard: (row.standard ?? '').trim(),
      actual: (row.actual ?? '').trim(),
      placeDate: (row.placeDate ?? '').trim(),
      pic: (row.pic ?? '').trim(),
      influential: row.influential === 'Ya',
      evidence: (row.evidence ?? '').trim()
    };
  });
  checkDuplicateIds(2, 'Step2Observation', observations.map(o => o.id));
  const observationIdSet = new Set(observations.map(o => o.id));
  const observationTextSet = new Set(
    observations.flatMap(o => [o.actual.toLowerCase(), o.object.toLowerCase()].filter(Boolean))
  );

  // ---------------- Step 3 ----------------
  const indicators: Step3IndicatorEntity[] = [];
  const mainMetricName = (draftValues[3]?.targetMetric ?? '').trim();
  const mainBaseline = (draftValues[3]?.targetBaseline ?? '').trim();
  const mainTarget = (draftValues[3]?.targetGoal ?? '').trim();
  const mainUnit = (draftValues[3]?.targetUnit ?? '').trim();
  const mainDirection = (draftValues[3]?.targetDirection ?? '').trim();
  const mainPeriod = (draftValues[3]?.targetPeriod ?? '').trim();
  const mainSource = (draftValues[3]?.targetSource ?? '').trim();
  const mainReason = (draftValues[3]?.targetMethod ?? '').trim();

  let mainIndicator: Step3IndicatorEntity | null = null;
  if (mainMetricName || mainBaseline || mainTarget) {
    mainIndicator = {
      id: (draftValues[3]?.targetIndicatorId ?? '').trim() || STEP3_MAIN_INDICATOR_ID,
      kind: 'MAIN',
      name: mainMetricName,
      baseline: mainBaseline,
      target: mainTarget,
      unit: mainUnit,
      direction: mainDirection,
      period: mainPeriod,
      source: mainSource,
      reason: mainReason
    };
    indicators.push(mainIndicator);
  }

  const rawSupporting = Array.isArray(structuredTables[3]?.supportingMetrics)
    ? structuredTables[3].supportingMetrics
    : [];
  rawSupporting.filter(isRowPopulated).forEach((row, idx) => {
    const id = (row.id ?? '').trim() || deterministicLegacyId('ind-sup', `${idx}:${row.indicator ?? ''}`);
    indicators.push({
      id,
      kind: 'SUPPORTING',
      name: (row.indicator ?? '').trim(),
      baseline: String(row.baseline ?? '').trim(),
      target: String(row.target ?? '').trim(),
      unit: (row.unit ?? '').trim(),
      direction: (row.direction ?? '').trim(),
      period: (row.period ?? '').trim(),
      source: (row.method ?? '').trim()
    });
  });
  checkDuplicateIds(3, 'Step3Indicator', indicators.map(i => i.id));
  const indicatorById = new Map(indicators.map(i => [i.id, i]));
  const indicatorByNameLower = new Map(
    indicators.filter(i => i.name).map(i => [i.name.toLowerCase(), i])
  );

  // ---------------- Step 4 ----------------
  const rawWhyPaths = Array.isArray(structuredTables[4]?.whyWhy) ? structuredTables[4].whyWhy : [];
  const whyPathCount = rawWhyPaths.filter(isRowPopulated).length;

  const rawRootCauses = Array.isArray(structuredTables[4]?.rootCauses) ? structuredTables[4].rootCauses : [];
  const rootCauses: Step4RootCauseEntity[] = rawRootCauses
    .filter(row => (row?.rootCause ?? '').trim().length > 0)
    .map((row, idx) => {
      const hasExplicitId = typeof row.id === 'string' && row.id.trim().length > 0;
      const id = hasExplicitId
        ? row.id.trim()
        : `rc-${idx + 1}`;
      if (!hasExplicitId) {
        legacyUnresolved.push({
          id: `legacy-rc-${idx}`,
          step: 4,
          entityType: 'Step4RootCause',
          entityId: id,
          reason: 'Akar masalah belum memiliki ID stabil eksplisit (menggunakan fallback legacy).',
          rawSummary: (row.rootCause ?? '').trim()
        });
      }
      const sourceActualId = (row.sourceActualId ?? '').trim();
      const sourceActualText = (row.sourceActualText ?? row.sourceActual ?? '').trim();
      const hasValidSourceActualRef = sourceActualId
        ? observationIdSet.has(sourceActualId)
        : sourceActualText
          ? observationTextSet.has(sourceActualText.toLowerCase()) || observations.length === 0
          : false;

      if (sourceActualId && observations.length > 0 && !observationIdSet.has(sourceActualId)) {
        integrityIssues.push({
          code: 'BROKEN_FK_STEP4_TO_STEP2',
          step: 4,
          entityType: 'Step4RootCause',
          entityId: id,
          severity: 'Warning',
          message: `Akar masalah "${(row.rootCause ?? '').trim()}" merujuk kondisi aktual Step 2 "${sourceActualId}" yang tidak ditemukan.`
        });
      }

      return {
        id,
        sourceActualId,
        sourceActualText,
        whyPathId: (row.whyPathId ?? '').trim(),
        whyChain: (row.whyChain ?? '').trim(),
        rootCause: (row.rootCause ?? '').trim(),
        status: (row.status ?? '').trim(),
        verificationEvidence: (row.verificationEvidence ?? row.verification ?? '').trim(),
        needsReview: Boolean(row.needsReview),
        hasValidSourceActualRef
      };
    });
  checkDuplicateIds(4, 'Step4RootCause', rootCauses.map(r => r.id));
  const rootCauseIdSet = new Set(rootCauses.map(r => r.id));

  // ---------------- Step 5 ----------------
  const rawAlternatives = Array.isArray(structuredTables[5]?.solutionAlternatives)
    ? structuredTables[5].solutionAlternatives
    : [];
  const alternatives: Step5SolutionAlternativeEntity[] = rawAlternatives
    .filter(row => (row?.name ?? row?.title ?? row?.alternative ?? '').trim().length > 0 || (row?.rootCauseId ?? '').trim().length > 0)
    .map((row, idx) => {
      const id = (row.id ?? '').trim() || deterministicLegacyId('alt', `${idx}:${row.rootCauseId ?? ''}:${row.name ?? row.title ?? row.alternative ?? ''}`);
      const rootCauseId = (row.rootCauseId ?? '').trim();
      let parsedScores: Record<string, number> = {};
      if (row.scores && typeof row.scores === 'object') {
        parsedScores = row.scores;
      } else if (typeof row.scoresJson === 'string' && row.scoresJson.trim()) {
        try {
          const parsed = JSON.parse(row.scoresJson);
          if (parsed && typeof parsed === 'object') parsedScores = parsed;
        } catch {
          parsedScores = {};
        }
      }
      const hasValidRootCauseRef = rootCauseId ? rootCauseIdSet.has(rootCauseId) : false;

      if (rootCauseId && !hasValidRootCauseRef) {
        integrityIssues.push({
          code: 'BROKEN_FK_STEP5_ALT_TO_STEP4',
          step: 5,
          entityType: 'Step5SolutionAlternative',
          entityId: id,
          severity: 'Critical',
          message: `Alternatif solusi "${(row.name ?? row.title ?? row.alternative ?? id).trim()}" merujuk akar masalah Step 4 "${rootCauseId}" yang tidak ditemukan.`
        });
      }

      const title = (row.name ?? row.title ?? row.alternative ?? '').trim();
      const stdAvg = computeAverageScore(
        {
          id,
          rootCauseId,
          rootCauseName: (row.rootCauseName ?? '').trim(),
          name: title,
          description: (row.description ?? row.reason ?? '').trim(),
          scores: parsedScores
        },
        STANDARD_ASPECTS
      );
      const numericVals = Object.values(parsedScores).filter(
        (v): v is number => typeof v === 'number' && Number.isFinite(v)
      );
      const fallbackAvg =
        numericVals.length > 0
          ? numericVals.reduce((sum, n) => sum + n, 0) / numericVals.length
          : null;

      return {
        id,
        rootCauseId,
        title,
        description: (row.description ?? row.reason ?? '').trim(),
        scores: parsedScores,
        averageScore: stdAvg ?? fallbackAvg,
        hasValidRootCauseRef
      };
    });
  checkDuplicateIds(5, 'Step5SolutionAlternative', alternatives.map(a => a.id));
  const alternativeById = new Map(alternatives.map(a => [a.id, a]));

  const rawDecisions = Array.isArray(structuredTables[5]?.evaluations)
    ? structuredTables[5].evaluations
    : [];
  const decisions: Step5DecisionEntity[] = rawDecisions
    .filter(row => (row?.rootCauseId ?? '').trim().length > 0)
    .map(row => {
      const rootCauseId = (row.rootCauseId ?? '').trim();
      const selectedAlternativeIds: string[] = Array.isArray(row.selectedAlternativeIds)
        ? row.selectedAlternativeIds.filter((s: unknown): s is string => typeof s === 'string' && s.trim().length > 0)
        : typeof row.selectedSolutionId === 'string' && row.selectedSolutionId.trim().length > 0
          ? [row.selectedSolutionId.trim()]
          : [];
      const hasValidRootCauseRef = rootCauseIdSet.has(rootCauseId);
      const invalidAlternativeIds = selectedAlternativeIds.filter(altId => {
        const alt = alternativeById.get(altId);
        return !alt || alt.rootCauseId !== rootCauseId;
      });

      if (!hasValidRootCauseRef) {
        integrityIssues.push({
          code: 'BROKEN_FK_STEP5_DECISION_TO_STEP4',
          step: 5,
          entityType: 'Step5Decision',
          entityId: rootCauseId,
          severity: 'Critical',
          message: `Keputusan solusi Step 5 merujuk akar masalah Step 4 "${rootCauseId}" yang tidak ditemukan.`
        });
      }
      if (invalidAlternativeIds.length > 0) {
        integrityIssues.push({
          code: 'BROKEN_FK_STEP5_DECISION_TO_ALT',
          step: 5,
          entityType: 'Step5Decision',
          entityId: rootCauseId,
          severity: 'Critical',
          message: `Keputusan solusi untuk akar masalah "${rootCauseId}" memiliki referensi alternatif tidak valid (${invalidAlternativeIds.join(', ')}).`
        });
      }

      return {
        rootCauseId,
        selectedAlternativeIds,
        selectionReason: (row.selectionReason ?? '').trim(),
        hasValidRootCauseRef,
        invalidAlternativeIds
      };
    });

  const rawActionPlans = Array.isArray(structuredTables[5]?.actionPlan)
    ? structuredTables[5].actionPlan
    : [];
  const actionPlans: Step5ActionPlanEntity[] = rawActionPlans
    .filter(isRowPopulated)
    .map((row, idx) => {
      const hasExplicitId = typeof row.id === 'string' && row.id.trim().length > 0;
      const id = hasExplicitId ? row.id.trim() : `plan-${idx + 1}`;
      if (!hasExplicitId) {
        legacyUnresolved.push({
          id: `legacy-plan-${idx}`,
          step: 5,
          entityType: 'Step5ActionPlan',
          entityId: id,
          reason: 'Rencana tindakan Step 5 belum memiliki ID stabil eksplisit (menggunakan fallback legacy).',
          rawSummary: (row.what ?? '').trim()
        });
      }
      const rootCauseIds: string[] = Array.isArray(row.rootCauseIds)
        ? row.rootCauseIds.filter((s: unknown): s is string => typeof s === 'string' && s.trim().length > 0)
        : [];
      const rootCauseNames: string[] = Array.isArray(row.rootCauseNames)
        ? row.rootCauseNames
        : row.rootCause
          ? [String(row.rootCause)]
          : [];
      const selectedSolutionIds: string[] = Array.isArray(row.selectedSolutionIds)
        ? row.selectedSolutionIds.filter((s: unknown): s is string => typeof s === 'string' && s.trim().length > 0)
        : typeof row.solutionId === 'string' && row.solutionId.trim().length > 0
          ? [row.solutionId.trim()]
          : [];
      const selectedSolutionNames: string[] = Array.isArray(row.selectedSolutionNames)
        ? row.selectedSolutionNames
        : typeof row.solutionName === 'string' && row.solutionName.trim().length > 0
          ? [row.solutionName.trim()]
          : [];

      const invalidRootCauseIds = rootCauseIds.filter(rcId => !rootCauseIdSet.has(rcId));
      const invalidSolutionIds = selectedSolutionIds.filter(solId => !alternativeById.has(solId));

      if (invalidRootCauseIds.length > 0) {
        integrityIssues.push({
          code: 'BROKEN_FK_STEP5_ACTION_TO_STEP4',
          step: 5,
          entityType: 'Step5ActionPlan',
          entityId: id,
          severity: 'Critical',
          message: `Rencana tindakan "${(row.what ?? id).trim()}" merujuk akar masalah Step 4 yang tidak ditemukan (${invalidRootCauseIds.join(', ')}).`
        });
      }
      if (invalidSolutionIds.length > 0) {
        integrityIssues.push({
          code: 'BROKEN_FK_STEP5_ACTION_TO_SOLUTION',
          step: 5,
          entityType: 'Step5ActionPlan',
          entityId: id,
          severity: 'Critical',
          message: `Rencana tindakan "${(row.what ?? id).trim()}" merujuk alternatif solusi Step 5 yang tidak ditemukan (${invalidSolutionIds.join(', ')}).`
        });
      }

      const entityBase = {
        what: (row.what ?? '').trim(),
        who: (row.who ?? '').trim(),
        when: (row.when ?? '').trim(),
        how: (row.how ?? '').trim(),
        where: (row.where ?? '').trim(),
        rootCauseIds,
        rootCauseNames,
        selectedSolutionIds
      };

      return {
        id,
        rootCauseIds,
        rootCauseNames,
        selectedSolutionIds,
        selectedSolutionNames,
        what: entityBase.what,
        why: (row.why ?? '').trim(),
        where: entityBase.where,
        when: entityBase.when,
        who: entityBase.who,
        how: entityBase.how,
        howMuch: (row.howMuch ?? '').trim(),
        sourceHash: computeStep5ActionSourceHash(entityBase),
        invalidRootCauseIds,
        invalidSolutionIds
      };
    });
  checkDuplicateIds(5, 'Step5ActionPlan', actionPlans.map(a => a.id));
  const actionPlanById = new Map(actionPlans.map(a => [a.id, a]));

  // ---------------- Step 6 ----------------
  // IMPORTANT: Read ONLY persisted Step 6 rows (do NOT fabricate rows from Step 5 here)
  const rawStep6Impl = Array.isArray(structuredTables[6]?.implementationStatus)
    ? structuredTables[6].implementationStatus.filter(isRowPopulated)
    : [];
  const hasPersistedExecutions = rawStep6Impl.length > 0;

  const executions: Step6ExecutionEntity[] = rawStep6Impl.map((row, idx) => {
    const hasExplicitId = typeof row.id === 'string' && row.id.trim().length > 0;
    const id = hasExplicitId ? row.id.trim() : deterministicLegacyId('impl', `${idx}:${row.actionPlanId ?? row.action ?? ''}`);
    const actionPlanId = (row.actionPlanId ?? '').trim();
    const actionName = (row.actionName ?? row.action ?? '').trim();

    let trialObj = row.trial;
    if (!trialObj && typeof row.trialJson === 'string' && row.trialJson.trim()) {
      try {
        trialObj = JSON.parse(row.trialJson);
      } catch {
        trialObj = undefined;
      }
    }

    const hasValidActionPlanRef = actionPlanId ? actionPlanById.has(actionPlanId) : false;
    const isOrphaned = Boolean(row.isOrphaned) || (actionPlanId.length > 0 && !hasValidActionPlanRef) || (!actionPlanId && actionPlans.length > 0);
    const legacyReferenceFlag = Boolean(row.legacyReferenceFlag) || !actionPlanId;

    if (legacyReferenceFlag) {
      legacyUnresolved.push({
        id: `legacy-impl-${idx}`,
        step: 6,
        entityType: 'Step6Execution',
        entityId: id,
        reason: 'Catatan pelaksanaan Step 6 belum memiliki actionPlanId stabil ke Step 5.',
        rawSummary: actionName || id
      });
    }

    if (actionPlanId && !hasValidActionPlanRef) {
      integrityIssues.push({
        code: 'BROKEN_FK_STEP6_TO_STEP5',
        step: 6,
        entityType: 'Step6Execution',
        entityId: id,
        severity: 'Critical',
        message: `Pelaksanaan Step 6 "${actionName || id}" merujuk actionPlanId "${actionPlanId}" dari Step 5 yang tidak ditemukan atau telah dihapus.`
      });
    }

    return {
      id,
      actionPlanId,
      actionName,
      rootCauseNames: Array.isArray(row.rootCauseNames)
        ? row.rootCauseNames
        : row.rootCause
          ? [String(row.rootCause)]
          : [],
      plannedPic: (row.plannedPic ?? row.pic ?? '').trim(),
      plannedDate: (row.plannedDate ?? '').trim(),
      actualPic: (row.actualPic ?? row.pic ?? '').trim(),
      actualDate: (row.actualDate ?? '').trim(),
      status: normalizeStep6Status(row.status),
      actualResult: (row.actualResult ?? row.result ?? '').trim(),
      obstacles: (row.obstacles ?? '').trim(),
      followUp: (row.followUp ?? '').trim(),
      evidenceUrl: (row.evidenceUrl ?? row.evidence ?? '').trim(),
      trial: {
        hasTrial: Boolean(trialObj?.hasTrial),
        trialDate: (trialObj?.trialDate ?? '').trim(),
        trialPic: (trialObj?.trialPic ?? '').trim(),
        trialParameters: (trialObj?.trialParameters ?? '').trim(),
        trialResult: (trialObj?.trialResult ?? '').trim(),
        trialFollowUp: (trialObj?.trialFollowUp ?? '').trim(),
        trialEvidenceUrl: (trialObj?.trialEvidenceUrl ?? '').trim()
      },
      needsReview: Boolean(row.needsReview) || isOrphaned,
      reviewReason: (row.reviewReason ?? '').trim() || (isOrphaned ? 'Referensi tindakan Step 5 tidak ditemukan atau telah dihapus.' : undefined),
      isOrphaned,
      legacyReferenceFlag,
      sourceSnapshotHash: typeof row.sourceSnapshotHash === 'string' ? row.sourceSnapshotHash : undefined,
      reviewedAt: typeof row.reviewedAt === 'string' ? row.reviewedAt : undefined,
      hasValidActionPlanRef
    };
  });
  checkDuplicateIds(6, 'Step6Execution', executions.map(e => e.id));

  // Step 6 Measurements (Before & After) linked explicitly to Step 3 Indicator ID
  const rawBeforeAfter = Array.isArray(structuredTables[6]?.beforeAfter)
    ? structuredTables[6].beforeAfter.filter(isRowPopulated)
    : [];
  const firstBa = rawBeforeAfter[0];

  const resolveIndicatorRef = (explicitId?: string, indicatorName?: string) => {
    const trimmedId = (explicitId ?? '').trim();
    if (trimmedId) {
      return {
        indicatorId: trimmedId,
        hasValidIndicatorRef: indicatorById.has(trimmedId),
        matched: indicatorById.get(trimmedId) ?? null
      };
    }
    const trimmedName = (indicatorName ?? '').trim().toLowerCase();
    if (trimmedName && indicatorByNameLower.has(trimmedName)) {
      const matched = indicatorByNameLower.get(trimmedName)!;
      return { indicatorId: matched.id, hasValidIndicatorRef: true, matched };
    }
    if (mainIndicator) {
      return { indicatorId: mainIndicator.id, hasValidIndicatorRef: true, matched: mainIndicator };
    }
    return { indicatorId: '', hasValidIndicatorRef: false, matched: null };
  };

  const beforeHasData = Boolean(
    (draftValues[6]?.beforeDescription ?? '').trim() ||
    (draftValues[6]?.beforeEvidenceUrl ?? '').trim() ||
    (draftValues[6]?.beforeNotes ?? '').trim() ||
    (firstBa?.before ?? '').trim() ||
    mainBaseline
  );

  let beforeMeasurement: Step6MeasurementEntity | null = null;
  if (beforeHasData) {
    const ref = resolveIndicatorRef(
      draftValues[6]?.beforeIndicatorId || firstBa?.indicatorId,
      firstBa?.indicator || mainMetricName
    );
    beforeMeasurement = {
      id: 'meas-step6-before',
      phase: 'BEFORE',
      indicatorId: ref.indicatorId,
      indicatorName: ref.matched?.name || (firstBa?.indicator ?? mainMetricName),
      value: (firstBa?.before ?? mainBaseline).trim(),
      baselineValue: mainBaseline,
      targetValue: mainTarget,
      unit: (firstBa?.unit ?? ref.matched?.unit ?? mainUnit).trim(),
      period: (draftValues[6]?.beforePeriod ?? mainPeriod).trim(),
      source: (draftValues[6]?.beforeSource ?? mainSource).trim(),
      evidenceUrl: (draftValues[6]?.beforeEvidenceUrl ?? '').trim(),
      notes: (draftValues[6]?.beforeDescription ?? draftValues[6]?.beforeNotes ?? '').trim(),
      hasValidIndicatorRef: ref.hasValidIndicatorRef
    };
    if (ref.indicatorId && !ref.hasValidIndicatorRef) {
      integrityIssues.push({
        code: 'BROKEN_FK_STEP6_BEFORE_TO_STEP3',
        step: 6,
        entityType: 'Step6Measurement',
        entityId: beforeMeasurement.id,
        severity: 'Critical',
        message: `Pengukuran Before Step 6 merujuk indicatorId "${ref.indicatorId}" yang tidak ada di Step 3.`
      });
    }
  }

  const afterValueRaw = (draftValues[6]?.afterValue ?? firstBa?.after ?? '').trim();
  const afterPeriodRaw = (draftValues[6]?.afterPeriod ?? firstBa?.period ?? '').trim();
  const afterSourceRaw = (draftValues[6]?.afterSource ?? firstBa?.source ?? '').trim();
  const afterEvidenceRaw = (draftValues[6]?.afterEvidenceUrl ?? '').trim();
  const afterNotesRaw = (draftValues[6]?.afterNotes ?? firstBa?.condition ?? '').trim();
  const afterHasData = Boolean(afterValueRaw || afterPeriodRaw || afterSourceRaw || afterEvidenceRaw || afterNotesRaw);

  let afterMeasurement: Step6MeasurementEntity | null = null;
  if (afterHasData) {
    const ref = resolveIndicatorRef(
      draftValues[6]?.afterIndicatorId || firstBa?.indicatorId,
      firstBa?.indicator || mainMetricName
    );
    afterMeasurement = {
      id: 'meas-step6-after',
      phase: 'AFTER',
      indicatorId: ref.indicatorId,
      indicatorName: ref.matched?.name || (firstBa?.indicator ?? mainMetricName),
      value: afterValueRaw,
      baselineValue: mainBaseline,
      targetValue: mainTarget,
      unit: (firstBa?.unit ?? ref.matched?.unit ?? mainUnit).trim(),
      period: afterPeriodRaw,
      source: afterSourceRaw,
      evidenceUrl: afterEvidenceRaw,
      notes: afterNotesRaw,
      hasValidIndicatorRef: ref.hasValidIndicatorRef
    };
    if (ref.indicatorId && !ref.hasValidIndicatorRef) {
      integrityIssues.push({
        code: 'BROKEN_FK_STEP6_AFTER_TO_STEP3',
        step: 6,
        entityType: 'Step6Measurement',
        entityId: afterMeasurement.id,
        severity: 'Critical',
        message: `Pengukuran After Step 6 merujuk indicatorId "${ref.indicatorId}" yang tidak ada di Step 3.`
      });
    }
  }

  const measurements: Step6MeasurementEntity[] = [
    ...(beforeMeasurement ? [beforeMeasurement] : []),
    ...(afterMeasurement ? [afterMeasurement] : [])
  ];

  // ---------------- Step 7 ----------------
  const rawDirectImpact = Array.isArray(structuredTables[7]?.directImpact)
    ? structuredTables[7].directImpact.filter(isRowPopulated)
    : [];
  const directImpacts: Step7DirectImpactEntity[] = rawDirectImpact.map((row, idx) => ({
    id: (row.id ?? '').trim() || deterministicLegacyId('imp', `${idx}:${row.rootCauseAction ?? ''}`),
    rootCauseAction: (row.rootCauseAction ?? '').trim(),
    before: String(row.before ?? '').trim(),
    after: String(row.after ?? '').trim(),
    unit: (row.unit ?? '').trim(),
    evidence: (row.evidence ?? '').trim()
  }));

  const rawTargetAch = Array.isArray(structuredTables[7]?.targetAchievement)
    ? structuredTables[7].targetAchievement.filter(isRowPopulated)
    : [];
  const targetAchievements: Step7TargetAchievementEntity[] = rawTargetAch.map((row, idx) => {
    const id = (row.id ?? '').trim() || deterministicLegacyId('eval', `${idx}:${row.indicator ?? ''}`);
    const ref = resolveIndicatorRef(row.indicatorId, row.indicator);
    return {
      id,
      indicatorId: ref.indicatorId,
      indicator: (row.indicator ?? '').trim(),
      baseline: String(row.baseline ?? '').trim(),
      target: String(row.target ?? '').trim(),
      actual: String(row.actual ?? '').trim(),
      unit: (row.unit ?? '').trim(),
      formulaSource: (row.formulaSource ?? '').trim(),
      hasValidIndicatorRef: ref.hasValidIndicatorRef
    };
  });
  checkDuplicateIds(7, 'Step7TargetAchievement', targetAchievements.map(t => t.id));

  const rawBenefits = Array.isArray(structuredTables[7]?.qcdsmpe)
    ? structuredTables[7].qcdsmpe.filter(isRowPopulated)
    : [];
  const qcdsmpeBenefits: Step7BenefitEntity[] = rawBenefits.map((row, idx) => ({
    id: (row.id ?? '').trim() || deterministicLegacyId('ben', `${idx}:${row.aspect ?? ''}:${row.benefit ?? ''}`),
    aspect: (row.aspect ?? '').trim(),
    benefit: (row.benefit ?? '').trim(),
    quantified: row.quantified === 'Ya',
    value: String(row.value ?? '').trim(),
    unit: (row.unit ?? '').trim(),
    basisEvidence: (row.basisEvidence ?? '').trim()
  }));

  const addedValueCount = Array.isArray(structuredTables[7]?.addedValue)
    ? structuredTables[7].addedValue.filter(isRowPopulated).length
    : 0;

  // ---------------- Step 8 ----------------
  const rawStd = Array.isArray(structuredTables[8]?.standardization)
    ? structuredTables[8].standardization.filter(isRowPopulated)
    : [];
  const standardizations: Step8StandardEntity[] = rawStd.map((row, idx) => ({
    id: (row.id ?? '').trim() || deterministicLegacyId('std', `${idx}:${row.standardType ?? ''}:${row.reference ?? ''}`),
    standardType: (row.standardType ?? '').trim(),
    reference: (row.reference ?? '').trim(),
    owner: (row.owner ?? '').trim(),
    scope: (row.scope ?? '').trim(),
    effectiveDate: (row.effectiveDate ?? '').trim()
  }));

  const rawSoc = Array.isArray(structuredTables[8]?.socialization)
    ? structuredTables[8].socialization.filter(isRowPopulated)
    : [];
  const socializations: Step8SocializationEntity[] = rawSoc.map((row, idx) => ({
    id: (row.id ?? '').trim() || deterministicLegacyId('soc', `${idx}:${row.material ?? ''}`),
    material: (row.material ?? '').trim(),
    date: (row.date ?? '').trim(),
    audience: (row.audience ?? '').trim(),
    pic: (row.pic ?? '').trim(),
    evidence: (row.evidence ?? '').trim()
  }));

  const rawMon = Array.isArray(structuredTables[8]?.monitoringPlan)
    ? structuredTables[8].monitoringPlan.filter(isRowPopulated)
    : [];
  const monitoringPlans: Step8MonitoringEntity[] = rawMon.map((row, idx) => ({
    id: (row.id ?? '').trim() || deterministicLegacyId('mon', `${idx}:${row.parameter ?? ''}`),
    parameter: (row.parameter ?? '').trim(),
    limit: (row.limit ?? '').trim(),
    method: (row.method ?? '').trim(),
    frequency: (row.frequency ?? '').trim(),
    pic: (row.pic ?? '').trim(),
    period: (row.period ?? '').trim(),
    deviationAction: (row.deviationAction ?? '').trim()
  }));

  const rawNext = Array.isArray(structuredTables[8]?.nextPlan)
    ? structuredTables[8].nextPlan.filter(isRowPopulated)
    : [];
  const nextPlans: Step8NextPlanEntity[] = rawNext.map((row, idx) => ({
    id: (row.id ?? '').trim() || deterministicLegacyId('nxt', `${idx}:${row.planType ?? ''}:${row.description ?? ''}`),
    planType: (row.planType ?? '').trim(),
    description: (row.description ?? '').trim(),
    reason: (row.reason ?? '').trim(),
    pic: (row.pic ?? '').trim(),
    targetDate: (row.targetDate ?? '').trim(),
    area: (row.area ?? '').trim(),
    reference: (row.reference ?? '').trim()
  }));

  const clonedRaw: RisalahRawPayload = deepClone({
    draftValues,
    structuredTables,
    selectedParetoParents: raw?.selectedParetoParents
  });

  return {
    schemaVersion: RISALAH_DOMAIN_SCHEMA_VERSION,
    fingerprint: computeStableFingerprint(clonedRaw),
    step1: {
      theme: (draftValues[1]?.theme ?? '').trim(),
      paretoPeriod: (draftValues[1]?.paretoPeriod ?? '').trim(),
      paretoUnit: (draftValues[1]?.paretoUnit ?? '').trim(),
      kpis,
      pareto
    },
    step2: {
      processFlowCount,
      observations
    },
    step3: {
      indicators,
      mainIndicator
    },
    step4: {
      whyPathCount,
      rootCauseVerification: (draftValues[4]?.rootCauseVerification ?? '').trim(),
      rootCauses
    },
    step5: {
      alternatives,
      decisions,
      actionPlans
    },
    step6: {
      hasPersistedExecutions,
      executions,
      beforeMeasurement,
      afterMeasurement,
      measurements
    },
    step7: {
      directImpacts,
      targetAchievements,
      qcdsmpeBenefits,
      addedValueCount
    },
    step8: {
      standardizations,
      socializations,
      monitoringPlans,
      nextPlans
    },
    legacyUnresolved,
    integrityIssues,
    rawPayload: clonedRaw
  };
}

export {
  getWorkflowStatusDisplay,
  resolveCanonicalStepStatus
} from './risalahWorkflowEngine';

