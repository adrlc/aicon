import React, { useState } from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  User,
  Lock,
  Info,
  ArrowRight,
  Cloud,
  Loader2,
  Layers,
  ChevronDown,
  Users
} from 'lucide-react';
import { AiconLogo } from '../components/AiconLogo';
import { CircleUser } from '../types/circle';
import { gasLogin, isGasBackendConfigured } from '../services/gasApi';
import { CloudConnectionModal } from '../components/common/CloudConnectionModal';
import { UbeLoadingState } from '../components/common/UbeLoadingState';

interface LoginPageProps {
  onBackToWebsite: () => void;
  onNavigateToRegister: () => void;
  onOpenCircleWorkspace?: () => void;
  onLoginSuccess?: (user: CircleUser) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onBackToWebsite,
  onNavigateToRegister,
  onOpenCircleWorkspace,
  onLoginSuccess
}) => {
  // Program selection: QCC (Release 1) and QCP (Future Release)
  const [selectedProgram, setSelectedProgram] = useState<'qcc' | 'qcp'>('qcc');

  // Role selection: 4 active roles for QCC in Release 1
  type QccActiveRoleId = 'circle' | 'facilitator_qcc' | 'dept_head_qcc' | 'committee_qcc';
  const [selectedRole, setSelectedRole] = useState<QccActiveRoleId>('circle');
  const [mobileRoleDropdownOpen, setMobileRoleDropdownOpen] = useState(false);

  // Credentials
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Notice & cloud connection state
  const [prototypeNotice, setPrototypeNotice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [cloudConnected, setCloudConnected] = useState<boolean>(() => isGasBackendConfigured());

  // Planned Roles definitions across QCC and QCP (Preserved 100%)
  const qccRoles = [
    {
      id: 'circle' as const,
      name: 'Circle Workspace',
      desc: 'Circle Leader & active circle team',
      isAvailable: true,
    },
    {
      id: 'facilitator_qcc' as const,
      name: 'Facilitator QCC',
      desc: 'Methodology guide & circle advisory',
      isAvailable: true,
    },
    {
      id: 'dept_head_qcc' as const,
      name: 'Department Head QCC',
      desc: 'Sponsor endorsement & department approval',
      isAvailable: true,
    },
    {
      id: 'committee_qcc' as const,
      name: 'Committee QCC',
      desc: 'Secretariat, review & convention administration',
      isAvailable: true,
    },
    {
      id: 'judge_qcc' as const,
      name: 'Judge QCC',
      desc: 'Convention evaluation & assessment scoring',
      isAvailable: false,
    },
  ];

  const qcpRoles = [
    {
      id: 'project_workspace' as const,
      name: 'Project Owner / Project Workspace',
      desc: 'Project Leader & cross-departmental team',
      isAvailable: false,
    },
    {
      id: 'facilitator_qcp' as const,
      name: 'Project Facilitator QCP',
      desc: 'Project methodology & technical guide',
      isAvailable: false,
    },
    {
      id: 'committee_qcp' as const,
      name: 'Committee QCP',
      desc: 'Project secretariat & program administration',
      isAvailable: false,
    },
    {
      id: 'judge_qcp' as const,
      name: 'Judge QCP',
      desc: 'Financial impact audit & evaluation judging',
      isAvailable: false,
    },
  ];

  const activeRolesList = selectedProgram === 'qcc' ? qccRoles : qcpRoles;
  const currentSelectedRoleObj =
    qccRoles.find((r) => r.id === selectedRole) || qccRoles[0];

  const getRoleDisplayName = (id: string): string => {
    const all = [...qccRoles, ...qcpRoles];
    return all.find((r) => r.id === id)?.name || id;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedProgram === 'qcp') {
      setPrototypeNotice(
        'QCP (Quality Control Project) is planned for a future convention release. Sign in is not currently available for QCP roles.'
      );
      return;
    }

    const roleMap: Record<QccActiveRoleId, string> = {
      circle: 'CIRCLE',
      facilitator_qcc: 'FACILITATOR',
      dept_head_qcc: 'DEPT_HEAD',
      committee_qcc: 'COMMITTEE'
    };

    // Jika backend Google Sheets + Drive sudah terhubung, verifikasi kredensial nyata
    if (isGasBackendConfigured()) {
      setIsSubmitting(true);
      setPrototypeNotice(null);
      const res = await gasLogin({
        username,
        password,
        role: roleMap[selectedRole]
      });
      setIsSubmitting(false);

      if (!res.ok || !res.data?.user) {
        setPrototypeNotice(res.error || 'Login gagal. Periksa kembali username dan password Anda.');
        return;
      }

      if (
        (res.data.user.role === 'CIRCLE' ||
          res.data.user.role === 'FACILITATOR' ||
          res.data.user.role === 'DEPT_HEAD' ||
          res.data.user.role === 'COMMITTEE') &&
        onLoginSuccess
      ) {
        onLoginSuccess(res.data.user);
        return;
      }

      setPrototypeNotice(
        `Login Google Sheets berhasil untuk ${res.data.user.username} (${res.data.user.role}). Dashboard khusus role ${res.data.user.role} belum diaktifkan.`
      );
      return;
    }

    const roleName = getRoleDisplayName(selectedRole);
    if (selectedRole === 'circle') {
      setPrototypeNotice(null);
      onOpenCircleWorkspace?.();
      return;
    }
    setPrototypeNotice(
      `Hubungkan Google Sheets Backend terlebih dahulu untuk autentikasi "${roleName}" (QCC).`
    );
  };

  return (
    <div className="relative min-h-screen flex flex-col bg-[#F5F0FA] text-[#211333] overflow-x-hidden">
      {/* Subtle Ambient Background Accents (Desktop, matching AICON 2027 Login Showcase) */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0" aria-hidden="true">
        {/* Soft lavender wave bottom-left & bottom-right */}
        <svg
          className="hidden sm:block absolute bottom-0 inset-x-0 w-full h-56 opacity-60"
          viewBox="0 0 1440 240"
          fill="none"
          preserveAspectRatio="none"
        >
          <path
            d="M0 130C220 90 360 210 640 205C940 200 1160 80 1440 120V240H0V130Z"
            fill="#E9D6FB"
          />
          <path
            d="M0 175C280 135 450 225 760 220C1060 215 1240 135 1440 165V240H0V175Z"
            fill="#DFC4F8"
            fillOpacity="0.65"
          />
        </svg>

        {/* Subtle geometric architectural outline accents */}
        <svg
          className="hidden lg:block absolute inset-0 w-full h-full opacity-55"
          viewBox="0 0 1440 900"
          fill="none"
          preserveAspectRatio="xMidYMid slice"
        >
          <path d="M90 760L260 320H390L220 760" stroke="#FFFFFF" strokeWidth="2.5" />
          <path d="M1080 820L1230 420H1360L1210 820" stroke="#FFFFFF" strokeWidth="2.5" />
        </svg>
      </div>

      {/* Top Navigation Bar */}
      <header className="relative z-20 w-full bg-white/80 backdrop-blur-xs border-b border-[#E8E0EF]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={onBackToWebsite}
            className="inline-flex items-center gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7626A8] rounded-lg"
          >
            <AiconLogo variant="purple" height={22} showYear />
            <span className="hidden md:block h-5 w-px bg-[#D8CCE6]" aria-hidden="true" />
            <span className="hidden md:inline text-sm font-medium text-[#211333]">
              ADR Innovation Convention
            </span>
          </button>

          <button
            type="button"
            onClick={onBackToWebsite}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#541A83] hover:text-[#7626A8] transition-colors py-2 px-3 rounded-lg hover:bg-[#F2E8FC]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Kembali ke Website AICON</span>
            <span className="sm:hidden">Kembali</span>
          </button>
        </div>
      </header>

      {/* Main Authentication Canvas */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 py-6 sm:py-8">
        <div className="w-full max-w-[490px]">
          {/* Login Card */}
          <div className="relative overflow-hidden rounded-[22px] border border-[#E8E0EF] bg-white p-5 sm:p-7 shadow-[0_14px_38px_-14px_rgba(84,26,131,0.14)]">
            {/* Decorative purple corner ribbon (top-right, matching mockup) */}
            <div
              className="pointer-events-none hidden sm:block absolute -top-10 -right-10 h-28 w-40 rounded-full bg-[#A34BE0]/20"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none hidden sm:block absolute -top-14 -right-6 h-24 w-32 rounded-full bg-[#7626A8]/30"
              aria-hidden="true"
            />

            {/* Header Brand & Welcome */}
            <div className="relative z-10 mb-5 text-center">
              <div className="hidden sm:inline-flex items-center justify-center mb-3">
                <AiconLogo variant="purple" height={25} showYear />
              </div>
              <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-[#211333] font-heading">
                Welcome Back
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-[#746A80] max-w-xs mx-auto">
                Masuk ke sistem penilaian AICON 2027.
                <br />
                Pilih program, peran kerja, lalu gunakan akun yang terdaftar.
              </p>
            </div>

            {/* Alert / Notice Banner */}
            {prototypeNotice && (
              <div
                role="status"
                className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#D8B4FE] bg-[#F8F2FD] p-3 text-xs text-[#541A83]"
              >
                <Info className="h-4 w-4 shrink-0 text-[#7626A8] mt-0.5" />
                <div className="flex-1 leading-relaxed">{prototypeNotice}</div>
                <button
                  type="button"
                  onClick={() => setPrototypeNotice(null)}
                  className="text-[#7626A8] hover:text-[#541A83] text-xs font-bold"
                >
                  Tutup
                </button>
              </div>
            )}

            {/* 1. Select Program */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#211333]">
                  <Layers className="h-3.5 w-3.5 text-[#541A83]" />
                  <span>Select Program</span>
                </label>
                <span className="text-[11px] font-medium text-[#746A80]">
                  {selectedProgram === 'qcc' ? 'Release 1 (Active)' : 'Future Release'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {/* QCC Option */}
                <button
                  type="button"
                  onClick={() => setSelectedProgram('qcc')}
                  className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors ${
                    selectedProgram === 'qcc'
                      ? 'border-[#A34BE0] bg-[#F8F2FD]'
                      : 'border-[#E8E0EF] bg-white hover:border-[#D5BBEF]'
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      selectedProgram === 'qcc'
                        ? 'border-[#541A83]'
                        : 'border-[#C8BBD6]'
                    }`}
                  >
                    {selectedProgram === 'qcc' && (
                      <span className="h-2 w-2 rounded-full bg-[#541A83]" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-[#211333]">QCC</span>
                      <span className="rounded-md bg-[#DFF7EA] px-1.5 py-0.5 text-[10px] font-semibold text-[#16A36A] leading-none">
                        Release 1
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#746A80] truncate">
                      Quality Control Circle
                    </div>
                  </div>
                </button>

                {/* QCP Option */}
                <button
                  type="button"
                  onClick={() => setSelectedProgram('qcp')}
                  className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors ${
                    selectedProgram === 'qcp'
                      ? 'border-[#A34BE0] bg-[#F8F2FD]'
                      : 'border-[#E8E0EF] bg-[#FAF8FC] hover:border-[#D5BBEF]'
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      selectedProgram === 'qcp'
                        ? 'border-[#541A83]'
                        : 'border-[#C8BBD6]'
                    }`}
                  >
                    {selectedProgram === 'qcp' && (
                      <span className="h-2 w-2 rounded-full bg-[#541A83]" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-[#211333]">QCP</span>
                      <span className="rounded-md bg-[#EFEBF5] px-1.5 py-0.5 text-[10px] font-medium text-[#746A80] leading-none">
                        Coming Soon
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#746A80] truncate">
                      Quality Control Project
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {/* 2. Workspace Role */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#211333]">
                  <Layers className="h-3.5 w-3.5 text-[#541A83]" />
                  <span>Workspace Role</span>
                </label>
                <span className="text-[11px] font-medium text-[#746A80]">
                  {selectedProgram === 'qcc' ? '5 Planned Roles – 4 Active' : '4 Planned Roles'}
                </span>
              </div>

              {selectedProgram === 'qcp' && (
                <div className="mb-2 rounded-xl border border-[#E8E0EF] bg-[#F8F5FC] p-2.5 text-[11px] text-[#746A80] flex items-start gap-2">
                  <Info className="h-3.5 w-3.5 text-[#7626A8] mt-0.5 shrink-0" />
                  <p className="leading-relaxed">
                    QCP dijadwalkan untuk rilis berikutnya. Daftar peran ditampilkan sebagai pratinjau arsitektur.
                  </p>
                </div>
              )}

              {/* Mobile Compact Role Selector (matches Mobile App Mockup) */}
              {selectedProgram === 'qcc' && (
                <div className="sm:hidden">
                  <button
                    type="button"
                    onClick={() => setMobileRoleDropdownOpen(!mobileRoleDropdownOpen)}
                    className="w-full flex items-center justify-between rounded-xl border border-[#A34BE0] bg-[#F8F2FD] p-3 text-left"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-[#541A83]">
                        <span className="h-2 w-2 rounded-full bg-[#541A83]" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#211333] truncate">
                          {currentSelectedRoleObj.name}
                        </div>
                        <div className="text-[11px] text-[#746A80] truncate">
                          {currentSelectedRoleObj.desc}
                        </div>
                      </div>
                    </div>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#541A83] transition-transform ${
                        mobileRoleDropdownOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {mobileRoleDropdownOpen && (
                    <div className="mt-1.5 space-y-1.5 rounded-xl border border-[#E8E0EF] bg-white p-1.5">
                      {qccRoles.map((role) => {
                        const isSelected = role.isAvailable && selectedRole === role.id;
                        return (
                          <button
                            key={role.id}
                            type="button"
                            disabled={!role.isAvailable}
                            onClick={() => {
                              if (role.isAvailable) {
                                setSelectedRole(role.id as QccActiveRoleId);
                                setMobileRoleDropdownOpen(false);
                              }
                            }}
                            className={`w-full flex items-center justify-between rounded-lg p-2 text-left transition-colors ${
                              !role.isAvailable
                                ? 'opacity-60 cursor-not-allowed bg-[#FAF8FC]'
                                : isSelected
                                  ? 'bg-[#F8F2FD]'
                                  : 'hover:bg-[#F8F5FC]'
                            }`}
                          >
                            <div className="min-w-0 pr-2">
                              <div className="text-xs font-semibold text-[#211333] truncate">
                                {role.name}
                              </div>
                              <div className="text-[10.5px] text-[#746A80] truncate">
                                {role.desc}
                              </div>
                            </div>
                            <span
                              className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                                role.isAvailable
                                  ? 'bg-[#DFF7EA] text-[#16A36A]'
                                  : 'bg-[#EFEBF5] text-[#746A80]'
                              }`}
                            >
                              {role.isAvailable ? 'Active' : 'Soon'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Desktop & QCP Full Role List */}
              <div className={`${selectedProgram === 'qcc' ? 'hidden sm:block' : 'block'} space-y-1.5`}>
                {activeRolesList.map((role) => {
                  const isRoleActive = role.isAvailable && selectedProgram === 'qcc';
                  const isSelected = isRoleActive && selectedRole === role.id;

                  if (isRoleActive) {
                    return (
                      <label
                        key={role.id}
                        className={`flex items-center justify-between rounded-xl border px-3 py-2 transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[#A34BE0] bg-[#F8F2FD]'
                            : 'border-[#E8E0EF] bg-white hover:border-[#D5BBEF]'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 pr-2">
                          <input
                            type="radio"
                            name="role"
                            value={role.id}
                            checked={isSelected}
                            onChange={() => setSelectedRole(role.id as QccActiveRoleId)}
                            className="sr-only"
                          />
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                              isSelected ? 'border-[#541A83]' : 'border-[#C8BBD6]'
                            }`}
                          >
                            {isSelected && <span className="h-2 w-2 rounded-full bg-[#541A83]" />}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#211333] truncate">
                              {role.name}
                            </div>
                            <div className="text-[11px] text-[#746A80] truncate">
                              {role.desc}
                            </div>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-md bg-[#DFF7EA] px-2 py-0.5 text-[10px] font-semibold text-[#16A36A] whitespace-nowrap">
                          Available in Release 1
                        </span>
                      </label>
                    );
                  }

                  return (
                    <div
                      key={role.id}
                      className="flex items-center justify-between rounded-xl border border-[#E8E0EF] bg-[#FAF8FC] px-3 py-2 opacity-75 cursor-not-allowed"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 pr-2">
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-[#D8CCE6]" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#746A80] truncate">
                            {role.name}
                          </div>
                          <div className="text-[11px] text-[#8E849B] truncate">
                            {role.desc}
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-md bg-[#EFEBF5] px-2 py-0.5 text-[10px] font-medium text-[#746A80] whitespace-nowrap">
                        Coming Soon
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 3. Credentials Form */}
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {/* Username / Employee ID */}
              <div>
                <label
                  htmlFor="login-username"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#211333] mb-1.5"
                >
                  <Users className="h-3.5 w-3.5 text-[#541A83]" />
                  <span>Username / Employee ID (NIP)</span>
                </label>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                    <User className="h-4 w-4 text-[#746A80]" />
                  </div>
                  <input
                    id="login-username"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Contoh: qcc_hpk atau NIP karyawan"
                    className="w-full rounded-xl border border-[#E8E0EF] bg-[#F8F5FC] py-2.5 pl-10 pr-3.5 text-sm text-[#211333] placeholder-[#9B90A8] transition-colors focus:border-[#7626A8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#A34BE0]/20"
                  />
                </div>
              </div>

              {/* Password */}
              <div>
                <label
                  htmlFor="login-password"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#211333] mb-1.5"
                >
                  <Lock className="h-3.5 w-3.5 text-[#541A83]" />
                  <span>Password</span>
                </label>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
                    <Lock className="h-4 w-4 text-[#746A80]" />
                  </div>
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi akun Anda"
                    className="w-full rounded-xl border border-[#E8E0EF] bg-[#F8F5FC] py-2.5 pl-10 pr-10 text-sm text-[#211333] placeholder-[#9B90A8] transition-colors focus:border-[#7626A8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#A34BE0]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-[#746A80] hover:text-[#541A83] transition-colors focus:outline-none"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Sign In Button */}
              <div className="pt-1.5">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#6A1B9A] hover:bg-[#541A83] text-white py-3 px-5 text-sm font-semibold transition-colors disabled:opacity-60 min-h-[44px]"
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

            {/* Footer Cloud Pill & Register Link */}
            <div className="mt-5 pt-4 border-t border-[#EFEBF5] space-y-3 text-center">
              <div className="flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => setCloudModalOpen(true)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11.5px] font-semibold border transition-colors ${
                    cloudConnected
                      ? 'bg-[#E6F8EE] text-[#15803D] border-[#C5EED7] hover:bg-[#D5F4E3]'
                      : 'bg-[#F8F5FC] text-[#746A80] border-[#E8E0EF] hover:bg-[#F2E8FC] hover:text-[#541A83]'
                  }`}
                >
                  <Cloud className="h-3.5 w-3.5" />
                  <span>
                    {cloudConnected
                      ? 'Terhubung: Google Sheets & Drive'
                      : 'Atur Koneksi Google Sheets & Drive'}
                  </span>
                </button>
              </div>

              <p className="text-xs text-[#746A80]">
                Need to register a new team?{' '}
                <button
                  type="button"
                  onClick={onNavigateToRegister}
                  className="font-bold text-[#541A83] hover:text-[#7626A8] transition-colors underline underline-offset-2"
                >
                  Register Your Circle
                </button>
              </p>
            </div>
          </div>

          {/* Bottom Tagline (Desktop) */}
          <div className="hidden sm:flex items-center justify-center gap-3 mt-5 text-[11px] font-bold tracking-[0.2em] text-[#746A80] uppercase">
            <span className="h-px w-8 bg-[#C8BBD6]" aria-hidden="true" />
            <span>SUPER TEAM &nbsp;•&nbsp; SUPER INNOVATION &nbsp;•&nbsp; SUPER IMPACT</span>
            <span className="h-px w-8 bg-[#C8BBD6]" aria-hidden="true" />
          </div>
        </div>
      </main>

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
