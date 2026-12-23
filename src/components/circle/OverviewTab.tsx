import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Layers,
  MessageSquareText,
  Pencil,
  User,
  Users,
  X
} from 'lucide-react';
import { CircleParticipation, Employee, ProjectData } from '../../types/circle';
import { CircleTabKey } from './CircleSidebar';
import { WorkspaceMockConfig } from '../../data/mockCircleWorkspace';
import { type GasReviewRecord } from '../../services/gasApi';
import {
  buildConsolidatedStepReviews,
  type ConsolidatedStepReview,
  normalizeGasReviews,
  normalizeMockReviews,
  type RawDocumentRecord
} from '../../utils/risalahDocumentVersioning';
import { RisalahStepProgress } from '../common/RisalahStepProgress';

interface OverviewTabProps {
  participation: CircleParticipation;
  leaderEmployee?: Employee;
  facilitatorEmployee?: Employee;
  memberCount: number;
  project: ProjectData | null;
  completedStepsCount?: number;
  completedSteps?: number[];
  evidenceFiles?: RawDocumentRecord[];
  reviews?: GasReviewRecord[];
  mockConfig: WorkspaceMockConfig;
  onNavigateTab: (tab: CircleTabKey) => void;
  onNavigateToRisalahStep?: (stepNumber: number) => void;
  onShowPrototypeNotice?: (message: string) => void;
}

interface RisalahStepMeta {
  step: number;
  phase: 'PLAN' | 'DO' | 'CHECK' | 'ACTION';
  title: string;
}

const RISALAH_STEPS: RisalahStepMeta[] = [
  { step: 1, phase: 'PLAN', title: 'Menentukan Tema' },
  { step: 2, phase: 'PLAN', title: 'Analisis Kondisi yang Ada' },
  { step: 3, phase: 'PLAN', title: 'Menetapkan Target' },
  { step: 4, phase: 'PLAN', title: 'Analisis Sebab Akibat' },
  { step: 5, phase: 'PLAN', title: 'Rencana Penanggulangan' },
  { step: 6, phase: 'DO', title: 'Penerapan Program' },
  { step: 7, phase: 'CHECK', title: 'Evaluasi Hasil' },
  { step: 8, phase: 'ACTION', title: 'Standarisasi dan Rencana ke Depan' }
];

interface ProgramTimelineStage {
  index: number;
  num: string;
  title: string;
  subtitle: string;
  description: string;
  targetTab: CircleTabKey | null;
}

const PROGRAM_TIMELINE_STAGES: ProgramTimelineStage[] = [
  {
    index: 1,
    num: '1',
    title: 'Registrasi Circle',
    subtitle: 'Pendaftaran & Verifikasi',
    description: 'Lengkapi identitas Circle, struktur organisasi, Leader, Facilitator, serta daftar anggota tim.',
    targetTab: 'profile'
  },
  {
    index: 2,
    num: '2',
    title: 'Risalah 8-Step',
    subtitle: 'Penyusunan Risalah',
    description: 'Susun dan unggah dokumen Risalah 8-Step PDCA (format PDF atau PPT) secara bertahap.',
    targetTab: 'risalah'
  },
  {
    index: 3,
    num: '3',
    title: 'Pendampingan',
    subtitle: 'Review & Bimbingan',
    description: 'Tinjau catatan revisi dan arahan dari Facilitator untuk penyempurnaan risalah.',
    targetTab: 'feedback'
  },
  {
    index: 4,
    num: '4',
    title: 'Penyisihan',
    subtitle: 'Seleksi Babak Awal',
    description: 'Penilaian kelayakan risalah dan presentasi awal oleh panel juri AICON 2027.',
    targetTab: null
  },
  {
    index: 5,
    num: '5',
    title: 'Final',
    subtitle: 'Evaluasi & Pengumuman',
    description: 'Presentasi final konvensi AICON 2027 dan pengumuman peraih penghargaan.',
    targetTab: null
  }
];

const formatRegDate = (iso?: string): string => {
  if (!iso) return '-';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  } catch {
    return iso;
  }
};

