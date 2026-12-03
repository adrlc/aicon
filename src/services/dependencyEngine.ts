// src/services/dependencyEngine.ts
// Entity-level Dependency & Impact Resolution Engine for QCC Risalah Digital.
// Supports direct + cascading downstream impact propagation, role authorization guards,
// mandatory review/update evidence, and append-only audit trails.

import { computeStableFingerprint, generateStableId } from '../lib/stableId';
import {
  DependencyEdge,
  DependencyImpactRecord,
  DependencyResolutionEvidence,
  RisalahDomainSnapshot,
  WorkflowActor,
  WorkflowActorRole
} from '../types/risalahDomain';

const AUTHORIZED_RESOLUTION_ROLES: ReadonlySet<WorkflowActorRole> = new Set([
  'CIRCLE_LEADER',
  'FACILITATOR',
  'DEPT_HEAD',
  'COMMITTEE'
]);

/**
 * Builds entity-level cross-step dependency edges from a normalized RisalahDomainSnapshot.
 */
export function buildEntityDependencyGraph(
  snapshot: RisalahDomainSnapshot,
  versionId: string
): DependencyEdge[] {
  const edges: DependencyEdge[] = [];
  const obsById = new Map(snapshot.step2.observations.map(o => [o.id, o]));
  const rcById = new Map(snapshot.step4.rootCauses.map(r => [r.id, r]));
  const altById = new Map(snapshot.step5.alternatives.map(a => [a.id, a]));
  const actionById = new Map(snapshot.step5.actionPlans.map(a => [a.id, a]));
  const indById = new Map(snapshot.step3.indicators.map(i => [i.id, i]));

  // Step 2 Observation -> Step 4 Root Cause
  for (const rc of snapshot.step4.rootCauses) {
    if (rc.sourceActualId && obsById.has(rc.sourceActualId)) {
      const obs = obsById.get(rc.sourceActualId)!;
      edges.push({
        sourceEntityId: obs.id,
        sourceEntityType: 'Step2Observation',
        sourceStep: 2,
        sourceLabel: obs.actual || obs.object || obs.id,
        targetEntityId: rc.id,
        targetEntityType: 'Step4RootCause',
        targetStep: 4,
        targetLabel: rc.rootCause,
        dependencyType: 'OBSERVATION_TO_ROOT_CAUSE',
        versionId
      });
    }
  }

  // Step 4 Root Cause -> Step 5 Solution Alternative
  for (const alt of snapshot.step5.alternatives) {
    if (alt.rootCauseId && rcById.has(alt.rootCauseId)) {
      const rc = rcById.get(alt.rootCauseId)!;
      edges.push({
        sourceEntityId: rc.id,
        sourceEntityType: 'Step4RootCause',
        sourceStep: 4,
        sourceLabel: rc.rootCause,
        targetEntityId: alt.id,
        targetEntityType: 'Step5SolutionAlternative',
        targetStep: 5,
        targetLabel: alt.title || alt.id,
        dependencyType: 'ROOT_CAUSE_TO_SOLUTION',
        versionId
      });
    }
  }

  // Step 4 Root Cause -> Step 5 Action Plan & Step 5 Solution -> Step 5 Action Plan
  for (const plan of snapshot.step5.actionPlans) {
    for (const rcId of plan.rootCauseIds) {
      const rc = rcById.get(rcId);
      if (rc) {
        edges.push({
          sourceEntityId: rc.id,
          sourceEntityType: 'Step4RootCause',
          sourceStep: 4,
          sourceLabel: rc.rootCause,
          targetEntityId: plan.id,
          targetEntityType: 'Step5ActionPlan',
          targetStep: 5,
          targetLabel: plan.what || plan.id,
          dependencyType: 'ROOT_CAUSE_TO_ACTION',
          versionId
        });
      }
    }
    for (const solId of plan.selectedSolutionIds) {
      const sol = altById.get(solId);
      if (sol) {
        edges.push({
          sourceEntityId: sol.id,
          sourceEntityType: 'Step5SolutionAlternative',
          sourceStep: 5,
          sourceLabel: sol.title || sol.id,
          targetEntityId: plan.id,
          targetEntityType: 'Step5ActionPlan',
          targetStep: 5,
          targetLabel: plan.what || plan.id,
          dependencyType: 'SOLUTION_TO_ACTION',
          versionId
        });
      }
    }
  }

  // Step 5 Action Plan -> Step 6 Execution
  for (const exec of snapshot.step6.executions) {
    const plan = exec.actionPlanId ? actionById.get(exec.actionPlanId) : undefined;
    if (plan) {
      edges.push({
        sourceEntityId: plan.id,
        sourceEntityType: 'Step5ActionPlan',
        sourceStep: 5,
        sourceLabel: plan.what || plan.id,
        targetEntityId: exec.id,
        targetEntityType: 'Step6Execution',
        targetStep: 6,
        targetLabel: exec.actionName || exec.id,
        dependencyType: 'ACTION_TO_STEP6_EXECUTION',
        versionId
      });
    }
  }

  // Step 3 Indicator -> Step 6 Measurements
  for (const meas of snapshot.step6.measurements) {
    const ind = meas.indicatorId ? indById.get(meas.indicatorId) : undefined;
    if (ind) {
      edges.push({
        sourceEntityId: ind.id,
        sourceEntityType: 'Step3Indicator',
        sourceStep: 3,
        sourceLabel: ind.name || ind.id,
        targetEntityId: meas.id,
        targetEntityType: 'Step6Measurement',
        targetStep: 6,
        targetLabel: `${meas.phase === 'BEFORE' ? 'Before' : 'After'} (${meas.indicatorName || ind.name})`,
        dependencyType: 'INDICATOR_TO_STEP6_MEASUREMENT',
        versionId
      });
    }
  }

  // Step 6 Executions & After Measurement -> Step 7 Target Achievement / Direct Impact
  for (const evalRow of snapshot.step7.targetAchievements) {
    if (snapshot.step6.afterMeasurement) {
      const after = snapshot.step6.afterMeasurement;
      if (!evalRow.indicatorId || !after.indicatorId || evalRow.indicatorId === after.indicatorId) {
        edges.push({
          sourceEntityId: after.id,
          sourceEntityType: 'Step6Measurement',
          sourceStep: 6,
          sourceLabel: `After (${after.indicatorName || after.indicatorId})`,
          targetEntityId: evalRow.id,
          targetEntityType: 'Step7TargetAchievement',
          targetStep: 7,
          targetLabel: evalRow.indicator || evalRow.id,
          dependencyType: 'STEP6_TO_STEP7_EVALUATION',
          versionId
        });
      }
    }
    for (const exec of snapshot.step6.executions) {
      edges.push({
        sourceEntityId: exec.id,
        sourceEntityType: 'Step6Execution',
        sourceStep: 6,
        sourceLabel: exec.actionName || exec.id,
        targetEntityId: evalRow.id,
        targetEntityType: 'Step7TargetAchievement',
        targetStep: 7,
        targetLabel: evalRow.indicator || evalRow.id,
        dependencyType: 'STEP6_TO_STEP7_EVALUATION',
        versionId
      });
    }
  }

  // Step 7 Target Achievement -> Step 8 Standardization
  for (const evalRow of snapshot.step7.targetAchievements) {
    for (const std of snapshot.step8.standardizations) {
      edges.push({
        sourceEntityId: evalRow.id,
        sourceEntityType: 'Step7TargetAchievement',
        sourceStep: 7,
        sourceLabel: evalRow.indicator || evalRow.id,
        targetEntityId: std.id,
        targetEntityType: 'Step8Standardization',
        targetStep: 8,
        targetLabel: `${std.standardType || 'Standar'} ${std.reference || std.id}`.trim(),
        dependencyType: 'STEP7_TO_STEP8_STANDARDIZATION',
        versionId
      });
    }
  }

  return edges;
}

