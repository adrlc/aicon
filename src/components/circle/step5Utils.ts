// src/components/circle/step5Utils.ts
// Pure business logic and data consistency helpers for Step 5 — Rencana Penanggulangan

export interface Step4RootCauseSummary {
  id: string;
  rootCause: string;
  sourceActual?: string;
  whyChain?: string;
  verificationEvidence?: string;
  verification?: string;
  status: string;
}

export interface EvaluationAspect {
  id: string;
  rootCauseId?: string;
  name: string;
  isCustom: boolean;
  definition: string;
  direction: string;
  score1Guide: string;
  score10Guide: string;
  intermediateGuide?: string;
  unit?: string;
}

export interface SolutionAlternativeItem {
  id: string;
  rootCauseId: string;
  rootCauseName: string;
  name: string;
  description: string;
  pros?: string;
  cons?: string;
  scores: Record<string, number | null>;
  score?: string;
  scoresJson?: string;
}

export interface RootCauseSolutionDecision {
  rootCauseId: string;
  selectedSolutionId: string | null;
  selectionReason: string;
  nonHighestCategory?: string;
  nonHighestReason?: string;
}

export interface ImprovementActionPlanItem {
  id: string;
  rootCauseIds: string[];
  rootCauseNames: string[];
  solutionId?: string;
  solutionName?: string;
  what: string;
  why: string;
  where: string;
  when: string;
  who: string;
  how: string;
  howMuch: string;
}

export interface RootCauseHandlingStatus {
  status:
    | 'no_alt'
    | 'insufficient_alt'
    | 'scoring_pending'
    | 'no_selection'
    | 'justification_pending'
    | 'no_plan'
    | 'complete';
  label: string;
  color: 'rose' | 'amber' | 'blue' | 'emerald';
}

export interface AlternativeDeletionResult {
  updatedAlternatives: SolutionAlternativeItem[];
  updatedDecisions: Record<string, RootCauseSolutionDecision>;
  updatedActionPlans: ImprovementActionPlanItem[];
  decisionsModified: boolean;
  plansModified: boolean;
}

// Standard Recommended Evaluation Aspects
export const STANDARD_ASPECTS: EvaluationAspect[] = [
  {
    id: 'aspect-cost',
    name: 'Biaya',
    isCustom: false,
    definition: 'Besaran investasi finansial, pengadaan alat/komponen, dan biaya operasional yang dibutuhkan.',
    direction: 'Skor lebih tinggi berarti kondisi lebih baik (10 = sangat murah, 1 = sangat mahal)',
    score1Guide: 'Sangat mahal (> Rp 50 Juta atau membutuhkan pengadaan mesin impor)',
    score10Guide: 'Sangat murah / tanpa biaya tambahan (< Rp 500 Ribu atau pemanfaatan fasilitas internal)',
    intermediateGuide: 'Skor 8–9: Murah (< Rp 2 Jt); Skor 5–7: Sedang (Rp 2–15 Jt); Skor 2–4: Cukup mahal (Rp 15–50 Jt)',
    unit: 'Rupiah (Rp)'
  },
  {
    id: 'aspect-ease',
    name: 'Kemudahan implementasi',
    isCustom: false,
    definition: 'Tingkat kerumitan teknis, ketersediaan keahlian teknisi internal, dan kemudahan penerapan di lapangan.',
    direction: 'Skor lebih tinggi berarti kondisi lebih baik (10 = sangat mudah, 1 = sangat sulit)',
    score1Guide: 'Sangat sulit, membutuhkan keahlian spesialis luar negeri atau rekayasa ulang total sistem',
    score10Guide: 'Sangat mudah, dapat dikerjakan tim circle mandiri tanpa modifikasi besar',
    intermediateGuide: 'Skor 8–9: Mudah (modifikasi minor); Skor 5–7: Sedang (bantuan maintenance); Skor 2–4: Sulit (vendor luar)',
    unit: 'Tingkat keahlian'
  },
  {
    id: 'aspect-time',
    name: 'Waktu implementasi',
    isCustom: false,
    definition: 'Durasi waktu yang dibutuhkan dari persiapan hingga solusi selesai diuji.',
    direction: 'Skor lebih tinggi berarti kondisi lebih baik (10 = sangat cepat, 1 = sangat lama)',
    score1Guide: 'Sangat lama (> 2 bulan pelaksanaan)',
    score10Guide: 'Sangat cepat (< 3 hari kerja pelaksanaan)',
    intermediateGuide: 'Skor 8–9: Cepat (3–7 hari kerja); Skor 5–7: Sedang (1–3 minggu); Skor 2–4: Agak lama (3–8 minggu)',
    unit: 'Hari / Minggu'
  },
  {
    id: 'aspect-impact',
    name: 'Dampak terhadap masalah',
    isCustom: false,
    definition: 'Efektivitas solusi dalam meniadakan akar masalah dan memulihkan kondisi proses secara permanen.',
    direction: 'Skor lebih tinggi berarti kondisi lebih baik (10 = dampak sangat besar, 1 = dampak sangat kecil)',
    score1Guide: 'Dampak sangat kecil (< 10% reduksi masalah atau solusi hanya bersifat sementara)',
    score10Guide: 'Dampak sangat besar (menghilangkan akar masalah 100% dan mencegah rekurensi secara poka-yoke)',
    intermediateGuide: 'Skor 8–9: Dampak tinggi (80–95%); Skor 5–7: Dampak sedang (50–79%); Skor 2–4: Dampak rendah (10–49%)',
    unit: '% Efektivitas'
  },
  {
    id: 'aspect-risk',
    name: 'Risiko implementasi',
    isCustom: false,
    definition: 'Potensi dampak negatif terhadap keselamatan kerja (K3), kualitas produk, atau downtime mesin.',
    direction: 'Skor lebih tinggi berarti kondisi lebih baik (10 = risiko sangat rendah, 1 = risiko sangat tinggi)',
    score1Guide: 'Risiko sangat tinggi (dapat memicu kecelakaan K3 berat atau kerusakan proses fatal)',
    score10Guide: 'Risiko sangat rendah / nihil, aman bagi pekerja, mesin, dan produk',
    intermediateGuide: 'Skor 8–9: Risiko minimal terkelola; Skor 5–7: Risiko sedang dengan SOP mitigasi; Skor 2–4: Risiko signifikan',
    unit: 'Tingkat risiko'
  }
];

