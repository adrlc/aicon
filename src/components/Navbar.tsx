import React, { useState, useRef, useEffect } from 'react';
import { Menu, X, LayoutDashboard, ChevronDown } from 'lucide-react';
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
  onOpenLogin,
  onOpenSignup,
  currentCircleUser,
  onGoToDashboard,
  onNavigateSection,
  onSelectQcc,
  onSelectQcp,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [programsDropdownOpen, setProgramsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setProgramsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Handle escape key to close menus
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setProgramsDropdownOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Prevent background page scrolling while mobile menu is open
  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileMenuOpen]);

  const handleLinkClick = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    setProgramsDropdownOpen(false);
    if (onNavigateSection) {
      onNavigateSection(id);
    } else {
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
      }
    }
  };

  const handleProgramSelect = (type: 'qcc' | 'qcp') => {
    setProgramsDropdownOpen(false);
    setMobileMenuOpen(false);
    if (type === 'qcc' && onSelectQcc) {
      onSelectQcc();
    } else if (type === 'qcp' && onSelectQcp) {
      onSelectQcp();
    }
  };

  return (
    <header className={`sticky top-0 z-40 w-full border-b border-[var(--color-border)] shadow-2xs ${
      mobileMenuOpen ? 'bg-[var(--color-surface)]' : 'bg-[var(--color-surface)]/95 backdrop-blur-sm'
    }`}>
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand Anchor */}
        <a
          href="#"
          onClick={(e) => {
            e.preventDefault();
            if (onNavigateSection) onNavigateSection('top');
            else window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="flex items-center gap-2 hover:opacity-90 transition-opacity focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] rounded-md"
          aria-label="AICON Home"
        >
          <AiconLogo variant="navy" height={26} />
        </a>

        {/* Primary Desktop Navigation: Programs, Journey, Announcements, FAQ */}
        <nav className="hidden md:flex items-center gap-8" aria-label="Main Navigation">
          {/* Programs Dropdown */}
          <div
            ref={dropdownRef}
            className="relative"
            onMouseEnter={() => setProgramsDropdownOpen(true)}
            onMouseLeave={() => setProgramsDropdownOpen(false)}
          >
            <button
              type="button"
              onClick={() => setProgramsDropdownOpen(!programsDropdownOpen)}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-text-muted)] hover:text-[var(--color-primary)] transition-colors py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] rounded-md"
              aria-expanded={programsDropdownOpen}
              aria-haspopup="true"
            >
              <span>Programs</span>
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-200 ${
                  programsDropdownOpen ? 'rotate-180 text-[var(--color-primary)]' : 'text-[var(--color-text-muted)]'
                }`}
                aria-hidden="true"
              />
            </button>

            {/* Programs Dropdown Surface */}
            {programsDropdownOpen && (
              <div className="absolute left-0 top-full mt-1 w-80 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-2 shadow-md z-50">
                <div className="space-y-1">
                  {/* QCC */}
                  <button
                    type="button"
                    onClick={() => handleProgramSelect('qcc')}
                    className="w-full text-left rounded-lg p-3 transition-colors hover:bg-[var(--color-background-soft)] group focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
                  >
                    <div className="text-sm font-bold text-[var(--color-text)] font-heading group-hover:text-[var(--color-primary)] transition-colors">
                      QCC
                    </div>
                    <div className="text-xs font-semibold text-[var(--color-text)] mt-0.5">
                      Quality Control Circle
                    </div>
                    <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
                      Area-based Continuous Improvement
                    </div>
                  </button>

                  {/* QCP */}
                  <button
                    type="button"
                    onClick={() => handleProgramSelect('qcp')}
                    className="w-full text-left rounded-lg p-3 transition-colors hover:bg-[var(--color-background-soft)] group focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
                  >
                    <div className="text-sm font-bold text-[var(--color-text)] font-heading group-hover:text-[var(--color-primary)] transition-colors">
                      QCP
                    </div>
                    <div className="text-xs font-semibold text-[var(--color-text)] mt-0.5">
                      Quality Control Project
                    </div>
                    <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
                      Strategic Cross-functional Improvement
                    </div>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Journey */}
          <a
            href="#journey"
            onClick={(e) => handleLinkClick(e, 'journey')}
            className="text-sm font-medium text-[var(--color-text-muted)] hover:text-[var(--color-primary)] transition-colors py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] rounded-md"
          >
            Journey
          </a>

          {/* Announcements */}
          <a
            href="#announcements"
            onClick={(e) => handleLinkClick(e, 'announcements')}
            className="text-sm font-medium text-[var(--color-text-muted)] hover:text-[var(--color-primary)] transition-colors py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] rounded-md"
          >
            Announcements
          </a>

          {/* FAQ */}
          <a
            href="#faq"
            onClick={(e) => handleLinkClick(e, 'faq')}
            className="text-sm font-medium text-[var(--color-text-muted)] hover:text-[var(--color-primary)] transition-colors py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] rounded-md"
          >
            FAQ
          </a>
        </nav>

        {/* Access Actions: Login & Registration */}
        <div className="hidden md:flex items-center gap-3">
          {currentCircleUser && onGoToDashboard ? (
            <button
              type="button"
              onClick={onGoToDashboard}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary-dark)] text-white text-xs font-semibold py-2 px-3.5 transition-colors shadow-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
            >
              <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Circle Dashboard ({currentCircleUser.circleName})</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onOpenLogin}
                className="text-sm font-semibold text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition-colors px-3 py-2 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
              >
                Login
              </button>
              <button
                type="button"
                onClick={onOpenSignup}
                className="inline-flex items-center justify-center rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary-dark)] text-white text-sm font-semibold py-2 px-4 transition-colors shadow-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)]"
              >
                Registration
              </button>
            </>
          )}
        </div>

        {/* Mobile Menu Trigger Button */}
        <div className="flex md:hidden items-center gap-2">
          {currentCircleUser && onGoToDashboard ? (
            <button
              type="button"
              onClick={onGoToDashboard}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] text-white text-xs font-semibold py-2 px-3 transition-colors min-h-[40px]"
            >
              <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Dashboard</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenLogin}
              className="text-xs font-semibold text-[var(--color-text)] px-3 py-2 rounded-md hover:bg-[var(--color-background-soft)] min-h-[40px] inline-flex items-center justify-center"
            >
              Login
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-[var(--color-background-soft)] transition-colors min-h-[40px] min-w-[40px]"
            aria-label={mobileMenuOpen ? 'Tutup navigasi' : 'Buka navigasi'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Layer — Full Viewport Coverage */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-x-0 top-20 bottom-0 z-50 bg-[var(--color-surface)] px-4 pt-3 pb-8 overflow-y-auto border-t border-[var(--color-border)] shadow-xl">
          <nav className="flex flex-col space-y-3" aria-label="Mobile Navigation">
            {/* Programs Section in Mobile */}
            <div className="pt-1 pb-2 border-b border-[var(--color-border)]">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block mb-2">
                Programs
              </span>

              <div className="space-y-1.5 pl-1">
                {/* QCC */}
                <button
                  type="button"
                  onClick={() => handleProgramSelect('qcc')}
                  className="w-full text-left rounded-lg p-2.5 transition-colors hover:bg-[var(--color-background-soft)] border border-[var(--color-border)]"
                >
                  <div className="text-sm font-bold text-[var(--color-text)] font-heading">
                    QCC
                  </div>
                  <div className="text-xs font-semibold text-[var(--color-text)] mt-0.5">
                    Quality Control Circle
                  </div>
                  <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
                    Area-based Continuous Improvement
                  </div>
                </button>

                {/* QCP */}
                <button
                  type="button"
                  onClick={() => handleProgramSelect('qcp')}
                  className="w-full text-left rounded-lg p-2.5 transition-colors hover:bg-[var(--color-background-soft)] border border-[var(--color-border)]"
                >
                  <div className="text-sm font-bold text-[var(--color-text)] font-heading">
                    QCP
                  </div>
                  <div className="text-xs font-semibold text-[var(--color-text)] mt-0.5">
                    Quality Control Project
                  </div>
                  <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
                    Strategic Cross-functional Improvement
                  </div>
                </button>
              </div>
            </div>

            {/* Journey */}
            <a
              href="#journey"
              onClick={(e) => handleLinkClick(e, 'journey')}
              className="py-2.5 px-1 min-h-[44px] flex items-center text-sm font-semibold text-[var(--color-text)] hover:text-[var(--color-primary)] transition-colors"
            >
              Journey
            </a>

            {/* Announcements */}
            <a
              href="#announcements"
              onClick={(e) => handleLinkClick(e, 'announcements')}
              className="py-2.5 px-1 min-h-[44px] flex items-center text-sm font-semibold text-[var(--color-text)] hover:text-[var(--color-primary)] transition-colors"
            >
              Announcements
            </a>

            {/* FAQ */}
            <a
              href="#faq"
              onClick={(e) => handleLinkClick(e, 'faq')}
              className="py-2.5 px-1 min-h-[44px] flex items-center text-sm font-semibold text-[var(--color-text)] hover:text-[var(--color-primary)] transition-colors"
            >
              FAQ
            </a>

            {/* Actions in Mobile */}
            <div className="pt-3 border-t border-[var(--color-border)] flex flex-col gap-2.5">
              {!currentCircleUser && (
                <>
                  {onGoToDashboard && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onGoToDashboard();
                      }}
                      className="w-full text-center py-3 px-4 min-h-[44px] rounded-xl border border-[var(--color-primary)] text-[var(--color-primary)] bg-[var(--color-primary)]/5 text-sm font-semibold hover:bg-[var(--color-primary)]/10 transition-colors inline-flex items-center justify-center gap-2"
                    >
                      <LayoutDashboard className="h-4 w-4" />
                      <span>Open Circle Workspace</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenLogin();
                    }}
                    className="w-full text-center py-3 px-4 min-h-[44px] rounded-xl border border-[var(--color-border)] text-sm font-semibold text-[var(--color-text)] hover:bg-[var(--color-background-soft)] transition-colors inline-flex items-center justify-center"
                  >
                    Login
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenSignup();
                    }}
                    className="w-full text-center py-3 px-4 min-h-[44px] rounded-xl bg-[var(--color-primary)] hover:bg-[var(--color-primary-dark)] text-white text-sm font-semibold transition-colors shadow-xs inline-flex items-center justify-center"
                  >
                    Registration
                  </button>
                </>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
};

export default Navbar;
