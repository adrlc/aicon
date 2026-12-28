// src/pages/DeveloperFaqManagerPage.tsx
// Dedicated Developer-Only Console route (/dev/faq-manager).
// Strictly separated from Circle, Facilitator, Business Unit Committee, and Central Committee - HC workspaces.
// Authenticates strictly via server-side Developer Passcode (env var or one-time atomic first-run claim)
// and holds the signed Developer Bearer token strictly in JS memory.
// Provides:
// 1. Developer-Only FAQ Content Management (WorkspaceFaqManager)
// 2. Developer-Only Guided Tour Development Replay Mode Reset (explicit RESET GUIDED TOUR — ALL WORKSPACES)

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Compass,
  FileText,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  RotateCcw,
  ShieldCheck
} from 'lucide-react';
import { AiconLogo } from '../components/AiconLogo';
import { WorkspaceFaqManager } from '../components/common/WorkspaceFaqManager';
import type { FaqDeveloperAuthStatus } from '../types/faq';
import {
  GUIDED_TOUR_RESET_COMMAND,
  VALID_GUIDED_TOUR_WORKSPACES,
  type GuidedTourDevReplayOverview,
  type GuidedTourWorkspaceId
} from '../types/guidedTour';
import {
  clearDeveloperSession,
  fetchDeveloperAuthStatus,
  getDeveloperSession,
  loginDeveloperPasscode,
  setupDeveloperPasscode
} from '../services/faqService';
import {
  fetchDevGuidedTourReplayStatus,
  triggerDevGuidedTourResetAllWorkspaces
} from '../services/guidedTourService';

interface DeveloperFaqManagerPageProps {
  onBackHome: () => void;
}

const WORKSPACE_LABELS: Record<GuidedTourWorkspaceId, string> = {
  circle: 'Circle Workspace',
  facilitator: 'Facilitator Workspace',
  business_unit_committee: 'Business Unit Committee Workspace',
  central_committee_hc: 'Central Committee – Human Capital Workspace'
};

