import React, { useState } from 'react';
import { KeyRound, Shield, X, Check, AlertCircle, Eye, EyeOff, Mail, RefreshCw, Phone } from 'lucide-react';
import { circleService } from '../../services/circleService';
import { CircleUser } from '../../types/circle';

interface PasswordSettingsModalProps {
  user: CircleUser;
  isOpen: boolean;
  onClose: () => void;
}

export const PasswordSettingsModal: React.FC<PasswordSettingsModalProps> = ({
  user,
  isOpen,
  onClose
}) => {
  const [activeTab, setActiveTab] = useState<'change' | 'recovery'>('change');

  // Change Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [changeStatus, setChangeStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Recovery state
  const [recoveryEmail, setRecoveryEmail] = useState(user.email || `${user.username}@adr-group.com`);
  const [recoveryStatus, setRecoveryStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isSendingRecovery, setIsSendingRecovery] = useState(false);

  if (!isOpen) return null;

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    setChangeStatus(null);

    if (!currentPassword) {
      setChangeStatus({ type: 'error', message: 'Masukkan password saat ini.' });
      return;
    }

    if (newPassword.length < 6) {
      setChangeStatus({ type: 'error', message: 'Password baru minimal 6 karakter.' });
      return;
    }

    if (newPassword !== confirmPassword) {
      setChangeStatus({ type: 'error', message: 'Konfirmasi password baru tidak cocok.' });
      return;
    }

    setIsSubmitting(true);
    setTimeout(() => {
      const res = circleService.updatePassword(user.username, currentPassword, newPassword);
      if (res.success) {
        setChangeStatus({ type: 'success', message: res.message });
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        setChangeStatus({ type: 'error', message: res.message });
      }
      setIsSubmitting(false);
    }, 400);
  };

  const handleSendRecoveryLink = (e: React.FormEvent) => {
    e.preventDefault();
    setRecoveryStatus(null);
    setIsSendingRecovery(true);

    setTimeout(() => {
      const res = circleService.requestPasswordResetLink(recoveryEmail);
      setRecoveryStatus({ type: 'success', message: res.message });
      setIsSendingRecovery(false);
    }, 600);
  };

  const handleResetToDefault = () => {
    if (window.confirm('Reset password akun ke default konvensi ("circle123")?')) {
      const res = circleService.resetPasswordToDefault(user.username);
      setChangeStatus({ type: 'success', message: res.message });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A192F]/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-[#E2E8F0] overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 pt-6 pb-4 border-b border-[#E2E8F0] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#008FA8]">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-heading font-black text-lg text-[#0F172A]">
                Keamanan & Password
              </h3>
              <p className="text-xs text-[#64748B]">
                Akun Circle: <span className="font-mono font-bold text-[#008FA8]">{user.username}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Pills */}
        <div className="px-6 pt-4 flex gap-2 border-b border-[#E2E8F0]">
          <button
            type="button"
            onClick={() => { setActiveTab('change'); setChangeStatus(null); }}
            className={`pb-3 text-xs sm:text-sm font-bold border-b-2 transition-all ${
              activeTab === 'change'
                ? 'border-[#008FA8] text-[#008FA8]'
                : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            Ganti Password
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('recovery'); setRecoveryStatus(null); }}
            className={`pb-3 text-xs sm:text-sm font-bold border-b-2 transition-all ${
              activeTab === 'recovery'
                ? 'border-[#008FA8] text-[#008FA8]'
                : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            Setting Lupa Password
          </button>
        </div>

        {/* Tab Body */}
        <div className="p-6">
          {activeTab === 'change' ? (
            <form onSubmit={handleChangePassword} className="space-y-4">
              {changeStatus && (
                <div
                  className={`p-3.5 rounded-xl text-xs font-semibold flex items-start gap-2.5 ${
                    changeStatus.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border border-rose-200'
                  }`}
                >
                  {changeStatus.type === 'success' ? (
                    <Check className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                  )}
                  <span>{changeStatus.message}</span>
                </div>
              )}

              {/* Current Password */}
              <div>
                <label className="block text-xs font-bold text-[#475569] mb-1.5">
                  Password Saat Ini
                </label>
                <div className="relative">
                  <input
                    type={showCurrent ? 'text' : 'password'}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Masukkan password saat ini"
                    className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-xs sm:text-sm focus:border-[#008FA8] focus:ring-2 focus:ring-[#008FA8]/20 focus:outline-hidden pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrent(!showCurrent)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#475569]"
                  >
                    {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <span className="text-[11px] text-[#94A3B8] mt-1 block">
                  Default login awal konvensi: <span className="font-mono">circle123</span>
                </span>
              </div>

              {/* New Password */}
              <div>
                <label className="block text-xs font-bold text-[#475569] mb-1.5">
                  Password Baru
                </label>
                <div className="relative">
                  <input
                    type={showNew ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-xs sm:text-sm focus:border-[#008FA8] focus:ring-2 focus:ring-[#008FA8]/20 focus:outline-hidden pr-10"
                    required
                    minLength={6}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNew(!showNew)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#475569]"
                  >
                    {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Confirm Password */}
              <div>
                <label className="block text-xs font-bold text-[#475569] mb-1.5">
                  Konfirmasi Password Baru
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ulangi password baru"
                  className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2.5 text-xs sm:text-sm focus:border-[#008FA8] focus:ring-2 focus:ring-[#008FA8]/20 focus:outline-hidden"
                  required
                  minLength={6}
                />
              </div>

              <div className="pt-2 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleResetToDefault}
                  className="text-xs font-semibold text-[#64748B] hover:text-[#008FA8] underline underline-offset-2 flex items-center gap-1.5"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Reset ke default</span>
                </button>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-full border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#475569] hover:bg-[#F8FAFC]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="rounded-full bg-[#008FA8] px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#007A8F] disabled:opacity-50"
                  >
                    {isSubmitting ? 'Menyimpan...' : 'Simpan Password'}
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {recoveryStatus && (
                <div className="p-3.5 rounded-xl text-xs font-semibold flex items-start gap-2.5 bg-emerald-50 text-emerald-800 border border-emerald-200">
                  <Check className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
                  <span>{recoveryStatus.message}</span>
                </div>
              )}

              <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-black text-[#0F172A]">
                  <Mail className="h-4 w-4 text-[#008FA8]" />
                  <span>Email Pemulihan Resmi</span>
                </div>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  Jika lupa password saat login, instruksi pemulihan atau link reset akan dikirimkan ke email terdaftar di bawah ini:
                </p>
                <div className="pt-2">
                  <label className="block text-[11px] font-bold text-[#64748B] uppercase mb-1">
                    Email Perusahaan / Leader
                  </label>
                  <input
                    type="email"
                    value={recoveryEmail}
                    onChange={(e) => setRecoveryEmail(e.target.value)}
                    className="w-full rounded-lg border border-[#CBD5E1] px-3.5 py-2 text-xs sm:text-sm bg-white focus:border-[#008FA8] focus:outline-hidden"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSendRecoveryLink}
                  disabled={isSendingRecovery}
                  className="mt-2 w-full rounded-lg bg-[#008FA8] py-2 text-xs font-bold text-white hover:bg-[#007A8F] transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>{isSendingRecovery ? 'Mengirim...' : 'Kirim Tautan Reset Password'}</span>
                </button>
              </div>

              {/* Emergency Hotline for Convention */}
              <div className="rounded-xl border border-[#E2E8F0] p-4 bg-white space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                  <Phone className="h-4 w-4 text-amber-600" />
                  <span>Bantuan Darurat Sekretariat Konvensi</span>
                </div>
                <p className="text-[11px] text-[#64748B] leading-relaxed">
                  Apabila Circle Anda tidak dapat mengakses akun menjelang sesi judging atau penyerahan risalah, hubungi panitia:
                </p>
                <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                  <div className="rounded-lg bg-[#F8FAFC] p-2 border border-[#E2E8F0]">
                    <div className="text-[10px] text-[#94A3B8] font-bold">Sekretariat AICON:</div>
                    <div className="font-bold text-[#0F172A]">Ext. 4021 / 4022</div>
                  </div>
                  <div className="rounded-lg bg-[#F8FAFC] p-2 border border-[#E2E8F0]">
                    <div className="text-[10px] text-[#94A3B8] font-bold">Helpdesk QCC:</div>
                    <div className="font-bold text-[#0F172A]">qcc.help@adr-group.com</div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full bg-[#0F172A] px-5 py-2 text-xs font-bold text-white hover:bg-[#1E293B]"
                >
                  Selesai
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
