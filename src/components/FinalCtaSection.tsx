import React from 'react';
import { ArrowRight } from 'lucide-react';

interface FinalCtaSectionProps {
  onSelectQcc: () => void;
  onSelectQcp: () => void;
}

export const FinalCtaSection: React.FC<FinalCtaSectionProps> = ({
  onSelectQcc,
  onSelectQcp,
}) => {
  return (
    <section className="relative py-20 sm:py-24 lg:py-28 bg-[var(--color-background)] border-t border-[var(--color-border)]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* One Prominent Deep Teal Closing CTA Card */}
        <div className="rounded-2xl sm:rounded-3xl bg-[var(--color-primary-dark)] p-6 sm:p-10 lg:p-16 text-white shadow-sm">
          {/* Header Block */}
          <div className="max-w-3xl text-left">
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-[-0.03em] text-white leading-tight font-heading text-balance">
              Ready to Create Impact?
            </h2>

            <p className="mt-4 text-base sm:text-lg text-white/85 leading-relaxed text-balance">
              Pilih program yang sesuai dengan karakter dan cakupan improvement initiative Anda.
            </p>
          </div>

          {/* Clean Editorial Divider */}
          <div className="border-t border-white/20 my-8 sm:my-10" />

          {/* Two Equal Program Paths (No Nested Cards) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-12 md:divide-x md:divide-white/20">
            {/* QCC Path */}
            <div className="flex flex-col justify-between text-left">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-teal-200 block mb-2">
                  Quality Control Circle
                </span>
                <h3 className="text-2xl sm:text-3xl font-extrabold text-white font-heading tracking-tight mb-2.5">
                  QCC
                </h3>
                <p className="text-sm sm:text-base text-white/80 leading-relaxed">
                  Improvement berkelanjutan pada area kerja.
                </p>
              </div>

              <div className="mt-8 pt-6 border-t border-white/20">
                <button
                  type="button"
                  onClick={onSelectQcc}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-white hover:bg-teal-50 text-[var(--color-primary-dark)] text-sm font-semibold py-3.5 px-6 transition-colors shadow-xs w-full sm:w-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-white min-h-[44px]"
                >
                  <span>Explore QCC</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* QCP Path */}
            <div className="flex flex-col justify-between text-left md:pl-12 pt-8 md:pt-0 border-t md:border-t-0 border-white/20">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-teal-200 block mb-2">
                  Quality Control Project
                </span>
                <h3 className="text-2xl sm:text-3xl font-extrabold text-white font-heading tracking-tight mb-2.5">
                  QCP
                </h3>
                <p className="text-sm sm:text-base text-white/80 leading-relaxed">
                  Menyelesaikan masalah strategic di tingkat bisnis.
                </p>
              </div>

              <div className="mt-8 pt-6 border-t border-white/20">
                <button
                  type="button"
                  onClick={onSelectQcp}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-white hover:bg-teal-50 text-[var(--color-primary-dark)] text-sm font-semibold py-3.5 px-6 transition-colors shadow-xs w-full sm:w-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-white min-h-[44px]"
                >
                  <span>Explore QCP</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default FinalCtaSection;
