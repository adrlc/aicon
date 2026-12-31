// server/passwordRecoveryStore.ts
// Server-side WhatsApp OTP challenge & single-use reset token store for AICON 2027.
// Never exposes raw OTP codes or Fonnte API tokens to the browser.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface OtpChallengeRecord {
  circleId: string;
  participationId: string;
  circleName: string;
  unit: string;
  userId: string;
  phoneDigits: string;
  salt: string;
  otpHash: string;
  expiresAt: number;
  cooldownUntil: number;
  attemptsLeft: number;
}

export interface ResetTokenRecord {
  token: string;
  circleId: string;
  participationId: string;
  circleName: string;
  userId: string;
  expiresAt: number;
}

export const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
export const OTP_MAX_ATTEMPTS = 5;
export const RESET_TOKEN_TTL_MS = 10 * 60 * 1000; // 10 minutes

const DEFAULT_GAS_API_URL =
  'https://script.google.com/macros/s/AKfycbyOEr_cAicktZOXViD1hNSloanQzvYzMDPqYubb_Q-paPpFEgKuvrA8r-kM3X2Sp56R/exec';

export function normalizeCircleNameKey(raw: unknown): string {
  return String(raw || '')
    .trim()
    .replace(/[_\s]+/g, ' ')
    .toLowerCase();
}

export function normalizeWaPhoneId(raw: unknown): string {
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

export function maskWaPhoneDisplay(phoneDigits: string): string {
  const digits = normalizeWaPhoneId(phoneDigits);
  if (!digits) return '';
  const local = digits.startsWith('62') ? '0' + digits.slice(2) : digits;
  if (local.length <= 7) {
    return local.slice(0, 2) + '****' + local.slice(-2);
  }
  return local.slice(0, 4) + '****' + local.slice(-4);
}

export function buildOtpWaMessage(circleName: string, otpCode: string): string {
  return (
    `Halo Tim *${circleName}*,\n\n` +
    `Kode OTP pemulihan password AICON 2027 Anda adalah: *${otpCode}*\n\n` +
    `Berlaku selama 5 menit. Jangan bagikan kode ini kepada siapa pun.`
  );
}

function hashOtp(salt: string, otp: string): string {
  return crypto.createHash('sha256').update(`${salt}:${otp}`).digest('hex');
}

export function resolveServerEnvVar(rootDir: string, varName: string): string {
  const fromProc = process.env[varName];
  if (fromProc && fromProc.trim()) {
    return fromProc.trim();
  }
  // Check .env.local first, then .env (matching Vite/Next server precedence)
  for (const fileName of ['.env.local', '.env']) {
    try {
      const envPath = path.resolve(rootDir, fileName);
      if (!fs.existsSync(envPath)) continue;
      const content = fs.readFileSync(envPath, 'utf8');
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx === -1) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
        if (key === varName && val) {
          return val;
        }
      }
    } catch {
      // Ignore read errors
    }
  }
  return '';
}

export function resolveServerGasApiUrl(rootDir: string): string {
  return resolveServerEnvVar(rootDir, 'VITE_GAS_API_URL') || DEFAULT_GAS_API_URL;
}

export function resolveServerGasApiKey(rootDir: string): string {
  return resolveServerEnvVar(rootDir, 'VITE_GAS_API_KEY');
}

export function resolveServerWaGatewayConfig(rootDir: string): {
  url: string;
  token: string;
} {
  const url = resolveServerEnvVar(rootDir, 'WA_GATEWAY_URL') || 'https://api.fonnte.com/send';
  const token = resolveServerEnvVar(rootDir, 'WA_GATEWAY_TOKEN');
  return { url, token };
}

class PasswordRecoveryStore {
  private challenges = new Map<string, OtpChallengeRecord>();
  private resetTokens = new Map<string, ResetTokenRecord>();

  private cleanupExpired(): void {
    const now = Date.now();
    for (const [k, rec] of this.challenges.entries()) {
      if (rec.expiresAt <= now) {
        this.challenges.delete(k);
      }
    }
    for (const [k, rec] of this.resetTokens.entries()) {
      if (rec.expiresAt <= now) {
        this.resetTokens.delete(k);
      }
    }
  }

  public getCooldownRemainingSeconds(circleKey: string): number {
    this.cleanupExpired();
    const existing = this.challenges.get(circleKey);
    if (!existing) return 0;
    const remMs = existing.cooldownUntil - Date.now();
    return remMs > 0 ? Math.ceil(remMs / 1000) : 0;
  }

