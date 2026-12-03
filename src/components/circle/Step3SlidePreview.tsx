import React, { useMemo } from 'react';
import { TrendingDown, TrendingUp, Target, Calendar, CheckCircle2, Award } from 'lucide-react';
import { RisalahSlide } from './Step1SlidePreview';
import { Step3TargetTrendChart, BaselinePeriodItem } from './Step3TargetTrendChart';

export interface Slide3TargetPlanProps {
  slide: RisalahSlide;
  slideIndex: number;
  totalSlides: number;
  documentTitle: string;
  documentTheme: string;
  circleName?: string;
  targetMetric: string;
  targetUnit: string;
  targetDirection: string;
  targetGoal: string;
  targetPeriod: string;
  targetPeriodLabel?: string;
  timeScale?: string;
  targetBasis: string;
  targetMethod: string;
  periods: BaselinePeriodItem[];
}

export const Slide3TargetPlan: React.FC<Slide3TargetPlanProps> = ({
  targetMetric,
  targetUnit,
  targetDirection,
  targetGoal,
  targetPeriod,
  targetPeriodLabel,
  timeScale = 'Bulan',
  targetBasis,
  targetMethod,
  periods
}) => {
  // Baseline stats
  const { avg, minVal, maxVal, filledCount, totalCount } = useMemo(() => {
    const valid = periods
      .map(p => (p.value ?? '').trim())
      .filter(v => v !== '' && Number.isFinite(Number(v)))
      .map(Number);
    if (valid.length === 0) {
      return { avg: null, minVal: null, maxVal: null, filledCount: 0, totalCount: periods.length };
    }
    const sum = valid.reduce((a, b) => a + b, 0);
    return {
      avg: sum / valid.length,
      minVal: Math.min(...valid),
      maxVal: Math.max(...valid),
      filledCount: valid.length,
      totalCount: periods.length
    };
  }, [periods]);

  const targetNum = useMemo(() => {
    const trimmed = (targetGoal ?? '').trim();
    return trimmed !== '' && Number.isFinite(Number(trimmed)) ? Number(trimmed) : null;
  }, [targetGoal]);

  const isDecreasing = targetDirection === 'Semakin rendah semakin baik';

  // Delta calculation
  const deltaPct = useMemo(() => {
    if (avg === null || targetNum === null || avg === 0) return null;
    if (isDecreasing) {
      return ((avg - targetNum) / avg) * 100;
    } else {
      return ((targetNum - avg) / avg) * 100;
    }
  }, [avg, targetNum, isDecreasing]);

  return (
    <div className="h-full flex flex-col justify-between overflow-hidden text-[#1E293B]">
      {/* 2-Column Balanced Presentation Grid */}
      <div className="grid grid-cols-12 gap-[2.5%] h-full min-h-0 items-stretch">
        {/* Left Column: Interactive Trend Chart (60% width) */}
        <div className="col-span-7 flex flex-col justify-between rounded-xl border border-[#CBD5E1] bg-white p-[2.5%] shadow-xs min-h-0">
          <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-[1.5%]">
            <div className="flex items-center gap-1.5">
              <Target className="h-3.5 w-3.5 text-[#008FA8]" />
              <h4 className="text-[clamp(10px,1.1vw,14px)] font-bold text-[#1E293B]">
                Tren Baseline & Target Sasaran
              </h4>
            </div>
            <span className="text-[clamp(7px,0.75vw,10px)] font-semibold text-[#64748B]">
              {filledCount}/{totalCount} Periode Terisi
            </span>
          </div>

          <div className="flex-1 min-h-0 py-[1%] flex items-center justify-center">
            <Step3TargetTrendChart
              metric={targetMetric || 'Indikator Utama'}
              unit={targetUnit || ''}
              direction={targetDirection}
              periods={periods}
              targetValue={targetGoal}
              targetPeriod={targetPeriod}
              targetPeriodLabel={targetPeriodLabel}
              timeScale={timeScale}
              isCompact={true}
              className="border-0 p-0 shadow-none w-full"
            />
          </div>

          <div className="rounded-lg bg-[#F8FAFC] px-2.5 py-1.5 text-[clamp(6.5px,0.7vw,9px)] text-[#64748B] flex items-center justify-between">
            <span>Rentang Nilai Baseline: Min {minVal !== null ? minVal.toLocaleString('id-ID') : '—'} · Max {maxVal !== null ? maxVal.toLocaleString('id-ID') : '—'} {targetUnit}</span>
            <span className="font-semibold text-[#006F80]">Kondisi Sebelum Perbaikan</span>
          </div>
        </div>

        {/* Right Column: Executive Summary Cards (40% width) */}
        <div className="col-span-5 flex flex-col justify-between gap-[2%] min-h-0">
          {/* Card 1: Indikator & Arah KPI */}
          <div className="rounded-xl border border-[#CBD5E1] bg-linear-to-br from-[#F8FAFC] to-white p-[3%] shadow-2xs">
            <div className="text-[clamp(7px,0.7vw,9.5px)] font-bold uppercase tracking-wider text-[#64748B]">
              Indikator Kinerja Utama
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <h4 className="text-[clamp(11px,1.25vw,16px)] font-black text-[#0F172A] truncate">
                {targetMetric || 'Belum diisi'}
              </h4>
              {targetUnit && (
                <span className="shrink-0 rounded-md bg-[#E2E8F0] px-1.5 py-0.5 text-[clamp(7.5px,0.8vw,10px)] font-bold text-[#334155]">
                  {targetUnit}
                </span>
              )}
            </div>

            <div className="mt-1.5 flex items-center gap-1.5">
              <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[clamp(7px,0.75vw,9.5px)] font-bold ${
                isDecreasing ? 'bg-teal-50 text-teal-800 border border-teal-200' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              }`}>
                {isDecreasing ? <TrendingDown className="h-3 w-3" /> : <TrendingUp className="h-3 w-3" />}
                <span>{targetDirection || 'Semakin rendah semakin baik'}</span>
              </span>
            </div>
          </div>

          {/* Card 2: Baseline vs Target Comparison Tiles */}
          <div className="rounded-xl border border-[#B8E2E8] bg-[#F0FAFB]/70 p-[3%] shadow-2xs">
            <div className="text-[clamp(7px,0.7vw,9.5px)] font-bold uppercase tracking-wider text-[#006F80] mb-1.5">
              Target Kuantitatif QCC
            </div>

            <div className="grid grid-cols-2 gap-2">
              {/* Baseline Tile */}
              <div className="rounded-lg border border-[#DCE5EC] bg-white p-2">
                <span className="block text-[clamp(6.5px,0.7vw,9px)] font-semibold text-[#64748B]">
                  Baseline Rata-rata
                </span>
                <span className="mt-0.5 block text-[clamp(12px,1.4vw,18px)] font-extrabold text-[#334155]">
                  {avg !== null ? avg.toFixed(1) : '—'}{' '}
                  <span className="text-[0.65em] font-bold text-[#64748B]">{targetUnit}</span>
                </span>
              </div>

              {/* Target Tile */}
              <div className="rounded-lg border border-emerald-300 bg-emerald-50/80 p-2">
                <span className="block text-[clamp(6.5px,0.7vw,9px)] font-bold text-emerald-800">
                  Target Sasaran
                </span>
                <span className="mt-0.5 block text-[clamp(12px,1.4vw,18px)] font-black text-emerald-900">
                  {targetNum !== null ? targetNum.toLocaleString('id-ID') : '—'}{' '}
                  <span className="text-[0.65em] font-bold text-emerald-700">{targetUnit}</span>
                </span>
              </div>
            </div>

            {/* Improvement Delta Badge */}
            {deltaPct !== null && (
              <div className="mt-2 flex items-center justify-between rounded-lg bg-white border border-[#DCE5EC] px-2.5 py-1.5 text-[clamp(7.5px,0.8vw,10.5px)]">
                <span className="font-semibold text-[#475569]">
                  Rencana Peningkatan:
                </span>
                <span className={`font-black ${deltaPct >= 0 ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {isDecreasing ? `↓ Penurunan ${Math.abs(deltaPct).toFixed(1)}%` : `↑ Peningkatan ${Math.abs(deltaPct).toFixed(1)}%`}
                </span>
              </div>
            )}

            {/* Target Period */}
            {targetPeriod && (
              <div className="mt-1.5 flex items-center gap-1 text-[clamp(6.5px,0.7vw,9px)] text-[#006F80] font-medium">
                <Calendar className="h-3 w-3 shrink-0" />
                <span>Target jatuh tempo pada <strong>{targetPeriodLabel || targetPeriod}</strong></span>
              </div>
            )}
          </div>

          {/* Card 3: Landasan & Rationale SMART */}
          <div className="rounded-xl border border-[#CBD5E1] bg-white p-[3%] shadow-2xs flex-1 flex flex-col justify-between min-h-0">
            <div>
              <div className="flex items-center justify-between gap-1 mb-1">
                <span className="text-[clamp(7px,0.7vw,9.5px)] font-bold uppercase tracking-wider text-[#64748B]">
                  Landasan & Justifikasi
                </span>
                <span className="inline-flex items-center gap-1 rounded bg-[#E8F7F9] px-1.5 py-0.5 text-[clamp(6.5px,0.7vw,9px)] font-bold text-[#006F80]">
                  <Award className="h-3 w-3" />
                  {targetBasis || 'Tren Historis'}
                </span>
              </div>

              <p className="line-clamp-3 text-[clamp(7.5px,0.78vw,10.5px)] leading-relaxed text-[#475569]">
                {targetMethod || 'Justifikasi target berdasarkan analisis SMART, tren historis, serta kesepakatan bersama anggota circle.'}
              </p>
            </div>

            <div className="mt-1 border-t border-[#F1F5F9] pt-1 flex items-center gap-1 text-[clamp(6.5px,0.7vw,8.5px)] text-emerald-700 font-semibold">
              <CheckCircle2 className="h-3 w-3" />
              <span>Target disepakati terukur, realistis, dan berorientasi hasil</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
