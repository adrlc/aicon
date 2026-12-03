// src/services/finalReviewEngine.ts
// Comprehensive Final Review Engine for AICON QCC Risalah Digital (Steps 1–8).
// Always evaluates the single-source-of-truth active version (never a stale approvedVersionId).

import {
  FinalReviewFinding,
  FinalReviewReport,
  FindingSeverity,
  RisalahDomainSnapshot,
  RisalahRawPayload,
  RisalahWorkflowState
} from '../types/risalahDomain';
import { normalizeRisalahToDomain } from './risalahDomainAdapter';
import {
  getActiveOrApprovedVersion,
  verifyVersionSnapshotIntegrity
} from './risalahWorkflowEngine';
import { validateStep5Issues } from '../components/circle/step5Utils';

export interface RunFinalReviewInput {
  workflowState?: RisalahWorkflowState | null;
  rawPayload?: RisalahRawPayload | null;
}

function makeFinding(
  params: Omit<FinalReviewFinding, 'id' | 'blocksApproval'> & { blocksApproval?: boolean }
): FinalReviewFinding {
  const blocksApproval =
    params.blocksApproval !== undefined
      ? params.blocksApproval
      : params.severity === 'Critical' || params.severity === 'Required';
  return {
    id: `${params.code}:${params.step}:${params.entityId ?? 'global'}`,
    blocksApproval,
    ...params
  };
}

