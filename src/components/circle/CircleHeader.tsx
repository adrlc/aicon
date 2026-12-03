import React from 'react';
import { Menu, ExternalLink, ChevronRight, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { CircleTabKey } from './CircleSidebar';

interface CircleHeaderProps {
  currentTab: CircleTabKey;
  circleName?: string;
  stateLabel?: string;
  onGoToPublic: () => void;
  onOpenMobileSidebar: () => void;
  isSidebarCollapsed?: boolean;
  onToggleSidebarCollapse?: () => void;
}

const TAB_TITLES: Record<CircleTabKey, { title: string; subtitle: string }> = {
  overview: {
    title: 'Overview',
    subtitle: 'Ringkasan eksekutif, posisi alur kerja & tindakan berikutnya'
  },
  profile: {
    title: 'Circle Profile',
    subtitle: 'Informasi registrasi organisasi & tata kelola Circle'
  },
  members: {
    title: 'Members',
    subtitle: 'Daftar anggota tim Circle & penugasan Facilitator'
  },
  risalah: {
    title: 'Risalah 8-Step',
    subtitle: 'Upload dokumen Risalah 8 langkah PDCA (PDF / PPT)'
  },
  feedback: {
    title: 'Review & Feedback',
    subtitle: 'Catatan evaluasi Facilitator, Department Head & Komite'
  }
};

export const CircleHeader: React.FC<CircleHeaderProps> = ({
  currentTab,
  circleName,
  stateLabel = 'In Progress (Demo)',
  onGoToPublic,
  onOpenMobileSidebar,
  isSidebarCollapsed = false,
  onToggleSidebarCollapse
}) => {
  const currentTabMeta = TAB_TITLES[currentTab] || { title: 'Workspace', subtitle: '' };

  return (
    <header className="sticky top-0 z-20 w-full bg-white/95 backdrop-blur-md border-b border-[#D9E2EC] shadow-[0_2px_10px_rgba(15,23,42,0.035)]">
      <div className="flex min-h-16 sm:min-h-[76px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Left Side: Toggle Buttons & Breadcrumbs with Live Circle Name */}
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          {/* Mobile hamburger button */}
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            className="lg:hidden p-2 rounded-xl text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] border border-[#E2E8F0] shrink-0"
            aria-label="Buka menu navigasi"
          >
            <Menu className="h-5 w-5" />
          </button>

          {/* Desktop Sidebar Hide/Unhide Toggle Button */}
          {onToggleSidebarCollapse && (
            <button
              type="button"
              onClick={onToggleSidebarCollapse}
              className="hidden lg:flex items-center justify-center p-2 rounded-xl text-[#475569] hover:bg-[#F0F6F9] hover:text-[#008FA8] border border-[#D9E2EC] transition-all shrink-0 group shadow-2xs"
              aria-label={isSidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
              title={isSidebarCollapsed ? 'Perluas sidebar (Tampilkan nama menu)' : 'Ciutkan sidebar (Hanya ikon agar workspace lebih lebar)'}
            >
              {isSidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4 text-[#008FA8] group-hover:scale-105 transition-transform" />
              ) : (
                <PanelLeftClose className="h-4 w-4 text-[#64748B] group-hover:text-[#008FA8] group-hover:scale-105 transition-transform" />
              )}
            </button>
          )}

          {/* Breadcrumb Context with synced Circle Name */}
          <div className="min-w-0 py-3">
            <div className="flex items-center gap-2 text-[11px] sm:text-xs text-[#64748B]">
              <span className="font-semibold text-[#008FA8] truncate max-w-[150px] sm:max-w-[240px]">
                {circleName || 'QCC Workspace'}
              </span>
              <ChevronRight className="h-3.5 w-3.5 text-[#CBD5E1] shrink-0" />
              <span className="font-medium text-[#0F172A] truncate">{currentTabMeta.title}</span>
            </div>
            <div className="hidden sm:block text-xs text-[#64748B] truncate mt-1">
              {currentTabMeta.subtitle}
            </div>
          </div>
        </div>

        {/* Right Side: Read-Only Demonstration Status Badge & Public Site Link */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          {/* Read-Only Status Indicator (Strictly non-interactive, no simulation dropdown) */}
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F1F7FA] border border-[#D4E4EC] text-xs">
            <span className="h-2 w-2 rounded-full bg-[#008FA8] shrink-0" />
            <span className="text-[#64748B] hidden md:inline">Status:</span>
            <span className="font-semibold text-[#0F172A] truncate max-w-[160px]">
              {stateLabel}
            </span>
            <span
              className="text-[10px] font-mono font-bold text-[#008FA8] bg-[#E0F2FE] px-1.5 py-0.5 rounded border border-[#BAE6FD]"
              title="Data demonstrasi prototype (Read-Only)"
            >
              PROTOTYPE
            </span>
          </div>

          {/* Public Website Button */}
          <button
            type="button"
            onClick={onGoToPublic}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A] hover:border-[#94A3B8] transition-all shadow-sm"
            title="Kembali ke Situs Publik AICON"
          >
            <ExternalLink className="h-3.5 w-3.5 text-[#008FA8]" />
            <span className="hidden sm:inline">Website</span>
          </button>
        </div>
      </div>
    </header>
  );
};
