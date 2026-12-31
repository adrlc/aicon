// src/components/committee/HcExecutiveCharts.tsx
// Executive charts component for Committee HC (Pusat) & Unit Dashboard:
// 1. Perbandingan Performa per Unit Usaha (PIC Unit) — 2-segment summary (Sudah Selesai 8/8 vs Belum Selesai) + Detail Pop-Up Modal (4-status SLA breakdown)
// 2. Sebaran Progres Circle per Tahapan (Step 0/8 s.d. Step 8/8) — Vertical Bar Chart

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import type { GasReviewerCircleItem } from '../../services/gasApi';
import type { HcQccSettings } from '../../types/hcSettings';
import {
  STEP_TITLES,
  type StepBucketKey,
  evaluateCircleHealth,
  getCirclePicUnit,
  getCircleStepBucket
} from './circleHealthUtils';
import {
  AlertTriangle,
  BarChart2,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  User,
  X
} from 'lucide-react';

interface HcExecutiveChartsProps {
  scopedCircles: GasReviewerCircleItem[];
  allCircles: GasReviewerCircleItem[];
  settings: HcQccSettings;
  unitFilter: string;
  isCommitteeHc?: boolean;
  copiedPid?: string | null;
  onSelectUnitFilter: (unit: string) => void;
  onSelectStepFilter?: (step: StepBucketKey | 'ALL') => void;
  onOpenCircleDetail?: (pid: string) => void;
  onCopyWaReminder?: (circle: GasReviewerCircleItem, e?: React.MouseEvent) => void;
}

