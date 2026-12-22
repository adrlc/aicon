import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Info,
  Loader2,
  Lock,
  Mail,
  ShieldAlert,
  User,
  Users,
  X
} from 'lucide-react';
import { AiconLogo } from '../components/AiconLogo';
import { CircleUser } from '../types/circle';
import {
  MOCK_COMMITTEE_HC_USER,
  MOCK_COMMITTEE_JOKO_USER
} from '../data/mockCommitteeSsfCircles';
import {
  gasGetReviewerCircles,
  gasLogin,
  isGasBackendConfigured
} from '../services/gasApi';
import { circleService } from '../services/circleService';
import { UbeLoadingState } from '../components/common/UbeLoadingState';
import {
  AICON_PROGRAMS,
  getLoginRoleOption,
  getRoleOptionsForProgram,
  validateProgramRoleAvailability,
  verifyAuthenticatedUserMatchesLoginSelection,
  type DevPreviewCommitteeType,
  type LoginRoleOptionId,
  type ProgramId
} from '../services/authProgramRolePolicy';
import { resolvePicUnit } from '../utils/committeeUnits';

interface LoginPageProps {
  program: ProgramId;
  onChangeProgram?: (program: ProgramId) => void;
  onBackToWebsite?: () => void;
  onOpenGuide: () => void;
  onOpenRegistrationModal: () => void;
  onNavigateToRegister?: () => void;
  onNavigateToQcpRegister?: () => void;
  onOpenCircleWorkspace?: () => void;
  onLoginSuccess?: (user: CircleUser) => void;
  showDevPreview?: boolean;
  onPreviewCommittee?: (type: DevPreviewCommitteeType) => void;
}

const PROGRAM_OPTIONS: ProgramId[] = ['qcc', 'qcp'];

