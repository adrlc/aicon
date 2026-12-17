// scripts/test-status-sync.ts
// Automated verification of Real-Time Status Synchronization & Single Source of Truth across:
// Circle Workspace (Overview, Risalah 8-Step, Review & Feedback),
// Facilitator Workspace (Overview & Data Circle), and Committee Dashboard.

import assert from 'node:assert/strict';
import type { GasEvidenceFile, GasReviewRecord } from '../src/services/gasApi';
import {
  buildConsolidatedStepReviews,
  buildStepDocumentGroups,
  evaluateCircleCompletionStatus,
  getEffectiveDocumentReviewStatus,
  normalizeGasReviews
} from '../src/utils/risalahDocumentVersioning';
import {
  computeCircleStatusFingerprint,
  mergeEvidenceFilesIdempotent,
  mergeReviewRecordsIdempotent
} from '../src/services/realtimeStatusSync';

function makeFile(
  step: number,
  versionNum: number,
  uploadedAt: string,
  participationId = 'CP00001'
): GasEvidenceFile {
  return {
    evidenceId: `EV-${participationId}-S${step}-V${versionNum}`,
    fileId: `DRV-${participationId}-S${step}-V${versionNum}`,
    driveFileId: `DRV-${participationId}-S${step}-V${versionNum}`,
    step,
    label: `Risalah Step ${step}`,
    fileName: `Step${step}_V${versionNum}_Risalah.pdf`,
    mimeType: 'application/pdf',
    sizeBytes: 120_000 + versionNum * 1000,
    viewUrl: `https://drive.google.com/file/d/DRV-${participationId}-S${step}-V${versionNum}/view`,
    driveViewUrl: `https://drive.google.com/file/d/DRV-${participationId}-S${step}-V${versionNum}/view`,
    uploadedBy: 'Circle Leader',
    uploadedAt
  };
}

function makeFacReview(
  step: number,
  versionTag: string,
  decision: 'LULUS_REVIEW' | 'PERLU_REVISI',
  timestamp: string,
  seq: number,
  participationId = 'CP00001'
): GasReviewRecord {
  return {
    recordId: `REV-${participationId}-${seq}`,
    participationId,
    versionId: `Step ${step} (${versionTag}) - Step ${step}`,
    recordType: 'FACILITATOR_REVIEW',
    actorId: 'FAC001',
    actorName: 'Facilitator A',
    actorRole: 'FACILITATOR',
    decision,
    comment:
      decision === 'PERLU_REVISI'
        ? `Mohon lengkapi analisa data pada Step ${step} (${versionTag}).`
        : `Step ${step} (${versionTag}) dinyatakan Lulus Review.`,
    timestamp,
    sequence: seq
  };
}

let passed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    console.error(`  [FAIL] ${name}`);
    throw err;
  }
}

console.log('Running AICON 2027 Real-Time Status Synchronization Test Suite...\n');

// Scenario 1: Facilitator marks Step 1 PERLU_REVISI -> immediately reflected as PERLU_REVISI everywhere
test('Scenario 1: Facilitator PERLU_REVISI immediately sets Circle & Step status to PERLU_REVISI (not TERLAMBAT or ON_TRACK)', () => {
  const files: GasEvidenceFile[] = [makeFile(1, 1, '2026-12-01T09:00:00.000Z')];
  const reviews: GasReviewRecord[] = [
    makeFacReview(1, 'V1', 'PERLU_REVISI', '2026-12-01T10:00:00.000Z', 1)
  ];

  const normalized = normalizeGasReviews(reviews);
  const circleEval = evaluateCircleCompletionStatus(files, normalized);
  const consolidated = buildConsolidatedStepReviews(files, normalized);
  const step1Groups = buildStepDocumentGroups(1, files, normalized);
  const effectiveDocStatus = getEffectiveDocumentReviewStatus(
    step1Groups[0]?.activeVersion || null,
    consolidated.steps[0]
  );

  // Circle-level parity across Circle Overview, Facilitator Overview, Facilitator Data Circle, and Committee
  assert.equal(circleEval.status, 'PERLU_REVISI');
  assert.equal(circleEval.label, 'Perlu Revisi');
  assert.equal(circleEval.approvedCount, 0);
  assert.equal(circleEval.progressPct, 0);
  assert.deepEqual(circleEval.revisionSteps, [1]);
  assert.equal(circleEval.hasPendingRevision, true);
  assert.equal(circleEval.hasPendingReview, false);

  // Step-level parity across Risalah 8-Step, Review & Feedback, and Facilitator Data Circle
  assert.equal(consolidated.steps[0].aggregateStatus, 'PERLU_REVISI');
  assert.equal(effectiveDocStatus, 'PERLU_REVISI');
  assert.equal(circleEval.workflow.steps[0].facState.status, 'PERLU_REVISI');
});

