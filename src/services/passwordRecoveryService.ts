// src/services/passwordRecoveryService.ts
// Client service for Circle WhatsApp OTP password recovery.
// Calls server-side /api/auth/recovery/* (with automatic fallback to GAS auth.recovery* actions)
// so Fonnte tokens and raw OTP codes are never exposed to the browser.

import { getGasApiUrl } from './gasApi';

export interface RecoveryLookupData {
  found: boolean;
  circleId: string;
  participationId: string;
  circleName: string;
  unit: string;
  departemen: string;
}

export interface RecoverySendOtpData {
  sent: boolean;
  maskedPhone: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
  provider?: string;
}

export interface RecoveryVerifyOtpData {
  verified: boolean;
  resetToken: string;
  circleId: string;
  circleName: string;
}

export interface RecoveryResetPasswordData {
  updated: boolean;
  message: string;
}

export interface RecoveryApiResponse<T> {
  ok: boolean;
  data?: T;
  error?: string;
  code?: string;
  attemptsLeft?: number;
  cooldownRemainingSeconds?: number;
}

/**
 * Normalizes Indonesian WhatsApp phone input (08xxx / +628xxx / 628xxx) into 628xxx digits.
 * Returns empty string if invalid.
 */
export function normalizeWaPhoneClient(raw: string): string {
  let digits = String(raw || '').replace(/[^\d]/g, '').trim();
  if (!digits) return '';
  if (digits.startsWith('0')) {
    digits = '62' + digits.slice(1);
  } else if (digits.startsWith('8')) {
    digits = '62' + digits;
  }
  if (!digits.startsWith('62') || digits.length < 10 || digits.length > 15) {
    return '';
  }
  return digits;
}

async function callDirectGasRecovery<T>(
  action: string,
  payload: Record<string, unknown>
): Promise<RecoveryApiResponse<T>> {
  const gasUrl = getGasApiUrl();
  if (!gasUrl) {
    return {
      ok: false,
      error: 'Layanan backend belum terkonfigurasi. Hubungi Committee HC.'
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      redirect: 'follow',
      signal: controller.signal,
      body: JSON.stringify({ action, payload })
    });
    const text = await res.text();
    return JSON.parse(text) as RecoveryApiResponse<T>;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, error: 'Koneksi ke server melebihi batas waktu. Silakan coba lagi.' };
    }
    return {
      ok: false,
      error: 'Gagal terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.'
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

async function postRecoveryEndpoint<T>(
  endpoint: string,
  gasAction: string,
  payload: Record<string, unknown>
): Promise<RecoveryApiResponse<T>> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify(payload)
    });

    // If running on static hosting without Express /api/auth/recovery/* routes, fallback to GAS
    if (res.status === 404 || res.status === 405) {
      return callDirectGasRecovery<T>(gasAction, payload);
    }

    const text = await res.text();
    try {
      return JSON.parse(text) as RecoveryApiResponse<T>;
    } catch {
      return callDirectGasRecovery<T>(gasAction, payload);
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, error: 'Permintaan melebihi batas waktu. Silakan coba lagi.' };
    }
    return callDirectGasRecovery<T>(gasAction, payload);
  } finally {
    clearTimeout(timeoutId);
  }
}

export function lookupCircleForRecovery(
  circleName: string
): Promise<RecoveryApiResponse<RecoveryLookupData>> {
  return postRecoveryEndpoint<RecoveryLookupData>(
    '/api/auth/recovery/lookup',
    'auth.recoveryLookupCircle',
    { circleName: circleName.trim() }
  );
}

export function sendRecoveryOtp(params: {
  circleId: string;
  circleName: string;
  phone: string;
}): Promise<RecoveryApiResponse<RecoverySendOtpData>> {
  return postRecoveryEndpoint<RecoverySendOtpData>(
    '/api/auth/recovery/send-otp',
    'auth.recoverySendOtp',
    {
      circleId: params.circleId,
      circleName: params.circleName,
      phone: normalizeWaPhoneClient(params.phone) || params.phone.trim()
    }
  );
}

export function verifyRecoveryOtp(params: {
  circleId: string;
  circleName: string;
  otp: string;
}): Promise<RecoveryApiResponse<RecoveryVerifyOtpData>> {
  return postRecoveryEndpoint<RecoveryVerifyOtpData>(
    '/api/auth/recovery/verify-otp',
    'auth.recoveryVerifyOtp',
    {
      circleId: params.circleId,
      circleName: params.circleName,
      otp: params.otp.replace(/[^\d]/g, '')
    }
  );
}

export function resetRecoveryPassword(params: {
  resetToken: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<RecoveryApiResponse<RecoveryResetPasswordData>> {
  return postRecoveryEndpoint<RecoveryResetPasswordData>(
    '/api/auth/recovery/reset-password',
    'auth.recoveryResetPassword',
    params
  );
}
