import React from 'react';
import {
  Menu,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  LogOut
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
  onRefresh?: () => void;
  isRefreshing?: boolean;
  onSignOut?: () => void;
}

const TAB_TITLES: Record<CircleTabKey, { title: string }> = {
  overview: {
    title: 'Circle Workspace'
  },
  profile: {
    title: 'Circle Profile'
  },
  members: {
    title: 'Members'
  },
  risalah: {
    title: 'Risalah 8-Step'
  },
  feedback: {
    title: 'Review & Feedback'
  },
  faq: {
    title: 'Panduan Pengguna'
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
  onToggleSidebarCollapse,
  onRefresh,
  isRefreshing = false,
  onSignOut
}) => {
  const currentTabMeta = TAB_TITLES[currentTab] || { title: 'Circle Workspace' };

  return (
    <header className="sticky top-0 z-20 w-full bg-white border-b border-[#E8E1EF]">
      <div className="flex min-h-[56px] sm:min-h-[60px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-7">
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
          <div className="hidden lg:flex items-center min-w-0">
            {currentTab === 'overview' ? (
              <div className="text-[15px] leading-tight font-bold text-[#241B2B] truncate">
                {currentTabMeta.title}
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-[15px] leading-tight font-bold text-[#241B2B] min-w-0">
                <span className="text-[#4B1C75] truncate max-w-[180px]">
                  {circleName || 'Circle'}
                </span>
                <ChevronRight className="h-4 w-4 text-[#756B7D] shrink-0" />
                <span className="truncate">{currentTabMeta.title}</span>
              </div>
            )}
          </div>
        </div>

        {/* Right: Refresh, Keluar & Mobile Menu */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              title="Refresh data"
              aria-label="Refresh data"
              className="h-10 w-10 sm:h-9 sm:w-auto sm:px-3 rounded-full border border-[#E8E1EF] bg-[#F8F5FC] hover:bg-[#F1EAF8] active:bg-[#E8DAF4] text-[#4B1C75] inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3FC7] focus-visible:ring-offset-2"
            >
              <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden md:inline">Refresh</span>
            </button>
          )}

          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              title="Keluar"
              aria-label="Keluar"
              className="h-10 w-10 sm:h-9 sm:w-auto sm:px-3 rounded-full border border-[#FECDD3] bg-[#FDECEF] hover:bg-[#FCE1E6] active:bg-[#FAD2DA] text-[#BE123C] inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DC4C5A] focus-visible:ring-offset-2"
            >
              <LogOut className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          )}

          {/* Mobile Hamburger Trigger */}
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            className="lg:hidden h-10 w-10 inline-flex items-center justify-center rounded-xl text-[#241B2B] hover:bg-[#F1EAF8] hover:text-[#32114E] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3FC7] focus-visible:ring-offset-2"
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
