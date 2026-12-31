import React, { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar';
import { AboutSection } from './components/AboutSection';
import { ComparisonSection } from './components/ComparisonSection';
import { JourneySection } from './components/JourneySection';
import { AnnouncementsSection } from './components/AnnouncementsSection';
import { FAQSection } from './components/FAQSection';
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
import { DeveloperFaqManagerPage } from './pages/DeveloperFaqManagerPage';
import { CircleUser } from './types/circle';
import { ArrowLeft, ArrowRight, BookOpen, ShieldCheck } from 'lucide-react';
import {
  getAuthorizedWorkspacePath,
  getDevPreviewCommitteeProfile,
  isCommitteeDevPreviewEnabled,
  parseProgramFromSearch,
  type DevPreviewCommitteeType,
  type ProgramId
} from './services/authProgramRolePolicy';
import { clearWorkspaceSessionToken } from './services/guidedTourService';
import { clearAllAppCache } from './services/dataCache';
import {
  clearLoginSessionTourState,
  getOrCreateLoginSessionId,
  startNewLoginSession
} from './components/common/guidedTourUtils';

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

type AppRoute = 'landing' | 'guide' | 'qcc' | 'qcp' | 'login' | 'register' | 'dev-faq-manager';

export default function App() {
  const [isRegistrationGatewayOpen, setIsRegistrationGatewayOpen] = useState(false);
  const [isQcpRegistrationOpen, setIsQcpRegistrationOpen] = useState(false);
  const [selectedLoginProgram, setSelectedLoginProgram] = useState<ProgramId>(() => {
    if (typeof window !== 'undefined') {
      return parseProgramFromSearch(window.location.search);
    }
    return 'qcc';
  });
  const [appRoute, setAppRoute] = useState<AppRoute>(() => {
    if (typeof window !== 'undefined') {
      const path = window.location.pathname;
      if (path === '/dev/faq-manager') return 'dev-faq-manager';
      if (path === '/login') return 'login';
      if (path === '/register' || path === '/signup') return 'register';
      if (path === '/panduan' || path === '/guide') return 'guide';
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
      const hydratedUser = parsed as CircleUser;
      const loginSessionId = getOrCreateLoginSessionId(hydratedUser.loginSessionId);
      if (hydratedUser.loginSessionId !== loginSessionId) {
        const syncedUser: CircleUser = { ...hydratedUser, loginSessionId };
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(syncedUser));
        return syncedUser;
      }
      return hydratedUser;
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

  // Temporary Development Preview for Committee roles (in-memory only, strictly separated from auth sessionStorage)
  const devPreviewEnabled = isCommitteeDevPreviewEnabled();
  const [devPreviewCommitteeType, setDevPreviewCommitteeType] =
    useState<DevPreviewCommitteeType | null>(null);

  const handleOpenDevPreviewCommittee = (type: DevPreviewCommitteeType) => {
    if (!devPreviewEnabled) return;
    const previewProfile = getDevPreviewCommitteeProfile(type);
    setIsRegistrationGatewayOpen(false);
    setIsQcpRegistrationOpen(false);
    setDevPreviewCommitteeType(null);
    handleAuthenticatedLogin(previewProfile.user);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleExitDevPreviewCommittee = () => {
    clearLoginSessionTourState();
    setDevPreviewCommitteeType(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Sync with path routing (/login, /register, /signup, /circle, /facilitator, /committee, /qcc, /qcp)
  useEffect(() => {
    const handleLocation = () => {
      const path = window.location.pathname;
      if (path === '/dev/faq-manager') {
        setAppRoute('dev-faq-manager');
        setShowDashboardView(false);
        setIsRegistrationGatewayOpen(false);
        setIsQcpRegistrationOpen(false);
      } else if (path === '/login') {
        setSelectedLoginProgram(parseProgramFromSearch(window.location.search));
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
          const authorizedPath = getAuthorizedWorkspacePath(currentCircleUser);
          setShowDashboardView(true);
          if (window.location.pathname !== authorizedPath) {
            window.history.replaceState(null, '', authorizedPath);
          }
        } else {
          setShowDashboardView(false);
          setSelectedLoginProgram('qcc');
          setAppRoute('login');
          if (window.location.pathname !== '/login') {
            window.history.replaceState(null, '', '/login?program=qcc');
          }
        }
      } else if (path === '/panduan' || path === '/guide') {
        setAppRoute('guide');
        setShowDashboardView(false);
      } else if (path === '/qcc') {
        setAppRoute('qcc');
        setShowDashboardView(false);
      } else if (path === '/qcp') {
        setAppRoute('qcp');
        setShowDashboardView(false);
      } else {
        setSelectedLoginProgram(parseProgramFromSearch(window.location.search));
        setAppRoute('landing');
        setShowDashboardView(false);
      }
    };

    handleLocation();
    window.addEventListener('popstate', handleLocation);
    return () => window.removeEventListener('popstate', handleLocation);
  }, [currentCircleUser]);

  const openLogin = (program: ProgramId = 'qcc') => {
    const targetProgram: ProgramId = program === 'qcp' ? 'qcp' : 'qcc';
    setSelectedLoginProgram(targetProgram);
    setIsRegistrationGatewayOpen(false);
    setIsQcpRegistrationOpen(false);
    setAppRoute('login');
    const targetUrl = `/login?program=${targetProgram}`;
    if (`${window.location.pathname}${window.location.search}` !== targetUrl) {
      window.history.pushState(null, '', targetUrl);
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
    clearWorkspaceSessionToken();
    clearLoginSessionTourState();
    clearAllAppCache();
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
    clearWorkspaceSessionToken();
    const loginSessionId = startNewLoginSession();
    const userWithSession: CircleUser = {
      ...authenticatedUser,
      loginSessionId
    };
    setCurrentCircleUser(userWithSession);
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(userWithSession));
    } catch (e) {
      console.error('Session storage error', e);
    }
    setShowDashboardView(true);
    setAppRoute('landing');
    const targetPath =
      userWithSession.role === 'FACILITATOR'
        ? '/facilitator'
        : userWithSession.role === 'COMMITTEE'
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

  const openGuide = () => {
    setShowDashboardView(false);
    setIsRegistrationGatewayOpen(false);
    setIsQcpRegistrationOpen(false);
    setAppRoute('guide');
    if (window.location.pathname !== '/panduan') {
      window.history.pushState(null, '', '/panduan');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
    if (sectionId === 'top') {
      handleGoToPublic();
      return;
    }
    if (appRoute !== 'guide') {
      setAppRoute('guide');
      if (window.location.pathname !== '/panduan') {
        window.history.pushState(null, '', '/panduan');
      }
      setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      const el = document.getElementById(sectionId);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // Isolated Temporary Development Preview for Committee Roles (Development/Staging Only — never active in production)
  if (devPreviewEnabled && devPreviewCommitteeType) {
    const previewProfile = getDevPreviewCommitteeProfile(devPreviewCommitteeType);
    return (
      <CommitteeDashboard
        user={previewProfile.user}
        isDevelopmentPreview={true}
        previewRoleLabel={previewProfile.roleLabel}
        onSignOut={handleExitDevPreviewCommittee}
        onGoToPublic={handleExitDevPreviewCommittee}
      />
    );
  }

  // Dedicated Developer-Only FAQ Management Console (/dev/faq-manager)
  if (appRoute === 'dev-faq-manager') {
    return <DeveloperFaqManagerPage onBackHome={handleGoToPublic} />;
  }

  // Dedicated Full-Page: QCC Circle Registration
  if (appRoute === 'register') {
    return (
      <QccRegistrationPage
        onBackToWebsite={handleGoToPublic}
        onNavigateToLogin={() => openLogin('qcc')}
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

  // Unified Split-Screen Landing Page & Integrated Login (serves both '/' and '/login')
  if (appRoute === 'landing' || appRoute === 'login') {
    const handleChangeLoginProgram = (nextProgram: ProgramId) => {
      const normalized: ProgramId = nextProgram === 'qcp' ? 'qcp' : 'qcc';
      setSelectedLoginProgram(normalized);
      const basePath = window.location.pathname === '/login' ? '/login' : '/';
      const nextUrl = `${basePath}?program=${normalized}`;
      if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
        window.history.replaceState(null, '', nextUrl);
      }
    };

    return (
      <>
        {currentCircleUser && (
          <div className="relative z-30 bg-[#4B1C75] text-white py-2 px-4 border-b border-white/10 text-xs">
            <div className="mx-auto max-w-[1280px] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#F1EAF8]" />
                <span>
                  Sesi aktif: <strong className="text-white">{currentCircleUser.circleName}</strong> [{currentCircleUser.circleId}]
                </span>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white px-3 py-1 font-semibold text-xs transition-colors cursor-pointer"
              >
                <span>Keluar Sesi</span>
              </button>
            </div>
          </div>
        )}

        <LoginPage
          program={selectedLoginProgram}
          onChangeProgram={handleChangeLoginProgram}
          onBackToWebsite={openGuide}
          onOpenGuide={openGuide}
          onOpenRegistrationModal={openRegistrationGateway}
          onNavigateToRegister={openSignup}
          onNavigateToQcpRegister={openQcpRegistration}
          onOpenCircleWorkspace={handlePrototypeCircleLogin}
          onLoginSuccess={handleAuthenticatedLogin}
          showDevPreview={devPreviewEnabled}
          onPreviewCommittee={handleOpenDevPreviewCommittee}
        />

        {/* Registration Gateway Modal (QCC & QCP) */}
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
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F5FD] text-[#241B2B]">
      {/* Top Navigation */}
      <Navbar
        onOpenLogin={() => openLogin('qcc')}
        onOpenSignup={openRegistrationGateway}
        currentCircleUser={currentCircleUser}
        onGoToDashboard={handleGoToDashboard}
        onNavigateSection={handleNavigateSection}
        onSelectQcc={handleSelectQcc}
        onSelectQcp={handleSelectQcp}
      />

      {/* Main Content Area: Panduan AICON & Program Detail Pages */}
      <main className="relative z-10 flex-1 flex flex-col">
        {appRoute === 'qcc' ? (
          <QccDetailPage
            onBackToOverview={openGuide}
            onGoToSignup={openSignup}
            onGoToCompare={() => handleNavigateSection('compare')}
          />
        ) : appRoute === 'qcp' ? (
          <QcpDetailPage
            onBackToOverview={openGuide}
            onGoToCompare={() => handleNavigateSection('compare')}
            onOpenRegisterQcp={openQcpRegistration}
            onOpenLogin={() => openLogin('qcp')}
          />
        ) : (
          <div className="flex-1 flex flex-col">
            {/* Panduan AICON 2027 Banner */}
            <section className="bg-[#F8F5FD] py-10 sm:py-14 border-b border-[#E8E1EF]">
              <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <button
                  type="button"
                  onClick={handleGoToPublic}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#E8E1EF] hover:border-[#C5A4DD] px-3.5 py-1.5 text-xs font-semibold text-[#4B1C75] transition-colors cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Kembali ke Halaman Login</span>
                </button>

                <div className="mt-5 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                  <div className="max-w-2xl">
                    <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#4B1C75]">
                      <BookOpen className="h-4 w-4 text-[#8B3FC7]" />
                      <span>PANDUAN AICON 2027</span>
                    </div>
                    <h1 className="mt-2 font-heading text-3xl sm:text-4xl font-bold tracking-[-0.025em] text-[#241B2B]">
                      Panduan Konvensi QCC &amp; QCP
                    </h1>
                    <p className="mt-3 text-sm sm:text-base text-[#5B5266] leading-relaxed">
                      Pelajari perbedaan program, alur tahapan konvensi, persyaratan anggota, serta
                      pertanyaan umum seputar penyelenggaraan ADR Innovation Convention 2027.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleSelectQcc}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#4B1C75] hover:bg-[#3D155F] px-4 py-2.5 text-sm font-semibold text-white transition-colors cursor-pointer"
                    >
                      <span>Detail Program QCC</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={handleSelectQcp}
                      className="inline-flex items-center gap-2 rounded-xl border border-[#4B1C75] bg-white hover:bg-[#F1EAF8] px-4 py-2.5 text-sm font-semibold text-[#4B1C75] transition-colors cursor-pointer"
                    >
                      <span>Detail Program QCP</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Existing Public AICON Guide & Information Sections */}
            <AboutSection />
            <ComparisonSection />
            <JourneySection />
            <AnnouncementsSection />
            <FAQSection />
          </div>
        )}
      </main>

      <Footer
        onOpenLogin={() => openLogin('qcc')}
        onOpenSignup={openRegistrationGateway}
        onSelectQcc={handleSelectQcc}
        onSelectQcp={handleSelectQcp}
        onNavigateSection={handleNavigateSection}
      />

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
