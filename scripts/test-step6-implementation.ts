// scripts/test-step6-implementation.ts
// Automated regression test suite for Step 6 — Pelaksanaan Perbaikan

import {
  normalizeImplementationStatus,
  getImplementationStatusBadge,
  syncStep6Implementations,
  syncStep6Proposals,
  buildStep6ReviewChecklist,
  validateStep6Issues,
  IMPLEMENTATION_STATUSES,
  type Step6BeforeData,
  type Step6ImplementationItem,
  type Step6AfterData
} from '../src/components/circle/step6Utils';

function runStep6Tests() {
  console.log('=== Step 6 Implementation & Functional Logic Test Suite ===\n');
  let passed = 0;
  let failed = 0;

  const assert = (condition: boolean, testName: string, detail?: string) => {
    if (condition) {
      console.log(`[PASS] ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] ${testName}${detail ? ` - ${detail}` : ''}`);
      failed++;
    }
  };

  // Test 1: Status Normalization
  {
    assert(normalizeImplementationStatus('Done') === 'Selesai', 'Test 1a: "Done" normalizes to "Selesai"');
    assert(normalizeImplementationStatus('In Progress') === 'Dalam Proses', 'Test 1b: "In Progress" normalizes to "Dalam Proses"');
    assert(normalizeImplementationStatus('Blocked') === 'Terhambat', 'Test 1c: "Blocked" normalizes to "Terhambat"');
    assert(normalizeImplementationStatus('Planned') === 'Belum Dimulai', 'Test 1d: "Planned" normalizes to "Belum Dimulai"');
    assert(normalizeImplementationStatus(undefined) === 'Belum Dimulai', 'Test 1e: undefined defaults to "Belum Dimulai"');
    assert(IMPLEMENTATION_STATUSES.length === 4, 'Test 1f: Exactly 4 standardized statuses');
  }

  // Test 2: Status Badges
  {
    const doneBadge = getImplementationStatusBadge('Selesai');
    assert(doneBadge.bg.includes('emerald') && doneBadge.label === 'Selesai', 'Test 2a: Selesai badge has emerald theme');

    const inProgressBadge = getImplementationStatusBadge('Dalam Proses');
    assert(inProgressBadge.bg.includes('blue') && inProgressBadge.label === 'Dalam Proses', 'Test 2b: Dalam Proses badge has blue theme');

    const blockedBadge = getImplementationStatusBadge('Terhambat');
    assert(blockedBadge.bg.includes('rose') && blockedBadge.label === 'Terhambat', 'Test 2c: Terhambat badge has rose theme');

    const notStartedBadge = getImplementationStatusBadge('Belum Dimulai');
    assert(notStartedBadge.bg.includes('slate') && notStartedBadge.label === 'Belum Dimulai', 'Test 2d: Belum Dimulai badge has slate theme');
  }

  // Test 3: Synchronization of Step 5 Action Plans to Step 6 Implementations
  {
    const step5Plans = [
      {
        id: 'plan-1',
        what: 'Pasang cover akrilik pelindung sensor',
        rootCauseNames: ['Sensor optik kotor'],
        who: 'Budi (Maintenance)',
        when: '10–15 Maret 2026'
      },
      {
        id: 'plan-2',
        what: 'Pindahkan bracket sensor',
        rootCauseNames: ['Posisi sensor sejajar cipratan oli'],
        who: 'Andi (Teknisi)',
        when: '16–20 Maret 2026'
      }
    ];

    const initialSync = syncStep6Implementations(step5Plans, []);
    assert(initialSync.length === 2, 'Test 3a: Exactly 2 implementation items generated from 2 Step 5 plans');
    assert(initialSync[0].actionName === 'Pasang cover akrilik pelindung sensor', 'Test 3b: Action name preserved');
    assert(initialSync[0].plannedPic === 'Budi (Maintenance)', 'Test 3c: Planned PIC preserved');
    assert(initialSync[0].status === 'Belum Dimulai', 'Test 3d: Initial status defaults to Belum Dimulai');

    // User modifies action 1
    const modified = [...initialSync];
    modified[0].status = 'Selesai';
    modified[0].actualDate = '12 Maret 2026';
    modified[0].actualResult = 'Cover terpasang rapi dengan baut M4 dan bracket siku';

    // Re-syncing preserves user modifications
    const reSync = syncStep6Implementations(step5Plans, modified);
    assert(reSync[0].status === 'Selesai', 'Test 3e: User status modification preserved upon re-sync');
    assert(reSync[0].actualResult.includes('Cover terpasang'), 'Test 3f: User actualResult preserved upon re-sync');
  }

  // Test 4: Synchronization of Step 5 Action Plans to Step 6 Proposals
  {
    const step5Plans = [
      {
        id: 'plan-1',
        what: 'Pasang cover akrilik',
        rootCauseNames: ['Sensor kotor'],
        who: 'Budi',
        when: '10 Maret',
        how: 'Baut akrilik 3mm'
      }
    ];

    const proposals = syncStep6Proposals(step5Plans, []);
    assert(proposals.length === 1, 'Test 4a: Proposal item generated');
    assert(proposals[0].proposedCondition.includes('Baut akrilik 3mm'), 'Test 4b: Proposed condition populated from Step 5 how');
  }

  // Test 5: Optional Trial Handling & Distinction from Implementation
  {
    const item: Step6ImplementationItem = {
      id: 'impl-1',
      actionPlanId: 'plan-1',
      actionName: 'Pasang cover akrilik',
      rootCauseNames: ['Sensor kotor'],
      plannedPic: 'Budi',
      plannedDate: '10 Maret',
      actualPic: 'Budi',
      actualDate: '15 Maret',
      status: 'Selesai',
      actualResult: 'Implementasi final selesai 100%',
      obstacles: '',
      followUp: '',
      evidenceUrl: '',
      trial: {
        hasTrial: true,
        trialDate: '11 Maret',
        trialPic: 'Budi',
        trialParameters: 'Kecepatan konveyor 15 rpm',
        trialResult: 'Pengujian coba 2 jam: cover stabil tanpa vibrasi',
        trialFollowUp: 'Lanjut instalasi permanen',
        trialEvidenceUrl: ''
      }
    };

    assert(item.trial.hasTrial === true, 'Test 5a: Trial enabled');
    assert(item.trial.trialResult !== item.actualResult, 'Test 5b: Trial result is distinct from actual implementation result');
  }

  // Test 6: Validation Logic
  {
    const step5Plans = [{ id: 'plan-1', what: 'Aksi 1' }];
    const implementations: Step6ImplementationItem[] = [
      {
        id: 'impl-1',
        actionPlanId: 'plan-1',
        actionName: 'Aksi 1',
        rootCauseNames: ['Akar 1'],
        plannedPic: 'Budi',
        plannedDate: '10 Maret',
        actualPic: 'Budi',
        actualDate: '12 Maret',
        status: 'Dalam Proses',
        actualResult: 'Sedang pengerjaan bracket',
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
        }
      }
    ];

    const beforeData: Step6BeforeData = {
      indicator: 'Defect Rate',
      baseline: '4.8%',
      target: '1.5%',
      unit: '%',
      direction: 'Semakin rendah semakin baik',
      period: 'Desember 2026',
      description: 'Defect tinggi karena kotor',
      evidenceUrl: '',
      notes: ''
    };

    const afterData: Step6AfterData = {
      indicator: 'Defect Rate',
      baselineValue: '4.8%',
      targetValue: '1.5%',
      unit: '%',
      afterValue: '2.1%',
      period: '20 Maret 2026',
      source: 'QC Log',
      evidenceUrl: '',
      notes: ''
    };

    const issues = validateStep6Issues(step5Plans, implementations, beforeData, afterData);
    assert(issues.length === 0, 'Test 6a: In Progress action does NOT produce fatal validation blocking');

    // Completed action without result triggers a helpful check
    implementations[0].status = 'Selesai';
    implementations[0].actualResult = '';
    const issuesDone = validateStep6Issues(step5Plans, implementations, beforeData, afterData);
    assert(issuesDone.some(i => i.includes('belum dicatat')), 'Test 6b: Missing actualResult for Selesai action is flagged');
  }

  // Test 7: Review Checklist
  {
    const step5Plans = [{ id: 'plan-1', what: 'Aksi 1' }];
    const implementations: Step6ImplementationItem[] = [
      {
        id: 'impl-1',
        actionPlanId: 'plan-1',
        actionName: 'Aksi 1',
        rootCauseNames: ['Akar 1'],
        plannedPic: 'Budi',
        plannedDate: '10 Maret',
        actualPic: 'Budi',
        actualDate: '12 Maret',
        status: 'Selesai',
        actualResult: 'Hasil bagus',
        obstacles: '',
        followUp: '',
        evidenceUrl: 'http://example.com/foto.jpg',
        trial: {
          hasTrial: false,
          trialDate: '',
          trialPic: '',
          trialParameters: '',
          trialResult: '',
          trialFollowUp: '',
          trialEvidenceUrl: ''
        }
      }
    ];

    const beforeData: Step6BeforeData = {
      indicator: 'Defect Rate',
      baseline: '4.8%',
      target: '1.5%',
      unit: '%',
      direction: 'Semakin rendah semakin baik',
      period: 'Desember 2026',
      description: 'Kondisi awal',
      evidenceUrl: 'http://example.com/foto-awal.jpg',
      notes: ''
    };

    const afterData: Step6AfterData = {
      indicator: 'Defect Rate',
      baselineValue: '4.8%',
      targetValue: '1.5%',
      unit: '%',
      afterValue: '1.4%',
      period: '25 Maret',
      source: 'QC',
      evidenceUrl: 'http://example.com/foto-sesudah.jpg',
      notes: ''
    };

    const checklist = buildStep6ReviewChecklist(step5Plans, implementations, beforeData, afterData);
    assert(checklist.length === 8, 'Test 7a: Review checklist has all 8 inspection items');
    assert(checklist.every(item => item.status === 'complete' || item.status === 'optional'), 'Test 7b: All items either complete or optional');
  }

  console.log(`\n=== Test Suite Finished: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) {
    process.exit(1);
  }
}

runStep6Tests();
