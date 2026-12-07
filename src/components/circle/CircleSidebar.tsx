import React, { useState, useRef, useEffect } from 'react';
import {
  Home,
  Layers,
  Users,
  FileText,
  CheckCircle2,
  X,
  User,
  KeyRound,
  LogOut,
  ExternalLink,
  ChevronDown,
  PanelLeftOpen
} from 'lucide-react';
import { CircleParticipation, CircleUser, Employee } from '../../types/circle';
import { PasswordSettingsModal } from './PasswordSettingsModal';
import { ProfileModal } from './ProfileModal';
import { AiconLogo, AiconMark } from '../AiconLogo';

export type CircleTabKey = 'overview' | 'profile' | 'members' | 'risalah' | 'feedback';

interface CircleSidebarProps {
  currentTab: CircleTabKey;
  onSelectTab: (tab: CircleTabKey) => void;
  participation: CircleParticipation;
  memberCount: number;
  user: CircleUser;
  leaderEmployee?: Employee;
  onSignOut: () => void;
  onGoToPublic?: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  hasRevisionRequired?: boolean;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const CircleSidebar: React.FC<CircleSidebarProps> = ({
  currentTab,
  onSelectTab,
  participation,
  memberCount,
  user,
  leaderEmployee,
  onSignOut,
  onGoToPublic,
  mobileOpen = false,
  onCloseMobile,
  hasRevisionRequired = false,
  isCollapsed = false,
  onToggleCollapse
}) => {
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setIsPopoverOpen(false);
      }
    };
    if (isPopoverOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isPopoverOpen]);

  const initials = leaderEmployee?.namaPanggilan
    ? leaderEmployee.namaPanggilan.substring(0, 2).toUpperCase()
    : (leaderEmployee?.namaLengkap || user.circleName).substring(0, 2).toUpperCase();

  const displayName = leaderEmployee?.namaLengkap || user.circleName;
  const displayEmail = user.email || `${user.username}@adr-group.com`;

  const navItems: {
    key: CircleTabKey;
    label: string;
    icon: React.ReactNode;
    badge?: string;
    badgeType?: 'count' | 'revision';
  }[] = [
    { key: 'overview', label: 'Overview', icon: <Home className="h-4 w-4" /> },
    { key: 'profile', label: 'Circle Profile', icon: <Layers className="h-4 w-4" /> },
    {
      key: 'members',
      label: 'Members',
      icon: <Users className="h-4 w-4" />,
      badge: String(memberCount),
      badgeType: 'count'
    },
    { key: 'risalah', label: 'Risalah 8-Step', icon: <FileText className="h-4 w-4" /> },
    {
      key: 'feedback',
      label: 'Review & Feedback',
      icon: <CheckCircle2 className="h-4 w-4" />,
      badge: hasRevisionRequired ? 'Revision' : undefined,
      badgeType: hasRevisionRequired ? 'revision' : undefined
    }
  ];

  const renderAccountPopover = (collapsed: boolean) => {
    if (!isPopoverOpen) return null;
    return (
      <div
        className={`absolute z-50 rounded-2xl border border-[#E8E0EF] bg-white shadow-[0_14px_38px_-12px_rgba(33,19,51,0.28)] p-2 text-[#211333] ${
          collapsed ? 'left-full bottom-3 ml-2 w-60' : 'bottom-full left-3 right-3 mb-2'
        }`}
      >
        <div className="px-3 py-2 border-b border-[#EFEBF5] mb-1">
          <p className="text-xs font-bold text-[#211333] truncate">{displayName}</p>
          <p className="text-[11px] text-[#746A80] truncate">{displayEmail}</p>
        </div>

        <button
          type="button"
          onClick={() => {
            setIsPopoverOpen(false);
            setIsProfileModalOpen(true);
          }}
          className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#211333] hover:bg-[#F8F2FD] hover:text-[#541A83] transition-colors"
        >
          <User className="h-4 w-4 text-[#7626A8]" />
          <span>Profil Akun</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setIsPopoverOpen(false);
            setIsPasswordModalOpen(true);
          }}
          className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#211333] hover:bg-[#F8F2FD] hover:text-[#541A83] transition-colors"
        >
          <KeyRound className="h-4 w-4 text-[#7626A8]" />
          <span>Ubah Kata Sandi</span>
        </button>

        {onGoToPublic && (
          <button
            type="button"
            onClick={() => {
              setIsPopoverOpen(false);
              onGoToPublic();
            }}
            className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#211333] hover:bg-[#F8F2FD] hover:text-[#541A83] transition-colors"
          >
            <ExternalLink className="h-4 w-4 text-[#7626A8]" />
            <span>Website AICON</span>
          </button>
        )}

        <div className="my-1 border-t border-[#EFEBF5]" />

        <button
          type="button"
          onClick={() => {
            setIsPopoverOpen(false);
            onSignOut();
          }}
          className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#DC4C5A] hover:bg-[#FDECEF] transition-colors"
        >
          <LogOut className="h-4 w-4" />
          <span>Keluar (Sign Out)</span>
        </button>
      </div>
    );
  };

  const renderSidebarContent = (collapsed: boolean) => {
    if (collapsed) {
      return (
        <div className="flex flex-col h-full bg-[#4B1A74] text-white select-none relative items-center justify-between py-4">
          <div className="flex flex-col items-center gap-4 w-full px-2">
            <button
              type="button"
              onClick={onToggleCollapse}
              className="p-2 rounded-xl hover:bg-white/10 transition-colors"
              title="Perluas Sidebar"
              aria-label="Perluas Sidebar"
            >
              <AiconMark variant="light" height={22} />
            </button>

            <nav className="flex flex-col items-center gap-1.5 w-full mt-2" aria-label="Navigasi Workspace">
              {navItems.map((item) => {
                const isActive = currentTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onSelectTab(item.key)}
                    title={item.label}
                    className={`relative flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
                      isActive
                        ? 'bg-[#EFE5FB] text-[#541A83]'
                        : 'text-white/80 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {item.icon}
                    {item.badgeType === 'revision' && (
                      <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#E6A323]" />
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex flex-col items-center gap-3 w-full px-2 relative" ref={popoverRef}>
            {onToggleCollapse && (
              <button
                type="button"
                onClick={onToggleCollapse}
                className="p-2 rounded-xl text-white/75 hover:bg-white/10 hover:text-white transition-colors"
                title="Perluas sidebar"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsPopoverOpen(!isPopoverOpen)}
              className="h-9 w-9 rounded-full bg-[#A34BE0] text-white text-xs font-bold flex items-center justify-center border border-white/25 hover:opacity-95"
              title={displayName}
            >
              {initials}
            </button>
            {renderAccountPopover(true)}
          </div>
        </div>
      );
    }

    return (
      <div className="relative flex flex-col h-full bg-[#4B1A74] text-white select-none overflow-hidden">
        {/* Subtle decorative diagonal purple band (top-right, matching mockup) */}
        <div
          className="pointer-events-none absolute -top-6 -right-10 h-32 w-28 rotate-12 bg-white/6"
          aria-hidden="true"
        />

        {/* Top Brand Area */}
        <div className="relative z-10 px-5 pt-5 pb-4 flex items-start justify-between gap-2">
          <div>
            <AiconLogo variant="light" height={21} showYear />
            <p className="mt-1.5 text-xs font-medium text-[#E6D8F5]">
              Circle Workspace
            </p>
          </div>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="lg:hidden rounded-lg p-1.5 text-white/80 hover:bg-white/10 hover:text-white"
              aria-label="Tutup menu"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="relative z-10 flex-1 overflow-y-auto px-3 py-2 space-y-1" aria-label="Navigasi Workspace">
          {navItems.map((item) => {
            const isActive = currentTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  onSelectTab(item.key);
                  onCloseMobile?.();
                }}
                className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 text-xs sm:text-[13.5px] transition-colors ${
                  isActive
                    ? 'bg-[#EFE5FB] text-[#541A83] font-bold'
                    : 'text-white/85 hover:bg-white/10 hover:text-white font-medium'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className={isActive ? 'text-[#541A83]' : 'text-white/80'}>
                    {item.icon}
                  </span>
                  <span className="truncate">{item.label}</span>
                </span>

                {item.badge && item.badgeType === 'count' && (
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold leading-none ${
                      isActive
                        ? 'bg-[#541A83] text-white'
                        : 'bg-white text-[#541A83]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}

                {item.badge && item.badgeType === 'revision' && (
                  <span className="shrink-0 rounded-full bg-[#FEF3C7] text-[#92400E] px-2 py-0.5 text-[10px] font-bold leading-none">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Convention Context Card (Bottom-middle of sidebar, matching mockup) */}
        <div className="relative z-10 px-3.5 pb-3">
          <div className="rounded-xl bg-white/8 border border-white/12 p-3.5 text-[11.5px] space-y-2">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/12">
              <span className="font-semibold text-white/90">Convention Context</span>
              <span className="rounded-full bg-[#16A36A] text-white px-2 py-0.5 text-[10px] font-bold leading-none">
                Active
              </span>
            </div>
            <div className="flex items-center justify-between text-white/75">
              <span>Convention</span>
              <span className="font-bold text-white">AICON 2027</span>
            </div>
            <div className="flex items-center justify-between text-white/75">
              <span>Circle ID</span>
              <span className="font-mono font-bold text-white">{participation.circleId}</span>
            </div>
            <div className="flex items-center justify-between text-white/75">
              <span>Participation</span>
              <span className="font-mono font-bold text-white">{participation.participationId}</span>
            </div>
            <div className="flex items-center justify-between text-white/75">
              <span>Registration Seq.</span>
              <span className="font-mono font-bold text-white">
                #{String(participation.registrationSequence || 1).padStart(2, '0')}
              </span>
            </div>
          </div>
        </div>

        {/* User Account Footer + Popover */}
        <div className="relative z-10 border-t border-white/12 px-3.5 py-3" ref={popoverRef}>
          {renderAccountPopover(false)}
          <button
            type="button"
            onClick={() => setIsPopoverOpen(!isPopoverOpen)}
            className="w-full flex items-center justify-between gap-2.5 rounded-xl p-1.5 hover:bg-white/10 transition-colors text-left"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-9 w-9 rounded-full bg-[#A34BE0] text-white text-xs font-bold flex items-center justify-center shrink-0">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white uppercase truncate">{displayName}</p>
                <p className="text-[11px] text-[#E6D8F5] truncate">
                  Circle Leader · {user.username}
                </p>
              </div>
            </div>
            <ChevronDown className="h-4 w-4 text-white/70 shrink-0" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 sticky top-0 h-screen transition-all duration-200 z-30 ${
          isCollapsed ? 'w-[72px]' : 'w-[256px]'
        }`}
      >
        {renderSidebarContent(isCollapsed)}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#211333]/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-[270px] max-w-[85vw] h-full shadow-2xl z-10">
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}

      {/* Account Modals (Preserved 100%) */}
      <ProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        user={user}
        leaderEmployee={leaderEmployee}
        participation={participation}
        onOpenPasswordSettings={() => {
          setIsProfileModalOpen(false);
          setIsPasswordModalOpen(true);
        }}
      />

      <PasswordSettingsModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
        user={user}
      />
    </>
  );
};

export default CircleSidebar;
