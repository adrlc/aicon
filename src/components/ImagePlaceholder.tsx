import React from 'react';

interface ImagePlaceholderProps {
  aspectRatio?: '16:9' | '4:3' | '21:9' | '1:1';
  className?: string;
  variant?: 'hero' | 'editorial' | 'architecture';
  src?: string;
  alt?: string;
}

export const ImagePlaceholder: React.FC<ImagePlaceholderProps> = ({
  aspectRatio = '16:9',
  className = '',
  variant = 'hero',
  src,
  alt = 'AICON Event Visual'
}) => {
  if (src) {
    return (
      <div className={`overflow-hidden rounded-xl bg-[#F1EAF8] ${className}`}>
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  const ratioClass = {
    '16:9': 'aspect-video',
    '4:3': 'aspect-[4/3]',
    '21:9': 'aspect-[21/9]',
    '1:1': 'aspect-square',
  }[aspectRatio];

  return (
    <div
      className={`relative w-full ${ratioClass} overflow-hidden rounded-xl border border-[#E8E1EF] bg-gradient-to-br from-[#F8F5FD] via-[#F1EAF8] to-[#F1EAF8] ${className}`}
      aria-label="Editorial visual element"
      role="img"
    >
      {/* Subtle architectural geometric grid lines */}
      <svg
        className="absolute inset-0 h-full w-full stroke-[#4B1C75]/10"
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
      >
        <defs>
          <pattern
            id={`arch-grid-${variant}`}
            width="48"
            height="48"
            patternUnits="userSpaceOnUse"
          >
            <path d="M 48 0 L 0 0 0 48" fill="none" strokeWidth="1" strokeDasharray="3 3" />
          </pattern>
          <linearGradient id={`accent-grad-${variant}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#4B1C75" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#241B2B" stopOpacity="0.05" />
          </linearGradient>
        </defs>
        <rect width="100%" height="100%" fill={`url(#arch-grid-${variant})`} />
      </svg>

      {/* Abstract architectural and depth composition */}
      <div className="absolute inset-0 flex items-center justify-center p-8">
        <div className="relative w-full h-full max-w-lg max-h-64 flex items-center justify-center">
          {/* Layered isometric/architectural depth planes */}
          <div className="absolute -top-6 -left-6 w-3/4 h-3/4 rounded-lg border border-[#4B1C75]/20 bg-[#4B1C75]/5 transform -rotate-1 transition-transform duration-700 hover:rotate-0" />
          <div className="absolute -bottom-6 -right-6 w-3/4 h-3/4 rounded-lg border border-[#241B2B]/15 bg-[#241B2B]/5 transform rotate-2 transition-transform duration-700 hover:rotate-0" />
          
          <div className="relative z-10 w-full h-full rounded-lg border border-white/80 bg-white/60 backdrop-blur-xs p-6 shadow-xs flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#8B3FC7]" />
                <span className="text-xs font-semibold uppercase tracking-wider text-[#241B2B]">AICON Visual</span>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-[#756B7D]">AICON</span>
            </div>

            <div className="space-y-1.5 my-auto">
              <div className="h-1.5 w-1/3 rounded-full bg-[#4B1C75]/30" />
              <div className="h-1 w-2/3 rounded-full bg-[#241B2B]/15" />
              <div className="h-1 w-1/2 rounded-full bg-[#241B2B]/10" />
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-[#4B1C75]/10 text-[11px] text-[#756B7D]">
              <span className="font-medium text-[#4B1C75]">ADR Innovation Convention</span>
              <span>Frontline Innovation</span>
            </div>
          </div>
        </div>
      </div>

      {/* Subtle corner light reflection */}
      <div className="pointer-events-none absolute -top-12 -right-12 w-48 h-48 rounded-full bg-[#4B1C75]/15 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-12 -left-12 w-48 h-48 rounded-full bg-[#241B2B]/10 blur-2xl" />
    </div>
  );
};