// Scenario 2: Circle Leader re-uploads V2 after PERLU_REVISI -> status immediately becomes PERLU_REVIEW
test('Scenario 2: Circle re-upload V2 after PERLU_REVISI flips Circle to PERLU_REVIEW and Step to REVISI_DIUNGGAH / MENUNGGU_REVIEW', () => {
  const files: GasEvidenceFile[] = [
    makeFile(1, 1, '2026-12-01T09:00:00.000Z'),
    makeFile(1, 2, '2026-12-02T08:00:00.000Z')
  ];
  const reviews: GasReviewRecord[] = [
    makeFacReview(1, 'V1', 'PERLU_REVISI', '2026-12-01T10:00:00.000Z', 1)
  ];

  const normalized = normalizeGasReviews(reviews);
  const circleEval = evaluateCircleCompletionStatus(files, normalized);
  const consolidated = buildConsolidatedStepReviews(files, normalized);
  const step1Groups = buildStepDocumentGroups(1, files, normalized);
  const effectiveDocStatus = getEffectiveDocumentReviewStatus(
    step1Groups[0]?.activeVersion || null,
    consolidated.steps[0]
  );

  // Must strictly transition to PERLU_REVIEW (never stuck on PERLU_REVISI or misclassified as TERLAMBAT)
  assert.equal(circleEval.status, 'PERLU_REVIEW');
  assert.equal(circleEval.label, 'Perlu Review');
  assert.deepEqual(circleEval.actionableAwaitingReviewSteps, [1]);
  assert.deepEqual(circleEval.revisionSteps, []);
  assert.equal(circleEval.hasPendingReview, true);
  assert.equal(circleEval.hasPendingRevision, false);

  // Historical V1 preserved, V2 active & awaiting review
  assert.equal(step1Groups[0].versions.length, 2);
  assert.equal(step1Groups[0].activeVersion.versionTag, 'V2');
  assert.equal(effectiveDocStatus, 'REVISI_DIUNGGAH');
  assert.equal(circleEval.workflow.steps[0].facState.status, 'MENUNGGU_REVIEW');
});

// Scenario 3: Facilitator approves Steps 1..7 -> ON_TRACK; approves Step 8 -> SELESAI (100%)
test('Scenario 3: Sequential LULUS_REVIEW transitions Circle cleanly from ON_TRACK (1..7) to SELESAI (8/8)', () => {
  const files: GasEvidenceFile[] = [];
  const reviews: GasReviewRecord[] = [];

  for (let step = 1; step <= 7; step += 1) {
    files.push(makeFile(step, 1, `2026-12-0${step}T09:00:00.000Z`));
    reviews.push(makeFacReview(step, 'V1', 'LULUS_REVIEW', `2026-12-0${step}T10:00:00.000Z`, step));
  }

  const eval7 = evaluateCircleCompletionStatus(files, normalizeGasReviews(reviews));
  assert.equal(eval7.status, 'ON_TRACK');
  assert.equal(eval7.label, 'On-Track');
  assert.equal(eval7.approvedCount, 7);
  assert.equal(eval7.progressPct, 88);

  // Upload Step 8 -> temporarily PERLU_REVIEW (never prematurely SELESAI just because 8 files uploaded!)
  files.push(makeFile(8, 1, '2026-12-08T09:00:00.000Z'));
  const eval8Uploaded = evaluateCircleCompletionStatus(files, normalizeGasReviews(reviews));
  assert.equal(eval8Uploaded.status, 'PERLU_REVIEW');
  assert.equal(eval8Uploaded.approvedCount, 7);
  assert.equal(eval8Uploaded.progressPct, 88);
  assert.deepEqual(eval8Uploaded.actionableAwaitingReviewSteps, [8]);

  // Facilitator approves Step 8 -> automatically SELESAI (100%)
  reviews.push(makeFacReview(8, 'V1', 'LULUS_REVIEW', '2026-12-08T10:00:00.000Z', 8));
  const eval8Approved = evaluateCircleCompletionStatus(files, normalizeGasReviews(reviews));
  assert.equal(eval8Approved.status, 'SELESAI');
  assert.equal(eval8Approved.label, 'Selesai');
  assert.equal(eval8Approved.approvedCount, 8);
  assert.equal(eval8Approved.progressPct, 100);
});

