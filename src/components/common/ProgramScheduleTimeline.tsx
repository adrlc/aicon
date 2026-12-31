// src/components/common/ProgramScheduleTimeline.tsx
// Unified 5-Step Minimalist "AICON Journey" Timeline component shared across ALL roles:
// Committee HC (Pusat), Committee Unit Usaha, Facilitator / Reviewer, and Circle.
// Horizontal 6-col grid (step 02 col-span-2) on desktop, vertical stepper on mobile.
// Monochrome purple (#4A1D7E) + white + neutral slate palette.

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  Clock,
  Info,
  MapPin,
  Settings2,
  X
} from 'lucide-react';
import {
  TIMELINE_STATUS_STYLES,
  isIsoYmd,
  resolveStageTimeStatus,
  type AwardingSchedule,
  type HcQccSettings,
  type TimelinePhaseStatus
} from '../../types/hcSettings';

export type TimelinePeriodeFilter = 'ALL' | 'Periode 1' | 'Periode 2';

interface ProgramScheduleTimelineProps {
  settings: HcQccSettings;
  /** Locks the timeline to a specific circle period (e.g. 'Periode 1' or 'Periode 2'). */
  lockedPeriode?: string;
  /** Syncs with dashboard periode filter when available (Committee HC / Unit / Facilitator). */
  selectedPeriodeFilter?: TimelinePeriodeFilter;
  /** Optional callback so clicking Semua / Periode 1 / Periode 2 syncs with dashboard filter. */
  onChangePeriodeFilter?: (periode: TimelinePeriodeFilter) => void;
  programLabel?: 'QCC' | 'QCP';
  /** Provided ONLY for authorized roles (Committee HC) to open Atur Jadwal. */
  onManageSchedule?: (focusSection?: 'awarding') => void;
}

const MONTHS_SHORT_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
] as const;

