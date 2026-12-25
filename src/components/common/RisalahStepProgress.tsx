import React, { useMemo } from 'react';
import { resolveCanonicalStepStatus } from '../../services/realtimeStatusSync';
import type { NormalizedStepStatusDisplay } from '../../types/risalahDomain';
import {
  calculateApprovedProgressPct,
  formatProgressPct
} from '../../utils/risalahDocumentVersioning';

export const CANONICAL_STEP_TITLES: Record<number, string> = {
  1: 'Menentukan Tema',
  2: 'Analisis Kondisi yang Ada',
  3: 'Menetapkan Target',
  4: 'Analisis Sebab Akibat',
  5: 'Rencana Penanggulangan',
  6: 'Penerapan Program',
  7: 'Evaluasi Hasil',
  8: 'Standarisasi dan Rencana ke Depan'
};

export interface RisalahStepProgressItem {
  step: number;
  title?: string;
  rawStatus: string | null | undefined;
}

export interface NormalizedProgressStep {
  step: number;
  title: string;
  resolved: NormalizedStepStatusDisplay;
  visualKey: 'APPROVED' | 'BELUM_DIREVIEW' | 'REVISI' | 'BELUM_SUBMIT';
  barClass: string;
  pillClass: string;
  tooltip: string;
}

export interface StepProgressMetrics {
  normalizedSteps: NormalizedProgressStep[];
  submittedCount: number;
  approvedCount: number;
  awaitingReviewCount: number;
  revisionCount: number;
  notSubmittedCount: number;
  approvedPercent: number;
  submittedPercent: number;
  firstAwaitingStep: number | null;
  firstRevisionStep: number | null;
  isAllApproved: boolean;
  isAllBelumSubmit: boolean;
}

export type RisalahProgressColorMode = 'default' | 'circle-3state';

export function computeStepProgressMetrics(
  steps: RisalahStepProgressItem[],
  colorMode: RisalahProgressColorMode = 'default'
): StepProgressMetrics {
  const byStep = new Map<number, RisalahStepProgressItem>();
  (steps || []).forEach(item => {
    const stepNum = Number(item.step);
    if (stepNum >= 1 && stepNum <= 8) {
      byStep.set(stepNum, item);
    }
  });

  let submittedCount = 0;
  let approvedCount = 0;
  let awaitingReviewCount = 0;
  let revisionCount = 0;
  let notSubmittedCount = 0;
  let firstAwaitingStep: number | null = null;
  let firstRevisionStep: number | null = null;

  const normalizedSteps: NormalizedProgressStep[] = [];

  for (let stepNum = 1; stepNum <= 8; stepNum += 1) {
    const entry = byStep.get(stepNum);
    const title = entry?.title || CANONICAL_STEP_TITLES[stepNum] || `Step ${stepNum}`;
    const resolved = resolveCanonicalStepStatus(entry?.rawStatus);

    let visualKey: NormalizedProgressStep['visualKey'];
    let barClass: string;
    let pillClass: string;

    if (resolved.status === 'APPROVED') {
      visualKey = 'APPROVED';
      approvedCount += 1;
      submittedCount += 1;
      barClass = 'bg-emerald-500';
      pillClass =
        'bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100 hover:border-emerald-400';
    } else if (resolved.status === 'BELUM_APPROVE' && resolved.subStatus === 'REVISI') {
      visualKey = 'REVISI';
      revisionCount += 1;
      submittedCount += 1;
      if (firstRevisionStep === null) firstRevisionStep = stepNum;
      barClass = 'bg-amber-500';
      pillClass =
        'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100 hover:border-amber-400';
    } else if (resolved.status === 'BELUM_APPROVE') {
      visualKey = 'BELUM_DIREVIEW';
      awaitingReviewCount += 1;
      submittedCount += 1;
      if (firstAwaitingStep === null) firstAwaitingStep = stepNum;
      if (colorMode === 'circle-3state') {
        barClass = 'bg-amber-500';
        pillClass =
          'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100 hover:border-amber-400';
      } else {
        barClass = 'bg-[#8B3FC7]';
        pillClass =
          'bg-[#F3EAF9] border-[#DDC9EB] text-[#4B1C75] hover:bg-[#EAE0F6] hover:border-[#C5A4DD]';
      }
    } else {
      visualKey = 'BELUM_SUBMIT';
      notSubmittedCount += 1;
      barClass = 'bg-slate-200';
      pillClass =
        'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100 hover:border-slate-300';
    }

    normalizedSteps.push({
      step: stepNum,
      title,
      resolved,
      visualKey,
      barClass,
      pillClass,
      tooltip: `Step ${stepNum} - ${title}: ${resolved.combinedLabel}`
    });
  }

  return {
    normalizedSteps,
    submittedCount,
    approvedCount,
    awaitingReviewCount,
    revisionCount,
    notSubmittedCount,
    approvedPercent: calculateApprovedProgressPct(approvedCount),
    submittedPercent: Math.round((submittedCount / 8) * 100),
    firstAwaitingStep,
    firstRevisionStep,
    isAllApproved: approvedCount === 8,
    isAllBelumSubmit: submittedCount === 0
  };
}

