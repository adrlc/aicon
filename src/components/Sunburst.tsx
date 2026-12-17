import React from 'react';

interface SunburstProps {
  className?: string;
  size?: number;
  color?: string;
}

export const Sunburst: React.FC<SunburstProps> = ({
  className = '',
  size = 48,
  color = '#8B3FC7'
}) => {
  // 16-point geometric radiating corporate starburst
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <g fill={color}>
        {Array.from({ length: 16 }).map((_, i) => (
          <rect
            key={i}
            x="46"
            y="2"
            width="8"
            height="34"
            rx="4"
            transform={`rotate(${i * 22.5} 50 50)`}
          />
        ))}
        <circle cx="50" cy="50" r="14" fill={color} />
      </g>
    </svg>
  );
};

export const SunburstBadge: React.FC<{ onClick?: () => void; className?: string }> = ({
  onClick,
  className = ''
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Explore program"
      className={`group relative inline-flex items-center justify-center h-12 w-12 rounded-full bg-[#8B3FC7] text-white shadow-md transition-transform duration-200 hover:scale-105 hover:bg-[#762EAA] active:scale-95 ${className}`}
    >
      {/* Radiating sunburst background */}
      <svg
        className="absolute inset-0 h-full w-full animate-spin-slow opacity-80"
        viewBox="0 0 100 100"
        fill="currentColor"
      >
        {Array.from({ length: 16 }).map((_, i) => (
          <rect
            key={i}
            x="47"
            y="4"
            width="6"
            height="22"
            rx="3"
            transform={`rotate(${i * 22.5} 50 50)`}
          />
        ))}
      </svg>
      {/* Center arrow */}
      <span className="relative z-10 text-lg font-bold">↗</span>
    </button>
  );
};