export const HcExecutiveCharts: React.FC<HcExecutiveChartsProps> = ({
  scopedCircles,
  settings,
  unitFilter,
  isCommitteeHc = true,
  copiedPid = null,
  onSelectUnitFilter,
  onSelectStepFilter,
  onOpenCircleDetail,
  onCopyWaReminder
}) => {
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [modalSelectedUnit, setModalSelectedUnit] = useState<string | null>(null);
  const [hoveredBucketKey, setHoveredBucketKey] = useState<StepBucketKey | null>(null);

  // Close Detail Pop-Up Modal on Escape key & lock background scroll while open
  useEffect(() => {
    if (!isDetailModalOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsDetailModalOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDetailModalOpen]);

  // 1. Unit Performance Horizontal Stacked Bar Data (3-status: Selesai, On Track, Terlambat)
  const unitPerformanceData = useMemo(() => {
    const map = new Map<
      string,
      {
        unit: string;
        selesai: number;
        belumSelesai: number;
        onTrack: number;
        terlambat: number;
        total: number;
      }
    >();

    scopedCircles.forEach(circle => {
      const u = getCirclePicUnit(circle) || 'Support & Others';
      if (!map.has(u)) {
        map.set(u, {
          unit: u,
          selesai: 0,
          belumSelesai: 0,
          onTrack: 0,
          terlambat: 0,
          total: 0
        });
      }
      const entry = map.get(u)!;
      entry.total += 1;
      const h = evaluateCircleHealth(circle, settings);
      if (h.status === 'SELESAI') {
        entry.selesai += 1;
      } else {
        entry.belumSelesai += 1;
        if (h.status === 'ON_TRACK') entry.onTrack += 1;
        else entry.terlambat += 1;
      }
    });

    const list = Array.from(map.values());
    list.sort((a, b) => {
      if (b.terlambat !== a.terlambat) return b.terlambat - a.terlambat;
      return b.total - a.total;
    });

    return list;
  }, [scopedCircles, settings]);

  // Auto-select active unit inside Detail Modal whenever opened
  useEffect(() => {
    if (!isDetailModalOpen) return;
    if (unitFilter !== 'ALL') {
      setModalSelectedUnit(unitFilter);
    } else if (unitPerformanceData.length > 0) {
      setModalSelectedUnit(prev =>
        prev && unitPerformanceData.some(u => u.unit.toUpperCase() === prev.toUpperCase())
          ? prev
          : unitPerformanceData[0].unit
      );
    } else {
      setModalSelectedUnit(null);
    }
  }, [isDetailModalOpen, unitFilter, unitPerformanceData]);

  // Circles & PIC metadata for the currently inspected unit in the Detail Modal
  const modalUnitDetail = useMemo(() => {
    if (!modalSelectedUnit) return null;
    const upper = modalSelectedUnit.toUpperCase();
    const picContact = (settings.unitPicContacts || []).find(
      c => c.unit.trim().toUpperCase() === upper
    );
    const list = scopedCircles
      .filter(c => (getCirclePicUnit(c) || 'Support & Others').toUpperCase() === upper)
      .map(circle => {
        const health = evaluateCircleHealth(circle, settings);
        return { circle, health };
      })
      .sort((a, b) => b.health.progressPct - a.health.progressPct);

    return {
      unit: modalSelectedUnit,
      picName: picContact?.picName?.trim() || 'Belum diatur',
      picPhone: picContact?.phone?.trim() || '',
      items: list
    };
  }, [modalSelectedUnit, scopedCircles, settings]);

  // Aggregate Sudah Selesai vs Belum Selesai totals for main summary legend
  const overallCompletionSummary = useMemo(() => {
    let totalSudah = 0;
    let totalBelum = 0;
    unitPerformanceData.forEach(item => {
      totalSudah += item.selesai;
      totalBelum += item.belumSelesai;
    });
    return {
      totalSudah,
      totalBelum,
      totalAll: totalSudah + totalBelum
    };
  }, [unitPerformanceData]);

  // 2. 10-Stage Step & Abstrak Distribution Data (mutually exclusive: 0/8, Step 1..8, Abstrak)
  const stepDistributionData = useMemo(() => {
    interface StepChartBucket {
      key: StepBucketKey;
      label: string;
      subLabel: string;
      fullTitle: string;
      count: number;
      pct: number;
      color: string;
      onTrackCount: number;
      terlambatCount: number;
      step8InProgressCount: number;
      step8ApprovedNoAbstrakCount: number;
      abstrakReviewCount: number;
      abstrakRevisionCount: number;
      abstrakApprovedCount: number;
    }

    const buckets: StepChartBucket[] = [
      {
        key: '0',
        label: '0/8',
        subLabel: 'Belum Mulai',
        fullTitle: '0/8 — Belum Mulai Upload',
        count: 0,
        pct: 0,
        color: '#F87171',
        onTrackCount: 0,
        terlambatCount: 0,
        step8InProgressCount: 0,
        step8ApprovedNoAbstrakCount: 0,
        abstrakReviewCount: 0,
        abstrakRevisionCount: 0,
        abstrakApprovedCount: 0
      },
      {
        key: '1',
        label: 'Step 1',
        subLabel: 'Menentukan Tema',
        fullTitle: `Step 1 — ${STEP_TITLES[1]}`,
        count: 0,
        pct: 0,
        color: '#6D28D9',
        onTrackCount: 0,
        terlambatCount: 0,
        step8InProgressCount: 0,
        step8ApprovedNoAbstrakCount: 0,
        abstrakReviewCount: 0,
        abstrakRevisionCount: 0,
        abstrakApprovedCount: 0
      },
      {
        key: '2',
        label: 'Step 2',
        subLabel: 'Analisa Kondisi',
        fullTitle: `Step 2 — ${STEP_TITLES[2]}`,
        count: 0,
        pct: 0,
        color: '#8B5CF6',
        onTrackCount: 0,
        terlambatCount: 0,
        step8InProgressCount: 0,
        step8ApprovedNoAbstrakCount: 0,
        abstrakReviewCount: 0,
        abstrakRevisionCount: 0,
        abstrakApprovedCount: 0
      },
      {
        key: '3',
        label: 'Step 3',
        subLabel: 'Menetapkan Target',
        fullTitle: `Step 3 — ${STEP_TITLES[3]}`,
        count: 0,
        pct: 0,
        color: '#8B5CF6',
        onTrackCount: 0,
        terlambatCount: 0,
        step8InProgressCount: 0,
        step8ApprovedNoAbstrakCount: 0,
        abstrakReviewCount: 0,
        abstrakRevisionCount: 0,
        abstrakApprovedCount: 0
      },
      {
        key: '4',
        label: 'Step 4',
        subLabel: 'Akar Penyebab',
        fullTitle: `Step 4 — ${STEP_TITLES[4]}`,
        count: 0,
        pct: 0,
        color: '#8B5CF6',
        onTrackCount: 0,
        terlambatCount: 0,
        step8InProgressCount: 0,
        step8ApprovedNoAbstrakCount: 0,
        abstrakReviewCount: 0,
        abstrakRevisionCount: 0,
        abstrakApprovedCount: 0
      },
      {
        key: '5',
        label: 'Step 5',
        subLabel: 'Rencana Perbaikan',
        fullTitle: `Step 5 — ${STEP_TITLES[5]}`,
        count: 0,
        pct: 0,
        color: '#8B5CF6',
        onTrackCount: 0,
        terlambatCount: 0,
        step8InProgressCount: 0,
        step8ApprovedNoAbstrakCount: 0,
        abstrakReviewCount: 0,
        abstrakRevisionCount: 0,
        abstrakApprovedCount: 0
      },
      {
        key: '6',
        label: 'Step 6',
        subLabel: 'Penanggulangan',
        fullTitle: `Step 6 — ${STEP_TITLES[6]}`,
        count: 0,
        pct: 0,
        color: '#8B5CF6',
        onTrackCount: 0,
        terlambatCount: 0,
        step8InProgressCount: 0,
        step8ApprovedNoAbstrakCount: 0,
        abstrakReviewCount: 0,
        abstrakRevisionCount: 0,
        abstrakApprovedCount: 0
      },
      {
        key: '7',
        label: 'Step 7',
        subLabel: 'Evaluasi Hasil',
        fullTitle: `Step 7 — ${STEP_TITLES[7]}`,
        count: 0,
        pct: 0,
        color: '#8B5CF6',
        onTrackCount: 0,
        terlambatCount: 0,
        step8InProgressCount: 0,
        step8ApprovedNoAbstrakCount: 0,
        abstrakReviewCount: 0,
        abstrakRevisionCount: 0,
        abstrakApprovedCount: 0
      },
      {
        key: '8',
        label: 'Step 8',
        subLabel: 'Standarisasi',
        fullTitle: `Step 8 — ${STEP_TITLES[8]}`,
        count: 0,
        pct: 0,
        color: '#4F46E5',
        onTrackCount: 0,
        terlambatCount: 0,
        step8InProgressCount: 0,
        step8ApprovedNoAbstrakCount: 0,
        abstrakReviewCount: 0,
        abstrakRevisionCount: 0,
        abstrakApprovedCount: 0
      },
      {
        key: 'ABSTRAK',
        label: 'Abstrak',
        subLabel: 'Final & Abstrak',
        fullTitle: 'Abstrak — Finalisasi & Pengumpulan Abstrak QCC',
        count: 0,
        pct: 0,
        color: '#10B981',
        onTrackCount: 0,
        terlambatCount: 0,
        step8InProgressCount: 0,
        step8ApprovedNoAbstrakCount: 0,
        abstrakReviewCount: 0,
        abstrakRevisionCount: 0,
        abstrakApprovedCount: 0
      }
    ];

    const bucketMap = new Map<StepBucketKey, StepChartBucket>();
    buckets.forEach(b => bucketMap.set(b.key, b));

    scopedCircles.forEach(circle => {
      const h = evaluateCircleHealth(circle, settings);
      const bucketKey = getCircleStepBucket(circle, settings);
      const target = bucketMap.get(bucketKey);
      if (!target) return;

      target.count += 1;
      if (h.status === 'ON_TRACK') target.onTrackCount += 1;
      else if (h.status === 'TERLAMBAT') target.terlambatCount += 1;

      if (bucketKey === '8') {
        if (h.approvedSteps >= 8) {
          target.step8ApprovedNoAbstrakCount += 1;
        } else {
          target.step8InProgressCount += 1;
        }
      } else if (bucketKey === 'ABSTRAK') {
        if (h.abstrakStatus === 'LULUS_APPROVE') {
          target.abstrakApprovedCount += 1;
        } else if (h.abstrakStatus === 'PERLU_REVISI') {
          target.abstrakRevisionCount += 1;
        } else {
          target.abstrakReviewCount += 1;
        }
      }
    });

    const total = scopedCircles.length;
    buckets.forEach(b => {
      b.pct = total > 0 ? Math.round((b.count / total) * 100) : 0;
    });

    const maxCount = Math.max(1, ...buckets.map(b => b.count));
    return { buckets, maxCount, total };
  }, [scopedCircles, settings]);

  // Bottleneck counts derived strictly from stepDistributionData so banner ALWAYS matches chart bars 100%
  const bottleneckAlertInfo = useMemo(() => {
    const step0Count = stepDistributionData.buckets.find(b => b.key === '0')?.count || 0;
    const step1Count = stepDistributionData.buckets.find(b => b.key === '1')?.count || 0;
    return { step1Count, step0Count };
  }, [stepDistributionData]);

  return (
    <div className="space-y-4">
      {/* ================= BARIS 1: PERBANDINGAN PERFORMA PER UNIT USAHA ================= */}
      {isCommitteeHc && (
        <div className="w-full bg-white rounded-2xl border border-slate-200/80 shadow-sm p-3.5 sm:p-5 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-[#241B2B]">
                Perbandingan Performa per Unit Usaha (PIC Unit)
              </h3>
              <p className="text-xs text-[#756B7D] mt-0.5">
                Perbandingan Circle Sudah Selesai (8/8 Step) dan Belum Selesai (masih progres)
              </p>
            </div>
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 sm:gap-4 w-full sm:w-auto">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-[11px] font-medium text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#10B981]" />
                  <span>Sudah Selesai (8/8)</span>
                  <strong className="font-bold text-[#241B2B] tabular-nums">
                    ({overallCompletionSummary.totalSudah})
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#EF4444]" />
                  <span>Belum Selesai</span>
                  <strong className="font-bold text-[#241B2B] tabular-nums">
                    ({overallCompletionSummary.totalBelum})
                  </strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsDetailModalOpen(true)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#4B1C75] hover:bg-[#3D155F] active:bg-[#32114E] text-white px-3.5 py-2 text-xs font-bold shadow-xs transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3FC7] focus-visible:ring-offset-2"
              >
                <BarChart2 className="h-3.5 w-3.5" />
                <span>Lihat Detail</span>
              </button>
            </div>
          </div>

          <div className="space-y-3 sm:space-y-3.5 overflow-y-auto max-h-[280px] sm:max-h-[260px] pr-0.5 sm:pr-1">
            {unitPerformanceData.map(item => {
              const total = Math.max(1, item.total);
              const pSudah = (item.selesai / total) * 100;
              const pBelum = (item.belumSelesai / total) * 100;
              const isSelected = unitFilter.toUpperCase() === item.unit.toUpperCase();

              return (
                <div
                  key={item.unit}
                  onClick={() => {
                    if (isSelected) onSelectUnitFilter('ALL');
                    else onSelectUnitFilter(item.unit);
                  }}
                  className={`flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 p-2 sm:p-1.5 rounded-xl cursor-pointer transition-colors ${
                    isSelected ? 'bg-[#F1EAF8] ring-1 ring-[#8B3FC7]' : 'hover:bg-slate-50'
                  }`}
                  title={`Klik untuk memfilter unit ${item.unit} — Sudah Selesai: ${item.selesai}, Belum Selesai: ${item.belumSelesai}`}
                >
                  {/* Mobile Stacked Header: Unit Name (left) + Total Circle (right) */}
                  <div className="flex sm:hidden items-center justify-between gap-2 w-full">
                    <span className="text-xs font-semibold text-slate-700 truncate">
                      {item.unit}
                    </span>
                    <span className="text-xs font-bold text-slate-800 shrink-0 tabular-nums">
                      {item.total} Circle
                    </span>
                  </div>

                  {/* Desktop Left Unit Label */}
                  <div className="hidden sm:block sm:w-48 lg:w-56 shrink-0 text-xs font-semibold text-slate-700 text-right truncate">
                    {item.unit}
                  </div>

                  {/* Full-width Bar on Mobile, Flex-1 on Desktop */}
                  <div className="w-full sm:flex-1 h-7 sm:h-6 bg-slate-100 rounded-lg sm:rounded-md overflow-hidden flex items-center p-[2px] gap-[2px]">
                    {item.selesai > 0 && (
                      <div
                        style={{ width: `${pSudah}%` }}
                        title={`Sudah Selesai (8/8 Step): ${item.selesai} Circle (${Math.round(pSudah)}%)`}
                        className="h-full bg-[#10B981] rounded-md sm:rounded-xs flex items-center justify-center text-[11px] sm:text-[10px] font-bold text-white transition-all tabular-nums"
                      >
                        {pSudah >= 5 ? item.selesai : ''}
                      </div>
                    )}
                    {item.belumSelesai > 0 && (
                      <div
                        style={{ width: `${pBelum}%` }}
                        title={`Belum Selesai / Progres: ${item.belumSelesai} Circle (${Math.round(pBelum)}%)`}
                        className="h-full bg-[#EF4444] rounded-md sm:rounded-xs flex items-center justify-center text-[11px] sm:text-[10px] font-bold text-white transition-all tabular-nums"
                      >
                        {pBelum >= 5 ? item.belumSelesai : ''}
                      </div>
                    )}
                  </div>

                  {/* Desktop Right Total */}
                  <div className="hidden sm:block w-8 shrink-0 text-xs font-extrabold text-slate-800 text-right tabular-nums">
                    {item.total}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-3 mt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              Tips: Klik pada baris unit usaha untuk memfilter dashboard, atau klik tombol{' '}
              <strong className="font-semibold text-[#4B1C75]">Lihat Detail</strong> untuk rincian 3 status progres (Selesai / On Track / Terlambat).
            </span>
            <span className="font-semibold text-[#4B1C75]">{unitPerformanceData.length} Unit Usaha Aktif</span>
          </div>
        </div>
      )}

      {/* ================= BARIS 2: SEBARAN PROGRES CIRCLE PER TAHAPAN ================= */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-3.5 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-[#241B2B]">
              Sebaran Progres Circle per Tahapan (Step 0/8 s.d. Step 8 &amp; Abstrak)
            </h3>
            <p className="text-xs text-[#756B7D] mt-0.5">
              Distribusi jumlah circle aktif pada tahapan siklus PDCA 8-Step hingga pengumpulan Abstrak QCC
            </p>
          </div>

          {(bottleneckAlertInfo.step1Count > 0 || bottleneckAlertInfo.step0Count > 0) && (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-medium text-amber-800">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" aria-hidden="true" />
              <span>
                Bottleneck Terdeteksi:{' '}
                <strong className="font-bold tabular-nums">{bottleneckAlertInfo.step1Count}</strong> Circle di Step 1 &amp;{' '}
                <strong className="font-bold tabular-nums">{bottleneckAlertInfo.step0Count}</strong> Circle di Step 0/8
              </span>
            </div>
          )}
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="relative pt-10 pb-2 min-h-[248px] min-w-[760px] flex flex-col justify-end">
            <div className="absolute inset-x-0 top-10 bottom-14 flex flex-col justify-between pointer-events-none opacity-40">
              {[1, 0.66, 0.33, 0].map((ratio, idx) => (
                <div key={idx} className="w-full border-b border-dashed border-slate-200" />
              ))}
            </div>

            <div className="relative z-10 grid grid-cols-10 gap-2 sm:gap-2.5 items-end h-[156px]">
              {stepDistributionData.buckets.map((b, idx) => {
                const heightPct =
                  b.count > 0
                    ? Math.max(
                        12,
                        Math.round(
                          (b.count / Math.max(1, stepDistributionData.maxCount * 1.15)) * 100
                        )
                      )
                    : 0;
                const isClickable = Boolean(onSelectStepFilter);
                const isHovered = hoveredBucketKey === b.key;
                const tooltipAlignCls =
                  idx <= 1
                    ? 'left-0'
                    : idx >= stepDistributionData.buckets.length - 2
                      ? 'right-0'
                      : 'left-1/2 -translate-x-1/2';

                return (
                  <div
                    key={b.key}
                    role={isClickable ? 'button' : undefined}
                    tabIndex={isClickable ? 0 : undefined}
                    onClick={isClickable ? () => onSelectStepFilter!(b.key) : undefined}
                    onKeyDown={
                      isClickable
                        ? e => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onSelectStepFilter!(b.key);
                            }
                          }
                        : undefined
                    }
                    onMouseEnter={() => setHoveredBucketKey(b.key)}
                    onMouseLeave={() => setHoveredBucketKey(prev => (prev === b.key ? null : prev))}
                    onFocus={() => setHoveredBucketKey(b.key)}
                    onBlur={() => setHoveredBucketKey(prev => (prev === b.key ? null : prev))}
                    aria-label={`${b.fullTitle}: ${b.count} Circle (${b.pct}%)`}
                    className={`relative flex flex-col items-center justify-end h-full group focus:outline-none ${
                      isClickable ? 'cursor-pointer' : 'cursor-default'
                    }`}
                  >
                    {/* Interactive Rich Tooltip */}
                    {isHovered && (
                      <div
                        role="tooltip"
                        className={`pointer-events-none absolute bottom-[62px] z-30 w-56 rounded-xl border border-[#DDC9EB] bg-[#241B2B]/95 px-3 py-2.5 text-left text-[11px] text-white shadow-lg ${tooltipAlignCls}`}
                      >
                        <div className="font-bold text-white leading-snug">{b.fullTitle}</div>
                        <div className="mt-1 flex items-center justify-between text-[#E8DFF0] tabular-nums">
                          <span>Jumlah Circle</span>
                          <strong className="text-white">
                            {b.count} ({b.pct}%)
                          </strong>
                        </div>
                        {b.count > 0 && (
                          <div className="mt-1.5 pt-1.5 border-t border-white/15 space-y-0.5 text-[10.5px] text-[#E8DFF0] tabular-nums">
                            {b.key === '8' ? (
                              <>
                                <div className="flex justify-between">
                                  <span>Proses / Review Step 8</span>
                                  <strong className="text-white">{b.step8InProgressCount}</strong>
                                </div>
                                <div className="flex justify-between">
                                  <span>8/8 Approved (Belum Abstrak)</span>
                                  <strong className="text-white">{b.step8ApprovedNoAbstrakCount}</strong>
                                </div>
                              </>
                            ) : b.key === 'ABSTRAK' ? (
                              <>
                                <div className="flex justify-between">
                                  <span>Abstrak Lulus Approve</span>
                                  <strong className="text-[#6EE7B7]">{b.abstrakApprovedCount}</strong>
                                </div>
                                <div className="flex justify-between">
                                  <span>Menunggu Review</span>
                                  <strong className="text-white">{b.abstrakReviewCount}</strong>
                                </div>
                                {b.abstrakRevisionCount > 0 && (
                                  <div className="flex justify-between">
                                    <span>Perlu Revisi</span>
                                    <strong className="text-[#FCD34D]">{b.abstrakRevisionCount}</strong>
                                  </div>
                                )}
                              </>
                            ) : (
                              <>
                                <div className="flex justify-between">
                                  <span>On Track</span>
                                  <strong className="text-white">{b.onTrackCount}</strong>
                                </div>
                                <div className="flex justify-between">
                                  <span>Terlambat</span>
                                  <strong className="text-[#FCA5A5]">{b.terlambatCount}</strong>
                                </div>
                              </>
                            )}
                          </div>
                        )}
                        {isClickable && (
                          <div className="mt-1.5 text-[10px] text-[#D8B4FE]">
                            Klik batang untuk filter daftar Circle
                          </div>
                        )}
                      </div>
                    )}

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
                        className="w-full max-w-[42px] rounded-t-lg transition-all group-hover:brightness-110 shadow-xs"
                      />
                    ) : null}

                    <div
                      className={`w-full h-1 bg-slate-200 rounded-full mt-1 transition-colors ${
                        isClickable ? 'group-hover:bg-[#8B3FC7]' : ''
                      }`}
                    />

                    <div className="mt-2 text-center w-full px-0.5">
                      <div className="text-[11px] sm:text-xs font-bold text-slate-800 leading-tight">
                        {b.label}
                      </div>
                      <div className="text-[10px] text-slate-500 leading-tight mt-0.5 line-clamp-2 min-h-[2.3em]">
                        {b.subLabel}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* ================= POP-UP DETAIL MODAL: 4-STATUS BREAKDOWN PER UNIT USAHA ================= */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isDetailModalOpen && (
              <motion.div
                key="unit-performance-detail-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                onClick={() => setIsDetailModalOpen(false)}
                role="dialog"
                aria-modal="true"
                aria-labelledby="unit-performance-detail-title"
                className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#241B2B]/55 backdrop-blur-xs"
              >
                <motion.div
                  key="unit-performance-detail-modal"
                  initial={{ opacity: 0, y: 28, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 20, scale: 0.98 }}
                  transition={{ duration: 0.22, ease: 'easeOut' }}
                  onClick={e => e.stopPropagation()}
                  className="w-full max-w-5xl max-h-[88vh] bg-white rounded-2xl border border-[#E8E1EF] shadow-2xl flex flex-col overflow-hidden"
                >
                  {/* Modal Header */}
                  <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3
                        id="unit-performance-detail-title"
                        className="text-sm sm:text-base font-extrabold text-[#241B2B]"
                      >
                        Perbandingan Performa per Unit Usaha (PIC Unit)
                      </h3>
                      <p className="text-xs text-[#756B7D] mt-0.5">
                        Urutan unit berdasarkan jumlah kasus Terlambat terbanyak
                      </p>
                    </div>

                    <div className="flex items-center gap-3 sm:gap-4">
                      <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full bg-[#10B981]" /> Selesai
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full bg-[#8B3FC7]" /> On Track
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full bg-[#EF4444]" /> Terlambat
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setIsDetailModalOpen(false)}
                        aria-label="Tutup pop-up detail"
                        className="p-1.5 rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] hover:bg-[#F1EAF8] text-[#4B1C75] transition-colors cursor-pointer shrink-0"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Modal Body: Full 3-Status Stacked Bar List + Selected Unit PIC & Circle Table */}
                  <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
                    <div className="space-y-2.5">
                      {unitPerformanceData.map(item => {
                        const total = Math.max(1, item.total);
                        const pSelesai = (item.selesai / total) * 100;
                        const pOnTrack = (item.onTrack / total) * 100;
                        const pTerlambat = (item.terlambat / total) * 100;
                        const isInspected =
                          modalSelectedUnit?.toUpperCase() === item.unit.toUpperCase();

                        return (
                          <div
                            key={item.unit}
                            onClick={() => setModalSelectedUnit(item.unit)}
                            className={`flex items-center gap-3 p-1.5 rounded-xl cursor-pointer transition-colors ${
                              isInspected
                                ? 'bg-[#F1EAF8] ring-1 ring-[#8B3FC7]'
                                : 'hover:bg-slate-50'
                            }`}
                            title={`Klik untuk melihat PIC & daftar Circle unit ${item.unit}`}
                          >
                            <div className="w-36 sm:w-48 lg:w-56 shrink-0 text-xs font-semibold text-slate-700 text-right truncate">
                              {item.unit}
                            </div>

                            <div className="flex-1 h-6 bg-slate-100 rounded-md overflow-hidden flex items-center p-[2px] gap-[2px]">
                              {item.selesai > 0 && (
                                <div
                                  style={{ width: `${pSelesai}%` }}
                                  title={`Selesai (8/8 Approved): ${item.selesai} Circle`}
                                  className="h-full bg-[#10B981] rounded-xs flex items-center justify-center text-[10px] font-bold text-white transition-all tabular-nums"
                                >
                                  {pSelesai >= 5 ? item.selesai : ''}
                                </div>
                              )}
                              {item.onTrack > 0 && (
                                <div
                                  style={{ width: `${pOnTrack}%` }}
                                  title={`On Track: ${item.onTrack} Circle`}
                                  className="h-full bg-[#8B3FC7] rounded-xs flex items-center justify-center text-[10px] font-bold text-white transition-all tabular-nums"
                                >
                                  {pOnTrack >= 5 ? item.onTrack : ''}
                                </div>
                              )}
                              {item.terlambat > 0 && (
                                <div
                                  style={{ width: `${pTerlambat}%` }}
                                  title={`Terlambat: ${item.terlambat} Circle`}
                                  className="h-full bg-[#EF4444] rounded-xs flex items-center justify-center text-[10px] font-bold text-white transition-all tabular-nums"
                                >
                                  {pTerlambat >= 5 ? item.terlambat : ''}
                                </div>
                              )}
                            </div>

                            <div className="w-8 shrink-0 text-xs font-extrabold text-slate-800 text-right tabular-nums">
                              {item.total}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Detail Unit, PIC Komite Unit, and Daftar Circle Table */}
                    {modalUnitDetail && (
                      <div className="rounded-2xl border border-[#E8E1EF] bg-[#FAF8FC] overflow-hidden">
                        {/* Unit & PIC Header */}
                        <div className="px-4 py-3.5 bg-white border-b border-[#E8E1EF] flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-3">
                            <div className="flex items-center gap-2">
                              <span className="h-8 w-8 rounded-lg bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center shrink-0">
                                <Building2 className="h-4 w-4" />
                              </span>
                              <div>
                                <div className="text-xs sm:text-sm font-extrabold text-[#241B2B]">
                                  Monitoring Circle – {modalUnitDetail.unit}
                                </div>
                                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#756B7D] mt-0.5">
                                  <span className="inline-flex items-center gap-1 font-semibold text-[#4B1C75]">
                                    <User className="h-3 w-3 shrink-0" />
                                    PIC Unit: {modalUnitDetail.picName}
                                  </span>
                                  {modalUnitDetail.picPhone && (
                                    <span className="text-[#756B7D] tabular-nums">
                                      · {modalUnitDetail.picPhone}
                                    </span>
                                  )}
                                  <span className="font-semibold text-[#241B2B]">
                                    · {modalUnitDetail.items.length} Circle
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              onSelectUnitFilter(modalUnitDetail.unit);
                              setIsDetailModalOpen(false);
                            }}
                            className="rounded-lg border border-[#DDC9EB] bg-[#F8F5FD] hover:bg-[#EFE7FA] px-3 py-1.5 text-[11px] font-bold text-[#4B1C75] transition-colors cursor-pointer"
                          >
                            Filter Dashboard ke {modalUnitDetail.unit}
                          </button>
                        </div>

                        {/* Circle Table (Matching Unit Usaha Monitoring Circle Table) */}
                        <div className="overflow-x-auto bg-white">
                          <table className="w-full text-left border-collapse min-w-[720px]">
                            <thead>
                              <tr className="border-b border-[#E8E1EF] bg-[#FAF8FC] text-[11px] font-bold text-[#4B1C75]">
                                <th className="py-2.5 pl-4 pr-2 w-10">No.</th>
                                <th className="py-2.5 px-3">Nama Circle</th>
                                <th className="py-2.5 px-3">Departemen</th>
                                <th className="py-2.5 px-3">Progres 8-Step</th>
                                <th className="py-2.5 px-3">Status</th>
                                <th className="py-2.5 pl-3 pr-4">Fasilitator</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F1EAF8] text-xs">
                              {modalUnitDetail.items.map(({ circle, health }, idx) => {
                                const p = circle.participation;
                                const leaderName =
                                  circle.leaderEmployee?.namaPanggilan ||
                                  circle.leaderEmployee?.namaLengkap ||
                                  p.leaderEmployeeId;
                                const facName =
                                  circle.facilitatorEmployee?.namaLengkap ||
                                  p.facilitatorEmployeeId ||
                                  'Belum ditentukan';

                                return (
                                  <tr
                                    key={p.participationId}
                                    onClick={() => {
                                      if (onOpenCircleDetail) {
                                        setIsDetailModalOpen(false);
                                        onOpenCircleDetail(p.participationId);
                                      }
                                    }}
                                    className="hover:bg-purple-50/40 cursor-pointer transition-colors"
                                  >
                                    <td className="py-2.5 pl-4 pr-2 text-[#756B7D] font-semibold tabular-nums">
                                      {idx + 1}
                                    </td>
                                    <td className="py-2.5 px-3">
                                      <div className="font-bold text-[#241B2B] leading-snug">
                                        {p.circleNameSnapshot}
                                      </div>
                                      <div className="text-[11px] text-[#756B7D]">
                                        {p.circleId} · {leaderName}
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3 text-[#4A3E54]">
                                      {p.departemen || '-'}
                                    </td>
                                    <td className="py-2.5 px-3">
                                      <div className="flex items-center gap-2.5 min-w-[130px]">
                                        <div className="flex-1 h-2 rounded-full bg-[#EFE7FA] overflow-hidden">
                                          <div
                                            style={{ width: `${health.progressPct}%` }}
                                            className={`h-full rounded-full ${
                                              health.status === 'SELESAI'
                                                ? 'bg-[#10B981]'
                                                : health.status === 'TERLAMBAT'
                                                  ? 'bg-[#EF4444]'
                                                  : 'bg-[#8B3FC7]'
                                            }`}
                                          />
                                        </div>
                                        <span className="font-bold text-[#241B2B] tabular-nums w-10 text-right">
                                          {health.progressPct}%
                                        </span>
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3">
                                      {health.status === 'SELESAI' ? (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F8F0] border border-[#BBF7D0] px-2.5 py-0.5 text-[11px] font-bold text-[#15803D] whitespace-nowrap">
                                          <CheckCircle2 className="h-3 w-3" />
                                          Selesai
                                        </span>
                                      ) : health.status === 'TERLAMBAT' ? (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FDECEF] border border-[#FECDD3] px-2.5 py-0.5 text-[11px] font-bold text-[#BE123C] whitespace-nowrap">
                                          <AlertTriangle className="h-3 w-3" />
                                          Terlambat
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F3EAF9] border border-[#DDC9EB] px-2.5 py-0.5 text-[11px] font-bold text-[#4B1C75] whitespace-nowrap">
                                          <Clock className="h-3 w-3" />
                                          On Track
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-2.5 pl-3 pr-4 text-[#241B2B] font-medium">
                                      {facName}
                                    </td>
                                  </tr>
                                );
                              })}
                              {modalUnitDetail.items.length === 0 && (
                                <tr>
                                  <td
                                    colSpan={6}
                                    className="py-6 text-center text-xs text-[#756B7D]"
                                  >
                                    Tidak ada Circle pada unit {modalUnitDetail.unit}.
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Modal Footer */}
                  <div className="px-5 py-3.5 border-t border-slate-100 bg-[#F8F5FD]/60 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-500">
                    <span>
                      Tips: Klik baris unit usaha di atas untuk melihat PIC &amp; daftar Circle-nya di bawah.
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="font-semibold text-[#4B1C75]">
                        {unitPerformanceData.length} Unit Usaha Aktif
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsDetailModalOpen(false)}
                        className="rounded-lg border border-[#DDC9EB] bg-white hover:bg-[#F1EAF8] px-3 py-1.5 text-xs font-bold text-[#4B1C75] transition-colors cursor-pointer"
                      >
                        Tutup
                      </button>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};