/**
 * Calculates arithmetic average score across active aspects for an alternative.
 * Returns null if any active aspect has null/undefined/non-finite score.
 */
export const computeAverageScore = (
  alt: SolutionAlternativeItem,
  activeAspects: EvaluationAspect[]
): number | null => {
  const scores = activeAspects.map(a => alt.scores?.[a.id]);
  if (scores.some(s => s === null || s === undefined || !Number.isFinite(s))) {
    return null;
  }
  const validScores = scores.filter(s => s !== null && s !== undefined) as number[];
  if (validScores.length === 0) return null;
  const sum = validScores.reduce((acc, curr) => acc + curr, 0);
  return sum / validScores.length;
};

/**
 * Finds the ID of the alternative with the highest average score for a list of alternatives.
 * Returns null if no alternatives or if scoring is incomplete.
 */
export const findHighestScoringAlternativeId = (
  rcAlternatives: SolutionAlternativeItem[],
  aspects: EvaluationAspect[]
): string | null => {
  if (rcAlternatives.length === 0) return null;
  let highestScore = -1;
  let highestId: string | null = null;
  let allFilled = true;

  rcAlternatives.forEach(alt => {
    const avg = computeAverageScore(alt, aspects);
    if (avg === null) {
      allFilled = false;
    } else if (avg > highestScore) {
      highestScore = avg;
      highestId = alt.id;
    }
  });

  return allFilled ? highestId : null;
};

/**
 * Determines whether a selected solution for a root cause has a score strictly lower than the highest score.
 * If multiple alternatives tie for the highest score, selecting any tied alternative returns false.
 */
export const isAlternativeNonHighest = (
  rcId: string,
  selectedSolutionId: string | null,
  alternatives: SolutionAlternativeItem[],
  aspects: EvaluationAspect[]
): boolean => {
  if (!selectedSolutionId) return false;
  const rcAlts = alternatives.filter(a => a.rootCauseId === rcId);
  if (rcAlts.length === 0) return false;

  const avgs = rcAlts.map(a => ({ id: a.id, avg: computeAverageScore(a, aspects) }));
  if (avgs.some(item => item.avg === null)) return false;

  const maxScore = Math.max(...avgs.map(item => item.avg as number));
  const selectedItem = avgs.find(item => item.id === selectedSolutionId);
  if (!selectedItem || selectedItem.avg === null) return false;

  return selectedItem.avg < maxScore - 0.0001;
};