function parseNumeric(val: string | undefined): number | null {
  if (!val) return null;
  const cleaned = val.replace(/[^\d.,-]/g, '').replace(',', '.');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

/**
 * Runs a full cross-step Final Review across Steps 1–8, foreign key integrity,
 * Step 5 -> Step 6 execution traceability, Step 3 -> Step 6 -> Step 7 metric consistency,
 * and Step 7 -> Step 8 standardization/monitoring/next plan continuity.
 */
export function runFinalReview(input: RunFinalReviewInput): FinalReviewReport {
  const findings: FinalReviewFinding[] = [];
  let evaluatedVersionId: string | null = null;
  let evaluatedVersionNumber: number | null = null;
  let workflowStatus: FinalReviewReport['workflowStatus'] = 'UNVERSIONED_DRAFT';
  let usedStaleApprovedVersion = false;
  let snapshot: RisalahDomainSnapshot;

  if (input.workflowState) {
    const wf = input.workflowState;
    workflowStatus = wf.status;
    const activeVersion = getActiveOrApprovedVersion(wf);
    evaluatedVersionId = activeVersion.versionId;
    evaluatedVersionNumber = activeVersion.versionNumber;

    // Guard check: verify stale approved version was NOT selected during PERLU_REAPPROVAL
    if (
      wf.status === 'PERLU_REAPPROVAL' &&
      wf.historicalApprovedVersionIds.includes(activeVersion.versionId)
    ) {
      usedStaleApprovedVersion = true;
      findings.push(
        makeFinding({
          code: 'WORKFLOW_STALE_APPROVED_VERSION',
          severity: 'Critical',
          step: 0,
          entityType: 'RisalahVersion',
          entityId: activeVersion.versionId,
          title: 'Versi approval lama terpilih saat status PERLU_REAPPROVAL',
          message: 'Final Review tidak boleh mengevaluasi versi approval historis saat dokumen memerlukan re-approval.',
          actionHint: 'Pastikan evaluasi menggunakan versi draft/pengajuan terbaru.'
        })
      );
    }

    if (!verifyVersionSnapshotIntegrity(activeVersion)) {
      findings.push(
        makeFinding({
          code: 'WORKFLOW_SNAPSHOT_INTEGRITY_FAILED',
          severity: 'Critical',
          step: 0,
          entityType: 'RisalahVersion',
          entityId: activeVersion.versionId,
          title: 'Integritas snapshot versi tidak valid',
          message: `Hash payload versi v${activeVersion.versionNumber} (${activeVersion.versionId}) tidak cocok dengan hash saat dikunci.`,
          actionHint: 'Buat versi baru dari data yang valid dan ajukan ulang.'
        })
      );
    }

    if (wf.status === 'PERLU_REAPPROVAL') {
      findings.push(
        makeFinding({
          code: 'WORKFLOW_REAPPROVAL_REQUIRED',
          severity: 'Warning',
          step: 0,
          entityType: 'RisalahWorkflow',
          entityId: activeVersion.versionId,
          title: 'Perubahan pasca-approval memerlukan pengajuan ulang',
          message: `Versi v${activeVersion.versionNumber} mengubah dokumen yang sebelumnya telah disetujui. Approval lama tidak lagi aktif hingga proses submit, review Fasilitator, dan approval Department Head diselesaikan kembali.`,
          actionHint: 'Ajukan versi terbaru untuk review Fasilitator dan re-approval Department Head.',
          blocksApproval: false
        })
      );
    }

    // Open dependency impact warnings
    const openDeps = wf.dependencies.filter(d => d.status === 'OPEN');
    if (openDeps.length > 0) {
      findings.push(
        makeFinding({
          code: 'DEPENDENCY_OPEN_IMPACTS',
          severity: 'Warning',
          step: 0,
          entityType: 'DependencyImpact',
          title: `${openDeps.length} dampak perubahan antar-step belum ditinjau`,
          message: `Terdapat ${openDeps.length} keterkaitan antar-entitas yang terdampak oleh perubahan upstream dan belum diselesaikan dengan bukti peninjauan.`,
          actionHint: 'Tinjau daftar Dampak Perubahan dan selesaikan setiap item dengan catatan verifikasi.',
          blocksApproval: false
        })
      );
    }

    snapshot = normalizeRisalahToDomain(activeVersion.rawPayload);
  } else {
    snapshot = normalizeRisalahToDomain(
      input.rawPayload ?? { draftValues: {}, structuredTables: {} }
    );
  }

  // -------------------------------------------------------------------------
  // 0. Domain Data Integrity Checks (Foreign Keys & Duplicate IDs)
  // -------------------------------------------------------------------------
  for (const issue of snapshot.integrityIssues) {
    findings.push(
      makeFinding({
        code: issue.code,
        severity: issue.severity,
        step: issue.step,
        entityType: issue.entityType,
        entityId: issue.entityId,
        title:
          issue.code === 'DUPLICATE_ENTITY_ID'
            ? `Duplikasi ID entitas di Step ${issue.step}`
            : `Referensi relasi terputus di Step ${issue.step}`,
        message: issue.message,
        actionHint: 'Perbaiki referensi data terkait agar keterlacakan antar-step konsisten.'
      })
    );
  }

  for (const legacy of snapshot.legacyUnresolved) {
    findings.push(
      makeFinding({
        code: 'LEGACY_UNRESOLVED_REFERENCE',
        severity: 'Warning',
        step: legacy.step,
        entityType: legacy.entityType,
        entityId: legacy.entityId,
        title: `Data legacy tanpa ID stabil di Step ${legacy.step}`,
        message: `${legacy.reason} (${legacy.rawSummary || legacy.entityId})`,
        actionHint: 'Simpan ulang atau perbarui baris terkait agar memiliki ID stabil.',
        blocksApproval: false
      })
    );
  }

  // -------------------------------------------------------------------------
  // 1. Step 1 — Menentukan Tema
  // -------------------------------------------------------------------------
  if (snapshot.step1.kpis.length === 0) {
    findings.push(
      makeFinding({
        code: 'STEP1_KPI_MISSING',
        severity: 'Required',
        step: 1,
        title: 'Data KPI Step 1 belum diisi',
        message: 'Minimal satu indikator KPI beserta target dan aktual diperlukan pada Step 1.',
        actionHint: 'Lengkapi daftar KPI pada Step 1.'
      })
    );
  } else {
    const focusKpis = snapshot.step1.kpis.filter(k => k.isFocus);
    if (focusKpis.length !== 1) {
      findings.push(
        makeFinding({
          code: 'STEP1_KPI_FOCUS_INVALID',
          severity: 'Required',
          step: 1,
          title: 'KPI fokus utama belum tepat satu',
          message: `Saat ini terdapat ${focusKpis.length} KPI fokus. Harus dipilih tepat satu KPI fokus utama.`,
          actionHint: 'Tandai tepat satu KPI sebagai fokus di Step 1.'
        })
      );
    }
  }

  if (snapshot.step1.pareto.length === 0) {
    findings.push(
      makeFinding({
        code: 'STEP1_PARETO_MISSING',
        severity: 'Required',
        step: 1,
        title: 'Data analisis Pareto Step 1 belum diisi',
        message: 'Data Pareto masalah diperlukan untuk mendukung penentuan tema QCC.',
        actionHint: 'Isi kategori dan nilai Pareto pada Step 1.'
      })
    );
  }

  if (!snapshot.step1.theme) {
    findings.push(
      makeFinding({
        code: 'STEP1_THEME_MISSING',
        severity: 'Required',
        step: 1,
        title: 'Kesimpulan masalah / Tema Step 1 belum diisi',
        message: 'Tema atau kesimpulan masalah Step 1 masih kosong.',
        actionHint: 'Rumuskan kesimpulan masalah berdasarkan hasil KPI dan Pareto di Step 1.'
      })
    );
  }

  // -------------------------------------------------------------------------
  // 2. Step 2 — Analisa Kondisi yang Ada
  // -------------------------------------------------------------------------
  if (snapshot.step2.processFlowCount === 0) {
    findings.push(
      makeFinding({
        code: 'STEP2_PROCESS_FLOW_MISSING',
        severity: 'Required',
        step: 2,
        title: 'Alur proses Step 2 belum diisi',
        message: 'Belum ada tahapan alur proses yang dipetakan di Step 2.',
        actionHint: 'Tambahkan urutan proses terkait tema pada Step 2.'
      })
    );
  }

  const influentialObs = snapshot.step2.observations.filter(o => o.influential);
  if (snapshot.step2.observations.length === 0) {
    findings.push(
      makeFinding({
        code: 'STEP2_OBSERVATIONS_MISSING',
        severity: 'Required',
        step: 2,
        title: 'Observasi kondisi aktual (4M+1E) belum diisi',
        message: 'Belum ada data observasi kondisi aktual di Step 2.',
        actionHint: 'Catat observasi 4M+1E dan tandai kondisi yang berpengaruh.'
      })
    );
  } else if (influentialObs.length === 0) {
    findings.push(
      makeFinding({
        code: 'STEP2_NO_INFLUENTIAL_OBS',
        severity: 'Warning',
        step: 2,
        title: 'Belum ada observasi yang ditandai berpengaruh',
        message: 'Tidak ada observasi Step 2 dengan status Berpengaruh = Ya untuk ditelusuri ke Step 4.',
        actionHint: 'Tinjau kembali observasi Step 2 dan tandai kondisi aktual yang berpengaruh.',
        blocksApproval: false
      })
    );
  }

  // -------------------------------------------------------------------------
  // 3. Step 3 — Menetapkan Target
  // -------------------------------------------------------------------------
  if (!snapshot.step3.mainIndicator) {
    findings.push(
      makeFinding({
        code: 'STEP3_TARGET_MISSING',
        severity: 'Required',
        step: 3,
        title: 'Target utama Step 3 belum ditetapkan',
        message: 'Indikator utama, baseline, dan target sasaran Step 3 belum diisi.',
        actionHint: 'Lengkapi indikator utama, baseline, target, satuan, arah KPI, dan periode di Step 3.'
      })
    );
  } else {
    const main = snapshot.step3.mainIndicator;
    const missingFields: string[] = [];
    if (!main.name) missingFields.push('Indikator utama');
    if (!main.baseline) missingFields.push('Baseline');
    if (!main.target) missingFields.push('Nilai target');
    if (!main.unit) missingFields.push('Satuan');
    if (!main.direction) missingFields.push('Arah KPI');
    if (!main.period) missingFields.push('Periode target');

    if (missingFields.length > 0) {
      findings.push(
        makeFinding({
          code: 'STEP3_TARGET_INCOMPLETE',
          severity: 'Required',
          step: 3,
          entityType: 'Step3Indicator',
          entityId: main.id,
          title: 'Definisi target utama Step 3 belum lengkap',
          message: `Field target utama berikut belum diisi: ${missingFields.join(', ')}.`,
          actionHint: 'Lengkapi seluruh atribut wajib target utama di Step 3.'
        })
      );
    }
  }

  // -------------------------------------------------------------------------
  // 4. Step 4 — Analisa Sebab Akibat
  // -------------------------------------------------------------------------
  if (snapshot.step4.rootCauses.length === 0) {
    findings.push(
      makeFinding({
        code: 'STEP4_ROOT_CAUSES_MISSING',
        severity: 'Required',
        step: 4,
        title: 'Akar masalah Step 4 belum teridentifikasi',
        message: 'Belum ada akar masalah yang tercatat pada Step 4 untuk ditangani di Step 5.',
        actionHint: 'Lengkapi analisa Why-Why dan daftarkan akar masalah terverifikasi di Step 4.'
      })
    );
  } else {
    const needsReviewRoots = snapshot.step4.rootCauses.filter(r => r.needsReview);
    if (needsReviewRoots.length > 0) {
      findings.push(
        makeFinding({
          code: 'STEP4_ROOT_CAUSE_NEEDS_REVIEW',
          severity: 'Warning',
          step: 4,
          title: `${needsReviewRoots.length} akar masalah Step 4 perlu ditinjau ulang`,
          message: 'Terdapat akar masalah yang ditandai needsReview akibat perubahan jalur Why Analysis.',
          actionHint: 'Verifikasi ulang akar masalah yang ditandai di Step 4.',
          blocksApproval: false
        })
      );
    }
    const provenWithoutEvidence = snapshot.step4.rootCauses.filter(
      r => r.status === 'Didukung bukti' && !r.verificationEvidence
    );
    if (provenWithoutEvidence.length > 0) {
      findings.push(
        makeFinding({
          code: 'STEP4_EVIDENCE_MISSING',
          severity: 'Required',
          step: 4,
          title: 'Akar masalah berstatus Didukung bukti belum mencantumkan bukti',
          message: `${provenWithoutEvidence.length} akar masalah berstatus "Didukung bukti" belum memiliki catatan bukti verifikasi.`,
          actionHint: 'Tambahkan uraian bukti verifikasi pengujian lapangan di Step 4.'
        })
      );
    }
  }

  // -------------------------------------------------------------------------
  // 5. Step 5 — Rencana Penanggulangan (Cross-step Step 4 -> Step 5)
  // -------------------------------------------------------------------------
  const rawRoots = snapshot.rawPayload.structuredTables[4]?.rootCauses ?? [];
  const rawAlts = snapshot.rawPayload.structuredTables[5]?.solutionAlternatives ?? [];
  const rawEvals = snapshot.rawPayload.structuredTables[5]?.evaluations ?? [];
  const rawPlans = snapshot.rawPayload.structuredTables[5]?.actionPlan ?? [];

  if (snapshot.step4.rootCauses.length > 0) {
    const step5Issues = validateStep5Issues(
      rawRoots.filter(r => (r?.rootCause ?? '').trim()),
      rawAlts,
      rawEvals,
      rawPlans
    );
    step5Issues.forEach((msg, idx) => {
      findings.push(
        makeFinding({
          code: `STEP5_VALIDATION_${idx + 1}`,
          severity: 'Required',
          step: 5,
          entityId: `s5-${idx + 1}`,
          title: 'Kelengkapan rencana penanggulangan Step 5',
          message: msg,
          actionHint: 'Periksa cakupan akar masalah, alternatif solusi, alasan pemilihan, dan 5W2H di Step 5.'
        })
      );
    });
  }

  // Ensure Step 5 action plans are explicitly linked to selected solutions & root causes
  for (const plan of snapshot.step5.actionPlans) {
    if (plan.rootCauseIds.length === 0 && plan.rootCauseNames.length === 0) {
      findings.push(
        makeFinding({
          code: 'STEP5_ACTION_MISSING_ROOT_CAUSE',
          severity: 'Required',
          step: 5,
          entityType: 'Step5ActionPlan',
          entityId: plan.id,
          title: 'Tindakan Step 5 belum ditautkan ke akar masalah',
          message: `Tindakan "${plan.what || plan.id}" belum merujuk akar masalah Step 4.`,
          actionHint: 'Tautkan tindakan 5W2H ke akar masalah dan solusi terpilih di Step 5.'
        })
      );
    }
    if (snapshot.step5.alternatives.length > 0 && plan.selectedSolutionIds.length === 0) {
      findings.push(
        makeFinding({
          code: 'STEP5_ACTION_MISSING_SOLUTION_LINK',
          severity: 'Warning',
          step: 5,
          entityType: 'Step5ActionPlan',
          entityId: plan.id,
          title: 'Tindakan Step 5 belum memiliki tautan ID solusi terpilih',
          message: `Tindakan "${plan.what || plan.id}" belum memiliki referensi ID ke alternatif solusi terpilih.`,
          actionHint: 'Pastikan tindakan dibuat dari solusi terpilih di Step 5.',
          blocksApproval: false
        })
      );
    }
  }

  // -------------------------------------------------------------------------
  // 6. Step 6 — Pelaksanaan Perbaikan (Step 5 -> Step 6 & Step 3 -> Step 6)
  // -------------------------------------------------------------------------
  const persistedExecs = snapshot.step6.executions;
  const execByActionPlanId = new Map(
    persistedExecs.filter(e => e.actionPlanId).map(e => [e.actionPlanId, e])
  );

  // CRITICAL: Catch Step 5 actions that have NO persisted Step 6 execution record (even when Step 6 is completely empty!)
  if (snapshot.step5.actionPlans.length > 0) {
    if (!snapshot.step6.hasPersistedExecutions) {
      findings.push(
        makeFinding({
          code: 'STEP6_EXECUTIONS_EMPTY',
          severity: 'Critical',
          step: 6,
          entityType: 'Step6Execution',
          title: 'Data pelaksanaan Step 6 masih kosong',
          message: `Step 5 memiliki ${snapshot.step5.actionPlans.length} rencana tindakan, namun belum ada catatan pelaksanaan Step 6 yang tersimpan.`,
          actionHint: 'Buka Step 6 dan dokumentasikan status serta realisasi setiap tindakan dari Step 5.'
        })
      );
    } else {
      const missingPlans = snapshot.step5.actionPlans.filter(p => !execByActionPlanId.has(p.id));
      for (const missing of missingPlans) {
        findings.push(
          makeFinding({
            code: 'STEP6_MISSING_ACTION_EXECUTION',
            severity: 'Critical',
            step: 6,
            entityType: 'Step5ActionPlan',
            entityId: missing.id,
            title: 'Tindakan Step 5 belum memiliki catatan pelaksanaan di Step 6',
            message: `Tindakan "${missing.what || missing.id}" dari Step 5 belum tercatat pelaksanaannya pada Step 6.`,
            actionHint: 'Sinkronkan dan catat status pelaksanaan tindakan tersebut di Step 6.'
          })
        );
      }
    }
  }

  // Validate each persisted Step 6 execution item
  for (const exec of persistedExecs) {
    const label = exec.actionName || exec.id;

    if (exec.isOrphaned) {
      findings.push(
        makeFinding({
          code: 'STEP6_ORPHANED_EXECUTION',
          severity: 'Critical',
          step: 6,
          entityType: 'Step6Execution',
          entityId: exec.id,
          title: 'Catatan Step 6 kehilangan referensi tindakan Step 5',
          message: `Pelaksanaan "${label}" merujuk actionPlanId "${exec.actionPlanId || '-'}" yang sudah tidak ada di Step 5. Data tetap dipertahankan agar tidak hilang.`,
          actionHint: 'Tinjau dan rekonsiliasi catatan pelaksanaan ini terhadap rencana tindakan Step 5 terbaru.'
        })
      );
    }

    if (exec.needsReview && !exec.isOrphaned) {
      findings.push(
        makeFinding({
          code: 'STEP6_EXECUTION_NEEDS_REVIEW',
          severity: 'Warning',
          step: 6,
          entityType: 'Step6Execution',
          entityId: exec.id,
          title: 'Catatan pelaksanaan Step 6 perlu ditinjau ulang',
          message: `Pelaksanaan "${label}" ditandai perlu ditinjau (${exec.reviewReason || 'perubahan pada Step 5'}).`,
          actionHint: 'Buka Tab C Step 6, verifikasi kesesuaian data aktual, lalu tandai sudah ditinjau.',
          blocksApproval: false
        })
      );
    }

    // Done/Selesai requires actual realization data (actualDate AND actualResult)
    if (exec.status === 'Selesai') {
      const missingRealization: string[] = [];
      if (!exec.actualDate) missingRealization.push('tanggal aktual');
      if (!exec.actualResult) missingRealization.push('hasil pelaksanaan aktual');
      if (missingRealization.length > 0) {
        findings.push(
          makeFinding({
            code: 'STEP6_DONE_MISSING_REALIZATION',
            severity: 'Required',
            step: 6,
            entityType: 'Step6Execution',
            entityId: exec.id,
            title: 'Tindakan Selesai belum lengkap data realisasinya',
            message: `Tindakan "${label}" berstatus Selesai, namun belum melengkapi ${missingRealization.join(' dan ')}. Status Selesai tidak cukup tanpa data realisasi aktual.`,
            actionHint: 'Isi tanggal aktual dan hasil pelaksanaan aktual pada Step 6.'
          })
        );
      }

      if (!exec.evidenceUrl) {
        findings.push(
          makeFinding({
            code: 'STEP6_DONE_NO_EVIDENCE',
            severity: 'Recommended',
            step: 6,
            entityType: 'Step6Execution',
            entityId: exec.id,
            title: 'Tindakan Selesai belum menautkan bukti pendukung',
            message: `Tindakan "${label}" sudah berstatus Selesai, namun referensi bukti foto/dokumen belum diisi.`,
            actionHint: 'Tambahkan referensi bukti pelaksanaan bila tersedia.',
            blocksApproval: false
          })
        );
      }
    }

    // In Progress / Terhambat: allowed to submit per business rule -> Warning only (non-blocking)
    if (exec.status === 'Dalam Proses') {
      findings.push(
        makeFinding({
          code: 'STEP6_ACTION_IN_PROGRESS',
          severity: 'Warning',
          step: 6,
          entityType: 'Step6Execution',
          entityId: exec.id,
          title: 'Tindakan masih dalam proses pelaksanaan',
          message: `Tindakan "${label}" masih berstatus Dalam Proses. Pengajuan tetap diperbolehkan sesuai aturan Step 6, namun pastikan progres dipantau hingga selesai.`,
          blocksApproval: false
        })
      );
    }

    if (exec.status === 'Terhambat') {
      if (!exec.obstacles && !exec.followUp) {
        findings.push(
          makeFinding({
            code: 'STEP6_BLOCKED_NO_EXPLANATION',
            severity: 'Warning',
            step: 6,
            entityType: 'Step6Execution',
            entityId: exec.id,
            title: 'Tindakan Terhambat belum mencatat kendala/tindak lanjut',
            message: `Tindakan "${label}" berstatus Terhambat tetapi kendala dan tindak lanjutnya belum diisi.`,
            actionHint: 'Jelaskan kendala lapangan dan rencana tindak lanjut pada Step 6.',
            blocksApproval: false
          })
        );
      }
    }

    // Trial vs Actual Implementation distinction check
    if (exec.trial.hasTrial) {
      if (!exec.trial.trialDate || !exec.trial.trialResult) {
        findings.push(
          makeFinding({
            code: 'STEP6_TRIAL_INCOMPLETE',
            severity: 'Warning',
            step: 6,
            entityType: 'Step6Execution',
            entityId: exec.id,
            title: 'Dokumentasi trial belum lengkap',
            message: `Tindakan "${label}" mengaktifkan trial, namun tanggal atau hasil trial belum lengkap.`,
            actionHint: 'Lengkapi tanggal dan hasil pengujian trial di Step 6.',
            blocksApproval: false
          })
        );
      }
      if (
        exec.trial.trialResult &&
        exec.actualResult &&
        exec.trial.trialResult.toLowerCase() === exec.actualResult.toLowerCase()
      ) {
        findings.push(
          makeFinding({
            code: 'STEP6_TRIAL_EQUALS_ACTUAL',
            severity: 'Warning',
            step: 6,
            entityType: 'Step6Execution',
            entityId: exec.id,
            title: 'Hasil trial identik dengan hasil implementasi aktual',
            message: `Pada tindakan "${label}", hasil trial sama persis dengan hasil implementasi final. Pastikan hasil implementasi aktual dibedakan dari hasil uji coba trial.`,
            blocksApproval: false
          })
        );
      }
    }
  }

  // Step 6 Before / After Measurements & Step 3 Indicator Link
  if (!snapshot.step6.beforeMeasurement) {
    findings.push(
      makeFinding({
        code: 'STEP6_BEFORE_MISSING',
        severity: 'Required',
        step: 6,
        title: 'Data kondisi Sebelum (Before) Step 6 belum tersedia',
        message: 'Kondisi baseline sebelum perbaikan belum terdokumentasi di Step 6.',
        actionHint: 'Pastikan baseline Step 3 terisi dan lengkapi uraian kondisi awal di Tab A Step 6.'
      })
    );
  } else if (!snapshot.step6.beforeMeasurement.hasValidIndicatorRef && snapshot.step3.indicators.length > 0) {
    findings.push(
      makeFinding({
        code: 'STEP6_BEFORE_INDICATOR_INVALID',
        severity: 'Critical',
        step: 6,
        entityType: 'Step6Measurement',
        entityId: snapshot.step6.beforeMeasurement.id,
        title: 'Pengukuran Before tidak terhubung ke indikator Step 3 yang valid',
        message: `Pengukuran Before merujuk indikator "${snapshot.step6.beforeMeasurement.indicatorId || '-'}" yang tidak cocok dengan daftar indikator Step 3.`,
        actionHint: 'Pilih indikator target dari Step 3 pada Tab A Step 6.'
      })
    );
  }

  if (!snapshot.step6.afterMeasurement || !snapshot.step6.afterMeasurement.value) {
    findings.push(
      makeFinding({
        code: 'STEP6_AFTER_MISSING',
        severity: 'Required',
        step: 6,
        title: 'Pengukuran kondisi Sesudah (After) Step 6 belum dicatat',
        message: 'Nilai realisasi pengukuran sesudah perbaikan belum tersedia untuk dievaluasi di Step 7.',
        actionHint: 'Catat nilai aktual, periode, dan sumber pengukuran pada Tab D Step 6.'
      })
    );
  } else {
    const after = snapshot.step6.afterMeasurement;
    if (!after.hasValidIndicatorRef && snapshot.step3.indicators.length > 0) {
      findings.push(
        makeFinding({
          code: 'STEP6_AFTER_INDICATOR_INVALID',
          severity: 'Critical',
          step: 6,
          entityType: 'Step6Measurement',
          entityId: after.id,
          title: 'Pengukuran After tidak terhubung ke indikator Step 3 yang valid',
          message: `Pengukuran After merujuk indicatorId "${after.indicatorId || '-'}" yang tidak ditemukan pada Step 3.`,
          actionHint: 'Tautkan pengukuran After ke indikator Step 3 yang sesuai.'
        })
      );
    }
    if (!after.period || !after.source) {
      findings.push(
        makeFinding({
          code: 'STEP6_AFTER_METADATA_INCOMPLETE',
          severity: 'Warning',
          step: 6,
          entityType: 'Step6Measurement',
          entityId: after.id,
          title: 'Periode atau sumber pengukuran After belum lengkap',
          message: 'Pengukuran After sebaiknya dilengkapi periode dan sumber data agar dapat diverifikasi di Step 7.',
          blocksApproval: false
        })
      );
    }
    // Verify After value is not copied verbatim from a Trial result
    const trialCollision = persistedExecs.find(
      e => e.trial.hasTrial && e.trial.trialResult && e.trial.trialResult === after.value
    );
    if (trialCollision) {
      findings.push(
        makeFinding({
          code: 'STEP6_AFTER_COPIED_FROM_TRIAL',
          severity: 'Warning',
          step: 6,
          entityType: 'Step6Measurement',
          entityId: after.id,
          title: 'Nilai After sama persis dengan hasil Trial',
          message: `Nilai After (${after.value}) identik dengan hasil trial tindakan "${trialCollision.actionName}". Pastikan pengukuran After berasal dari implementasi aktual.`,
          blocksApproval: false
        })
      );
    }
  }

  // -------------------------------------------------------------------------
  // 7. Step 7 — Evaluasi Hasil (Consistency with Step 3 & Step 6)
  // -------------------------------------------------------------------------
  if (snapshot.step7.targetAchievements.length === 0) {
    findings.push(
      makeFinding({
        code: 'STEP7_TARGET_EVALUATION_MISSING',
        severity: 'Required',
        step: 7,
        title: 'Evaluasi pencapaian target Step 7 belum diisi',
        message: 'Belum ada catatan perbandingan Baseline, Target Step 3, dan Aktual Step 6 pada Step 7.',
        actionHint: 'Lengkapi tabel Pencapaian Target Step 3 pada Step 7.'
      })
    );
  } else {
    // Check numeric consistency between Step 6 After and Step 7 Actual for matching indicator
    const afterMeas = snapshot.step6.afterMeasurement;
    if (afterMeas && afterMeas.value) {
      const afterNum = parseNumeric(afterMeas.value);
      const matchingEval = snapshot.step7.targetAchievements.find(
        e =>
          (e.indicatorId && afterMeas.indicatorId && e.indicatorId === afterMeas.indicatorId) ||
          (e.indicator && afterMeas.indicatorName && e.indicator.toLowerCase() === afterMeas.indicatorName.toLowerCase())
      ) ?? snapshot.step7.targetAchievements[0];

      if (matchingEval && matchingEval.actual) {
        const evalNum = parseNumeric(matchingEval.actual);
        if (afterNum !== null && evalNum !== null && Math.abs(afterNum - evalNum) > 0.0001) {
          findings.push(
            makeFinding({
              code: 'STEP7_ACTUAL_MISMATCH_STEP6',
              severity: 'Required',
              step: 7,
              entityType: 'Step7TargetAchievement',
              entityId: matchingEval.id,
              title: 'Nilai aktual Step 7 berbeda dari realisasi After Step 6',
              message: `Nilai aktual di Step 7 (${matchingEval.actual}) tidak konsisten dengan pengukuran After di Step 6 (${afterMeas.value}).`,
              actionHint: 'Selaraskan nilai aktual Step 7 dengan hasil pengukuran lapangan Step 6.'
            })
          );
        }
      }
    }
  }

  if (snapshot.step7.qcdsmpeBenefits.length === 0) {
    findings.push(
      makeFinding({
        code: 'STEP7_QCDSMPE_RECOMMENDED',
        severity: 'Recommended',
        step: 7,
        title: 'Manfaat QCDSMPE belum dicatat',
        message: 'Dokumentasi manfaat lintas aspek QCDSMPE dapat memperkuat nilai tambah proyek QCC.',
        actionHint: 'Catat manfaat Quality/Cost/Delivery/Safety/Morale/Productivity/Environment yang relevan di Step 7.',
        blocksApproval: false
      })
    );
  }

  // -------------------------------------------------------------------------
  // 8. Step 8 — Standarisasi & Rencana Berikutnya (Follow-up from Step 7)
  // -------------------------------------------------------------------------
  if (snapshot.step8.standardizations.length === 0) {
    findings.push(
      makeFinding({
        code: 'STEP8_STANDARDIZATION_MISSING',
        severity: 'Required',
        step: 8,
        title: 'Standardisasi Step 8 belum ditetapkan',
        message: 'Belum ada standar (SOP/WI/Check sheet/Standar proses) yang ditetapkan untuk menjaga hasil perbaikan Step 7.',
        actionHint: 'Tambahkan minimal satu dokumen/standar perbaikan pada Step 8.'
      })
    );
  }

  if (snapshot.step8.monitoringPlans.length === 0) {
    findings.push(
      makeFinding({
        code: 'STEP8_MONITORING_MISSING',
        severity: 'Required',
        step: 8,
        title: 'Rencana monitoring Step 8 belum diisi',
        message: 'Belum ada rencana pemantauan berkala dan tindakan terhadap penyimpangan pada Step 8.',
        actionHint: 'Lengkapi tabel Rencana Monitoring pada Step 8.'
      })
    );
  }

  if (snapshot.step8.nextPlans.length === 0) {
    findings.push(
      makeFinding({
        code: 'STEP8_NEXT_PLAN_MISSING',
        severity: 'Required',
        step: 8,
        title: 'Rencana selanjutnya Step 8 belum diisi',
        message: 'Minimal satu rencana tindak lanjut / perbaikan berikutnya wajib dicatat pada Step 8.',
        actionHint: 'Tambahkan minimal satu rencana berikutnya pada Step 8.'
      })
    );
  }

  // Note: Socialization evidence is checked conservatively as Recommended (not invented as 100% proof blocker)
  if (snapshot.step8.socializations.length === 0) {
    findings.push(
      makeFinding({
        code: 'STEP8_SOCIALIZATION_MISSING',
        severity: 'Required',
        step: 8,
        title: 'Sosialisasi / pelatihan standar Step 8 belum dicatat',
        message: 'Belum ada catatan kegiatan sosialisasi atau pelatihan standar perbaikan pada Step 8.',
        actionHint: 'Catat materi, tanggal, peserta, dan PIC sosialisasi standar pada Step 8.'
      })
    );
  } else {
    const missingSocEvidence = snapshot.step8.socializations.filter(s => !s.evidence);
    if (missingSocEvidence.length > 0) {
      findings.push(
        makeFinding({
          code: 'STEP8_SOCIALIZATION_EVIDENCE_RECOMMENDED',
          severity: 'Recommended',
          step: 8,
          title: 'Bukti sosialisasi standar disarankan dilengkapi',
          message: `${missingSocEvidence.length} catatan sosialisasi belum menyertakan referensi bukti (daftar hadir/foto).`,
          blocksApproval: false
        })
      );
    }
  }

  // Group findings
  const grouped: Record<FindingSeverity, FinalReviewFinding[]> = {
    Critical: [],
    Required: [],
    Warning: [],
    Recommended: []
  };

  for (const f of findings) {
    grouped[f.severity].push(f);
  }

  const criticalCount = grouped.Critical.length;
  const requiredCount = grouped.Required.length;
  const warningCount = grouped.Warning.length;
  const recommendedCount = grouped.Recommended.length;

  return {
    evaluatedAt: new Date().toISOString(),
    evaluatedVersionId,
    evaluatedVersionNumber,
    workflowStatus,
    usedStaleApprovedVersion,
    summary: {
      criticalCount,
      requiredCount,
      warningCount,
      recommendedCount,
      totalCount: findings.length,
      canSubmit: criticalCount === 0,
      canApprove: criticalCount === 0 && requiredCount === 0
    },
    findings,
    grouped
  };
}
