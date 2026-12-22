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
  type StepBucketKey,
  evaluateCircleHealth,
  getCirclePicUnit
} from './circleHealthUtils';
import { AlertTriangle, BarChart2, X } from 'lucide-react';

interface HcExecutiveChartsProps {
  scopedCircles: GasReviewerCircleItem[];
  allCircles: GasReviewerCircleItem[];
  settings: HcQccSettings;
  unitFilter: string;
  isCommitteeHc?: boolean;
  onSelectUnitFilter: (unit: string) => void;
  onSelectStepFilter?: (step: StepBucketKey | 'ALL') => void;
  afterStepSlot?: React.ReactNode;
}

export const HcExecutiveCharts: React.FC<HcExecutiveChartsProps> = ({
  scopedCircles,
  settings,
  unitFilter,
  isCommitteeHc = true,
  onSelectUnitFilter,
  onSelectStepFilter,
  afterStepSlot
}) => {
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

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

  // 2. 8-Step Distribution Data (9 buckets: 0/8 up to 8/8)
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
      const h = evaluateCircleHealth(circle, settings);
      if (h.status === 'SELESAI') {
        countsMap.set('SELESAI', (countsMap.get('SELESAI') || 0) + 1);
      } else if (h.uploadedSteps === 0 && h.approvedSteps === 0) {
        countsMap.set('0', (countsMap.get('0') || 0) + 1);
      } else {
        const step = Math.min(8, Math.max(1, h.highestStep || h.approvedSteps));
        const k = String(step);
        countsMap.set(k, (countsMap.get(k) || 0) + 1);
      }
    });

    buckets.forEach(b => {
      b.count = countsMap.get(b.key) || 0;
    });

    const maxCount = Math.max(1, ...buckets.map(b => b.count));
    return { buckets, maxCount };
  }, [scopedCircles, settings]);

  // Bottleneck counts for alert badge
  const bottleneckAlertInfo = useMemo(() => {
    let step1Count = 0;
    let step0Count = 0;
    scopedCircles.forEach(circle => {
      const h = evaluateCircleHealth(circle, settings);
      if (h.uploadedSteps === 0 && h.approvedSteps === 0) step0Count += 1;
      else if (h.highestStep === 1 || h.approvedSteps === 1) step1Count += 1;
    });
    return { step1Count, step0Count };
  }, [scopedCircles, settings]);

  return (
    <div className="space-y-4">
      {/* ================= BARIS 1: SEBARAN PROGRES CIRCLE PER TAHAPAN (GAMBAR 1) ================= */}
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

      {afterStepSlot}

      {/* ================= BARIS 2: PERBANDINGAN PERFORMA PER UNIT USAHA (GAMBAR 2) ================= */}
      {isCommitteeHc && (
        <div className="w-full bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-[#241B2B]">
                Perbandingan Performa per Unit Usaha (PIC Unit)
              </h3>
              <p className="text-xs text-[#756B7D] mt-0.5">
                Perbandingan Circle Sudah Selesai (8/8 Step) dan Belum Selesai (masih progres)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-600">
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#4B1C75] hover:bg-[#3D155F] active:bg-[#32114E] text-white px-3.5 py-2 text-xs font-bold shadow-xs transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3FC7] focus-visible:ring-offset-2"
              >
                <BarChart2 className="h-3.5 w-3.5" />
                <span>Lihat Detail</span>
              </button>
            </div>
          </div>

          <div className="space-y-3.5 overflow-y-auto max-h-[260px] pr-1">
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
                  className={`flex items-center gap-3 p-1.5 rounded-xl cursor-pointer transition-colors ${
                    isSelected ? 'bg-[#F1EAF8] ring-1 ring-[#8B3FC7]' : 'hover:bg-slate-50'
                  }`}
                  title={`Klik untuk memfilter unit ${item.unit} — Sudah Selesai: ${item.selesai}, Belum Selesai: ${item.belumSelesai}`}
                >
                  <div className="w-36 sm:w-48 lg:w-56 shrink-0 text-xs font-semibold text-slate-700 text-right truncate">
                    {item.unit}
                  </div>

                  <div className="flex-1 h-6 bg-slate-100 rounded-md overflow-hidden flex items-center p-[2px] gap-[2px]">
                    {item.selesai > 0 && (
                      <div
                        style={{ width: `${pSudah}%` }}
                        title={`Sudah Selesai (8/8 Step): ${item.selesai} Circle (${Math.round(pSudah)}%)`}
                        className="h-full bg-[#10B981] rounded-xs flex items-center justify-center text-[10px] font-bold text-white transition-all tabular-nums"
                      >
                        {pSudah >= 5 ? item.selesai : ''}
                      </div>
                    )}
                    {item.belumSelesai > 0 && (
                      <div
                        style={{ width: `${pBelum}%` }}
                        title={`Belum Selesai / Progres: ${item.belumSelesai} Circle (${Math.round(pBelum)}%)`}
                        className="h-full bg-[#EF4444] rounded-xs flex items-center justify-center text-[10px] font-bold text-white transition-all tabular-nums"
                      >
                        {pBelum >= 5 ? item.belumSelesai : ''}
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

          <div className="pt-3 mt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              Tips: Klik pada baris unit usaha untuk memfilter dashboard, atau klik tombol{' '}
              <strong className="font-semibold text-[#4B1C75]">Lihat Detail</strong> untuk rincian 3 status progres (Selesai / On Track / Terlambat).
            </span>
            <span className="font-semibold text-[#4B1C75]">{unitPerformanceData.length} Unit Usaha Aktif</span>
          </div>
        </div>
      )}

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

                  {/* Modal Body: Full 3-Status Stacked Bar List */}
                  <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
                    {unitPerformanceData.map(item => {
                      const total = Math.max(1, item.total);
                      const pSelesai = (item.selesai / total) * 100;
                      const pOnTrack = (item.onTrack / total) * 100;
                      const pTerlambat = (item.terlambat / total) * 100;
                      const isSelected = unitFilter.toUpperCase() === item.unit.toUpperCase();

                      return (
                        <div
                          key={item.unit}
                          onClick={() => {
                            if (isSelected) onSelectUnitFilter('ALL');
                            else onSelectUnitFilter(item.unit);
                            setIsDetailModalOpen(false);
                          }}
                          className={`flex items-center gap-3 p-1.5 rounded-xl cursor-pointer transition-colors ${
                            isSelected ? 'bg-[#F1EAF8] ring-1 ring-[#8B3FC7]' : 'hover:bg-slate-50'
                          }`}
                          title={`Klik untuk memfilter unit ${item.unit}`}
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

                  {/* Modal Footer */}
                  <div className="px-5 py-3.5 border-t border-slate-100 bg-[#F8F5FD]/60 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-500">
                    <span>Tips: Klik pada baris unit usaha untuk memfilter data dashboard lintas unit.</span>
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
