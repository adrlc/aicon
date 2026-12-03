// scripts/test-workflow-domain-final-review.ts
// Comprehensive unit & regression test suite for:
// - Phase 1: Workflow Versioning & Approval Integrity
// - Phase 2: Stable Domain Model & Non-Destructive Compatibility
// - Phase 3: Step 6 Implementation Alignment
// - Phase 4: Final Review Engine (Steps 1–8)
// - Phase 5: Dependency & Cascading Impact Resolution Engine

import { generateStableId } from '../src/lib/stableId';
import {
  STEP3_MAIN_INDICATOR_ID,
  migrateLegacyPayloadNonDestructive,
  normalizeRisalahToDomain
} from '../src/services/risalahDomainAdapter';
import {
  canDeptHeadApprove,
  createInitialWorkflowState,
  getActiveOrApprovedVersion,
  getLatestFacilitatorReview,
  recordDeptHeadApproval,
  recordFacilitatorReview,
  saveWorkingDraft,
  submitVersionForReview,
  verifyVersionSnapshotIntegrity
} from '../src/services/risalahWorkflowEngine';
import { runFinalReview } from '../src/services/finalReviewEngine';
import {
  buildEntityDependencyGraph,
  detectCascadingImpacts,
  resolveDependencyImpact
} from '../src/services/dependencyEngine';
import {
  acknowledgeStep6ItemReviewed,
  syncStep6Implementations,
  validateStep6Issues,
  type Step6ImplementationItem
} from '../src/components/circle/step6Utils';
import type { RisalahRawPayload, WorkflowActor } from '../src/types/risalahDomain';

const LEADER: WorkflowActor = {
  actorId: 'EMP-104821',
  actorName: 'Andri Suseno',
  role: 'CIRCLE_LEADER'
};

const MEMBER: WorkflowActor = {
  actorId: 'EMP-105211',
  actorName: 'Rudi Hermawan',
  role: 'CIRCLE_MEMBER'
};

const FACILITATOR: WorkflowActor = {
  actorId: 'EMP-101004',
  actorName: 'Bambang Wibowo',
  role: 'FACILITATOR'
};

const DEPT_HEAD: WorkflowActor = {
  actorId: 'EMP-100012',
  actorName: 'Ir. H. Gunawan Soedirgo',
  role: 'DEPT_HEAD'
};