export const DeveloperFaqManagerPage: React.FC<DeveloperFaqManagerPageProps> = ({
  onBackHome
}) => {
  const [statusLoading, setStatusLoading] = useState(true);
  const [authStatus, setAuthStatus] = useState<FaqDeveloperAuthStatus | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [developerName, setDeveloperName] = useState('Developer AICON 2027');
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [activeDevName, setActiveDevName] = useState<string>(
    () => getDeveloperSession()?.developerName || ''
  );

  // Developer console tabs (strictly inside authenticated Developer Console)
  const [consoleTab, setConsoleTab] = useState<'faq' | 'guided-tour-replay'>('faq');

  // Development Replay Mode state
  const [replayOverview, setReplayOverview] = useState<GuidedTourDevReplayOverview | null>(null);
  const [replayLoading, setReplayLoading] = useState(false);
  const [replayResetting, setReplayResetting] = useState(false);
  const [replayError, setReplayError] = useState<string | null>(null);
  const [replaySuccessMsg, setReplaySuccessMsg] = useState<string | null>(null);

  const refreshStatus = useCallback(async () => {
    setStatusLoading(true);
    setAuthError(null);
    const res = await fetchDeveloperAuthStatus();
    setStatusLoading(false);
    if (!res.ok || !res.data) {
      setAuthError(res.error || 'Gagal memeriksa status akses Developer.');
      return;
    }
    setAuthStatus(res.data);
    if (res.data.authenticated && res.data.developerName) {
      setActiveDevName(res.data.developerName);
    } else {
      setActiveDevName('');
    }
  }, []);

  const refreshReplayOverview = useCallback(async () => {
    if (!getDeveloperSession()?.token) return;
    setReplayLoading(true);
    setReplayError(null);
    const res = await fetchDevGuidedTourReplayStatus();
    setReplayLoading(false);
    if (!res.ok) {
      if (res.unauthorized) {
        clearDeveloperSession();
        void refreshStatus();
        return;
      }
      setReplayError(res.error);
      return;
    }
    setReplayOverview(res.data);
  }, [refreshStatus]);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const isAuthenticated = Boolean(authStatus?.authenticated && getDeveloperSession());

  useEffect(() => {
    if (isAuthenticated && consoleTab === 'guided-tour-replay') {
      void refreshReplayOverview();
    }
  }, [isAuthenticated, consoleTab, refreshReplayOverview]);

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (passcode.trim().length < 10) {
      setAuthError('Passcode Developer minimal 10 karakter.');
      return;
    }
    if (passcode !== confirmPasscode) {
      setAuthError('Konfirmasi passcode tidak sama.');
      return;
    }

    setSubmitting(true);
    const res = await setupDeveloperPasscode({
      developerName: developerName.trim() || 'Developer AICON 2027',
      passcode: passcode.trim()
    });
    setSubmitting(false);

    if (!res.ok || !res.data) {
      setAuthError(res.error || 'Gagal mengaktifkan akses Developer.');
      return;
    }

    setPasscode('');
    setConfirmPasscode('');
    setActiveDevName(res.data.developerName);
    await refreshStatus();
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!passcode.trim()) {
      setAuthError('Passcode Developer wajib diisi.');
      return;
    }

    setSubmitting(true);
    const res = await loginDeveloperPasscode({
      passcode: passcode.trim(),
      developerName: developerName.trim() || undefined
    });
    setSubmitting(false);

    if (!res.ok || !res.data) {
      setAuthError(res.error || 'Passcode Developer tidak valid.');
      return;
    }

    setPasscode('');
    setActiveDevName(res.data.developerName);
    await refreshStatus();
  };

  const handleSignOutDeveloper = () => {
    clearDeveloperSession();
    setActiveDevName('');
    setPasscode('');
    setConfirmPasscode('');
    setReplayOverview(null);
    setReplaySuccessMsg(null);
    setReplayError(null);
    void refreshStatus();
  };

  const handleTriggerResetAllWorkspaces = async () => {
    setReplayResetting(true);
    setReplayError(null);
    setReplaySuccessMsg(null);
    const res = await triggerDevGuidedTourResetAllWorkspaces();
    setReplayResetting(false);
    if (!res.ok) {
      if (res.unauthorized) {
        clearDeveloperSession();
        void refreshStatus();
        return;
      }
      setReplayError(res.error);
      return;
    }
    setReplayOverview(res.data);
    setReplaySuccessMsg(res.message);
  };

  return (
    <div className="min-h-screen bg-[#FAF8FC] text-[#1E1626] flex flex-col">
      {/* Minimal Developer Topbar */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#E6DFEE]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <AiconLogo height={22} showYear={true} />
            <div className="h-5 w-px bg-[#E6DFEE] hidden sm:block" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-sm font-bold text-[#1E1626] truncate">
                <ShieldCheck className="w-4 h-4 text-[#4B1C75] shrink-0" />
                <span className="truncate">Developer Console</span>
              </div>
              <p className="text-[11px] text-slate-500 hidden sm:block">
                Akses internal khusus Developer AICON 2027
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAuthenticated && (
              <span className="hidden md:inline-block text-xs text-slate-600 mr-1">
                Masuk sebagai <strong className="text-slate-900">{activeDevName}</strong>
              </span>
            )}
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Halaman Utama</span>
            </button>
            {isAuthenticated && (
              <button
                type="button"
                onClick={handleSignOutDeveloper}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
        {statusLoading ? (
          <div className="max-w-md mx-auto mt-12 rounded-2xl border border-[#E6DFEE] bg-white p-8 text-center text-sm text-slate-500">
            Memeriksa status autentikasi Developer...
          </div>
        ) : isAuthenticated ? (
          <div className="space-y-6">
            {/* Developer Console Navigation Tabs */}
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F1EDF7] border border-[#E5DEEE]">
              <button
                type="button"
                onClick={() => setConsoleTab('faq')}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  consoleTab === 'faq'
                    ? 'bg-white text-[#4B1C75] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileText className="w-4 h-4" />
                <span>Manajemen FAQ</span>
              </button>
              <button
                type="button"
                onClick={() => setConsoleTab('guided-tour-replay')}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  consoleTab === 'guided-tour-replay'
                    ? 'bg-white text-[#4B1C75] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Compass className="w-4 h-4" />
                <span>Guided Tour Replay (Dev Only)</span>
              </button>
            </div>

            {consoleTab === 'faq' ? (
              <WorkspaceFaqManager
                developerName={activeDevName || 'Developer AICON 2027'}
                onSessionExpired={() => {
                  clearDeveloperSession();
                  void refreshStatus();
                }}
              />
            ) : (
              /* Isolated Developer-Only Guided Tour Development Replay Mode Panel */
              <section
                aria-label="Development Replay Mode Guided Tour"
                className="max-w-3xl space-y-5"
              >
                <div className="rounded-2xl border border-[#E5DEEE] bg-white p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <h1 className="text-base sm:text-lg font-bold text-[#1E1626]">
                        Development Replay Mode — Guided Tour
                      </h1>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl">
                        Mengaktifkan siklus pengujian Guided Tour mulai dari Step 1 untuk keempat
                        workspace tanpa menghapus atau menimpa status onboarding normal pengguna di
                        database.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void refreshReplayOverview()}
                      disabled={replayLoading}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${replayLoading ? 'animate-spin' : ''}`} />
                      <span>Muat Ulang</span>
                    </button>
                  </div>

                  {replayError && (
                    <div
                      role="alert"
                      className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 flex items-start gap-2"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{replayError}</span>
                    </div>
                  )}

                  {replaySuccessMsg && (
                    <div
                      role="status"
                      className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900 flex items-start gap-2"
                    >
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                      <span>{replaySuccessMsg}</span>
                    </div>
                  )}

                  <div className="rounded-xl border border-[#ECE8F2] bg-[#FAF9FC] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-slate-600 space-y-0.5">
                      <div>
                        Status Siklus Replay:{' '}
                        <strong className="text-slate-900">
                          {replayOverview?.active ? 'Aktif' : 'Belum Diaktifkan'}
                        </strong>
                      </div>
                      {replayOverview?.replay_cycle_id && (
                        <div className="font-mono text-[11px] text-slate-500">
                          Cycle: {replayOverview.replay_cycle_id} · Reset ke-
                          {replayOverview.reset_count}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      data-dev-guided-tour-reset="true"
                      disabled={replayResetting}
                      onClick={() => void handleTriggerResetAllWorkspaces()}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#4B1C75] text-white text-xs sm:text-sm font-semibold hover:bg-[#3D155F] disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>
                        {replayResetting ? 'Menjalankan Reset...' : GUIDED_TOUR_RESET_COMMAND}
                      </span>
                    </button>
                  </div>

                  {/* Per-Workspace Development Replay Status Table */}
                  <div className="divide-y divide-[#ECE8F2] rounded-xl border border-[#E5DEEE] bg-white overflow-hidden">
                    {VALID_GUIDED_TOUR_WORKSPACES.map((wsId) => {
                      const entry = replayOverview?.workspaces?.[wsId];
                      const statusLabel = replayOverview?.active
                        ? entry?.status || 'Not Started'
                        : 'Mengikuti Status Normal';
                      return (
                        <div
                          key={wsId}
                          data-dev-replay-workspace={wsId}
                          className="px-4 py-3 flex items-center justify-between gap-4 text-sm"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-[#1E1626]">
                              {WORKSPACE_LABELS[wsId]}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono">{wsId}</div>
                          </div>
                          <span className="text-xs font-semibold text-slate-700 shrink-0 tabular-nums">
                            {statusLabel}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <p className="text-xs text-slate-500 leading-relaxed">
                    Setelah menjalankan reset, klik <strong>Halaman Utama</strong> di kanan atas
                    (tanpa muat ulang penuh agar sesi Developer di memori tetap aktif), lalu buka
                    workspace yang ingin diuji. Status <strong>Skipped</strong> atau{' '}
                    <strong>Completed</strong> selama pengujian hanya dicatat pada siklus replay ini
                    dan tidak mengubah status normal pengguna.
                  </p>
                </div>
              </section>
            )}
          </div>
        ) : authStatus?.mode === 'unconfigured' ? (
          /* One-Time First-Run Atomic Developer Claim */
          <div className="max-w-md mx-auto mt-8 rounded-2xl border border-[#E6DFEE] bg-white p-6 sm:p-7 space-y-5 shadow-xs">
            <div className="space-y-1.5">
              <div className="w-10 h-10 rounded-xl bg-[#F3ECF9] text-[#4B1C75] flex items-center justify-center">
                <KeyRound className="w-5 h-5" />
              </div>
              <h1 className="text-lg font-bold text-[#1E1626]">
                Aktivasi Awal Developer Console
              </h1>
              <p className="text-xs text-slate-600 leading-relaxed">
                Belum ada passcode Developer yang terdaftar di server. Tetapkan passcode Developer
                satu kali untuk mengunci akses manajemen FAQ dan Development Replay Mode Guided Tour
                hanya bagi Developer.
              </p>
            </div>

            {authError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            <form onSubmit={handleSetupSubmit} className="space-y-3.5 text-xs sm:text-sm">
              <div className="space-y-1">
                <label className="font-semibold text-slate-800 block">Nama Developer</label>
                <input
                  type="text"
                  required
                  value={developerName}
                  onChange={(e) => setDeveloperName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#4B1C75]"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-800 block">
                  Passcode Developer (minimal 10 karakter)
                </label>
                <input
                  type="password"
                  required
                  minLength={10}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  autoComplete="new-password"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#4B1C75]"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-800 block">Konfirmasi Passcode</label>
                <input
                  type="password"
                  required
                  minLength={10}
                  value={confirmPasscode}
                  onChange={(e) => setConfirmPasscode(e.target.value)}
                  autoComplete="new-password"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#4B1C75]"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-lg bg-[#4B1C75] text-white text-sm font-semibold hover:bg-[#3A145D] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {submitting ? 'Mengaktifkan...' : 'Aktifkan & Masuk sebagai Developer'}
              </button>
            </form>
          </div>
        ) : (
          /* Developer Passcode Sign-In */
          <div className="max-w-md mx-auto mt-8 rounded-2xl border border-[#E6DFEE] bg-white p-6 sm:p-7 space-y-5 shadow-xs">
            <div className="space-y-1.5">
              <div className="w-10 h-10 rounded-xl bg-[#F3ECF9] text-[#4B1C75] flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </div>
              <h1 className="text-lg font-bold text-[#1E1626]">Masuk Developer Console</h1>
              <p className="text-xs text-slate-600 leading-relaxed">
                Halaman ini khusus untuk Developer AICON 2027. Pengguna Circle, Facilitator,
                Business Unit Committee, maupun Central Committee - HC tidak memiliki akses ke
                manajemen konten FAQ maupun Guided Tour Development Replay Mode.
              </p>
            </div>

            {authError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            <form onSubmit={handleLoginSubmit} className="space-y-3.5 text-xs sm:text-sm">
              <div className="space-y-1">
                <label className="font-semibold text-slate-800 block">
                  Identitas Developer
                </label>
                <input
                  type="text"
                  value={developerName}
                  onChange={(e) => setDeveloperName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#4B1C75]"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-slate-800 block">Passcode Developer</label>
                <input
                  type="password"
                  required
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  autoComplete="current-password"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-[#4B1C75]"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-lg bg-[#4B1C75] text-white text-sm font-semibold hover:bg-[#3A145D] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {submitting ? 'Memverifikasi...' : 'Masuk Developer Console'}
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
};
