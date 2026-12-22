// src/components/circle/ReviewFeedbackTab.tsx
// Consolidated Review & Feedback ("One Step, One Current Status") for AICON 2027 Circle Workspace.
// Prioritizes actionable revisions, collapses approved steps by default, and keeps complete
// chronological audit trails in the dedicated StepReviewHistoryModal drawer.

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  FileText,
  History,
  MessageSquare,
  Upload,
  User
} from 'lucide-react';
import { CircleParticipation } from '../../types/circle';
import { WorkspaceMockConfig } from '../../data/mockCircleWorkspace';
import { type GasReviewRecord } from '../../services/gasApi';
import { StepReviewHistoryModal } from '../common/StepReviewHistoryModal';
import {
  type ConsolidatedStepReview,
  type RawDocumentRecord,
  buildConsolidatedStepReviews,
  formatDateShortId,
  formatDateTimeId,
  normalizeGasReviews,
  normalizeMockReviews
} from '../../utils/risalahDocumentVersioning';

interface ReviewFeedbackTabProps {
  participation: CircleParticipation;
  mockConfig: WorkspaceMockConfig;
  evidenceFiles?: RawDocumentRecord[];
  reviews?: GasReviewRecord[];
  onNavigateRisalah: (stepNumber?: number) => void;
  onShowNotice: (msg: string) => void;
}

type ReviewerFilterKey = 'ALL' | 'FACILITATOR';

const REVIEWER_FILTERS: { key: ReviewerFilterKey; label: string }[] = [
  { key: 'ALL', label: 'Semua' },
  { key: 'FACILITATOR', label: 'Facilitator' }
];