/**
 * Computes root-cause handling status in Step 5 according to QCC methodology rules.
 */
export const getRootCauseHandlingStatus = (
  rcId: string,
  alternatives: SolutionAlternativeItem[],
  decisions: Record<string, RootCauseSolutionDecision>,
  actionPlans: ImprovementActionPlanItem[],
  aspects: EvaluationAspect[]
): RootCauseHandlingStatus => {
  const alts = alternatives.filter(a => a.rootCauseId === rcId);
  const decision = decisions[rcId];
  const plans = actionPlans.filter(p => p.rootCauseIds.includes(rcId));

  if (alts.length === 0) {
    return { status: 'no_alt', label: 'Belum Ada Alternatif', color: 'rose' };
  }
  if (alts.length < 2) {
    return { status: 'insufficient_alt', label: `${alts.length} Alternatif (Min 2)`, color: 'amber' };
  }
  const hasUnfilledScore = alts.some(alt => computeAverageScore(alt, aspects) === null);
  if (hasUnfilledScore) {
    return { status: 'scoring_pending', label: 'Skor Belum Lengkap', color: 'amber' };
  }
  if (!decision?.selectedSolutionId || !decision?.selectionReason?.trim()) {
    return { status: 'no_selection', label: 'Solusi Belum Dipilih', color: 'blue' };
  }
  if (isAlternativeNonHighest(rcId, decision.selectedSolutionId, alternatives, aspects)) {
    if (!decision.nonHighestCategory?.trim() || !decision.nonHighestReason?.trim()) {
      return { status: 'justification_pending', label: 'Justifikasi Skor Belum Lengkap', color: 'amber' };
    }
  }
  if (plans.length === 0) {
    return { status: 'no_plan', label: 'Belum Ada 5W2H', color: 'amber' };
  }
  return { status: 'complete', label: 'Lengkap', color: 'emerald' };
};

/**
 * Pure state transformation helper for deleting an alternative.
 * - Removes alternative from the alternatives list.
 * - Resets selectedSolutionId to null in decisions if it was the selected solution.
 * - Clears stale solutionId/solutionName in action plans without deleting the action plan or breaking rootCauseIds.
 * - Leaves unrelated decisions and action plans completely untouched.
 */
export const applyAlternativeDeletion = (
  altId: string,
  alternatives: SolutionAlternativeItem[],
  decisions: Record<string, RootCauseSolutionDecision>,
  actionPlans: ImprovementActionPlanItem[]
): AlternativeDeletionResult => {
  const updatedAlternatives = alternatives.filter(a => a.id !== altId);

  let decisionsModified = false;
  const updatedDecisions: Record<string, RootCauseSolutionDecision> = { ...decisions };
  Object.entries(updatedDecisions).forEach(([rcId, d]) => {
    if (d.selectedSolutionId === altId) {
      decisionsModified = true;
      updatedDecisions[rcId] = {
        ...d,
        selectedSolutionId: null,
        selectionReason: '',
        nonHighestCategory: '',
        nonHighestReason: ''
      };
    }
  });

  let plansModified = false;
  const updatedActionPlans = actionPlans.map(plan => {
    if (plan.solutionId === altId) {
      plansModified = true;
      return {
        ...plan,
        solutionId: '',
        solutionName: ''
      };
    }
    return plan;
  });

  return {
    updatedAlternatives,
    updatedDecisions,
    updatedActionPlans,
    decisionsModified,
    plansModified
  };
};

/**
 * Generates validation issues list for Step 5 used by RisalahTab.
 */
