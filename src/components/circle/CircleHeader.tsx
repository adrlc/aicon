import React from 'react';
import {
  Menu,
  ExternalLink,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react';
import { CircleTabKey } from './CircleSidebar';
import { AiconLogo } from '../AiconLogo';

interface CircleHeaderProps {
  currentTab: CircleTabKey;
  circleName?: string;
  stateLabel?: string;
  isCloudMode?: boolean;
  onGoToPublic: () => void;
  onOpenMobileSidebar: () => void;
  isSidebarCollapsed?: boolean;
  onToggleSidebarCollapse?: () => void;
}

const TAB_TITLES: Record<CircleTabKey, { title: string; subtitle: string }> = {
  overview: {
    title: 'Circle Workspace',
    subtitle: 'Kelola data circle, risalah, dan progres program AICON 2027.'
  },
  profile: {
    title: 'Circle Profile',
    subtitle: 'Kelola profil, struktur, dan tata kelola Circle.'
  },
  members: {
    title: 'Members',
    subtitle: 'Kelola anggota Circle & penugasan peran.'
  },
  risalah: {
    title: 'Risalah 8-Step',
    subtitle: 'Kelola dan susun Risalah 8-Step AICON 2027.'
  },
  feedback: {
    title: 'Review & Feedback',
    subtitle: 'Kelola seluruh hasil review, feedback, dan status perbaikan Risalah 8-Step.'
  }
};

export const CircleHeader: React.FC<CircleHeaderProps> = ({
  currentTab,
  circleName,
  stateLabel = 'Aktif',
  isCloudMode = false,
  onGoToPublic,
  onOpenMobileSidebar,
  isSidebarCollapsed = false,
  onToggleSidebarCollapse
}) => {
  const currentTabMeta = TAB_TITLES[currentTab] || { title: 'Circle Workspace', subtitle: '' };

  return (
    <header className="sticky top-0 z-20 w-full bg-white border-b border-[#E8E1EF]">
      <div className="flex min-h-[64px] sm:min-h-[70px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-7">
        {/* Left: Mobile Brand Logo OR Desktop Collapse + Title/Breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          {/* Mobile Logo */}
          <div className="lg:hidden flex items-center">
            <AiconLogo variant="purple" height={20} showYear />
          </div>

          {/* Desktop Sidebar Collapse Toggle */}
          {onToggleSidebarCollapse && (
            <button
              type="button"
              onClick={onToggleSidebarCollapse}
              className="hidden lg:flex items-center justify-center h-9 w-9 rounded-xl text-[#4B1C75] bg-[#F8F5FD] hover:bg-[#F1EAF8] border border-[#E8E1EF] transition-colors shrink-0"
              aria-label={isSidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
              title={isSidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            >
              {isSidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          )}

          {/* Desktop Title/Breadcrumb */}
          <div className="hidden lg:block min-w-0">
            {currentTab === 'overview' ? (
              <div className="text-sm font-bold text-[#241B2B] truncate">
                {currentTabMeta.title}
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-sm font-bold text-[#241B2B]">
                <span className="text-[#4B1C75] truncate max-w-[180px]">
                  {circleName || 'Circle'}
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-[#756B7D] shrink-0" />
                <span className="truncate">{currentTabMeta.title}</span>
              </div>
            )}
            <div className="text-xs text-[#756B7D] truncate">
              {currentTabMeta.subtitle}
            </div>
          </div>
        </div>

        {/* Right: Mobile Menu */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">



          {/* Mobile Hamburger Trigger */}
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            className="lg:hidden p-2 rounded-xl text-[#241B2B] hover:bg-[#F1EAF8] hover:text-[#32114E] transition-colors"
            aria-label="Buka menu navigasi"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </div>
    </header>
  );
};

export default CircleHeader;
