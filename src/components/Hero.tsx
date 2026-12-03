import React from 'react';
import { HeroVisual } from './HeroVisual';
import { ArrowRight, Lock } from 'lucide-react';
import { CURRENT_EVENT } from '../data/eventConfig';

interface HeroProps {
  onExplorePrograms: () => void;
  onLogin: () => void;
}

export const Hero: React.FC<HeroProps> = ({ onExplorePrograms, onLogin }) => {
  return (
    <section className="relative overflow-hidden bg-[#F8FAFC] py-14 sm:py-20 lg:py-24 border-b border-[#E2E8F0]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-8">
          {/* Left Column (Hero Content - ~40% on Desktop) */}
          <div className="lg:col-span-5 flex flex-col items-start text-left">
            {/* 1. Eyebrow */}
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#008FA8] mb-4">
              <span className="h-1.5 w-1.5 rounded-full bg-[#008FA8]" />
              <span>ADR INNOVATION CONVENTION</span>
            </div>

            {/* 2. Headline */}
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-[-0.03em] text-[#0F172A] leading-[1.15] text-balance font-heading">
              Driving Improvement.{' '}
              <span className="text-[#008FA8]">
                Creating Impact.
              </span>
            </h1>

            {/* 3. Supporting Description */}
            <p className="mt-5 text-base sm:text-lg leading-relaxed text-[#475569] text-balance">
              {CURRENT_EVENT.supportingCopy}
            </p>

            {/* 4. Event Context Badge (Informational marker, medium radius) */}
            <div className="mt-5">
              <div className="inline-flex items-center gap-2 rounded-md bg-white border border-[#CBD5E1] px-3 py-1 text-xs font-semibold text-[#0F172A] shadow-xs">
                <span className="h-1.5 w-1.5 rounded-full bg-[#008FA8]" />
                <span>{CURRENT_EVENT.edition} · {CURRENT_EVENT.year}</span>
              </div>
            </div>

            {/* 5. Editorial Action Buttons (Medium radius, high contrast) */}
            <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 w-full sm:w-auto">
              <button
                type="button"
                onClick={onExplorePrograms}
                className="inline-flex items-center justify-center gap-2 rounded-[10px] bg-[#008FA8] hover:bg-[#007D93] text-white px-6 py-3.5 text-sm font-semibold shadow-xs hover:shadow-sm transition-all w-full sm:w-auto min-h-[44px]"
              >
                <span>Explore Programs</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={onLogin}
                className="inline-flex items-center justify-center gap-2 rounded-[10px] bg-white hover:bg-slate-50 border border-[#CBD5E1] text-[#0F172A] px-5 py-3.5 text-sm font-semibold shadow-xs transition-colors w-full sm:w-auto min-h-[44px]"
              >
                <Lock className="h-4 w-4 text-[#008FA8]" />
                <span>Login</span>
              </button>
            </div>
          </div>

          {/* Right Column (Hero Visual Anchor - ~60% on Desktop) */}
          <div className="lg:col-span-7 flex justify-center lg:justify-end">
            <HeroVisual />
          </div>
        </div>
      </div>
    </section>
  );
};

export default Hero;
