import React from 'react';

/**
 * Standardized AICON 2027 Hero decorative backdrop.
 * Mirrors the Circle Workspace Overview Hero visual language:
 * soft right-side ambient glow + restrained angular parallelograms.
 * Pure CSS + inline SVG, strictly decorative (pointer-events-none).
 */
interface AiconHeroBackdropProps {
  /**
   * 'default' preserves the legacy full-scale hero geometry.
   * 'landing' scales and softens the AICON geometric parallelograms for the
   * Compact Public Landing Page Hero (~300–340px desktop height).
   * 'compact' scales and softens the AICON geometric parallelograms for compact
   * authenticated workspace hero sections (150–180px height).
   */
  variant?: 'default' | 'landing' | 'compact';
}

export const AiconHeroBackdrop: React.FC<AiconHeroBackdropProps> = ({
  variant = 'default'
}) => {
  if (variant === 'landing') {
    return (
      <>
        {/* Soft restrained ambient glow calibrated for compact landing hero */}
        <div
          className="pointer-events-none select-none absolute -right-8 top-1/2 -translate-y-1/2 h-52 w-52 rounded-full bg-[#A77BCB]/13 blur-3xl"
          aria-hidden="true"
        />

        {/* Scaled AICON Geometric Parallelograms — right-anchored, subtle, proportional to ~300–340px hero */}
        <svg
          className="pointer-events-none select-none absolute inset-0 h-full w-full opacity-25 sm:opacity-65 lg:opacity-85 translate-x-14 sm:translate-x-6 lg:translate-x-0"
          viewBox="0 0 1120 260"
          fill="none"
          preserveAspectRatio="xMaxYMid slice"
          aria-hidden="true"
        >
          <path
            d="M915 268L1002 28H1086L999 268Z"
            fill="#A77BCB"
            fillOpacity="0.09"
            stroke="#DDC9EB"
            strokeOpacity="0.28"
            strokeWidth="1.35"
          />

          <path
            d="M1004 268L1066 96H1134L1072 268Z"
            fill="#C5A4DD"
            fillOpacity="0.11"
            stroke="#F1EAF8"
            strokeOpacity="0.34"
            strokeWidth="1.35"
          />
        </svg>
      </>
    );
  }

  if (variant === 'compact') {
    return (
      <>
        {/* Soft restrained ambient glow calibrated for compact workspace banners */}
        <div
          className="pointer-events-none select-none absolute -right-8 top-1/2 -translate-y-1/2 h-40 w-40 rounded-full bg-[#A77BCB]/12 blur-2xl"
          aria-hidden="true"
        />

        {/* Scaled AICON Geometric Parallelograms — subtle, right-anchored, never competes with text */}
        <svg
          className="pointer-events-none select-none absolute inset-0 h-full w-full opacity-25 sm:opacity-55 lg:opacity-75 translate-x-12 sm:translate-x-4 lg:translate-x-0"
          viewBox="0 0 1120 180"
          fill="none"
          preserveAspectRatio="xMaxYMid slice"
          aria-hidden="true"
        >
          <path
            d="M930 188L998 8H1074L1006 188Z"
            fill="#A77BCB"
            fillOpacity="0.08"
            stroke="#DDC9EB"
            strokeOpacity="0.24"
            strokeWidth="1.25"
          />

          <path
            d="M1012 188L1062 56H1126L1076 188Z"
            fill="#C5A4DD"
            fillOpacity="0.10"
            stroke="#F1EAF8"
            strokeOpacity="0.30"
            strokeWidth="1.25"
          />
        </svg>
      </>
    );
  }

  return (
    <>
      {/* Soft restrained ambient glow on right side */}
      <div
        className="pointer-events-none select-none absolute -right-10 top-1/2 -translate-y-1/2 h-64 w-64 rounded-full bg-[#A77BCB]/15 blur-3xl"
        aria-hidden="true"
      />

      {/* Restrained Primary Geometric Parallelograms (Circle Workspace Standard) */}
      <svg
        className="pointer-events-none select-none absolute inset-0 h-full w-full opacity-35 sm:opacity-80 lg:opacity-100 translate-x-10 sm:translate-x-4 lg:translate-x-0"
        viewBox="0 0 1120 260"
        fill="none"
        preserveAspectRatio="xMaxYMid slice"
        aria-hidden="true"
      >
        <path
          d="M880 268L982 14H1082L980 268Z"
          fill="#A77BCB"
          fillOpacity="0.10"
          stroke="#DDC9EB"
          strokeOpacity="0.32"
          strokeWidth="1.5"
        />

        <path
          d="M982 268L1054 88H1134L1062 268Z"
          fill="#C5A4DD"
          fillOpacity="0.12"
          stroke="#F1EAF8"
          strokeOpacity="0.38"
          strokeWidth="1.5"
        />
      </svg>
    </>
  );
};

export default AiconHeroBackdrop;