interface EntityFingerprintInfo {
  id: string;
  entityType: string;
  step: number;
  label: string;
  fingerprint: string;
}

function extractEntityFingerprints(snapshot: RisalahDomainSnapshot): Map<string, EntityFingerprintInfo> {
  const map = new Map<string, EntityFingerprintInfo>();

  const register = (id: string, entityType: string, step: number, label: string, fields: unknown) => {
    map.set(id, {
      id,
      entityType,
      step,
      label,
      fingerprint: computeStableFingerprint(fields)
    });
  };

  for (const obs of snapshot.step2.observations) {
    register(obs.id, 'Step2Observation', 2, obs.actual || obs.object || obs.id, {
      factor: obs.factor,
      object: obs.object,
      standard: obs.standard,
      actual: obs.actual,
      influential: obs.influential
    });
  }

  for (const ind of snapshot.step3.indicators) {
    register(ind.id, 'Step3Indicator', 3, ind.name || ind.id, {
      name: ind.name,
      baseline: ind.baseline,
      target: ind.target,
      unit: ind.unit,
      direction: ind.direction,
      period: ind.period
    });
  }

  for (const rc of snapshot.step4.rootCauses) {
    register(rc.id, 'Step4RootCause', 4, rc.rootCause, {
      sourceActualId: rc.sourceActualId,
      rootCause: rc.rootCause,
      status: rc.status,
      verificationEvidence: rc.verificationEvidence
    });
  }

  for (const alt of snapshot.step5.alternatives) {
    register(alt.id, 'Step5SolutionAlternative', 5, alt.title || alt.id, {
      rootCauseId: alt.rootCauseId,
      title: alt.title,
      description: alt.description
    });
  }

  for (const plan of snapshot.step5.actionPlans) {
    register(plan.id, 'Step5ActionPlan', 5, plan.what || plan.id, {
      rootCauseIds: plan.rootCauseIds,
      selectedSolutionIds: plan.selectedSolutionIds,
      what: plan.what,
      who: plan.who,
      when: plan.when,
      how: plan.how,
      where: plan.where
    });
  }

  for (const exec of snapshot.step6.executions) {
    register(exec.id, 'Step6Execution', 6, exec.actionName || exec.id, {
      actionPlanId: exec.actionPlanId,
      status: exec.status,
      actualDate: exec.actualDate,
      actualResult: exec.actualResult,
      evidenceUrl: exec.evidenceUrl
    });
  }

  for (const meas of snapshot.step6.measurements) {
    register(meas.id, 'Step6Measurement', 6, `${meas.phase} (${meas.indicatorName})`, {
      indicatorId: meas.indicatorId,
      value: meas.value,
      unit: meas.unit,
      period: meas.period,
      source: meas.source
    });
  }

  for (const evalRow of snapshot.step7.targetAchievements) {
    register(evalRow.id, 'Step7TargetAchievement', 7, evalRow.indicator || evalRow.id, {
      indicatorId: evalRow.indicatorId,
      baseline: evalRow.baseline,
      target: evalRow.target,
      actual: evalRow.actual,
      unit: evalRow.unit
    });
  }

  for (const std of snapshot.step8.standardizations) {
    register(std.id, 'Step8Standardization', 8, `${std.standardType} ${std.reference}`.trim(), {
      standardType: std.standardType,
      reference: std.reference,
      owner: std.owner,
      scope: std.scope
    });
  }

  return map;
}

