// src/components/common/ProgramScheduleTimeline.tsx
// Unified 5-stage live Timeline Program component shared across ALL roles:
// Circle, Facilitator, Committee Unit Usaha, and Committee HC (Pusat).
// Single source of truth driven by Committee HC's Jadwal Pendampingan, Penyisihan, Presentasi Final & Penganugerahan.

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  Calendar,
  Check,
  Clock,
  FileText,
  Info,
  Lock,
  MapPin,
  Presentation,
  Settings2,
  Sparkles,
  Trophy,
  UserPlus,
  X
} from 'lucide-react';
import {
  getActiveTimelineStage,
  getJudgingLockStatus,
  isIsoYmd,
  type HcQccSettings,
  type PeriodPendampinganSchedule,
  type TimelineStageKey
} from '../../types/hcSettings';
import { formatIsoDateId } from '../committee/circleHealthUtils';

interface ProgramScheduleTimelineProps {
  settings: HcQccSettings;
  /** Locks the timeline to a specific circle period (e.g. 'Periode 1' or 'Periode 2'). */
  lockedPeriode?: string;
  /** Syncs with topbar periode filter when available (Committee HC / Unit / Facilitator). */
  selectedPeriodeFilter?: 'ALL' | 'Periode 1' | 'Periode 2';
  /** Optional callback so clicking Periode 1 / 2 on the timeline also updates the topbar filter. */
  onChangePeriodeFilter?: (periode: 'Periode 1' | 'Periode 2') => void;
  programLabel?: 'QCC' | 'QCP';
  /** Provided ONLY for authorized roles (Committee HC) to open Atur Jadwal. */
  onManageSchedule?: (focusSection?: 'awarding') => void;
}

interface TimelineStageItem {
  key: TimelineStageKey;
  index: number;
  title: string;
  subtitle: string;
  dateLabel: string;
  note: string;
  microInfo?: string;
  isLockStage?: boolean;
  isPresentationFinal?: boolean;
  isAwardingStage?: boolean;
  isTba?: boolean;
}

function resolvePeriodKey(raw?: string): 'periode1' | 'periode2' {
  const norm = String(raw || '').trim().toLowerCase();
  if (norm === 'periode 2' || norm === '2' || norm.includes('2')) return 'periode2';
  return 'periode1';
}

function formatSafeRange(startDate?: string, endDate?: string): string {
  if (!isIsoYmd(startDate)) return 'Jadwal Menyusul';
  const startText = formatIsoDateId(startDate);
  if (!isIsoYmd(endDate) || endDate === startDate) return startText;
  return `${startText} – ${formatIsoDateId(endDate)}`;
}

