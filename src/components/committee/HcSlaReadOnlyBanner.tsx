// src/components/committee/HcSlaReadOnlyBanner.tsx
// Banner displaying active HC SLA rules:
// - For Committee Unit Usaha: strictly Read-Only info banner showing active rules set by Committee HC.
// - For Committee HC (Pusat): compact active rule summary with quick navigation to Schedule & SLA Settings.

import React from 'react';
import { CalendarClock, Info, Settings2, ShieldCheck } from 'lucide-react';
import type { HcQccSettings } from '../../types/hcSettings';
import { formatIsoDateId } from './circleHealthUtils';

interface HcSlaReadOnlyBannerProps {
  settings: HcQccSettings;
  isHcRole: boolean;
  onOpenSettings?: () => void;
}

export const HcSlaReadOnlyBanner: React.FC<HcSlaReadOnlyBannerProps> = ({
  settings,
  isHcRole,
  onOpenSettings
}) => {
  const { lateDaysThreshold, warningDaysThreshold } = settings.sla;
  const pendampinganEvent = settings.mainEvents.find(m => m.key === 'pendampingan');

  return (
    <section
      aria-label="Ketentuan SLA Aktif Komite HC"
      className="rounded-2xl border border-[#DDC9EB] bg-white px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3"
    >
      <div className="flex items-start gap-3 min-w-0">
        <div className="h-9 w-9 rounded-xl bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center shrink-0 mt-0.5">
          {isHcRole ? <ShieldCheck className="h-4.5 w-4.5" /> : <Info className="h-4.5 w-4.5" />}
        </div>
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#241B2B]">
            <span>
              {isHcRole
                ? 'Ketentuan SLA & Jadwal Global Aktif (Committee HC)'
                : 'Ketentuan Aktif HC (Read-Only)'}
            </span>
            <span className="text-[#756B7D] font-normal">·</span>
            <span className="text-[#756B7D] font-medium tabular-nums">
              Diperbarui {formatIsoDateId(settings.updatedAt)} oleh {settings.updatedBy}
            </span>
          </div>
          <p className="text-xs sm:text-[13px] text-[#241B2B] leading-relaxed">
            <strong className="text-[#BE123C] font-semibold">Terlambat</strong> jika{' '}
            <span className="font-bold tabular-nums">&gt; {lateDaysThreshold} hari</span> sejak
            daftar belum upload risalah (0/8) ·{' '}
            <strong className="text-[#B45309] font-semibold">Perlu Perhatian</strong> jika memiliki
            revisi aktif atau{' '}
            <span className="font-bold tabular-nums">&ge; {warningDaysThreshold} hari</span> belum
            upload risalah.
          </p>
          {pendampinganEvent && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-[#756B7D]">
              <CalendarClock className="h-3.5 w-3.5 text-[#4B1C75] shrink-0" />
              <span>
                Jadwal Pendampingan HC:{' '}
                <strong className="text-[#241B2B] font-semibold tabular-nums">
                  {formatIsoDateId(pendampinganEvent.startDate)}
                  {pendampinganEvent.endDate &&
                  pendampinganEvent.endDate !== pendampinganEvent.startDate
                    ? ` – ${formatIsoDateId(pendampinganEvent.endDate)}`
                    : ''}
                </strong>
              </span>
            </div>
          )}
        </div>
      </div>

      {isHcRole && onOpenSettings && (
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DDC9EB] bg-[#F8F5FD] hover:bg-[#F1EAF8] px-3.5 py-2 text-xs font-bold text-[#4B1C75] transition-colors whitespace-nowrap shrink-0 self-start md:self-center"
        >
          <Settings2 className="h-3.5 w-3.5" />
          <span>Atur Jadwal &amp; SLA</span>
        </button>
      )}
    </section>
  );
};