export const ReviewFeedbackTab: React.FC<ReviewFeedbackTabProps> = ({
  mockConfig,
  evidenceFiles = [],
  reviews = [],
  onNavigateRisalah
}) => {
  const [roleFilter, setRoleFilter] = useState<ReviewerFilterKey>('ALL');
  const [approvedExpanded, setApprovedExpanded] = useState(false);
  const [notUploadedExpanded, setNotUploadedExpanded] = useState(false);
  const [historyStepNumber, setHistoryStepNumber] = useState<number | null>(null);

  // Normalize authoritative reviews for Circle Workspace
  const normalizedReviews = useMemo(() => {
    return reviews && reviews.length > 0
      ? normalizeGasReviews(reviews)
      : normalizeMockReviews(mockConfig.reviewFeedbacks);
  }, [reviews, mockConfig.reviewFeedbacks]);

  // Build authoritative "One Step, One Current Status" model across all 8 Steps
  const consolidated = useMemo(
    () => buildConsolidatedStepReviews(evidenceFiles, normalizedReviews),
    [evidenceFiles, normalizedReviews]
  );

  // Optional reviewer filter applies cleanly to visible Step cards without altering the 8-Step summary invariant
  const visibleSteps = useMemo(() => {
    if (roleFilter === 'ALL') return consolidated.steps;
    return consolidated.steps.filter((step) =>
      step.allReviews.some((rev) => rev.reviewerRoleKey === roleFilter)
    );
  }, [consolidated.steps, roleFilter]);

  const revisionSteps = useMemo(
    () => visibleSteps.filter((s) => s.aggregateStatus === 'PERLU_REVISI'),
    [visibleSteps]
  );
  const awaitingSteps = useMemo(
    () => visibleSteps.filter((s) => s.aggregateStatus === 'MENUNGGU_REVIEW'),
    [visibleSteps]
  );
  const approvedSteps = useMemo(
    () => visibleSteps.filter((s) => s.aggregateStatus === 'DISETUJUI'),
    [visibleSteps]
  );
  const notUploadedSteps = useMemo(
    () => visibleSteps.filter((s) => s.aggregateStatus === 'BELUM_DIUNGGAH'),
    [visibleSteps]
  );

  const visibleGeneralReviews = useMemo(() => {
    if (roleFilter === 'ALL') return consolidated.generalReviews;
    return consolidated.generalReviews.filter((r) => r.reviewerRoleKey === roleFilter);
  }, [consolidated.generalReviews, roleFilter]);

  const activeHistoryStep: ConsolidatedStepReview | null = useMemo(() => {
    if (historyStepNumber === null) return null;
    return consolidated.steps.find((s) => s.step === historyStepNumber) || null;
  }, [consolidated.steps, historyStepNumber]);

  const { summary } = consolidated;
  const isCompletelyEmpty =
    roleFilter === 'ALL' &&
    summary.notUploadedCount === 8 &&
    visibleGeneralReviews.length === 0 &&
    consolidated.steps.every((s) => s.allReviews.length === 0);

  const isAllApproved = roleFilter === 'ALL' && summary.approvedCount === 8;

  const activeFilterLabel =
    REVIEWER_FILTERS.find((f) => f.key === roleFilter)?.label || 'Semua';

  return (
    <div className="space-y-6 text-[#241B2B]">
      {/* Page Header & Compact Reviewer Filter */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-[#241B2B] font-heading tracking-tight">
            Review & Feedback
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-[#756B7D]">
            Status evaluasi terkini untuk setiap Step Risalah 8-Step.
          </p>
        </div>

        {/* Compact Reviewer Filter */}
        <div className="flex items-center gap-1 rounded-xl border border-[#E8E1EF] bg-white p-1 self-start sm:self-auto">
          {REVIEWER_FILTERS.map((tab) => {
            const active = roleFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setRoleFilter(tab.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#8B3FC7] text-white'
                    : 'text-[#756B7D] hover:bg-[#F8F5FC] hover:text-[#241B2B]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Compact Authoritative 8-Step Review Overview Summary (always sums to 8) */}
      <section
        aria-label="Ringkasan Status Review 8-Step"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        <div className={`rounded-xl border px-4 py-3.5 transition-colors ${
          summary.revisionRequiredCount > 0
            ? 'border-[#F8D0D0] bg-[#FEF4F4]'
            : 'border-[#E8E1EF] bg-white'
        }`}>
          <div className="flex items-center justify-between gap-2">
            <span className={`text-xs font-medium ${
              summary.revisionRequiredCount > 0 ? 'text-[#B91C1C]' : 'text-[#756B7D]'
            }`}>Belum Approve • Revisi</span>
            <AlertCircle
              className={`h-4 w-4 shrink-0 ${
                summary.revisionRequiredCount > 0 ? 'text-[#DC2626]' : 'text-[#E8E1EF]'
              }`}
            />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5 tabular-nums">
            <span
              className={`text-[26px] font-bold tracking-tight ${
                summary.revisionRequiredCount > 0 ? 'text-[#DC2626]' : 'text-[#241B2B]'
              }`}
            >
              {summary.revisionRequiredCount}
            </span>
            <span className="text-xs text-[#756B7D]">dari 8 Step</span>
          </div>
        </div>

        <div className={`rounded-xl border px-4 py-3.5 transition-colors ${
          summary.awaitingReviewCount > 0
            ? 'border-[#DDC9EB] bg-[#F8F5FD]'
            : 'border-[#E8E1EF] bg-white'
        }`}>
          <div className="flex items-center justify-between gap-2">
            <span className={`text-xs font-medium ${
              summary.awaitingReviewCount > 0 ? 'text-[#4B1C75]' : 'text-[#756B7D]'
            }`}>Belum Approve • Belum Direview</span>
            <Clock
              className={`h-4 w-4 shrink-0 ${
                summary.awaitingReviewCount > 0 ? 'text-[#4B1C75]' : 'text-[#E8E1EF]'
              }`}
            />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5 tabular-nums">
            <span className={`text-[26px] font-bold tracking-tight ${
              summary.awaitingReviewCount > 0 ? 'text-[#4B1C75]' : 'text-[#241B2B]'
            }`}>
              {summary.awaitingReviewCount}
            </span>
            <span className="text-xs text-[#756B7D]">dari 8 Step</span>
          </div>
        </div>

        <div className={`rounded-xl border px-4 py-3.5 transition-colors ${
          summary.approvedCount > 0
            ? 'border-[#BBF7D0] bg-[#F0FDF4]'
            : 'border-[#E8E1EF] bg-white'
        }`}>
          <div className="flex items-center justify-between gap-2">
            <span className={`text-xs font-medium ${
              summary.approvedCount > 0 ? 'text-[#15803D]' : 'text-[#756B7D]'
            }`}>Approved</span>
            <CheckCircle2
              className={`h-4 w-4 shrink-0 ${
                summary.approvedCount > 0 ? 'text-[#16A34A]' : 'text-[#E8E1EF]'
              }`}
            />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5 tabular-nums">
            <span
              className={`text-[26px] font-bold tracking-tight ${
                summary.approvedCount > 0 ? 'text-[#16A34A]' : 'text-[#241B2B]'
              }`}
            >
              {summary.approvedCount}
            </span>
            <span className="text-xs text-[#756B7D]">dari 8 Step</span>
          </div>
        </div>

        <div className={`rounded-xl border px-4 py-3.5 transition-colors ${
          summary.notUploadedCount > 0
            ? 'border-[#E8E1EF] bg-[#F8F5FD]'
            : 'border-[#E8E1EF] bg-white'
        }`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#756B7D]">Belum Submit</span>
            <FileText className="h-4 w-4 shrink-0 text-[#756B7D]" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5 tabular-nums">
            <span className="text-[26px] font-bold tracking-tight text-[#756B7D]">{summary.notUploadedCount}</span>
            <span className="text-xs text-[#756B7D]">dari 8 Step</span>
          </div>
        </div>
      </section>

      {/* Active Filter Indicator */}
      {roleFilter !== 'ALL' && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E8E1EF] bg-white px-4 py-2.5 text-xs">
          <span className="text-[#756B7D]">
            Menampilkan Step dengan riwayat review dari{' '}
            <strong className="text-[#241B2B]">{activeFilterLabel}</strong>.
          </span>
          <button
            type="button"
            onClick={() => setRoleFilter('ALL')}
            className="font-semibold text-[#4B1C75] hover:text-[#32114E] shrink-0"
          >
            Reset Filter
          </button>
        </div>
      )}

      {/* EMPTY STATE: No documents uploaded and no review records */}
      {isCompletelyEmpty ? (
        <section className="rounded-2xl border border-dashed border-[#DDC9EB] bg-white px-6 py-12 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#F1EAF8] text-[#4B1C75]">
            <Upload className="h-5 w-5" />
          </div>
          <h3 className="text-base font-bold text-[#241B2B] font-heading">
            Belum Ada Dokumen untuk Direview
          </h3>
          <p className="mt-1.5 text-xs sm:text-sm text-[#756B7D] max-w-md mx-auto leading-relaxed">
            Unggah dokumen pada modul Risalah 8-Step terlebih dahulu agar Facilitator
            dapat memberikan evaluasi.
          </p>
          <button
            type="button"
            onClick={() => onNavigateRisalah(1)}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#8B3FC7] hover:bg-[#762EAA] px-4 py-2.5 text-xs font-semibold text-white transition-colors"
          >
            <span>Buka Risalah 8-Step</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </section>
      ) : roleFilter !== 'ALL' &&
        visibleSteps.length === 0 &&
        visibleGeneralReviews.length === 0 ? (
        /* EMPTY FILTER STATE */
        <section className="rounded-2xl border border-dashed border-[#DDC9EB] bg-white px-6 py-10 text-center">
          <MessageSquare className="h-7 w-7 text-[#756B7D] mx-auto mb-2" />
          <h3 className="text-sm font-bold text-[#241B2B]">
            Belum Ada Catatan dari {activeFilterLabel}
          </h3>
          <p className="mt-1 text-xs text-[#756B7D]">
            Tidak ditemukan Step dengan catatan review dari peran ini.
          </p>
          <button
            type="button"
            onClick={() => setRoleFilter('ALL')}
            className="mt-4 rounded-lg border border-[#DDC9EB] bg-white hover:bg-[#F8F5FC] px-3.5 py-1.5 text-xs font-semibold text-[#4B1C75] transition-colors"
          >
            Tampilkan Semua Reviewer
          </button>
        </section>
      ) : (
        <div className="space-y-6">
          {/* POSITIVE COMPLETION NOTICE when all 8 Steps are Approved */}
          {isAllApproved && (
            <div className="rounded-2xl border border-[#C6F0D8] bg-[#F2FBF6] px-5 py-4 flex items-center gap-3">
              <CheckCircle2 className="h-5 w-5 text-[#15803D] shrink-0" />
              <div className="text-xs sm:text-sm text-[#14532D]">
                <strong>Seluruh 8 Step Risalah berstatus Approved.</strong> Tidak ada revisi yang
                diperlukan saat ini.
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* SECTION 1: PERLU TINDAKAN (PERLU REVISI) — HIGHEST PRIORITY    */}
          {/* ============================================================== */}
          {revisionSteps.length > 0 && (
            <section aria-labelledby="section-revision-heading" className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3
                    id="section-revision-heading"
                    className="text-sm font-bold text-[#241B2B] font-heading"
                  >
                    Belum Approve • Revisi
                  </h3>
                  <span className="inline-flex items-center rounded-full bg-[#FEF5E7] border border-[#FDE68A] px-2 py-0.5 text-[11px] font-bold text-[#B45309] tabular-nums">
                    {revisionSteps.length}
                  </span>
                </div>
              </div>

              <div className="space-y-3.5">
                {revisionSteps.map((step) => {
                  const filteredUnresolved =
                    roleFilter === 'ALL'
                      ? step.unresolvedFeedbacks
                      : step.unresolvedFeedbacks.filter((f) => f.reviewerRoleKey === roleFilter);
                  const filteredGroups =
                    roleFilter === 'ALL'
                      ? step.unresolvedByReviewer
                      : step.unresolvedByReviewer.filter((g) => g.reviewerRoleKey === roleFilter);
                  const primaryFeedback =
                    filteredUnresolved[0] || step.latestActionableFeedback;
                  const displayedCount =
                    filteredGroups.length > 1 ? filteredGroups.length : primaryFeedback ? 1 : 0;
                  const additionalUnresolvedCount = Math.max(
                    0,
                    step.unresolvedFeedbacks.length - displayedCount
                  );

                  return (
                    <article
                      key={step.step}
                      className="rounded-2xl border border-[#F3D8A8] bg-white p-5 sm:p-6 space-y-4"
                    >
                      {/* Step Header */}
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="inline-flex h-6 items-center rounded-md bg-[#FEF5E7] px-2 text-xs font-bold text-[#B45309] tabular-nums">
                              Step {step.step}
                            </span>
                            <h4 className="text-base font-bold text-[#241B2B] font-heading">
                              {step.stepTitle}
                            </h4>
                            {step.activeVersion && (
                              <span className="text-xs font-semibold text-[#756B7D] tabular-nums">
                                · Dokumen {step.activeVersion.versionTag}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FDE68A] bg-[#FEF5E7] px-3 py-1 text-xs font-semibold text-[#B45309]">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            <span>Belum Approve</span>
                          </span>
                          <span className="inline-flex items-center rounded-full border border-[#FCD34D] bg-[#FFFBEB] px-2.5 py-1 text-[11px] font-semibold text-[#92400E]">
                            Revisi
                          </span>
                        </div>
                      </div>

                      {/* Consolidated Unresolved Feedback Block */}
                      {filteredGroups.length > 1 ? (
                        /* Multiple reviewers with unresolved feedback: preserve & group clearly by reviewer */
                        <div className="space-y-2.5">
                          <div className="text-[11px] font-semibold text-[#756B7D]">
                            Masukan belum terselesaikan dari {filteredGroups.length} reviewer:
                          </div>
                          {filteredGroups.map((group) => (
                            <div
                              key={group.reviewerKey}
                              className="rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] p-3.5 space-y-1.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <User className="h-3.5 w-3.5 text-[#4B1C75] shrink-0" />
                                  <span className="font-semibold text-[#241B2B]">
                                    {group.reviewerName}
                                  </span>
                                  <span className="text-[#756B7D]">· {group.reviewerRole}</span>
                                  {group.latestFeedback.associatedVersionTag && (
                                    <span className="rounded bg-[#F1EAF8] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#4B1C75] tabular-nums">
                                      {group.latestFeedback.associatedVersionTag}
                                    </span>
                                  )}
                                </div>
                                <span className="text-[11px] text-[#756B7D] tabular-nums">
                                  {formatDateShortId(group.latestFeedback.timestamp)}
                                </span>
                              </div>
                              <p className="text-xs sm:text-sm text-[#241B2B] leading-relaxed">
                                &ldquo;{group.latestFeedback.comment}&rdquo;
                              </p>
                              {group.items.length > 1 && (
                                <div className="text-[11px] font-medium text-[#B45309]">
                                  +{group.items.length - 1} catatan revisi lain dari reviewer ini
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        primaryFeedback && (
                          <div className="rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] p-4 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <User className="h-3.5 w-3.5 text-[#4B1C75] shrink-0" />
                                <span className="font-semibold text-[#241B2B]">
                                  {primaryFeedback.reviewerName}
                                </span>
                                <span className="text-[#756B7D]">
                                  · {primaryFeedback.reviewerRole}
                                </span>
                                {primaryFeedback.associatedVersionTag && (
                                  <span className="rounded bg-[#F1EAF8] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#4B1C75] tabular-nums">
                                    {primaryFeedback.associatedVersionTag}
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-[#756B7D] tabular-nums">
                                {formatDateShortId(primaryFeedback.timestamp)}
                              </span>
                            </div>

                            <p className="text-xs sm:text-sm text-[#241B2B] leading-relaxed">
                              &ldquo;{primaryFeedback.comment}&rdquo;
                            </p>
                          </div>
                        )
                      )}



                      {/* Footer Actions: 1 Dominant Primary CTA + 1 Subordinate History Trigger */}
                      <div className="pt-3 border-t border-[#E8E1EF] flex flex-wrap items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => onNavigateRisalah(step.step)}
                          className="inline-flex items-center gap-2 rounded-xl bg-[#8B3FC7] hover:bg-[#762EAA] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors"
                        >
                          <span>Perbaiki Step {step.step}</span>
                          <ArrowRight className="h-4 w-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setHistoryStepNumber(step.step)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E1EF] bg-white hover:bg-[#F8F5FC] px-3.5 py-2 text-xs font-semibold text-[#4B1C75] transition-colors"
                        >
                          <History className="h-3.5 w-3.5" />
                          <span>
                            Riwayat Review
                            {step.allReviews.length > 0 ? ` (${step.allReviews.length})` : ''}
                          </span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {/* ============================================================== */}
          {/* SECTION 2: MENUNGGU REVIEW                                     */}
          {/* ============================================================== */}
          {awaitingSteps.length > 0 && (
            <section aria-labelledby="section-awaiting-heading" className="space-y-3">
              <div className="flex items-center gap-2">
                <h3
                  id="section-awaiting-heading"
                  className="text-sm font-bold text-[#241B2B] font-heading"
                >
                  Belum Approve • Belum Direview
                </h3>
                <span className="inline-flex items-center rounded-full bg-[#F1EAF8] px-2 py-0.5 text-[11px] font-bold text-[#4B1C75] tabular-nums">
                  {awaitingSteps.length}
                </span>
              </div>

              <div className="rounded-2xl border border-[#E8E1EF] bg-white divide-y divide-[#E8E1EF]">
                {awaitingSteps.map((step) => (
                  <article
                    key={step.step}
                    className="p-4 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="inline-flex h-6 items-center rounded-md bg-[#F1EAF8] px-2 text-xs font-bold text-[#4B1C75] tabular-nums">
                          Step {step.step}
                        </span>
                        <h4 className="text-sm font-bold text-[#241B2B] font-heading">
                          {step.stepTitle}
                        </h4>
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#DDC9EB] bg-[#F1EAF8] px-2.5 py-0.5 text-[11px] font-semibold text-[#4B1C75]">
                          <Clock className="h-3 w-3 shrink-0" />
                          <span>Belum Approve</span>
                        </span>
                        <span className="inline-flex items-center rounded-full border border-[#DDC9EB] bg-[#F8F5FD] px-2 py-0.5 text-[10px] font-semibold text-[#4B1C75]">
                          Belum Direview
                        </span>
                      </div>

                      {step.activeVersion && (
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#756B7D] tabular-nums">
                          <span className="font-semibold text-[#4B1C75]">
                            {step.activeVersion.versionTag}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate max-w-[300px]" title={step.activeVersion.fileName}>
                            {step.activeVersion.fileName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Diunggah {formatDateTimeId(step.activeVersion.uploadedAt)}</span>
                        </div>
                      )}


                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                      <button
                        type="button"
                        onClick={() => setHistoryStepNumber(step.step)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E1EF] bg-white hover:bg-[#F8F5FC] px-3 py-1.5 text-xs font-semibold text-[#4B1C75] transition-colors"
                      >
                        <History className="h-3.5 w-3.5" />
                        <span>
                          Riwayat Review
                          {step.allReviews.length > 0 ? ` (${step.allReviews.length})` : ''}
                        </span>
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* ============================================================== */}
          {/* SECTION 3: DISETUJUI — COLLAPSED BY DEFAULT, NO REVISION CTAs  */}
          {/* ============================================================== */}
          {approvedSteps.length > 0 && (
            <section aria-labelledby="section-approved-heading">
              <div className="rounded-2xl border border-[#E8E1EF] bg-white overflow-hidden">
                <button
                  type="button"
                  onClick={() => setApprovedExpanded((prev) => !prev)}
                  aria-expanded={approvedExpanded}
                  className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left hover:bg-[#F8F5FC] transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <CheckCircle2 className="h-4 w-4 text-[#15803D] shrink-0" />
                      <h3
                        id="section-approved-heading"
                        className="text-sm font-bold text-[#241B2B] font-heading"
                      >
                        Approved
                      </h3>
                      <span className="inline-flex items-center rounded-full bg-[#E6F8EE] border border-[#C6F0D8] px-2 py-0.5 text-[11px] font-bold text-[#15803D] tabular-nums">
                        {approvedSteps.length} Step
                      </span>
                    </div>

                    {!approvedExpanded && (
                      <p className="mt-1 text-xs text-[#756B7D] truncate">
                        {approvedSteps
                          .map((s) => `Step ${s.step} (${s.stepTitle})`)
                          .join(', ')}
                      </p>
                    )}
                  </div>

                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#4B1C75] shrink-0">
                    <span>{approvedExpanded ? 'Tutup' : 'Rincian'}</span>
                    {approvedExpanded ? (
                      <ChevronDown className="h-4 w-4" />
                    ) : (
                      <ChevronRight className="h-4 w-4" />
                    )}
                  </span>
                </button>

                {approvedExpanded && (
                  <div className="border-t border-[#E8E1EF] divide-y divide-[#E8E1EF]">
                    {approvedSteps.map((step) => (
                      <div
                        key={step.step}
                        className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="inline-flex h-5 items-center rounded bg-[#E6F8EE] px-2 text-[11px] font-bold text-[#15803D] tabular-nums">
                              Step {step.step}
                            </span>
                            <span className="text-xs sm:text-sm font-semibold text-[#241B2B]">
                              {step.stepTitle}
                            </span>
                            {step.activeVersion && (
                              <span className="text-[11px] font-semibold text-[#756B7D] tabular-nums">
                                · {step.activeVersion.versionTag}
                              </span>
                            )}
                          </div>

                          {step.latestApprovalRecord && (
                            <div className="mt-1 text-[11px] text-[#756B7D]">
                              Approved oleh{' '}
                              <strong className="font-medium text-[#241B2B]">
                                {step.latestApprovalRecord.reviewerName}
                              </strong>{' '}
                              ({step.latestApprovalRecord.reviewerRole}) ·{' '}
                              <span className="tabular-nums">
                                {formatDateShortId(step.latestApprovalRecord.timestamp)}
                              </span>
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => setHistoryStepNumber(step.step)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E1EF] bg-white hover:bg-[#F8F5FC] px-3 py-1.5 text-xs font-semibold text-[#4B1C75] transition-colors shrink-0 self-start sm:self-center"
                        >
                          <History className="h-3.5 w-3.5" />
                          <span>
                            Riwayat Review
                            {step.allReviews.length > 0 ? ` (${step.allReviews.length})` : ''}
                          </span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* ============================================================== */}
          {/* SUBORDINATE COLLAPSIBLE: BELUM SUBMIT (Transparent 8-Step)     */}
          {/* ============================================================== */}
          {notUploadedSteps.length > 0 && (
            <section aria-labelledby="section-not-uploaded-heading">
              <div className="rounded-2xl border border-[#E8E1EF] bg-[#F8F5FD] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setNotUploadedExpanded((prev) => !prev)}
                  aria-expanded={notUploadedExpanded}
                  className="w-full flex items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-[#F8F5FD] transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <FileText className="h-4 w-4 text-[#756B7D] shrink-0" />
                      <h3
                        id="section-not-uploaded-heading"
                        className="text-xs sm:text-sm font-semibold text-[#756B7D]"
                      >
                        Belum Submit
                      </h3>
                      <span className="inline-flex items-center rounded-full bg-white border border-[#E8E1EF] px-2 py-0.5 text-[11px] font-semibold text-[#756B7D] tabular-nums">
                        {notUploadedSteps.length} Step
                      </span>
                    </div>

                    {!notUploadedExpanded && (
                      <p className="mt-0.5 text-[11px] text-[#756B7D] truncate">
                        {notUploadedSteps.map((s) => `Step ${s.step}`).join(', ')}
                      </p>
                    )}
                  </div>

                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#756B7D] shrink-0">
                    <span>{notUploadedExpanded ? 'Tutup' : 'Rincian'}</span>
                    {notUploadedExpanded ? (
                      <ChevronDown className="h-4 w-4" />
                    ) : (
                      <ChevronRight className="h-4 w-4" />
                    )}
                  </span>
                </button>

                {notUploadedExpanded && (
                  <div className="border-t border-[#E8E1EF] bg-white divide-y divide-[#E8E1EF]">
                    {notUploadedSteps.map((step) => (
                      <div
                        key={step.step}
                        className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-[#756B7D] tabular-nums">
                              Step {step.step}
                            </span>
                            <span className="text-xs sm:text-sm font-medium text-[#241B2B] truncate">
                              {step.stepTitle}
                            </span>
                          </div>
                          {step.latestNoteRecord && (
                            <p className="mt-1 text-[11px] text-[#756B7D] truncate">
                              Catatan {step.latestNoteRecord.reviewerName}: &ldquo;
                              {step.latestNoteRecord.comment}&rdquo;
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                          {step.allReviews.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setHistoryStepNumber(step.step)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#E8E1EF] bg-white hover:bg-[#F8F5FC] px-2.5 py-1 text-[11px] font-semibold text-[#4B1C75] transition-colors"
                            >
                              <History className="h-3 w-3" />
                              <span>Riwayat ({step.allReviews.length})</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onNavigateRisalah(step.step)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#4B1C75] hover:text-[#32114E]"
                          >
                            <span>Unggah di Risalah</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Optional Non-Step Administrative Notes (separate from the 8-Step invariant) */}
          {visibleGeneralReviews.length > 0 && (
            <section
              aria-label="Catatan Administrasi"
              className="rounded-2xl border border-[#E8E1EF] bg-white p-4 sm:p-5 space-y-2.5"
            >
              <div className="text-xs font-bold text-[#756B7D]">Catatan Administrasi Circle</div>
              {visibleGeneralReviews.map((note) => (
                <div
                  key={note.id}
                  className="rounded-xl bg-[#F8F5FD] border border-[#E8E1EF] p-3.5 text-xs space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#241B2B]">
                      {note.reviewerName}{' '}
                      <span className="font-normal text-[#756B7D]">· {note.reviewerRole}</span>
                    </span>
                    <span className="text-[11px] text-[#756B7D] tabular-nums">
                      {formatDateShortId(note.timestamp)}
                    </span>
                  </div>
                  <p className="text-[#756B7D] leading-relaxed">&ldquo;{note.comment}&rdquo;</p>
                </div>
              ))}
            </section>
          )}
        </div>
      )}

      {/* Chronological Review History Side Drawer */}
      <StepReviewHistoryModal
        isOpen={Boolean(activeHistoryStep)}
        stepReview={activeHistoryStep}
        onClose={() => setHistoryStepNumber(null)}
      />
    </div>
  );
};

export default ReviewFeedbackTab;