// Scenario 4: Cascading revision (Steps 1..3 approved, Step 1 revised) stays synchronized across all modules
test('Scenario 4: Cascading revision on Step 1 resets Steps 2..3 across Circle & Facilitator and classifies Circle as PERLU_REVISI', () => {
  const files: GasEvidenceFile[] = [
    makeFile(1, 1, '2026-12-01T09:00:00.000Z'),
    makeFile(2, 1, '2026-12-02T09:00:00.000Z'),
    makeFile(3, 1, '2026-12-03T09:00:00.000Z')
  ];
  const reviews: GasReviewRecord[] = [
    makeFacReview(1, 'V1', 'LULUS_REVIEW', '2026-12-01T10:00:00.000Z', 1),
    makeFacReview(2, 'V1', 'LULUS_REVIEW', '2026-12-02T10:00:00.000Z', 2),
    makeFacReview(3, 'V1', 'LULUS_REVIEW', '2026-12-03T10:00:00.000Z', 3),
    makeFacReview(1, 'V1', 'PERLU_REVISI', '2026-12-04T10:00:00.000Z', 4)
  ];

  const normalized = normalizeGasReviews(reviews);
  const circleEval = evaluateCircleCompletionStatus(files, normalized);
  const consolidated = buildConsolidatedStepReviews(files, normalized);

  // Circle status must be PERLU_REVISI (not TERLAMBAT and not PERLU_REVIEW because Steps 2..3 are cascade-blocked)
  assert.equal(circleEval.status, 'PERLU_REVISI');
  assert.equal(circleEval.approvedCount, 0);
  assert.equal(circleEval.progressPct, 0);
  assert.deepEqual(circleEval.revisionSteps, [1]);
  assert.deepEqual(circleEval.actionableAwaitingReviewSteps, []);
  assert.deepEqual(circleEval.awaitingReviewSteps, [2, 3]);

  // Verify RisalahUploadTab effective status matches Facilitator Data Circle for cascaded Steps 2 & 3
  for (const stepNum of [2, 3]) {
    const groups = buildStepDocumentGroups(stepNum, files, normalized);
    const eff = getEffectiveDocumentReviewStatus(
      groups[0]?.activeVersion || null,
      consolidated.steps[stepNum - 1]
    );
    assert.equal(eff, 'MENUNGGU_REVIEW');
    assert.equal(circleEval.workflow.steps[stepNum - 1].facState.status, 'MENUNGGU_REVIEW');
    assert.equal(circleEval.workflow.steps[stepNum - 1].facState.wasResetByCascade, true);
  }

  // Now Circle re-uploads Step 1 V2 -> immediately becomes PERLU_REVIEW with Step 1 actionable
  const filesAfterReupload = [...files, makeFile(1, 2, '2026-12-05T08:00:00.000Z')];
  const evalAfterReupload = evaluateCircleCompletionStatus(filesAfterReupload, normalized);
  assert.equal(evalAfterReupload.status, 'PERLU_REVIEW');
  assert.deepEqual(evalAfterReupload.revisionSteps, []);
  assert.deepEqual(evalAfterReupload.actionableAwaitingReviewSteps, [1, 2, 3]);
});

// Scenario 5: Multi-Circle simultaneous evaluation across all 5 statuses & Overview/Data Circle parity
test('Scenario 5: Multi-Circle evaluation across all 5 distinct statuses maintains 100% count invariant and priority rank', () => {
  const dataset = [
    // C1: TERLAMBAT (0 uploads)
    { id: 'C1', files: [] as GasEvidenceFile[], reviews: [] as GasReviewRecord[], expected: 'TERLAMBAT' },
    // C2: PERLU_REVIEW (Step 1 uploaded, no review yet)
    {
      id: 'C2',
      files: [makeFile(1, 1, '2026-12-01T09:00:00.000Z', 'CP02')],
      reviews: [] as GasReviewRecord[],
      expected: 'PERLU_REVIEW'
    },
    // C3: PERLU_REVISI (Step 1 approved, Step 2 Perlu Revisi)
    {
      id: 'C3',
      files: [
        makeFile(1, 1, '2026-12-01T09:00:00.000Z', 'CP03'),
        makeFile(2, 1, '2026-12-02T09:00:00.000Z', 'CP03')
      ],
      reviews: [
        makeFacReview(1, 'V1', 'LULUS_REVIEW', '2026-12-01T10:00:00.000Z', 1, 'CP03'),
        makeFacReview(2, 'V1', 'PERLU_REVISI', '2026-12-02T10:00:00.000Z', 2, 'CP03')
      ],
      expected: 'PERLU_REVISI'
    },
    // C4: ON_TRACK (Steps 1..3 approved, no pending upload/revision)
    {
      id: 'C4',
      files: [1, 2, 3].map(s => makeFile(s, 1, `2026-12-0${s}T09:00:00.000Z`, 'CP04')),
      reviews: [1, 2, 3].map(s =>
        makeFacReview(s, 'V1', 'LULUS_REVIEW', `2026-12-0${s}T10:00:00.000Z`, s, 'CP04')
      ),
      expected: 'ON_TRACK'
    },
    // C5: SELESAI (Steps 1..8 approved)
    {
      id: 'C5',
      files: [1, 2, 3, 4, 5, 6, 7, 8].map(s =>
        makeFile(s, 1, `2026-12-0${s}T09:00:00.000Z`, 'CP05')
      ),
      reviews: [1, 2, 3, 4, 5, 6, 7, 8].map(s =>
        makeFacReview(s, 'V1', 'LULUS_REVIEW', `2026-12-0${s}T10:00:00.000Z`, s, 'CP05')
      ),
      expected: 'SELESAI'
    }
  ];

  const counts = { TERLAMBAT: 0, PERLU_REVIEW: 0, PERLU_REVISI: 0, ON_TRACK: 0, SELESAI: 0 };
  const ranks: number[] = [];

  for (const c of dataset) {
    const ev = evaluateCircleCompletionStatus(c.files, normalizeGasReviews(c.reviews));
    assert.equal(ev.status, c.expected, `Circle ${c.id} expected ${c.expected} but got ${ev.status}`);
    counts[ev.status] += 1;
    ranks.push(ev.priorityRank);
  }

  assert.deepEqual(ranks, [1, 2, 3, 4, 5]);
  const totalCounted =
    counts.TERLAMBAT + counts.PERLU_REVIEW + counts.PERLU_REVISI + counts.ON_TRACK + counts.SELESAI;
  assert.equal(totalCounted, dataset.length);
});