interface CircleSummaryCardProps {
  circleName: string;
  memberCount: number;
  registrationDate: string;
  onEditProfile: () => void;
}

const CircleSummaryCard: React.FC<CircleSummaryCardProps> = ({
  circleName,
  memberCount,
  registrationDate,
  onEditProfile
}) => {
  return (
    <article className="rounded-2xl border border-[#E8E1EF] bg-white px-4 py-3.5 sm:px-5 sm:py-4 shadow-[0_1px_2px_rgba(36,27,43,0.03)] flex items-center justify-between gap-3">
      <div className="grid grid-cols-1 sm:grid-cols-3 items-center flex-1 min-w-0 divide-y sm:divide-y-0 sm:divide-x divide-[#E8E1EF]">
        {/* Segment 1: Circle */}
        <div className="flex items-center gap-3 min-w-0 py-2 sm:py-0.5 sm:pr-4">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F1EAF8] text-[#4B1C75]"
            aria-hidden="true"
          >
            <Users className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[12px] font-normal text-[#756B7D] leading-[1.35]">
              Circle
            </p>
            <p
              className="text-[15px] sm:text-[16px] font-bold text-[#241B2B] leading-[1.3] truncate"
              title={circleName}
            >
              {circleName}
            </p>
          </div>
        </div>

        {/* Segment 2: Jumlah Anggota */}
        <div className="flex items-center min-w-0 py-2 sm:py-0.5 sm:px-4">
          <div className="min-w-0">
            <p className="text-[12px] font-normal text-[#756B7D] leading-[1.35]">
              Jumlah Anggota
            </p>
            <p className="text-[15px] sm:text-[16px] font-bold text-[#241B2B] leading-[1.3] tabular-nums whitespace-nowrap">
              {memberCount} anggota
            </p>
          </div>
        </div>

        {/* Segment 3: Tanggal Registrasi */}
        <div className="flex items-center gap-2.5 min-w-0 py-2 sm:py-0.5 sm:pl-4">
          <Calendar className="h-4.5 w-4.5 text-[#4B1C75] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-[12px] font-normal text-[#756B7D] leading-[1.35] whitespace-nowrap">
              Tanggal Registrasi
            </p>
            <p className="text-[15px] sm:text-[16px] font-bold text-[#241B2B] leading-[1.3] tabular-nums whitespace-nowrap">
              {registrationDate}
            </p>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onEditProfile}
        className="rounded-lg p-1.5 text-[#756B7D] hover:bg-[#F1EAF8] hover:text-[#32114E] transition-colors shrink-0 self-start sm:self-center"
        title="Edit Profil Circle"
        aria-label="Edit Profil Circle"
      >
        <Pencil className="h-4 w-4" />
      </button>
    </article>
  );
};

interface FacilitatorOverviewCardProps {
  facilitatorEmployee?: Employee;
  onNavigateProfile: () => void;
}

