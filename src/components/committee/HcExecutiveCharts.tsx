// src/components/committee/HcExecutiveCharts.tsx
// Executive charts component for Committee HC (Pusat) & Unit Dashboard:
// 1. Tren Aktivitas & Progres Unggah Risalah (Per Bulan) — Vertical Bar Chart
// 2. Perbandingan Performa per Unit Usaha (PIC Unit) — Horizontal Stacked Bar Chart
// 3. Sebaran Progres Circle per Tahapan (Step 0/8 s.d. Step 8/8) — Vertical Bar Chart

import React, { useMemo, useState } from 'react';
import type { GasReviewerCircleItem } from '../../services/gasApi';
import type { HcSlaRules } from '../../types/hcSettings';
import {
  MONTH_OPTIONS_ID,
  type StepBucketKey,
  evaluateCircleHealth,
  getCirclePicUnit
} from './circleHealthUtils';
import { AlertTriangle, TrendingUp } from 'lucide-react';

interface HcExecutiveChartsProps {
  scopedCircles: GasReviewerCircleItem[];
  allCircles: GasReviewerCircleItem[];
  sla: HcSlaRules;
  unitFilter: string;
  isCommitteeHc?: boolean;
  onSelectUnitFilter: (unit: string) => void;
  onSelectStepFilter?: (step: StepBucketKey | 'ALL') => void;
}