// Scenario 6: Deadline-overdue TERLAMBAT preserves secondary review/revision context
test('Scenario 6: Past-deadline TERLAMBAT preserves hasPendingReview and hasPendingRevision flags', () => {
  const files: GasEvidenceFile[] = [
    makeFile(1, 1, '2026-12-01T09:00:00.000Z'),
    makeFile(2, 1, '2026-12-02T09:00:00.000Z')
  ];
  const reviews: GasReviewRecord[] = [
    makeFacReview(1, 'V1', 'PERLU_REVISI', '2026-12-01T10:00:00.000Z', 1)
  ];

  const evalOverdue = evaluateCircleCompletionStatus(files, normalizeGasReviews(reviews), {
    deadlineIso: '2026-12-10T23:59:59.000Z',
    nowMs: new Date('2026-12-15T12:00:00.000Z').getTime()
  });

  assert.equal(evalOverdue.status, 'TERLAMBAT');
  assert.equal(evalOverdue.isPastDeadline, true);
  assert.equal(evalOverdue.hasPendingRevision, true);
  assert.equal(evalOverdue.hasPendingReview, true);
  assert.deepEqual(evalOverdue.revisionSteps, [1]);
  assert.deepEqual(evalOverdue.actionableAwaitingReviewSteps, [2]);
});

// Scenario 7: Idempotent merge & reconnect recovery without duplicates or status conflicts
test('Scenario 7: Idempotent file/review merges and status fingerprints prevent duplicates on reconnect/re-sync', () => {
  const f1 = makeFile(1, 1, '2026-12-01T09:00:00.000Z');
  const f2 = makeFile(1, 2, '2026-12-02T09:00:00.000Z');
  const r1 = makeFacReview(1, 'V1', 'PERLU_REVISI', '2026-12-01T10:00:00.000Z', 1);
  const r2 = makeFacReview(1, 'V2', 'LULUS_REVIEW', '2026-12-02T11:00:00.000Z', 2);

  // Simulate optimistic push followed by overlapping server re-sync returning same records
  const mergedFiles1 = mergeEvidenceFilesIdempotent([f1], [f2]);
  const mergedFiles2 = mergeEvidenceFilesIdempotent(mergedFiles1, [f1, f2]);
  assert.equal(mergedFiles2.length, 2);

  const mergedRevs1 = mergeReviewRecordsIdempotent([r1], [r2]);
  const mergedRevs2 = mergeReviewRecordsIdempotent(mergedRevs1, [r1, r2]);
  assert.equal(mergedRevs2.length, 2);

  // Deterministic fingerprint equality prevents unnecessary re-renders during silent polling
  const fp1 = computeCircleStatusFingerprint(mergedFiles1, mergedRevs1);
  const fp2 = computeCircleStatusFingerprint(mergedFiles2, mergedRevs2);
  assert.equal(fp1, fp2);

  const finalEval = evaluateCircleCompletionStatus(mergedFiles2, normalizeGasReviews(mergedRevs2));
  assert.equal(finalEval.status, 'ON_TRACK');
  assert.equal(finalEval.approvedCount, 1);
  assert.equal(finalEval.progressPct, 13);
});

console.log(`\nAll ${passed} Real-Time Status Synchronization verification tests passed!\n`);
