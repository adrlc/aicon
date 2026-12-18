import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Cloud,
  ExternalLink,
  Eye,
  EyeOff,
  Info,
  Layers,
  Loader2,
  Lock,
  Mail,
  User,
  Users,
  X
} from 'lucide-react';
import { AiconLogo } from '../components/AiconLogo';
import { CircleUser } from '../types/circle';
import {
  COMMITTEE_UNIT_SPECS,
  MOCK_COMMITTEE_JOKO_USER,
  MOCK_COMMITTEE_PIC_ACCOUNTS,
  MOCK_COMMITTEE_SUPER_USER,
  findMockCommitteeAccount
} from '../data/mockCommitteeSsfCircles';
import { gasLogin, isGasBackendConfigured } from '../services/gasApi';
import { circleService } from '../services/circleService';
import { CloudConnectionModal } from '../components/common/CloudConnectionModal';
import { UbeLoadingState } from '../components/common/UbeLoadingState';
import { UbeSelect } from '../components/common/UbeSelect';

interface LoginPageProps {
  onBackToWebsite: () => void;
  onNavigateToRegister: () => void;
  onOpenCircleWorkspace?: () => void;
  onLoginSuccess?: (user: CircleUser) => void;
}

type ProgramId = 'qcc' | 'qcp';
type QccActiveRoleId = 'circle' | 'facilitator_qcc' | 'committee_qcc';

interface WorkspaceRoleOption {
  id: QccActiveRoleId;
  name: string;
}

const WORKSPACE_ROLE_OPTIONS: WorkspaceRoleOption[] = [
  { id: 'circle', name: 'Circle Workspace' },
  { id: 'facilitator_qcc', name: 'Facilitator QCC' },
  { id: 'committee_qcc', name: 'Committee QCC' }
];

const ROLE_API_MAP: Record<QccActiveRoleId, string> = {
  circle: 'CIRCLE',
  facilitator_qcc: 'FACILITATOR',
  committee_qcc: 'COMMITTEE'
};