  public generateAndStageOtp(params: {
    circleKey: string;
    circleId: string;
    participationId: string;
    circleName: string;
    unit: string;
    userId: string;
    phoneDigits: string;
  }): { otpCode: string; record: OtpChallengeRecord } {
    const otpCode = String(crypto.randomInt(100000, 1000000));
    const salt = crypto.randomBytes(16).toString('hex');
    const now = Date.now();
    const record: OtpChallengeRecord = {
      circleId: params.circleId,
      participationId: params.participationId,
      circleName: params.circleName,
      unit: params.unit,
      userId: params.userId,
      phoneDigits: params.phoneDigits,
      salt,
      otpHash: hashOtp(salt, otpCode),
      expiresAt: now + OTP_TTL_MS,
      cooldownUntil: now + OTP_RESEND_COOLDOWN_MS,
      attemptsLeft: OTP_MAX_ATTEMPTS
    };
    return { otpCode, record };
  }

  public commitChallenge(circleKey: string, record: OtpChallengeRecord): void {
    this.cleanupExpired();
    this.challenges.set(circleKey, record);
  }

  public verifyOtp(
    circleKey: string,
    submittedOtp: string
  ):
    | { ok: true; resetToken: string; record: ResetTokenRecord }
    | { ok: false; code: 'OTP_EXPIRED' | 'OTP_LOCKED' | 'OTP_INVALID'; attemptsLeft?: number; error: string } {
    this.cleanupExpired();
    const record = this.challenges.get(circleKey);
    if (!record || Date.now() > record.expiresAt) {
      this.challenges.delete(circleKey);
      return {
        ok: false,
        code: 'OTP_EXPIRED',
        error: 'Kode OTP sudah kedaluwarsa. Silakan klik "Kirim Ulang OTP" untuk meminta kode baru.'
      };
    }

    if (record.attemptsLeft <= 0) {
      this.challenges.delete(circleKey);
      return {
        ok: false,
        code: 'OTP_LOCKED',
        attemptsLeft: 0,
        error: 'Batas percobaan verifikasi OTP habis (maks. 5x). Silakan klik "Kirim Ulang OTP" untuk meminta kode baru.'
      };
    }

    const cleaned = String(submittedOtp || '').replace(/[^\d]/g, '');
    const candidateHash = hashOtp(record.salt, cleaned);
    const a = Buffer.from(candidateHash, 'hex');
    const b = Buffer.from(record.otpHash, 'hex');
    const isMatch = a.length === b.length && crypto.timingSafeEqual(a, b);

    if (!isMatch) {
      record.attemptsLeft -= 1;
      if (record.attemptsLeft <= 0) {
        this.challenges.delete(circleKey);
        return {
          ok: false,
          code: 'OTP_LOCKED',
          attemptsLeft: 0,
          error: 'Kode OTP salah dan batas percobaan habis. Silakan klik "Kirim Ulang OTP" untuk meminta kode baru.'
        };
      }
      this.challenges.set(circleKey, record);
      return {
        ok: false,
        code: 'OTP_INVALID',
        attemptsLeft: record.attemptsLeft,
        error: `Kode OTP salah. Sisa percobaan: ${record.attemptsLeft}`
      };
    }

    // OTP matched: consume OTP immediately and issue single-use reset token
    this.challenges.delete(circleKey);
    const token = crypto.randomBytes(24).toString('hex');
    const resetRec: ResetTokenRecord = {
      token,
      circleId: record.circleId,
      participationId: record.participationId,
      circleName: record.circleName,
      userId: record.userId,
      expiresAt: Date.now() + RESET_TOKEN_TTL_MS
    };
    this.resetTokens.set(token, resetRec);
    return { ok: true, resetToken: token, record: resetRec };
  }

  public consumeResetToken(token: string): ResetTokenRecord | null {
    this.cleanupExpired();
    const rec = this.resetTokens.get(token);
    if (!rec || Date.now() > rec.expiresAt) {
      this.resetTokens.delete(token);
      return null;
    }
    this.resetTokens.delete(token);
    return rec;
  }

  public peekResetToken(token: string): ResetTokenRecord | null {
    this.cleanupExpired();
    const rec = this.resetTokens.get(token);
    if (!rec || Date.now() > rec.expiresAt) {
      this.resetTokens.delete(token);
      return null;
    }
    return rec;
  }
}

export const passwordRecoveryStore = new PasswordRecoveryStore();