export interface RisalahStepProgressProps {
  steps: RisalahStepProgressItem[];
  variant?: 'default' | 'compact';
  colorMode?: RisalahProgressColorMode;
  headerLeft?: React.ReactNode;
  showLegend?: boolean;
  showStepLabels?: boolean;
  hideCounts?: boolean;
  hideMetricsHeader?: boolean;
  onSelectStep?: (stepNumber: number) => void;
  className?: string;
}

export const RisalahStepProgress: React.FC<RisalahStepProgressProps> = ({
  steps,
  variant = 'default',
  colorMode = 'default',
  headerLeft,
  showLegend,
  showStepLabels = true,
  hideCounts = false,
  hideMetricsHeader = false,
  onSelectStep,
  className = ''
}) => {
  const metrics = useMemo(() => computeStepProgressMetrics(steps, colorMode), [steps, colorMode]);
  const isCompact = variant === 'compact';
  const shouldShowLegend = showLegend ?? !isCompact;

  const percentColorClass =
    colorMode === 'circle-3state'
      ? metrics.approvedCount > 0
        ? 'text-emerald-600'
        : metrics.submittedCount > 0
          ? 'text-amber-600'
          : 'text-slate-500'
      : metrics.isAllApproved
        ? 'text-emerald-600'
        : metrics.approvedCount > 0
          ? 'text-[#8B3FC7]'
          : 'text-slate-500';

  const handleStepClick = (e: React.MouseEvent<HTMLButtonElement>, stepNum: number) => {
    e.stopPropagation();
    onSelectStep?.(stepNum);
  };

  const segmentHeightClass = hideMetricsHeader ? 'h-2.5' : isCompact ? 'h-2' : 'h-2.5';
  const barGridClass = hideMetricsHeader
    ? 'gap-1.5'
    : isCompact
      ? 'gap-1'
      : hideCounts
        ? 'gap-1.5 mt-[18px]'
        : 'gap-1.5 mt-4';

  return (
    <div className={`w-full ${className}`}>
      {/* Dual Metric Row */}
      {!hideMetricsHeader &&
        (isCompact ? (
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 mb-1.5">
            <div className="flex items-baseline gap-1.5 min-w-0">
              <span className={`text-[13px] font-extrabold tabular-nums leading-none ${percentColorClass}`}>
                {formatProgressPct(metrics.approvedPercent)}
              </span>
              {!hideCounts && (
                <span
                  className={`text-[11px] font-semibold tabular-nums whitespace-nowrap ${
                    metrics.isAllApproved ? 'text-emerald-700' : 'text-slate-700'
                  }`}
                >
                  {metrics.approvedCount}/8 Approved
                </span>
              )}
            </div>
            {!hideCounts && (
              <span className="text-[10.5px] font-medium text-slate-500 tabular-nums whitespace-nowrap">
                {metrics.submittedCount}/8 disubmit
              </span>
            )}
          </div>
        ) : (
          <div className={`flex justify-between gap-4 ${hideCounts ? 'items-center' : 'items-start'}`}>
            {headerLeft ? <div className="min-w-0 flex-1">{headerLeft}</div> : <div />}
            <div className="text-right shrink-0">
              <div
                className={`text-[24px] sm:text-[28px] font-bold leading-[1.1] tabular-nums ${percentColorClass}`}
              >
                {formatProgressPct(metrics.approvedPercent)}
              </div>
              {!hideCounts && (
                <>
                  <p
                    className={`mt-1 text-[12px] sm:text-[13.5px] font-semibold leading-[1.35] tabular-nums ${
                      metrics.isAllApproved ? 'text-emerald-700' : 'text-slate-700'
                    }`}
                  >
                    {metrics.approvedCount}/8 Approved
                  </p>
                  <p className="text-[11px] sm:text-[12px] font-medium text-slate-500 leading-[1.3] tabular-nums">
                    {metrics.submittedCount}/8 disubmit
                  </p>
                </>
              )}
            </div>
          </div>
        ))}

      {/* Multi-Segment 8-Step Progress Bar */}
      <div
        className={`grid grid-cols-8 ${barGridClass}`}
        role="progressbar"
        aria-valuenow={metrics.approvedPercent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Progres ${formatProgressPct(metrics.approvedPercent)} (${metrics.approvedCount} dari 8 Step Lulus Review, ${metrics.submittedCount} dari 8 disubmit)`}
      >
        {metrics.normalizedSteps.map(s =>
          !showStepLabels && onSelectStep ? (
            <button
              key={s.step}
              type="button"
              title={s.tooltip}
              aria-label={s.tooltip}
              onClick={e => handleStepClick(e, s.step)}
              className={`${segmentHeightClass} rounded-full transition-all duration-200 hover:opacity-85 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3FC7] focus-visible:ring-offset-1 cursor-pointer ${s.barClass}`}
            />
          ) : (
            <div
              key={s.step}
              title={s.tooltip}
              className={`${segmentHeightClass} rounded-full transition-colors duration-300 ${s.barClass}`}
            />
          )
        )}
      </div>

      {/* Mini Step Tracker S1..S8 (Optional — hidden in Circle Workspace Overview) */}
      {showStepLabels && (
        <div
          className={`grid grid-cols-8 ${isCompact ? 'gap-1 mt-1.5' : 'gap-1.5 mt-2.5'}`}
          aria-label="Navigasi cepat status Step 1 sampai Step 8"
        >
          {metrics.normalizedSteps.map(s => {
            const isInteractive = Boolean(onSelectStep);
            const baseClasses = `inline-flex items-center justify-center rounded-md border font-bold tabular-nums transition-colors focus:outline-hidden focus-visible:ring-2 focus-visible:ring-[#8B3FC7] ${
              isCompact ? 'h-5 text-[9.5px] leading-none px-0.5' : 'h-7 text-[11px] px-1'
            } ${s.pillClass}`;

            if (isInteractive) {
              return (
                <button
                  key={s.step}
                  type="button"
                  title={s.tooltip}
                  aria-label={s.tooltip}
                  onClick={e => handleStepClick(e, s.step)}
                  className={`${baseClasses} cursor-pointer`}
                >
                  S{s.step}
                </button>
              );
            }

            return (
              <span key={s.step} title={s.tooltip} className={baseClasses}>
                S{s.step}
              </span>
            );
          })}
        </div>
      )}

      {/* Optional Legend (default variant) */}
      {shouldShowLegend &&
        (colorMode === 'circle-3state' ? (
          <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px] font-medium text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
              <span>Approve</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
              <span>Belum Direview / Revisi</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-slate-200 shrink-0" aria-hidden="true" />
              <span>Belum Unggah</span>
            </span>
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11px] font-medium text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
              <span>Approved</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#8B3FC7] shrink-0" aria-hidden="true" />
              <span>Belum Direview</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
              <span>Revisi</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-slate-200 shrink-0" aria-hidden="true" />
              <span>Belum Submit</span>
            </span>
          </div>
        ))}
    </div>
  );
};
