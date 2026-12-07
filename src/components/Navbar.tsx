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
    <header className="sticky top-0 z-40 w-full bg-[#F8F5FC]/95 backdrop-blur-xs">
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
          className="flex items-center gap-3 hover:opacity-95 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7626A8] rounded-lg"
          aria-label="AICON 2027 Beranda"
        >
          <AiconLogo variant="purple" height={22} showYear />
          <span className="hidden md:block h-5 w-px bg-[#D8CCE6]" aria-hidden="true" />
          <span className="hidden md:inline text-sm font-medium text-[#211333]">
            ADR Innovation Convention
          </span>
        </a>

        {/* Only show Workspace button if user already has an active session */}
        {currentCircleUser && (
          <button
            type="button"
            onClick={onGoToDashboard}
            className="inline-flex items-center gap-2 rounded-full bg-[#541A83] hover:bg-[#7626A8] text-white px-5 py-2 text-sm font-semibold transition-colors"
          >
            <LayoutDashboard className="h-4 w-4" />
            <span>Workspace</span>
          </button>
        )}
      </div>
    </header>
  );
};

export default Navbar;