function buildCompleteRisalahPayload(): RisalahRawPayload {
  return {
    draftValues: {
      1: {
        theme: 'Menurunkan cacat micro-spatter pengelasan frame dari 4.8% menjadi 1.5%',
        paretoPeriod: 'Jan–Mar 2026',
        paretoUnit: 'pcs'
      },
      3: {
        targetIndicatorId: STEP3_MAIN_INDICATOR_ID,
        targetMetric: 'Defect Rate Micro-Spatter',
        targetBaseline: '4.8',
        targetGoal: '1.5',
        targetUnit: '%',
        targetDirection: 'Semakin rendah semakin baik',
        targetPeriod: 'Juni 2026',
        targetSource: 'Laporan QC Welding Lini 1'
      },
      4: {
        rootCauseVerification: 'Pengujian lapangan mengkonfirmasi aliran gas tidak stabil dan posisi sensor kotor.'
      },
      5: {
        selectedSolutions: 'Memasang cover akrilik pelindung sensor dan nozzle gas-flow sinkron.'
      },
      6: {
        beforeIndicatorId: STEP3_MAIN_INDICATOR_ID,
        beforeDescription: 'Sensor sering terkena cipratan oli dan aliran gas tidak merata.',
        beforeEvidenceUrl: 'https://example.com/before.jpg',
        afterIndicatorId: STEP3_MAIN_INDICATOR_ID,
        afterValue: '1.3',
        afterPeriod: '20–30 Mei 2026',
        afterSource: 'Laporan QC Welding Lini 1',
        afterEvidenceUrl: 'https://example.com/after.jpg',
        afterNotes: 'Kondisi lini stabil selama 2 minggu produksi.'
      }
    },
    structuredTables: {
      1: {
        kpis: [
          {
            id: 'kpi-1',
            focus: 'Ya',
            name: 'Defect Rate Micro-Spatter',
            target: '1.5',
            actual: '4.8',
            unit: '%',
            direction: 'Semakin rendah semakin baik',
            period: 'Jan–Mar 2026',
            source: 'QC Report'
          }
        ],
        pareto: [
          { id: 'par-1', level: 1, category: 'Micro-Spatter', value: '120', unit: 'pcs' },
          { id: 'par-2', level: 1, category: 'Porosity', value: '30', unit: 'pcs' }
        ]
      },
      2: {
        processFlow: [
          { id: 'proc-1', sequence: '1', activity: 'Welding Sub-Assembly', condition: 'Spatter tinggi', critical: 'Ya' }
        ],
        observations: [
          {
            id: 'obs-1',
            factor: 'Machine',
            object: 'Sensor Optik Lini 1',
            standard: 'Bebas cipratan oli',
            actual: 'Sensor tertutup cipratan oli',
            placeDate: '2026-03-05',
            pic: 'Andri',
            influential: 'Ya',
            evidence: 'Foto inspeksi'
          }
        ]
      },
      3: {
        supportingMetrics: []
      },
      4: {
        whyWhy: [
          {
            id: 'why-1',
            sourceActualId: 'obs-1',
            sourceActualText: 'Sensor tertutup cipratan oli',
            why1: 'Tidak ada pelindung sensor',
            root: 'Belum ada cover pelindung sensor'
          }
        ],
        rootCauses: [
          {
            id: 'rc-1',
            sourceActualId: 'obs-1',
            sourceActualText: 'Sensor tertutup cipratan oli',
            whyPathId: 'why-1',
            whyChain: 'Sensor kotor -> tidak ada pelindung',
            rootCause: 'Belum ada cover pelindung sensor optik',
            status: 'Didukung bukti',
            verificationEvidence: 'Log downtime sensor 12x/bulan'
          }
        ]
      },
      5: {
        solutionAlternatives: [
          {
            id: 'alt-1',
            rootCauseId: 'rc-1',
            rootCauseName: 'Belum ada cover pelindung sensor optik',
            name: 'Pasang cover akrilik pelindung sensor',
            description: 'Cover akrilik 3mm dengan bracket baut M4',
            scores: { 'aspect-cost': 8, 'aspect-ease': 9, 'aspect-time': 8, 'aspect-impact': 9, 'aspect-risk': 9 }
          },
          {
            id: 'alt-2',
            rootCauseId: 'rc-1',
            rootCauseName: 'Belum ada cover pelindung sensor optik',
            name: 'Pembersihan manual tiap jam',
            description: 'Operator lap sensor per jam',
            scores: { 'aspect-cost': 9, 'aspect-ease': 8, 'aspect-time': 9, 'aspect-impact': 5, 'aspect-risk': 6 }
          }
        ],
        evaluations: [
          {
            rootCauseId: 'rc-1',
            selectedSolutionId: 'alt-1',
            selectionReason: 'Skor tertinggi dan mencegah kotoran secara permanen.'
          }
        ],
        actionPlan: [
          {
            id: 'act-1',
            rootCauseIds: ['rc-1'],
            rootCauseNames: ['Belum ada cover pelindung sensor optik'],
            solutionId: 'alt-1',
            solutionName: 'Pasang cover akrilik pelindung sensor',
            what: 'Fabrikasi dan instalasi cover akrilik pelindung sensor',
            why: 'Mencegah cipratan oli mengenai lensa sensor',
            where: 'Stasiun Welding Lini 1',
            when: '10–15 April 2026',
            who: 'Budi (Maintenance)',
            how: 'Potong akrilik 3mm dan pasang bracket M4',
            howMuch: 'Rp 250.000'
          }
        ]
      },
      6: {
        implementationStatus: [
          {
            id: 'impl-act-1',
            actionPlanId: 'act-1',
            actionName: 'Fabrikasi dan instalasi cover akrilik pelindung sensor',
            rootCauseNames: ['Belum ada cover pelindung sensor optik'],
            plannedPic: 'Budi (Maintenance)',
            plannedDate: '10–15 April 2026',
            actualPic: 'Budi (Maintenance)',
            actualDate: '14 April 2026',
            status: 'Selesai',
            actualResult: 'Cover akrilik 3mm terpasang permanen, sensor bersih selama 14 hari.',
            obstacles: '',
            followUp: '',
            evidenceUrl: 'https://example.com/impl-1.jpg',
            trial: {
              hasTrial: true,
              trialDate: '11 April 2026',
              trialPic: 'Budi',
              trialParameters: 'Uji 4 jam produksi 120 pcs/jam',
              trialResult: 'Cover stabil tanpa vibrasi saat uji coba',
              trialFollowUp: 'Lanjut pemasangan permanen baut lock-nut',
              trialEvidenceUrl: 'https://example.com/trial-1.jpg'
            }
          }
        ],
        beforeAfter: [
          {
            indicatorId: STEP3_MAIN_INDICATOR_ID,
            indicator: 'Defect Rate Micro-Spatter',
            before: '4.8',
            after: '1.3',
            unit: '%',
            period: '20–30 Mei 2026',
            source: 'Laporan QC Welding Lini 1',
            condition: 'Lini stabil'
          }
        ]
      },
      7: {
        directImpact: [
          {
            id: 'imp-1',
            rootCauseAction: 'Cover pelindung sensor optik',
            before: '12x gangguan/bulan',
            after: '0x gangguan/bulan',
            unit: 'kejadian',
            evidence: 'Log maintenance Mei 2026'
          }
        ],
        targetAchievement: [
          {
            id: 'eval-1',
            indicatorId: STEP3_MAIN_INDICATOR_ID,
            indicator: 'Defect Rate Micro-Spatter',
            baseline: '4.8',
            target: '1.5',
            actual: '1.3',
            unit: '%',
            formulaSource: 'Laporan QC Welding Lini 1'
          }
        ],
        qcdsmpe: [
          {
            id: 'ben-1',
            aspect: 'Quality',
            benefit: 'Penurunan defect micro-spatter sebesar 72.9%',
            quantified: 'Ya',
            value: '3.5',
            unit: '%',
            basisEvidence: 'QC Log Mei 2026'
          }
        ],
        addedValue: []
      },
      8: {
        standardization: [
          {
            id: 'std-1',
            standardType: 'SOP / WI',
            reference: 'WI-WLD-014 Rev.2',
            owner: 'Welding Dept',
            scope: 'Lini 1 Sub-Assembly',
            effectiveDate: '2026-06-01'
          }
        ],
        socialization: [
          {
            id: 'soc-1',
            material: 'WI-WLD-014 Rev.2',
            date: '2026-06-02',
            audience: 'Operator Shift 1 & 2',
            pic: 'Andri Suseno',
            evidence: 'Daftar hadir & foto briefing'
          }
        ],
        monitoringPlan: [
          {
            id: 'mon-1',
            parameter: 'Defect Rate Micro-Spatter',
            limit: '<= 1.5%',
            method: 'Inspeksi sampling harian',
            frequency: 'Harian',
            pic: 'QC Inspector',
            period: 'Jun–Des 2026',
            deviationAction: 'Cek kondisi cover sensor & nozzle gas'
          }
        ],
        nextPlan: [
          {
            id: 'nxt-1',
            planType: 'Yokoten',
            description: 'Replikasi cover pelindung sensor ke Lini 2 dan Lini 3',
            reason: 'Mencegah masalah serupa pada lini lain',
            pic: 'Andri Suseno',
            targetDate: 'Agustus 2026',
            area: 'Welding Lini 2 & 3',
            reference: 'WI-WLD-014 Rev.2'
          }
        ]
      }
    }
  };
}

