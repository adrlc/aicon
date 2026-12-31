// src/components/auth/PasswordRecoveryOtpModal.tsx
// 4-stage WhatsApp OTP password recovery modal for Circle accounts (reuses Fonnte WA Gateway).

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Info,
  Loader2,
  Phone,
  Send,
  Users,
  X
} from 'lucide-react';
import {
  lookupCircleForRecovery,
  normalizeWaPhoneClient,
  resetRecoveryPassword,
  sendRecoveryOtp,
  verifyRecoveryOtp,
  type RecoveryLookupData
} from '../../services/passwordRecoveryService';
import { useToast } from '../../context/ToastContext';

interface PasswordRecoveryOtpModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

type RecoveryStep = 1 | 2 | 3 | 4;

const EMPTY_OTP = ['', '', '', '', '', ''];

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function evaluatePasswordStrength(pw: string): {
  level: 0 | 1 | 2 | 3;
  label: string;
  colorClass: string;
  textClass: string;
} {
  if (!pw) {
    return { level: 0, label: '', colorClass: 'bg-[#E8E1EF]', textClass: 'text-[#756B7D]' };
  }
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 8 && /[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/[0-9]/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score += 1;

  if (score <= 1) {
    return {
      level: 1,
      label: pw.length < 6 ? 'Terlalu pendek' : 'Cukup',
      colorClass: pw.length < 6 ? 'bg-[#DC2626]' : 'bg-[#D97706]',
      textClass: pw.length < 6 ? 'text-[#DC2626]' : 'text-[#D97706]'
    };
  }
  if (score === 2) {
    return {
      level: 2,
      label: 'Baik',
      colorClass: 'bg-[#6D28D9]',
      textClass: 'text-[#6D28D9]'
    };
  }
  return {
    level: 3,
    label: 'Kuat',
    colorClass: 'bg-[#059669]',
    textClass: 'text-[#059669]'
  };
}

export const PasswordRecoveryOtpModal: React.FC<PasswordRecoveryOtpModalProps> = ({
  isOpen,
  onClose,
  onSuccess
}) => {
  const { showToast } = useToast();
  const [step, setStep] = useState<RecoveryStep>(1);

  // Step 1A: Nama Circle
  const [circleNameInput, setCircleNameInput] = useState('');
  const [isCheckingCircle, setIsCheckingCircle] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  // Step 1B: Circle Found & WhatsApp Input
  const [matchedCircle, setMatchedCircle] = useState<RecoveryLookupData | null>(null);
  const [phoneInput, setPhoneInput] = useState('');
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  // Step 2: 6-digit OTP Verification
  const [otpDigits, setOtpDigits] = useState<string[]>(EMPTY_OTP);
  const [maskedSentPhone, setMaskedSentPhone] = useState('');
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(0);
  const [resendCooldownLeft, setResendCooldownLeft] = useState(0);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [isResendingOtp, setIsResendingOtp] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [otpLockedOrExpired, setOtpLockedOrExpired] = useState(false);
  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  // Step 3: Reset Password
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  // Reset all state cleanly whenever modal closes
  useEffect(() => {
    if (!isOpen) {
      setStep(1);
      setCircleNameInput('');
      setIsCheckingCircle(false);
      setLookupError(null);
      setMatchedCircle(null);
      setPhoneInput('');
      setIsSendingOtp(false);
      setSendError(null);
      setOtpDigits(EMPTY_OTP);
      setMaskedSentPhone('');
      setOtpSecondsLeft(0);
      setResendCooldownLeft(0);
      setIsVerifyingOtp(false);
      setIsResendingOtp(false);
      setVerifyError(null);
      setOtpLockedOrExpired(false);
      setResetToken('');
      setNewPassword('');
      setConfirmPassword('');
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      setIsSavingPassword(false);
      setResetError(null);
    }
  }, [isOpen]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Countdown timers on Step 3 (OTP verification)
  useEffect(() => {
    if (!isOpen || step !== 3) return;
    if (otpSecondsLeft <= 0 && resendCooldownLeft <= 0) return;

    const timer = window.setInterval(() => {
      setOtpSecondsLeft((prev) => {
        if (prev <= 1) {
          setOtpLockedOrExpired(true);
          return 0;
        }
        return prev - 1;
      });
      setResendCooldownLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isOpen, step, otpSecondsLeft, resendCooldownLeft]);

  // Auto-focus first OTP box when entering Step 3
  useEffect(() => {
    if (isOpen && step === 3) {
      const id = window.setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 60);
      return () => window.clearTimeout(id);
    }
  }, [isOpen, step]);

  const otpJoined = useMemo(() => otpDigits.join(''), [otpDigits]);
  const normalizedPhoneInput = useMemo(() => normalizeWaPhoneClient(phoneInput), [phoneInput]);
  const isPhoneValid = Boolean(normalizedPhoneInput);
  const passwordStrength = useMemo(() => evaluatePasswordStrength(newPassword), [newPassword]);
  const isPasswordLengthValid = newPassword.length >= 6;
  const isConfirmMatch = confirmPassword.length > 0 && newPassword === confirmPassword;
  const showMismatchError = confirmPassword.length > 0 && newPassword !== confirmPassword;

  if (!isOpen) return null;

  const progressWidthClass =
    step === 1 ? 'w-1/4' : step === 2 ? 'w-2/4' : step === 3 ? 'w-3/4' : 'w-full';

  // --- Handlers ---

  const handleLookupCircle = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = circleNameInput.trim();
    if (!trimmed || isCheckingCircle) return;

    setLookupError(null);
    setIsCheckingCircle(true);
    try {
      const res = await lookupCircleForRecovery(trimmed);
      if (!res.ok || !res.data?.found) {
        setLookupError(
          res.error || 'Nama Circle tidak ditemukan. Pastikan penulisan sesuai data terdaftar.'
        );
        return;
      }
      setMatchedCircle(res.data);
      setSendError(null);
      setStep(2);
    } catch {
      setLookupError('Gagal menghubungi server untuk memeriksa Nama Circle. Silakan coba lagi.');
    } finally {
      setIsCheckingCircle(false);
    }
  };

  const handleChangeCircle = () => {
    setMatchedCircle(null);
    setPhoneInput('');
    setSendError(null);
    setLookupError(null);
    setStep(1);
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchedCircle || isSendingOtp) return;

    const normalized = normalizeWaPhoneClient(phoneInput);
    if (!normalized) {
      const errMsg =
        'Format No. WhatsApp tidak valid. Gunakan format 08xxx, +628xxx, atau 628xxx (10–15 digit).';
      setSendError(errMsg);
      showToast(errMsg, 'error', 4000);
      return;
    }

    setSendError(null);
    setIsSendingOtp(true);
    try {
      const res = await sendRecoveryOtp({
        circleId: matchedCircle.circleId,
        circleName: matchedCircle.circleName,
        phone: normalized
      });
      if (!res.ok || !res.data?.sent) {
        if (res.code === 'OTP_COOLDOWN' && res.cooldownRemainingSeconds) {
          setResendCooldownLeft(res.cooldownRemainingSeconds);
        }
        const errMsg =
          res.error || 'Gagal mengirim kode OTP melalui WhatsApp. Silakan coba lagi.';
        setSendError(errMsg);
        showToast(errMsg, res.code === 'OTP_COOLDOWN' ? 'warning' : 'error', 4000);
        return;
      }

      const displayPhone = res.data.maskedPhone || phoneInput.trim();
      setMaskedSentPhone(displayPhone);
      setOtpDigits(EMPTY_OTP);
      setVerifyError(null);
      setOtpLockedOrExpired(false);
      setOtpSecondsLeft(res.data.expiresInSeconds || 300);
      setResendCooldownLeft(res.data.resendCooldownSeconds || 60);
      showToast(`Kode OTP berhasil dikirim ke WhatsApp ${displayPhone}.`, 'success', 4000);
      setStep(3);
    } catch {
      const errMsg = 'Gagal menghubungi layanan pengiriman OTP. Periksa koneksi Anda.';
      setSendError(errMsg);
      showToast(errMsg, 'error', 4000);
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleResendOtp = async () => {
    if (!matchedCircle || resendCooldownLeft > 0 || isResendingOtp) return;
    const normalized = normalizeWaPhoneClient(phoneInput);
    if (!normalized) {
      setStep(2);
      return;
    }

    setVerifyError(null);
    setIsResendingOtp(true);
    try {
      const res = await sendRecoveryOtp({
        circleId: matchedCircle.circleId,
        circleName: matchedCircle.circleName,
        phone: normalized
      });
      if (!res.ok || !res.data?.sent) {
        if (res.code === 'OTP_COOLDOWN' && res.cooldownRemainingSeconds) {
          setResendCooldownLeft(res.cooldownRemainingSeconds);
        }
        const errMsg = res.error || 'Gagal mengirim ulang kode OTP.';
        setVerifyError(errMsg);
        showToast(errMsg, res.code === 'OTP_COOLDOWN' ? 'warning' : 'error', 4000);
        return;
      }

      const displayPhone = res.data.maskedPhone || phoneInput.trim();
      setMaskedSentPhone(displayPhone);
      setOtpDigits(EMPTY_OTP);
      setOtpLockedOrExpired(false);
      setOtpSecondsLeft(res.data.expiresInSeconds || 300);
      setResendCooldownLeft(res.data.resendCooldownSeconds || 60);
      showToast(`Kode OTP baru berhasil dikirim ke WhatsApp ${displayPhone}.`, 'success', 4000);
      window.setTimeout(() => otpInputRefs.current[0]?.focus(), 50);
    } catch {
      const errMsg = 'Gagal menghubungi layanan pengiriman OTP. Silakan coba lagi.';
      setVerifyError(errMsg);
      showToast(errMsg, 'error', 4000);
    } finally {
      setIsResendingOtp(false);
    }
  };

  const handleOtpDigitChange = (index: number, rawVal: string) => {
    const digitsOnly = rawVal.replace(/[^\d]/g, '');
    if (!digitsOnly) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      setVerifyError(null);
      return;
    }

    // Handle multi-digit paste/autofill directly into a single input
    if (digitsOnly.length > 1) {
      const next = [...otpDigits];
      for (let i = 0; i < 6; i++) {
        if (index + i < 6 && digitsOnly[i]) {
          next[index + i] = digitsOnly[i];
        }
      }
      setOtpDigits(next);
      setVerifyError(null);
      const focusIdx = Math.min(5, index + digitsOnly.length - 1);
      otpInputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[index] = digitsOnly;
    setOtpDigits(next);
    setVerifyError(null);
    if (index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (otpDigits[index]) {
        const next = [...otpDigits];
        next[index] = '';
        setOtpDigits(next);
        setVerifyError(null);
      } else if (index > 0) {
        const next = [...otpDigits];
        next[index - 1] = '';
        setOtpDigits(next);
        setVerifyError(null);
        otpInputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/[^\d]/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const next = EMPTY_OTP.map((_, i) => pasted[i] || '');
    setOtpDigits(next);
    setVerifyError(null);
    const focusIdx = Math.min(5, Math.max(0, pasted.length - 1));
    otpInputRefs.current[focusIdx]?.focus();
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchedCircle || otpJoined.length !== 6 || isVerifyingOtp) return;
    if (otpSecondsLeft <= 0) {
      setOtpLockedOrExpired(true);
      setVerifyError(
        'Kode OTP sudah kedaluwarsa. Silakan klik "Kirim Ulang OTP" untuk meminta kode baru.'
      );
      return;
    }

    setVerifyError(null);
    setIsVerifyingOtp(true);
    try {
      const res = await verifyRecoveryOtp({
        circleId: matchedCircle.circleId,
        circleName: matchedCircle.circleName,
        otp: otpJoined
      });
      if (!res.ok || !res.data?.verified || !res.data.resetToken) {
        if (res.code === 'OTP_EXPIRED' || res.code === 'OTP_LOCKED') {
          setOtpLockedOrExpired(true);
        }
        setVerifyError(res.error || 'Kode OTP tidak valid. Silakan periksa kembali.');
        return;
      }

      setResetToken(res.data.resetToken);
      setNewPassword('');
      setConfirmPassword('');
      setResetError(null);
      setStep(4);
    } catch {
      setVerifyError('Gagal memverifikasi kode OTP. Silakan coba lagi.');
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleSaveNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingPassword) return;
    if (!isPasswordLengthValid) {
      setResetError('Password baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetError('Konfirmasi password baru tidak cocok.');
      return;
    }

    setResetError(null);
    setIsSavingPassword(true);
    try {
      const res = await resetRecoveryPassword({
        resetToken,
        newPassword,
        confirmPassword
      });
      if (!res.ok || !res.data?.updated) {
        setResetError(res.error || 'Gagal menyimpan password baru. Silakan coba lagi.');
        return;
      }

      const successMsg =
        res.data.message ||
        'Password berhasil diperbarui. Silakan login dengan password baru.';
      onClose();
      onSuccess(successMsg);
    } catch {
      setResetError('Gagal menghubungi server untuk menyimpan password baru.');
    } finally {
      setIsSavingPassword(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="forgot-password-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#241B2B]/55 backdrop-blur-[2px] p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#DDD4E8] bg-white shadow-[0_24px_60px_-12px_rgba(42,18,66,0.28)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Purple Progress Bar */}
        <div className="w-full h-1.5 bg-[#F3EEF8]">
          <div
            className={`h-full bg-[#4B1C75] transition-all duration-300 ${
              step < 4 ? 'rounded-r-full' : ''
            } ${progressWidthClass}`}
          />
        </div>

        <div className="p-5 sm:p-6">
          {/* Header Row: Step Indicator & Close Button */}
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#4B1C75]">
                Langkah {step} dari 4
              </span>
              {step === 2 && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#F3EFF8] text-[#4A1D7E] border border-[#D6C9E8]">
                  Circle Ditemukan
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 -mr-1 text-[#756B7D] hover:bg-[#F6F4FA] hover:text-[#241B2B] transition-colors cursor-pointer"
              aria-label="Tutup dialog pemulihan password"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* =========================================================
              KONDISI 1A — INPUT NAMA CIRCLE
          ========================================================== */}
          {step === 1 && (
            <form onSubmit={handleLookupCircle} className="space-y-4">
              <div>
                <h2
                  id="forgot-password-title"
                  className="text-lg font-bold text-[#1E1926] leading-tight"
                >
                  Pemulihan Password
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-[#6B6478] leading-relaxed">
                  Masukkan Nama Circle terdaftar untuk memverifikasi akun Anda.
                </p>
              </div>

              <div>
                <label
                  htmlFor="recovery-circle-name"
                  className="mb-1.5 flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#1E1926]"
                >
                  <Users className="h-4 w-4 text-[#4B1C75]" />
                  <span>Nama Circle</span>
                </label>
                <input
                  id="recovery-circle-name"
                  type="text"
                  autoFocus
                  value={circleNameInput}
                  onChange={(e) => {
                    setCircleNameInput(e.target.value);
                    if (lookupError) setLookupError(null);
                  }}
                  placeholder="Contoh: QCC Prima Jaya"
                  className={`h-11 w-full rounded-xl border px-3.5 text-sm text-[#1E1926] placeholder-[#9A93A6] focus:outline-none focus:ring-2 transition-colors ${
                    lookupError
                      ? 'border-[#DC2626] bg-[#FEF2F2] focus:border-[#DC2626] focus:ring-[#DC2626]/15'
                      : 'border-[#DDD4E8] bg-[#F6F4FA] focus:border-[#4B1C75] focus:bg-white focus:ring-[#4B1C75]/15'
                  }`}
                />
                <p className="mt-2 flex items-center gap-1.5 text-[11.5px] text-[#6B6478]">
                  <Info className="h-3.5 w-3.5 shrink-0 text-[#4B1C75]" />
                  <span>Pemulihan mandiri OTP WA khusus untuk akun Circle.</span>
                </p>
              </div>

              {lookupError && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 flex items-start gap-2.5"
                >
                  <AlertCircle className="h-4 w-4 text-[#DC2626] shrink-0 mt-0.5" />
                  <p className="text-xs font-medium text-[#DC2626] leading-relaxed">
                    {lookupError}
                  </p>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full border border-[#DDD4E8] bg-white hover:bg-[#F6F4FA] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#4B1C75] transition-colors cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={!circleNameInput.trim() || isCheckingCircle}
                  className="inline-flex items-center gap-2 rounded-full bg-[#4B1C75] hover:bg-[#3B1859] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-sm transition-colors disabled:bg-[#DDD4E8] disabled:text-white disabled:shadow-none disabled:cursor-not-allowed cursor-pointer"
                >
                  {isCheckingCircle && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{isCheckingCircle ? 'Memeriksa...' : 'Cek Nama Circle'}</span>
                </button>
              </div>
            </form>
          )}

          {/* =========================================================
              KONDISI 1B — CIRCLE DITEMUKAN & INPUT NO. WHATSAPP
          ========================================================== */}
          {step === 2 && matchedCircle && (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div>
                <h2
                  id="forgot-password-title"
                  className="text-lg font-bold text-[#1E1926] leading-tight"
                >
                  Kirim Kode OTP WhatsApp
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-[#6B6478] leading-relaxed">
                  Masukkan nomor WhatsApp aktif untuk menerima kode OTP pemulihan password.
                </p>
              </div>

              {/* Locked Circle Name + Ganti button */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-[#6B6478]">Nama Circle</label>
                  <button
                    type="button"
                    onClick={handleChangeCircle}
                    className="text-xs font-semibold text-[#4B1C75] hover:underline cursor-pointer"
                  >
                    Ganti
                  </button>
                </div>
                <input
                  type="text"
                  readOnly
                  value={matchedCircle.circleName}
                  className="w-full rounded-xl border border-[#DDD4E8] bg-[#F5F4F8] px-3.5 py-2.5 text-sm font-semibold text-[#1E1926] focus:outline-none"
                />
              </div>

              {/* Confirmation Card — Purple Ube & Neutral Gray Palette */}
              <div className="rounded-xl border border-[#D6C9E8] bg-[#F3EFF8] p-3 flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-[#4A1D7E] shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed">
                  <p className="font-bold text-[#4A1D7E]">Circle Ditemukan</p>
                  <p className="text-[#5B3E82] mt-0.5">
                    {matchedCircle.unit ? `Unit: ${matchedCircle.unit} • ` : ''}
                    ID: {matchedCircle.circleId || '-'}
                  </p>
                </div>
              </div>

              {/* WhatsApp Phone Input */}
              <div>
                <label
                  htmlFor="recovery-wa-phone"
                  className="mb-1.5 flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#1E1926]"
                >
                  <Phone className="h-4 w-4 text-[#4B1C75]" />
                  <span>No. WhatsApp</span>
                </label>
                <div
                  className={`flex items-stretch rounded-xl border overflow-hidden transition-colors focus-within:ring-2 ${
                    sendError
                      ? 'border-[#DC2626] bg-[#FEF2F2] focus-within:border-[#DC2626] focus-within:ring-[#DC2626]/15'
                      : 'border-[#DDD4E8] bg-[#F6F4FA] focus-within:border-[#4B1C75] focus-within:bg-white focus-within:ring-[#4B1C75]/15'
                  }`}
                >
                  <span className="px-3 flex items-center text-xs font-semibold text-[#6B6478] bg-white/80 border-r border-[#DDD4E8] whitespace-nowrap">
                    ID (+62) / 08
                  </span>
                  <input
                    id="recovery-wa-phone"
                    type="tel"
                    inputMode="tel"
                    autoFocus
                    value={phoneInput}
                    onChange={(e) => {
                      const cleaned = e.target.value.replace(/[^\d+\s-]/g, '');
                      setPhoneInput(cleaned);
                      if (sendError) setSendError(null);
                    }}
                    placeholder="Contoh: 081234567890"
                    className="w-full px-3.5 py-2.5 bg-transparent text-sm font-semibold text-[#1E1926] placeholder:font-normal placeholder:text-[#9A93A6] focus:outline-none"
                  />
                </div>
                <p className="mt-1.5 text-[11px] text-[#6B6478]">
                  Format 08xxx, +628xxx, atau 628xxx akan dinormalisasi otomatis ke 628xxx.
                </p>
              </div>

              {sendError && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 flex items-start gap-2.5"
                >
                  <AlertCircle className="h-4 w-4 text-[#DC2626] shrink-0 mt-0.5" />
                  <p className="text-xs font-medium text-[#DC2626] leading-relaxed">{sendError}</p>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full border border-[#DDD4E8] bg-white hover:bg-[#F6F4FA] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#4B1C75] transition-colors cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={!isPhoneValid || isSendingOtp}
                  className="inline-flex items-center gap-2 rounded-full bg-[#4A1D7E] hover:bg-[#3B1859] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-sm transition-colors disabled:bg-[#DDD4E8] disabled:text-white disabled:shadow-none disabled:cursor-not-allowed cursor-pointer"
                >
                  {isSendingOtp ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  <span>{isSendingOtp ? 'Mengirim OTP...' : 'Kirim Kode OTP'}</span>
                </button>
              </div>
            </form>
          )}

          {/* =========================================================
              KONDISI 2 — INPUT & VERIFIKASI KODE OTP (6 KOTAK)
          ========================================================== */}
          {step === 3 && matchedCircle && (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div>
                <h2
                  id="forgot-password-title"
                  className="text-lg font-bold text-[#1E1926] leading-tight"
                >
                  Verifikasi Kode OTP
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-[#6B6478] leading-relaxed">
                  Kode 6 digit telah dikirim ke WhatsApp{' '}
                  <strong className="text-[#1E1926]">{maskedSentPhone}</strong>.
                </p>
              </div>

              {/* Badge Fonnte */}
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[11px] font-semibold text-[#059669]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#059669]" />
                <span>Terkirim otomatis via Fonnte WA</span>
              </div>

              {/* 6 Separate OTP Boxes */}
              <div
                className="grid grid-cols-6 gap-2 sm:gap-2.5 pt-1"
                aria-label="Input 6 digit kode OTP"
              >
                {otpDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      otpInputRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                    aria-label={`Digit OTP ke-${idx + 1}`}
                    value={digit}
                    onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                    onPaste={handleOtpPaste}
                    className={`h-12 sm:h-14 w-full rounded-xl border text-center text-lg sm:text-xl font-bold text-[#1E1926] transition-all focus:outline-none focus:ring-2 ${
                      verifyError
                        ? 'border-[#DC2626] bg-[#FEF2F2] focus:border-[#DC2626] focus:ring-[#DC2626]/15'
                        : 'border-[#DDD4E8] bg-[#F6F4FA] focus:border-[#4B1C75] focus:bg-white focus:ring-[#4B1C75]/15'
                    }`}
                  />
                ))}
              </div>

              {/* Expiry Countdown & Resend Cooldown */}
              <div className="flex items-center justify-between gap-2 text-xs">
                <span
                  className={`inline-flex items-center gap-1.5 ${
                    otpSecondsLeft <= 0 ? 'text-[#DC2626] font-semibold' : 'text-[#6B6478]'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5 shrink-0 text-[#4B1C75]" />
                  {otpSecondsLeft > 0 ? (
                    <>
                      Berlaku selama{' '}
                      <strong className="text-[#1E1926] tabular-nums">
                        {formatCountdown(otpSecondsLeft)}
                      </strong>
                    </>
                  ) : (
                    <span>Kode OTP kedaluwarsa</span>
                  )}
                </span>

                <button
                  type="button"
                  disabled={resendCooldownLeft > 0 || isResendingOtp}
                  onClick={() => void handleResendOtp()}
                  className="font-semibold text-[#4B1C75] hover:underline disabled:text-[#9A93A6] disabled:no-underline disabled:cursor-not-allowed cursor-pointer tabular-nums"
                >
                  {isResendingOtp
                    ? 'Mengirim...'
                    : resendCooldownLeft > 0
                      ? `Kirim Ulang OTP (${resendCooldownLeft}d)`
                      : 'Kirim Ulang OTP'}
                </button>
              </div>

              {verifyError && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 flex items-start gap-2.5"
                >
                  <AlertCircle className="h-4 w-4 text-[#DC2626] shrink-0 mt-0.5" />
                  <p className="text-xs font-medium text-[#DC2626] leading-relaxed">
                    {verifyError}
                  </p>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setVerifyError(null);
                    setStep(2);
                  }}
                  className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-[#6B6478] hover:text-[#4B1C75] transition-colors cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Kembali</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-full border border-[#DDD4E8] bg-white hover:bg-[#F6F4FA] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#4B1C75] transition-colors cursor-pointer"
                  >
                    Tutup
                  </button>
                  <button
                    type="submit"
                    disabled={otpJoined.length !== 6 || isVerifyingOtp || otpLockedOrExpired}
                    className="inline-flex items-center gap-2 rounded-full bg-[#4B1C75] hover:bg-[#3B1859] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-sm transition-colors disabled:bg-[#DDD4E8] disabled:text-white disabled:shadow-none disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isVerifyingOtp && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>{isVerifyingOtp ? 'Memverifikasi...' : 'Verifikasi Kode'}</span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* =========================================================
              KONDISI 3 — RESET PASSWORD BARU
          ========================================================== */}
          {step === 4 && matchedCircle && (
            <form onSubmit={handleSaveNewPassword} className="space-y-4">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[11px] font-semibold text-[#059669] mb-2.5">
                  <Check className="h-3.5 w-3.5" />
                  <span>Kode OTP terverifikasi • {matchedCircle.circleName}</span>
                </div>
                <h2
                  id="forgot-password-title"
                  className="text-lg font-bold text-[#1E1926] leading-tight"
                >
                  Buat Password Baru
                </h2>
              </div>

              {/* Password Baru */}
              <div>
                <label
                  htmlFor="recovery-new-password"
                  className="block text-xs sm:text-sm font-semibold text-[#1E1926] mb-1.5"
                >
                  Password Baru
                </label>
                <div className="relative">
                  <input
                    id="recovery-new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    autoFocus
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (resetError) setResetError(null);
                    }}
                    placeholder="Minimal 6 karakter"
                    className="h-11 w-full rounded-xl border border-[#DDD4E8] bg-[#F6F4FA] pl-3.5 pr-11 text-sm text-[#1E1926] placeholder-[#9A93A6] focus:border-[#4B1C75] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#4B1C75]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    aria-label={
                      showNewPassword ? 'Sembunyikan password baru' : 'Tampilkan password baru'
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B6478] hover:text-[#4B1C75] cursor-pointer"
                  >
                    {showNewPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>

                {newPassword.length > 0 && (
                  <div className="mt-2 flex items-center gap-2">
                    <div className="flex-1 grid grid-cols-3 gap-1">
                      {[1, 2, 3].map((bar) => (
                        <div
                          key={bar}
                          className={`h-1.5 rounded-full transition-colors ${
                            passwordStrength.level >= bar
                              ? passwordStrength.colorClass
                              : 'bg-[#E8E1EF]'
                          }`}
                        />
                      ))}
                    </div>
                    <span className={`text-[11px] font-semibold ${passwordStrength.textClass}`}>
                      {passwordStrength.label}
                    </span>
                  </div>
                )}
              </div>

              {/* Konfirmasi Password Baru */}
              <div>
                <label
                  htmlFor="recovery-confirm-password"
                  className="block text-xs sm:text-sm font-semibold text-[#1E1926] mb-1.5"
                >
                  Konfirmasi Password Baru
                </label>
                <div className="relative">
                  <input
                    id="recovery-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (resetError) setResetError(null);
                    }}
                    placeholder="Ulangi password baru"
                    className={`h-11 w-full rounded-xl border pl-3.5 pr-11 text-sm text-[#1E1926] placeholder-[#9A93A6] focus:outline-none focus:ring-2 ${
                      showMismatchError
                        ? 'border-[#DC2626] bg-[#FEF2F2] focus:border-[#DC2626] focus:ring-[#DC2626]/15'
                        : 'border-[#DDD4E8] bg-[#F6F4FA] focus:border-[#4B1C75] focus:bg-white focus:ring-[#4B1C75]/15'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    aria-label={
                      showConfirmPassword
                        ? 'Sembunyikan konfirmasi password'
                        : 'Tampilkan konfirmasi password'
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B6478] hover:text-[#4B1C75] cursor-pointer"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>

                {showMismatchError && (
                  <p className="mt-1 text-xs font-medium text-[#DC2626]">
                    Konfirmasi password tidak cocok.
                  </p>
                )}
                {isConfirmMatch && isPasswordLengthValid && (
                  <p className="mt-1 text-xs font-medium text-[#059669]">Password cocok</p>
                )}
              </div>

              {/* Validation Checklist */}
              <div className="rounded-xl border border-[#DDD4E8]/80 bg-[#F5F4F8] px-3 py-2.5 flex flex-wrap gap-x-5 gap-y-1 text-xs font-medium">
                <span
                  className={isPasswordLengthValid ? 'text-[#059669]' : 'text-[#6B6478]'}
                >
                  {isPasswordLengthValid ? '✓' : '•'} Minimal 6 karakter
                </span>
                <span className={isConfirmMatch ? 'text-[#059669]' : 'text-[#6B6478]'}>
                  {isConfirmMatch ? '✓' : '•'} Konfirmasi password sama
                </span>
              </div>

              {resetError && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 flex items-start gap-2.5"
                >
                  <AlertCircle className="h-4 w-4 text-[#DC2626] shrink-0 mt-0.5" />
                  <p className="text-xs font-medium text-[#DC2626] leading-relaxed">
                    {resetError}
                  </p>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full border border-[#DDD4E8] bg-white hover:bg-[#F6F4FA] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#4B1C75] transition-colors cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={!isPasswordLengthValid || !isConfirmMatch || isSavingPassword}
                  className="inline-flex items-center gap-2 rounded-full bg-[#4B1C75] hover:bg-[#3B1859] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-sm transition-colors disabled:bg-[#DDD4E8] disabled:text-white disabled:shadow-none disabled:cursor-not-allowed cursor-pointer"
                >
                  {isSavingPassword && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{isSavingPassword ? 'Menyimpan...' : 'Simpan Password Baru'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default PasswordRecoveryOtpModal;
