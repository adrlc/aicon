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
      {/* ================= BARIS 1: PERBANDINGAN PERFORMA PER UNIT USAHA ================= */}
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

        <div className="relative pt-4 sm:pt-6 pb-2 sm:min-h-[220px] flex flex-col justify-end overflow-hidden">
          <div className="hidden sm:flex absolute inset-x-0 top-6 bottom-12 flex-col justify-between pointer-events-none opacity-40">
            {[1, 0.66, 0.33, 0].map((ratio, idx) => (
              <div key={idx} className="w-full border-b border-dashed border-slate-200" />
            ))}
          </div>

          <div className="relative z-10 grid grid-cols-3 sm:grid-cols-9 gap-x-2.5 gap-y-4 sm:gap-3 items-end sm:h-[168px]">
            {stepDistributionData.buckets.map(b => {
              const heightPct =
                b.count > 0
                  ? Math.max(14, Math.round((b.count / Math.max(1, stepDistributionData.maxCount * 1.15)) * 100))
                  : 0;
              const isClickable = Boolean(onSelectStepFilter);

              return (
                <div
                  key={b.key}
                  onClick={isClickable ? () => onSelectStepFilter!(b.key) : undefined}
                  title={isClickable ? `Klik untuk melihat daftar Circle di ${b.label}` : undefined}
                  className={`flex flex-col items-center justify-end min-w-0 group ${
                    isClickable ? 'cursor-pointer' : 'cursor-default'
                  }`}
                >
                  <span
                    className={`text-xs font-extrabold mb-1 tabular-nums transition-transform group-hover:scale-110 ${
                      b.count > 0 ? 'text-[#241B2B]' : 'text-slate-400'
                    }`}
                  >
                    {b.count}
                  </span>

                  <div className="w-full h-[56px] sm:h-[96px] flex items-end justify-center">
                    {b.count > 0 ? (
                      <div
                        style={{
                          height: `${heightPct}%`,
                          backgroundColor: b.color
                        }}
                        className="w-full max-w-[44px] rounded-t-lg transition-all group-hover:brightness-110 shadow-xs"
                      />
                    ) : null}
                  </div>

                  <div
                    className={`w-full h-1 bg-slate-200 rounded-full mt-1 transition-colors ${
                      isClickable ? 'group-hover:bg-[#8B3FC7]' : ''
                    }`}
                  />

                  <div className="mt-1.5 text-center w-full min-w-0">
                    <div className="text-[11px] sm:text-xs font-bold text-slate-800 truncate">{b.label}</div>
                    <div className="text-[10px] text-slate-500 truncate">{b.subLabel}</div>
                  </div>
                </div>
              );
            })}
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
                                <th className="py-2.5 px-3">Fasilitator</th>
                                <th className="py-2.5 pl-3 pr-4 text-right">Tindak Lanjut</th>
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
                                const isCopied = copiedPid === p.participationId;

                                return (
                                  <tr
                                    key={p.participationId}
                                    className="hover:bg-[#FAF7FD] transition-colors"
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
                                    <td className="py-2.5 px-3 text-[#241B2B] font-medium">
                                      {facName}
                                    </td>
                                    <td className="py-2.5 pl-3 pr-4">
                                      <div className="flex items-center justify-end gap-1.5">
                                        {onCopyWaReminder && (
                                          <button
                                            type="button"
                                            onClick={e => onCopyWaReminder(circle, e)}
                                            className="inline-flex items-center gap-1 rounded-lg border border-[#DDC9EB] bg-white hover:bg-[#F3EAF9] px-2.5 py-1 text-[11px] font-bold text-[#4B1C75] transition-colors cursor-pointer whitespace-nowrap"
                                          >
                                            {isCopied ? (
                                              <>
                                                <Check className="h-3 w-3 text-[#15803D]" />
                                                <span className="text-[#15803D]">Tersalin</span>
                                              </>
                                            ) : (
                                              <>
                                                <Copy className="h-3 w-3" />
                                                <span>Salin WA</span>
                                              </>
                                            )}
                                          </button>
                                        )}
                                        {onOpenCircleDetail && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setIsDetailModalOpen(false);
                                              onOpenCircleDetail(p.participationId);
                                            }}
                                            title="Lihat detail Risalah 8-Step Circle"
                                            aria-label={`Lihat detail ${p.circleNameSnapshot}`}
                                            className="h-7 w-7 rounded-lg border border-[#DDC9EB] bg-white hover:bg-[#F3EAF9] text-[#4B1C75] inline-flex items-center justify-center transition-colors cursor-pointer"
                                          >
                                            <Eye className="h-3.5 w-3.5" />
                                          </button>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                              {modalUnitDetail.items.length === 0 && (
                                <tr>
                                  <td
                                    colSpan={7}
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
