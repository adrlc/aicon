// src/components/committee/HcSlaReadOnlyBanner.tsx
// Banner displaying active Committee HC Jadwal Pendampingan (Periode 1 & Periode 2):
// - Pendampingan 1: Step 1–4 Approved
// - Pendampingan 2: Step 5–8 Approved
// - Strictly Read-Only for Committee Unit Usaha, with quick link to Settings for Committee HC.

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CalendarClock, ChevronDown, Info, Settings2, ShieldCheck } from 'lucide-react';
import { isIsoYmd, type HcQccSettings } from '../../types/hcSettings';
import { formatIsoDateId } from './circleHealthUtils';

interface HcSlaReadOnlyBannerProps {
  settings: HcQccSettings;
  isHcRole: boolean;
  onOpenSettings?: () => void;
  collapsible?: boolean;
  defaultExpanded?: boolean;
}

export const HcSlaReadOnlyBanner: React.FC<HcSlaReadOnlyBannerProps> = ({
  settings,
  isHcRole,
  onOpenSettings,
  collapsible = false,
  defaultExpanded = false
}) => {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const p1 = settings.pendampinganSchedules.periode1;
  const p2 = settings.pendampinganSchedules.periode2;

  const titleText = isHcRole
    ? `Jadwal Pendampingan AICON ${settings.conventionYear} (Committee HC)`
    : 'Jadwal Pendampingan HC (Read-Only)';

  const renderScheduleBody = () => (
    <div className="space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {/* Periode 1 */}
        <div className="rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold text-[#32114E] uppercase tracking-wider">
              Periode 1
            </span>
            <span className="text-[10px] font-bold text-[#4B1C75] bg-white border border-[#DDC9EB] px-2 py-0.5 rounded-full">
              Target Approved
            </span>
          </div>
          <div className="text-[11.5px] text-[#241B2B] flex items-center justify-between gap-2">
            <span className="font-semibold text-[#756B7D]">Pendampingan 1 (Step 1–4):</span>
            <strong className="font-bold text-[#32114E] tabular-nums text-right">
              {formatIsoDateId(p1.pendampingan1.startDate)} – {formatIsoDateId(p1.pendampingan1.endDate)}
            </strong>
          </div>
          <div className="text-[11.5px] text-[#241B2B] flex items-center justify-between gap-2">
            <span className="font-semibold text-[#756B7D]">Pendampingan 2 (Step 5–8):</span>
            <strong className="font-bold text-[#32114E] tabular-nums text-right">
              {formatIsoDateId(p1.pendampingan2.startDate)} – {formatIsoDateId(p1.pendampingan2.endDate)}
            </strong>
          </div>
          {p1.penyisihan && (
            <div className="text-[11.5px] text-[#241B2B] flex items-center justify-between gap-2 pt-1 border-t border-[#E8E1EF]/80">
              <span className="font-semibold text-[#BE123C]">Penyisihan (Kunci Penjurian):</span>
              <strong className="font-bold text-[#BE123C] tabular-nums text-right">
                {formatIsoDateId(p1.penyisihan.startDate)} – {formatIsoDateId(p1.penyisihan.endDate)}
              </strong>
            </div>
          )}
          {p1.final && (
            <div className="text-[11.5px] text-[#241B2B] flex items-center justify-between gap-2">
              <span className="font-semibold text-[#5B21B6]">Presentasi Final:</span>
              <strong className="font-bold text-[#5B21B6] tabular-nums text-right">
                {formatIsoDateId(p1.final.startDate)} – {formatIsoDateId(p1.final.endDate)}
              </strong>
            </div>
          )}
          {p1.penganugerahan && (
            <div className="text-[11.5px] text-[#241B2B] flex items-center justify-between gap-2">
              <span className="font-semibold text-[#B45309]">Konvensi &amp; Penghargaan / Awarding:</span>
              <strong className="font-bold text-[#B45309] tabular-nums text-right">
                {p1.penganugerahan.mode === 'TBA' || !isIsoYmd(p1.penganugerahan.startDate)
                  ? 'Jadwal Menyusul (TBA)'
                  : p1.penganugerahan.endDate && p1.penganugerahan.endDate !== p1.penganugerahan.startDate
                    ? `${formatIsoDateId(p1.penganugerahan.startDate)} – ${formatIsoDateId(p1.penganugerahan.endDate)}`
                    : formatIsoDateId(p1.penganugerahan.startDate)}
              </strong>
            </div>
          )}
        </div>

        {/* Periode 2 */}
        <div className="rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold text-[#32114E] uppercase tracking-wider">
              Periode 2
            </span>
            <span className="text-[10px] font-bold text-[#4B1C75] bg-white border border-[#DDC9EB] px-2 py-0.5 rounded-full">
              Target Approved
            </span>
          </div>
          <div className="text-[11.5px] text-[#241B2B] flex items-center justify-between gap-2">
            <span className="font-semibold text-[#756B7D]">Pendampingan 1 (Step 1–4):</span>
            <strong className="font-bold text-[#32114E] tabular-nums text-right">
              {formatIsoDateId(p2.pendampingan1.startDate)} – {formatIsoDateId(p2.pendampingan1.endDate)}
            </strong>
          </div>
          <div className="text-[11.5px] text-[#241B2B] flex items-center justify-between gap-2">
            <span className="font-semibold text-[#756B7D]">Pendampingan 2 (Step 5–8):</span>
            <strong className="font-bold text-[#32114E] tabular-nums text-right">
              {formatIsoDateId(p2.pendampingan2.startDate)} – {formatIsoDateId(p2.pendampingan2.endDate)}
            </strong>
          </div>
          {p2.penyisihan && (
            <div className="text-[11.5px] text-[#241B2B] flex items-center justify-between gap-2 pt-1 border-t border-[#E8E1EF]/80">
              <span className="font-semibold text-[#BE123C]">Penyisihan (Kunci Penjurian):</span>
              <strong className="font-bold text-[#BE123C] tabular-nums text-right">
                {formatIsoDateId(p2.penyisihan.startDate)} – {formatIsoDateId(p2.penyisihan.endDate)}
              </strong>
            </div>
          )}
          {p2.final && (
            <div className="text-[11.5px] text-[#241B2B] flex items-center justify-between gap-2">
              <span className="font-semibold text-[#5B21B6]">Presentasi Final:</span>
              <strong className="font-bold text-[#5B21B6] tabular-nums text-right">
                {formatIsoDateId(p2.final.startDate)} – {formatIsoDateId(p2.final.endDate)}
              </strong>
            </div>
          )}
          {p2.penganugerahan && (
            <div className="text-[11.5px] text-[#241B2B] flex items-center justify-between gap-2">
              <span className="font-semibold text-[#B45309]">Konvensi &amp; Penghargaan / Awarding:</span>
              <strong className="font-bold text-[#B45309] tabular-nums text-right">
                {p2.penganugerahan.mode === 'TBA' || !isIsoYmd(p2.penganugerahan.startDate)
                  ? 'Jadwal Menyusul (TBA)'
                  : p2.penganugerahan.endDate && p2.penganugerahan.endDate !== p2.penganugerahan.startDate
                    ? `${formatIsoDateId(p2.penganugerahan.startDate)} – ${formatIsoDateId(p2.penganugerahan.endDate)}`
                    : formatIsoDateId(p2.penganugerahan.startDate)}
              </strong>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#756B7D]">
        <span>
          Status <strong className="text-[#4B1C75]">On Track</strong> berlaku selama masih dalam rentang tanggal Pendampingan; berubah <strong className="text-[#BE123C]">Terlambat</strong> bila melewati tanggal akhir tanpa memenuhi target Step Approved.
        </span>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-white border border-[#DDC9EB] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#4B1C75]">
            <CalendarClock className="h-3 w-3 shrink-0" />
            <span>Diperbarui {formatIsoDateId(settings.updatedAt)}</span>
          </span>
          {isHcRole && onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B3FC7] hover:bg-[#762EAA] text-white px-3 py-1 text-[11px] font-bold transition-colors whitespace-nowrap"
            >
              <Settings2 className="h-3.5 w-3.5 shrink-0" />
              <span>Atur Jadwal &amp; Notif WA</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  if (collapsible) {
    return (
      <section
        aria-label="Jadwal Pendampingan Komite HC"
        className="rounded-2xl border border-[#DDC9EB] bg-white overflow-hidden shadow-2xs"
      >
        <button
          type="button"
          onClick={() => setIsExpanded(prev => !prev)}
          aria-expanded={isExpanded}
          className="w-full px-4 py-2.5 sm:px-5 flex items-center justify-between gap-3 text-left hover:bg-[#F8F5FD]/80 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8B3FC7]"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-7 w-7 rounded-lg bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center shrink-0">
              {isHcRole ? <ShieldCheck className="h-4 w-4" /> : <Info className="h-4 w-4" />}
            </div>
            <span className="text-xs sm:text-[13px] font-extrabold text-[#32114E] truncate">
              {titleText}
            </span>
          </div>
          <span
            className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#F1EAF8] text-[#4B1C75] shrink-0 transition-colors"
            aria-hidden="true"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform duration-200 ${
                isExpanded ? 'rotate-180' : ''
              }`}
            />
          </span>
        </button>

        <AnimatePresence initial={false}>
          {isExpanded && (
            <motion.div
              key="hc-schedule-body"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: 'easeInOut' }}
              className="overflow-hidden"
            >
              <div className="border-t border-[#E8E1EF] bg-white px-4 py-3.5 sm:px-5">
                {renderScheduleBody()}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    );
  }

  return (
    <section
      aria-label="Jadwal Pendampingan Komite HC"
      className="rounded-2xl border border-[#DDC9EB] bg-white px-4 py-3.5 sm:px-5 space-y-3 shadow-2xs"
    >
      <div className="flex items-center gap-2.5">
        <div className="h-8 w-8 rounded-lg bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center shrink-0">
          {isHcRole ? <ShieldCheck className="h-4 w-4" /> : <Info className="h-4 w-4" />}
        </div>
        <div className="text-xs font-extrabold text-[#32114E]">{titleText}</div>
      </div>
      {renderScheduleBody()}
    </section>
  );
};
