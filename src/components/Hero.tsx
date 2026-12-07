import React from 'react';
import { ArrowRight } from 'lucide-react';
import { CURRENT_EVENT } from '../data/eventConfig';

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
    <section id="top" className="bg-[#F8F5FC] pt-2 pb-2.5 sm:pt-3 sm:pb-3">
      <div className="mx-auto max-w-[1100px] px-4 sm:px-6 lg:px-8">
        {/* AICON 2027 Hero Banner — Exact Desktop & Mobile Mockup Match */}
        <div className="relative overflow-hidden rounded-[20px] sm:rounded-[22px] bg-[#4C1A74] text-white min-h-[395px] sm:min-h-[370px] lg:h-[368px] flex items-center">
          {/* Desktop & Tablet (md+): Full-Bleed Artwork + Diagonal Ube Gradient Overlay */}
          <div className="pointer-events-none select-none hidden md:block absolute inset-0 overflow-hidden">
            <img
              src="/assets/hero-aicon-2027-desktop.jpg"
              alt="ADR Innovation Convention 2027 — Tim Improvement"
              className="h-full w-full object-cover object-[center_22%]"
              loading="eager"
              decoding="async"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(108deg, #4C1A74 0%, #4C1A74 36%, rgba(76, 26, 116, 0.85) 46%, rgba(76, 26, 116, 0.35) 56%, rgba(76, 26, 116, 0) 68%)'
              }}
              aria-hidden="true"
            />
          </div>

          {/* Mobile (< md): Same New Bright Artwork Framed on Right with Smooth Left Purple Scrim */}
          <div className="pointer-events-none select-none md:hidden absolute inset-0 overflow-hidden">
            <img
              src="/assets/hero-aicon-2027-desktop.jpg"
              alt="ADR Innovation Convention 2027 — Tim Improvement"
              className="h-full w-full object-cover object-[64%_22%]"
              loading="eager"
              decoding="async"
            />
            <div
              className="absolute inset-0 bg-gradient-to-r from-[#4C1A74]/92 via-[#4C1A74]/55 to-transparent"
              aria-hidden="true"
            />
            <div
              className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#4C1A74]/85 via-[#4C1A74]/20 to-transparent"
              aria-hidden="true"
            />
          </div>

          {/* Left Content Column */}
          <div className="relative z-10 w-full lg:w-[50%] px-5 py-6 sm:px-8 sm:py-8 lg:px-11 lg:py-9 text-left">
            {/* Eyebrow */}
            <div className="inline-flex items-center gap-2 text-[9.5px] sm:text-[11px] font-semibold uppercase tracking-[0.14em] sm:tracking-[0.16em] text-[#F2E8FC]/90 mb-3 leading-snug max-w-[200px] sm:max-w-none">
              <span className="h-[2px] w-5 sm:w-6 shrink-0 rounded-full bg-white/85" aria-hidden="true" />
              <span>ADR INNOVATION CONVENTION {CURRENT_EVENT.year}</span>
            </div>

            {/* Headline */}
            <h1 className="text-[26px] sm:text-[32px] lg:text-[40px] font-bold tracking-[-0.025em] text-white leading-[1.12] font-heading max-w-[240px] sm:max-w-none">
              Driving
              <br className="sm:hidden" /> improvement,
              <br />
              creating impact.
            </h1>

            {/* Subtitle */}
            <p className="mt-3 text-[11.5px] sm:text-[13.5px] lg:text-[14px] leading-[1.5] text-[#F2E8FC]/90 max-w-[172px] sm:max-w-[290px] lg:max-w-[380px]">
              Setiap proses memiliki peluang untuk menjadi lebih baik. Temukan improvement yang sesuai dengan tantangan di lingkungan kerja Anda.
            </p>

            {/* Primary CTA Button */}
            <div className="mt-5 sm:mt-6 flex items-center max-w-[180px] sm:max-w-[200px] lg:max-w-none">
              <button
                type="button"
                onClick={onLogin}
                className="w-full lg:w-auto inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#A34BE0] hover:bg-[#9333EA] text-white px-6 py-2.5 text-[12.5px] sm:text-[13px] font-semibold transition-colors min-h-[38px] sm:min-h-[42px]"
              >
                <span>Login Disini</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" />
              </button>
            </div>

            {/* Subtle Registration Link */}
            <p className="mt-4 text-[11px] sm:text-[12.5px] text-[#F2E8FC]/90 leading-snug">
              Ingin mendaftarkan tim baru?{' '}
              <br className="sm:hidden" />
              <button
                type="button"
                onClick={onRegisterCircle || onExplorePrograms}
                className="font-semibold text-white underline underline-offset-4 hover:text-[#F2E8FC] transition-colors"
              >
                Daftarkan Circle Anda.
              </button>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Hero;
