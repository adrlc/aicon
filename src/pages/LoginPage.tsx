import React, { useState } from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  User,
  Lock,
  Info,
  Check,
  ShieldCheck,
  ArrowRight,
  Cloud,
  Loader2
} from 'lucide-react';
import { AiconLogo } from '../components/AiconLogo';
import { CircleUser } from '../types/circle';
import { gasLogin, isGasBackendConfigured } from '../services/gasApi';
import { CloudConnectionModal } from '../components/common/CloudConnectionModal';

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

  // Credentials
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Prototype notice & cloud connection state
  const [prototypeNotice, setPrototypeNotice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [cloudConnected, setCloudConnected] = useState<boolean>(() => isGasBackendConfigured());

  // Planned Roles definitions across QCC and QCP (Aligned with AICON Architecture)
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
          res.data.user.role === 'DEPT_HEAD') &&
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
      // Fallback prototype mode saat VITE_GAS_API_URL belum diisi
      setPrototypeNotice(null);
      onOpenCircleWorkspace?.();
      return;
    }
    setPrototypeNotice(
      `Hubungkan Google Sheets Backend terlebih dahulu untuk autentikasi "${roleName}" (QCC).`
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Top Navigation Bar */}
      <header className="w-full border-b border-[#E2E8F0] bg-white/90 backdrop-blur-sm sticky top-0 z-20">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={onBackToWebsite}
            className="inline-flex items-center gap-2 text-left group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008FA8] rounded-md p-1"
          >
            <AiconLogo height={24} />
          </button>

          <button
            type="button"
            onClick={onBackToWebsite}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] hover:text-[#0F172A] transition-colors py-2 px-3 rounded-lg hover:bg-[#F1F5F9] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008FA8]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to AICON Website</span>
          </button>
        </div>
      </header>

      {/* Main Authentication Canvas */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-8">
        <div className="w-full max-w-lg">
          {/* Card Container */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-sm">
            {/* Header Brand & Welcome */}
            <div className="mb-6 text-center">
              <div className="inline-flex items-center justify-center mb-4">
                <AiconLogo height={28} />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] font-heading">
                Welcome Back
              </h1>
              <p className="mt-1 text-sm text-[#475569]">
                Prototype sign-in for testing the AICON workspace. Circle Workspace uses sample data; credentials are not verified.
              </p>
            </div>

            {/* Prototype Notice Banner */}
            {prototypeNotice && (
              <div
                role="status"
                className="mb-5 flex items-start gap-3 rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] p-3.5 text-xs text-[#0369A1]"
              >
                <Info className="h-4 w-4 shrink-0 text-[#008FA8] mt-0.5" />
                <div className="flex-1 leading-relaxed">
                  <p className="font-semibold text-[#0C4A6E]">Prototype Environment Notice</p>
                  <p className="mt-0.5">{prototypeNotice}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setPrototypeNotice(null)}
                  className="text-[#0369A1] hover:text-[#0C4A6E] text-xs font-semibold"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Program Selection Segment */}
            <div className="mb-5">
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-[#0F172A]">
                  Select Program
                </label>
                <span className="text-[11px] font-medium text-[#64748B]">
                  {selectedProgram === 'qcc' ? 'Release 1 (Active)' : 'Future Release (Preview)'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 p-1 bg-[#F1F5F9] rounded-xl border border-[#E2E8F0]">
                {/* QCC - Active */}
                <button
                  type="button"
                  onClick={() => setSelectedProgram('qcc')}
                  className={`flex flex-col items-center justify-center py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
                    selectedProgram === 'qcc'
                      ? 'bg-white text-[#0F172A] shadow-xs border border-[#CBD5E1]'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold">QCC</span>
                    <span className="text-[9px] font-semibold bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">
                      Release 1
                    </span>
                  </div>
                  <span className="text-[10px] font-normal text-[#64748B]">Quality Control Circle</span>
                </button>

                {/* QCP - Future Release */}
                <button
                  type="button"
                  onClick={() => setSelectedProgram('qcp')}
                  className={`flex flex-col items-center justify-center py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
                    selectedProgram === 'qcp'
                      ? 'bg-white text-[#0F172A] shadow-xs border border-[#CBD5E1]'
                      : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold">QCP</span>
                    <span className="text-[9px] font-medium bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded">
                      Coming Soon
                    </span>
                  </div>
                  <span className="text-[10px] font-normal text-[#64748B]">Quality Control Project</span>
                </button>
              </div>
            </div>

            {/* Role Selection based on selected program */}
            <div className="mb-5">
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-[#0F172A]">
                  Workspace Role
                </label>
                <span className="text-[11px] text-[#64748B]">
                  {selectedProgram === 'qcc' ? '5 Planned Roles · 4 Active' : '4 Planned Roles · Future Release'}
                </span>
              </div>

              {/* Notice when viewing QCP */}
              {selectedProgram === 'qcp' && (
                <div className="mb-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-[#475569] flex items-start gap-2">
                  <Info className="h-3.5 w-3.5 text-[#64748B] mt-0.5 shrink-0" />
                  <p className="leading-relaxed">
                    QCP is scheduled for a future convention release. Roles are displayed for architecture preview and are not selectable for sign in.
                  </p>
                </div>
              )}

              {/* Roles list */}
              <div className="space-y-1.5">
                {(selectedProgram === 'qcc' ? qccRoles : qcpRoles).map((role) => {
                  const isRoleActive = role.isAvailable && selectedProgram === 'qcc';
                  const isSelected = isRoleActive && selectedRole === role.id;

                  if (isRoleActive) {
                    return (
                      <label
                        key={role.id}
                        className={`flex items-center justify-between p-2.5 rounded-xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'border-[#008FA8] bg-[#F0F9FF] shadow-xs'
                            : 'border-[#E2E8F0] hover:border-[#CBD5E1] bg-white'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 pr-2">
                          <input
                            type="radio"
                            name="role"
                            value={role.id}
                            checked={isSelected}
                            onChange={() => setSelectedRole(role.id as QccActiveRoleId)}
                            className="h-4 w-4 text-[#008FA8] focus:ring-[#008FA8] border-[#CBD5E1] shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#0F172A] truncate">
                              {role.name}
                            </div>
                            <div className="text-[11px] text-[#475569] truncate">
                              {role.desc}
                            </div>
                          </div>
                        </div>
                        <span className="shrink-0 text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md whitespace-nowrap">
                          Available in Release 1
                        </span>
                      </label>
                    );
                  }

                  // Disabled / Coming Soon role
                  return (
                    <div
                      key={role.id}
                      className="flex items-center justify-between p-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] opacity-75 cursor-not-allowed"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 pr-2">
                        <input
                          type="radio"
                          name="role"
                          disabled
                          className="h-4 w-4 text-slate-300 border-[#CBD5E1] cursor-not-allowed shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[#475569] truncate">
                            {role.name}
                          </div>
                          <div className="text-[11px] text-[#64748B] truncate">
                            {role.desc}
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 text-[10px] font-medium text-[#64748B] bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md whitespace-nowrap">
                        Coming Soon
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Login Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Username / Employee ID */}
              <div>
                <label
                  htmlFor="login-username"
                  className="block text-xs font-semibold text-[#0F172A] mb-1"
                >
                  Username / Employee ID (NIP)
                </label>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                    <User className="h-4 w-4 text-[#94A3B8]" />
                  </div>
                  <input
                    id="login-username"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. EMP-104821 or circle_alpha"
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white py-2.5 pl-9 pr-3 text-sm text-[#0F172A] placeholder-[#94A3B8] transition-colors focus:border-[#008FA8] focus:outline-none focus:ring-2 focus:ring-[#008FA8]/20"
                  />
                </div>
              </div>

              {/* Password */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-[#0F172A]"
                  >
                    Password
                  </label>
                  <span className="text-[11px] text-[#64748B]">
                    Internal Directory Credential
                  </span>
                </div>
                <div className="relative">
                  <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                    <Lock className="h-4 w-4 text-[#94A3B8]" />
                  </div>
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your workspace password"
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white py-2.5 pl-9 pr-10 text-sm text-[#0F172A] placeholder-[#94A3B8] transition-colors focus:border-[#008FA8] focus:outline-none focus:ring-2 focus:ring-[#008FA8]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-[#94A3B8] hover:text-[#475569] transition-colors focus:outline-none"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Sign In Primary Action Button */}
              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#008FA8] hover:bg-[#007D93] text-white py-2.5 px-4 text-sm font-semibold transition-colors shadow-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#008FA8]"
                >
                  <span>Sign In</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              {/* Prototype Direct Launch Action for Circle Workspace */}
              {selectedRole === 'circle' && onOpenCircleWorkspace && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={onOpenCircleWorkspace}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#BAE6FD] bg-[#F0F9FF] hover:bg-[#E0F2FE] text-[#008FA8] py-2 px-3.5 text-xs font-semibold transition-colors shadow-2xs"
                  >
                    <span>Launch Circle Workspace (Prototype Demo)</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </form>

            {/* Footer Navigation Links */}
            <div className="mt-6 pt-5 border-t border-[#F1F5F9] space-y-3 text-center">
              <div className="flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => setCloudModalOpen(true)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold border transition-colors ${
                    cloudConnected
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Cloud className="h-3.5 w-3.5" />
                  <span>
                    {cloudConnected
                      ? 'Terhubung: Google Sheets & Drive'
                      : 'Atur Koneksi Google Sheets & Drive'}
                  </span>
                  {isSubmitting && <Loader2 className="h-3 w-3 animate-spin" />}
                </button>
              </div>

              <p className="text-xs text-[#475569]">
                Need to register a new team?{' '}
                <button
                  type="button"
                  onClick={onNavigateToRegister}
                  className="font-semibold text-[#008FA8] hover:text-[#007D93] transition-colors underline underline-offset-2"
                >
                  Register Your Circle
                </button>
              </p>

              <div>
                <button
                  type="button"
                  onClick={onBackToWebsite}
                  className="inline-flex items-center gap-1.5 text-xs text-[#64748B] hover:text-[#0F172A] transition-colors"
                >
                  <ArrowLeft className="h-3 w-3" />
                  <span>Back to AICON Website</span>
                </button>
              </div>
            </div>
          </div>

          {/* Platform Subtle Note */}
          <div className="mt-6 text-center text-xs text-[#64748B] space-y-1">
            <p className="flex items-center justify-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#008FA8]" />
              <span>AICON Internal Continuous Improvement Platform</span>
            </p>
            <p className="text-[11px] text-[#94A3B8]">
              ADR Group Innovation Convention · Quality & Productivity Improvement
            </p>
          </div>
        </div>
      </main>

      <CloudConnectionModal
        isOpen={cloudModalOpen}
        onClose={() => setCloudModalOpen(false)}
        onConnectionChanged={() => setCloudConnected(isGasBackendConfigured())}
      />
    </div>
  );
};
