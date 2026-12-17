import React, { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { StatsBar } from './components/StatsBar';
import { AboutSection } from './components/AboutSection';
import { ProgramsSection } from './components/ProgramsSection';
import { ComparisonSection } from './components/ComparisonSection';
import { JourneySection } from './components/JourneySection';
import { AnnouncementsSection } from './components/AnnouncementsSection';
import { FAQSection } from './components/FAQSection';
import { FinalCtaSection } from './components/FinalCtaSection';
import { Footer } from './components/Footer';
import { QccDetailPage } from './components/qcc/QccDetailPage';
import { QcpDetailPage } from './components/qcp/QcpDetailPage';
import { LoginPage } from './pages/LoginPage';
import { QccRegistrationPage } from './pages/QccRegistrationPage';
import { RegistrationGatewayModal } from './components/RegistrationGatewayModal';
import { QcpRegistrationModal } from './components/qcp/QcpRegistrationModal';
import { CircleDashboard } from './components/circle/CircleDashboard';
import { ReviewerDashboard } from './components/reviewer/ReviewerDashboard';
import { CommitteeDashboard } from './components/committee/CommitteeDashboard';
import { CircleUser } from './types/circle';
import { LayoutDashboard, ArrowRight, ShieldCheck } from 'lucide-react';

const DEFAULT_DEMO_USER: CircleUser = {
  userId: 'USR-C001',
  username: 'qcc_hpk',
  role: 'CIRCLE',
  circleId: 'C001',
  participationId: 'CP00001',
  leaderEmployeeId: 'EMP-104821',
  email: 'andri.suseno@adr-group.com',
  circleName: 'QCC HPK'
};

const SESSION_KEY = 'aicon_session_user';

type AppRoute = 'landing' | 'qcc' | 'qcp' | 'login' | 'register';

export default function App() {
  const [isRegistrationGatewayOpen, setIsRegistrationGatewayOpen] = useState(false);
  const [isQcpRegistrationOpen, setIsQcpRegistrationOpen] = useState(false);
  const [appRoute, setAppRoute] = useState<AppRoute>(() => {
    if (typeof window !== 'undefined') {
      const path = window.location.pathname;
      if (path === '/login') return 'login';
      if (path === '/register' || path === '/signup') return 'register';
      if (path === '/qcc') return 'qcc';
      if (path === '/qcp') return 'qcp';
    }
    return 'landing';
  });

  // Authenticated Circle session
  const [currentCircleUser, setCurrentCircleUser] = useState<CircleUser | null>(() => {
    try {
      const stored = sessionStorage.getItem(SESSION_KEY);
      if (!stored) return null;
      const parsed = JSON.parse(stored) as { role?: string } | null;
      if (
        !parsed ||
        (parsed.role !== 'CIRCLE' &&
          parsed.role !== 'FACILITATOR' &&
          parsed.role !== 'COMMITTEE')
      ) {
        sessionStorage.removeItem(SESSION_KEY);
        return null;
      }
      return parsed as CircleUser;
    } catch (e) {
      return null;
    }
  });

  const [showDashboardView, setShowDashboardView] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const path = window.location.pathname;
      if (path === '/circle' || path === '/facilitator' || path === '/committee') {
        return true;
      }
    }
    return false;
  });

  // Sync with path routing (/login, /register, /signup, /circle, /qcc, /qcp)
  useEffect(() => {
    const handleLocation = () => {
      const path = window.location.pathname;
      if (path === '/login') {
        setAppRoute('login');
        setShowDashboardView(false);
        setIsRegistrationGatewayOpen(false);
        setIsQcpRegistrationOpen(false);
      } else if (path === '/register' || path === '/signup') {
        setAppRoute('register');
        setShowDashboardView(false);
        setIsRegistrationGatewayOpen(false);
        setIsQcpRegistrationOpen(false);
      } else if (path === '/circle' || path === '/facilitator' || path === '/committee') {
        if (currentCircleUser) {
          setShowDashboardView(true);
        } else {
          setShowDashboardView(false);
          setAppRoute('login');
          if (window.location.pathname !== '/login') {
            window.history.replaceState(null, '', '/login');
          }
        }
      } else if (path === '/qcc') {
        setAppRoute('qcc');
        setShowDashboardView(false);
      } else if (path === '/qcp') {
        setAppRoute('qcp');
        setShowDashboardView(false);
      } else {
        setAppRoute('landing');
        setShowDashboardView(false);
      }
    };

    handleLocation();
    window.addEventListener('popstate', handleLocation);
    return () => window.removeEventListener('popstate', handleLocation);
  }, [currentCircleUser]);

  const openLogin = () => {
    setIsRegistrationGatewayOpen(false);
    setIsQcpRegistrationOpen(false);
    setAppRoute('login');
    if (window.location.pathname !== '/login') {
      window.history.pushState(null, '', '/login');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openRegistrationGateway = () => {
    setIsQcpRegistrationOpen(false);
    setIsRegistrationGatewayOpen(true);
  };

  const openQcpRegistration = () => {
    setIsRegistrationGatewayOpen(false);
    setIsQcpRegistrationOpen(true);
  };

  const openSignup = () => {
    setIsRegistrationGatewayOpen(false);
    setIsQcpRegistrationOpen(false);
    setAppRoute('register');
    if (window.location.pathname !== '/register') {
      window.history.pushState(null, '', '/register');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSignOut = () => {
    setCurrentCircleUser(null);
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch (e) {
      console.error('Session clear error', e);
    }
    setShowDashboardView(false);
    if (
      window.location.pathname === '/circle' ||
      window.location.pathname === '/facilitator' ||
      window.location.pathname === '/committee'
    ) {
      window.history.pushState(null, '', '/');
    }
  };

  const handleGoToPublic = () => {
    setShowDashboardView(false);
    setAppRoute('landing');
    if (window.location.pathname !== '/') {
      window.history.pushState(null, '', '/');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGoToDashboard = () => {
    if (!currentCircleUser) {
      openLogin();
      return;
    }
    const targetPath =
      currentCircleUser.role === 'FACILITATOR'
        ? '/facilitator'
        : currentCircleUser.role === 'COMMITTEE'
          ? '/committee'
          : '/circle';
    setShowDashboardView(true);
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
  };

  // Authenticated sign-in (Circle, Facilitator, or Committee)
  const handleAuthenticatedLogin = (authenticatedUser: CircleUser) => {
    if (
      authenticatedUser.role !== 'CIRCLE' &&
      authenticatedUser.role !== 'FACILITATOR' &&
      authenticatedUser.role !== 'COMMITTEE'
    ) {
      return;
    }
    setCurrentCircleUser(authenticatedUser);
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(authenticatedUser));
    } catch (e) {
      console.error('Session storage error', e);
    }
    setShowDashboardView(true);
    setAppRoute('landing');
    const targetPath =
      authenticatedUser.role === 'FACILITATOR'
        ? '/facilitator'
        : authenticatedUser.role === 'COMMITTEE'
          ? '/committee'
          : '/circle';
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
  };

  // Prototype-only sign-in fallback when Google Apps Script backend is not configured
  const handlePrototypeCircleLogin = () => {
    handleAuthenticatedLogin({ ...DEFAULT_DEMO_USER });
  };

  const handleSelectQcc = () => {
    setAppRoute('qcc');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (window.location.pathname !== '/qcc') {
      window.history.pushState(null, '', '/qcc');
    }
  };

  const handleSelectQcp = () => {
    setAppRoute('qcp');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (window.location.pathname !== '/qcp') {
      window.history.pushState(null, '', '/qcp');
    }
  };

  const handleNavigateSection = (sectionId: string) => {
    if (appRoute !== 'landing') {
      setAppRoute('landing');
      if (window.location.pathname !== '/') {
        window.history.pushState(null, '', '/');
      }
      setTimeout(() => {
        if (sectionId === 'top') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          const el = document.getElementById(sectionId);
          if (el) el.scrollIntoView({ behavior: 'smooth' });
        }
      }, 50);
    } else {
      if (sectionId === 'top') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        const el = document.getElementById(sectionId);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }
    }
  };

  // Dedicated Full-Page: Login Screen
  if (appRoute === 'login') {
    return (
      <LoginPage
        onBackToWebsite={handleGoToPublic}
        onNavigateToRegister={openSignup}
        onOpenCircleWorkspace={handlePrototypeCircleLogin}
        onLoginSuccess={handleAuthenticatedLogin}
      />
    );
  }

  // Dedicated Full-Page: QCC Circle Registration
  if (appRoute === 'register') {
    return (
      <QccRegistrationPage
        onBackToWebsite={handleGoToPublic}
        onNavigateToLogin={openLogin}
      />
    );
  }

  // If user is authenticated and in dashboard view, render role-appropriate dashboard
  if (currentCircleUser && showDashboardView) {
    if (currentCircleUser.role === 'COMMITTEE') {
      return (
        <CommitteeDashboard
          user={currentCircleUser}
          onSignOut={handleSignOut}
          onGoToPublic={handleGoToPublic}
        />
      );
    }
    if (currentCircleUser.role === 'FACILITATOR') {
      return (
        <ReviewerDashboard
          user={currentCircleUser}
          onSignOut={handleSignOut}
          onGoToPublic={handleGoToPublic}
        />
      );
    }
    return (
      <CircleDashboard
        user={currentCircleUser}
        onSignOut={handleSignOut}
        onGoToPublic={handleGoToPublic}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F5FD] text-[#241B2B]">
      {/* Optional top persistent bar when logged-in user is browsing landing page */}
      {currentCircleUser && (
        <div className="bg-[#4B1C75] text-white py-2 px-4 border-b border-white/10 text-xs">
          <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#F1EAF8]" />
              <span>
                Sesi aktif: <strong className="text-white">{currentCircleUser.circleName}</strong> [{currentCircleUser.circleId}]
              </span>
            </div>
            <button
              type="button"
              onClick={handleGoToDashboard}
              className="inline-flex items-center gap-1.5 rounded-full bg-white hover:bg-[#F1EAF8] text-[#32114E] px-3.5 py-1 font-semibold text-xs transition-colors"
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              <span>Buka Workspace</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Top Navigation */}
      <Navbar
        onOpenLogin={openLogin}
        onOpenSignup={openRegistrationGateway}
        currentCircleUser={currentCircleUser}
        onGoToDashboard={handleGoToDashboard}
        onNavigateSection={handleNavigateSection}
        onSelectQcc={handleSelectQcc}
        onSelectQcp={handleSelectQcp}
      />

      {/* Main Content Area */}
      <main className="flex-1">
        {appRoute === 'qcc' ? (
          <QccDetailPage
            onBackToOverview={handleGoToPublic}
            onGoToSignup={openSignup}
            onGoToCompare={() => handleNavigateSection('compare')}
          />
        ) : appRoute === 'qcp' ? (
          <QcpDetailPage
            onBackToOverview={handleGoToPublic}
            onGoToCompare={() => handleNavigateSection('compare')}
            onOpenRegisterQcp={openQcpRegistration}
            onOpenLogin={openLogin}
          />
        ) : (
          <div className="flex flex-col justify-center">
            {/* 01 — AICON 2027 LANDING PAGE HERO (100% Mockup Match) */}
            <Hero
              onExplorePrograms={handleSelectQcc}
              onLogin={openLogin}
              onRegisterCircle={openSignup}
            />

            {/* 02 — PROGRAM AICON (QCC & QCP) */}
            <ProgramsSection
              onSelectQcc={handleSelectQcc}
              onSelectQcp={handleSelectQcp}
              onRegisterQcc={openSignup}
              onRegisterQcp={openQcpRegistration}
            />
          </div>
        )}
      </main>

      {/* Footer only shown on detail pages (/qcc, /qcp), omitted on minimal Homepage */}
      {appRoute !== 'landing' && (
        <Footer
          onOpenLogin={openLogin}
          onOpenSignup={openRegistrationGateway}
          onSelectQcc={handleSelectQcc}
          onSelectQcp={handleSelectQcp}
          onNavigateSection={handleNavigateSection}
        />
      )}

      {/* Registration Gateway Modal */}
      <RegistrationGatewayModal
        isOpen={isRegistrationGatewayOpen}
        onClose={() => setIsRegistrationGatewayOpen(false)}
        onSelectQcc={openSignup}
        onSelectQcp={openQcpRegistration}
      />

      {/* QCP Registration Placeholder Modal */}
      <QcpRegistrationModal
        isOpen={isQcpRegistrationOpen}
        onClose={() => setIsQcpRegistrationOpen(false)}
        onBackToGateway={openRegistrationGateway}
      />
    </div>
  );
}