export const ProgramScheduleTimeline: React.FC<ProgramScheduleTimelineProps> = ({
  settings,
  lockedPeriode,
  selectedPeriodeFilter,
  onChangePeriodeFilter,
  programLabel = 'QCC',
  onManageSchedule
}) => {
  const isAllPeriodsNeutral = !lockedPeriode && selectedPeriodeFilter === 'ALL';
  const [viewPeriodKey, setViewPeriodKey] = useState<'periode1' | 'periode2'>(() => {
    if (lockedPeriode) return resolvePeriodKey(lockedPeriode);
    if (selectedPeriodeFilter && selectedPeriodeFilter !== 'ALL') {
      return resolvePeriodKey(selectedPeriodeFilter);
    }
    return 'periode1';
  });
  const [selectedStageKey, setSelectedStageKey] = useState<TimelineStageKey | null>(null);
  const [isAwardingModalOpen, setIsAwardingModalOpen] = useState(false);

  useEffect(() => {
    if (lockedPeriode) {
      setViewPeriodKey(resolvePeriodKey(lockedPeriode));
      return;
    }
    if (selectedPeriodeFilter && selectedPeriodeFilter !== 'ALL') {
      setViewPeriodKey(resolvePeriodKey(selectedPeriodeFilter));
    }
  }, [lockedPeriode, selectedPeriodeFilter]);

  useEffect(() => {
    if (!isAwardingModalOpen && !selectedStageKey) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsAwardingModalOpen(false);
        setSelectedStageKey(null);
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isAwardingModalOpen, selectedStageKey]);

  const activeSchedule: PeriodPendampinganSchedule =
    viewPeriodKey === 'periode2'
      ? settings.pendampinganSchedules.periode2
      : settings.pendampinganSchedules.periode1;

  const judgingLock = useMemo(
    () => getJudgingLockStatus(activeSchedule.periode, settings),
    [activeSchedule.periode, settings]
  );

  const awarding = activeSchedule.penganugerahan;
  const isAwardingTba = !awarding || awarding.mode === 'TBA' || !isIsoYmd(awarding.startDate);
  const finalDateLabel = formatSafeRange(activeSchedule.final?.startDate, activeSchedule.final?.endDate);
  const awardingDateLabel = isAwardingTba
    ? 'Jadwal Menyusul (Dilaksanakan di Lain Waktu)'
    : formatSafeRange(awarding.startDate, awarding.endDate);

  const stages: TimelineStageItem[] = useMemo(
    () => [
      {
        key: 'pendampingan1',
        index: 1,
        title: 'Pendampingan 1',
        subtitle: 'Wajib Step 1–4 Approved',
        dateLabel: formatSafeRange(
          activeSchedule.pendampingan1.startDate,
          activeSchedule.pendampingan1.endDate
        ),
        note: `Target akhir Pendampingan 1 (${activeSchedule.periode}): Step 1 s.d. Step 4 wajib berstatus Approved oleh Fasilitator sebelum melewati batas akhir.`
      },
      {
        key: 'pendampingan2',
        index: 2,
        title: 'Pendampingan 2',
        subtitle: 'Wajib Step 5–8 Approved',
        dateLabel: formatSafeRange(
          activeSchedule.pendampingan2.startDate,
          activeSchedule.pendampingan2.endDate
        ),
        note: `Target akhir Pendampingan 2 (${activeSchedule.periode}): seluruh Risalah 8-Step (Step 1–8) wajib tuntas dan Approved sebelum masuk masa Penyisihan.`
      },
      {
        key: 'penyisihan',
        index: 3,
        title: 'Penyisihan',
        subtitle: 'Masa Penjurian · Kunci Aksi',
        dateLabel: formatSafeRange(
          activeSchedule.penyisihan.startDate,
          activeSchedule.penyisihan.endDate
        ),
        note: `Mulai tanggal ${formatIsoDateId(activeSchedule.penyisihan.startDate)}, seluruh Submit/Ganti Risalah (Circle) dan Approve/Revisi (Fasilitator) dikunci otomatis karena sudah masuk masa penjurian.`,
        isLockStage: true
      },
      {
        key: 'presentasi_final',
        index: 4,
        title: 'Presentasi Final',
        subtitle: 'Penjurian Final Makalah',
        dateLabel: finalDateLabel,
        note:
          activeSchedule.final?.note ||
          `Penjurian final makalah & presentasi ${programLabel} (${activeSchedule.periode}). Penganugerahan pemenang tidak langsung dilakukan di sesi ini, melainkan pada jadwal terpisah di acara puncak.`,
        isPresentationFinal: true
      },
      {
        key: 'penganugerahan',
        index: 5,
        title: 'Penganugerahan',
        subtitle: 'Awarding · Piala & Hadiah',
        dateLabel: awardingDateLabel,
        note:
          awarding?.note ||
          `Acara puncak Penganugerahan AICON ${settings.conventionYear} (piala/trofi, sertifikat/piagam, dan hadiah uang pembinaan untuk para pemenang).`,
        isAwardingStage: true,
        isTba: isAwardingTba
      }
    ],
    [
      activeSchedule,
      awarding?.note,
      awardingDateLabel,
      finalDateLabel,
      isAwardingTba,
      programLabel,
      settings.conventionYear
    ]
  );

  const prepStages: TimelineStageItem[] = useMemo(
    () => [
      {
        key: 'registrasi',
        index: 0,
        title: 'Sesi Registrasi',
        subtitle: 'Pendaftaran & Verifikasi Anggota Circle',
        dateLabel: formatSafeRange(
          activeSchedule.registrasi?.startDate,
          activeSchedule.registrasi?.endDate
        ),
        note:
          activeSchedule.registrasi?.note ||
          `Pendaftaran tim, Leader, Fasilitator, dan verifikasi anggota Circle (${activeSchedule.periode}).`
      },
      {
        key: 'risalah_8_step',
        index: 0,
        title: 'Risalah 8-Step',
        subtitle: 'Penyusunan & Unggah PDCA Step 1–8',
        dateLabel: formatSafeRange(
          activeSchedule.risalah8Step?.startDate,
          activeSchedule.risalah8Step?.endDate
        ),
        note:
          activeSchedule.risalah8Step?.note ||
          `Penyusunan dan unggah dokumen Risalah 8-Step (Step 1–8) serta Abstrak untuk Risalah Full Version (${activeSchedule.periode}).`
      }
    ],
    [activeSchedule]
  );

  const activeStageKey = useMemo(
    () => getActiveTimelineStage(activeSchedule),
    [activeSchedule]
  );
  const activeStageObj = stages.find(s => s.key === activeStageKey) || stages[0];
  const activeStageIndex = activeStageObj?.index || 1;
  const selectedStage = selectedStageKey
    ? [...prepStages, ...stages].find(s => s.key === selectedStageKey) || null
    : null;

  const todayLocalIso = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }, []);

  const getPrepStatus = (key: TimelineStageKey): 'ACTIVE' | 'DONE' | 'UPCOMING' => {
    const range = key === 'registrasi' ? activeSchedule.registrasi : activeSchedule.risalah8Step;
    if (!range || !isIsoYmd(range.startDate)) return 'UPCOMING';
    if (isIsoYmd(range.endDate) && todayLocalIso > range.endDate) return 'DONE';
    if (todayLocalIso >= range.startDate) return 'ACTIVE';
    return 'UPCOMING';
  };

  const combinedSuffix = awarding?.isCombinedPeriods ? ' (gabungan Periode 1 & Periode 2)' : '';
  const defaultAwardingBannerText = isAwardingTba
    ? `Presentasi Final berlangsung ${finalDateLabel}. Informasi jadwal & lokasi Penganugerahan (Awarding) akan diumumkan di lain waktu${combinedSuffix}.`
    : `Presentasi Final (${finalDateLabel}) dilanjutkan Penganugerahan & Puncak Konvensi AICON ${settings.conventionYear} di lain waktu pada ${awardingDateLabel}${
        awarding?.timeLabel ? ` (${awarding.timeLabel})` : ''
      }${combinedSuffix}.`;

  const renderCard = (stage: TimelineStageItem, extraClass = '') => {
    const isCompleted = stage.index < activeStageIndex;
    const isActive = stage.index === activeStageIndex;
    const isSelected = selectedStageKey === stage.key;

    return (
      <div
        key={stage.key}
        role="button"
        tabIndex={0}
        onClick={() => setSelectedStageKey(prev => (prev === stage.key ? null : stage.key))}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setSelectedStageKey(prev => (prev === stage.key ? null : stage.key));
          }
        }}
        className={`relative min-w-0 rounded-2xl border p-3 text-left transition-all cursor-pointer flex flex-col justify-between gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3FC7]/40 ${
          stage.isLockStage && isActive
            ? 'border-[#BE123C] bg-[#FFF5F7] shadow-xs'
            : stage.isAwardingStage
              ? isActive
                ? 'border-[#D97706] bg-[#FFFBEB] shadow-xs'
                : isSelected
                  ? 'border-[#D97706] bg-[#FFFDF5]'
                  : 'border-[#FDE68A] bg-[#FFFDF7] hover:border-[#F59E0B] hover:bg-[#FFFBEB]'
              : isActive
                ? 'border-[#8B3FC7] bg-[#F8F5FD] shadow-xs'
                : isSelected
                  ? 'border-[#8B3FC7] bg-[#FAF7FD]'
                  : isCompleted
                    ? 'border-[#DDC9EB] bg-white hover:border-[#C5A4DD] hover:bg-[#FAF7FD]'
                    : 'border-[#E8E1EF] bg-white hover:border-[#DDC9EB] hover:bg-[#FAF7FD]'
        } ${extraClass}`}
      >
        {isActive && (
          <span
            className={`absolute -top-2.5 left-3 rounded-full px-2.5 py-0.5 text-[10px] font-bold text-white whitespace-nowrap shadow-xs ${
              stage.isLockStage
                ? 'bg-[#BE123C]'
                : stage.isAwardingStage
                  ? 'bg-[#D97706]'
                  : 'bg-[#8B3FC7]'
            }`}
          >
            {stage.isLockStage
              ? 'Penjurian Aktif'
              : stage.isAwardingStage
                ? 'Puncak Awarding'
                : 'Tahap Saat Ini'}
          </span>
        )}

        <div className="space-y-1.5">
          <div className="flex items-start gap-2.5">
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold tabular-nums ${
                stage.isLockStage && isActive
                  ? 'bg-[#BE123C] text-white'
                  : stage.isAwardingStage
                    ? isActive
                      ? 'bg-[#D97706] text-white'
                      : 'bg-[#FEF3C7] text-[#B45309]'
                    : isActive
                      ? 'bg-[#8B3FC7] text-white'
                      : isCompleted
                        ? 'bg-[#4B1C75] text-white'
                        : stage.isLockStage
                          ? 'bg-[#FFE4E6] text-[#BE123C]'
                          : stage.isPresentationFinal
                            ? 'bg-[#EDE9FE] text-[#5B21B6]'
                            : 'bg-[#F1EAF8] text-[#4B1C75]'
              }`}
            >
              {isCompleted ? (
                <Check className="h-4 w-4 stroke-[2.5]" />
              ) : stage.isLockStage ? (
                <Lock className="h-3.5 w-3.5" />
              ) : stage.isPresentationFinal ? (
                <Presentation className="h-4 w-4" />
              ) : stage.isAwardingStage ? (
                <Trophy className="h-4 w-4" />
              ) : (
                stage.index
              )}
            </span>

            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-extrabold text-[#241B2B] leading-snug break-words">
                {stage.title}
              </div>
              <div
                className={`text-[11px] leading-snug mt-0.5 break-words ${
                  stage.isLockStage
                    ? 'text-[#BE123C] font-semibold'
                    : stage.isAwardingStage
                      ? 'text-[#B45309] font-semibold'
                      : stage.isPresentationFinal
                        ? 'text-[#5B21B6] font-semibold'
                        : 'text-[#756B7D]'
                }`}
              >
                {stage.subtitle}
              </div>
            </div>
          </div>

          {stage.microInfo && (
            <p className="text-[10.5px] text-[#756B7D] leading-snug pl-10">
              {stage.microInfo}
            </p>
          )}
        </div>

        <div className="pt-1 flex items-center justify-between gap-1.5 flex-wrap">
          {stage.isTba ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] border border-[#FDE68A] px-2 py-0.5 text-[10px] font-bold text-[#92400E] leading-snug">
              <Sparkles className="h-3 w-3 shrink-0" />
              <span>Jadwal Menyusul (TBA)</span>
            </span>
          ) : (
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#32114E] tabular-nums min-w-0 leading-snug">
              <Clock
                className={`h-3 w-3 shrink-0 ${
                  stage.isAwardingStage ? 'text-[#D97706]' : 'text-[#8B3FC7]'
                }`}
              />
              <span className="break-words">{stage.dateLabel}</span>
            </div>
          )}

          {stage.isAwardingStage && (
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                setIsAwardingModalOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-[#FCD34D] bg-white hover:bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold text-[#92400E] transition-colors shrink-0 cursor-pointer"
            >
              <Info className="h-3 w-3" />
              <span>Info</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <section
      aria-label="Timeline Program AICON"
      className={`rounded-2xl border border-[#E8E1EF] bg-white p-4 sm:p-5 shadow-2xs space-y-4 transition-all ${
        isAllPeriodsNeutral ? 'grayscale opacity-75' : ''
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Calendar className="h-5 w-5 text-[#4B1C75] shrink-0" aria-hidden="true" />
          <h3 className="text-[15px] font-extrabold text-[#241B2B]">
            Timeline Program {programLabel} AICON {settings.conventionYear}
          </h3>
          {isAllPeriodsNeutral ? (
            <span className="inline-flex items-center rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
              Semua Periode · Pilih Periode 1 / 2 untuk sorotan
            </span>
          ) : (
            <>
              <span className="inline-flex items-center rounded-full bg-[#F1EAF8] px-2.5 py-0.5 text-[11px] font-bold text-[#4B1C75]">
                {activeSchedule.periode}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                  activeStageObj?.isLockStage
                    ? 'border-[#FECDD3] bg-[#FFF5F7] text-[#BE123C]'
                    : activeStageObj?.isAwardingStage
                      ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]'
                      : 'border-[#C5A4DD] bg-[#F3EAF9] text-[#4B1C75]'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full shrink-0 ${
                    activeStageObj?.isLockStage
                      ? 'bg-[#BE123C]'
                      : activeStageObj?.isAwardingStage
                        ? 'bg-[#D97706]'
                        : 'bg-[#8B3FC7]'
                  }`}
                />
                <span>Posisi Saat Ini: {activeStageObj?.title}</span>
              </span>
              {judgingLock.locked && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#FECDD3] bg-[#FFF5F7] px-2.5 py-0.5 text-[10.5px] font-bold text-[#BE123C]">
                  <Lock className="h-3 w-3 shrink-0" />
                  <span>Masa Penjurian · Submit &amp; Approve Dikunci</span>
                </span>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {!lockedPeriode && (
            <div className="inline-flex items-center rounded-full bg-[#F8F5FC] border border-[#E8E1EF] p-0.5">
              <button
                type="button"
                onClick={() => {
                  setViewPeriodKey('periode1');
                  onChangePeriodeFilter?.('Periode 1');
                }}
                className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                  !isAllPeriodsNeutral && viewPeriodKey === 'periode1'
                    ? 'bg-[#4B1C75] text-white'
                    : 'text-[#4B1C75] hover:bg-[#EFE7FA]'
                }`}
              >
                Periode 1
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewPeriodKey('periode2');
                  onChangePeriodeFilter?.('Periode 2');
                }}
                className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                  !isAllPeriodsNeutral && viewPeriodKey === 'periode2'
                    ? 'bg-[#4B1C75] text-white'
                    : 'text-[#4B1C75] hover:bg-[#EFE7FA]'
                }`}
              >
                Periode 2
              </button>
            </div>
          )}

          {onManageSchedule && (
            <button
              type="button"
              onClick={() => onManageSchedule()}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#4B1C75] hover:text-[#32114E] transition-colors cursor-pointer"
            >
              <Settings2 className="h-3.5 w-3.5" />
              <span>Atur Jadwal</span>
            </button>
          )}
        </div>
      </div>

      {/* Info Sesi Registrasi & Risalah 8-Step (Compact 2-Column Strip dengan Highlight Status Berjalan) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {prepStages.map(prep => {
          const prepStatus = getPrepStatus(prep.key);
          const isPrepActive = prepStatus === 'ACTIVE';
          const isPrepDone = prepStatus === 'DONE';
          const isReg = prep.key === 'registrasi';
          return (
            <button
              key={prep.key}
              type="button"
              onClick={() => setSelectedStageKey(prep.key)}
              className={`rounded-xl border px-3.5 py-2.5 text-left transition-all cursor-pointer flex flex-wrap items-center justify-between gap-2.5 ${
                isPrepActive
                  ? 'border-[#8B3FC7] bg-[#F8F5FD] shadow-xs ring-1 ring-[#8B3FC7]/20'
                  : isPrepDone
                    ? 'border-[#DDC9EB] bg-white hover:border-[#C5A4DD] hover:bg-[#FAF7FD]'
                    : 'border-[#E8E1EF] bg-[#FAF8FC] hover:border-[#DDC9EB] hover:bg-[#F8F5FD]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${
                    isPrepActive
                      ? 'bg-[#8B3FC7] text-white'
                      : isPrepDone
                        ? 'bg-[#4B1C75] text-white'
                        : 'bg-[#F1EAF8] text-[#4B1C75]'
                  }`}
                >
                  {isPrepDone ? (
                    <Check className="h-4 w-4 stroke-[2.5]" />
                  ) : isReg ? (
                    <UserPlus className="h-4 w-4" />
                  ) : (
                    <FileText className="h-4 w-4" />
                  )}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-extrabold text-[#241B2B] leading-snug">
                      {prep.title}
                    </span>
                    {isPrepActive && (
                      <span className="rounded-full bg-[#8B3FC7] px-2 py-0.5 text-[9.5px] font-bold text-white whitespace-nowrap">
                        Sedang Berjalan
                      </span>
                    )}
                    {isPrepDone && (
                      <span className="rounded-full bg-[#F1EAF8] px-2 py-0.5 text-[9.5px] font-bold text-[#4B1C75] whitespace-nowrap">
                        Selesai
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#756B7D] leading-snug truncate">
                    {prep.subtitle}
                  </div>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-white border border-[#DDC9EB] px-2.5 py-1 text-[11px] font-bold text-[#32114E] tabular-nums whitespace-nowrap">
                <Clock className="h-3 w-3 text-[#8B3FC7] shrink-0" />
                <span>{prep.dateLabel}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Auto-fit 5-Card Timeline: 1 baris sejajar saat layar lebar, otomatis wrap rapi saat di-resize */}
      <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-[repeat(auto-fit,minmax(205px,1fr))] gap-2.5 sm:gap-3 items-stretch">
        {stages.map(stage => renderCard(stage))}
      </div>

      {/* Pop-up Modal Detail Tahap (Muncul saat salah satu tahap diklik) */}
      {selectedStage &&
        !isAwardingModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          (() => {
            const isPrep = selectedStage.key === 'registrasi' || selectedStage.key === 'risalah_8_step';
            const prepStatus = isPrep ? getPrepStatus(selectedStage.key) : null;
            const isCurrent = isPrep
              ? prepStatus === 'ACTIVE'
              : selectedStage.index === activeStageIndex;
            const isDone = isPrep
              ? prepStatus === 'DONE'
              : selectedStage.index < activeStageIndex;
            const isAwardOrFinal =
              selectedStage.key === 'presentasi_final' || selectedStage.key === 'penganugerahan';

            return (
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="timeline-stage-modal-title"
                onClick={() => setSelectedStageKey(null)}
                className="fixed inset-0 z-50 bg-[#1B0E2A]/55 backdrop-blur-xs flex items-center justify-center p-4"
              >
                <div
                  onClick={e => e.stopPropagation()}
                  className="w-full max-w-lg rounded-2xl border border-[#E8E1EF] bg-white shadow-2xl overflow-hidden"
                >
                  <div
                    className={`px-5 py-4 border-b flex items-start justify-between gap-3 ${
                      selectedStage.isLockStage
                        ? 'bg-[#FFF5F7] border-[#FECDD3]'
                        : isAwardOrFinal
                          ? 'bg-gradient-to-r from-[#FFFBEB] to-[#FEF3C7] border-[#FDE68A]'
                          : 'bg-[#F8F5FD] border-[#E8E1EF]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 text-sm font-extrabold ${
                          selectedStage.isLockStage
                            ? 'bg-[#BE123C] text-white'
                            : isAwardOrFinal
                              ? 'bg-[#D97706] text-white'
                              : isCurrent
                                ? 'bg-[#8B3FC7] text-white'
                                : 'bg-[#4B1C75] text-white'
                        }`}
                      >
                        {selectedStage.isLockStage ? (
                          <Lock className="h-5 w-5" />
                        ) : selectedStage.key === 'presentasi_final' ? (
                          <Presentation className="h-5 w-5" />
                        ) : selectedStage.key === 'penganugerahan' ? (
                          <Trophy className="h-5 w-5" />
                        ) : selectedStage.key === 'registrasi' ? (
                          <UserPlus className="h-5 w-5" />
                        ) : selectedStage.key === 'risalah_8_step' ? (
                          <FileText className="h-5 w-5" />
                        ) : (
                          selectedStage.index
                        )}
                      </span>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h4
                            id="timeline-stage-modal-title"
                            className="text-sm sm:text-base font-extrabold text-[#241B2B]"
                          >
                            {selectedStage.title}
                          </h4>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                              isCurrent
                                ? 'bg-[#8B3FC7] text-white'
                                : isDone
                                  ? 'bg-[#E8F8F0] text-[#15803D] border border-[#BBF7D0]'
                                  : 'bg-white text-[#4B1C75] border border-[#DDC9EB]'
                            }`}
                          >
                            {isCurrent
                              ? 'Posisi Saat Ini'
                              : isDone
                                ? 'Sudah Selesai'
                                : 'Tahap Berikutnya'}
                          </span>
                        </div>
                        <p className="text-[11px] font-semibold text-[#756B7D] mt-0.5">
                          {selectedStage.subtitle} · {activeSchedule.periode}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedStageKey(null)}
                      aria-label="Tutup informasi tahap"
                      className="p-1.5 rounded-lg bg-white/80 hover:bg-white text-[#4B1C75] border border-[#E8E1EF] cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="p-5 space-y-3.5 text-xs text-[#241B2B]">
                    <div className="rounded-xl border border-[#E8E1EF] bg-[#FAF8FC] p-3.5 flex items-center justify-between gap-2">
                      <span className="font-bold text-[#756B7D]">Jadwal Pelaksanaan</span>
                      <span className="inline-flex items-center gap-1.5 font-extrabold text-[#32114E] tabular-nums">
                        <Clock className="h-3.5 w-3.5 text-[#8B3FC7] shrink-0" />
                        <span>{selectedStage.dateLabel}</span>
                      </span>
                    </div>

                    <div
                      className={`rounded-xl border p-3.5 leading-relaxed ${
                        selectedStage.isLockStage
                          ? 'border-[#FECDD3] bg-[#FFF5F7] text-[#9F1239]'
                          : isAwardOrFinal
                            ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
                            : 'border-[#DDC9EB] bg-[#F8F5FD] text-[#32114E]'
                      }`}
                    >
                      <p className="font-medium">{selectedStage.note}</p>
                      {isAwardOrFinal && (
                        <p className="mt-2 pt-2 border-t border-[#FDE68A] text-[11px] font-semibold">
                          {defaultAwardingBannerText}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-5 py-3.5 bg-[#FAF8FC] border-t border-[#E8E1EF] flex flex-wrap items-center justify-end gap-2">
                    {isAwardOrFinal && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStageKey(null);
                          setIsAwardingModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#FCD34D] bg-white hover:bg-[#FEF3C7] px-3 py-2 text-xs font-bold text-[#92400E] transition-colors cursor-pointer"
                      >
                        <Trophy className="h-3.5 w-3.5" />
                        <span>Detail Awarding</span>
                      </button>
                    )}

                    {onManageSchedule && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStageKey(null);
                          onManageSchedule(isAwardOrFinal ? 'awarding' : undefined);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B3FC7] hover:bg-[#762EAA] px-3.5 py-2 text-xs font-bold text-white transition-colors cursor-pointer"
                      >
                        <Settings2 className="h-3.5 w-3.5" />
                        <span>Atur Jadwal</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setSelectedStageKey(null)}
                      className="rounded-lg border border-[#DDC9EB] bg-white hover:bg-[#F1EAF8] px-3.5 py-2 text-xs font-bold text-[#4B1C75] transition-colors cursor-pointer"
                    >
                      Tutup
                    </button>
                  </div>
                </div>
              </div>
            );
          })(),
          document.body
        )}

      {/* Awarding Detail Popover / Modal */}
      {isAwardingModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="awarding-info-modal-title"
            onClick={() => setIsAwardingModalOpen(false)}
            className="fixed inset-0 z-50 bg-[#1B0E2A]/55 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div
              onClick={e => e.stopPropagation()}
              className="w-full max-w-lg rounded-2xl border border-[#FDE68A] bg-white shadow-2xl overflow-hidden"
            >
              <div className="px-5 py-4 bg-gradient-to-r from-[#FFFBEB] to-[#FEF3C7] border-b border-[#FDE68A] flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="h-10 w-10 rounded-xl bg-[#D97706] text-white flex items-center justify-center shrink-0 shadow-xs">
                    <Trophy className="h-5 w-5" />
                  </span>
                  <div>
                    <h4
                      id="awarding-info-modal-title"
                      className="text-sm sm:text-base font-extrabold text-[#78350F]"
                    >
                      Informasi Penganugerahan (Awarding)
                    </h4>
                    <p className="text-[11px] font-semibold text-[#92400E] mt-0.5">
                      AICON {settings.conventionYear} · {activeSchedule.periode}
                      {awarding?.isCombinedPeriods ? ' (Acara Puncak Gabungan P1 & P2)' : ''}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAwardingModalOpen(false)}
                  aria-label="Tutup informasi penganugerahan"
                  className="p-1.5 rounded-lg bg-white/80 hover:bg-white text-[#92400E] border border-[#FDE68A] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs text-[#241B2B]">
                {/* Status Jadwal */}
                <div className="rounded-xl border border-[#E8E1EF] bg-[#FAF8FC] p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#756B7D]">Status Jadwal</span>
                    {isAwardingTba ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] border border-[#FDE68A] px-2.5 py-0.5 text-[11px] font-bold text-[#92400E]">
                        Dilaksanakan di Lain Waktu (TBA)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F8F0] border border-[#BBF7D0] px-2.5 py-0.5 text-[11px] font-bold text-[#15803D]">
                        Tanggal Ditetapkan
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-[#241B2B] font-bold">
                    <Calendar className="h-4 w-4 text-[#D97706] shrink-0" />
                    <span>
                      {isAwardingTba
                        ? 'Akan diumumkan pada jadwal terpisah oleh Komite HC'
                        : awardingDateLabel}
                    </span>
                  </div>

                  {!isAwardingTba && awarding?.timeLabel && (
                    <div className="flex items-center gap-2 text-[#4A3E54] font-semibold">
                      <Clock className="h-4 w-4 text-[#8B3FC7] shrink-0" />
                      <span>{awarding.timeLabel}</span>
                    </div>
                  )}

                  {awarding?.location && (
                    <div className="flex items-center gap-2 text-[#4A3E54] font-semibold">
                      <MapPin className="h-4 w-4 text-[#8B3FC7] shrink-0" />
                      <span>{awarding.location}</span>
                    </div>
                  )}
                </div>

                {/* Detail Acara Puncak & Hadiah */}
                <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-extrabold text-[#92400E]">
                    <Award className="h-4 w-4 shrink-0" />
                    <span>Rangkaian Penganugerahan &amp; Apresiasi</span>
                  </div>
                  <p className="text-[#78350F] leading-relaxed">
                    {awarding?.note ||
                      'Penganugerahan dilaksanakan pada jadwal terpisah setelah sesi Presentasi Final, mencakup penyerahan piala/trofi, sertifikat/piagam, dan hadiah uang pembinaan untuk para pemenang.'}
                  </p>
                  <p className="text-[11px] text-[#92400E]/85 pt-1 border-t border-[#FDE68A]/70">
                    Jadwal Presentasi Final ({activeSchedule.periode}):{' '}
                    <strong>{finalDateLabel}</strong> (penjurian final makalah, tanpa pengumuman pemenang langsung).
                  </p>
                </div>
              </div>

              <div className="px-5 py-3.5 bg-[#FAF8FC] border-t border-[#E8E1EF] flex flex-wrap items-center justify-end gap-2">
                {onManageSchedule && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsAwardingModalOpen(false);
                      onManageSchedule('awarding');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#D97706] hover:bg-[#B45309] px-3.5 py-2 text-xs font-bold text-white transition-colors cursor-pointer"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    <span>Ubah Jadwal Awarding</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsAwardingModalOpen(false)}
                  className="rounded-lg border border-[#DDC9EB] bg-white hover:bg-[#F1EAF8] px-3.5 py-2 text-xs font-bold text-[#4B1C75] transition-colors cursor-pointer"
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