export function getEntityFingerprint(snapshot: RisalahDomainSnapshot, entityId: string): string | null {
  return extractEntityFingerprints(snapshot).get(entityId)?.fingerprint ?? null;
}

/**
 * Detects direct and cascading downstream dependency impacts between prevSnapshot and nextSnapshot.
 * Preserves existing dependency records and audit trails; re-opens previously resolved dependencies
 * if the upstream entity changed again.
 */
export function detectCascadingImpacts(
  prevSnapshot: RisalahDomainSnapshot,
  nextSnapshot: RisalahDomainSnapshot,
  versionId: string,
  existingDependencies: DependencyImpactRecord[],
  actor: WorkflowActor
): DependencyImpactRecord[] {
  const prevEntities = extractEntityFingerprints(prevSnapshot);
  const nextEntities = extractEntityFingerprints(nextSnapshot);

  // Build union graph of previous + next edges so DELETED upstream entities still propagate to targets
  const prevEdges = buildEntityDependencyGraph(prevSnapshot, versionId);
  const nextEdges = buildEntityDependencyGraph(nextSnapshot, versionId);

  const edgeKey = (e: DependencyEdge) => `${e.sourceEntityId}->${e.targetEntityId}:${e.dependencyType}`;
  const combinedEdgesMap = new Map<string, DependencyEdge>();
  for (const e of prevEdges) combinedEdgesMap.set(edgeKey(e), e);
  for (const e of nextEdges) combinedEdgesMap.set(edgeKey(e), e);

  const adjacency = new Map<string, DependencyEdge[]>();
  for (const edge of combinedEdgesMap.values()) {
    const list = adjacency.get(edge.sourceEntityId) ?? [];
    list.push(edge);
    adjacency.set(edge.sourceEntityId, list);
  }

  // Identify changed or deleted upstream entities
  const changedSources: Array<{ info: EntityFingerprintInfo; trigger: 'UPDATED' | 'DELETED' }> = [];
  for (const [id, prevInfo] of prevEntities.entries()) {
    const nextInfo = nextEntities.get(id);
    if (!nextInfo) {
      changedSources.push({ info: prevInfo, trigger: 'DELETED' });
    } else if (nextInfo.fingerprint !== prevInfo.fingerprint) {
      changedSources.push({ info: nextInfo, trigger: 'UPDATED' });
    }
  }

  if (changedSources.length === 0) {
    return existingDependencies;
  }

  const now = new Date().toISOString();
  const depByPair = new Map<string, DependencyImpactRecord>();
  for (const dep of existingDependencies) {
    const key = `${dep.sourceEntityId}->${dep.targetEntityId}:${dep.dependencyType}`;
    depByPair.set(key, dep);
  }

  for (const { info: rootChange, trigger } of changedSources) {
    // BFS for direct (depth 1) + cascading (depth 2+) downstream impacts
    const visited = new Set<string>([rootChange.id]);
    const queue: Array<{ entityId: string; depth: number; originLabel: string; originStep: number }> = [
      { entityId: rootChange.id, depth: 0, originLabel: rootChange.label, originStep: rootChange.step }
    ];

    while (queue.length > 0) {
      const current = queue.shift()!;
      const outgoing = adjacency.get(current.entityId) ?? [];

      for (const edge of outgoing) {
        const nextDepth = current.depth + 1;
        const targetExistsNow = nextEntities.has(edge.targetEntityId);
        // If target itself was deleted simultaneously, no target left to mark unless it's Step 6/7/8 preserved
        if (!targetExistsNow) {
          if (!visited.has(edge.targetEntityId)) {
            visited.add(edge.targetEntityId);
            queue.push({
              entityId: edge.targetEntityId,
              depth: nextDepth,
              originLabel: current.originLabel,
              originStep: current.originStep
            });
          }
          continue;
        }

        const pairKey = `${edge.sourceEntityId}->${edge.targetEntityId}:${edge.dependencyType}`;
        const reason =
          nextDepth === 1
            ? `Entitas sumber Step ${edge.sourceStep} ("${edge.sourceLabel}") ${trigger === 'DELETED' ? 'dihapus' : 'diubah'}; target Step ${edge.targetStep} ("${edge.targetLabel}") perlu ditinjau ulang.`
            : `Dampak berantai (level ${nextDepth}) dari perubahan Step ${current.originStep} ("${current.originLabel}") melalui Step ${edge.sourceStep} ke Step ${edge.targetStep} ("${edge.targetLabel}").`;

        const existing = depByPair.get(pairKey);
        if (existing) {
          const reopened: DependencyImpactRecord = {
            ...existing,
            versionId,
            cascadeDepth: Math.min(existing.cascadeDepth, nextDepth),
            triggerChange: trigger,
            status: 'OPEN',
            reason,
            detectedAt: now,
            auditTrail: [
              ...existing.auditTrail,
              {
                timestamp: now,
                event: existing.status === 'RESOLVED' ? 'REOPENED' : 'DETECTED',
                actorId: actor.actorId,
                actorName: actor.actorName,
                actorRole: actor.role,
                note: reason
              }
            ]
          };
          depByPair.set(pairKey, reopened);
        } else {
          const created: DependencyImpactRecord = {
            id: generateStableId('dep'),
            sourceEntityId: edge.sourceEntityId,
            sourceEntityType: edge.sourceEntityType,
            sourceStep: edge.sourceStep,
            sourceLabel: edge.sourceLabel,
            targetEntityId: edge.targetEntityId,
            targetEntityType: edge.targetEntityType,
            targetStep: edge.targetStep,
            targetLabel: edge.targetLabel,
            dependencyType: edge.dependencyType,
            versionId,
            cascadeDepth: nextDepth,
            triggerChange: trigger,
            status: 'OPEN',
            reason,
            detectedAt: now,
            auditTrail: [
              {
                timestamp: now,
                event: 'DETECTED',
                actorId: actor.actorId,
                actorName: actor.actorName,
                actorRole: actor.role,
                note: reason
              }
            ]
          };
          depByPair.set(pairKey, created);
        }

        if (!visited.has(edge.targetEntityId)) {
          visited.add(edge.targetEntityId);
          queue.push({
            entityId: edge.targetEntityId,
            depth: nextDepth,
            originLabel: current.originLabel,
            originStep: current.originStep
          });
        }
      }
    }
  }

  return Array.from(depByPair.values());
}

