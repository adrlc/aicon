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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1B092C]/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-[#E8E1EF] overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 pt-6 pb-4 border-b border-[#E8E1EF] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F1EAF8] text-[#4B1C75]">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-heading font-black text-lg text-[#241B2B]">
                Keamanan & Password
              </h3>
              <p className="text-xs text-[#756B7D]">
                Akun Circle: <span className="font-mono font-bold text-[#4B1C75]">{user.username}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-[#756B7D] hover:bg-[#F8F5FC] hover:text-[#241B2B] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab Pills */}
        <div className="px-6 pt-4 flex gap-2 border-b border-[#E8E1EF]">
          <button
            type="button"
            onClick={() => { setActiveTab('change'); setChangeStatus(null); }}
            className={`pb-3 text-xs sm:text-sm font-bold border-b-2 transition-all ${
              activeTab === 'change'
                ? 'border-[#4B1C75] text-[#4B1C75]'
                : 'border-transparent text-[#756B7D] hover:text-[#241B2B]'
            }`}
          >
            Ganti Password
          </button>
          <button
            type="button"
            onClick={() => { setActiveTab('recovery'); setRecoveryStatus(null); }}
            className={`pb-3 text-xs sm:text-sm font-bold border-b-2 transition-all ${
              activeTab === 'recovery'
                ? 'border-[#4B1C75] text-[#4B1C75]'
                : 'border-transparent text-[#756B7D] hover:text-[#241B2B]'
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
                <label className="block text-xs font-bold text-[#756B7D] mb-1.5">
                  Password Saat Ini
                </label>
                <div className="relative">
                  <input
                    type={showCurrent ? 'text' : 'password'}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Masukkan password saat ini"
                    className="w-full rounded-lg border border-[#E8E1EF] px-3.5 py-2.5 text-xs sm:text-sm focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/20 focus:outline-hidden pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrent(!showCurrent)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#756B7D] hover:text-[#756B7D]"
                  >
                    {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <span className="text-[11px] text-[#756B7D] mt-1 block">
                  Default login awal konvensi: <span className="font-mono">circle123</span>
                </span>
              </div>

              {/* New Password */}
              <div>
                <label className="block text-xs font-bold text-[#756B7D] mb-1.5">
                  Password Baru
                </label>
                <div className="relative">
                  <input
                    type={showNew ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full rounded-lg border border-[#E8E1EF] px-3.5 py-2.5 text-xs sm:text-sm focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/20 focus:outline-hidden pr-10"
                    required
                    minLength={6}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNew(!showNew)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#756B7D] hover:text-[#756B7D]"
                  >
                    {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {/* Confirm Password */}
              <div>
                <label className="block text-xs font-bold text-[#756B7D] mb-1.5">
                  Konfirmasi Password Baru
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ulangi password baru"
                  className="w-full rounded-lg border border-[#E8E1EF] px-3.5 py-2.5 text-xs sm:text-sm focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/20 focus:outline-hidden"
                  required
                  minLength={6}
                />
              </div>

              <div className="pt-2 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleResetToDefault}
                  className="text-xs font-semibold text-[#756B7D] hover:text-[#32114E] underline underline-offset-2 flex items-center gap-1.5"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Reset ke default</span>
                </button>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-full border border-[#E8E1EF] px-4 py-2 text-xs font-bold text-[#756B7D] hover:bg-[#F8F5FC]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="rounded-full bg-[#8B3FC7] px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#762EAA] disabled:opacity-50"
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

              <div className="rounded-xl bg-[#F8F5FD] border border-[#E8E1EF] p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-black text-[#241B2B]">
                  <Mail className="h-4 w-4 text-[#4B1C75]" />
                  <span>Email Pemulihan Resmi</span>
                </div>
                <p className="text-xs text-[#756B7D] leading-relaxed">
                  Jika lupa password saat login, instruksi pemulihan atau link reset akan dikirimkan ke email terdaftar di bawah ini:
                </p>
                <div className="pt-2">
                  <label className="block text-[11px] font-bold text-[#756B7D] uppercase mb-1">
                    Email Perusahaan / Leader
                  </label>
                  <input
                    type="email"
                    value={recoveryEmail}
                    onChange={(e) => setRecoveryEmail(e.target.value)}
                    className="w-full rounded-lg border border-[#E8E1EF] px-3.5 py-2 text-xs sm:text-sm bg-white focus:border-[#8B3FC7] focus:outline-hidden"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSendRecoveryLink}
                  disabled={isSendingRecovery}
                  className="mt-2 w-full rounded-lg bg-[#8B3FC7] py-2 text-xs font-bold text-white hover:bg-[#762EAA] transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>{isSendingRecovery ? 'Mengirim...' : 'Kirim Tautan Reset Password'}</span>
                </button>
              </div>

              {/* Emergency Hotline for Convention */}
              <div className="rounded-xl border border-[#E8E1EF] p-4 bg-white space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#241B2B]">
                  <Phone className="h-4 w-4 text-amber-600" />
                  <span>Bantuan Darurat Sekretariat Konvensi</span>
                </div>
                <p className="text-[11px] text-[#756B7D] leading-relaxed">
                  Apabila Circle Anda tidak dapat mengakses akun menjelang sesi judging atau penyerahan risalah, hubungi panitia:
                </p>
                <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                  <div className="rounded-lg bg-[#F8F5FD] p-2 border border-[#E8E1EF]">
                    <div className="text-[10px] text-[#756B7D] font-bold">Sekretariat AICON:</div>
                    <div className="font-bold text-[#241B2B]">Ext. 4021 / 4022</div>
                  </div>
                  <div className="rounded-lg bg-[#F8F5FD] p-2 border border-[#E8E1EF]">
                    <div className="text-[10px] text-[#756B7D] font-bold">Helpdesk QCC:</div>
                    <div className="font-bold text-[#241B2B]">qcc.help@adr-group.com</div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full bg-[#8B3FC7] px-5 py-2 text-xs font-bold text-white hover:bg-[#762EAA]"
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