export const HcExecutiveCharts: React.FC<HcExecutiveChartsProps> = ({
  scopedCircles,
  sla,
  unitFilter,
  isCommitteeHc = true,
  onSelectUnitFilter,
  onSelectStepFilter
}) => {
  const [hoveredMonthIndex, setHoveredMonthIndex] = useState<number | null>(null);

  // 1. Monthly Risalah Upload Aggregation (Real uploaded evidence files only, deduplicated)
  const monthlyData = useMemo(() => {
    const counts = new Array<number>(12).fill(0);
    const seenParticipationIds = new Set<string>();
    const seenFileKeys = new Set<string>();

    scopedCircles.forEach(circle => {
      const pid = String(circle.participation?.participationId || '').trim();
      if (pid) {
        if (seenParticipationIds.has(pid)) return;
        seenParticipationIds.add(pid);
      }

      if (!Array.isArray(circle.files) || circle.files.length === 0) return;

      circle.files.forEach(file => {
        const stepNum = Number(file.step || 0);
        if (stepNum < 1 || stepNum > 8) return;
        if (!file.uploadedAt) return;

        const uploadedDate = new Date(file.uploadedAt);
        if (Number.isNaN(uploadedDate.getTime())) return;

        const fileKey =
          (file.evidenceId && String(file.evidenceId).trim()) ||
          (file.fileId && String(file.fileId).trim()) ||
          `${pid}|${stepNum}|${file.fileName || ''}|${file.uploadedAt}`;

        if (seenFileKeys.has(fileKey)) return;
        seenFileKeys.add(fileKey);

        const monthIdx = uploadedDate.getMonth();
        if (monthIdx >= 0 && monthIdx < 12) {
          counts[monthIdx] += 1;
        }
      });
    });

    const totalUploads = counts.reduce((sum, val) => sum + val, 0);
    const maxBar = Math.max(0, ...counts);
    const maxScaleY = maxBar > 0 ? maxBar : 4;

    let peakMonthIdx = 0;
    let peakVal = 0;
    counts.forEach((v, idx) => {
      if (v > peakVal) {
        peakVal = v;
        peakMonthIdx = idx;
      }
    });

    // Build 5 evenly spaced Y-axis ticks (100%, 75%, 50%, 25%, 0%) matching plot height
    const rawRatios = [1, 0.75, 0.5, 0.25, 0];
    const usedLabels = new Set<number>();
    const yTicks = rawRatios.map((ratio, idx) => {
      const val = idx === 0 ? maxScaleY : idx === rawRatios.length - 1 ? 0 : Math.round(maxScaleY * ratio);
      const isEndpoint = idx === 0 || idx === rawRatios.length - 1;
      const showLabel = isEndpoint || (!usedLabels.has(val) && val > 0 && val < maxScaleY);
      if (showLabel) usedLabels.add(val);
      return {
        topPct: (1 - ratio) * 100,
        label: showLabel ? String(val) : ''
      };
    });

    return {
      counts,
      totalUploads,
      maxBar,
      maxScaleY,
      yTicks,
      peakMonthName: MONTH_OPTIONS_ID[peakMonthIdx]?.label || 'Januari',
      peakMonthShort: MONTH_OPTIONS_ID[peakMonthIdx]?.short || 'Jan',
      peakVal
    };
  }, [scopedCircles]);

  // 2. Unit Performance Horizontal Stacked Bar Data
  const unitPerformanceData = useMemo(() => {
    const map = new Map<
      string,
      { unit: string; selesai: number; onTrack: number; perluPerhatian: number; terlambat: number; total: number }
    >();

    scopedCircles.forEach(circle => {
      const u = getCirclePicUnit(circle) || 'Support & Others';
      if (!map.has(u)) {
        map.set(u, { unit: u, selesai: 0, onTrack: 0, perluPerhatian: 0, terlambat: 0, total: 0 });
      }
      const entry = map.get(u)!;
      entry.total += 1;
      const h = evaluateCircleHealth(circle, sla);
      if (h.status === 'SELESAI') entry.selesai += 1;
      else if (h.status === 'ON_TRACK') entry.onTrack += 1;
      else if (h.status === 'PERLU_PERHATIAN') entry.perluPerhatian += 1;
      else entry.terlambat += 1;
    });

    const list = Array.from(map.values());
    list.sort((a, b) => {
      if (b.terlambat !== a.terlambat) return b.terlambat - a.terlambat;
      return b.total - a.total;
    });

    return list;
  }, [scopedCircles, sla]);

  // 3. 8-Step Distribution Data (9 buckets: 0/8 up to 8/8)
  const stepDistributionData = useMemo(() => {
    const buckets: { key: StepBucketKey; label: string; subLabel: string; count: number; color: string }[] = [
      { key: '0', label: '0/8', subLabel: 'Belum Mulai', count: 0, color: '#F87171' },
      { key: '1', label: 'Step 1', subLabel: '(Menentukan Tema)', count: 0, color: '#6D28D9' },
      { key: '2', label: 'Step 2', subLabel: '(Analisa Kondisi)', count: 0, color: '#8B5CF6' },
      { key: '3', label: 'Step 3', subLabel: '(Menetapkan Target)', count: 0, color: '#8B5CF6' },
      { key: '4', label: 'Step 4', subLabel: '(Akar Penyebab)', count: 0, color: '#8B5CF6' },
      { key: '5', label: 'Step 5', subLabel: '(Rencana Perbaikan)', count: 0, color: '#8B5CF6' },
      { key: '6', label: 'Step 6', subLabel: '(Penanggulangan)', count: 0, color: '#8B5CF6' },
      { key: '7', label: 'Step 7', subLabel: '(Evaluasi Hasil)', count: 0, color: '#8B5CF6' },
      { key: 'SELESAI', label: '8/8', subLabel: 'Selesai & Lulus', count: 0, color: '#10B981' }
    ];

    const countsMap = new Map<string, number>();
    scopedCircles.forEach(circle => {
      const h = evaluateCircleHealth(circle, sla);
      if (h.status === 'SELESAI') {
        countsMap.set('SELESAI', (countsMap.get('SELESAI') || 0) + 1);
      } else if (h.stepsDone === 0) {
        countsMap.set('0', (countsMap.get('0') || 0) + 1);
      } else {
        const step = Math.min(8, Math.max(1, h.highestStep || h.stepsDone));
        const k = String(step);
        countsMap.set(k, (countsMap.get(k) || 0) + 1);
      }
    });

    buckets.forEach(b => {
      b.count = countsMap.get(b.key) || 0;
    });

    const maxCount = Math.max(1, ...buckets.map(b => b.count));
    return { buckets, maxCount };
  }, [scopedCircles, sla]);

  // Bottleneck counts for alert badge
  const bottleneckAlertInfo = useMemo(() => {
    let step1Count = 0;
    let step0Count = 0;
    scopedCircles.forEach(circle => {
      const h = evaluateCircleHealth(circle, sla);
      if (h.stepsDone === 0) step0Count += 1;
      else if (h.highestStep === 1 || h.stepsDone === 1) step1Count += 1;
    });
    return { step1Count, step0Count };
  }, [scopedCircles, sla]);

  return (
    <div className="space-y-4">
      {/* ================= BARIS 1: GRID 2 KOLOM SEJAJAR (atau penuh untuk Komite Unit) ================= */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* 1. Kartu Kiri: Tren Aktivitas & Progres Unggah Risalah (Per Bulan) — Vertical Bar Chart */}
        <div className={`${isCommitteeHc ? 'xl:col-span-6' : 'xl:col-span-12'} bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 flex flex-col justify-between`}>
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-[#241B2B]">
                Tren Aktivitas &amp; Progres Unggah Risalah (Per Bulan)
              </h3>
              <p className="text-xs text-[#756B7D] mt-0.5">
                Volume unggah risalah baru per bulan
              </p>
            </div>
            <div className="hidden sm:flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 py-1.5 text-[11px] text-[#4B1C75] font-medium shadow-2xs shrink-0">
              <TrendingUp className="h-3.5 w-3.5 text-[#8B3FC7]" />
              {monthlyData.totalUploads > 0 ? (
                <span>
                  Puncak {monthlyData.peakMonthShort}:{' '}
                  <strong className="font-bold tabular-nums">{monthlyData.peakVal}</strong> unggahan
                </span>
              ) : (
                <span>Belum ada unggahan risalah</span>
              )}
            </div>
          </div>

          {/* Plot Area (terpisah dari label angka di atas batang & label bulan di bawah) */}
          <div className="pt-7 pb-1">
            <div className="flex items-stretch gap-2">
              {/* Main Bar Plot Box: tinggi eksak 180px agar 100% batang tepat menyentuh garis atas */}
              <div className="relative flex-1 h-[180px]">
                {/* Horizontal Dashed Gridlines (0%, 25%, 50%, 75%, 100%) */}
                <div className="absolute inset-0 pointer-events-none">
                  {monthlyData.yTicks.map((tick, idx) => (
                    <div
                      key={idx}
                      style={{ top: `${tick.topPct}%` }}
                      className={`absolute inset-x-0 ${
                        idx === monthlyData.yTicks.length - 1
                          ? 'border-t border-slate-200'
                          : 'border-t border-dashed border-slate-200/90'
                      }`}
                    />
                  ))}
                </div>

                {/* 12 Vertical Bars */}
                <div className="relative z-10 grid grid-cols-12 gap-1.5 sm:gap-2 h-full">
                  {MONTH_OPTIONS_ID.map((mo, idx) => {
                    const barVal = monthlyData.counts[idx] || 0;
                    const barHeightPct =
                      barVal > 0 ? (barVal / monthlyData.maxScaleY) * 100 : 0;
                    const isHovered = hoveredMonthIndex === idx;
                    const tooltipAlign =
                      idx <= 1
                        ? 'left-0'
                        : idx >= 10
                        ? 'right-0'
                        : 'left-1/2 -translate-x-1/2';

                    return (
                      <div
                        key={mo.value}
                        onMouseEnter={() => setHoveredMonthIndex(idx)}
                        onMouseLeave={() => setHoveredMonthIndex(null)}
                        className="relative h-full flex items-end justify-center group cursor-pointer"
                      >
                        {/* Bar container positioned strictly at (barVal / maxScaleY) * 100% */}
                        <div
                          style={{ height: `${barHeightPct}%` }}
                          className="relative w-full max-w-[28px] flex items-end justify-center transition-all duration-300"
                        >
                          {/* Hover Tooltip */}
                          {isHovered && (
                            <div
                              className={`absolute bottom-full ${tooltipAlign} mb-6 z-30 bg-[#241B2B] text-white text-[10.5px] rounded-lg px-2.5 py-1.5 shadow-xl whitespace-nowrap pointer-events-none`}
                            >
                              <div className="font-bold">{mo.label}</div>
                              <div className="tabular-nums text-white/90">
                                Unggah Risalah: <strong className="text-white">{barVal}</strong> file
                              </div>
                            </div>
                          )}

                          {/* Value Label di luar tinggi batang (tepat di atas batang) */}
                          <span
                            className={`absolute bottom-full left-1/2 -translate-x-1/2 mb-1 text-[10px] font-bold tabular-nums leading-none whitespace-nowrap transition-transform group-hover:scale-110 ${
                              barVal > 0 ? 'text-[#4B1C75]' : 'text-slate-400'
                            }`}
                          >
                            {barVal}
                          </span>

                          {/* Vertical Purple Bar */}
                          {barVal > 0 && (
                            <div
                              className={`w-full h-full rounded-t-md transition-colors shadow-xs ${
                                isHovered ? 'bg-[#7C3AED]' : 'bg-[#6D28D9]'
                              }`}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Y-Axis Scale Labels (sejajar eksak dengan garis grid horizontal) */}
              <div className="relative w-9 shrink-0 h-[180px] select-none pointer-events-none">
                {monthlyData.yTicks.map((tick, idx) =>
                  tick.label ? (
                    <span
                      key={idx}
                      style={{ top: `${tick.topPct}%` }}
                      className="absolute right-0 -translate-y-1/2 text-[10px] font-medium text-slate-400 tabular-nums leading-none"
                    >
                      {tick.label}
                    </span>
                  ) : null
                )}
              </div>
            </div>

            {/* X-Axis Month Labels Row */}
            <div className="flex items-center gap-2 mt-2">
              <div className="grid grid-cols-12 gap-1.5 sm:gap-2 flex-1">
                {MONTH_OPTIONS_ID.map((mo, idx) => (
                  <span
                    key={mo.value}
                    className={`text-[11px] font-medium truncate w-full text-center transition-colors ${
                      hoveredMonthIndex === idx ? 'text-[#4B1C75] font-bold' : 'text-slate-600'
                    }`}
                  >
                    {mo.short}
                  </span>
                ))}
              </div>
              <div className="w-9 shrink-0" aria-hidden="true" />
            </div>
          </div>

          <div className="pt-3 mt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-700">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-xs bg-[#6D28D9] inline-block" />
              <span>Unggah Risalah Baru (Batang Ungu)</span>
            </div>
            <span className="text-[11px] text-slate-500 tabular-nums">
              Total: <strong className="font-bold text-[#241B2B]">{monthlyData.totalUploads}</strong> file risalah
            </span>
          </div>
        </div>

        {/* 2. Kartu Kanan: Perbandingan Performa per Unit Usaha (PIC Unit) — Hanya untuk Committee HC */}
        {isCommitteeHc && (
        <div className="xl:col-span-6 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-[#241B2B]">
                Perbandingan Performa per Unit Usaha (PIC Unit)
              </h3>
              <p className="text-xs text-[#756B7D] mt-0.5">
                Urutan unit berdasarkan jumlah kasus Terlambat terbanyak
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#10B981]" /> Selesai
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#6D28D9]" /> On Track
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#F59E0B]" /> Perlu Perhatian
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#EF4444]" /> Terlambat
              </span>
            </div>
          </div>

          <div className="space-y-3.5 overflow-y-auto max-h-[260px] pr-1">
            {unitPerformanceData.map(item => {
              const total = Math.max(1, item.total);
              const pSelesai = (item.selesai / total) * 100;
              const pOnTrack = (item.onTrack / total) * 100;
              const pPerhatian = (item.perluPerhatian / total) * 100;
              const pTerlambat = (item.terlambat / total) * 100;
              const isSelected = unitFilter.toUpperCase() === item.unit.toUpperCase();

              return (
                <div
                  key={item.unit}
                  onClick={() => {
                    if (isSelected) onSelectUnitFilter('ALL');
                    else onSelectUnitFilter(item.unit);
                  }}
                  className={`flex items-center gap-3 p-1.5 rounded-xl cursor-pointer transition-colors ${
                    isSelected ? 'bg-[#F1EAF8] ring-1 ring-[#8B3FC7]' : 'hover:bg-slate-50'
                  }`}
                  title={`Klik untuk memfilter unit ${item.unit}`}
                >
                  <div className="w-32 sm:w-36 text-xs font-semibold text-slate-700 text-right truncate">
                    {item.unit}
                  </div>

                  <div className="flex-1 h-6 bg-slate-100 rounded-md overflow-hidden flex items-center p-[2px] gap-[2px]">
                    {item.selesai > 0 && (
                      <div
                        style={{ width: `${pSelesai}%` }}
                        className="h-full bg-[#10B981] rounded-xs flex items-center justify-center text-[10px] font-bold text-white transition-all"
                      >
                        {pSelesai >= 7 ? item.selesai : ''}
                      </div>
                    )}
                    {item.onTrack > 0 && (
                      <div
                        style={{ width: `${pOnTrack}%` }}
                        className="h-full bg-[#6D28D9] rounded-xs flex items-center justify-center text-[10px] font-bold text-white transition-all"
                      >
                        {pOnTrack >= 7 ? item.onTrack : ''}
                      </div>
                    )}
                    {item.perluPerhatian > 0 && (
                      <div
                        style={{ width: `${pPerhatian}%` }}
                        className="h-full bg-[#F59E0B] rounded-xs flex items-center justify-center text-[10px] font-bold text-white transition-all"
                      >
                        {pPerhatian >= 7 ? item.perluPerhatian : ''}
                      </div>
                    )}
                    {item.terlambat > 0 && (
                      <div
                        style={{ width: `${pTerlambat}%` }}
                        className="h-full bg-[#EF4444] rounded-xs flex items-center justify-center text-[10px] font-bold text-white transition-all"
                      >
                        {pTerlambat >= 7 ? item.terlambat : ''}
                      </div>
                    )}
                  </div>

                  <div className="w-8 text-xs font-extrabold text-slate-800 text-right tabular-nums">
                    {item.total}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>Tips: Klik pada baris unit usaha untuk memfilter data dashboard lintas unit.</span>
            <span className="font-semibold text-[#4B1C75]">{unitPerformanceData.length} Unit Usaha Aktif</span>
          </div>
        </div>
        )}
      </div>

      {/* ================= BARIS 2: SEBARAN PROGRES CIRCLE PER TAHAPAN ================= */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-[#241B2B]">
              Sebaran Progres Circle per Tahapan (Step 0/8 s.d. Step 8/8)
            </h3>
            <p className="text-xs text-[#756B7D] mt-0.5">
              Distribusi jumlah circle aktif yang berada pada masing-masing tahapan siklus PDCA QCC
            </p>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-medium text-amber-800">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
            <span>
              ⚠ Bottleneck Terdeteksi: <strong className="font-bold">{bottleneckAlertInfo.step1Count}</strong> Circle di Step 1 &amp; <strong className="font-bold">{bottleneckAlertInfo.step0Count}</strong> Circle di Step 0/8
            </span>
          </div>
        </div>

        <div className="relative pt-6 pb-2 min-h-[220px] flex flex-col justify-end">
          <div className="absolute inset-x-0 top-6 bottom-12 flex flex-col justify-between pointer-events-none opacity-40">
            {[1, 0.66, 0.33, 0].map((ratio, idx) => (
              <div key={idx} className="w-full border-b border-dashed border-slate-200" />
            ))}
          </div>

          <div className="relative z-10 grid grid-cols-3 sm:grid-cols-9 gap-2 sm:gap-3 items-end h-[150px]">
            {stepDistributionData.buckets.map(b => {
              const heightPct =
                b.count > 0
                  ? Math.max(12, Math.round((b.count / Math.max(1, stepDistributionData.maxCount * 1.15)) * 100))
                  : 0;
              const isClickable = Boolean(onSelectStepFilter);

              return (
                <div
                  key={b.key}
                  onClick={isClickable ? () => onSelectStepFilter!(b.key) : undefined}
                  title={isClickable ? `Klik untuk melihat daftar Circle di ${b.label}` : undefined}
                  className={`flex flex-col items-center justify-end h-full group ${
                    isClickable ? 'cursor-pointer' : 'cursor-default'
                  }`}
                >
                  <span
                    className={`text-xs font-extrabold mb-1.5 tabular-nums transition-transform group-hover:scale-110 ${
                      b.count > 0 ? 'text-[#241B2B]' : 'text-slate-400'
                    }`}
                  >
                    {b.count}
                  </span>

                  {b.count > 0 ? (
                    <div
                      style={{
                        height: `${heightPct}%`,
                        backgroundColor: b.color
                      }}
                      className="w-full max-w-[44px] rounded-t-lg transition-all group-hover:brightness-110 shadow-xs"
                    />
                  ) : null}

                  <div
                    className={`w-full h-1 bg-slate-200 rounded-full mt-1 transition-colors ${
                      isClickable ? 'group-hover:bg-[#8B3FC7]' : ''
                    }`}
                  />

                  <div className="mt-2 text-center w-full">
                    <div className="text-xs font-bold text-slate-800 truncate">{b.label}</div>
                    <div className="text-[10px] text-slate-500 truncate">{b.subLabel}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
