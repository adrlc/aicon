// server/faqDeveloperAuth.ts
// Server-side Developer-Only authentication & signed Bearer tokens for AICON 2027 FAQ Management.
// Strictly separated from all 4 business workspace roles (Circle, Facilitator, BU Committee, HC Pusat).
// - Priority 1: process.env.FAQ_DEVELOPER_PASSCODE (if configured, overrides & locks setup)
// - Priority 2: One-time atomic first-run developer claim stored as scrypt + random salt hash in SQLite
// - Tokens use HMAC-SHA256 with distinct scope 'faq_developer' verified via crypto.timingSafeEqual.

import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { FaqDeveloperAuthStatus } from '../src/types/faq.ts';

const EPHEMERAL_DEV_SIGNING_SECRET = crypto.randomBytes(32).toString('hex');
const DEV_SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 hours
const MIN_PASSCODE_LENGTH = 10;

export interface DeveloperSessionPayload {
  scope: 'faq_developer';
  developerId: string;
  developerName: string;
  iat: number;
  exp: number;
}

interface StoredDevAuthRow {
  id: number;
  developer_name: string;
  password_salt: string;
  password_hash: string;
  claimed_at: string;
  updated_at: string;
}

function getSigningSecret(): string {
  const configured = String(
    process.env.FAQ_DEVELOPER_SESSION_SECRET ||
      process.env.GUIDED_TOUR_SESSION_SECRET ||
      ''
  ).trim();
  return configured.length >= 16 ? configured : EPHEMERAL_DEV_SIGNING_SECRET;
}

function getEnvDeveloperPasscode(): string {
  return String(process.env.FAQ_DEVELOPER_PASSCODE || '').trim();
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input: string): string {
  const padded =
    input.replace(/-/g, '+').replace(/_/g, '/') +
    '='.repeat((4 - (input.length % 4)) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

function signSegment(encodedPayload: string): string {
  const hmac = crypto.createHmac('sha256', getSigningSecret());
  hmac.update(`faq-dev-v1:${encodedPayload}`);
  return base64UrlEncode(hmac.digest());
}

function hashPasscodeWithScrypt(passcode: string, saltHex: string): string {
  const derived = crypto.scryptSync(passcode, saltHex, 64);
  return derived.toString('hex');
}

function constantTimeCompareStrings(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function readStoredDeveloperRow(db: DatabaseSync): StoredDevAuthRow | null {
  const row = db
    .prepare(
      'SELECT id, developer_name, password_salt, password_hash, claimed_at, updated_at FROM faq_developer_auth WHERE id = 1 LIMIT 1'
    )
    .get() as StoredDevAuthRow | undefined;
  return row || null;
}

export function issueDeveloperSessionToken(params: {
  developerId: string;
  developerName: string;
}): { token: string; payload: DeveloperSessionPayload } {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: DeveloperSessionPayload = {
    scope: 'faq_developer',
    developerId: String(params.developerId || 'dev-aicon').trim().slice(0, 80),
    developerName: String(params.developerName || 'Developer AICON 2027').trim().slice(0, 120),
    iat: nowSec,
    exp: nowSec + DEV_SESSION_TTL_SECONDS
  };

  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = signSegment(encodedPayload);
  return {
    token: `${encodedPayload}.${signature}`,
    payload
  };
}

export function verifyDeveloperSessionToken(
  authorizationHeader?: string | null
): DeveloperSessionPayload | null {
  const raw = String(authorizationHeader || '').trim();
  if (!raw.startsWith('Bearer ')) return null;
  const token = raw.slice('Bearer '.length).trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1) return null;

  const encodedPayload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  const expectedSig = signSegment(encodedPayload);

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(encodedPayload)) as Partial<DeveloperSessionPayload>;
    if (
      !parsed ||
      parsed.scope !== 'faq_developer' ||
      typeof parsed.developerId !== 'string' ||
      !parsed.developerId.trim() ||
      typeof parsed.developerName !== 'string' ||
      !parsed.developerName.trim() ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (parsed.exp < nowSec) {
      return null;
    }
    return parsed as DeveloperSessionPayload;
  } catch {
    return null;
  }
}

export function getDeveloperAuthStatus(
  db: DatabaseSync,
  authorizationHeader?: string | null
): FaqDeveloperAuthStatus {
  const envPass = getEnvDeveloperPasscode();
  const stored = readStoredDeveloperRow(db);
  const session = verifyDeveloperSessionToken(authorizationHeader);

  const mode: 'env' | 'database' | 'unconfigured' = envPass
    ? 'env'
    : stored
      ? 'database'
      : 'unconfigured';

  return {
    configured: mode !== 'unconfigured',
    mode,
    authenticated: Boolean(session),
    developerId: session?.developerId,
    developerName: session?.developerName
  };
}

export function claimFirstRunDeveloperPasscode(
  db: DatabaseSync,
  params: { developerName?: string; passcode: string }
):
  | { ok: true; token: string; payload: DeveloperSessionPayload }
  | { ok: false; httpStatus: number; error: string } {
  const envPass = getEnvDeveloperPasscode();
  if (envPass) {
    return {
      ok: false,
      httpStatus: 409,
      error: 'Akses Developer sudah dikonfigurasi melalui pengaturan server. Silakan masuk menggunakan passcode Developer.'
    };
  }

  const passcode = String(params.passcode || '').trim();
  if (passcode.length < MIN_PASSCODE_LENGTH || passcode.length > 128) {
    return {
      ok: false,
      httpStatus: 400,
      error: `Passcode Developer minimal ${MIN_PASSCODE_LENGTH} karakter dan maksimal 128 karakter.`
    };
  }

  const developerName =
    String(params.developerName || 'Developer AICON 2027')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120) || 'Developer AICON 2027';

  const saltHex = crypto.randomBytes(16).toString('hex');
  const hashHex = hashPasscodeWithScrypt(passcode, saltHex);
  const now = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    const existing = readStoredDeveloperRow(db);
    if (existing) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        httpStatus: 409,
        error: 'Kredensial Developer sudah pernah didaftarkan dan dikunci. Silakan masuk dengan passcode yang telah ditetapkan.'
      };
    }

    db.prepare(
      `INSERT INTO faq_developer_auth (id, developer_name, password_salt, password_hash, claimed_at, updated_at)
       VALUES (1, ?, ?, ?, ?, ?)`
    ).run(developerName, saltHex, hashHex, now, now);

    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback failure if already aborted
    }
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('UNIQUE') || msg.includes('PRIMARY KEY')) {
      return {
        ok: false,
        httpStatus: 409,
        error: 'Kredensial Developer sudah ditetapkan sebelumnya.'
      };
    }
    throw err;
  }

  const issued = issueDeveloperSessionToken({
    developerId: 'dev-owner',
    developerName
  });
  return { ok: true, token: issued.token, payload: issued.payload };
}

