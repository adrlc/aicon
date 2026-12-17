import React from 'react';

interface AboutSectionProps {
  onLearnMore?: () => void;
}

export const AboutSection: React.FC<AboutSectionProps> = () => {
  return (
    <section id="about" className="relative py-16 sm:py-20 lg:py-24 bg-white border-t border-[#E8E1EF]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-16">
          {/* Left Column: Eyebrow + Dominant Heading (~45% / 5 cols) */}
          <div className="lg:col-span-5 flex flex-col items-start text-left">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#4B1C75] mb-3">
              <span className="h-1.5 w-1.5 rounded-full bg-[#8B3FC7]" />
              <span>ABOUT AICON</span>
            </div>

            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-[#241B2B] tracking-[-0.025em] leading-[1.2] font-heading text-balance">
              One Convention. Two Improvement Programs.
            </h2>
          </div>

          {/* Right Column: Explanatory Copy & Supporting Context (~55% / 7 cols) */}
          <div className="lg:col-span-7 flex flex-col justify-center space-y-5 pt-1 lg:pt-6 text-left">
            <p className="text-sm sm:text-base text-[#756B7D] leading-relaxed text-balance">
              ADR Innovation Convention (AICON) merupakan platform konvensi improvement dan innovation yang mempertemukan berbagai inisiatif perbaikan melalui dua program utama: Quality Control Circle (QCC) dan Quality Control Project (QCP).
            </p>

            <p className="text-sm sm:text-base font-semibold text-[#241B2B] leading-relaxed text-balance">
              Dua pendekatan improvement dengan karakter dan cakupan yang berbeda, dalam satu ekosistem AICON 2027.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};

export default AboutSection;
