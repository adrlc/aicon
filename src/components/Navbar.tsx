import React from 'react';
import { LayoutDashboard } from 'lucide-react';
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
}

export const Navbar: React.FC<NavbarProps> = ({
  currentCircleUser,
  onGoToDashboard,
  onNavigateSection,
}) => {
  return (
    <header className="sticky top-0 z-40 w-full bg-[#F8F5FD]/95 backdrop-blur-xs">
      <div className="mx-auto flex h-16 max-w-[1100px] items-center justify-between px-4 sm:px-6 lg:px-8">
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
          className="flex items-center gap-3 hover:opacity-95 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3FC7] rounded-lg"
          aria-label="AICON 2027 Beranda"
        >
          <AiconLogo variant="purple" height={22} showYear />
          <span className="hidden md:block h-5 w-px bg-[#E8E1EF]" aria-hidden="true" />
          <span className="hidden md:inline text-sm font-medium text-[#241B2B]">
            ADR Innovation Convention
          </span>
        </a>


      </div>
    </header>
  );
};

export default Navbar;