const FacilitatorOverviewCard: React.FC<FacilitatorOverviewCardProps> = ({
  facilitatorEmployee,
  onNavigateProfile
}) => {
  const facilitatorName = facilitatorEmployee?.namaLengkap?.trim() || '';
  const hasFacilitator = facilitatorName.length > 0;

  return (
    <article className="rounded-2xl border border-[#E8E1EF] bg-white px-4 py-3.5 sm:px-5 sm:py-4 shadow-[0_1px_2px_rgba(36,27,43,0.03)] flex items-center">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full min-w-0">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F1EAF8] text-[#4B1C75]"
            aria-hidden="true"
          >
            <User className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[12px] font-normal text-[#756B7D] leading-[1.35]">
              Fasilitator
            </h2>
            {hasFacilitator ? (
              <p
                className="text-[15px] sm:text-[16px] font-bold text-[#241B2B] leading-[1.3] truncate"
                title={facilitatorName}
              >
                {facilitatorName}
              </p>
            ) : (
              <p className="text-[13px] font-medium text-[#756B7D] leading-[1.35]">
                Belum ada fasilitator yang ditugaskan.
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onNavigateProfile}
          className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#4B1C75] bg-white hover:bg-[#F8F5FC] text-[#32114E] px-3.5 py-2 text-[12px] sm:text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px] self-start sm:self-center"
        >
          <span>Lihat di Circle Profile</span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
        </button>
      </div>
    </article>
  );
};

interface ReviewFeedbackOverviewCardProps {
  consolidatedSteps: ConsolidatedStepReview[];
  revisionRequiredCount: number;
  awaitingReviewCount: number;
  approvedCount: number;
  totalAllowedReviews: number;
  onNavigateFeedback: () => void;
}

const ReviewFeedbackOverviewCard: React.FC<ReviewFeedbackOverviewCardProps> = ({
  consolidatedSteps,
  revisionRequiredCount,
  awaitingReviewCount,
  approvedCount,
  totalAllowedReviews,
  onNavigateFeedback
}) => {
  const revisionSteps = useMemo(
    () =>
      consolidatedSteps
        .filter((s) => s.aggregateStatus === 'PERLU_REVISI')
        .sort((a, b) => a.step - b.step),
    [consolidatedSteps]
  );

  const uploadedStepCount = useMemo(
    () =>
      consolidatedSteps.filter(
        (s) => s.hasUploadedDocument || s.aggregateStatus !== 'BELUM_DIUNGGAH'
      ).length,
    [consolidatedSteps]
  );

  // Strict 3-priority conditional state resolution (mutually exclusive)
  const hasRevisions = revisionRequiredCount > 0 && revisionSteps.length > 0;
  const isWaitingForReview = !hasRevisions && awaitingReviewCount > 0;
  const isAllUploadedApproved =
    !hasRevisions &&
    !isWaitingForReview &&
    approvedCount > 0 &&
    (uploadedStepCount === 0 || approvedCount >= uploadedStepCount);

  const visibleRevisionSteps = revisionSteps.slice(0, 2);
  const remainingRevisionCount = Math.max(0, revisionSteps.length - visibleRevisionSteps.length);

  return (
    <article className="h-full lg:min-h-[208px] rounded-2xl border border-[#E8E1EF] bg-white p-4 sm:p-5 shadow-[0_1px_2px_rgba(36,27,43,0.03)] flex flex-col">
      {/* Header Row: Title on left + CTA on right in one horizontal line */}
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquareText className="h-5 w-5 text-[#4B1C75] shrink-0" aria-hidden="true" />
          <h2 className="text-[18px] font-semibold text-[#241B2B] font-heading leading-[1.35] whitespace-nowrap">
            Review &amp; Feedback
          </h2>
        </div>

        <button
          type="button"
          onClick={onNavigateFeedback}
          className={`inline-flex items-center justify-center gap-1.5 rounded-full border px-3.5 py-1 text-[12px] sm:text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[32px] cursor-pointer ${
            hasRevisions
              ? 'border-[#C81E1E] bg-white hover:bg-[#FEF2F2] text-[#B91C1C]'
              : 'border-[#4B1C75] bg-white hover:bg-[#F8F5FC] text-[#32114E]'
          }`}
        >
          <span>Lihat di Review &amp; Feedback</span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
        </button>
      </div>

      {/* Standardized Compact Dynamic Review Body (Fills Remaining Card Height) */}
      <div className="mt-3 flex-1 flex flex-col">
        {hasRevisions ? (
          <div className="flex-1 rounded-xl border border-[#F8D0D0] bg-[#FEF4F4] px-3.5 py-3 flex flex-col justify-start">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#B91C1C] leading-[1.35] min-w-0">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">Step yang perlu direvisi:</span>
              </div>
              {remainingRevisionCount > 0 && (
                <span className="text-[12px] font-medium text-[#991B1B] whitespace-nowrap shrink-0 tabular-nums">
                  +{remainingRevisionCount} step lainnya
                </span>
              )}
            </div>

            <div className="mt-2 flex flex-col gap-1.5">
              {visibleRevisionSteps.map((item) => (
                <button
                  key={item.step}
                  type="button"
                  onClick={onNavigateFeedback}
                  className="group h-[34px] w-full flex items-center justify-between gap-2 rounded-lg border border-[#F5D6D6] bg-white hover:border-[#E28B8B] hover:bg-[#FFF9F9] px-3 text-left transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0 flex-1">
                    <span className="inline-flex items-center rounded-md bg-[#FEE2E2] px-2 py-0.5 text-[11.5px] font-bold text-[#B91C1C] shrink-0 tabular-nums">
                      Step {item.step}
                    </span>
                    <span className="text-[13px] sm:text-[13.5px] font-medium text-[#241B2B] truncate">
                      {item.stepTitle}
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-[#756B7D] group-hover:text-[#B91C1C] shrink-0 transition-colors" />
                </button>
              ))}
              {visibleRevisionSteps.length === 1 && (
                <div className="h-[34px]" aria-hidden="true" />
              )}
            </div>
          </div>
        ) : isWaitingForReview ? (
          <div className="flex-1 rounded-xl border border-[#DDC9EB] bg-[#F1EAF8] px-4 py-3.5 flex flex-col justify-center gap-1">
            <div className="flex items-center gap-2 text-[14px] sm:text-[15px] font-semibold text-[#4B1C75] leading-[1.35] tabular-nums">
              <Clock className="h-4 w-4 shrink-0 text-[#4B1C75]" aria-hidden="true" />
              <span>{awaitingReviewCount} Step menunggu review.</span>
            </div>
            <p className="text-[13px] sm:text-[13.5px] text-[#3F3749] leading-[1.45]">
              Dokumen sedang menunggu proses evaluasi reviewer.
            </p>
          </div>
        ) : isAllUploadedApproved ? (
          <div className="flex-1 rounded-xl border border-[#A7F3D0] bg-[#D1FAE5] px-4 py-3.5 flex flex-col justify-center gap-1">
            <div className="flex items-center gap-2 text-[14px] sm:text-[15px] font-semibold text-[#065F46] leading-[1.35] tabular-nums">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#059669]" aria-hidden="true" />
              <span>{approvedCount} Step telah disetujui.</span>
            </div>
            <p className="text-[13px] lg:text-[11.5px] xl:text-[12.5px] 2xl:text-[13px] text-[#065F46] leading-[1.45] lg:tracking-[-0.01em] xl:tracking-normal lg:whitespace-nowrap">
              Seluruh dokumen yang diunggah telah menyelesaikan proses review.
            </p>
          </div>
        ) : totalAllowedReviews > 0 ? (
          <div className="flex-1 rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] px-4 py-3.5 flex flex-col justify-center gap-1">
            <p className="text-[14px] sm:text-[15px] font-semibold text-[#241B2B] leading-[1.35] tabular-nums">
              {totalAllowedReviews} catatan review tersedia.
            </p>
            <p className="text-[13px] sm:text-[13.5px] text-[#756B7D] leading-[1.45]">
              Periksa feedback reviewer dan lakukan tindak lanjutnya.
            </p>
          </div>
        ) : (
          <div className="flex-1 rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] px-4 py-3.5 flex flex-col justify-center gap-1">
            <p className="text-[14px] sm:text-[15px] font-semibold text-[#241B2B] leading-[1.35]">
              Belum ada review terbaru.
            </p>
            <p className="text-[13px] sm:text-[13.5px] text-[#756B7D] leading-[1.45]">
              Belum terdapat feedback terbaru dari reviewer.
            </p>
          </div>
        )}
      </div>
    </article>
  );
};

export const OverviewTab: React.FC<OverviewTabProps> = ({
  participation,
  facilitatorEmployee,
  memberCount,
  completedStepsCount = 0,
  completedSteps,
  evidenceFiles = [],
  reviews = [],
  mockConfig,
  onNavigateTab,
  onNavigateToRisalahStep
}) => {
  const [guideModalOpen, setGuideModalOpen] = useState(false);

  // Consolidated review status from Facilitator & Committee reviews
  const reviewState = useMemo(() => {
    const allowedReviews =
      reviews && reviews.length > 0
        ? normalizeGasReviews(reviews)
        : normalizeMockReviews(mockConfig.reviewFeedbacks);
    const consolidated = buildConsolidatedStepReviews(evidenceFiles, allowedReviews);
    return {
      consolidated,
      totalAllowedReviews: allowedReviews.length
    };
  }, [evidenceFiles, reviews, mockConfig.reviewFeedbacks]);

  const approvedStepSet = useMemo(() => {
    const set = new Set<number>();
    reviewState.consolidated.steps.forEach((s) => {
      if (s.aggregateStatus === 'DISETUJUI') {
        set.add(s.step);
      }
    });
    return set;
  }, [reviewState.consolidated.steps]);

  const uploadedStepSet = useMemo(() => {
    const set = new Set<number>();
    reviewState.consolidated.steps.forEach((s) => {
      if (s.hasUploadedDocument) {
        set.add(s.step);
      }
    });
    if (set.size === 0) {
      if (completedSteps && completedSteps.length > 0) {
        completedSteps
          .filter((s) => s >= 1 && s <= 8)
          .forEach((s) => set.add(s));
      } else if (completedStepsCount > 0) {
        const clamped = Math.max(0, Math.min(8, completedStepsCount));
        for (let i = 1; i <= clamped; i += 1) {
          set.add(i);
        }
      }
    }
    return set;
  }, [reviewState.consolidated.steps, completedSteps, completedStepsCount]);

  // Active stage determination for Timeline Program (consistent with existing 5-stage program flow)
  const activeTimelineStageIndex = useMemo(() => {
    const { approvedCount, revisionRequiredCount, awaitingReviewCount } =
      reviewState.consolidated.summary;
    if (approvedCount === 8) return 4; // Penyisihan
    if (uploadedStepSet.size === 8 && (revisionRequiredCount > 0 || awaitingReviewCount > 0)) {
      return 3; // Pendampingan
    }
    return 2; // Risalah 8-Step
  }, [uploadedStepSet.size, reviewState.consolidated.summary]);

  // Dynamic CTA synchronized with Facilitator review & cascading reset statuses (strictly ascending step order)
  const lastProgressState = useMemo(() => {
    const steps = [...reviewState.consolidated.steps].sort((a, b) => a.step - b.step);

    const earliestRevisionStep =
      steps.find((s) => s.aggregateStatus === 'PERLU_REVISI') || null;
    const awaitingSteps = steps.filter((s) => s.aggregateStatus === 'MENUNGGU_REVIEW');
    const approvedSteps = steps.filter((s) => s.aggregateStatus === 'DISETUJUI');

    // 1. Prioritize earliest Step requiring revision (highest urgency)
    if (earliestRevisionStep) {
      return {
        statusText: `Step ${earliestRevisionStep.step} - ${earliestRevisionStep.stepTitle} berstatus Belum Approve • Revisi dari Facilitator.`,
        ctaLabel: `Perbaiki Step ${earliestRevisionStep.step} - ${earliestRevisionStep.stepTitle}`,
        targetStep: earliestRevisionStep.step
      };
    }

    // 2. Next prioritize earliest Step awaiting review (including cascaded reset steps)
    if (awaitingSteps.length > 0) {
      const firstAwaiting = awaitingSteps[0];
      return {
        statusText: `Step ${firstAwaiting.step} - ${firstAwaiting.stepTitle} berstatus Belum Approve • Belum Direview.`,
        ctaLabel: `Lihat Status Review Step ${firstAwaiting.step}`,
        targetStep: firstAwaiting.step
      };
    }

    // 3. All uploaded steps are approved: show highest approved step and CTA to proceed sequentially
    if (approvedSteps.length > 0) {
      const highestApproved = approvedSteps[approvedSteps.length - 1];
      const nextStep =
        highestApproved.step < 8
          ? RISALAH_STEPS.find((s) => s.step === highestApproved.step + 1) || null
          : null;
      return {
        statusText: `Step ${highestApproved.step} - ${highestApproved.stepTitle} berstatus Approved oleh Facilitator.`,
        ctaLabel: nextStep
          ? `Lanjut ke Step ${nextStep.step} - ${nextStep.title}`
          : 'Semua 8 Langkah Approved - Buka Risalah',
        targetStep: nextStep ? nextStep.step : 8
      };
    }

    // 4. Fallback if files are still hydrating from metadata
    if (uploadedStepSet.size > 0) {
      const highestStepNum = Math.max(...Array.from(uploadedStepSet));
      const highestMeta =
        RISALAH_STEPS.find((s) => s.step === highestStepNum) || RISALAH_STEPS[0];
      return {
        statusText: `Step ${highestMeta.step} - ${highestMeta.title} berstatus Belum Approve • Belum Direview.`,
        ctaLabel: `Lihat Status Review Step ${highestMeta.step}`,
        targetStep: highestMeta.step
      };
    }

    // 5. Initial empty state: no steps uploaded yet
    const firstStep = RISALAH_STEPS[0];
    return {
      statusText: 'Belum ada tahapan Risalah 8-Step yang disubmit (Belum Submit).',
      ctaLabel: `Mulai Step ${firstStep.step} - ${firstStep.title}`,
      targetStep: firstStep.step
    };
  }, [reviewState.consolidated.steps, uploadedStepSet]);

  const regDateLabel = formatRegDate(participation.createdAt);

  const handleOpenStep = (targetStep: number) => {
    if (onNavigateToRisalahStep) {
      onNavigateToRisalahStep(targetStep);
      return;
    }
    onNavigateTab('risalah');
  };

  const handleTimelineStageClick = (stage: ProgramTimelineStage) => {
    if (stage.targetTab) {
      onNavigateTab(stage.targetTab);
      return;
    }
    setGuideModalOpen(true);
  };

  return (
    <div className="box-border w-full max-w-[1200px] mx-auto px-2 sm:px-0 space-y-5 text-[#241B2B]">
      {/* ROW 1: Summary Information Cards — Circle Information (Left) + Facilitator Information (Right) */}
      <section
        aria-label="Ringkasan Circle dan Fasilitator"
        className="grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-[minmax(0,1.22fr)_minmax(0,1fr)] items-stretch"
      >
        <CircleSummaryCard
          circleName={participation.circleNameSnapshot}
          memberCount={memberCount}
          registrationDate={regDateLabel}
          onEditProfile={() => onNavigateTab('profile')}
        />

        <FacilitatorOverviewCard
          facilitatorEmployee={facilitatorEmployee}
          onNavigateProfile={() => onNavigateTab('profile')}
        />
      </section>

      {/* ROW 2: Main Dashboard — Progres Risalah 8-Step (Left) + Review & Feedback (Right) */}
      <section
        aria-label="Progres Risalah dan Review"
        className="grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] items-stretch"
      >
        {/* Left Card: Progres Risalah 8-Step (Compact & Equal Height with Review & Feedback) */}
        <article className="h-full lg:min-h-[208px] rounded-2xl border border-[#E8E1EF] bg-white p-4 sm:p-5 shadow-[0_1px_2px_rgba(36,27,43,0.03)] flex flex-col justify-center">
          <div>
            <RisalahStepProgress
              steps={RISALAH_STEPS.map(s => ({
                step: s.step,
                title: s.title,
                rawStatus: reviewState.consolidated.steps.find(
                  item => item.step === s.step
                )?.aggregateStatus
              }))}
              variant="default"
              colorMode="circle-3state"
              showStepLabels={false}
              hideCounts={true}
              headerLeft={
                <div className="flex items-center gap-2 min-w-0">
                  <Layers className="h-5 w-5 text-[#4B1C75] shrink-0" aria-hidden="true" />
                  <h2 className="text-[18px] font-semibold text-[#241B2B] font-heading leading-[1.35]">
                    Progres Risalah 8-Step
                  </h2>
                </div>
              }
              onSelectStep={handleOpenStep}
            />
          </div>

          {/* Dynamic Primary CTA (Tightly Paired with Status Legend — 22px Gap) */}
          <div className="mt-[22px]">
            <button
              type="button"
              onClick={() => handleOpenStep(lastProgressState.targetStep)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#8B3FC7] hover:bg-[#762EAA] text-white px-6 py-2.5 text-[14px] sm:text-[15px] font-semibold transition-colors min-h-[44px] cursor-pointer"
            >
              <span className="truncate">{lastProgressState.ctaLabel}</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </button>
          </div>
        </article>

        {/* Right Card: Standardized Review & Feedback (Equal Height with Progres Risalah 8-Step) */}
        <ReviewFeedbackOverviewCard
          consolidatedSteps={reviewState.consolidated.steps}
          revisionRequiredCount={reviewState.consolidated.summary.revisionRequiredCount}
          awaitingReviewCount={reviewState.consolidated.summary.awaitingReviewCount}
          approvedCount={reviewState.consolidated.summary.approvedCount}
          totalAllowedReviews={reviewState.totalAllowedReviews}
          onNavigateFeedback={() => onNavigateTab('feedback')}
        />
      </section>

      {/* ROW 3: Full-Width Timeline Program */}
      <section className="rounded-2xl border border-[#E8E1EF] bg-white p-4 sm:p-6 shadow-[0_1px_2px_rgba(36,27,43,0.03)]">
        <div className="flex items-center gap-2">
          <Calendar className="h-5 w-5 text-[#4B1C75] shrink-0" aria-hidden="true" />
          <h2 className="text-[18px] font-semibold text-[#241B2B] font-heading leading-[1.4]">
            Timeline Program
          </h2>
        </div>

        <div className="mt-6 pt-2 grid grid-cols-1 gap-y-6 gap-x-4 sm:grid-cols-2 lg:grid-cols-3 xl:flex xl:items-center xl:gap-2">
          {PROGRAM_TIMELINE_STAGES.map((stage, idx) => {
            const isCompleted = stage.index < activeTimelineStageIndex;
            const isActive = stage.index === activeTimelineStageIndex;

            return (
              <React.Fragment key={stage.num}>
                <button
                  type="button"
                  onClick={() => handleTimelineStageClick(stage)}
                  className={`relative group flex flex-1 min-w-0 items-center gap-3 rounded-xl border px-4 py-4 text-left transition-colors ${
                    isActive
                      ? 'border-[#8B3FC7] bg-[#F3EAF9] shadow-[0_2px_8px_rgba(75,28,117,0.08)]'
                      : isCompleted
                        ? 'border-[#DDC9EB] bg-white hover:border-[#C5A4DD] hover:bg-[#F8F5FC]'
                        : 'border-[#E8E1EF] bg-white hover:border-[#DDC9EB] hover:bg-[#F8F5FC]'
                  }`}
                >
                  {isActive && (
                    <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-[#8B3FC7] px-2.5 py-0.5 text-[11px] font-semibold text-white whitespace-nowrap shadow-sm">
                      Tahap Saat Ini
                    </span>
                  )}

                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[13px] font-bold tabular-nums transition-colors ${
                      isActive
                        ? 'bg-[#8B3FC7] text-white'
                        : isCompleted
                          ? 'bg-[#4B1C75] text-white'
                          : 'bg-[#F1EAF8] text-[#32114E] group-hover:bg-[#DDC9EB]'
                    }`}
                  >
                    {isCompleted ? <Check className="h-4 w-4 stroke-[2.5]" /> : stage.num}
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-bold text-[#241B2B] leading-[1.35]">
                      {stage.title}
                    </span>
                    <span
                      className={`block text-[12px] leading-[1.35] mt-0.5 ${
                        isActive ? 'text-[#32114E]' : 'text-[#756B7D]'
                      }`}
                    >
                      {stage.subtitle}
                    </span>
                  </span>
                </button>

                {idx < PROGRAM_TIMELINE_STAGES.length - 1 && (
                  <ArrowRight
                    className="hidden xl:block h-4 w-4 text-[#A77BCB] shrink-0"
                    aria-hidden="true"
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </section>

      {/* Panduan AICON Modal */}
      {guideModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="panduan-aicon-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#241B2B]/60 p-4"
          onClick={() => setGuideModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] overflow-hidden rounded-2xl border border-[#E8E1EF] bg-white shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 border-b border-[#E8E1EF] bg-[#F8F5FD] px-6 py-4">
              <div className="flex items-center gap-2 min-w-0">
                <BookOpen className="h-5 w-5 text-[#4B1C75] shrink-0" />
                <div className="min-w-0">
                  <h3 id="panduan-aicon-title" className="text-[18px] font-semibold text-[#241B2B] truncate">
                    Panduan AICON 2027 — Circle Workspace
                  </h3>
                  <p className="text-[12px] text-[#756B7D]">
                    Alur program QCC dan daftar 8 langkah penyusunan Risalah PDCA.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideModalOpen(false)}
                className="rounded-lg p-2 text-[#756B7D] hover:bg-[#F1EAF8] hover:text-[#32114E] transition-colors shrink-0"
                aria-label="Tutup panduan"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="overflow-y-auto p-6 space-y-6">
              {/* 5 Tahapan Program */}
              <div>
                <h4 className="text-[14px] font-bold text-[#241B2B] mb-4">
                  Tahapan Program AICON 2027
                </h4>
                <div className="space-y-2">
                  {PROGRAM_TIMELINE_STAGES.map((stage) => (
                    <div
                      key={stage.num}
                      className="flex items-start gap-4 rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] p-4"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F1EAF8] text-[12px] font-bold text-[#32114E] tabular-nums">
                        {stage.num}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[14px] font-bold text-[#241B2B]">
                          {stage.title}{' '}
                          <span className="font-normal text-[#756B7D]">· {stage.subtitle}</span>
                        </div>
                        <p className="mt-1 text-[12px] text-[#756B7D] leading-[1.4]">
                          {stage.description}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 8-Step PDCA */}
              <div>
                <h4 className="text-[14px] font-bold text-[#241B2B] mb-4">
                  Daftar Risalah 8-Step (PDCA)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {RISALAH_STEPS.map((s) => {
                    const isDone = approvedStepSet.has(s.step);
                    return (
                      <div
                        key={s.step}
                        className="flex items-center gap-2 rounded-xl border border-[#E8E1EF] bg-white px-4 py-2 text-[12px]"
                      >
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-bold tabular-nums ${
                            isDone
                              ? 'bg-[#D1FAE5] text-[#059669]'
                              : 'bg-[#F1EAF8] text-[#32114E]'
                          }`}
                        >
                          {isDone ? <CheckCircle2 className="h-3.5 w-3.5" /> : s.step}
                        </span>
                        <div className="min-w-0">
                          <div className="font-semibold text-[#241B2B] truncate">{s.title}</div>
                          <div className="text-[12px] text-[#756B7D]">
                            Step {s.step} · {s.phase}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E8E1EF] bg-[#F8F5FD] px-6 py-4">
              <button
                type="button"
                onClick={() => {
                  setGuideModalOpen(false);
                  onNavigateTab('profile');
                }}
                className="inline-flex items-center gap-2 rounded-full border border-[#4B1C75] bg-white hover:bg-[#F8F5FC] px-4 py-2 text-[12px] font-semibold text-[#32114E] transition-colors"
              >
                <span>Lengkapi Profil Circle</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setGuideModalOpen(false);
                  handleOpenStep(lastProgressState.targetStep);
                }}
                className="inline-flex items-center gap-2 rounded-full bg-[#8B3FC7] hover:bg-[#762EAA] px-4 py-2 text-[12px] font-semibold text-white transition-colors"
              >
                <span>Mulai Risalah 8-Step</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OverviewTab;
