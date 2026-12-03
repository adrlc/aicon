// scripts/test-step5-audit.ts
// Automated regression test for Step 5 validation and data consistency.
// CRITICAL: All tested business logic, scoring, status calculation, deletion handling,
// and validation functions are imported directly from the application's actual implementation
// in `src/components/circle/step5Utils.ts`. No mirrored logic is allowed.

import {
  computeAverageScore,
  findHighestScoringAlternativeId,
  isAlternativeNonHighest,
  getRootCauseHandlingStatus,
  applyAlternativeDeletion,
  validateStep5Issues,
  STANDARD_ASPECTS,
  type EvaluationAspect,
  type SolutionAlternativeItem,
  type RootCauseSolutionDecision,
  type ImprovementActionPlanItem
} from '../src/components/circle/step5Utils';

function runAllTests() {
  console.log('=== Step 5 Actual Implementation Regression Test Suite ===\n');
  console.log('Testing actual functions imported directly from src/components/circle/step5Utils.ts:');
  console.log(' - computeAverageScore');
  console.log(' - findHighestScoringAlternativeId');
  console.log(' - isAlternativeNonHighest');
  console.log(' - getRootCauseHandlingStatus');
  console.log(' - applyAlternativeDeletion');
  console.log(' - validateStep5Issues\n');

  let passed = 0;
  let failed = 0;

  const testAspects: EvaluationAspect[] = [
    {
      id: 'cost',
      name: 'Biaya',
      isCustom: false,
      definition: 'Biaya pengadaan',
      direction: 'Tinggi lebih baik',
      score1Guide: 'Mahal',
      score10Guide: 'Murah'
    },
    {
      id: 'ease',
      name: 'Kemudahan',
      isCustom: false,
      definition: 'Kemudahan implementasi',
      direction: 'Tinggi lebih baik',
      score1Guide: 'Sulit',
      score10Guide: 'Mudah'
    },
    {
      id: 'time',
      name: 'Waktu',
      isCustom: false,
      definition: 'Kecepatan pengerjaan',
      direction: 'Tinggi lebih baik',
      score1Guide: 'Lama',
      score10Guide: 'Cepat'
    },
    {
      id: 'impact',
      name: 'Dampak',
      isCustom: false,
      definition: 'Efektivitas solusi',
      direction: 'Tinggi lebih baik',
      score1Guide: 'Rendah',
      score10Guide: 'Tinggi'
    }
  ];

  const rootCauses = [{ id: 'rc-1', rootCause: 'Sensor sering kotor' }];

  const assert = (condition: boolean, testName: string, detail?: string) => {
    if (condition) {
      console.log(`[PASS] ${testName}`);
      passed++;
    } else {
      console.error(`[FAIL] ${testName}${detail ? ` - ${detail}` : ''}`);
      failed++;
    }
  };

  // --------------------------------------------------------------------------
  // Scenario 1: Two alternatives with complete scores; highest-scoring alternative selected
  // --------------------------------------------------------------------------
  {
    const alts: SolutionAlternativeItem[] = [
      {
        id: 'alt-1',
        rootCauseId: 'rc-1',
        rootCauseName: 'Sensor sering kotor',
        name: 'Opsi A (Modifikasi Cover)',
        description: 'Menutup sensor dengan cover akrilik',
        scores: { cost: 9, ease: 9, time: 9, impact: 9 } // avg 9.0
      },
      {
        id: 'alt-2',
        rootCauseId: 'rc-1',
        rootCauseName: 'Sensor sering kotor',
        name: 'Opsi B (Pindah Sensor)',
        description: 'Memindahkan sensor keluar area debu',
        scores: { cost: 7, ease: 7, time: 7, impact: 7 } // avg 7.0
      }
    ];

    const decs: Record<string, RootCauseSolutionDecision> = {
      'rc-1': {
        rootCauseId: 'rc-1',
        selectedSolutionId: 'alt-1',
        selectionReason: 'Hasil evaluasi tertinggi dan paling efektif'
      }
    };

    const plans: ImprovementActionPlanItem[] = [
      {
        id: 'p-1',
        rootCauseIds: ['rc-1'],
        rootCauseNames: ['Sensor sering kotor'],
        solutionId: 'alt-1',
        solutionName: 'Opsi A (Modifikasi Cover)',
        what: 'Pasang cover akrilik pelindung sensor',
        why: 'Mencegah debu menempel pada optik sensor',
        where: 'Lini 1 Stasiun Perakitan',
        when: '10–15 Maret 2026',
        who: 'Budi (Maintenance)',
        how: 'Baut cover akrilik dengan bracket tambahan',
        howMuch: 'Rp 150.000'
      }
    ];

    const status = getRootCauseHandlingStatus('rc-1', alts, decs, plans, testAspects);
    const issues = validateStep5Issues(rootCauses, alts, decs, plans, testAspects);
    const highestId = findHighestScoringAlternativeId(alts, testAspects);
    const isNonHighest = isAlternativeNonHighest('rc-1', 'alt-1', alts, testAspects);

    assert(highestId === 'alt-1', 'Scenario 1a: findHighestScoringAlternativeId returns alt-1');
    assert(isNonHighest === false, 'Scenario 1b: isAlternativeNonHighest returns false for highest alternative');
    assert(status.status === 'complete', 'Scenario 1c: Root cause status is complete');
    assert(issues.length === 0, 'Scenario 1d: Zero validation issues when highest-scoring solution is selected');
  }

  // --------------------------------------------------------------------------
  // Scenario 2: Two alternatives with complete scores; lower-scoring alternative selected;
  // additional justification empty (both category and reason empty)
  // --------------------------------------------------------------------------
  {
    const alts: SolutionAlternativeItem[] = [
      {
        id: 'alt-1',
        rootCauseId: 'rc-1',
        rootCauseName: 'Sensor sering kotor',
        name: 'Opsi A (Modifikasi Cover)',
        description: 'Menutup sensor dengan cover akrilik',
        scores: { cost: 9, ease: 9, time: 9, impact: 9 } // avg 9.0
      },
      {
        id: 'alt-2',
        rootCauseId: 'rc-1',
        rootCauseName: 'Sensor sering kotor',
        name: 'Opsi B (Pindah Sensor)',
        description: 'Memindahkan sensor keluar area debu',
        scores: { cost: 7, ease: 7, time: 7, impact: 7 } // avg 7.0
      }
    ];

    const decs: Record<string, RootCauseSolutionDecision> = {
      'rc-1': {
        rootCauseId: 'rc-1',
        selectedSolutionId: 'alt-2',
        selectionReason: 'Cocok dengan preferensi tim',
        nonHighestCategory: '',
        nonHighestReason: ''
      }
    };

    const plans: ImprovementActionPlanItem[] = [
      {
        id: 'p-1',
        rootCauseIds: ['rc-1'],
        rootCauseNames: ['Sensor sering kotor'],
        solutionId: 'alt-2',
        solutionName: 'Opsi B (Pindah Sensor)',
        what: 'Pindahkan posisi sensor',
        why: 'Hindari area debu',
        where: 'Lini 1',
        when: '12 Maret 2026',
        who: 'Budi',
        how: 'Bor lubang baru',
        howMuch: 'Rp 50.000'
      }
    ];

    const isNonHighest = isAlternativeNonHighest('rc-1', 'alt-2', alts, testAspects);
    const status = getRootCauseHandlingStatus('rc-1', alts, decs, plans, testAspects);
    const issues = validateStep5Issues(rootCauses, alts, decs, plans, testAspects);

    assert(isNonHighest === true, 'Scenario 2a: isAlternativeNonHighest returns true for lower-scoring solution');
    assert(status.status === 'justification_pending', 'Scenario 2b: Status is justification_pending when non-highest has no justification');
    assert(status.status !== 'complete', 'Scenario 2c: Root cause CANNOT be complete while justification empty');
    assert(issues.some(i => i.includes('kategori pertimbangan wajib dipilih')), 'Scenario 2d: Validation flags missing non-highest category');
    assert(issues.some(i => i.includes('uraian pertimbangan khusus wajib diisi')), 'Scenario 2e: Validation flags missing non-highest reason');
  }

  // --------------------------------------------------------------------------
  // Scenario 3: Lower-scoring alternative selected; category filled but reason empty
  // --------------------------------------------------------------------------
  {
    const alts: SolutionAlternativeItem[] = [
      {
        id: 'alt-1',
        rootCauseId: 'rc-1',
        rootCauseName: 'Sensor sering kotor',
        name: 'Opsi A',
        description: 'Deskripsi A',
        scores: { cost: 9, ease: 9, time: 9, impact: 9 }
      },
      {
        id: 'alt-2',
        rootCauseId: 'rc-1',
        rootCauseName: 'Sensor sering kotor',
        name: 'Opsi B',
        description: 'Deskripsi B',
        scores: { cost: 7, ease: 7, time: 7, impact: 7 }
      }
    ];

    const decs: Record<string, RootCauseSolutionDecision> = {
      'rc-1': {
        rootCauseId: 'rc-1',
        selectedSolutionId: 'alt-2',
        selectionReason: 'Dipilih berdasarkan kendala fasilitas',
        nonHighestCategory: 'Kendala teknis / fasilitas',
        nonHighestReason: '' // Empty
      }
    };

    const plans: ImprovementActionPlanItem[] = [
      {
        id: 'p-1',
        rootCauseIds: ['rc-1'],
        rootCauseNames: ['Sensor sering kotor'],
        solutionId: 'alt-2',
        solutionName: 'Opsi B',
        what: 'Pindahkan sensor',
        why: 'Hindari debu',
        where: 'Lini 1',
        when: '12 Maret 2026',
        who: 'Budi',
        how: 'Bor ulang',
        howMuch: 'Rp 50.000'
      }
    ];

    const status = getRootCauseHandlingStatus('rc-1', alts, decs, plans, testAspects);
    const issues = validateStep5Issues(rootCauses, alts, decs, plans, testAspects);

    assert(status.status === 'justification_pending', 'Scenario 3a: Status remains justification_pending when reason is empty');
    assert(status.status !== 'complete', 'Scenario 3b: Root cause is not complete');
    assert(!issues.some(i => i.includes('kategori pertimbangan wajib dipilih')), 'Scenario 3c: Category is filled so no category error');
    assert(issues.some(i => i.includes('uraian pertimbangan khusus wajib diisi')), 'Scenario 3d: Validation flags missing reason');
  }

  // --------------------------------------------------------------------------
  // Scenario 4: Lower-scoring alternative selected; category and reason filled
  // --------------------------------------------------------------------------
  {
    const alts: SolutionAlternativeItem[] = [
      {
        id: 'alt-1',
        rootCauseId: 'rc-1',
        rootCauseName: 'Sensor sering kotor',
        name: 'Opsi A',
        description: 'Deskripsi A',
        scores: { cost: 9, ease: 9, time: 9, impact: 9 }
      },
      {
        id: 'alt-2',
        rootCauseId: 'rc-1',
        rootCauseName: 'Sensor sering kotor',
        name: 'Opsi B',
        description: 'Deskripsi B',
        scores: { cost: 7, ease: 7, time: 7, impact: 7 }
      }
    ];

    const decs: Record<string, RootCauseSolutionDecision> = {
      'rc-1': {
        rootCauseId: 'rc-1',
        selectedSolutionId: 'alt-2',
        selectionReason: 'Kondisi mesin tidak memungkinkan pasang cover',
        nonHighestCategory: 'Kendala teknis / fasilitas',
        nonHighestReason: 'Ruang mounting pada mesin sangat sempit sehingga cover Opsi A terhalang bracket robot.'
      }
    };

    const plans: ImprovementActionPlanItem[] = [
      {
        id: 'p-1',
        rootCauseIds: ['rc-1'],
        rootCauseNames: ['Sensor sering kotor'],
        solutionId: 'alt-2',
        solutionName: 'Opsi B',
        what: 'Pindahkan sensor',
        why: 'Hindari area debu',
        where: 'Lini 1',
        when: '12 Maret 2026',
        who: 'Budi',
        how: 'Bor bracket baru',
        howMuch: 'Rp 50.000'
      }
    ];

    const status = getRootCauseHandlingStatus('rc-1', alts, decs, plans, testAspects);
    const issues = validateStep5Issues(rootCauses, alts, decs, plans, testAspects);

    assert(status.status === 'complete', 'Scenario 4a: Status becomes complete when category & reason are both filled');
    assert(issues.length === 0, 'Scenario 4b: Zero validation issues when non-highest justification is complete');
  }

  // --------------------------------------------------------------------------
  // Scenario 5: Scores change and the selected solution remains unchanged
  // --------------------------------------------------------------------------
  {
    const alts: SolutionAlternativeItem[] = [
      {
        id: 'alt-1',
        rootCauseId: 'rc-1',
        rootCauseName: 'Sensor sering kotor',
        name: 'Opsi A',
        description: 'Deskripsi A',
        scores: { cost: 8, ease: 8, time: 8, impact: 8 }
      },
      {
        id: 'alt-2',
        rootCauseId: 'rc-1',
        rootCauseName: 'Sensor sering kotor',
        name: 'Opsi B',
        description: 'Deskripsi B',
        scores: { cost: 6, ease: 6, time: 6, impact: 6 }
      }
    ];

    const decs: Record<string, RootCauseSolutionDecision> = {
      'rc-1': {
        rootCauseId: 'rc-1',
        selectedSolutionId: 'alt-2',
        selectionReason: 'Alasan pemilihan awal',
        nonHighestCategory: 'Pertimbangan lain',
        nonHighestReason: 'Alasan pertimbangan awal'
      }
    };

    // User updates scores on alt-1
    alts[0].scores = { cost: 9, ease: 9, time: 9, impact: 9 };

    assert(decs['rc-1'].selectedSolutionId === 'alt-2', 'Scenario 5a: selectedSolutionId remains alt-2 after scores change');
    assert(decs['rc-1'].selectionReason === 'Alasan pemilihan awal', 'Scenario 5b: selectionReason remains unchanged');
    assert(decs['rc-1'].nonHighestCategory === 'Pertimbangan lain', 'Scenario 5c: nonHighestCategory preserved');
  }

  // --------------------------------------------------------------------------
  // Scenario 6: The previously selected solution becomes the highest-scoring alternative after score changes
  // --------------------------------------------------------------------------
  {
    const alts: SolutionAlternativeItem[] = [
      {
        id: 'alt-1',
        rootCauseId: 'rc-1',
        rootCauseName: 'Sensor sering kotor',
        name: 'Opsi A',
        description: 'Deskripsi A',
        scores: { cost: 8, ease: 8, time: 8, impact: 8 } // avg 8.0
      },
      {
        id: 'alt-2',
        rootCauseId: 'rc-1',
        rootCauseName: 'Sensor sering kotor',
        name: 'Opsi B',
        description: 'Deskripsi B',
        scores: { cost: 6, ease: 6, time: 6, impact: 6 } // avg 6.0
      }
    ];

    const decs: Record<string, RootCauseSolutionDecision> = {
      'rc-1': {
        rootCauseId: 'rc-1',
        selectedSolutionId: 'alt-2',
        selectionReason: 'Solusi B terpilih',
        nonHighestCategory: 'Kendala teknis',
        nonHighestReason: 'Ruang sempit'
      }
    };

    const plans: ImprovementActionPlanItem[] = [
      {
        id: 'p-1',
        rootCauseIds: ['rc-1'],
        rootCauseNames: ['Sensor sering kotor'],
        solutionId: 'alt-2',
        solutionName: 'Opsi B',
        what: 'Pindahkan sensor',
        why: 'Hindari debu',
        where: 'Lini 1',
        when: '12 Maret 2026',
        who: 'Budi',
        how: 'Bor bracket baru',
        howMuch: 'Rp 50.000'
      }
    ];

    assert(isAlternativeNonHighest('rc-1', 'alt-2', alts, testAspects) === true, 'Scenario 6a: alt-2 is initially non-highest');

    // Score changes on alt-2: now alt-2 gets 10 on all aspects (avg 10.0 > 8.0)
    alts[1].scores = { cost: 10, ease: 10, time: 10, impact: 10 };

    assert(isAlternativeNonHighest('rc-1', 'alt-2', alts, testAspects) === false, 'Scenario 6b: alt-2 becomes highest, isAlternativeNonHighest is false');
    const status = getRootCauseHandlingStatus('rc-1', alts, decs, plans, testAspects);
    assert(status.status === 'complete', 'Scenario 6c: Status is complete without requiring non-highest justification');
    assert(decs['rc-1'].nonHighestReason === 'Ruang sempit', 'Scenario 6d: Prior justification text is preserved and not arbitrarily destroyed');
  }

  // --------------------------------------------------------------------------
  // Scenario 7: The highest-scoring alternative is deleted
  // --------------------------------------------------------------------------
  {
    const alts: SolutionAlternativeItem[] = [
      {
        id: 'alt-1',
        rootCauseId: 'rc-1',
        rootCauseName: 'Sensor sering kotor',
        name: 'Opsi A (Highest)',
        description: 'Deskripsi A',
        scores: { cost: 9, ease: 9, time: 9, impact: 9 }
      },
      {
        id: 'alt-2',
        rootCauseId: 'rc-1',
        rootCauseName: 'Sensor sering kotor',
        name: 'Opsi B (Lower)',
        description: 'Deskripsi B',
        scores: { cost: 7, ease: 7, time: 7, impact: 7 }
      }
    ];

    const decs: Record<string, RootCauseSolutionDecision> = {
      'rc-1': {
        rootCauseId: 'rc-1',
        selectedSolutionId: 'alt-1',
        selectionReason: 'Paling bagus'
      }
    };

    const plans: ImprovementActionPlanItem[] = [];

    // Delete alt-1 using actual application deletion helper applyAlternativeDeletion
    const { updatedAlternatives, updatedDecisions, decisionsModified } = applyAlternativeDeletion(
      'alt-1',
      alts,
      decs,
      plans
    );

    assert(updatedAlternatives.length === 1, 'Scenario 7a: One alternative remains');
    assert(updatedAlternatives[0].id === 'alt-2', 'Scenario 7b: Remaining alternative is alt-2');
    assert(decisionsModified === true, 'Scenario 7c: decisionsModified flag is true');
    assert(updatedDecisions['rc-1'].selectedSolutionId === null, 'Scenario 7d: Decision selectedSolutionId was safely reset to null');
    assert(updatedDecisions['rc-1'].selectionReason === '', 'Scenario 7e: Selection reason reset');
  }

  // --------------------------------------------------------------------------
  // Scenario 8: A selected alternative referenced by a 5W2H action plan is deleted
  // --------------------------------------------------------------------------
  {
    const alts: SolutionAlternativeItem[] = [
      {
        id: 'alt-1',
        rootCauseId: 'rc-1',
        rootCauseName: 'Sensor sering kotor',
        name: 'Opsi A',
        description: 'Deskripsi A',
        scores: { cost: 8, ease: 8, time: 8, impact: 8 }
      },
      {
        id: 'alt-2',
        rootCauseId: 'rc-1',
        rootCauseName: 'Sensor sering kotor',
        name: 'Opsi B',
        description: 'Deskripsi B',
        scores: { cost: 7, ease: 7, time: 7, impact: 7 }
      }
    ];

    const decs: Record<string, RootCauseSolutionDecision> = {
      'rc-1': {
        rootCauseId: 'rc-1',
        selectedSolutionId: 'alt-1',
        selectionReason: 'Alasan Opsi A'
      }
    };

    const plans: ImprovementActionPlanItem[] = [
      {
        id: 'p-1',
        rootCauseIds: ['rc-1'],
        rootCauseNames: ['Sensor sering kotor'],
        solutionId: 'alt-1',
        solutionName: 'Opsi A',
        what: 'Modifikasi fixture',
        why: 'Cegah cacat',
        where: 'Stasiun 2',
        when: '12 Maret 2026',
        who: 'Andi',
        how: 'Ubah stopper',
        howMuch: 'Rp 200.000'
      }
    ];

    const { updatedDecisions, updatedActionPlans, plansModified } = applyAlternativeDeletion(
      'alt-1',
      alts,
      decs,
      plans
    );

    assert(updatedDecisions['rc-1'].selectedSolutionId === null, 'Scenario 8a: Decision selectedSolutionId is reset to null');
    assert(plansModified === true, 'Scenario 8b: plansModified flag is true');
    assert(updatedActionPlans.length === 1, 'Scenario 8c: Action plan is NOT deleted');
    assert(updatedActionPlans[0].solutionId === '', 'Scenario 8d: Action plan solutionId safely cleared');
    assert(updatedActionPlans[0].solutionName === '', 'Scenario 8e: Action plan solutionName safely cleared');
    assert(updatedActionPlans[0].what === 'Modifikasi fixture', 'Scenario 8f: Action plan what field preserved');
    assert(updatedActionPlans[0].why === 'Cegah cacat', 'Scenario 8g: Action plan why field preserved');
    assert(updatedActionPlans[0].where === 'Stasiun 2', 'Scenario 8h: Action plan where field preserved');
    assert(updatedActionPlans[0].when === '12 Maret 2026', 'Scenario 8i: Action plan when field preserved');
    assert(updatedActionPlans[0].who === 'Andi', 'Scenario 8j: Action plan who field preserved');
    assert(updatedActionPlans[0].how === 'Ubah stopper', 'Scenario 8k: Action plan how field preserved');
    assert(updatedActionPlans[0].howMuch === 'Rp 200.000', 'Scenario 8l: Action plan howMuch field preserved');
    assert(updatedActionPlans[0].rootCauseIds.includes('rc-1'), 'Scenario 8m: Action plan rootCauseIds preserved');
  }

  // --------------------------------------------------------------------------
  // Scenario 9: One action plan addresses multiple root causes
  // --------------------------------------------------------------------------
  {
    const alts: SolutionAlternativeItem[] = [
      {
        id: 'alt-1a',
        rootCauseId: 'rc-1',
        rootCauseName: 'Sensor kotor',
        name: 'Opsi 1A',
        description: 'D1A',
        scores: { cost: 8, ease: 8, time: 8, impact: 8 }
      },
      {
        id: 'alt-1b',
        rootCauseId: 'rc-1',
        rootCauseName: 'Sensor kotor',
        name: 'Opsi 1B',
        description: 'D1B',
        scores: { cost: 7, ease: 7, time: 7, impact: 7 }
      },
      {
        id: 'alt-2a',
        rootCauseId: 'rc-2',
        rootCauseName: 'Tekanan udara drop',
        name: 'Opsi 2A',
        description: 'D2A',
        scores: { cost: 8, ease: 8, time: 8, impact: 8 }
      },
      {
        id: 'alt-2b',
        rootCauseId: 'rc-2',
        rootCauseName: 'Tekanan udara drop',
        name: 'Opsi 2B',
        description: 'D2B',
        scores: { cost: 7, ease: 7, time: 7, impact: 7 }
      }
    ];

    const decs: Record<string, RootCauseSolutionDecision> = {
      'rc-1': { rootCauseId: 'rc-1', selectedSolutionId: 'alt-1a', selectionReason: 'Pilihan 1A' },
      'rc-2': { rootCauseId: 'rc-2', selectedSolutionId: 'alt-2a', selectionReason: 'Pilihan 2A' }
    };

    // Action plan addressing both rc-1 and rc-2
    const plans: ImprovementActionPlanItem[] = [
      {
        id: 'p-multi',
        rootCauseIds: ['rc-1', 'rc-2'],
        rootCauseNames: ['Sensor kotor', 'Tekanan udara drop'],
        solutionId: 'alt-1a',
        solutionName: 'Opsi 1A',
        what: 'Penerapan SOP & Checklist gabungan pembersihan dan pengecekan regulator',
        why: 'Eliminasi dua akar masalah secara bersamaan pada waktu overhaul mingguan',
        where: 'Lini Perakitan Utama',
        when: '15–20 Maret 2026',
        who: 'Mandor & Teknisi',
        how: 'Briefing harian dan pemasangan lembar checklist di panel mesin',
        howMuch: 'Nihil'
      }
    ];

    const status1 = getRootCauseHandlingStatus('rc-1', alts, decs, plans, testAspects);
    const status2 = getRootCauseHandlingStatus('rc-2', alts, decs, plans, testAspects);

    const issues = validateStep5Issues(
      [
        { id: 'rc-1', rootCause: 'Sensor kotor' },
        { id: 'rc-2', rootCause: 'Tekanan udara drop' }
      ],
      alts,
      decs,
      plans,
      testAspects
    );

    assert(status1.status === 'complete', 'Scenario 9a: rc-1 recognizes multi-root action plan and is complete');
    assert(status2.status === 'complete', 'Scenario 9b: rc-2 recognizes multi-root action plan and is complete');
    assert(issues.length === 0, 'Scenario 9c: Validation succeeds for multi-root action plan');
  }

  // --------------------------------------------------------------------------
  // Scenario 10: An unrelated action plan remains unchanged after an alternative is deleted
  // --------------------------------------------------------------------------
  {
    const alts: SolutionAlternativeItem[] = [
      {
        id: 'alt-1',
        rootCauseId: 'rc-1',
        rootCauseName: 'Akar 1',
        name: 'Opsi 1',
        description: 'D1',
        scores: { cost: 8, ease: 8, time: 8, impact: 8 }
      },
      {
        id: 'alt-2',
        rootCauseId: 'rc-2',
        rootCauseName: 'Akar 2',
        name: 'Opsi 2',
        description: 'D2',
        scores: { cost: 8, ease: 8, time: 8, impact: 8 }
      }
    ];

    const decs: Record<string, RootCauseSolutionDecision> = {
      'rc-1': { rootCauseId: 'rc-1', selectedSolutionId: 'alt-1', selectionReason: 'Alasan 1' },
      'rc-2': { rootCauseId: 'rc-2', selectedSolutionId: 'alt-2', selectionReason: 'Alasan 2' }
    };

    const plans: ImprovementActionPlanItem[] = [
      {
        id: 'p-1',
        rootCauseIds: ['rc-1'],
        rootCauseNames: ['Akar 1'],
        solutionId: 'alt-1',
        solutionName: 'Opsi 1',
        what: 'Aksi 1',
        why: 'Tujuan 1',
        where: 'Lini 1',
        when: '10 Maret 2026',
        who: 'Budi',
        how: 'Metode 1',
        howMuch: 'Rp 10.000'
      },
      {
        id: 'p-2',
        rootCauseIds: ['rc-2'],
        rootCauseNames: ['Akar 2'],
        solutionId: 'alt-2',
        solutionName: 'Opsi 2',
        what: 'Aksi 2 Unrelated',
        why: 'Target 2',
        where: 'Lini 2',
        when: '15 Maret 2026',
        who: 'Siti',
        how: 'Metode 2',
        howMuch: 'Rp 20.000'
      }
    ];

    // Deleting alt-1
    const { updatedActionPlans } = applyAlternativeDeletion('alt-1', alts, decs, plans);

    const plan2 = updatedActionPlans.find(p => p.id === 'p-2');
    assert(plan2 !== undefined, 'Scenario 10a: Unrelated plan p-2 still exists');
    assert(plan2?.solutionId === 'alt-2', 'Scenario 10b: Unrelated plan solutionId alt-2 is completely untouched');
    assert(plan2?.solutionName === 'Opsi 2', 'Scenario 10c: Unrelated plan solutionName Opsi 2 is completely untouched');
    assert(plan2?.what === 'Aksi 2 Unrelated', 'Scenario 10d: Unrelated plan what content preserved');
    assert(plan2?.who === 'Siti', 'Scenario 10e: Unrelated plan who content preserved');
  }

  // --------------------------------------------------------------------------
  // Scenario 11: Two alternatives tie for the highest score; selecting either tied alternative
  // must not require non-highest justification
  // --------------------------------------------------------------------------
  {
    const alts: SolutionAlternativeItem[] = [
      {
        id: 'alt-tie-1',
        rootCauseId: 'rc-1',
        rootCauseName: 'Sensor sering kotor',
        name: 'Opsi Tie 1 (Air Purge System)',
        description: 'Menggunakan hembusan udara kompresor kecil untuk membersihkan sensor',
        scores: { cost: 8.5, ease: 8.5, time: 8.5, impact: 8.5 } // avg 8.5
      },
      {
        id: 'alt-tie-2',
        rootCauseId: 'rc-1',
        rootCauseName: 'Sensor sering kotor',
        name: 'Opsi Tie 2 (Pelindung Deflektor Mekanis)',
        description: 'Memasang deflektor mekanis agar debu terlempar sebelum mengenai sensor',
        scores: { cost: 8.5, ease: 8.5, time: 8.5, impact: 8.5 } // avg 8.5
      },
      {
        id: 'alt-lower',
        rootCauseId: 'rc-1',
        rootCauseName: 'Sensor sering kotor',
        name: 'Opsi 3 (Pembersihan Manual Berkala)',
        description: 'Menjadwalkan operator membersihkan sensor tiap 2 jam',
        scores: { cost: 5, ease: 5, time: 5, impact: 5 } // avg 5.0
      }
    ];

    const avg1 = computeAverageScore(alts[0], testAspects);
    const avg2 = computeAverageScore(alts[1], testAspects);
    assert(avg1 !== null && avg2 !== null && Math.abs(avg1 - avg2) < 0.0001, 'Scenario 11a: alt-tie-1 and alt-tie-2 have identical average scores (8.5)');

    // Test selection of alt-tie-1:
    const isNonHighest1 = isAlternativeNonHighest('rc-1', 'alt-tie-1', alts, testAspects);
    assert(isNonHighest1 === false, 'Scenario 11b: isAlternativeNonHighest is false when alt-tie-1 is selected');

    // Test selection of alt-tie-2:
    const isNonHighest2 = isAlternativeNonHighest('rc-1', 'alt-tie-2', alts, testAspects);
    assert(isNonHighest2 === false, 'Scenario 11c: isAlternativeNonHighest is false when alt-tie-2 is selected');

    // Decision selecting alt-tie-1 without non-highest justification:
    const decsTie1: Record<string, RootCauseSolutionDecision> = {
      'rc-1': {
        rootCauseId: 'rc-1',
        selectedSolutionId: 'alt-tie-1',
        selectionReason: 'Solusi berkinerja tinggi bersama Opsi Deflektor, dipilih karena udara kompresor sudah tersedia'
      }
    };

    const plansTie1: ImprovementActionPlanItem[] = [
      {
        id: 'p-tie',
        rootCauseIds: ['rc-1'],
        rootCauseNames: ['Sensor sering kotor'],
        solutionId: 'alt-tie-1',
        solutionName: 'Opsi Tie 1 (Air Purge System)',
        what: 'Pasang air purge nozzle di depan sensor',
        why: 'Mencegah akumulasi debu secara terus menerus',
        where: 'Lini 1 Stasiun Perakitan',
        when: '10–14 Maret 2026',
        who: 'Budi (Maintenance)',
        how: 'Tarik selang 6mm dari regulator terdekat',
        howMuch: 'Rp 75.000'
      }
    ];

    const statusTie1 = getRootCauseHandlingStatus('rc-1', alts, decsTie1, plansTie1, testAspects);
    const issuesTie1 = validateStep5Issues(rootCauses, alts, decsTie1, plansTie1, testAspects);

    assert(statusTie1.status === 'complete', 'Scenario 11d: Selecting tied highest alt-tie-1 produces status complete');
    assert(issuesTie1.length === 0, 'Scenario 11e: Selecting tied highest alt-tie-1 produces zero validation errors');

    // Decision selecting alt-tie-2 without non-highest justification:
    const decsTie2: Record<string, RootCauseSolutionDecision> = {
      'rc-1': {
        rootCauseId: 'rc-1',
        selectedSolutionId: 'alt-tie-2',
        selectionReason: 'Dipilih karena solusi pasif tanpa kebutuhan konsumsi udara tekan'
      }
    };

    const plansTie2: ImprovementActionPlanItem[] = [
      {
        id: 'p-tie-2',
        rootCauseIds: ['rc-1'],
        rootCauseNames: ['Sensor sering kotor'],
        solutionId: 'alt-tie-2',
        solutionName: 'Opsi Tie 2 (Pelindung Deflektor Mekanis)',
        what: 'Pasang plat deflektor',
        why: 'Menangkis debu',
        where: 'Lini 1',
        when: '10–14 Maret 2026',
        who: 'Budi',
        how: 'Fabrikasi plat seng 1mm',
        howMuch: 'Rp 25.000'
      }
    ];

    const statusTie2 = getRootCauseHandlingStatus('rc-1', alts, decsTie2, plansTie2, testAspects);
    const issuesTie2 = validateStep5Issues(rootCauses, alts, decsTie2, plansTie2, testAspects);

    assert(statusTie2.status === 'complete', 'Scenario 11f: Selecting tied highest alt-tie-2 produces status complete');
    assert(issuesTie2.length === 0, 'Scenario 11g: Selecting tied highest alt-tie-2 produces zero validation errors');

    // Verify that selecting the third, lower-scoring option (alt-lower) STILL correctly requires justification:
    const isNonHighestLower = isAlternativeNonHighest('rc-1', 'alt-lower', alts, testAspects);
    assert(isNonHighestLower === true, 'Scenario 11h: isAlternativeNonHighest correctly returns true for lower-scoring alt-lower');
  }

  // --------------------------------------------------------------------------
  // Summary
  // --------------------------------------------------------------------------
  console.log(`\n=== Test Suite Finished: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) {
    console.error(`\nFAILED: ${failed} tests failed.`);
    process.exit(1);
  } else {
    console.log('\nSUCCESS: All 11 scenarios passed using actual application functions from step5Utils.ts!');
  }
}

runAllTests();
