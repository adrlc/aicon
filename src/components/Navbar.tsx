import React from 'react';
import { CircleUser } from '../types/circle';
import { AiconLogo } from './AiconLogo';

interface NavbarProps {
  onOpenLogin: () => void;
  onOpenSignup: () => void;
  currentCircleUser?: CircleUser | null;
  onGoToDashboard?: () => void;
  onNavigateSection?: (sectionId: string) => void;
  onSelectQcc?: () => void;
  onSelectQcp?: () => void;
  isLanding?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  onNavigateSection,
  isLanding = false,
}) => {
  return (
    <header
      className={
        isLanding
          ? 'relative z-20 w-full bg-white/90 backdrop-blur-xs border-b border-[#E8E1EF]'
          : 'sticky top-0 z-40 w-full bg-[#F8F5FD]/95 backdrop-blur-xs border-b border-[#E8E1EF]/60'
      }
    >
      <div
        className={
          isLanding
            ? 'mx-auto flex h-14 sm:h-16 max-w-[1200px] items-center justify-between px-4 sm:px-6 lg:px-8'
            : 'mx-auto flex h-14 sm:h-16 max-w-[1040px] items-center justify-between px-4 sm:px-6 lg:px-8'
        }
      >
        {/* Brand Anchor: AICON [2027] | ADR Innovation Convention */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            if (onNavigateSection) {
              onNavigateSection('top');
            } else {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }}
          className="inline-flex items-center gap-2.5 sm:gap-3.5 hover:opacity-90 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3FC7] rounded-lg min-w-0"
          aria-label="AICON 2027 — ADR Innovation Convention"
        >
          <AiconLogo variant="purple" height={20} showYear className="shrink-0" />
          <span className="h-4 sm:h-5 w-px bg-[#D8C9E6] shrink-0" aria-hidden="true" />
          <span className="text-xs sm:text-[14px] font-medium text-[#241B2B] truncate whitespace-nowrap">
            ADR Innovation Convention
          </span>
        </a>
      </div>
    </header>
  );
};

export default Navbar;