function runAllTests() {
  console.log('=== AICON Workflow, Domain Model, Step 6, Final Review & Dependency Test Suite ===\n');
  let passed = 0;
  let failed = 0;

  const assert = (condition: boolean, name: string, detail?: string) => {
    if (condition) {
      console.log(`[PASS] ${name}`);
      passed += 1;
    } else {
      console.error(`[FAIL] ${name}${detail ? ` -> ${detail}` : ''}`);
      failed += 1;
    }
  };

  // -------------------------------------------------------------------------
  // Scenario 1: Full Approval -> Edit Post-Approval -> PERLU_REAPPROVAL & No Stale Approved Version
  // -------------------------------------------------------------------------
  {
    const payloadV1 = buildCompleteRisalahPayload();
    let wf = createInitialWorkflowState('CP00001', 'PRJ-2026-001', payloadV1, LEADER);
    const submit1 = submitVersionForReview(wf, LEADER);
    assert(submit1.ok && !!submit1.submittedVersion, 'S1.1: Submit v1 succeeds');
    wf = submit1.state;
    const v1Id = submit1.submittedVersion!.versionId;

    const facOk = recordFacilitatorReview(wf, {
      versionId: v1Id,
      decision: 'LULUS_REVIEW',
      actor: FACILITATOR,
      comment: 'Metodologi lengkap dan konsisten.'
    });
    assert(facOk.ok && facOk.state.status === 'LULUS_REVIEW', 'S1.2: Facilitator LULUS_REVIEW succeeds on v1');
    wf = facOk.state;

    const dhOk = recordDeptHeadApproval(wf, {
      versionId: v1Id,
      decision: 'APPROVED',
      actor: DEPT_HEAD,
      comment: 'Disetujui untuk konvensi.'
    });
    assert(dhOk.ok && dhOk.state.status === 'APPROVED', 'S1.3: Dept Head APPROVED succeeds after Facilitator LULUS_REVIEW');
    wf = dhOk.state;
    assert(wf.approvedVersionId === v1Id, 'S1.4: approvedVersionId equals v1 while APPROVED');
    assert(wf.historicalApprovedVersionIds.includes(v1Id), 'S1.5: v1 recorded in historicalApprovedVersionIds');

    // Final Review on complete approved v1 should have 0 Critical and 0 Required
    const frApproved = runFinalReview({ workflowState: wf });
    assert(
      frApproved.evaluatedVersionId === v1Id && frApproved.summary.canApprove,
      'S1.6: Final Review on complete approved v1 evaluates v1 and passes approval checks',
      `critical=${frApproved.summary.criticalCount}, required=${frApproved.summary.requiredCount}`
    );

    // Edit after approval -> MUST trigger PERLU_REAPPROVAL and fork v2
    const payloadV2 = buildCompleteRisalahPayload();
    payloadV2.draftValues[1].theme = 'Tema revisi pasca approval (v2)';
    wf = saveWorkingDraft(wf, payloadV2, LEADER);

    assert(wf.status === 'PERLU_REAPPROVAL', 'S1.7: Edit after approval transitions status to PERLU_REAPPROVAL');
    assert(wf.approvedVersionId === null, 'S1.8: Active approvedVersionId is cleared (null) on PERLU_REAPPROVAL');
    assert(wf.historicalApprovedVersionIds.includes(v1Id), 'S1.9: Historical approved v1 is preserved in history');
    assert(wf.currentEditableVersionId !== v1Id, 'S1.10: New editable version v2 created distinct from v1');

    const resolvedActive = getActiveOrApprovedVersion(wf);
    assert(
      resolvedActive.versionId === wf.currentEditableVersionId && resolvedActive.versionId !== v1Id,
      'S1.11: getActiveOrApprovedVersion returns v2, NEVER stale approved v1'
    );

    const frPostEdit = runFinalReview({ workflowState: wf });
    assert(
      frPostEdit.evaluatedVersionId === wf.currentEditableVersionId && !frPostEdit.usedStaleApprovedVersion,
      'S1.12: Final Review evaluates latest v2 and flags PERLU_REAPPROVAL warning (not stale v1)'
    );
    assert(
      frPostEdit.findings.some(f => f.code === 'WORKFLOW_REAPPROVAL_REQUIRED'),
      'S1.13: Final Review includes WORKFLOW_REAPPROVAL_REQUIRED warning'
    );
  }

  // -------------------------------------------------------------------------
  // Scenario 2: Facilitator LULUS_REVIEW followed by PERLU_REVISI MUST block Dept Head Approval
  // -------------------------------------------------------------------------
  {
    let wf = createInitialWorkflowState('CP00002', 'PRJ-2026-002', buildCompleteRisalahPayload(), LEADER);
    wf = submitVersionForReview(wf, LEADER).state;
    const vid = wf.submittedVersionId!;

    wf = recordFacilitatorReview(wf, {
      versionId: vid,
      decision: 'LULUS_REVIEW',
      actor: FACILITATOR,
      comment: 'Review awal lulus.'
    }).state;
    assert(canDeptHeadApprove(wf, vid).allowed === true, 'S2.1: Dept Head allowed right after LULUS_REVIEW');

    // Facilitator then issues PERLU_REVISI on the same version
    wf = recordFacilitatorReview(wf, {
      versionId: vid,
      decision: 'PERLU_REVISI',
      actor: FACILITATOR,
      comment: 'Ditemukan ketidaksesuaian data Step 6, harap revisi.'
    }).state;

    const latestFac = getLatestFacilitatorReview(wf, vid);
    assert(latestFac?.decision === 'PERLU_REVISI', 'S2.2: Latest Facilitator review is PERLU_REVISI (not .some())');

    const eligibility = canDeptHeadApprove(wf, vid);
    assert(eligibility.allowed === false, 'S2.3: canDeptHeadApprove is strictly FALSE after PERLU_REVISI');

    const attempt = recordDeptHeadApproval(wf, {
      versionId: vid,
      decision: 'APPROVED',
      actor: DEPT_HEAD,
      comment: 'Mencoba approve paksa'
    });
    assert(attempt.ok === false, 'S2.4: recordDeptHeadApproval REJECTS approval when latest Facilitator review is PERLU_REVISI');
    assert(attempt.state.approvedVersionId === null, 'S2.5: approvedVersionId remains null after blocked approval');
  }

  // -------------------------------------------------------------------------
  // Scenario 3: Frozen Submitted Snapshot Immutability Against Subsequent Draft Edits
  // -------------------------------------------------------------------------
  {
    const basePayload = buildCompleteRisalahPayload();
    let wf = createInitialWorkflowState('CP00003', 'PRJ-2026-003', basePayload, LEADER);
    const submitted = submitVersionForReview(wf, LEADER);
    wf = submitted.state;
    const v1Id = submitted.submittedVersion!.versionId;
    const originalTheme = wf.versions[v1Id].rawPayload.draftValues[1].theme;

    // Subsequent edit creates v2 without mutating v1
    const modifiedPayload = buildCompleteRisalahPayload();
    modifiedPayload.draftValues[1].theme = 'Tema draft baru v2 setelah submit';
    wf = saveWorkingDraft(wf, modifiedPayload, LEADER);

    const v1After = wf.versions[v1Id];
    const v2 = wf.versions[wf.currentEditableVersionId];

    assert(v1After.isFrozen === true && Object.isFrozen(v1After.rawPayload), 'S3.1: Submitted v1 snapshot is deep-frozen');
    assert(v1After.rawPayload.draftValues[1].theme === originalTheme, 'S3.2: Submitted v1 payload unchanged after v2 draft edit');
    assert(verifyVersionSnapshotIntegrity(v1After) === true, 'S3.3: Submitted v1 contentHash integrity verified');
    assert(v2.versionNumber === 2 && v2.rawPayload.draftValues[1].theme === 'Tema draft baru v2 setelah submit', 'S3.4: Editable v2 holds updated draft');
  }

  // -------------------------------------------------------------------------
  // Scenario 4: Step 5 has Actions, Step 6 is Completely Empty/Absent -> Caught by Final Review & Step 6 Validation
  // -------------------------------------------------------------------------
  {
    const payload = buildCompleteRisalahPayload();
    payload.structuredTables[6].implementationStatus = [];
    const fr = runFinalReview({ rawPayload: payload });

    assert(
      fr.findings.some(f => f.code === 'STEP6_EXECUTIONS_EMPTY' && f.severity === 'Critical'),
      'S4.1: Final Review catches empty Step 6 executions when Step 5 has action plans (Critical)'
    );
    assert(fr.summary.canSubmit === false, 'S4.2: canSubmit is false when Critical finding exists');

    const s6Issues = validateStep6Issues(payload.structuredTables[5].actionPlan, []);
    assert(s6Issues.length > 0, 'S4.3: validateStep6Issues reports missing Step 6 execution records');
  }

  // -------------------------------------------------------------------------
  // Scenario 5: Step 6 Selesai Without Realization vs In Progress Allowed
  // -------------------------------------------------------------------------
  {
    const payloadDoneIncomplete = buildCompleteRisalahPayload();
    payloadDoneIncomplete.structuredTables[6].implementationStatus[0].status = 'Selesai';
    payloadDoneIncomplete.structuredTables[6].implementationStatus[0].actualDate = '';
    payloadDoneIncomplete.structuredTables[6].implementationStatus[0].actualResult = '';

    const frDone = runFinalReview({ rawPayload: payloadDoneIncomplete });
    assert(
      frDone.findings.some(f => f.code === 'STEP6_DONE_MISSING_REALIZATION' && f.severity === 'Required'),
      'S5.1: Step 6 Selesai without actualDate & actualResult triggers Required finding'
    );

    const payloadInProgress = buildCompleteRisalahPayload();
    payloadInProgress.structuredTables[6].implementationStatus[0].status = 'Dalam Proses';
    payloadInProgress.structuredTables[6].implementationStatus[0].actualDate = '';
    payloadInProgress.structuredTables[6].implementationStatus[0].actualResult = 'Masih fabrikasi';

    const frInProg = runFinalReview({ rawPayload: payloadInProgress });
    assert(
      frInProg.summary.criticalCount === 0 && frInProg.summary.canSubmit === true,
      'S5.2: Step 6 Dalam Proses does NOT block submission (Warning only)'
    );
    assert(
      frInProg.findings.some(f => f.code === 'STEP6_ACTION_IN_PROGRESS' && f.severity === 'Warning'),
      'S5.3: Step 6 Dalam Proses produces non-blocking Warning finding'
    );
  }

  // -------------------------------------------------------------------------
  // Scenario 6: Trial vs Actual Implementation & After Measurement Separation
  // -------------------------------------------------------------------------
  {
    const payload = buildCompleteRisalahPayload();
    payload.structuredTables[6].implementationStatus[0].trial.trialResult = '1.3';
    payload.draftValues[6].afterValue = '1.3';
    const fr = runFinalReview({ rawPayload: payload });
    assert(
      fr.findings.some(f => f.code === 'STEP6_AFTER_COPIED_FROM_TRIAL' && f.severity === 'Warning'),
      'S6.1: Final Review warns when After value matches Trial result verbatim'
    );
  }

  // -------------------------------------------------------------------------
  // Scenario 7: Step 5 Edits & Deletions Mark Step 6 needsReview / isOrphaned (NEVER Silent Delete!)
  // -------------------------------------------------------------------------
  {
    const step5Initial = [
      { id: 'act-1', what: 'Pasang cover akrilik', who: 'Budi', when: '10 April', how: 'Akrilik 3mm', rootCauseNames: ['RC 1'] },
      { id: 'act-2', what: 'Kalibrasi sensor', who: 'Andi', when: '12 April', how: 'Gauge 1mm', rootCauseNames: ['RC 2'] }
    ];
    let step6Items: Step6ImplementationItem[] = syncStep6Implementations(step5Initial, []);
    step6Items[0].status = 'Dalam Proses';
    step6Items[0].actualResult = 'Cover sedang dipotong';
    step6Items[1].status = 'Selesai';
    step6Items[1].actualDate = '12 April';
    step6Items[1].actualResult = 'Sensor sudah dikalibrasi';

    // Now Step 5 modifies act-1 AND deletes act-2
    const step5Modified = [
      { id: 'act-1', what: 'Pasang cover polycarbonate 5mm (revisi)', who: 'Budi', when: '15 April', how: 'Polycarbonate', rootCauseNames: ['RC 1'] }
    ];
    const syncedAfterEdit = syncStep6Implementations(step5Modified, step6Items);

    assert(syncedAfterEdit.length === 2, 'S7.1: No silent deletion — orphaned Step 6 record for deleted act-2 is preserved');
    const item1 = syncedAfterEdit.find(i => i.actionPlanId === 'act-1')!;
    const item2 = syncedAfterEdit.find(i => i.actionPlanId === 'act-2')!;

    assert(item1.needsReview === true && item1.isOrphaned === false, 'S7.2: Modified Step 5 action marks Step 6 item needsReview=true');
    assert(item1.actualResult === 'Cover sedang dipotong', 'S7.3: User Step 6 progress preserved on Step 5 edit');
    assert(item2.isOrphaned === true && item2.needsReview === true, 'S7.4: Deleted Step 5 action marks Step 6 item isOrphaned=true & needsReview=true');
    assert(item2.actualResult === 'Sensor sudah dikalibrasi', 'S7.5: User Step 6 data preserved on orphaned item');

    const ack1 = acknowledgeStep6ItemReviewed(item1, step5Modified[0]);
    assert(ack1.needsReview === false && Boolean(ack1.reviewedAt), 'S7.6: Acknowledging review clears needsReview on valid item');
    const ack2 = acknowledgeStep6ItemReviewed(item2);
    assert(ack2.isOrphaned === true && ack2.needsReview === true, 'S7.7: Orphaned item cannot clear needsReview blindly');
  }

  // -------------------------------------------------------------------------
  // Scenario 8: Step 3 Indicator Foreign Key & Step 6 -> Step 7 Numeric Consistency
  // -------------------------------------------------------------------------
  {
    const payload = buildCompleteRisalahPayload();
    payload.draftValues[6].afterIndicatorId = 'ind-non-existent';
    payload.structuredTables[6].beforeAfter[0].indicatorId = 'ind-non-existent';
    payload.structuredTables[7].targetAchievement[0].actual = '2.9'; // Mismatches Step 6 after 1.3

    const fr = runFinalReview({ rawPayload: payload });
    assert(
      fr.findings.some(f => f.code === 'BROKEN_FK_STEP6_AFTER_TO_STEP3' && f.severity === 'Critical'),
      'S8.1: Invalid Step 3 indicatorId on Step 6 After triggers Critical broken FK finding'
    );
    assert(
      fr.findings.some(f => f.code === 'STEP7_ACTUAL_MISMATCH_STEP6' && f.severity === 'Required'),
      'S8.2: Step 7 actual mismatch against Step 6 After triggers Required finding'
    );
  }

  // -------------------------------------------------------------------------
  // Scenario 9: Domain Integrity (Duplicate IDs, Broken FKs, Non-Destructive Legacy Migration, Stable UUIDs)
  // -------------------------------------------------------------------------
  {
    const idA = generateStableId('act');
    const idB = generateStableId('act');
    assert(idA !== idB && idA.startsWith('act-') && idA.length > 20, 'S9.1: generateStableId creates unique UUID-based IDs');

    const legacyPayload: RisalahRawPayload = {
      draftValues: {
        3: { targetMetric: 'Lead Time', targetBaseline: '120', targetGoal: '60', targetUnit: 'menit' }
      },
      structuredTables: {
        4: { rootCauses: [{ rootCause: 'Legacy root cause without ID', legacyCustomNote: 'keep-me' }] },
        5: { actionPlan: [{ what: 'Legacy action without ID', legacyTag: 'preserved' }] }
      }
    };
    const migrated = migrateLegacyPayloadNonDestructive(legacyPayload);
    assert(
      Boolean(migrated.payload.structuredTables[4].rootCauses[0].id) &&
      migrated.payload.structuredTables[4].rootCauses[0].legacyCustomNote === 'keep-me',
      'S9.2: Non-destructive legacy migration assigns stable IDs while preserving legacy fields'
    );

    const brokenPayload = buildCompleteRisalahPayload();
    brokenPayload.structuredTables[5].actionPlan.push({
      ...brokenPayload.structuredTables[5].actionPlan[0],
      // Intentional duplicate ID + broken FK
      id: 'act-1',
      rootCauseIds: ['rc-does-not-exist'],
      selectedSolutionIds: ['alt-does-not-exist']
    });
    const normalized = normalizeRisalahToDomain(brokenPayload);
    assert(
      normalized.integrityIssues.some(i => i.code === 'DUPLICATE_ENTITY_ID'),
      'S9.3: Domain normalizer detects duplicate entity IDs'
    );
    assert(
      normalized.integrityIssues.some(i => i.code === 'BROKEN_FK_STEP5_ACTION_TO_STEP4') &&
      normalized.integrityIssues.some(i => i.code === 'BROKEN_FK_STEP5_ACTION_TO_SOLUTION'),
      'S9.4: Domain normalizer detects broken foreign keys from Step 5 action to Step 4 & Solution'
    );
  }

  // -------------------------------------------------------------------------
  // Scenario 10: Entity-Level Cascading Dependency Detection + Role & Evidence Resolution Guard
  // -------------------------------------------------------------------------
  {
    const p1 = buildCompleteRisalahPayload();
    const snap1 = normalizeRisalahToDomain(p1);
    const edges = buildEntityDependencyGraph(snap1, 'ver-1');
    assert(edges.length >= 6, 'S10.1: Entity dependency graph builds cross-step edges across Steps 2–8');

    // Modify Step 4 root cause -> should cascade to Step 5 (alt + action) -> Step 6 (exec) -> Step 7 (eval) -> Step 8 (std)
    const p2 = buildCompleteRisalahPayload();
    p2.structuredTables[4].rootCauses[0].rootCause = 'Cover sensor tidak tersedia & kabel sensor longgar (diperbarui)';
    const snap2 = normalizeRisalahToDomain(p2);

    const impacts = detectCascadingImpacts(snap1, snap2, 'ver-2', [], LEADER);
    assert(
      impacts.some(i => i.sourceStep === 4 && i.targetStep === 5 && i.cascadeDepth === 1),
      'S10.2: Direct impact detected from Step 4 -> Step 5 (depth 1)'
    );
    assert(
      impacts.some(i => i.targetStep === 6 && i.cascadeDepth >= 2),
      'S10.3: Cascading downstream impact detected into Step 6 (depth >= 2)'
    );
    assert(
      impacts.some(i => i.targetStep === 7 && i.cascadeDepth >= 3),
      'S10.4: Cascading downstream impact detected into Step 7 (depth >= 3)'
    );

    const step6Impact = impacts.find(i => i.targetStep === 6)!;

    // Attempt 1: Unauthorized role (CIRCLE_MEMBER) -> MUST BE REJECTED
    const unauthAttempt = resolveDependencyImpact(
      impacts,
      step6Impact.id,
      MEMBER,
      { reviewNote: 'Mencoba selesaikan sebagai member' },
      snap2
    );
    assert(unauthAttempt.ok === false, 'S10.5: Unauthorized role (CIRCLE_MEMBER) is blocked from resolving dependency');

    // Attempt 2: Authorized role (CIRCLE_LEADER) with empty evidence -> MUST BE REJECTED (no blind toggle)
    const emptyEvidenceAttempt = resolveDependencyImpact(
      unauthAttempt.dependencies,
      step6Impact.id,
      LEADER,
      { reviewNote: '   ' },
      snap2
    );
    assert(emptyEvidenceAttempt.ok === false, 'S10.6: Empty review evidence is rejected (no blind toggle)');

    // Attempt 3: Authorized role (FACILITATOR) with valid review evidence -> SUCCEEDS + Audit trail preserved
    const validResolve = resolveDependencyImpact(
      emptyEvidenceAttempt.dependencies,
      step6Impact.id,
      FACILITATOR,
      {
        reviewNote: 'Sudah diverifikasi bahwa pelaksanaan cover akrilik tetap relevan terhadap akar masalah terbaru.',
        reconciliationAction: 'VERIFIED_STILL_VALID'
      },
      snap2
    );
    assert(validResolve.ok === true, 'S10.7: Authorized role with valid review evidence resolves dependency');
    assert(
      validResolve.resolvedRecord?.status === 'RESOLVED' &&
      validResolve.resolvedRecord.resolvedByRole === 'FACILITATOR' &&
      (validResolve.resolvedRecord.auditTrail.length ?? 0) >= 4,
      'S10.8: Resolution preserves complete append-only audit trail (detected + 2 rejections + resolved)'
    );
  }

  console.log(`\n=== Test Suite Finished: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) {
    process.exit(1);
  }
}

runAllTests();
