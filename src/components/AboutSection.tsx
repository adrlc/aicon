import React from 'react';

interface AboutSectionProps {
  onLearnMore?: () => void;
}

export const AboutSection: React.FC<AboutSectionProps> = () => {
  return (
    <section id="about" className="relative pt-24 sm:pt-28 lg:pt-32 pb-20 sm:pb-24 lg:pb-28 bg-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-16">
          {/* Left Column: Eyebrow + Dominant Heading (~45% / 5 cols) */}
          <div className="lg:col-span-5 flex flex-col items-start text-left">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#008FA8] mb-4">
              <span className="h-1.5 w-1.5 rounded-full bg-[#008FA8]" />
              <span>ABOUT AICON</span>
            </div>

            <h2 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-bold text-[#0F172A] tracking-[-0.03em] leading-[1.18] font-heading text-balance">
              One Convention. Two Improvement Programs.
            </h2>
          </div>

          {/* Right Column: Explanatory Copy & Supporting Context (~55% / 7 cols) */}
          <div className="lg:col-span-7 flex flex-col justify-center space-y-6 pt-1 lg:pt-8 text-left">
            <p className="text-base sm:text-lg text-[#475569] leading-relaxed text-balance">
              ADR Innovation Convention (AICON) merupakan platform konvensi improvement dan innovation yang mempertemukan berbagai inisiatif perbaikan melalui dua program utama: Quality Control Circle (QCC) dan Quality Control Project (QCP).
            </p>

            <p className="text-sm sm:text-base font-medium text-[#0F172A] leading-relaxed text-balance">
              Dua pendekatan improvement dengan karakter dan cakupan yang berbeda, dalam satu ecosystem AICON.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};

export default AboutSection;
