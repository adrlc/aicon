import React from 'react';
import { ArrowRight, ChevronRight, Users, Lightbulb } from 'lucide-react';

interface ProgramsSectionProps {
  onSelectQcc: () => void;
  onSelectQcp: () => void;
  onRegisterQcc?: () => void;
  onRegisterQcp?: () => void;
}

export const ProgramsSection: React.FC<ProgramsSectionProps> = ({
  onSelectQcc,
  onSelectQcp,
  onRegisterQcc,
  onRegisterQcp,
}) => {
  return (
    <section id="programs" className="bg-[#F8F5FC] pt-2.5 pb-8 sm:pt-3 sm:pb-10">
      <div className="mx-auto max-w-[1100px] px-4 sm:px-6 lg:px-8">
        {/* Desktop & Tablet: 2-Column Flat Enterprise Cards (Exact Mockup Proportions) */}
        <div className="hidden md:grid md:grid-cols-2 gap-5 items-stretch">
          {/* Card 1: QCC */}
          <article className="relative overflow-hidden flex flex-col justify-between rounded-[18px] bg-white border border-[#EDE6F5] p-6 text-left transition-colors hover:border-[#D5BBEF]">
            {/* Subtle diagonal decorative accent strip (top-right, matching mockup) */}
            <div
              className="pointer-events-none absolute -top-2 right-10 h-24 w-9 -skew-x-25 bg-[#F2E8FC]/75"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -top-2 right-0 h-20 w-6 -skew-x-25 bg-[#F2E8FC]/45"
              aria-hidden="true"
            />

            <div className="relative z-10">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#F2E8FC] text-[#541A83]">
                  <Users className="h-6 w-6 stroke-[1.8]" />
                </div>
                <div>
                  <h2 className="text-[24px] font-bold text-[#211333] font-heading tracking-tight leading-none">
                    QCC
                  </h2>
                  <p className="mt-1 text-[13px] font-medium text-[#746A80]">
                    Quality Control Circle
                  </p>
                </div>
              </div>

              {/* Short Purple Accent Bar */}
              <div className="mt-4 h-[3.5px] w-9 rounded-full bg-[#A34BE0]" aria-hidden="true" />

              {/* Single Bold Statement */}
              <p className="mt-3 text-[16px] lg:text-[17px] font-bold text-[#211333] leading-snug">
                Untuk perbaikan di area kerja.
              </p>
            </div>

            <div className="relative z-10 mt-5">
              <button
                type="button"
                onClick={onRegisterQcc || onSelectQcc}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#E8D2FA] hover:bg-[#DFC1F8] text-[#211333] px-5 py-3 text-[13.5px] font-semibold transition-colors min-h-[42px]"
              >
                <span>Daftarkan Circle</span>
                <ArrowRight className="h-4 w-4 text-[#541A83]" />
              </button>
            </div>
          </article>

          {/* Card 2: QCP */}
          <article className="relative overflow-hidden flex flex-col justify-between rounded-[18px] bg-white border border-[#EDE6F5] p-6 text-left transition-colors hover:border-[#D5BBEF]">
            {/* Subtle diagonal decorative accent strip (top-right, matching mockup) */}
            <div
              className="pointer-events-none absolute -top-2 right-10 h-24 w-9 -skew-x-25 bg-[#F2E8FC]/75"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -top-2 right-0 h-20 w-6 -skew-x-25 bg-[#F2E8FC]/45"
              aria-hidden="true"
            />

            <div className="relative z-10">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#F2E8FC] text-[#541A83]">
                  <Lightbulb className="h-6 w-6 stroke-[1.8]" />
                </div>
                <div>
                  <h2 className="text-[24px] font-bold text-[#211333] font-heading tracking-tight leading-none">
                    QCP
                  </h2>
                  <p className="mt-1 text-[13px] font-medium text-[#746A80]">
                    Quality Control Project
                  </p>
                </div>
              </div>

              {/* Short Purple Accent Bar */}
              <div className="mt-4 h-[3.5px] w-9 rounded-full bg-[#A34BE0]" aria-hidden="true" />

              {/* Single Bold Statement */}
              <p className="mt-3 text-[16px] lg:text-[17px] font-bold text-[#211333] leading-snug">
                Untuk masalah kompleks
                <br />
                lintas departemen.
              </p>
            </div>

            <div className="relative z-10 mt-5">
              <button
                type="button"
                onClick={onRegisterQcp || onSelectQcp}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#E8D2FA] hover:bg-[#DFC1F8] text-[#211333] px-5 py-3 text-[13.5px] font-semibold transition-colors min-h-[42px]"
              >
                <span>Daftarkan Project</span>
                <ArrowRight className="h-4 w-4 text-[#541A83]" />
              </button>
            </div>
          </article>
        </div>

        {/* Mobile App View (<= 767px): Compact Horizontal Action Cards (100% Mockup Match) */}
        <div className="flex flex-col gap-3 md:hidden">
          <button
            type="button"
            onClick={onRegisterQcc || onSelectQcc}
            className="w-full flex items-center justify-between gap-3.5 rounded-2xl bg-white border border-[#EDE6F5] p-4 text-left active:bg-[#F8F5FC] transition-colors"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#F2E8FC] text-[#541A83]">
                <Users className="h-6 w-6 stroke-[1.8]" />
              </div>
              <div className="min-w-0">
                <div className="text-base font-bold text-[#211333] font-heading leading-tight">
                  QCC
                </div>
                <div className="text-xs font-medium text-[#746A80]">
                  Quality Control Circle
                </div>
                <div className="mt-1 text-xs font-semibold text-[#211333]">
                  Untuk perbaikan di area kerja.
                </div>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-[#746A80]" />
          </button>

          <button
            type="button"
            onClick={onRegisterQcp || onSelectQcp}
            className="w-full flex items-center justify-between gap-3.5 rounded-2xl bg-white border border-[#EDE6F5] p-4 text-left active:bg-[#F8F5FC] transition-colors"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#F2E8FC] text-[#541A83]">
                <Lightbulb className="h-6 w-6 stroke-[1.8]" />
              </div>
              <div className="min-w-0">
                <div className="text-base font-bold text-[#211333] font-heading leading-tight">
                  QCP
                </div>
                <div className="text-xs font-medium text-[#746A80]">
                  Quality Control Project
                </div>
                <div className="mt-1 text-xs font-semibold text-[#211333]">
                  Untuk masalah kompleks lintas departemen.
                </div>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-[#746A80]" />
          </button>
        </div>
      </div>
    </section>
  );
};

export default ProgramsSection;
