import React from 'react';

export interface AiconLogoProps {
  className?: string;
  variant?: 'navy' | 'light' | 'dark' | 'purple';
  height?: number | string;
  showYear?: boolean;
  yearText?: string;
}

export const AiconLogo: React.FC<AiconLogoProps> = ({
  className = '',
  variant = 'purple',
  height = 24,
  showYear = false,
  yearText = '2027'
}) => {
  const isLight = variant === 'light';
  const colorClass = isLight ? 'text-white' : 'text-[#541A83]';

  return (
    <div className={`inline-flex items-center gap-2 select-none ${className}`}>
      <svg
        viewBox="0 0 309 60"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{ height, width: 'auto' }}
        className={`block shrink-0 transition-opacity hover:opacity-90 ${colorClass}`}
        aria-label="AICON Logo"
      >
        <g
          transform="translate(0.000000,60.000000) scale(0.100000,-0.100000)"
          fill="currentColor"
          stroke="none"
        >
          <path d="M331 307 l-334 -292 142 -3 142 -3 134 116 c73 63 136 115 139 115 3 0 6 -52 6 -115 l0 -115 116 0 c64 0 114 4 112 9 -1 5 -52 60 -112 122 l-108 113 56 50 57 51 -1 123 c0 67 -3 122 -7 121 -5 0 -158 -132 -342 -292z M897 523 c-4 -3 -7 -120 -7 -260 l0 -253 55 0 55 0 0 260 0 260 -48 0 c-27 0 -52 -3 -55 -7z M1240 517 c-49 -16 -73 -36 -99 -77 -19 -31 -21 -50 -21 -176 0 -130 2 -144 23 -175 12 -18 38 -44 56 -56 33 -22 41 -23 267 -23 l234 0 0 55 0 55 -201 0 c-266 0 -268 1 -269 148 0 86 2 95 25 117 24 25 24 25 235 25 l211 0 -3 58 -3 57 -210 2 c-140 1 -222 -2 -245 -10z M1924 520 c-85 -20 -125 -83 -132 -207 -9 -159 14 -231 87 -280 33 -22 42 -23 236 -23 193 0 204 1 235 23 68 45 75 64 78 210 2 77 -1 147 -7 169 -14 44 -67 93 -118 107 -43 12 -331 13 -379 1z m370 -141 c24 -28 26 -39 26 -116 0 -80 -2 -86 -29 -114 l-29 -29 -142 0 c-146 0 -190 10 -204 45 -3 9 -6 57 -6 106 0 82 2 92 25 114 23 24 28 25 179 25 l154 0 26 -31z M2540 270 l0 -260 50 0 50 0 0 172 0 173 173 -173 172 -172 53 0 52 0 0 260 0 260 -50 0 -50 0 -2 -170 -3 -169 -177 169 c-176 170 -176 170 -222 170 l-46 0 0 -260z" />
        </g>
      </svg>
      {showYear && (
        <span
          className={`inline-flex items-center -skew-x-12 rounded-[5px] px-2 py-0.5 text-[11px] font-bold tracking-wide leading-none ${
            isLight
              ? 'bg-[#A34BE0] text-white'
              : 'bg-[#A34BE0] text-white'
          }`}
        >
          <span className="skew-x-12">{yearText}</span>
        </span>
      )}
    </div>
  );
};

export interface AiconMarkProps {
  className?: string;
  variant?: 'navy' | 'light' | 'dark' | 'cyan' | 'purple';
  height?: number | string;
}

export const AiconMark: React.FC<AiconMarkProps> = ({
  className = '',
  variant = 'purple',
  height = 24
}) => {
  const isLight = variant === 'light';
  const isAccent = variant === 'cyan';
  const colorClass = isLight ? 'text-white' : isAccent ? 'text-[#7626A8]' : 'text-[#541A83]';

  return (
    <div className={`inline-flex items-center select-none ${className}`}>
      <svg
        viewBox="0 0 76 60"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{ height, width: 'auto' }}
        className={`block shrink-0 transition-opacity hover:opacity-90 ${colorClass}`}
        aria-label="AICON Mark"
      >
        <g
          transform="translate(0.000000,60.000000) scale(0.100000,-0.100000)"
          fill="currentColor"
          stroke="none"
        >
          <path d="M331 307 l-334 -292 142 -3 142 -3 134 116 c73 63 136 115 139 115 3 0 6 -52 6 -115 l0 -115 116 0 c64 0 114 4 112 9 -1 5 -52 60 -112 122 l-108 113 56 50 57 51 -1 123 c0 67 -3 122 -7 121 -5 0 -158 -132 -342 -292z" />
        </g>
      </svg>
    </div>
  );
};

export default AiconLogo;
