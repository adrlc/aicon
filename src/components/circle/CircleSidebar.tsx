import React, { useState, useRef, useEffect } from 'react';
import {
  LayoutDashboard,
  Users,
  FileText,
  CheckCircle2,
  Shield,
  X,
  User,
  KeyRound,
  LogOut,
  ExternalLink,
  ChevronsUpDown,
  PanelLeftClose,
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

  // Close popover when clicking outside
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

  const navItems: { key: CircleTabKey; label: string; icon: React.ReactNode; badge?: string; badgeColor?: string }[] = [
    {
      key: 'overview',
      label: 'Overview',
      icon: <LayoutDashboard className="h-4 w-4" />
    },
    {
      key: 'profile',
      label: 'Circle Profile',
      icon: <Shield className="h-4 w-4" />
    },
    {
      key: 'members',
      label: 'Members',
      icon: <Users className="h-4 w-4" />,
      badge: `${memberCount} members`
    },
    {
      key: 'risalah',
      label: 'Risalah 8-Step',
      icon: <FileText className="h-4 w-4" />,
      badge: '8 Steps'
    },
    {
      key: 'feedback',
      label: 'Review & Feedback',
      icon: <CheckCircle2 className="h-4 w-4" />,
      badge: hasRevisionRequired ? 'Revision' : undefined,
      badgeColor: hasRevisionRequired ? 'bg-amber-100 text-amber-800 border-amber-300' : undefined
    }
  ];

  const renderSidebarContent = (collapsed: boolean) => {
    if (collapsed) {
      // COLLAPSED (ICON-ONLY) MODE
      return (
        <div className="flex flex-col h-full bg-white select-none relative items-center justify-between">
          {/* Top Brand (AICON Mark) */}
          <div className="h-[76px] w-full px-2 flex items-center justify-center border-b border-[#D9E2EC] shrink-0 bg-white">
            <button
              type="button"
              onClick={onGoToPublic}
              className="flex items-center justify-center p-2 rounded-xl text-[#0A1C32] hover:bg-[#F0F6F9] transition-all hover:scale-105"
              title="AICON Beranda"
              aria-label="AICON Beranda"
            >
              <AiconMark variant="navy" height={26} />
            </button>
          </div>

          {/* Navigation Icons List (Non-scrollable) */}
          <div className="flex-1 w-full px-2 py-4 flex flex-col items-center justify-between">
            <div className="space-y-3 w-full flex flex-col items-center">
            {navItems.map((item) => {
              const isActive = currentTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onSelectTab(item.key)}
                  className={`group relative flex items-center justify-center h-11 w-11 rounded-xl transition-all ${
                    isActive
                      ? 'bg-[#008FA8] text-white shadow-[0_4px_12px_rgba(0,143,168,0.25)] ring-1 ring-[#008FA8]'
                      : 'text-[#475569] hover:bg-[#F0F6F9] hover:text-[#0F172A]'
                  }`}
                  title={`${item.label}${item.badge ? ` (${item.badge})` : ''}`}
                  aria-label={item.label}
                >
                  <span className={isActive ? 'text-white' : 'text-[#16849A]'}>{item.icon}</span>

                  {item.badge && (
                    <span
                      className={`absolute top-2 right-2 h-2.5 w-2.5 rounded-full ${
                        item.badgeColor?.includes('amber')
                          ? 'bg-amber-500 animate-pulse'
                          : 'bg-[#008FA8]'
                      } ring-2 ring-white`}
                    />
                  )}

                  {/* Accessible Floating Hover Tooltip */}
                  <div className="absolute left-full ml-3 px-3 py-1.5 rounded-xl bg-[#0F172A] text-white text-xs font-semibold whitespace-nowrap shadow-xl pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity z-50 flex items-center gap-2">
                    <span>{item.label}</span>
                    {item.badge && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-white/20 text-white font-mono font-medium">
                        {item.badge}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}

            </div>

            {/* Collapsed Convention Context Shield Tooltip */}
            <div className="pt-2">
              <div className="relative group flex items-center justify-center h-10 w-10 rounded-xl border border-[#D9E2EC] bg-[#F5F8FB] text-[#008FA8] cursor-pointer">
                <Shield className="h-4 w-4" />
                <div className="absolute left-full ml-3 bottom-0 w-56 p-3 rounded-2xl bg-[#0F172A] text-white text-xs shadow-2xl pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity z-50 space-y-1.5 text-left">
                  <div className="flex items-center justify-between pb-1 border-b border-[#334155]">
                    <span className="font-bold text-[#38BDF8]">AICON 2026</span>
                    <span className="text-[10px] font-mono text-[#38BDF8] bg-[#0369A1]/30 px-1.5 py-0.5 rounded">Active</span>
                  </div>
                  <div className="text-[11px] text-[#94A3B8]">
                    Circle: <span className="font-mono font-bold text-white">{participation.circleId}</span>
                  </div>
                  <div className="text-[11px] text-[#94A3B8]">
                    Part: <span className="font-mono text-white">{participation.participationId}</span>
                  </div>
                  <div className="text-[10px] text-[#64748B] pt-1">
                    #{String(participation.registrationSequence).padStart(2, '0')} · {participation.circleNameSnapshot}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Avatar Only & Popover Menu */}
          <div className="border-t border-[#E2E8F0] p-3 w-full shrink-0 bg-white relative flex justify-center" ref={popoverRef}>
            <button
              type="button"
              onClick={() => setIsPopoverOpen(!isPopoverOpen)}
              className={`group relative flex h-10 w-10 items-center justify-center rounded-full bg-[#0A192F] text-xs font-black text-white ring-2 transition-all ${
                isPopoverOpen ? 'ring-[#008FA8] ring-offset-2' : 'ring-white hover:ring-[#008FA8]'
              }`}
              aria-label="User Account Menu"
              title={displayName}
            >
              {initials}

              {!isPopoverOpen && (
                <div className="absolute left-full ml-3 px-3 py-1.5 rounded-xl bg-[#0F172A] text-white text-xs font-semibold whitespace-nowrap shadow-xl pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity z-50 text-left">
                  <div>{displayName}</div>
                  <div className="text-[10px] text-[#94A3B8]">Circle Leader</div>
                </div>
              )}
            </button>

            {/* Popover Menu positioned to the right when collapsed */}
            {isPopoverOpen && (
              <div className="absolute bottom-2 left-full ml-3 w-64 bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl p-2.5 z-50 animate-in fade-in slide-in-from-left-2 duration-150">
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]/70 mb-2">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0A192F] text-xs font-black text-white shadow-2xs">
                    {initials}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#0F172A] truncate">
                      {displayName}
                    </div>
                    <div className="text-[11px] text-[#64748B] truncate">
                      {displayEmail}
                    </div>
                  </div>
                </div>

                <div className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsPopoverOpen(false);
                      onSelectTab('profile');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors text-left"
                  >
                    <User className="h-4 w-4 text-[#64748B]" />
                    <span>Circle Profile</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsPopoverOpen(false);
                      setIsPasswordModalOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors text-left"
                  >
                    <KeyRound className="h-4 w-4 text-[#008FA8]" />
                    <span className="font-semibold text-[#0F172A]">Setting Lupa Password</span>
                  </button>

                  {onGoToPublic && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsPopoverOpen(false);
                        onGoToPublic();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors text-left"
                    >
                      <ExternalLink className="h-4 w-4 text-[#64748B]" />
                      <span>Public Site</span>
                    </button>
                  )}
                </div>

                <div className="my-1.5 border-t border-[#E2E8F0]" />

                <button
                  type="button"
                  onClick={() => {
                    setIsPopoverOpen(false);
                    onSignOut();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors text-left"
                >
                  <LogOut className="h-4 w-4 text-rose-500" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      );
    }

    // EXPANDED (FULL) MODE
    return (
      <div className="flex flex-col h-full bg-white select-none relative">
        {/* 1. Static Sidebar Brand Header */}
        <div className="h-[76px] px-4 sm:px-5 flex items-center justify-between border-b border-[#D9E2EC] shrink-0 bg-white">
          <button
            type="button"
            onClick={onGoToPublic}
            className="flex items-center gap-2 hover:opacity-85 transition-opacity"
            aria-label="Back to Public Site"
          >
            <AiconLogo variant="navy" height={24} />
          </button>

          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] font-black text-[#008FA8] bg-[#E0F2FE] px-2.5 py-0.5 rounded-full border border-[#BAE6FD]">
              {participation.circleId}
            </span>

            {onCloseMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                className="lg:hidden p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                aria-label="Close sidebar"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>

        {/* 2. Navigation & Context Info (Non-scrollable, fits viewport) */}
        <div className="flex-1 px-3.5 py-4 space-y-4 flex flex-col justify-between">
          {/* Navigation List */}
          <div>
            <nav className="space-y-1.5">
              {navItems.map((item) => {
                const isActive = currentTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      onSelectTab(item.key);
                      if (onCloseMobile) onCloseMobile();
                    }}
                    className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-xs sm:text-sm font-semibold transition-all text-left ${
                      isActive
                        ? 'bg-[#008FA8] text-white shadow-[0_5px_14px_rgba(0,143,168,0.22)] ring-1 ring-[#008FA8]'
                        : 'text-[#475569] hover:bg-[#F0F6F9] hover:text-[#0F172A]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className={isActive ? 'text-white' : 'text-[#16849A]'}>{item.icon}</span>
                      <span>{item.label}</span>
                    </div>
                    {item.badge && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : item.badgeColor
                            ? item.badgeColor
                            : 'bg-[#E0F2FE] text-[#008FA8] border border-[#BAE6FD]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Static Convention Context Widget */}
          <div className="rounded-2xl border border-[#D9E2EC] bg-[#F5F8FB] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-[#0F172A]">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-[#008FA8]" />
                <span>Convention Context</span>
              </div>
              <span className="font-mono text-[10px] text-[#008FA8] bg-white px-2 py-0.5 rounded border border-[#E2E8F0]">
                Active
              </span>
            </div>

            <div className="space-y-2 text-xs text-[#475569] pt-1">
              <div className="flex items-center justify-between border-b border-[#E2E8F0]/80 pb-1.5">
                <span className="text-[#64748B]">Convention:</span>
                <span className="font-bold text-[#0F172A]">AICON 2026</span>
              </div>
              <div className="flex items-center justify-between border-b border-[#E2E8F0]/80 pb-1.5">
                <span className="text-[#64748B]">Circle ID:</span>
                <span className="font-mono font-bold text-[#008FA8]">{participation.circleId}</span>
              </div>
              <div className="flex items-center justify-between border-b border-[#E2E8F0]/80 pb-1.5">
                <span className="text-[#64748B]">Participation:</span>
                <span className="font-mono font-bold text-[#0F172A]">{participation.participationId}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B]">Registration Seq:</span>
                <span className="font-bold text-[#0F172A]">#{String(participation.registrationSequence).padStart(2, '0')}</span>
              </div>
            </div>

            <div className="rounded-xl bg-white p-2.5 text-[10px] text-[#64748B] border border-[#E2E8F0] leading-relaxed">
              Circle ID is permanent across conventions. Participation ID is unique to AICON 2026.
            </div>
          </div>
        </div>

        {/* 3. Elegant Minimalist Bottom Profile & Popover */}
        <div className="border-t border-[#E2E8F0] p-3 shrink-0 bg-white relative" ref={popoverRef}>
          {/* Floating Minimalist Popover Menu */}
          {isPopoverOpen && (
            <div
              className="absolute bottom-full left-3 right-3 mb-2 bg-white rounded-2xl border border-[#E2E8F0] shadow-xl p-2 z-50 animate-in fade-in slide-in-from-bottom-2 duration-150"
              style={{ width: 'calc(100% - 24px)' }}
            >
              {/* Popover Header: User Full Identity */}
              <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]/70 mb-2">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0A192F] text-xs font-black text-white shadow-2xs">
                  {initials}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#0F172A] truncate">
                    {displayName}
                  </div>
                  <div className="text-[11px] text-[#64748B] truncate">
                    {displayEmail}
                  </div>
                </div>
              </div>

              {/* Menu Items List */}
              <div className="space-y-0.5">
                {/* Profile */}
                <button
                  type="button"
                  onClick={() => {
                    setIsPopoverOpen(false);
                    onSelectTab('profile');
                    if (onCloseMobile) onCloseMobile();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors text-left"
                >
                  <User className="h-4 w-4 text-[#64748B]" />
                  <span>Circle Profile</span>
                </button>

                {/* Setting Lupa Password */}
                <button
                  type="button"
                  onClick={() => {
                    setIsPopoverOpen(false);
                    setIsPasswordModalOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors text-left"
                >
                  <KeyRound className="h-4 w-4 text-[#008FA8]" />
                  <span className="font-semibold text-[#0F172A]">Setting Lupa Password</span>
                </button>

                {/* Public Site */}
                {onGoToPublic && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsPopoverOpen(false);
                      onGoToPublic();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors text-left"
                  >
                    <ExternalLink className="h-4 w-4 text-[#64748B]" />
                    <span>Public Site</span>
                  </button>
                )}
              </div>

              {/* Divider */}
              <div className="my-1.5 border-t border-[#E2E8F0]" />

              {/* Sign Out */}
              <button
                type="button"
                onClick={() => {
                  setIsPopoverOpen(false);
                  onSignOut();
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors text-left"
              >
                <LogOut className="h-4 w-4 text-rose-500" />
                <span>Sign Out</span>
              </button>
            </div>
          )}

          {/* Minimalist Profile Button at Bottom of Sidebar */}
          <button
            type="button"
            onClick={() => setIsPopoverOpen(!isPopoverOpen)}
            className={`w-full flex items-center justify-between p-2 rounded-2xl transition-all text-left ${
              isPopoverOpen
                ? 'bg-[#F1F5F9] ring-2 ring-[#008FA8]/20'
                : 'hover:bg-[#F8FAFC]'
            }`}
            aria-label="User Account Menu"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0A192F] text-xs font-black text-white ring-2 ring-white shadow-2xs">
                {initials}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#0F172A] truncate">
                  {displayName}
                </div>
                <div className="text-[11px] text-[#008FA8] font-medium truncate">
                  Circle Leader · {user.username}
                </div>
              </div>
            </div>

            <ChevronsUpDown className="h-4 w-4 text-[#94A3B8] shrink-0 ml-1" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Collapsible Sidebar (Transitions between full 288px and icon-only 72px) */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 border-r border-[#D9E2EC] bg-white sticky top-0 h-screen z-30 shadow-[2px_0_12px_rgba(15,23,42,0.025)] transition-[width] duration-300 ease-in-out ${
          isCollapsed ? 'w-[72px]' : 'w-[288px]'
        }`}
      >
        {renderSidebarContent(isCollapsed)}
      </aside>

      {/* Mobile Drawer Backdrop & Drawer (Always full expanded view when opened) */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[#0A192F]/60 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
          />
          <div className="relative flex flex-col w-72 max-w-[80vw] h-full bg-white z-50 shadow-2xl">
            {renderSidebarContent(false)}
          </div>
        </div>
      )}

      {/* Modals */}
      <PasswordSettingsModal
        user={user}
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
      />

      <ProfileModal
        user={user}
        participation={participation}
        leaderEmployee={leaderEmployee}
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        onOpenPasswordSettings={() => setIsPasswordModalOpen(true)}
      />
    </>
  );
};
