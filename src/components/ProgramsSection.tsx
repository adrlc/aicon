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
    <section id="programs" className="bg-[#F8F5FD] pt-2.5 pb-8 sm:pt-3 sm:pb-10">
      <div className="mx-auto max-w-[1100px] px-4 sm:px-6 lg:px-8">
        {/* Desktop & Tablet: 2-Column Flat Enterprise Cards */}
        <div className="hidden md:grid md:grid-cols-2 gap-5 items-stretch">
          {/* Card 1: QCC */}
          <article className="relative overflow-hidden flex flex-col justify-between rounded-[18px] bg-white border border-[#E8E1EF] p-6 lg:p-7 text-left transition-colors hover:border-[#DDC9EB]">
            {/* Subtle restrained decorative accent strip */}
            <div
              className="pointer-events-none absolute -top-2 right-10 h-24 w-9 -skew-x-25 bg-[#F8F5FC]"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -top-2 right-0 h-20 w-6 -skew-x-25 bg-[#F1EAF8]/60"
              aria-hidden="true"
            />

            <div className="relative z-10">
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#F1EAF8] text-[#4B1C75]">
                  <Users className="h-6 w-6 stroke-[1.8]" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-[24px] font-bold text-[#24152F] font-heading tracking-[-0.02em] leading-[1.15]">
                    QCC
                  </h2>
                  <p className="mt-1 text-[14px] font-normal text-[#77717D] leading-[1.4]">
                    Quality Control Circle
                  </p>
                </div>
              </div>

              {/* Short Primary Accent Bar */}
              <div className="mt-4 lg:mt-5 h-[3px] w-10 rounded-full bg-[#8B3FC7]" aria-hidden="true" />

              {/* Single Bold Statement */}
              <p className="mt-4 max-w-[380px] text-[15px] lg:text-[16px] font-semibold text-[#24152F] leading-[1.5] text-pretty">
                Untuk perbaikan di area{'\u00A0'}kerja.
              </p>
            </div>

            <div className="relative z-10 mt-6 lg:mt-7">
              <button
                type="button"
                onClick={onRegisterQcc || onSelectQcc}
                className="group w-full inline-flex items-center justify-center gap-2.5 whitespace-nowrap rounded-xl border-[1.5px] border-[#4B1C75] bg-white hover:bg-[#F3EAF9] hover:border-[#3D155F] hover:text-[#3D155F] active:bg-[#E8DAF4] active:scale-[0.99] text-[#4B1C75] px-5 py-3 text-[15px] lg:text-[16px] font-bold tracking-[0.15px] leading-[1.2] min-h-[46px] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3FC7] focus-visible:ring-offset-2 focus-visible:ring-offset-white cursor-pointer"
              >
                <span>Daftarkan Circle</span>
                <ArrowRight className="h-[18px] w-[18px] shrink-0 text-current transition-transform duration-150 group-hover:translate-x-0.5" strokeWidth={2.25} />
              </button>
            </div>
          </article>

          {/* Card 2: QCP */}
          <article className="relative overflow-hidden flex flex-col justify-between rounded-[18px] bg-white border border-[#E8E1EF] p-6 lg:p-7 text-left transition-colors hover:border-[#DDC9EB]">
            {/* Subtle restrained decorative accent strip */}
            <div
              className="pointer-events-none absolute -top-2 right-10 h-24 w-9 -skew-x-25 bg-[#F8F5FC]"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -top-2 right-0 h-20 w-6 -skew-x-25 bg-[#F1EAF8]/60"
              aria-hidden="true"
            />

            <div className="relative z-10">
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#F1EAF8] text-[#4B1C75]">
                  <Lightbulb className="h-6 w-6 stroke-[1.8]" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-[24px] font-bold text-[#24152F] font-heading tracking-[-0.02em] leading-[1.15]">
                    QCP
                  </h2>
                  <p className="mt-1 text-[14px] font-normal text-[#77717D] leading-[1.4]">
                    Quality Control Project
                  </p>
                </div>
              </div>

              {/* Short Primary Accent Bar */}
              <div className="mt-4 lg:mt-5 h-[3px] w-10 rounded-full bg-[#8B3FC7]" aria-hidden="true" />

              {/* Single Bold Statement */}
              <p className="mt-4 max-w-[380px] text-[15px] lg:text-[16px] font-semibold text-[#24152F] leading-[1.5] text-pretty">
                Untuk masalah kompleks lintas{'\u00A0'}departemen.
              </p>
            </div>

            <div className="relative z-10 mt-6 lg:mt-7">
              <button
                type="button"
                onClick={onRegisterQcp || onSelectQcp}
                className="group w-full inline-flex items-center justify-center gap-2.5 whitespace-nowrap rounded-xl border-[1.5px] border-[#4B1C75] bg-white hover:bg-[#F3EAF9] hover:border-[#3D155F] hover:text-[#3D155F] active:bg-[#E8DAF4] active:scale-[0.99] text-[#4B1C75] px-5 py-3 text-[15px] lg:text-[16px] font-bold tracking-[0.15px] leading-[1.2] min-h-[46px] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3FC7] focus-visible:ring-offset-2 focus-visible:ring-offset-white cursor-pointer"
              >
                <span>Daftarkan Project</span>
                <ArrowRight className="h-[18px] w-[18px] shrink-0 text-current transition-transform duration-150 group-hover:translate-x-0.5" strokeWidth={2.25} />
              </button>
            </div>
          </article>
        </div>

        {/* Mobile App View (<= 767px): Compact Horizontal Action Cards */}
        <div className="flex flex-col gap-3 md:hidden">
          <button
            type="button"
            onClick={onRegisterQcc || onSelectQcc}
            className="w-full flex items-center justify-between gap-4 rounded-2xl bg-white border border-[#E8E1EF] p-4 text-left active:bg-[#F8F5FC] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3FC7] focus-visible:ring-offset-2"
          >
            <div className="flex items-center gap-4 min-w-0">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#F1EAF8] text-[#4B1C75]">
                <Users className="h-6 w-6 stroke-[1.8]" />
              </div>
              <div className="min-w-0">
                <div className="text-[20px] font-bold text-[#24152F] font-heading tracking-[-0.015em] leading-[1.2]">
                  QCC
                </div>
                <div className="mt-1 text-[13.5px] font-normal text-[#77717D] leading-[1.35]">
                  Quality Control Circle
                </div>
                <div className="mt-1.5 text-[14px] font-semibold text-[#24152F] leading-[1.45] text-pretty">
                  Untuk perbaikan di area{'\u00A0'}kerja.
                </div>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-[#77717D]" />
          </button>

          <button
            type="button"
            onClick={onRegisterQcp || onSelectQcp}
            className="w-full flex items-center justify-between gap-4 rounded-2xl bg-white border border-[#E8E1EF] p-4 text-left active:bg-[#F8F5FC] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3FC7] focus-visible:ring-offset-2"
          >
            <div className="flex items-center gap-4 min-w-0">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#F1EAF8] text-[#4B1C75]">
                <Lightbulb className="h-6 w-6 stroke-[1.8]" />
              </div>
              <div className="min-w-0">
                <div className="text-[20px] font-bold text-[#24152F] font-heading tracking-[-0.015em] leading-[1.2]">
                  QCP
                </div>
                <div className="mt-1 text-[13.5px] font-normal text-[#77717D] leading-[1.35]">
                  Quality Control Project
                </div>
                <div className="mt-1.5 text-[14px] font-semibold text-[#24152F] leading-[1.45] text-pretty">
                  Untuk masalah kompleks lintas{'\u00A0'}departemen.
                </div>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-[#77717D]" />
          </button>
        </div>
      </div>
    </section>
  );
};

export default ProgramsSection;
