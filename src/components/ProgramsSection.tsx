import React from 'react';
import { ArrowRight } from 'lucide-react';

interface ProgramsSectionProps {
  onSelectQcc: () => void;
  onSelectQcp: () => void;
}

export const ProgramsSection: React.FC<ProgramsSectionProps> = ({
  onSelectQcc,
  onSelectQcp,
}) => {
  return (
    <section id="programs" className="relative py-20 sm:py-24 lg:py-28 bg-[var(--color-background-soft)] border-t border-[var(--color-border)]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="max-w-3xl mb-12 sm:mb-16 text-left">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--color-primary)] mb-3">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-primary)]" />
            <span>PROGRAMS</span>
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-[var(--color-text)] tracking-[-0.03em] font-heading leading-tight text-balance">
            Two Paths. One Purpose: Improvement.
          </h2>
        </div>

        {/* Two Functional Editorial Cards (Equal Importance) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
          {/* Card 1: QCC */}
          <article className="flex flex-col justify-between rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-6 sm:p-8 lg:p-10 shadow-sm text-left">
            <div>
              {/* Program Identifier & Name */}
              <div className="mb-6">
                <h3 className="text-3xl sm:text-4xl font-extrabold text-[var(--color-text)] font-heading tracking-tight">
                  QCC
                </h3>
                <p className="mt-1 text-base sm:text-lg font-semibold text-[var(--color-primary)]">
                  Quality Control Circle
                </p>
              </div>

              {/* Definition */}
              <p className="text-sm sm:text-base text-[var(--color-text-muted)] leading-relaxed mb-8">
                Quality Control Circle (QCC) adalah kelompok kecil karyawan dari unit kerja yang sama yang secara sukarela bertemu secara berkala untuk mengidentifikasi, menganalisis, dan memecahkan masalah terkait pekerjaan guna meningkatkan mutu, efisiensi, dan produktivitas.
              </p>

              {/* Supporting Metadata */}
              <div className="space-y-4 pt-6 border-t border-[var(--color-border)]">
                <div>
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                    Purpose
                  </span>
                  <p className="text-sm sm:text-base text-[var(--color-text)]">
                    Improvement berkelanjutan pada area kerja.
                  </p>
                </div>

                <div>
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                    Method
                  </span>
                  <p className="text-sm sm:text-base text-[var(--color-text)]">
                    8-Step Risalah
                  </p>
                </div>

                <div>
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                    Category
                  </span>
                  <p className="text-sm sm:text-base text-[var(--color-text)]">
                    Technical · Non-Technical
                  </p>
                </div>
              </div>
            </div>

            {/* CTA */}
            <div className="mt-8 pt-6 border-t border-[var(--color-border)]">
              <button
                type="button"
                onClick={onSelectQcc}
                className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--color-primary)] hover:text-[var(--color-primary-dark)] transition-colors group focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] rounded-md py-1.5 min-h-[44px]"
              >
                <span>Pelajari QCC</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </button>
            </div>
          </article>

          {/* Card 2: QCP */}
          <article className="flex flex-col justify-between rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-6 sm:p-8 lg:p-10 shadow-sm text-left">
            <div>
              {/* Program Identifier & Name */}
              <div className="mb-6">
                <h3 className="text-3xl sm:text-4xl font-extrabold text-[var(--color-text)] font-heading tracking-tight">
                  QCP
                </h3>
                <p className="mt-1 text-base sm:text-lg font-semibold text-[var(--color-primary)]">
                  Quality Control Project
                </p>
              </div>

              {/* Definition */}
              <p className="text-sm sm:text-base text-[var(--color-text-muted)] leading-relaxed mb-8">
                Quality Control Project (QCP) adalah kelompok perbaikan lintas departemen atau fungsi yang bekerja sama untuk memecahkan masalah operasional kompleks dalam sebuah perusahaan.
              </p>

              {/* Supporting Metadata - No Invented Category */}
              <div className="space-y-4 pt-6 border-t border-[var(--color-border)]">
                <div>
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                    Purpose
                  </span>
                  <p className="text-sm sm:text-base text-[var(--color-text)]">
                    Menyelesaikan masalah strategic di tingkat bisnis.
                  </p>
                </div>

                <div>
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-1">
                    Method
                  </span>
                  <p className="text-sm sm:text-base text-[var(--color-text)]">
                    DMAIC
                  </p>
                </div>
              </div>
            </div>

            {/* CTA */}
            <div className="mt-8 pt-6 border-t border-[var(--color-border)]">
              <button
                type="button"
                onClick={onSelectQcp}
                className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--color-primary)] hover:text-[var(--color-primary-dark)] transition-colors group focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] rounded-md py-1.5 min-h-[44px]"
              >
                <span>Pelajari QCP</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </button>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
};

export default ProgramsSection;
