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
  MessageSquare,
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
  gasConfirmPasswordResetOtp,
  gasGetReviewerCircles,
  gasLogin,
  gasRequestPasswordResetOtp,
  isGasBackendConfigured
} from '../services/gasApi';
import { buildWaMeUrl } from '../components/committee/circleHealthUtils';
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
  const [selectedProgram, setSelectedProgram] = useState<ProgramId>(
    AICON_PROGRAMS[program]?.isAvailable ? program : 'qcc'
  );
  const activeProgram: ProgramId =
    selectedProgram === 'qcp' && AICON_PROGRAMS.qcp.isAvailable ? 'qcp' : 'qcc';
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

  // Forgot password modal state (Auto-OTP WhatsApp via Fonnte + Fallback WA Admin HC)
  const [forgotModalOpen, setForgotModalOpen] = useState(false);
  const [recoveryStep, setRecoveryStep] = useState<'request' | 'verify' | 'done'>('request');
  const [recoveryRole, setRecoveryRole] = useState<'CIRCLE' | 'FACILITATOR' | 'COMMITTEE'>('CIRCLE');
  const [recoveryIdentifier, setRecoveryIdentifier] = useState('');
  const [recoveryPhone, setRecoveryPhone] = useState('');
  const [recoveryMaskedPhone, setRecoveryMaskedPhone] = useState('');
  const [recoveryOtp, setRecoveryOtp] = useState('');
  const [recoveryNewPassword, setRecoveryNewPassword] = useState('');
  const [recoveryConfirmPassword, setRecoveryConfirmPassword] = useState('');
  const [showRecoveryPassword, setShowRecoveryPassword] = useState(false);
  const [recoveryLoading, setRecoveryLoading] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [recoverySuccessMsg, setRecoverySuccessMsg] = useState<string | null>(null);
  const [recoveryCooldownSec, setRecoveryCooldownSec] = useState(0);

  useEffect(() => {
    if (recoveryCooldownSec <= 0) return;
    const timer = window.setTimeout(() => {
      setRecoveryCooldownSec(prev => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [recoveryCooldownSec]);

  const openForgotPasswordModal = () => {
    const mappedRole: 'CIRCLE' | 'FACILITATOR' | 'COMMITTEE' =
      selectedRoleOption?.internalRole === 'FACILITATOR'
        ? 'FACILITATOR'
        : selectedRoleOption?.internalRole === 'COMMITTEE'
        ? 'COMMITTEE'
        : 'CIRCLE';
    setRecoveryRole(mappedRole);
    setRecoveryIdentifier(username.trim());
    setRecoveryPhone('');
    setRecoveryStep('request');
    setRecoveryMaskedPhone('');
    setRecoveryOtp('');
    setRecoveryNewPassword('');
    setRecoveryConfirmPassword('');
    setShowRecoveryPassword(false);
    setRecoveryError(null);
    setRecoverySuccessMsg(null);
    setForgotModalOpen(true);
  };

  // Discrete floating Committee Development Preview drawer (dev/staging only)
  const [devPreviewOpen, setDevPreviewOpen] = useState(false);
  const devPreviewRef = useRef<HTMLDivElement>(null);

  // Sync local selection if parent route program changes (e.g., via URL navigation)
  useEffect(() => {
    const normalized: ProgramId =
      program === 'qcp' && AICON_PROGRAMS.qcp.isAvailable ? 'qcp' : 'qcc';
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

    // 3. Offline / local prototype fallback (QCC & QCP identical flow, enforces role/scope separation)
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

  const handleRequestPasswordRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = recoveryIdentifier.trim();
    const cleanPhone = recoveryPhone.replace(/\D/g, '').trim();
    if (!trimmed || recoveryLoading) return;
    setRecoveryError(null);
    setRecoverySuccessMsg(null);

    if (cleanPhone.length < 9) {
      setRecoveryError('Masukkan nomor WhatsApp terdaftar Anda (minimal 9 digit, contoh: 0851xxxxxxxx).');
      return;
    }

    if (!isGasBackendConfigured()) {
      setRecoveryError(
        'Backend Google Sheets belum terhubung. Silakan hubungi Admin Komite HC via WhatsApp untuk bantuan reset password.'
      );
      return;
    }

    setRecoveryLoading(true);
    const res = await gasRequestPasswordResetOtp({
      username: trimmed,
      role: recoveryRole,
      phone: recoveryPhone.trim()
    });
    setRecoveryLoading(false);

    if (!res.ok || !res.data) {
      setRecoveryError(
        res.error || 'Gagal mengirim kode OTP WhatsApp. Silakan coba lagi atau hubungi Admin Komite HC.'
      );
      return;
    }

    setRecoveryMaskedPhone(res.data.maskedPhone);
    setRecoveryCooldownSec(60);
    setRecoveryOtp('');
    setRecoveryNewPassword('');
    setRecoveryConfirmPassword('');
    setRecoveryStep('verify');
  };

  const handleResendRecoveryOtp = async () => {
    if (recoveryCooldownSec > 0 || recoveryLoading || !recoveryIdentifier.trim()) return;
    setRecoveryError(null);
    setRecoveryLoading(true);
    const res = await gasRequestPasswordResetOtp({
      username: recoveryIdentifier.trim(),
      role: recoveryRole,
      phone: recoveryPhone.trim()
    });
    setRecoveryLoading(false);
    if (!res.ok || !res.data) {
      setRecoveryError(res.error || 'Gagal mengirim ulang kode OTP.');
      return;
    }
    setRecoveryMaskedPhone(res.data.maskedPhone);
    setRecoveryCooldownSec(60);
  };

  const handleConfirmPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (recoveryLoading) return;
    setRecoveryError(null);

    const cleanOtp = recoveryOtp.replace(/\D/g, '').trim();
    if (cleanOtp.length !== 6) {
      setRecoveryError('Kode OTP harus terdiri dari 6 digit angka.');
      return;
    }
    if (recoveryNewPassword.trim().length < 6) {
      setRecoveryError('Password baru minimal 6 karakter.');
      return;
    }
    if (recoveryNewPassword !== recoveryConfirmPassword) {
      setRecoveryError('Konfirmasi password baru tidak sama.');
      return;
    }

    setRecoveryLoading(true);
    const res = await gasConfirmPasswordResetOtp({
      username: recoveryIdentifier.trim(),
      role: recoveryRole,
      otp: cleanOtp,
      newPassword: recoveryNewPassword.trim()
    });
    setRecoveryLoading(false);

    if (!res.ok || !res.data) {
      setRecoveryError(res.error || 'Gagal memperbarui password. Periksa kembali kode OTP Anda.');
      return;
    }

    setUsername(res.data.username || recoveryIdentifier.trim());
    setPassword('');
    setRecoverySuccessMsg(
      res.data.message || 'Password berhasil diperbarui! Silakan login dengan password baru Anda.'
    );
    setRecoveryStep('done');
  };

  const handleContactHcAdminWa = () => {
    const roleLabel =
      recoveryRole === 'CIRCLE'
        ? 'Circle'
        : recoveryRole === 'FACILITATOR'
        ? 'Facilitator'
        : 'Committee';
    const msg = [
      `*[Permintaan Bantuan Reset Password – AICON 2027]*`,
      ``,
      `Halo Admin Komite HC, mohon bantuan untuk reset password akun saya:`,
      `• Role: *${roleLabel}*`,
      `• Username / NIP: *${recoveryIdentifier.trim() || '-'}*`,
      ``,
      `Terima kasih.`
    ].join('\n');
    window.open(buildWaMeUrl('', msg), '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="relative min-h-[100svh] box-border flex flex-col bg-[linear-gradient(135deg,#FAF8FE_0%,#F6F1FC_52%,#F3ECFA_100%)] text-[#241B2B] overflow-x-hidden">
      {/* Subtle AICON Geometric Background Accents (Top-Right & Bottom-Left) */}
      <div
        className="pointer-events-none select-none absolute inset-0 overflow-hidden"
        aria-hidden="true"
      >
        {/* Top-right slanted parallel pill bars */}
        <svg
          className="absolute top-0 right-0 w-[150px] sm:w-[200px] lg:w-[240px] xl:w-[270px] h-auto text-[#EAE0F6]"
          viewBox="0 0 300 290"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <g transform="skewX(-23)">
            <rect
              x="196"
              y="-56"
              width="58"
              height="290"
              rx="29"
              fill="currentColor"
              fillOpacity="0.68"
            />
            <rect
              x="278"
              y="-48"
              width="44"
              height="228"
              rx="22"
              fill="currentColor"
              fillOpacity="0.48"
            />
          </g>
        </svg>

        {/* Bottom-left slanted parallel pill bars */}
        <svg
          className="absolute bottom-0 left-0 w-[140px] sm:w-[190px] lg:w-[225px] xl:w-[250px] h-auto text-[#EAE0F6]"
          viewBox="0 0 280 260"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <g transform="skewX(-23)">
            <rect
              x="108"
              y="36"
              width="58"
              height="275"
              rx="29"
              fill="currentColor"
              fillOpacity="0.68"
            />
            <rect
              x="42"
              y="98"
              width="44"
              height="215"
              rx="22"
              fill="currentColor"
              fillOpacity="0.48"
            />
          </g>
        </svg>
      </div>

      {/* Main Single-Viewport Two-Column Layout: Branding & Information (Left) + Login Card (Right) */}
      <main
        id="top"
        className="relative z-10 flex-1 box-border flex items-center justify-center px-5 sm:px-8 lg:px-10 xl:px-14 pt-6 pb-16 sm:pt-8 sm:pb-16 lg:py-4 xl:py-6"
      >
        <div className="mx-auto w-full max-w-[1100px] xl:max-w-[1180px]">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-8 lg:gap-10 xl:gap-14">
            {/* LEFT SECTION: Brand Identity, Main Headline, Description & Panduan AICON CTA */}
            <section className="lg:col-span-6 text-left">
              {/* Brand Identity (Single Horizontal Row — Uses Existing AiconLogo Asset) */}
              <div
                className="inline-flex items-center gap-2.5 sm:gap-3"
                aria-label="AICON 2027 — ADR Innovation Convention"
              >
                <AiconLogo variant="purple" height={22} showYear className="shrink-0" />
                <span className="h-4 sm:h-5 w-px bg-[#D8C9E6] shrink-0" aria-hidden="true" />
                <span className="text-[13px] sm:text-[14px] font-semibold text-[#1E1626] tracking-[-0.01em] whitespace-nowrap">
                  ADR Innovation Convention
                </span>
              </div>

              {/* Main Headline (Two Lines, Bold & Dominant) */}
              <h1 className="mt-5 lg:mt-6 font-heading text-[32px] sm:text-[40px] lg:text-[44px] xl:text-[48px] font-bold tracking-[-0.03em] leading-[1.12] text-[#221A2C]">
                Wujudkan Inovasi
                <br />
                Terbaik Tim Anda
              </h1>

              {/* Description (Three Balanced Lines) */}
              <p className="mt-3.5 sm:mt-4 max-w-[445px] xl:max-w-[475px] text-[14px] sm:text-[15px] lg:text-[16px] leading-[1.6] text-[#3F3749] font-normal">
                Setiap proses memiliki peluang untuk menjadi lebih baik. Temukan
                improvement yang sesuai dengan tantangan di lingkungan kerja Anda.
              </p>

              {/* Panduan AICON Button */}
              <div className="mt-6 lg:mt-7">
                <button
                  type="button"
                  onClick={onOpenGuide}
                  className="group inline-flex min-h-[44px] sm:min-h-[46px] lg:min-h-[48px] items-center justify-center gap-2.5 rounded-[16px] bg-[#4B1C75] hover:bg-[#3D155F] active:bg-[#32114E] px-6 lg:px-7 text-[14px] lg:text-[15px] font-semibold text-white shadow-[0_10px_24px_-10px_rgba(75,28,117,0.48)] transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3FC7] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F8F5FD] cursor-pointer whitespace-nowrap"
                >
                  <BookOpen className="h-4 w-4 sm:h-[18px] sm:w-[18px] shrink-0" aria-hidden="true" />
                  <span>Panduan AICON</span>
                  <ArrowRight
                    className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </button>
              </div>
            </section>

            {/* RIGHT SECTION: Login Card */}
            <section
              aria-label="Form Login AICON 2027"
              className="lg:col-span-6 flex justify-center lg:justify-end"
            >
              <div className="w-full max-w-[448px] xl:max-w-[464px] box-border rounded-[24px] border border-[#EFE9F6] bg-white px-6 py-6 sm:px-7 sm:py-7 lg:px-8 lg:py-7 shadow-[0_20px_52px_-20px_rgba(75,28,117,0.14)]">
                {/* Login Title & Subtitle */}
                <div className="text-left">
                  <h2 className="font-heading text-[26px] sm:text-[28px] lg:text-[30px] font-bold tracking-[-0.025em] leading-[1.15] text-[#4B1C75]">
                    Login
                  </h2>
                  <p className="mt-1 text-[14px] lg:text-[15px] font-normal leading-[1.4] text-[#4A4254]">
                    Masuk ke akun AICON 2027 Anda.
                  </p>
                </div>

                {/* Program Selector – Segmented Control (QCC | QCP) */}
                <div
                  role="tablist"
                  aria-label="Pilih Program"
                  className="mt-4 grid h-12 grid-cols-2 rounded-full bg-[#EFE7FA] p-1"
                >
                  {PROGRAM_OPTIONS.map((programKey) => {
                    const meta = AICON_PROGRAMS[programKey];
                    const isLocked = programKey === 'qcp';
                    const isSelected = !isLocked && activeProgram === programKey;
                    return (
                      <button
                        key={programKey}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        disabled={isLocked}
                        aria-disabled={isLocked}
                        title={
                          isLocked
                            ? 'Program QCP sementara dikunci oleh manajemen'
                            : undefined
                        }
                        onClick={() => {
                          if (isLocked) return;
                          handleSelectProgram(programKey);
                        }}
                        className={`flex h-full items-center justify-center gap-1.5 rounded-full px-4 text-[14px] lg:text-[15px] font-semibold tracking-tight transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3FC7]/40 whitespace-nowrap ${
                          isLocked
                            ? 'bg-transparent text-[#756B7D]/70 cursor-not-allowed select-none'
                            : isSelected
                              ? 'bg-[#4B1C75] text-white shadow-[0_4px_12px_-4px_rgba(75,28,117,0.45)] cursor-pointer'
                              : 'bg-transparent text-[#4B1C75] hover:text-[#32114E] cursor-pointer'
                        }`}
                      >
                        {isLocked && <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                        <span>{meta.code}</span>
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
                <form onSubmit={handleSubmit} className="mt-4 space-y-3 xl:space-y-3.5" noValidate>
                  {/* Role Field */}
                  <div ref={roleDropdownRef} className="relative">
                    <label
                      htmlFor="login-role-trigger"
                      className="mb-1.5 flex items-center gap-2 text-[13px] lg:text-[14px] font-semibold leading-[1.3] text-[#1E1626]"
                    >
                      <Users className="h-4 w-4 text-[#241B2B] shrink-0" aria-hidden="true" />
                      <span>Role</span>
                    </label>

                    <button
                      id="login-role-trigger"
                      type="button"
                      aria-haspopup="listbox"
                      aria-expanded={roleDropdownOpen}
                      onClick={() => setRoleDropdownOpen((prev) => !prev)}
                      className={`flex h-[42px] lg:h-[44px] w-full items-center justify-between gap-2.5 rounded-full border bg-white px-4 text-[14px] transition-colors focus:outline-none cursor-pointer ${
                        roleDropdownOpen
                          ? 'border-[#4B1C75] ring-2 ring-[#DDC9EB]/40'
                          : 'border-[#E2DAE9] hover:border-[#C5A4DD]'
                      }`}
                    >
                      <span
                        className={`truncate ${
                          selectedRoleOption
                            ? 'font-semibold text-[#241B2B]'
                            : 'font-normal text-[#6E6578]'
                        }`}
                      >
                        {selectedRoleOption ? selectedRoleOption.label : 'Pilih role Anda'}
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-[#3F3749] transition-transform duration-150 ${
                          roleDropdownOpen ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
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

                  {/* Username atau NIP Field */}
                  <div>
                    <label
                      htmlFor="login-username"
                      className="mb-1.5 flex items-center gap-2 text-[13px] lg:text-[14px] font-semibold leading-[1.3] text-[#1E1626]"
                    >
                      <User className="h-4 w-4 text-[#241B2B] shrink-0" aria-hidden="true" />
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
                      className="h-[42px] lg:h-[44px] w-full rounded-full border border-[#E8E2F0] bg-[#EFEBF5] px-4 text-[14px] text-[#241B2B] placeholder-[#6E6578] transition-colors focus:border-[#8B3FC7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B3FC7]/15"
                    />
                  </div>

                  {/* Password Field + Forgot Password Link */}
                  <div>
                    <label
                      htmlFor="login-password"
                      className="mb-1.5 flex items-center gap-2 text-[13px] lg:text-[14px] font-semibold leading-[1.3] text-[#1E1626]"
                    >
                      <Lock className="h-4 w-4 text-[#241B2B] shrink-0" aria-hidden="true" />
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
                        className="h-[42px] lg:h-[44px] w-full rounded-full border border-[#E8E2F0] bg-[#EFEBF5] pl-4 pr-11 text-[14px] text-[#241B2B] placeholder-[#6E6578] transition-colors focus:border-[#8B3FC7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B3FC7]/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute inset-y-0 right-0 flex items-center px-3.5 text-[#5B5266] hover:text-[#32114E] transition-colors focus:outline-none cursor-pointer"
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
                        onClick={openForgotPasswordModal}
                        className="text-[12.5px] lg:text-[13px] font-semibold leading-[1.3] text-[#4B1C75] hover:text-[#32114E] underline underline-offset-4 transition-colors cursor-pointer"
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
                      className="inline-flex h-[46px] lg:h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#4B1C75] hover:bg-[#3D155F] active:bg-[#32114E] px-6 text-[14px] lg:text-[15px] font-semibold text-white shadow-[0_8px_20px_-8px_rgba(75,28,117,0.45)] transition-colors disabled:bg-[#C6B1D8] disabled:text-white disabled:shadow-none disabled:cursor-not-allowed cursor-pointer"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Memverifikasi...</span>
                        </>
                      ) : (
                        <>
                          <span>Sign In</span>
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </>
                      )}
                    </button>
                  </div>
                </form>

                {/* Registration Section (Opens Unified QCC/QCP Registration Modal) */}
                <div className="mt-4 pt-4 border-t border-[#ECE5F3] text-center">
                  <p className="text-[12.5px] lg:text-[13px] leading-[1.4] text-[#5B5266] font-normal">
                    Belum memiliki tim?
                  </p>
                  <button
                    type="button"
                    onClick={onOpenRegistrationModal}
                    className="mt-0.5 inline-flex items-center justify-center text-[14px] lg:text-[15px] font-bold leading-[1.4] text-[#4B1C75] hover:text-[#32114E] underline underline-offset-4 decoration-[1.5px] transition-colors cursor-pointer"
                  >
                    Daftarkan Tim Anda di sini.
                  </button>
                </div>
              </div>
            </section>
          </div>
        </div>
      </main>

      {/* Separate Discrete Committee Development Preview Popover (Development/Staging Only — Hidden in Production) */}
      {showDevPreview && onPreviewCommittee && (
        <div ref={devPreviewRef} className="fixed bottom-3.5 right-4 sm:bottom-4 sm:right-5 z-30">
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
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E8E1EF] bg-white/95 hover:bg-[#F8F5FC] px-3.5 py-1.5 text-[11px] sm:text-xs font-semibold text-[#4B1C75] shadow-[0_6px_20px_-6px_rgba(36,27,43,0.14)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <ShieldAlert className="h-3.5 w-3.5 text-[#4B1C75]" aria-hidden="true" />
              <span>Dev Preview</span>
            </button>
          </div>
        </div>
      )}

      {/* Forgot Password Modal (Auto-OTP WhatsApp via Fonnte + Fallback WA Admin HC) */}
      {forgotModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="forgot-password-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#241B2B]/55 p-4"
          onClick={() => setForgotModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#E8E1EF] bg-white p-6 shadow-2xl max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="forgot-password-title" className="text-base font-bold text-[#241B2B]">
                  Reset Password via WhatsApp OTP
                </h2>
                <p className="mt-1 text-xs text-[#756B7D] leading-relaxed">
                  {recoveryStep === 'request'
                    ? 'Pilih Role dan masukkan Username / NIP untuk menerima kode OTP 6 digit langsung ke WhatsApp terdaftar.'
                    : recoveryStep === 'verify'
                    ? 'Masukkan kode OTP 6 digit yang dikirim ke WhatsApp dan buat password baru Anda.'
                    : 'Password akun Anda telah berhasil diperbarui.'}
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

            {recoveryStep === 'request' && (
              <form onSubmit={handleRequestPasswordRecovery} className="mt-4 space-y-3.5">
                <div>
                  <label
                    htmlFor="recovery-role"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#241B2B]"
                  >
                    <Users className="h-3.5 w-3.5 text-[#4B1C75]" />
                    <span>Role Akun</span>
                  </label>
                  <select
                    id="recovery-role"
                    value={recoveryRole}
                    onChange={(e) =>
                      setRecoveryRole(e.target.value as 'CIRCLE' | 'FACILITATOR' | 'COMMITTEE')
                    }
                    className="h-11 w-full rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] px-3.5 text-sm font-medium text-[#241B2B] focus:border-[#8B3FC7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B3FC7]/15"
                  >
                    <option value="CIRCLE">Circle</option>
                    <option value="FACILITATOR">Facilitator</option>
                    <option value="COMMITTEE">Committee (Unit Usaha / HC)</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="recovery-identifier"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#241B2B]"
                  >
                    <User className="h-3.5 w-3.5 text-[#4B1C75]" />
                    <span>Username atau NIP</span>
                  </label>
                  <input
                    id="recovery-identifier"
                    type="text"
                    required
                    value={recoveryIdentifier}
                    onChange={(e) => setRecoveryIdentifier(e.target.value)}
                    placeholder={
                      recoveryRole === 'CIRCLE'
                        ? 'Contoh: qcc_hpk'
                        : recoveryRole === 'FACILITATOR'
                        ? 'Contoh: 26010007 (NIP Facilitator)'
                        : 'Contoh: committee_hc'
                    }
                    className="h-11 w-full rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] px-3.5 text-sm text-[#241B2B] placeholder-[#756B7D] focus:border-[#8B3FC7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B3FC7]/15"
                  />
                  <p className="mt-1 text-[11px] text-[#756B7D]">
                    {recoveryRole === 'CIRCLE'
                      ? 'Masukkan nomor WhatsApp Facilitator yang terdaftar saat registrasi Circle.'
                      : 'Masukkan nomor WhatsApp yang terdaftar pada sistem.'}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="recovery-phone"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#241B2B]"
                  >
                    <MessageSquare className="h-3.5 w-3.5 text-[#4B1C75]" />
                    <span>Nomor WhatsApp Terdaftar</span>
                  </label>
                  <input
                    id="recovery-phone"
                    type="tel"
                    inputMode="tel"
                    required
                    value={recoveryPhone}
                    onChange={(e) => setRecoveryPhone(e.target.value)}
                    placeholder="Contoh: 085157521311"
                    className="h-11 w-full rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] px-3.5 text-sm text-[#241B2B] placeholder-[#756B7D] focus:border-[#8B3FC7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B3FC7]/15"
                  />
                  <p className="mt-1 text-[11px] text-[#756B7D]">
                    Sistem akan mencocokkan nomor ini dengan data terdaftar sebelum mengirim OTP 6 digit.
                  </p>
                </div>

                {recoveryError && (
                  <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-xs text-[#BE123C] leading-relaxed space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                      <span>{recoveryError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleContactHcAdminWa}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDC9EB] bg-white hover:bg-[#F8F5FD] px-3 py-1.5 text-[11px] font-bold text-[#4B1C75] transition-colors cursor-pointer"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>Hubungi Admin HC via WhatsApp</span>
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleContactHcAdminWa}
                    className="text-[11px] font-semibold text-[#756B7D] hover:text-[#4B1C75] underline underline-offset-2 cursor-pointer"
                  >
                    Nomor WA belum terdaftar?
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setForgotModalOpen(false)}
                      className="rounded-full border border-[#E8E1EF] bg-white hover:bg-[#F8F5FC] px-4 py-2 text-xs font-semibold text-[#4B1C75] transition-colors cursor-pointer"
                    >
                      Tutup
                    </button>
                    <button
                      type="submit"
                      disabled={!recoveryIdentifier.trim() || !recoveryPhone.trim() || recoveryLoading}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#4B1C75] hover:bg-[#3D155F] px-4 py-2 text-xs font-semibold text-white transition-colors disabled:bg-[#E8E1EF] disabled:cursor-not-allowed cursor-pointer"
                    >
                      {recoveryLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>{recoveryLoading ? 'Mengirim OTP...' : 'Kirim OTP via WA'}</span>
                    </button>
                  </div>
                </div>
              </form>
            )}

            {recoveryStep === 'verify' && (
              <form onSubmit={handleConfirmPasswordReset} className="mt-4 space-y-3.5">
                <div className="rounded-xl border border-[#C7EED8] bg-[#EEFBF3] px-3.5 py-2.5 text-xs text-[#15803D] leading-relaxed">
                  Kode OTP 6 digit telah dikirim ke WhatsApp{' '}
                  <strong className="font-mono">{recoveryMaskedPhone}</strong> (berlaku 5 menit).
                </div>

                <div>
                  <label
                    htmlFor="recovery-otp"
                    className="mb-1.5 flex items-center justify-between text-xs font-bold text-[#241B2B]"
                  >
                    <span>Kode OTP (6 Digit)</span>
                    <button
                      type="button"
                      disabled={recoveryCooldownSec > 0 || recoveryLoading}
                      onClick={() => void handleResendRecoveryOtp()}
                      className="text-[11px] font-semibold text-[#4B1C75] hover:underline disabled:text-[#756B7D] disabled:no-underline cursor-pointer"
                    >
                      {recoveryCooldownSec > 0
                        ? `Kirim ulang (${recoveryCooldownSec}d)`
                        : 'Kirim Ulang OTP'}
                    </button>
                  </label>
                  <input
                    id="recovery-otp"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={recoveryOtp}
                    onChange={(e) => setRecoveryOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Masukkan 6 digit OTP"
                    className="h-11 w-full rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] px-3.5 text-center font-mono text-base font-bold tracking-[0.35em] text-[#241B2B] placeholder:tracking-normal placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder-[#756B7D] focus:border-[#8B3FC7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B3FC7]/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="recovery-new-password"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#241B2B]"
                  >
                    <Lock className="h-3.5 w-3.5 text-[#4B1C75]" />
                    <span>Password Baru (min. 6 karakter)</span>
                  </label>
                  <div className="relative">
                    <input
                      id="recovery-new-password"
                      type={showRecoveryPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={recoveryNewPassword}
                      onChange={(e) => setRecoveryNewPassword(e.target.value)}
                      placeholder="Masukkan password baru"
                      className="h-11 w-full rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] pl-3.5 pr-10 text-sm text-[#241B2B] placeholder-[#756B7D] focus:border-[#8B3FC7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B3FC7]/15"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRecoveryPassword(prev => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#756B7D] hover:text-[#4B1C75]"
                      aria-label={showRecoveryPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    >
                      {showRecoveryPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="recovery-confirm-password"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#241B2B]"
                  >
                    <Lock className="h-3.5 w-3.5 text-[#4B1C75]" />
                    <span>Konfirmasi Password Baru</span>
                  </label>
                  <input
                    id="recovery-confirm-password"
                    type={showRecoveryPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={recoveryConfirmPassword}
                    onChange={(e) => setRecoveryConfirmPassword(e.target.value)}
                    placeholder="Ulangi password baru"
                    className="h-11 w-full rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] px-3.5 text-sm text-[#241B2B] placeholder-[#756B7D] focus:border-[#8B3FC7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B3FC7]/15"
                  />
                </div>

                {recoveryError && (
                  <div className="rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-3.5 py-2.5 text-xs text-[#BE123C] flex items-start gap-2 leading-relaxed">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{recoveryError}</span>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setRecoveryStep('request');
                      setRecoveryError(null);
                    }}
                    className="text-xs font-semibold text-[#756B7D] hover:text-[#4B1C75] cursor-pointer"
                  >
                    ← Ganti Akun
                  </button>
                  <button
                    type="submit"
                    disabled={
                      recoveryOtp.length !== 6 ||
                      recoveryNewPassword.trim().length < 6 ||
                      recoveryNewPassword !== recoveryConfirmPassword ||
                      recoveryLoading
                    }
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#4B1C75] hover:bg-[#3D155F] px-4 py-2 text-xs font-semibold text-white transition-colors disabled:bg-[#E8E1EF] disabled:cursor-not-allowed cursor-pointer"
                  >
                    {recoveryLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>{recoveryLoading ? 'Menyimpan...' : 'Simpan Password Baru'}</span>
                  </button>
                </div>
              </form>
            )}

            {recoveryStep === 'done' && (
              <div className="mt-4 space-y-4">
                <div className="rounded-xl border border-[#C7EED8] bg-[#EEFBF3] px-3.5 py-3 text-xs text-[#15803D] flex items-start gap-2 leading-relaxed">
                  <Check className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{recoverySuccessMsg}</span>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setForgotModalOpen(false)}
                    className="rounded-full bg-[#4B1C75] hover:bg-[#3D155F] px-5 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
                  >
                    Kembali ke Login
                  </button>
                </div>
              </div>
            )}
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