export interface ResolveDependencyResult {
  ok: boolean;
  error?: string;
  dependencies: DependencyImpactRecord[];
  resolvedRecord?: DependencyImpactRecord;
}

/**
 * Resolves a dependency impact record with strict authorization guard, mandatory review evidence,
 * and append-only audit logging. Prevents blind boolean toggle without evidence or permissions.
 */
export function resolveDependencyImpact(
  dependencies: DependencyImpactRecord[],
  dependencyId: string,
  actor: WorkflowActor,
  evidence: DependencyResolutionEvidence,
  currentSnapshot?: RisalahDomainSnapshot
): ResolveDependencyResult {
  const targetIdx = dependencies.findIndex(d => d.id === dependencyId);
  if (targetIdx === -1) {
    return {
      ok: false,
      error: `Dependency impact "${dependencyId}" tidak ditemukan.`,
      dependencies
    };
  }

  const target = dependencies[targetIdx];
  const now = new Date().toISOString();

  const recordRejection = (error: string): ResolveDependencyResult => {
    const updated: DependencyImpactRecord = {
      ...target,
      auditTrail: [
        ...target.auditTrail,
        {
          timestamp: now,
          event: 'RESOLUTION_REJECTED',
          actorId: actor.actorId,
          actorName: actor.actorName,
          actorRole: actor.role,
          note: error
        }
      ]
    };
    const nextList = dependencies.map((d, idx) => (idx === targetIdx ? updated : d));
    return { ok: false, error, dependencies: nextList };
  };

  // 1. Authorization Guard
  if (!AUTHORIZED_RESOLUTION_ROLES.has(actor.role)) {
    return recordRejection(
      `Peran "${actor.role}" tidak memiliki wewenang untuk menyelesaikan dampak dependensi. Hanya Circle Leader, Facilitator, Dept Head, atau Committee yang diizinkan.`
    );
  }

  // 2. Evidence Guard (never allow blind empty toggle)
  const trimmedNote = (evidence?.reviewNote ?? '').trim();
  if (trimmedNote.length < 5) {
    return recordRejection(
      'Penyelesaian dependensi ditolak: wajib mencantumkan catatan bukti peninjauan atau pembaruan minimal 5 karakter.'
    );
  }

  // 3. Target verification against current snapshot when available
  let verifiedFingerprint = evidence.verifiedTargetFingerprint;
  if (currentSnapshot) {
    const currentFp = getEntityFingerprint(currentSnapshot, target.targetEntityId);
    if (!currentFp && evidence.reconciliationAction !== 'RECONCILED_ORPHAN') {
      return recordRejection(
        `Entitas target "${target.targetEntityId}" tidak lagi ditemukan pada versi aktif. Gunakan reconciliationAction "RECONCILED_ORPHAN" dengan catatan eksplisit.`
      );
    }
    if (evidence.verifiedTargetFingerprint && currentFp && evidence.verifiedTargetFingerprint !== currentFp) {
      return recordRejection(
        'Fingerprint bukti peninjauan tidak cocok dengan kondisi terbaru entitas target. Tinjau ulang entitas terbaru terlebih dahulu.'
      );
    }
    verifiedFingerprint = currentFp ?? verifiedFingerprint;
  }

  const normalizedEvidence: DependencyResolutionEvidence = {
    reviewNote: trimmedNote,
    verifiedTargetAt: evidence.verifiedTargetAt || now,
    verifiedTargetFingerprint: verifiedFingerprint,
    reconciliationAction: evidence.reconciliationAction || 'UPDATED_TARGET'
  };

  const resolvedRecord: DependencyImpactRecord = {
    ...target,
    status: 'RESOLVED',
    resolvedAt: now,
    resolvedBy: actor.actorId,
    resolvedByName: actor.actorName,
    resolvedByRole: actor.role,
    resolutionEvidence: normalizedEvidence,
    auditTrail: [
      ...target.auditTrail,
      {
        timestamp: now,
        event: 'RESOLVED',
        actorId: actor.actorId,
        actorName: actor.actorName,
        actorRole: actor.role,
        note: `[${normalizedEvidence.reconciliationAction}] ${trimmedNote}`
      }
    ]
  };

  const nextDependencies = dependencies.map((d, idx) => (idx === targetIdx ? resolvedRecord : d));
  return {
    ok: true,
    dependencies: nextDependencies,
    resolvedRecord
  };
}