export const validateStep5Issues = (
  rootCauses: Array<{ id?: string; rootCause?: string; [key: string]: any }>,
  alternatives: any[],
  decisions: any[] | Record<string, any>,
  actionPlans: any[],
  aspects: EvaluationAspect[] = STANDARD_ASPECTS
): string[] => {
  const issues: string[] = [];

  if (rootCauses.length === 0) {
    issues.push('Belum ada akar masalah dari Step 4 yang masuk ke cakupan perbaikan Step 5.');
    return issues;
  }

  const decisionList: any[] = Array.isArray(decisions)
    ? decisions
    : Object.values(decisions || {});

  const getAltAvg = (alt: any): number | null => {
    if (alt.score && Number.isFinite(Number(alt.score))) {
      return Number(alt.score);
    }
    if (alt.scoresJson) {
      try {
        const s = JSON.parse(alt.scoresJson);
        const vals = Object.values(s).filter(v => v !== null && v !== undefined && Number.isFinite(Number(v))) as number[];
        if (vals.length > 0) return vals.reduce((a, b) => a + b, 0) / vals.length;
      } catch {
        // ignore
      }
    }
    if (alt.scores && typeof alt.scores === 'object') {
      const vals = Object.values(alt.scores).filter(v => v !== null && v !== undefined && Number.isFinite(Number(v))) as number[];
      if (vals.length > 0) return vals.reduce((a, b) => a + b, 0) / vals.length;
    }
    return null;
  };

  rootCauses.forEach(root => {
    const rootName = (root.rootCause ?? '').trim().toLowerCase();
    const rootId = root.id;
    const matchedAlts = alternatives.filter(
      alt => (alt.rootCauseId && alt.rootCauseId === rootId) ||
             ((alt.rootCause ?? alt.rootCauseName ?? '').trim().toLowerCase() === rootName)
    );
    if (matchedAlts.length < 2) {
      issues.push(`Akar masalah “${root.rootCause}” wajib memiliki minimal dua alternatif solusi (saat ini: ${matchedAlts.length}).`);
    }

    const decision = decisionList.find(
      d => (d.rootCauseId && d.rootCauseId === rootId) ||
           ((d.rootCauseName ?? '').trim().toLowerCase() === rootName)
    );
    if (!decision?.selectedSolutionId) {
      issues.push(`Akar masalah “${root.rootCause}” belum memiliki solusi terpilih.`);
    } else {
      if (!(decision.selectionReason ?? '').trim()) {
        issues.push(`Alasan pemilihan solusi untuk “${root.rootCause}” wajib dicatat.`);
      }

      const scoredAlts = matchedAlts.map(alt => ({
        id: alt.id,
        name: alt.name || alt.alternative || '',
        avg: getAltAvg(alt)
      }));

      const allScored = scoredAlts.length >= 2 && scoredAlts.every(a => a.avg !== null);
      if (allScored) {
        const maxAvg = Math.max(...scoredAlts.map(a => a.avg as number));
        const selectedAlt = scoredAlts.find(a => a.id === decision.selectedSolutionId);
        if (selectedAlt && selectedAlt.avg !== null && selectedAlt.avg < maxAvg - 0.0001) {
          if (!(decision.nonHighestCategory ?? '').trim()) {
            issues.push(`Solusi terpilih untuk “${root.rootCause}” bukan skor tertinggi; kategori pertimbangan wajib dipilih.`);
          }
          if (!(decision.nonHighestReason ?? '').trim()) {
            issues.push(`Solusi terpilih untuk “${root.rootCause}” bukan skor tertinggi; uraian pertimbangan khusus wajib diisi.`);
          }
        }
      }
    }

    const matchedPlans = actionPlans.filter(
      p => (Array.isArray(p.rootCauseIds) && p.rootCauseIds.includes(rootId)) ||
           (p.rootCauseId === rootId) ||
           ((p.rootCause ?? '').trim().toLowerCase() === rootName)
    );
    if (matchedPlans.length === 0) {
      issues.push(`Akar masalah “${root.rootCause}” wajib memiliki minimal satu rencana tindakan perbaikan (5W2H) terkait.`);
    }
  });

  if (alternatives.some(row => (row.score ?? '').toString().trim() && (!Number.isFinite(Number(row.score)) || Number(row.score) < 1 || Number(row.score) > 10))) {
    issues.push('Skor alternatif solusi harus berada pada rentang 1–10.');
  }

  actionPlans.forEach((p, idx) => {
    const missingFields: string[] = [];
    if (!(p.what ?? '').trim()) missingFields.push('What');
    if (!(p.why ?? '').trim()) missingFields.push('Why');
    if (!(p.where ?? '').trim()) missingFields.push('Where');
    if (!(p.when ?? '').trim()) missingFields.push('When');
    if (!(p.who ?? '').trim()) missingFields.push('Who');
    if (!(p.how ?? '').trim()) missingFields.push('How');
    if (!(p.howMuch ?? '').trim()) missingFields.push('How much');
    if (missingFields.length > 0) {
      issues.push(`Rencana tindakan #${idx + 1} (${p.what || 'Tanpa judul'}) belum melengkapi: ${missingFields.join(', ')}.`);
    }
  });

  return issues;
};