export const LoginPage: React.FC<LoginPageProps> = ({
  program,
  onChangeProgram,
  onOpenGuide,
  onOpenRegistrationModal,
  onOpenCircleWorkspace,
  onLoginSuccess,
  showDevPreview = false,
  onPreviewCommittee
}) => {
  const [selectedProgram, setSelectedProgram] = useState<ProgramId>(program);
  const activeProgram: ProgramId = selectedProgram === 'qcp' ? 'qcp' : 'qcc';
  const activeProgramMeta = AICON_PROGRAMS[activeProgram] || AICON_PROGRAMS.qcc;
  const programRoleOptions = getRoleOptionsForProgram(activeProgram);

  // Role selection: explicitly chosen by user (no auto-assigned default)
  const [selectedRole, setSelectedRole] = useState<LoginRoleOptionId | ''>('');
  const [roleDropdownOpen, setRoleDropdownOpen] = useState(false);
  const roleDropdownRef = useRef<HTMLDivElement>(null);

  // Credentials
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Notice & submission states
  const [prototypeNotice, setPrototypeNotice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Forgot password modal state
  const [forgotModalOpen, setForgotModalOpen] = useState(false);
  const [recoveryIdentifier, setRecoveryIdentifier] = useState('');
  const [recoveryFeedback, setRecoveryFeedback] = useState<string | null>(null);

  // Discrete floating Committee Development Preview drawer (dev/staging only)
  const [devPreviewOpen, setDevPreviewOpen] = useState(false);
  const devPreviewRef = useRef<HTMLDivElement>(null);

  // Sync local selection if parent route program changes (e.g., via URL navigation)
  useEffect(() => {
    const normalized: ProgramId = program === 'qcp' ? 'qcp' : 'qcc';
    setSelectedProgram(normalized);
    if (!AICON_PROGRAMS[normalized].isAvailable) {
      setSelectedRole('');
    }
    setPrototypeNotice(null);
    setRoleDropdownOpen(false);
  }, [program]);

  const handleSelectProgram = (nextProgram: ProgramId) => {
    if (nextProgram === activeProgram) return;
    setSelectedProgram(nextProgram);
    setSelectedRole('');
    setPrototypeNotice(null);
    setRoleDropdownOpen(false);
    onChangeProgram?.(nextProgram);
  };

  // Close role dropdown on outside click or Escape key
  useEffect(() => {
    if (!roleDropdownOpen) return;

    const handleOutsideClick = (event: MouseEvent) => {
      if (roleDropdownRef.current && !roleDropdownRef.current.contains(event.target as Node)) {
        setRoleDropdownOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setRoleDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [roleDropdownOpen]);

  // Close discrete Dev Preview popover on outside click or Escape key
  useEffect(() => {
    if (!devPreviewOpen) return;

    const handleOutsideClick = (event: MouseEvent) => {
      if (devPreviewRef.current && !devPreviewRef.current.contains(event.target as Node)) {
        setDevPreviewOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDevPreviewOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [devPreviewOpen]);

  const selectedRoleOption = getLoginRoleOption(selectedRole);

  const isFormComplete =
    selectedRole !== '' && username.trim().length > 0 && password.length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // 1. Validate Program × Role operational availability (strictly prevents QCP from auto-routing to QCC)
    const availability = validateProgramRoleAvailability(activeProgram, selectedRole);
    if (!availability.ok || !selectedRole || !selectedRoleOption) {
      setPrototypeNotice(
        availability.error || 'Kombinasi program dan role tidak tersedia saat ini.'
      );
      return;
    }

    if (!username.trim() || !password) {
      setPrototypeNotice('Silakan lengkapi Username atau NIP dan Password Anda.');
      return;
    }

    // 2. Authenticate against existing Google Sheets + Apps Script backend when configured
    if (isGasBackendConfigured()) {
      setIsSubmitting(true);
      setPrototypeNotice(null);

      try {
        const res = await gasLogin({
          username: username.trim(),
          password,
          role: selectedRoleOption.internalRole,
          program: activeProgramMeta.code,
          committeeScope: selectedRoleOption.committeeScope
        });

        if (!res.ok || !res.data?.user) {
          setPrototypeNotice(
            res.error ||
              'Login gagal. Periksa kembali username/NIP, password, dan kesesuaian role akun Anda.'
          );
          return;
        }

        const authenticatedUser = res.data.user;
        let serverAssignedPicUnit: string | null | undefined = authenticatedUser.picUnit;

        // Defense-in-depth for already-deployed GAS instances that do not yet return picUnit on auth.login:
        // verify authoritative Committee unit assignment via reviewer.getCircles before granting workspace entry.
        if (
          authenticatedUser.role === 'COMMITTEE' &&
          serverAssignedPicUnit === undefined
        ) {
          const explicitLocalUnit = resolvePicUnit(
            authenticatedUser.lokasi,
            authenticatedUser.circleId || authenticatedUser.participationId
          );
          if (explicitLocalUnit) {
            serverAssignedPicUnit = explicitLocalUnit;
          } else {
            const scopeRes = await gasGetReviewerCircles({
              employeeId: authenticatedUser.leaderEmployeeId || authenticatedUser.username,
              role: 'COMMITTEE'
            });
            if (scopeRes.ok && scopeRes.data) {
              serverAssignedPicUnit = scopeRes.data.assignedPicUnit || 'ALL';
            }
          }
        }

        const verification = verifyAuthenticatedUserMatchesLoginSelection({
          program: activeProgram,
          selectedRoleId: selectedRole,
          authenticatedUser,
          serverAssignedPicUnit
        });

        if (!verification.ok || !verification.normalizedUser) {
          setPrototypeNotice(
            verification.error ||
              'Akses ditolak: Akun Anda tidak memiliki otorisasi untuk kombinasi program dan role yang dipilih.'
          );
          return;
        }

        if (onLoginSuccess) {
          onLoginSuccess(verification.normalizedUser);
          return;
        }
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // 3. Offline / local prototype fallback (strictly QCC only & enforces role/scope separation)
    if (activeProgram !== 'qcc') {
      setPrototypeNotice(
        'Akses ditolak: Workspace untuk program QCP – Quality Control Project belum tersedia.'
      );
      return;
    }

    if (selectedRole === 'circle') {
      setPrototypeNotice(null);
      onOpenCircleWorkspace?.();
      return;
    }

    const uLower = username.trim().toLowerCase();

    if (selectedRole === 'business_unit_committee') {
      if (uLower === 'joko' || uLower === 'com_ssf_spin_on' || uLower === 'ssf') {
        const verification = verifyAuthenticatedUserMatchesLoginSelection({
          program: activeProgram,
          selectedRoleId: selectedRole,
          authenticatedUser: MOCK_COMMITTEE_JOKO_USER
        });
        if (verification.ok && verification.normalizedUser) {
          setPrototypeNotice(null);
          onLoginSuccess?.(verification.normalizedUser);
          return;
        }
      }
      if (
        uLower === 'hc' ||
        uLower === 'com_hc' ||
        uLower === 'committee_hc' ||
        uLower === 'pusat' ||
        uLower === 'all'
      ) {
        setPrototypeNotice(
          'Akses ditolak: Akun Anda terdaftar sebagai Central Committee - Human Capital, bukan Business Unit Committee.'
        );
        return;
      }
    }

    if (selectedRole === 'central_committee_hc') {
      if (
        uLower === 'hc' ||
        uLower === 'com_hc' ||
        uLower === 'committee_hc' ||
        uLower === 'pusat' ||
        uLower === 'all'
      ) {
        const verification = verifyAuthenticatedUserMatchesLoginSelection({
          program: activeProgram,
          selectedRoleId: selectedRole,
          authenticatedUser: MOCK_COMMITTEE_HC_USER
        });
        if (verification.ok && verification.normalizedUser) {
          setPrototypeNotice(null);
          onLoginSuccess?.(verification.normalizedUser);
          return;
        }
      }
      if (uLower === 'joko' || uLower === 'com_ssf_spin_on' || uLower === 'ssf') {
        setPrototypeNotice(
          'Akses ditolak: Akun Anda terdaftar sebagai Business Unit Committee (SSF SPIN ON), bukan Central Committee - Human Capital.'
        );
        return;
      }
    }

    setPrototypeNotice(
      `Hubungkan Google Sheets Backend terlebih dahulu untuk autentikasi "${selectedRoleOption.label}" pada ${activeProgramMeta.code}.`
    );
  };

  const handleRequestPasswordRecovery = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = recoveryIdentifier.trim();
    if (!trimmed) return;
    const res = circleService.requestPasswordResetLink(trimmed);
    setRecoveryFeedback(res.message);
  };

  return (
    <div className="relative min-h-screen flex flex-col bg-[#F8F5FD] text-[#241B2B] overflow-x-hidden">
      {/* Subtle AICON Geometric Background Accents (Top-Right & Bottom-Left) */}
      <div
        className="pointer-events-none select-none absolute inset-0 overflow-hidden"
        aria-hidden="true"
      >
        {/* Top-right slanted parallel bars */}
        <svg
          className="absolute top-0 right-0 w-[160px] sm:w-[220px] lg:w-[280px] h-auto text-[#EAE0F6]"
          viewBox="0 0 280 260"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <g transform="skewX(-24)">
            <rect
              x="185"
              y="-36"
              width="62"
              height="245"
              rx="18"
              fill="currentColor"
              fillOpacity="0.68"
            />
            <rect
              x="265"
              y="-36"
              width="46"
              height="210"
              rx="16"
              fill="currentColor"
              fillOpacity="0.45"
            />
          </g>
        </svg>

        {/* Bottom-left slanted parallel bars */}
        <svg
          className="absolute bottom-0 left-0 w-[150px] sm:w-[210px] lg:w-[260px] h-auto text-[#EAE0F6]"
          viewBox="0 0 260 230"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <g transform="skewX(-24)">
            <rect
              x="104"
              y="32"
              width="62"
              height="245"
              rx="18"
              fill="currentColor"
              fillOpacity="0.68"
            />
            <rect
              x="44"
              y="92"
              width="44"
              height="195"
              rx="16"
              fill="currentColor"
              fillOpacity="0.45"
            />
          </g>
        </svg>
      </div>

      {/* Main Single-Viewport Split-Screen Layout: Hero + Branding (Left) & Integrated Login Card (Right) */}
      <main
        id="top"
        className="relative z-10 flex-1 flex items-center justify-center px-5 sm:px-8 lg:px-10 py-6 sm:py-8 lg:py-6"
      >
        <div className="mx-auto w-full max-w-[1120px]">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-8 lg:gap-12 xl:gap-14">
            {/* LEFT COLUMN: Integrated Brand Identity + Hero Section */}
            <section className="lg:col-span-6 text-left">
              {/* Integrated AICON 2027 Brand Identity (No Separate Header Bar) */}
              <div
                className="inline-flex items-center gap-2.5 sm:gap-3"
                aria-label="AICON 2027 — ADR Innovation Convention"
              >
                <AiconLogo variant="purple" height={22} showYear className="shrink-0" />
                <span className="h-5 w-px bg-[#D8C9E6] shrink-0" aria-hidden="true" />
                <span className="text-xs sm:text-sm font-semibold text-[#241B2B] tracking-[-0.01em] whitespace-nowrap">
                  ADR Innovation Convention
                </span>
              </div>

              <h1 className="mt-5 sm:mt-6 font-heading text-[34px] sm:text-[44px] lg:text-[48px] xl:text-[52px] font-bold tracking-[-0.03em] leading-[1.12] text-[#221A2C]">
                Wujudkan Inovasi
                <br />
                Terbaik Tim Anda
              </h1>

              <p className="mt-4 sm:mt-5 max-w-[460px] text-[15px] sm:text-[16px] lg:text-[17px] leading-[1.6] text-[#3F3749] font-normal">
                Setiap proses memiliki peluang untuk menjadi lebih baik. Temukan
                improvement yang sesuai dengan tantangan di lingkungan kerja Anda.
              </p>

              <div className="mt-6 sm:mt-7">
                <button
                  type="button"
                  onClick={onOpenGuide}
                  className="group inline-flex min-h-[48px] sm:min-h-[52px] items-center justify-center gap-2.5 rounded-2xl bg-[#4B1C75] hover:bg-[#3D155F] active:bg-[#32114E] px-6 sm:px-7 text-[15px] font-semibold text-white shadow-[0_10px_24px_-10px_rgba(75,28,117,0.45)] transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3FC7] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F8F5FD] cursor-pointer"
                >
                  <BookOpen className="h-4 w-4 sm:h-5 sm:w-5 shrink-0" aria-hidden="true" />
                  <span>Panduan AICON</span>
                  <ArrowRight
                    className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </button>
              </div>
            </section>

            {/* RIGHT COLUMN: Single Integrated Login Card (Optimized Height for Single-Viewport Desktop Fit) */}
            <section
              aria-label="Form Login AICON 2027"
              className="lg:col-span-6 flex justify-center lg:justify-end"
            >
              <div className="w-full max-w-[456px] rounded-[24px] border border-[#EAE2F2] bg-white px-6 py-5 sm:px-7 sm:py-6 shadow-[0_20px_50px_-20px_rgba(75,28,117,0.16)]">
                {/* Segmented Program Control (QCC | QCP) */}
                <div
                  role="tablist"
                  aria-label="Pilih Program"
                  className="grid grid-cols-2 rounded-full bg-[#EFE7FA] p-1"
                >
                  {PROGRAM_OPTIONS.map((programKey) => {
                    const meta = AICON_PROGRAMS[programKey];
                    const isSelected = activeProgram === programKey;
                    return (
                      <button
                        key={programKey}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => handleSelectProgram(programKey)}
                        className={`flex items-center justify-center rounded-full py-2 px-4 text-sm sm:text-[15px] font-bold tracking-tight transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3FC7]/40 cursor-pointer ${
                          isSelected
                            ? 'bg-[#4B1C75] text-white shadow-[0_4px_12px_-3px_rgba(75,28,117,0.45)]'
                            : 'bg-transparent text-[#4B1C75] hover:text-[#32114E]'
                        }`}
                      >
                        {meta.code}
                      </button>
                    );
                  })}
                </div>

                {/* QCP Operational Status Notice (Preserves Coming Soon Protection) */}
                {!activeProgramMeta.isAvailable && (
                  <div
                    role="status"
                    className="mt-3 flex items-start gap-2 rounded-xl border border-[#FDE68A] bg-[#FEF9E7] px-3 py-2 text-xs text-[#78350F]"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 text-[#D97706] mt-0.5" />
                    <p className="leading-snug">
                      Program <strong>QCP – Quality Control Project</strong> saat ini masih
                      berstatus <strong>Coming Soon</strong> dan belum dibuka untuk akses Workspace.
                    </p>
                  </div>
                )}

                {/* Inline Feedback / Error Alert */}
                {prototypeNotice && (
                  <div
                    role="alert"
                    className="mt-3 flex items-start gap-2 rounded-xl border border-[#DDC9EB] bg-[#F1EAF8] px-3 py-2 text-xs text-[#4B1C75]"
                  >
                    <Info className="h-4 w-4 shrink-0 text-[#4B1C75] mt-0.5" />
                    <div className="flex-1 leading-snug">{prototypeNotice}</div>
                    <button
                      type="button"
                      onClick={() => setPrototypeNotice(null)}
                      className="text-[#4B1C75] hover:text-[#32114E] p-0.5 shrink-0 cursor-pointer"
                      aria-label="Tutup pesan"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {/* Login Form */}
                <form onSubmit={handleSubmit} className="mt-4 space-y-3" noValidate>
                  {/* Role Selection Dropdown */}
                  <div ref={roleDropdownRef} className="relative">
                    <label
                      htmlFor="login-role-trigger"
                      className="mb-1.5 flex items-center gap-2 text-[13px] font-semibold text-[#1E1626]"
                    >
                      <Users className="h-4 w-4 text-[#4B1C75] shrink-0" />
                      <span>Role</span>
                    </label>

                    <button
                      id="login-role-trigger"
                      type="button"
                      aria-haspopup="listbox"
                      aria-expanded={roleDropdownOpen}
                      onClick={() => setRoleDropdownOpen((prev) => !prev)}
                      className={`flex h-10 w-full items-center justify-between gap-2.5 rounded-full border bg-white px-4 text-sm transition-colors focus:outline-none cursor-pointer ${
                        roleDropdownOpen
                          ? 'border-[#4B1C75] ring-2 ring-[#DDC9EB]/40'
                          : 'border-[#DFD6E9] hover:border-[#C5A4DD]'
                      }`}
                    >
                      <span
                        className={`truncate ${
                          selectedRoleOption
                            ? 'font-semibold text-[#241B2B]'
                            : 'font-normal text-[#756B7D]'
                        }`}
                      >
                        {selectedRoleOption ? selectedRoleOption.label : 'Pilih role Anda'}
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-[#4B1C75] transition-transform duration-150 ${
                          roleDropdownOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {roleDropdownOpen && (
                      <div
                        role="listbox"
                        aria-label="Pilih Role"
                        className="absolute left-0 right-0 z-30 mt-1.5 rounded-2xl border border-[#E8E1EF] bg-white p-1.5 shadow-[0_14px_34px_-10px_rgba(33,19,51,0.18)] space-y-0.5 max-h-56 overflow-y-auto"
                      >
                        {programRoleOptions.map((role) => {
                          const isSelected = selectedRole === role.id;
                          const isDisabled = !role.isAvailableForProgram;
                          return (
                            <button
                              key={role.id}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              aria-disabled={isDisabled}
                              onClick={() => {
                                if (isDisabled) {
                                  setPrototypeNotice(
                                    role.unavailableReason ||
                                      'Role ini belum tersedia untuk program yang dipilih.'
                                  );
                                  setRoleDropdownOpen(false);
                                  return;
                                }
                                setSelectedRole(role.id);
                                setRoleDropdownOpen(false);
                                setPrototypeNotice(null);
                              }}
                              className={`flex w-full items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-left text-sm transition-colors ${
                                isDisabled
                                  ? 'text-[#9B92A3] bg-[#FAF8FC] cursor-not-allowed'
                                  : isSelected
                                    ? 'bg-[#F1EAF8] font-semibold text-[#4B1C75] cursor-pointer'
                                    : 'font-medium text-[#241B2B] hover:bg-[#F8F5FC] cursor-pointer'
                              }`}
                            >
                              <span className="truncate">{role.label}</span>
                              {isDisabled ? (
                                <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-[#9A6B16] bg-[#FEF5E7] border border-[#FDE68A] rounded-md px-1.5 py-0.5">
                                  Coming Soon
                                </span>
                              ) : (
                                isSelected && (
                                  <Check className="h-4 w-4 shrink-0 text-[#4B1C75]" />
                                )
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Username atau NIP */}
                  <div>
                    <label
                      htmlFor="login-username"
                      className="mb-1.5 flex items-center gap-2 text-[13px] font-semibold text-[#1E1626]"
                    >
                      <User className="h-4 w-4 text-[#4B1C75] shrink-0" />
                      <span>Username atau NIP</span>
                    </label>
                    <input
                      id="login-username"
                      type="text"
                      autoComplete="username"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Masukkan username atau NIP"
                      className="h-10 w-full rounded-full border border-[#E5DDF0] bg-[#F3F0F8] px-4 text-sm text-[#241B2B] placeholder-[#756B7D] transition-colors focus:border-[#8B3FC7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B3FC7]/15"
                    />
                  </div>

                  {/* Password + Lupa Password? */}
                  <div>
                    <label
                      htmlFor="login-password"
                      className="mb-1.5 flex items-center gap-2 text-[13px] font-semibold text-[#1E1626]"
                    >
                      <Lock className="h-4 w-4 text-[#4B1C75] shrink-0" />
                      <span>Password</span>
                    </label>
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Masukkan password"
                        className="h-10 w-full rounded-full border border-[#E5DDF0] bg-[#F3F0F8] pl-4 pr-11 text-sm text-[#241B2B] placeholder-[#756B7D] transition-colors focus:border-[#8B3FC7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B3FC7]/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute inset-y-0 right-0 flex items-center px-3.5 text-[#756B7D] hover:text-[#32114E] transition-colors focus:outline-none cursor-pointer"
                        aria-label={
                          showPassword ? 'Sembunyikan password' : 'Tampilkan password'
                        }
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>

                    <div className="mt-1.5 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setRecoveryIdentifier(username.trim());
                          setRecoveryFeedback(null);
                          setForgotModalOpen(true);
                        }}
                        className="text-xs font-semibold text-[#4B1C75] hover:text-[#32114E] underline underline-offset-2 transition-colors cursor-pointer"
                      >
                        Lupa Password?
                      </button>
                    </div>
                  </div>

                  {/* Sign In Button */}
                  <div className="pt-1">
                    <button
                      type="submit"
                      disabled={isSubmitting || !isFormComplete}
                      className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#4B1C75] hover:bg-[#3D155F] active:bg-[#32114E] px-6 text-[15px] font-semibold text-white shadow-[0_8px_20px_-8px_rgba(75,28,117,0.45)] transition-colors disabled:bg-[#CBBBD9] disabled:text-white/95 disabled:shadow-none disabled:cursor-not-allowed cursor-pointer"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Memverifikasi...</span>
                        </>
                      ) : (
                        <>
                          <span>Sign In</span>
                          <ArrowRight className="h-4 w-4" />
                        </>
                      )}
                    </button>
                  </div>
                </form>

                {/* Registration Link (Opens Unified QCC/QCP Registration Modal) */}
                <div className="mt-4 pt-4 border-t border-[#E8E1EF] text-center">
                  <p className="text-xs text-[#5B5266]">Belum memiliki tim?</p>
                  <button
                    type="button"
                    onClick={onOpenRegistrationModal}
                    className="mt-0.5 inline-flex items-center justify-center text-sm font-bold text-[#4B1C75] hover:text-[#32114E] underline underline-offset-4 transition-colors cursor-pointer"
                  >
                    Daftarkan Tim Anda di sini.
                  </button>
                </div>

                {/* Quick Access Buttons: Committee Unit & Committee HC */}
                <div className="mt-4 pt-3.5 border-t border-[#E8E1EF]">
                  <div className="mb-2 text-center text-[11px] font-semibold uppercase tracking-[0.06em] text-[#756B7D]">
                    Akses Cepat Komite
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPrototypeNotice(null);
                        onLoginSuccess?.(MOCK_COMMITTEE_JOKO_USER);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DDC9EB] bg-[#F8F5FD] hover:bg-[#F1EAF8] hover:border-[#C5A4DD] px-3 py-2 text-xs font-bold text-[#4B1C75] transition-colors cursor-pointer"
                    >
                      <Users className="h-3.5 w-3.5 shrink-0 text-[#8B3FC7]" />
                      <span>Committee Unit (Joko)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPrototypeNotice(null);
                        onLoginSuccess?.(MOCK_COMMITTEE_HC_USER);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#4B1C75] bg-[#4B1C75] hover:bg-[#3D155F] px-3 py-2 text-xs font-bold text-white transition-colors cursor-pointer"
                    >
                      <Users className="h-3.5 w-3.5 shrink-0" />
                      <span>Committee HC (Pusat)</span>
                    </button>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      </main>

      {/* Separate Discrete Committee Development Preview Popover (Development/Staging Only — Hidden in Production) */}
      {showDevPreview && onPreviewCommittee && (
        <div ref={devPreviewRef} className="fixed bottom-4 right-4 z-30">
          {devPreviewOpen && (
            <div
              role="dialog"
              aria-label="Committee Development Preview"
              className="mb-2.5 w-[296px] rounded-2xl border border-[#DDC9EB] bg-white p-3.5 shadow-[0_18px_40px_-14px_rgba(36,27,43,0.28)]"
            >
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#E8E1EF]">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#4B1C75]">
                    Development Preview
                  </div>
                  <div className="text-[11px] text-[#756B7D]">
                    Under Development · Data Simulasi
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDevPreviewOpen(false)}
                  className="rounded-lg p-1 text-[#756B7D] hover:bg-[#F8F5FC] hover:text-[#4B1C75] cursor-pointer"
                  aria-label="Tutup panel Development Preview"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-2.5 space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setDevPreviewOpen(false);
                    onPreviewCommittee('UNIT');
                  }}
                  className="flex w-full items-center gap-2 rounded-xl border border-[#E8E1EF] bg-[#FAF8FC] hover:border-[#C5A4DD] hover:bg-[#F1EAF8] px-3 py-2 text-left text-xs font-semibold text-[#4B1C75] transition-colors cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5 shrink-0 text-[#8B3FC7]" />
                  <span>Preview Business Unit Committee</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDevPreviewOpen(false);
                    onPreviewCommittee('HC');
                  }}
                  className="flex w-full items-center gap-2 rounded-xl border border-[#E8E1EF] bg-[#FAF8FC] hover:border-[#C5A4DD] hover:bg-[#F1EAF8] px-3 py-2 text-left text-xs font-semibold text-[#4B1C75] transition-colors cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5 shrink-0 text-[#8B3FC7]" />
                  <span>Preview Central Committee - Human Capital</span>
                </button>
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setDevPreviewOpen((prev) => !prev)}
              aria-expanded={devPreviewOpen}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DDC9EB] bg-white/95 hover:bg-[#F1EAF8] px-3 py-1.5 text-[11px] font-semibold text-[#4B1C75] shadow-sm transition-colors cursor-pointer"
            >
              <ShieldAlert className="h-3.5 w-3.5 text-[#8B3FC7]" aria-hidden="true" />
              <span>Dev Preview</span>
            </button>
          </div>
        </div>
      )}

      {/* Forgot Password Modal */}
      {forgotModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="forgot-password-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#241B2B]/55 p-4"
          onClick={() => setForgotModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#E8E1EF] bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="forgot-password-title" className="text-base font-bold text-[#241B2B]">
                  Pemulihan Password
                </h2>
                <p className="mt-1 text-xs text-[#756B7D] leading-relaxed">
                  Masukkan username, NIP, atau email terdaftar Anda untuk menerima instruksi reset
                  password.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setForgotModalOpen(false)}
                className="rounded-lg p-1.5 text-[#756B7D] hover:bg-[#F8F5FC] hover:text-[#32114E] transition-colors cursor-pointer"
                aria-label="Tutup dialog pemulihan password"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleRequestPasswordRecovery} className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="recovery-identifier"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#241B2B]"
                >
                  <Mail className="h-3.5 w-3.5 text-[#4B1C75]" />
                  <span>Username, NIP, atau Email</span>
                </label>
                <input
                  id="recovery-identifier"
                  type="text"
                  required
                  value={recoveryIdentifier}
                  onChange={(e) => setRecoveryIdentifier(e.target.value)}
                  placeholder="Contoh: qcc_hpk atau email@adr-group.com"
                  className="h-11 w-full rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] px-3.5 text-sm text-[#241B2B] placeholder-[#756B7D] focus:border-[#8B3FC7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B3FC7]/15"
                />
              </div>

              {recoveryFeedback && (
                <div className="rounded-xl border border-[#C7EED8] bg-[#EEFBF3] px-3.5 py-2.5 text-xs text-[#15803D] leading-relaxed">
                  {recoveryFeedback}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setForgotModalOpen(false)}
                  className="rounded-full border border-[#E8E1EF] bg-white hover:bg-[#F8F5FC] px-4 py-2 text-xs font-semibold text-[#4B1C75] transition-colors cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={!recoveryIdentifier.trim()}
                  className="rounded-full bg-[#4B1C75] hover:bg-[#3D155F] px-4 py-2 text-xs font-semibold text-white transition-colors disabled:bg-[#E8E1EF] disabled:cursor-not-allowed cursor-pointer"
                >
                  Kirim Instruksi Reset
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isSubmitting && (
        <UbeLoadingState
          variant="overlay"
          title="Memverifikasi Akun..."
          subtitle="Menghubungkan ke sistem autentikasi AICON 2027"
        />
      )}
    </div>
  );
};

export default LoginPage;