export function loginDeveloperWithPasscode(
  db: DatabaseSync,
  params: { passcode: string; developerName?: string }
):
  | { ok: true; token: string; payload: DeveloperSessionPayload }
  | { ok: false; httpStatus: number; error: string } {
  const passcode = String(params.passcode || '').trim();
  if (!passcode) {
    return {
      ok: false,
      httpStatus: 400,
      error: 'Passcode Developer wajib diisi.'
    };
  }

  const envPass = getEnvDeveloperPasscode();
  if (envPass) {
    if (!constantTimeCompareStrings(passcode, envPass)) {
      return {
        ok: false,
        httpStatus: 401,
        error: 'Passcode Developer tidak valid.'
      };
    }
    const devName =
      String(params.developerName || 'Developer AICON 2027')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 120) || 'Developer AICON 2027';
    const issued = issueDeveloperSessionToken({
      developerId: 'dev-env',
      developerName: devName
    });
    return { ok: true, token: issued.token, payload: issued.payload };
  }

  const stored = readStoredDeveloperRow(db);
  if (!stored) {
    return {
      ok: false,
      httpStatus: 409,
      error: 'Akses Developer belum diinisialisasi. Silakan lakukan aktivasi awal terlebih dahulu.'
    };
  }

  const computedHashHex = hashPasscodeWithScrypt(passcode, stored.password_salt);
  const a = Buffer.from(computedHashHex, 'hex');
  const b = Buffer.from(stored.password_hash, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return {
      ok: false,
      httpStatus: 401,
      error: 'Passcode Developer tidak valid.'
    };
  }

  const resolvedName =
    String(params.developerName || '').trim().slice(0, 120) || stored.developer_name;
  const issued = issueDeveloperSessionToken({
    developerId: 'dev-owner',
    developerName: resolvedName
  });
  return { ok: true, token: issued.token, payload: issued.payload };
}