export const LoginPage: React.FC<LoginPageProps> = ({
  onBackToWebsite,
  onNavigateToRegister,
  onOpenCircleWorkspace,
  onLoginSuccess
}) => {
  // Program selection: QCC active, QCP coming soon (disabled)
  const [selectedProgram, setSelectedProgram] = useState<ProgramId>('qcc');

  // Role selection: explicitly chosen by user (no auto-assigned default)
  const [selectedRole, setSelectedRole] = useState<QccActiveRoleId | ''>('');
  const [roleDropdownOpen, setRoleDropdownOpen] = useState(false);
  const roleDropdownRef = useRef<HTMLDivElement>(null);

  // Credentials
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Notice, submission, recovery & cloud connection states
  const [prototypeNotice, setPrototypeNotice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [cloudConnected, setCloudConnected] = useState<boolean>(() => isGasBackendConfigured());

  // Forgot password modal state
  const [forgotModalOpen, setForgotModalOpen] = useState(false);
  const [recoveryIdentifier, setRecoveryIdentifier] = useState('');
  const [recoveryFeedback, setRecoveryFeedback] = useState<string | null>(null);
  const [selectedDemoPicUsername, setSelectedDemoPicUsername] = useState<string>(
    MOCK_COMMITTEE_JOKO_USER.username
  );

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

  const selectedRoleOption = WORKSPACE_ROLE_OPTIONS.find((r) => r.id === selectedRole) || null;

  const isFormComplete =
    selectedProgram === 'qcc' &&
    selectedRole !== '' &&
    username.trim().length > 0 &&
    password.length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (selectedProgram !== 'qcc') {
      setPrototypeNotice(
        'QCP (Quality Control Project) belum tersedia saat ini. Pilih program QCC untuk masuk.'
      );
      return;
    }

    if (!selectedRole) {
      setPrototypeNotice('Silakan pilih workspace role terlebih dahulu sebelum masuk.');
      return;
    }

    if (!username.trim() || !password) {
      setPrototypeNotice('Silakan lengkapi Username atau NIP dan Password Anda.');
      return;
    }

    // Autentikasi ke backend Google Sheets + Drive bila terhubung
    if (isGasBackendConfigured()) {
      setIsSubmitting(true);
      setPrototypeNotice(null);
      const res = await gasLogin({
        username: username.trim(),
        password,
        role: ROLE_API_MAP[selectedRole]
      });
      setIsSubmitting(false);

      if (!res.ok || !res.data?.user) {
        setPrototypeNotice(
          res.error || 'Login gagal. Periksa kembali username/NIP, password, dan role yang dipilih.'
        );
        return;
      }

      if (
        (res.data.user.role === 'CIRCLE' ||
          res.data.user.role === 'FACILITATOR' ||
          res.data.user.role === 'COMMITTEE') &&
        onLoginSuccess
      ) {
        onLoginSuccess(res.data.user);
        return;
      }

      setPrototypeNotice(
        `Login berhasil untuk ${res.data.user.username} (${res.data.user.role}). Dashboard untuk role tersebut belum diaktifkan.`
      );
      return;
    }

    if (selectedRole === 'circle') {
      setPrototypeNotice(null);
      onOpenCircleWorkspace?.();
      return;
    }

    if (selectedRole === 'committee_qcc') {
      const matched = findMockCommitteeAccount(username);
      if (matched) {
        setPrototypeNotice(null);
        onLoginSuccess?.(matched);
        return;
      }
    }

    const roleName = selectedRoleOption?.name || selectedRole;
    setPrototypeNotice(
      `Hubungkan Google Sheets Backend terlebih dahulu untuk autentikasi "${roleName}" (QCC).`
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
      {/* Subtle Top Navigation Bar */}
      <header className="relative z-20 w-full bg-white/85 backdrop-blur-xs border-b border-[#E8E1EF]">
        <div className="mx-auto flex h-14 sm:h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={onBackToWebsite}
            className="inline-flex items-center gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DDC9EB] rounded-lg whitespace-nowrap shrink-0"
          >
            <AiconLogo variant="purple" height={20} showYear />
            <span className="hidden md:block h-4 w-px bg-[#E8E1EF]" aria-hidden="true" />
            <span className="hidden md:inline text-sm font-medium text-[#241B2B]">
              ADR Innovation Convention
            </span>
          </button>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setCloudModalOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                cloudConnected
                  ? 'border-[#C7EED8] bg-[#EEFBF3] text-[#15803D] hover:bg-[#E1F7EA]'
                  : 'border-[#E8E1EF] bg-white text-[#756B7D] hover:border-[#8B3FC7] hover:text-[#32114E]'
              }`}
              title={
                cloudConnected
                  ? 'Terhubung ke Google Sheets & Drive'
                  : 'Atur koneksi Google Sheets & Drive'
              }
            >
              <Cloud className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">
                {cloudConnected ? 'Cloud Terhubung' : 'Koneksi Cloud'}
              </span>
            </button>

            <button
              type="button"
              onClick={onBackToWebsite}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#4B1C75] hover:text-[#32114E] transition-colors py-1.5 px-2.5 rounded-lg hover:bg-[#F8F5FC] whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Kembali ke Website</span>
              <span className="sm:hidden">Kembali</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Centered Single-Column Login Canvas */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-6 sm:py-8">
        <div className="w-full max-w-[436px]">
          <div className="relative overflow-hidden rounded-[22px] border border-[#E8E1EF] bg-white px-6 py-7 sm:px-8 sm:py-8 shadow-[0_14px_36px_-16px_rgba(84,26,131,0.14)]">
            {/* Subtle soft lavender quarter-circle corner accent (matches reference) */}
            <div
              className="pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full bg-[#F1EAF8]/65"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -top-16 -right-16 h-28 w-28 rounded-full bg-[#DDC9EB]/55"
              aria-hidden="true"
            />

            {/* 1. AICON 2027 Logo + 2. Heading + 3. Supporting Text */}
            <div className="relative z-10 text-center">
              <div className="inline-flex items-center justify-center">
                <AiconLogo variant="purple" height={24} showYear />
              </div>

              <h1 className="mt-3.5 text-[28px] sm:text-[30px] font-bold tracking-tight text-[#241B2B] font-heading leading-tight">
                Login
              </h1>

              <p className="mt-1.5 text-xs sm:text-[13px] text-[#756B7D]">
                Akses workspace AICON 2027.
              </p>
            </div>

            {/* Inline Feedback / Error Alert */}
            {prototypeNotice && (
              <div
                role="alert"
                className="relative z-10 mt-4 flex items-start gap-2.5 rounded-xl border border-[#DDC9EB] bg-[#F1EAF8] px-3.5 py-2.5 text-xs text-[#4B1C75]"
              >
                <Info className="h-4 w-4 shrink-0 text-[#4B1C75] mt-0.5" />
                <div className="flex-1 leading-relaxed">{prototypeNotice}</div>
                <button
                  type="button"
                  onClick={() => setPrototypeNotice(null)}
                  className="text-[#4B1C75] hover:text-[#32114E] p-0.5 shrink-0"
                  aria-label="Tutup pesan"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Login Form */}
            <form onSubmit={handleSubmit} className="relative z-10 mt-6 space-y-4" noValidate>
              {/* 4. Program Selection */}
              <div>
                <div className="mb-2 flex items-center gap-2 text-[13px] font-bold text-[#241B2B]">
                  <Layers className="h-4 w-4 text-[#4B1C75] shrink-0" />
                  <span>Program</span>
                </div>

                <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Pilih Program">
                  {/* QCC (Active & Selectable) */}
                  <button
                    type="button"
                    role="radio"
                    aria-checked={selectedProgram === 'qcc'}
                    onClick={() => setSelectedProgram('qcc')}
                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                      selectedProgram === 'qcc'
                        ? 'border-[#4B1C75] bg-[#F1EAF8]'
                        : 'border-[#E8E1EF] bg-white hover:border-[#DDC9EB]'
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                        selectedProgram === 'qcc'
                          ? 'border-[#4B1C75]'
                          : 'border-[#DDC9EB]'
                      }`}
                    >
                      {selectedProgram === 'qcc' && (
                        <span className="h-2 w-2 rounded-full bg-[#8B3FC7]" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-bold text-[#241B2B] leading-snug">
                        QCC
                      </span>
                      <span className="block text-[11px] text-[#756B7D] leading-tight truncate mt-0.5">
                        Quality Control Circle
                      </span>
                    </span>
                  </button>

                  {/* QCP (Coming Soon & Disabled) */}
                  <button
                    type="button"
                    role="radio"
                    aria-checked={false}
                    aria-disabled="true"
                    disabled
                    className="flex items-center gap-2.5 rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] px-3 py-2.5 text-left opacity-75 cursor-not-allowed"
                  >
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-[#E8E1EF]" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="text-[13px] font-bold text-[#756B7D] leading-snug">
                          QCP
                        </span>
                        <span className="rounded-full bg-[#F1EAF8] px-1.5 py-0.5 text-[9.5px] font-medium text-[#32114E] leading-none whitespace-nowrap">
                          Coming Soon
                        </span>
                      </span>
                      <span className="block text-[11px] text-[#756B7D] leading-tight truncate mt-0.5">
                        Quality Control Project
                      </span>
                    </span>
                  </button>
                </div>
              </div>

              {/* 5. Role Selection (Compact Dropdown) */}
              <div ref={roleDropdownRef} className="relative">
                <label
                  htmlFor="login-role-trigger"
                  className="mb-2 flex items-center gap-2 text-[13px] font-bold text-[#241B2B]"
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
                  className={`flex h-11 w-full items-center justify-between gap-2.5 rounded-xl border bg-white px-3.5 text-sm transition-colors focus:outline-none ${
                    roleDropdownOpen
                      ? 'border-[#4B1C75] ring-2 ring-[#DDC9EB]/15'
                      : 'border-[#E8E1EF] hover:border-[#DDC9EB]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Users
                      className={`h-4 w-4 shrink-0 ${
                        selectedRoleOption ? 'text-[#4B1C75]' : 'text-[#756B7D]'
                      }`}
                    />
                    <span
                      className={`truncate ${
                        selectedRoleOption
                          ? 'font-semibold text-[#241B2B]'
                          : 'font-normal text-[#756B7D]'
                      }`}
                    >
                      {selectedRoleOption ? selectedRoleOption.name : 'Select your workspace role'}
                    </span>
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-[#756B7D] transition-transform duration-150 ${
                      roleDropdownOpen ? 'rotate-180 text-[#4B1C75]' : ''
                    }`}
                  />
                </button>

                {roleDropdownOpen && (
                  <div
                    role="listbox"
                    aria-label="Workspace Role"
                    className="absolute left-0 right-0 z-30 mt-1.5 rounded-xl border border-[#E8E1EF] bg-white p-1.5 shadow-[0_14px_34px_-10px_rgba(33,19,51,0.18)]"
                  >
                    {WORKSPACE_ROLE_OPTIONS.map((role) => {
                      const isSelected = selectedRole === role.id;
                      return (
                        <button
                          key={role.id}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => {
                            setSelectedRole(role.id);
                            setRoleDropdownOpen(false);
                            setPrototypeNotice(null);
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${
                            isSelected
                              ? 'bg-[#F1EAF8] font-semibold text-[#4B1C75]'
                              : 'font-medium text-[#241B2B] hover:bg-[#F8F5FC]'
                          }`}
                        >
                          <span className="truncate">{role.name}</span>
                          {isSelected && <Check className="h-4 w-4 shrink-0 text-[#4B1C75]" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 6. Username atau NIP */}
              <div>
                <label
                  htmlFor="login-username"
                  className="mb-1.5 flex items-center gap-2 text-[13px] font-bold text-[#241B2B]"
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
                  className="h-11 w-full rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] px-3.5 text-sm text-[#241B2B] placeholder-[#756B7D] transition-colors focus:border-[#8B3FC7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B3FC7]/15"
                />
              </div>

              {/* 7. Password + 8. Forgot Password Link */}
              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1.5 flex items-center gap-2 text-[13px] font-bold text-[#241B2B]"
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
                    className="h-11 w-full rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] pl-3.5 pr-10 text-sm text-[#241B2B] placeholder-[#756B7D] transition-colors focus:border-[#8B3FC7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B3FC7]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute inset-y-0 right-0 flex items-center px-3 text-[#756B7D] hover:text-[#32114E] transition-colors focus:outline-none"
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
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
                    className="text-xs font-semibold text-[#4B1C75] hover:text-[#32114E] underline underline-offset-2 transition-colors"
                  >
                    Forgot Password?
                  </button>
                </div>
              </div>

              {/* 9. Sign In Button */}
              <div className="pt-1 space-y-2.5">
                <button
                  type="submit"
                  disabled={isSubmitting || !isFormComplete}
                  className="inline-flex h-11 sm:h-12 w-full items-center justify-center gap-2 rounded-full bg-[#8B3FC7] hover:bg-[#762EAA] active:bg-[#32114E] px-5 text-sm font-semibold text-white transition-colors disabled:bg-[#E8E1EF] disabled:text-white/95 disabled:cursor-not-allowed"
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

                {selectedRole === 'committee_qcc' && onLoginSuccess && (
                  <div className="rounded-2xl border border-[#DDC9EB] bg-[#F8F5FD] p-3 space-y-2">
                    <div className="text-[11px] font-bold text-[#4B1C75] text-center">
                      Preview Simulasi Komite QCC (12 Unit × 15 Circle = 180 Circle)
                    </div>
                    <UbeSelect
                      value={selectedDemoPicUsername}
                      onChange={setSelectedDemoPicUsername}
                      ariaLabel="Pilih PIC Unit Simulasi Komite"
                      className="w-full"
                      buttonClassName="!h-9 !text-xs !font-semibold !bg-white"
                      options={[
                        {
                          value: MOCK_COMMITTEE_SUPER_USER.username,
                          label: 'Semua Unit (180 Circle) — Super Komite'
                        },
                        ...COMMITTEE_UNIT_SPECS.map(s => ({
                          value: s.username,
                          label: `${s.picUnit} (15 Circle) — ${s.picName}`
                        }))
                      ]}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const target =
                          selectedDemoPicUsername === MOCK_COMMITTEE_SUPER_USER.username
                            ? MOCK_COMMITTEE_SUPER_USER
                            : MOCK_COMMITTEE_PIC_ACCOUNTS.find(
                                a => a.username === selectedDemoPicUsername
                              ) || MOCK_COMMITTEE_JOKO_USER;
                        onLoginSuccess(target);
                      }}
                      className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-full border border-[#DDC9EB] bg-white hover:bg-[#F1EAF8] px-4 text-xs font-bold text-[#4B1C75] transition-colors"
                    >
                      <Users className="h-3.5 w-3.5 text-[#8B3FC7] shrink-0" />
                      <span>Buka Dashboard Simulasi PIC Terpilih</span>
                    </button>
                  </div>
                )}
              </div>
            </form>

            {/* 10. Registration Section */}
            <div className="relative z-10 mt-6 pt-5 border-t border-[#E8E1EF] text-center">
              <p className="text-xs text-[#756B7D]">Belum memiliki Circle?</p>
              <button
                type="button"
                onClick={onNavigateToRegister}
                className="mt-1.5 inline-flex items-center justify-center gap-1.5 text-sm font-bold text-[#4B1C75] hover:text-[#32114E] transition-colors"
              >
                <span className="underline underline-offset-4">Register Your Circle</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </button>
            </div>
          </div>
        </div>
      </main>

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
                  Masukkan username, NIP, atau email terdaftar Anda untuk menerima instruksi reset password.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setForgotModalOpen(false)}
                className="rounded-lg p-1.5 text-[#756B7D] hover:bg-[#F8F5FC] hover:text-[#32114E] transition-colors"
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
                  className="rounded-full border border-[#E8E1EF] bg-white hover:bg-[#F8F5FC] px-4 py-2 text-xs font-semibold text-[#4B1C75] transition-colors"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={!recoveryIdentifier.trim()}
                  className="rounded-full bg-[#8B3FC7] hover:bg-[#762EAA] px-4 py-2 text-xs font-semibold text-white transition-colors disabled:bg-[#E8E1EF] disabled:cursor-not-allowed"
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

      <CloudConnectionModal
        isOpen={cloudModalOpen}
        onClose={() => setCloudModalOpen(false)}
        onConnectionChanged={() => setCloudConnected(isGasBackendConfigured())}
      />
    </div>
  );
};

export default LoginPage;
