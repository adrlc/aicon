import React from 'react';

export const HeroVisual: React.FC = () => {
  return (
    <div className="relative w-full flex items-center justify-center lg:justify-end select-none">
      {/* Subtle ambient soft teal backdrop aura */}
      <div 
        className="absolute -right-4 top-1/2 -translate-y-1/2 w-72 h-72 sm:w-96 sm:h-96 rounded-full bg-[#4B1C75]/8 blur-3xl pointer-events-none -z-10" 
        aria-hidden="true"
      />

      {/* Hero Visual Container with restrained, smooth floating motion */}
      <div className="relative w-full max-w-xl lg:max-w-2xl xl:max-w-3xl animate-subtle-float">
        <img
          src="/assets/asset-hero-1.png"
          alt="AICON Innovation Convention — Continuous Improvement & Strategic Innovation"
          className="w-full h-auto object-contain pointer-events-none drop-shadow-[0_12px_28px_rgba(15,23,42,0.06)]"
          referrerPolicy="no-referrer"
          loading="eager"
          decoding="async"
        />
      </div>
    </div>
  );
};

export default HeroVisual;
