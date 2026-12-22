import React from 'react';
import { ArrowRight } from 'lucide-react';
import { CURRENT_EVENT } from '../data/eventConfig';
import { AiconHeroBackdrop } from './common/AiconHeroBackdrop';

interface HeroProps {
  onExplorePrograms: () => void;
  onLogin: () => void;
  onRegisterCircle?: () => void;
}

export const Hero: React.FC<HeroProps> = ({
  onExplorePrograms,
  onLogin,
  onRegisterCircle,
}) => {
  return (
    <section id="top" className="bg-[#F8F5FD] pt-2 pb-3 sm:pt-3 sm:pb-4">
      <div className="mx-auto max-w-[1100px] px-4 sm:px-6 lg:px-8">
        {/* AICON 2027 Refined Compact Landing Page Hero Banner */}
        <div className="hero-gradient-surface relative overflow-hidden rounded-[20px] sm:rounded-[24px] text-white flex items-center shadow-md shadow-[#4B1C75]/15">
          <AiconHeroBackdrop variant="landing" />

          {/* Content Column with Refined Left Alignment & Proportional Spacing */}
          <div className="relative z-10 w-full max-w-[720px] px-6 sm:px-10 lg:px-16 py-8 sm:py-9 lg:py-10 text-left flex flex-col justify-center">
            {/* Eyebrow */}
            <div className="inline-flex items-center gap-2.5 text-[12px] sm:text-[12.5px] font-semibold uppercase tracking-[0.16em] text-[#E9DDF3] mb-3 leading-snug">
              <span className="h-[2px] w-6 shrink-0 rounded-full bg-[#E9DDF3]/85" aria-hidden="true" />
              <span>ADR INNOVATION CONVENTION {CURRENT_EVENT.year}</span>
            </div>

            {/* Headline */}
            <h1 className="text-[32px] sm:text-[42px] lg:text-[46px] font-bold tracking-[-0.6px] lg:tracking-(-0.8px) text-[#FFFFFF] leading-[1.15] font-heading text-balance">
              Driving improvement,
              <br />
              creating impact.
            </h1>

            {/* Subtitle */}
            <p className="mt-3.5 text-[16px] sm:text-[17px] lg:text-[17.5px] font-normal leading-[1.55] text-[#F3EAFB] max-w-[680px] text-pretty">
              Setiap proses memiliki peluang untuk menjadi lebih baik. Temukan improvement yang sesuai dengan tantangan di lingkungan kerja{'\u00A0'}Anda.
            </p>

            {/* CTA Group: Primary Button + Secondary Link Directly Below */}
            <div className="mt-5 sm:mt-6 flex flex-col items-start gap-4">
              <button
                type="button"
                onClick={onLogin}
                className="group inline-flex items-center justify-center gap-2.5 whitespace-nowrap rounded-full bg-[#8B3FC7] hover:bg-[#9B4DCA] active:bg-[#762EAA] active:scale-[0.99] border border-white/15 text-[#FFFFFF] px-8 py-3 text-[15.5px] sm:text-[16px] font-semibold tracking-[0.15px] leading-[1.2] min-h-[48px] sm:min-h-[50px] shadow-[0_8px_24px_-10px_rgba(27,9,44,0.65)] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#4B1C75] cursor-pointer"
              >
                <span>Login Disini</span>
                <ArrowRight className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5" strokeWidth={2.25} />
              </button>

              <p className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-[14.5px] sm:text-[15px] font-normal text-[#F3EAFB] leading-[1.45]">
                <span>Ingin mendaftarkan tim baru?</span>
                <button
                  type="button"
                  onClick={onRegisterCircle || onExplorePrograms}
                  className="font-semibold text-[#FFFFFF] underline decoration-white/75 underline-offset-4 hover:decoration-white hover:text-[#F3EAFB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/85 focus-visible:ring-offset-2 focus-visible:ring-offset-[#4B1C75] rounded-sm transition-colors cursor-pointer"
                >
                  Daftarkan Circle{'\u00A0'}Anda.
                </button>
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Hero;