function parseYmd(iso?: string | null): { y: number; m: number; d: number } | null {
  if (!isIsoYmd(iso)) return null;
  const [yStr, mStr, dStr] = iso.trim().split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (!Number.isFinite(y) || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { y, m, d };
}

function formatDayMonth(p: { y: number; m: number; d: number }, includeYear: boolean): string {
  const dd = String(p.d).padStart(2, '0');
  const mon = MONTHS_SHORT_ID[p.m - 1];
  return includeYear ? `${dd} ${mon} ${p.y}` : `${dd} ${mon}`;
}

/**
 * Formats an ISO date range cleanly (e.g. "01 Nov – 30 Nov 2026", "01 Des 2026 – 31 Jan 2027", "10 Sep 2027").
 */
function formatJourneyDateRange(startIso?: string | null, endIso?: string | null): string {
  const s = parseYmd(startIso);
  if (!s) return 'TBA (Di Lain Waktu)';
  const e = parseYmd(endIso);
  if (!e || (s.y === e.y && s.m === e.m && s.d === e.d)) {
    return formatDayMonth(s, true);
  }
  const sameYear = s.y === e.y;
  return `${formatDayMonth(s, !sameYear)} – ${formatDayMonth(e, true)}`;
}

function formatAwardingDate(awarding?: AwardingSchedule): string {
  if (!awarding || awarding.mode === 'TBA' || !isIsoYmd(awarding.startDate)) {
    return 'TBA (Di Lain Waktu)';
  }
  return formatJourneyDateRange(awarding.startDate, awarding.endDate || awarding.startDate);
}

function normalizeLockedPeriode(raw?: string): 'Periode 1' | 'Periode 2' | null {
  if (!raw) return null;
  const norm = String(raw).trim().toLowerCase();
  if (norm === 'periode 2' || norm === '2' || norm.includes('2')) return 'Periode 2';
  return 'Periode 1';
}

export const ProgramScheduleTimeline: React.FC<ProgramScheduleTimelineProps> = ({
  settings,
  lockedPeriode,
  selectedPeriodeFilter,
  onChangePeriodeFilter,
  programLabel = 'QCC',
  onManageSchedule
}) => {
  const resolvedLocked = normalizeLockedPeriode(lockedPeriode);

  const [localFilter, setLocalFilter] = useState<TimelinePeriodeFilter>(() => {
    if (resolvedLocked) return resolvedLocked;
    if (selectedPeriodeFilter) return selectedPeriodeFilter;
    return 'ALL';
  });
  const [isAwardingInfoOpen, setIsAwardingInfoOpen] = useState(false);

  useEffect(() => {
    if (resolvedLocked) {
      setLocalFilter(resolvedLocked);
      return;
    }
    if (selectedPeriodeFilter) {
      setLocalFilter(selectedPeriodeFilter);
    }
  }, [resolvedLocked, selectedPeriodeFilter]);

  useEffect(() => {
    if (!isAwardingInfoOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsAwardingInfoOpen(false);
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isAwardingInfoOpen]);

  const activeFilter: TimelinePeriodeFilter = resolvedLocked ?? localFilter;
  const p1 = settings.pendampinganSchedules.periode1;
  const p2 = settings.pendampinganSchedules.periode2;

  const focusSchedule = activeFilter === 'Periode 2' ? p2 : p1;

  const showP1 = activeFilter === 'ALL' || activeFilter === 'Periode 1';
  const showP2 = activeFilter === 'ALL' || activeFilter === 'Periode 2';

  const hasAwardingDetails = useMemo(() => {
    const check = (a?: AwardingSchedule) =>
      Boolean(a && (a.timeLabel?.trim() || a.location?.trim() || a.note?.trim()));
    return (showP1 && check(p1.penganugerahan)) || (showP2 && check(p2.penganugerahan));
  }, [p1.penganugerahan, p2.penganugerahan, showP1, showP2]);

  const handleSelectFilter = (next: TimelinePeriodeFilter) => {
    setLocalFilter(next);
    onChangePeriodeFilter?.(next);
  };

  const steps = useMemo(() => {
    const p1AwardingText = formatAwardingDate(p1.penganugerahan);
    const p2AwardingText = formatAwardingDate(p2.penganugerahan);
    const isCombinedSameDate =
      Boolean(p1.penganugerahan?.isCombinedPeriods || p2.penganugerahan?.isCombinedPeriods) &&
      p1AwardingText === p2AwardingText;

    const getStepStatus = (stepNum: 1 | 2 | 3 | 4 | 5): TimelinePhaseStatus => {
      const s = focusSchedule;
      if (stepNum === 1) {
        return resolveStageTimeStatus(s.registrasi?.startDate, s.registrasi?.endDate);
      }
      if (stepNum === 2) {
        const start = s.pendampingan1?.startDate || s.risalah8Step?.startDate;
        const end = s.pendampingan2?.endDate || s.pendampingan1?.endDate;
        return resolveStageTimeStatus(start, end);
      }
      if (stepNum === 3) {
        return resolveStageTimeStatus(s.penyisihan?.startDate, s.penyisihan?.endDate);
      }
      if (stepNum === 4) {
        return resolveStageTimeStatus(s.final?.startDate, s.final?.endDate);
      }
      if (s.penganugerahan?.mode === 'TBA') return 'UPCOMING';
      return resolveStageTimeStatus(
        s.penganugerahan?.startDate,
        s.penganugerahan?.endDate || s.penganugerahan?.startDate
      );
    };

    return [
      {
        num: 1 as const,
        code: '01',
        title: 'Registrasi',
        colSpanClass: 'lg:col-span-1',
        status: getStepStatus(1),
        body: (
          <div className="space-y-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              PERIODE
            </div>
            <div className="space-y-1 text-[11px] leading-snug text-slate-600 tabular-nums">
              {showP1 && (
                <div>
                  <span className="font-medium text-slate-700">Periode 1 :</span>{' '}
                  {formatJourneyDateRange(p1.registrasi?.startDate, p1.registrasi?.endDate)}
                </div>
              )}
              {showP2 && (
                <div>
                  <span className="font-medium text-slate-700">Periode 2 :</span>{' '}
                  {formatJourneyDateRange(p2.registrasi?.startDate, p2.registrasi?.endDate)}
                </div>
              )}
            </div>
          </div>
        )
      },
      {
        num: 2 as const,
        code: '02',
        title: 'Pengumpulan Risalah',
        colSpanClass: 'lg:col-span-2',
        status: getStepStatus(2),
        body: (
          <div>
            <div className="space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                PENDAMPINGAN
              </div>
              <div className="space-y-1 text-[11px] leading-snug text-slate-600 tabular-nums">
                {activeFilter === 'Periode 1' ? (
                  <>
                    <div>
                      <span className="font-medium text-slate-700">Pendampingan 1 :</span>{' '}
                      {formatJourneyDateRange(p1.pendampingan1?.startDate, p1.pendampingan1?.endDate)}
                    </div>
                    <div>
                      <span className="font-medium text-slate-700">Pendampingan 2 :</span>{' '}
                      {formatJourneyDateRange(p1.pendampingan2?.startDate, p1.pendampingan2?.endDate)}
                    </div>
                  </>
                ) : activeFilter === 'Periode 2' ? (
                  <>
                    <div>
                      <span className="font-medium text-slate-700">Pendampingan 1 :</span>{' '}
                      {formatJourneyDateRange(p2.pendampingan1?.startDate, p2.pendampingan1?.endDate)}
                    </div>
                    <div>
                      <span className="font-medium text-slate-700">Pendampingan 2 :</span>{' '}
                      {formatJourneyDateRange(p2.pendampingan2?.startDate, p2.pendampingan2?.endDate)}
                    </div>
                  </>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1">
                    <div className="space-y-0.5">
                      <div className="text-[10px] font-bold text-[#4A1D7E]">Periode 1</div>
                      <div>
                        <span className="font-medium text-slate-700">Pend. 1 :</span>{' '}
                        {formatJourneyDateRange(p1.pendampingan1?.startDate, p1.pendampingan1?.endDate)}
                      </div>
                      <div>
                        <span className="font-medium text-slate-700">Pend. 2 :</span>{' '}
                        {formatJourneyDateRange(p1.pendampingan2?.startDate, p1.pendampingan2?.endDate)}
                      </div>
                    </div>
                    <div className="space-y-0.5">
                      <div className="text-[10px] font-bold text-[#4A1D7E]">Periode 2</div>
                      <div>
                        <span className="font-medium text-slate-700">Pend. 1 :</span>{' '}
                        {formatJourneyDateRange(p2.pendampingan1?.startDate, p2.pendampingan1?.endDate)}
                      </div>
                      <div>
                        <span className="font-medium text-slate-700">Pend. 2 :</span>{' '}
                        {formatJourneyDateRange(p2.pendampingan2?.startDate, p2.pendampingan2?.endDate)}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-3 space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                METHOD
              </div>
              <div className="space-y-0.5 text-[11px] leading-snug text-slate-600">
                <div>
                  <span className="font-bold text-[#4A1D7E]">QCC</span> · 8-Step Risalah
                </div>
                <div>
                  <span className="font-bold text-[#4A1D7E]">QCP</span> · DMAIC
                </div>
              </div>
            </div>
          </div>
        )
      },
      {
        num: 3 as const,
        code: '03',
        title: 'Penyisihan',
        colSpanClass: 'lg:col-span-1',
        status: getStepStatus(3),
        body: (
          <div className="space-y-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              PERIODE
            </div>
            <div className="space-y-1 text-[11px] leading-snug text-slate-600 tabular-nums">
              {showP1 && (
                <div>
                  <span className="font-medium text-slate-700">Periode 1 :</span>{' '}
                  {formatJourneyDateRange(p1.penyisihan?.startDate, p1.penyisihan?.endDate)}
                </div>
              )}
              {showP2 && (
                <div>
                  <span className="font-medium text-slate-700">Periode 2 :</span>{' '}
                  {formatJourneyDateRange(p2.penyisihan?.startDate, p2.penyisihan?.endDate)}
                </div>
              )}
            </div>
          </div>
        )
      },
      {
        num: 4 as const,
        code: '04',
        title: 'Penjurian Final',
        colSpanClass: 'lg:col-span-1',
        status: getStepStatus(4),
        body: (
          <div className="space-y-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              PERIODE
            </div>
            <div className="space-y-1 text-[11px] leading-snug text-slate-600 tabular-nums">
              {showP1 && (
                <div>
                  <span className="font-medium text-slate-700">Periode 1 :</span>{' '}
                  {formatJourneyDateRange(p1.final?.startDate, p1.final?.endDate)}
                </div>
              )}
              {showP2 && (
                <div>
                  <span className="font-medium text-slate-700">Periode 2 :</span>{' '}
                  {formatJourneyDateRange(p2.final?.startDate, p2.final?.endDate)}
                </div>
              )}
            </div>
          </div>
        )
      },
      {
        num: 5 as const,
        code: '05',
        title: 'Konvensi & Penghargaan / Awarding',
        colSpanClass: 'lg:col-span-1',
        status: getStepStatus(5),
        body: (
          <div className="space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              PERIODE
            </div>
            <div className="space-y-1 text-[11px] leading-snug text-slate-600 tabular-nums">
              {activeFilter === 'ALL' && isCombinedSameDate ? (
                <>
                  <div className="font-semibold text-slate-800">{p1AwardingText}</div>
                  <div className="text-[10.5px] text-slate-500">
                    Gabungan Periode 1 &amp; Periode 2
                  </div>
                </>
              ) : (
                <>
                  {showP1 && (
                    <div>
                      <span className="font-medium text-slate-700">Periode 1 :</span>{' '}
                      {p1AwardingText}
                    </div>
                  )}
                  {showP2 && (
                    <div>
                      <span className="font-medium text-slate-700">Periode 2 :</span>{' '}
                      {p2AwardingText}
                    </div>
                  )}
                </>
              )}
            </div>

            {hasAwardingDetails && (
              <button
                type="button"
                onClick={() => setIsAwardingInfoOpen(true)}
                className="inline-flex items-center gap-1 pt-1 text-[11px] font-bold text-[#4A1D7E] hover:text-[#3b1666] hover:underline cursor-pointer"
              >
                <Info className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Info Acara</span>
              </button>
            )}
          </div>
        )
      }
    ];
  }, [activeFilter, focusSchedule, hasAwardingDetails, p1, p2, showP1, showP2]);

  return (
    <section
      aria-label="Timeline Program AICON"
      className="bg-white rounded-2xl border border-purple-100/80 shadow-sm p-5 sm:p-7 space-y-6"
    >
      {/* A. Header Card Ringkas */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <Calendar className="h-4 w-4 sm:h-5 sm:w-5 text-[#4A1D7E] shrink-0" aria-hidden="true" />
          <h3 className="text-sm sm:text-[15px] font-extrabold text-slate-900">
            Timeline Program {programLabel} AICON {settings.conventionYear}
          </h3>
          {resolvedLocked && (
            <span className="inline-flex items-center rounded-full bg-purple-50 border border-purple-100 px-2.5 py-0.5 text-[11px] font-bold text-[#4A1D7E]">
              {resolvedLocked}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!resolvedLocked && (
            <div
              role="tablist"
              aria-label="Filter Periode Timeline"
              className="inline-flex items-center p-0.5 rounded-full bg-purple-50 border border-purple-100"
            >
              {(['ALL', 'Periode 1', 'Periode 2'] as const).map(opt => {
                const isSelected = activeFilter === opt;
                const label = opt === 'ALL' ? 'Semua' : opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => handleSelectFilter(opt)}
                    className={`rounded-full px-3 py-1 text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'bg-[#4A1D7E] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-[#4A1D7E]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}

          {onManageSchedule && (
            <button
              type="button"
              onClick={() => onManageSchedule()}
              className="inline-flex items-center gap-1.5 rounded-full border border-purple-100 bg-purple-50/70 hover:bg-purple-100/70 px-3 py-1.5 text-xs font-bold text-[#4A1D7E] transition-colors cursor-pointer"
            >
              <Settings2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Atur Jadwal</span>
            </button>
          )}
        </div>
      </div>

      {/* B. Desktop Layout (lg+): Horizontal 5-Step Journey (6-col grid, Step 02 col-span-2) */}
      <div className="hidden lg:grid lg:grid-cols-6 gap-6 relative">
        {/* Horizontal Connecting Line Behind Circles */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-5 left-5 right-5 h-px bg-slate-200"
        />

        {steps.map(step => {
          const isCurrent = step.status === 'ACTIVE';
          const st = TIMELINE_STATUS_STYLES[step.status];
          return (
            <div
              key={step.code}
              className={`${step.colSpanClass} flex flex-col items-start text-left min-w-0`}
            >
              <div
                className={`relative z-10 w-10 h-10 rounded-full font-mono text-xs flex items-center justify-center transition-colors ${st.circleCls}`}
              >
                {step.code}
              </div>

              <div className="mt-3.5 min-h-[62px] flex flex-wrap items-start content-start gap-x-2 gap-y-1">
                <h4 className={`text-sm leading-snug break-words ${st.titleCls}`}>
                  {step.title}
                </h4>
                {isCurrent && (
                  <span className="inline-flex items-center rounded-full bg-[#F3EFF8] border border-[#D6C9E8] px-2 py-0.5 text-[10px] font-semibold text-[#4B2E72]">
                    Aktif
                  </span>
                )}
              </div>

              <div className="mt-2.5 pt-2.5 border-t border-slate-100 w-full">
                {step.body}
              </div>
            </div>
          );
        })}
      </div>

      {/* C. Mobile / Tablet Layout (< lg): Vertical Stepper */}
      <div className="block lg:hidden relative pl-10 space-y-6 before:content-[''] before:absolute before:left-4 before:top-4 before:bottom-4 before:w-px before:bg-slate-200">
        {steps.map(step => {
          const isCurrent = step.status === 'ACTIVE';
          const st = TIMELINE_STATUS_STYLES[step.status];
          return (
            <div key={step.code} className="relative flex flex-col items-start text-left">
              <div
                className={`absolute -left-10 top-0 z-10 w-8 h-8 rounded-full font-mono text-[11px] flex items-center justify-center ${st.circleCls}`}
              >
                {step.code}
              </div>

              <div className="min-h-[32px] flex flex-wrap items-center gap-2">
                <h4 className={`text-sm leading-snug break-words ${st.titleCls}`}>
                  {step.title}
                </h4>
                {isCurrent && (
                  <span className="inline-flex items-center rounded-full bg-[#F3EFF8] border border-[#D6C9E8] px-2 py-0.5 text-[10px] font-semibold text-[#4B2E72]">
                    Aktif
                  </span>
                )}
              </div>

              <div className="mt-2 pt-2 border-t border-slate-100 w-full">
                {step.body}
              </div>
            </div>
          );
        })}
      </div>

      {/* Minimalist Monochrome Awarding Info Modal */}
      {isAwardingInfoOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="awarding-journey-modal-title"
            onClick={() => setIsAwardingInfoOpen(false)}
            className="fixed inset-0 z-50 bg-[#1B0E2A]/50 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div
              onClick={e => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-purple-100 bg-white shadow-2xl overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-slate-100 bg-purple-50/60 flex items-start justify-between gap-3">
                <div>
                  <h4
                    id="awarding-journey-modal-title"
                    className="text-sm font-extrabold text-slate-900"
                  >
                    Info Acara — Konvensi &amp; Penghargaan / Awarding {settings.conventionYear}
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Puncak konvensi &amp; penganugerahan pemenang
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAwardingInfoOpen(false)}
                  aria-label="Tutup info acara"
                  className="p-1.5 rounded-lg bg-white hover:bg-purple-50 text-slate-600 border border-slate-200 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="p-5 space-y-3 text-xs text-slate-700">
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 font-medium">Tanggal</span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {formatAwardingDate(focusSchedule.penganugerahan)}
                    </span>
                  </div>
                  {focusSchedule.penganugerahan?.timeLabel && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-slate-500 font-medium">
                        <Clock className="h-3.5 w-3.5 text-[#4A1D7E]" />
                        Waktu
                      </span>
                      <span className="font-semibold text-slate-800">
                        {focusSchedule.penganugerahan.timeLabel}
                      </span>
                    </div>
                  )}
                  {focusSchedule.penganugerahan?.location && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-slate-500 font-medium">
                        <MapPin className="h-3.5 w-3.5 text-[#4A1D7E]" />
                        Lokasi
                      </span>
                      <span className="font-semibold text-slate-800 text-right">
                        {focusSchedule.penganugerahan.location}
                      </span>
                    </div>
                  )}
                </div>

                {focusSchedule.penganugerahan?.note && (
                  <p className="rounded-xl border border-purple-100 bg-purple-50/40 p-3.5 text-slate-700 leading-relaxed">
                    {focusSchedule.penganugerahan.note}
                  </p>
                )}
              </div>

              <div className="px-5 py-3 bg-slate-50/60 border-t border-slate-100 flex items-center justify-end gap-2">
                {onManageSchedule && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsAwardingInfoOpen(false);
                      onManageSchedule('awarding');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#4A1D7E] hover:bg-[#3b1666] px-4 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    <span>Atur Jadwal</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsAwardingInfoOpen(false)}
                  className="rounded-full border border-slate-200 bg-white hover:bg-slate-50 px-4 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </section>
  );
};
