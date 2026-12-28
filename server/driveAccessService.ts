// server/driveAccessService.ts
// Server-side Google Drive Source Document Validation & Binary Retrieval Service.
// Supports:
//  1. Google Drive API v3 (supportsAllDrives=true) with OAuth2 access/refresh token management
//     when GOOGLE_DRIVE_ACCESS_TOKEN or GOOGLE_OAUTH_* env vars are configured.
//  2. Official Google Drive binary download stream (with large-file virus-scan confirmation handling)
//     for existing AICON 2027 Google Drive evidence files without modifying any sharing permissions.
//  3. Strict HTTP status classification, HTML/JSON error page rejection, MIME & magic-byte validation.
//  4. Zero credential/token leakage in responses or diagnostics.

import {
  ABSTRAK_TEMPLATE_CONFIG,
  ABSTRAK_TEMPLATE_ERROR_MESSAGES,
  isValidGoogleDriveDirectDownloadUrl,
  type AbstrakTemplateErrorCode
} from '../src/config/abstrakTemplate.ts';

export type ServerSourceAccessStatus =
  | 'ACCESSIBLE'
  | 'NOT_FOUND'
  | 'PERMISSION_DENIED'
  | 'AUTHENTICATION_FAILED'
  | 'API_ERROR'
  | 'UNSUPPORTED_FORMAT'
  | 'DOWNLOAD_FAILED'
  | 'PROCESSING_FAILED';

export interface DriveFetchRequest {
  participationId: string;
  driveFileId: string;
  fileName?: string;
  mimeType?: string;
  exportPdf?: boolean;
  gasApiUrl?: string;
}

export interface DriveValidationResponse {
  ok: boolean;
  status: ServerSourceAccessStatus;
  httpStatus?: number;
  mimeType?: string;
  sizeBytes?: number;
  fileName?: string;
  reason: string;
}

export interface DriveContentResponse extends DriveValidationResponse {
  data?: {
    driveFileId: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    base64Data: string;
    convertedToPdf: boolean;
  };
}

export interface OAuthTokenState {
  accessToken: string;
  expiresAtMs: number;
}

const MAX_BINARY_BYTES = 15 * 1024 * 1024; // 15 MB safety cap
const DRIVE_ID_REGEX = /^[a-zA-Z0-9_-]{10,120}$/;

const SUPPORTED_EXTENSIONS = ['.pdf', '.ppt', '.pptx'];
const SUPPORTED_MIME_KEYWORDS = [
  'application/pdf',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.google-apps.presentation',
  'application/vnd.google-apps.document',
  'application/octet-stream'
];

let cachedOAuthToken: OAuthTokenState | null = null;

export function resetCachedOAuthTokenForTests(): void {
  cachedOAuthToken = null;
}

export function extractSafeDriveFileId(rawId?: string, rawUrl?: string): string {
  const candidates = [String(rawId || '').trim(), String(rawUrl || '').trim()];
  for (const val of candidates) {
    if (!val) continue;
    if (!val.includes('/') && !val.includes('?') && DRIVE_ID_REGEX.test(val)) {
      return val;
    }
    const dMatch = val.match(/\/(?:file\/)?d\/([a-zA-Z0-9_-]{10,120})(?:[/?#]|$)/);
    if (dMatch?.[1]) return dMatch[1];
    const qMatch = val.match(/[?&]id=([a-zA-Z0-9_-]{10,120})(?:[&#]|$)/);
    if (qMatch?.[1]) return qMatch[1];
  }
  return '';
}

export function isPdfMagicBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  );
}

export function isPptxMagicBytes(bytes: Uint8Array): boolean {
  // OOXML (.pptx) is a ZIP archive starting with PK\x03\x04
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  );
}

export function isLegacyPptMagicBytes(bytes: Uint8Array): boolean {
  // Legacy MS PowerPoint (.ppt) uses OLE2 Compound File Binary header D0 CF 11 E0
  return (
    bytes.length >= 4 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0
  );
}

export function isHtmlOrJsonPayload(bytes: Uint8Array, contentType: string): 'HTML' | 'JSON' | null {
  const ct = String(contentType || '').toLowerCase();
  const head = Buffer.from(bytes.slice(0, Math.min(bytes.length, 512)))
    .toString('utf8')
    .trimStart();

  if (
    ct.includes('text/html') ||
    /^<!doctype\s+html/i.test(head) ||
    /^<html[\s>]/i.test(head) ||
    /^<head[\s>]/i.test(head)
  ) {
    return 'HTML';
  }
  if (
    ct.includes('application/json') ||
    (head.startsWith('{') && /"error"\s*:/i.test(head))
  ) {
    return 'JSON';
  }
  return null;
}

export function classifyHttpFailure(
  httpStatus: number,
  bodyText = '',
  usedOAuth = false
): { status: ServerSourceAccessStatus; reason: string } {
  const lower = bodyText.toLowerCase();

  if (httpStatus === 401) {
    return {
      status: 'AUTHENTICATION_FAILED',
      reason: 'Autentikasi Google Drive tidak valid atau token akses telah kedaluwarsa (HTTP 401).'
    };
  }
  if (httpStatus === 403) {
    if (lower.includes('ratelimit') || lower.includes('quota') || lower.includes('userratelimitexceeded')) {
      return {
        status: 'API_ERROR',
        reason: 'Batas permintaan (quota/rate limit) Google Drive API tercapai (HTTP 403).'
      };
    }
    return {
      status: 'PERMISSION_DENIED',
      reason: 'Akun backend tidak memiliki izin membaca file ini di Google Drive (HTTP 403).'
    };
  }
  if (httpStatus === 404 || httpStatus === 410) {
    return {
      status: 'NOT_FOUND',
      reason: 'File tidak ditemukan di Google Drive atau telah dihapus (HTTP 404).'
    };
  }
  if (httpStatus === 429 || httpStatus >= 500) {
    return {
      status: 'API_ERROR',
      reason: `Layanan Google Drive mengalami gangguan sementara (HTTP ${httpStatus}).`
    };
  }

  if (lower.includes('accounts.google.com') || lower.includes('servicelogin') || lower.includes('sign in')) {
    return {
      status: usedOAuth ? 'AUTHENTICATION_FAILED' : 'PERMISSION_DENIED',
      reason: usedOAuth
        ? 'Sesi autentikasi Google Drive tidak valid.'
        : 'Dokumen dibatasi izin akses dan memerlukan autentikasi backend Google Drive.'
    };
  }

  return {
    status: 'DOWNLOAD_FAILED',
    reason: `Pengambilan file dari Google Drive gagal (HTTP ${httpStatus}).`
  };
}

function isSupportedDocumentFormat(fileName: string, mimeType: string, bytes?: Uint8Array): boolean {
  if (bytes && bytes.length > 0) {
    if (isPdfMagicBytes(bytes) || isPptxMagicBytes(bytes) || isLegacyPptMagicBytes(bytes)) {
      return true;
    }
  }
  const lowerName = String(fileName || '').toLowerCase();
  const lowerMime = String(mimeType || '').toLowerCase();
  const hasSupportedExt = SUPPORTED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  const hasSupportedMime = SUPPORTED_MIME_KEYWORDS.some((kw) => lowerMime.includes(kw));
  return hasSupportedExt || hasSupportedMime;
}

function hasOAuthEnvConfig(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(
    env.GOOGLE_DRIVE_ACCESS_TOKEN ||
      (env.GOOGLE_OAUTH_CLIENT_ID &&
        env.GOOGLE_OAUTH_CLIENT_SECRET &&
        env.GOOGLE_OAUTH_REFRESH_TOKEN)
  );
}

/**
 * Obtains a valid Google Drive OAuth2 Bearer token, automatically refreshing via
 * OAuth2 refresh_token when expired or when `forceRefresh` is requested after a 401.
 */
export async function getGoogleDriveAccessToken(options?: {
  forceRefresh?: boolean;
  fetchImpl?: typeof fetch;
  env?: NodeJS.ProcessEnv;
}): Promise<{ ok: true; token: string } | { ok: false; status: ServerSourceAccessStatus; reason: string }> {
  const fetchFn = options?.fetchImpl || fetch;
  const env = options?.env || process.env;
  const now = Date.now();

  if (!options?.forceRefresh && cachedOAuthToken && cachedOAuthToken.expiresAtMs > now + 30_000) {
    return { ok: true, token: cachedOAuthToken.accessToken };
  }

  const clientId = String(env.GOOGLE_OAUTH_CLIENT_ID || '').trim();
  const clientSecret = String(env.GOOGLE_OAUTH_CLIENT_SECRET || '').trim();
  const refreshToken = String(env.GOOGLE_OAUTH_REFRESH_TOKEN || '').trim();

  if (clientId && clientSecret && refreshToken) {
    try {
      const tokenRes = await fetchFn('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: refreshToken,
          grant_type: 'refresh_token'
        }).toString()
      });

      const bodyText = await tokenRes.text();
      if (!tokenRes.ok) {
        cachedOAuthToken = null;
        return {
          ok: false,
          status: 'AUTHENTICATION_FAILED',
          reason: `Gagal memperbarui token autentikasi Google Drive (HTTP ${tokenRes.status}).`
        };
      }

      const parsed = JSON.parse(bodyText) as { access_token?: string; expires_in?: number };
      if (!parsed.access_token) {
        cachedOAuthToken = null;
        return {
          ok: false,
          status: 'AUTHENTICATION_FAILED',
          reason: 'Respons pembaruan token Google Drive tidak memuat access token.'
        };
      }

      const ttlSec = Math.max(60, Number(parsed.expires_in || 3600));
      cachedOAuthToken = {
        accessToken: parsed.access_token,
        expiresAtMs: now + ttlSec * 1000
      };
      return { ok: true, token: parsed.access_token };
    } catch {
      cachedOAuthToken = null;
      return {
        ok: false,
        status: 'AUTHENTICATION_FAILED',
        reason: 'Gagal menghubungi layanan autentikasi OAuth Google Drive.'
      };
    }
  }

  const staticToken = String(env.GOOGLE_DRIVE_ACCESS_TOKEN || '').trim();
  if (staticToken && !options?.forceRefresh) {
    return { ok: true, token: staticToken };
  }

  return {
    ok: false,
    status: 'AUTHENTICATION_FAILED',
    reason: 'Token akses Google Drive telah kedaluwarsa dan refresh token belum dikonfigurasi.'
  };
}

/**
 * Fetches binary content through Google Drive API v3 (supportsAllDrives=true),
 * automatically refreshing OAuth2 access token once on HTTP 401.
 */
async function fetchViaDriveApiV3(
  req: DriveFetchRequest,
  driveFileId: string,
  fetchFn: typeof fetch,
  env: NodeJS.ProcessEnv
): Promise<DriveContentResponse> {
  const executeWithToken = async (
    token: string
  ): Promise<{ retryAuth: boolean; result?: DriveContentResponse }> => {
    // 1. Metadata validation via Drive API v3 (supportsAllDrives=true)
    const metaUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?fields=id,name,mimeType,size,trashed&supportsAllDrives=true`;
    const metaRes = await fetchFn(metaUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` }
    });

    if (metaRes.status === 401) {
      return { retryAuth: true };
    }

    if (!metaRes.ok) {
      const errText = await metaRes.text().catch(() => '');
      const classified = classifyHttpFailure(metaRes.status, errText, true);
      return {
        retryAuth: false,
        result: {
          ok: false,
          status: classified.status,
          httpStatus: metaRes.status,
          reason: classified.reason
        }
      };
    }

    const meta = (await metaRes.json()) as {
      id?: string;
      name?: string;
      mimeType?: string;
      size?: string;
      trashed?: boolean;
    };

    if (meta.trashed) {
      return {
        retryAuth: false,
        result: {
          ok: false,
          status: 'NOT_FOUND',
          httpStatus: 404,
          reason: 'Dokumen berada di Trash Google Drive.'
        }
      };
    }

    const fileName = meta.name || req.fileName || `Step_Document`;
    const mimeType = meta.mimeType || req.mimeType || 'application/octet-stream';

    if (!isSupportedDocumentFormat(fileName, mimeType)) {
      return {
        retryAuth: false,
        result: {
          ok: false,
          status: 'UNSUPPORTED_FORMAT',
          mimeType,
          fileName,
          reason: `Format dokumen (${mimeType}) tidak didukung untuk kompilasi Risalah.`
        }
      };
    }

    const isGoogleNative = mimeType.startsWith('application/vnd.google-apps.');
    const mediaUrl = isGoogleNative
      ? `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}/export?mimeType=application/pdf`
      : `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?alt=media&supportsAllDrives=true`;

    const binRes = await fetchFn(mediaUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` }
    });

    if (binRes.status === 401) {
      return { retryAuth: true };
    }

    if (!binRes.ok) {
      const errText = await binRes.text().catch(() => '');
      const classified = classifyHttpFailure(binRes.status, errText, true);
      return {
        retryAuth: false,
        result: {
          ok: false,
          status: classified.status,
          httpStatus: binRes.status,
          reason: classified.reason
        }
      };
    }

    const arrayBuf = await binRes.arrayBuffer();
    const bytes = new Uint8Array(arrayBuf);
    return {
      retryAuth: false,
      result: validateDownloadedBytes({
        driveFileId,
        bytes,
        contentType: isGoogleNative ? 'application/pdf' : binRes.headers.get('content-type') || mimeType,
        fileName: isGoogleNative ? fileName.replace(/\.[^.]+$/, '') + '.pdf' : fileName,
        convertedToPdf: isGoogleNative,
        usedOAuth: true
      })
    };
  };

  const firstToken = await getGoogleDriveAccessToken({ forceRefresh: false, fetchImpl: fetchFn, env });
  if (!firstToken.ok) {
    return { ok: false, status: firstToken.status, reason: firstToken.reason };
  }

  const attempt1 = await executeWithToken(firstToken.token);
  if (!attempt1.retryAuth && attempt1.result) {
    return attempt1.result;
  }

  // Automatic single retry with refreshed OAuth2 access token on HTTP 401
  const refreshed = await getGoogleDriveAccessToken({ forceRefresh: true, fetchImpl: fetchFn, env });
  if (!refreshed.ok) {
    return { ok: false, status: refreshed.status, httpStatus: 401, reason: refreshed.reason };
  }

  const attempt2 = await executeWithToken(refreshed.token);
  if (attempt2.result) return attempt2.result;

  return {
    ok: false,
    status: 'AUTHENTICATION_FAILED',
    httpStatus: 401,
    reason: 'Autentikasi Google Drive tetap gagal setelah pembaruan token akses.'
  };
}

/**
 * Extracts Google Drive large-file confirmation download URL if Google returns an HTML virus-scan warning page.
 */
function extractDriveConfirmUrl(html: string, driveFileId: string): string | null {
  if (!/download/i.test(html)) return null;
  // Newer drive.usercontent.google.com confirmation form
  const uuidMatch = html.match(/name=["']uuid["'][^>]*value=["']([^"']+)["']/i);
  const confirmMatch = html.match(/name=["']confirm["'][^>]*value=["']([^"']+)["']/i);
  if (uuidMatch?.[1]) {
    const confirmVal = confirmMatch?.[1] || 't';
    return `https://drive.usercontent.google.com/download?id=${encodeURIComponent(driveFileId)}&export=download&confirm=${encodeURIComponent(confirmVal)}&uuid=${encodeURIComponent(uuidMatch[1])}`;
  }
  const hrefMatch = html.match(/href=["'](\/uc\?export=download[^"']*confirm=[^"']+)["']/i);
  if (hrefMatch?.[1]) {
    const decoded = hrefMatch[1].replace(/&amp;/g, '&');
    return `https://drive.google.com${decoded}`;
  }
  return null;
}

function validateDownloadedBytes(params: {
  driveFileId: string;
  bytes: Uint8Array;
  contentType: string;
  fileName: string;
  convertedToPdf: boolean;
  usedOAuth: boolean;
}): DriveContentResponse {
  const { driveFileId, bytes, contentType, fileName, convertedToPdf, usedOAuth } = params;

  if (!bytes || bytes.length === 0) {
    return {
      ok: false,
      status: 'DOWNLOAD_FAILED',
      reason: 'Dokumen yang diunduh dari Google Drive berukuran 0 byte.'
    };
  }

  if (bytes.length > MAX_BINARY_BYTES) {
    return {
      ok: false,
      status: 'PROCESSING_FAILED',
      sizeBytes: bytes.length,
      reason: 'Ukuran dokumen melebihi batas pemrosesan kompilasi (15 MB).'
    };
  }

  const badType = isHtmlOrJsonPayload(bytes, contentType);
  if (badType === 'HTML') {
    const text = Buffer.from(bytes.slice(0, 4096)).toString('utf8');
    const lower = text.toLowerCase();
    if (
      lower.includes('accounts.google.com') ||
      lower.includes('servicelogin') ||
      lower.includes('request access') ||
      lower.includes('you need access') ||
      lower.includes('minta akses')
    ) {
      return {
        ok: false,
        status: usedOAuth ? 'AUTHENTICATION_FAILED' : 'PERMISSION_DENIED',
        reason: usedOAuth
          ? 'Google Drive menolak autentikasi saat mengunduh dokumen.'
          : 'Akses ke file Google Drive dibatasi (memerlukan izin akses atau redeploy GAS backend dengan kredensial pemilik Drive).'
      };
    }
    if (lower.includes('file does not exist') || lower.includes('error 404') || lower.includes('not found')) {
      return {
        ok: false,
        status: 'NOT_FOUND',
        httpStatus: 404,
        reason: 'Dokumen tidak ditemukan pada Google Drive.'
      };
    }
    return {
      ok: false,
      status: 'DOWNLOAD_FAILED',
      reason: 'Google Drive mengembalikan halaman HTML bukan file biner PDF/PPT.'
    };
  }

  if (badType === 'JSON') {
    const text = Buffer.from(bytes.slice(0, 2048)).toString('utf8');
    try {
      const parsed = JSON.parse(text) as { error?: { code?: number; message?: string } };
      const code = Number(parsed.error?.code || 500);
      const classified = classifyHttpFailure(code, text, usedOAuth);
      return { ok: false, status: classified.status, httpStatus: code, reason: classified.reason };
    } catch {
      return {
        ok: false,
        status: 'API_ERROR',
        reason: 'Google Drive mengembalikan respons JSON tak terduga alih-alih file biner.'
      };
    }
  }

  const isPdf = isPdfMagicBytes(bytes);
  const isPptx = isPptxMagicBytes(bytes);
  const isPpt = isLegacyPptMagicBytes(bytes);

  if (!isPdf && !isPptx && !isPpt) {
    if (!isSupportedDocumentFormat(fileName, contentType)) {
      return {
        ok: false,
        status: 'UNSUPPORTED_FORMAT',
        mimeType: contentType,
        sizeBytes: bytes.length,
        reason: 'Format file bukan PDF, PPT, atau PPTX yang didukung.'
      };
    }
    return {
      ok: false,
      status: 'PROCESSING_FAILED',
      mimeType: contentType,
      sizeBytes: bytes.length,
      reason: 'Header biner file tidak valid atau rusak untuk format PDF/PPT.'
    };
  }

  const resolvedMime = isPdf
    ? 'application/pdf'
    : isPptx
      ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
      : 'application/vnd.ms-powerpoint';

  return {
    ok: true,
    status: 'ACCESSIBLE',
    httpStatus: 200,
    mimeType: resolvedMime,
    sizeBytes: bytes.length,
    fileName,
    reason: 'Dokumen berhasil divalidasi dan diunduh.',
    data: {
      driveFileId,
      fileName,
      mimeType: resolvedMime,
      sizeBytes: bytes.length,
      base64Data: Buffer.from(bytes).toString('base64'),
      convertedToPdf
    }
  };
}

/**
 * Fetches binary bytes directly from Google Drive's official binary download endpoint (server-side, no CORS),
 * without altering any sharing permissions.
 */
async function fetchViaDriveBinaryEndpoint(
  req: DriveFetchRequest,
  driveFileId: string,
  fetchFn: typeof fetch
): Promise<DriveContentResponse> {
  const candidateUrls = [
    `https://drive.usercontent.google.com/download?id=${encodeURIComponent(driveFileId)}&export=download&confirm=t`,
    `https://drive.google.com/uc?export=download&id=${encodeURIComponent(driveFileId)}&confirm=t`
  ];

  let lastFailure: DriveContentResponse | null = null;

  for (const url of candidateUrls) {
    try {
      const res = await fetchFn(url, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          'User-Agent': 'AICON-2027-Compiler/1.0'
        }
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        const classified = classifyHttpFailure(res.status, errText, false);
        lastFailure = {
          ok: false,
          status: classified.status,
          httpStatus: res.status,
          reason: classified.reason
        };
        // Stop immediately on authoritative 403/404
        if (res.status === 403 || res.status === 404) {
          return lastFailure;
        }
        continue;
      }

      const contentType = res.headers.get('content-type') || req.mimeType || 'application/octet-stream';
      const arrayBuf = await res.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);

      // Handle Google Drive large-file confirmation page cleanly if encountered
      if (isHtmlOrJsonPayload(bytes, contentType) === 'HTML') {
        const html = Buffer.from(bytes.slice(0, 16384)).toString('utf8');
        const confirmUrl = extractDriveConfirmUrl(html, driveFileId);
        if (confirmUrl) {
          const confirmedRes = await fetchFn(confirmUrl, {
            method: 'GET',
            redirect: 'follow',
            headers: { 'User-Agent': 'AICON-2027-Compiler/1.0' }
          });
          if (confirmedRes.ok) {
            const confBuf = await confirmedRes.arrayBuffer();
            const confBytes = new Uint8Array(confBuf);
            const validated = validateDownloadedBytes({
              driveFileId,
              bytes: confBytes,
              contentType: confirmedRes.headers.get('content-type') || contentType,
              fileName: req.fileName || `Drive_${driveFileId}`,
              convertedToPdf: false,
              usedOAuth: false
            });
            if (validated.ok) return validated;
            lastFailure = validated;
            continue;
          }
        }
      }

      const validated = validateDownloadedBytes({
        driveFileId,
        bytes,
        contentType,
        fileName: req.fileName || `Drive_${driveFileId}`,
        convertedToPdf: false,
        usedOAuth: false
      });

      if (validated.ok) return validated;
      lastFailure = validated;
      if (validated.status === 'PERMISSION_DENIED' || validated.status === 'NOT_FOUND') {
        return validated;
      }
    } catch {
      lastFailure = {
        ok: false,
        status: 'API_ERROR',
        reason: 'Koneksi ke server Google Drive terputus saat mengunduh dokumen.'
      };
    }
  }

  return (
    lastFailure || {
      ok: false,
      status: 'DOWNLOAD_FAILED',
      reason: 'Gagal mengunduh file biner dari Google Drive.'
    }
  );
}

/**
 * Main entry point used by Express routes and automated tests.
 */
export async function fetchDriveSourceDocument(
  req: DriveFetchRequest,
  options?: {
    fetchImpl?: typeof fetch;
    env?: NodeJS.ProcessEnv;
  }
): Promise<DriveContentResponse> {
  const fetchFn = options?.fetchImpl || fetch;
  const env = options?.env || process.env;

  const driveFileId = extractSafeDriveFileId(req.driveFileId);
  if (!driveFileId) {
    return {
      ok: false,
      status: 'NOT_FOUND',
      reason: 'Google Drive File ID tidak valid atau kosong.'
    };
  }

  if (req.fileName && !isSupportedDocumentFormat(req.fileName, req.mimeType || '')) {
    return {
      ok: false,
      status: 'UNSUPPORTED_FORMAT',
      mimeType: req.mimeType,
      fileName: req.fileName,
      reason: 'Format dokumen tidak didukung (hanya PDF atau PPT/PPTX).'
    };
  }

  // Prefer official Google Drive API v3 with OAuth2 token refresh whenever credentials exist
  if (hasOAuthEnvConfig(env)) {
    return fetchViaDriveApiV3(req, driveFileId, fetchFn, env);
  }

  // Otherwise download via server-side Drive binary stream (zero CORS, read-only, preserves existing permissions)
  return fetchViaDriveBinaryEndpoint(req, driveFileId, fetchFn);
}

export type AbstrakTemplateFetchResult =
  | {
      ok: true;
      bytes: Uint8Array;
      fileName: string;
      mimeType: string;
    }
  | {
      ok: false;
      code: AbstrakTemplateErrorCode;
      httpStatus: number;
      message: string;
    };

function isWordDocumentMagicBytes(bytes: Uint8Array): boolean {
  // OOXML (.docx / .dotx) ZIP signature PK\x03\x04 or legacy Word (.doc) OLE2 header D0 CF 11 E0
  return isPptxMagicBytes(bytes) || isLegacyPptMagicBytes(bytes);
}

function isAllowedGoogleDriveDownloadOrigin(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'drive.google.com' ||
        parsed.hostname === 'drive.usercontent.google.com')
    );
  } catch {
    return false;
  }
}

function classifyTemplateHtmlFailure(html: string): {
  code: AbstrakTemplateErrorCode;
  httpStatus: number;
} {
  const lower = html.toLowerCase();
  if (
    lower.includes('quota exceeded') ||
    lower.includes('too many users have viewed or downloaded') ||
    lower.includes('download quota')
  ) {
    return { code: 'QUOTA_EXCEEDED', httpStatus: 429 };
  }
  if (
    lower.includes('accounts.google.com') ||
    lower.includes('servicelogin') ||
    lower.includes('request access') ||
    lower.includes('you need access') ||
    lower.includes('minta akses') ||
    lower.includes('access denied')
  ) {
    return { code: 'PERMISSION_DENIED', httpStatus: 403 };
  }
  if (
    lower.includes('file does not exist') ||
    lower.includes('error 404') ||
    lower.includes('not found') ||
    lower.includes('tidak ditemukan')
  ) {
    return { code: 'NOT_FOUND', httpStatus: 404 };
  }
  return { code: 'DOWNLOAD_FAILED', httpStatus: 502 };
}

/**
 * Downloads and validates the single master Template Abstrak Word document
 * strictly from the configured Google Drive Direct Download URL.
 * Validates redirects, confirmation pages, access restrictions, quota limits,
 * and binary Word signature without storing copies or exposing arbitrary URL fetching.
 */
export async function fetchAbstrakTemplateFromDrive(options?: {
  fetchImpl?: typeof fetch;
}): Promise<AbstrakTemplateFetchResult> {
  const fetchFn = options?.fetchImpl || fetch;
  const targetUrl = ABSTRAK_TEMPLATE_CONFIG.directDownloadUrl;
  const fileId = ABSTRAK_TEMPLATE_CONFIG.googleDriveFileId;

  if (!isValidGoogleDriveDirectDownloadUrl(targetUrl)) {
    return {
      ok: false,
      code: 'INVALID_URL',
      httpStatus: 400,
      message: ABSTRAK_TEMPLATE_ERROR_MESSAGES.INVALID_URL
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 20000);

  try {
    let res = await fetchFn(targetUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'AICON-2027-TemplateDownloader/1.0'
      }
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      const lower = errBody.toLowerCase();

      if (res.status === 404 || res.status === 410) {
        return {
          ok: false,
          code: 'NOT_FOUND',
          httpStatus: 404,
          message: ABSTRAK_TEMPLATE_ERROR_MESSAGES.NOT_FOUND
        };
      }
      if (
        res.status === 429 ||
        (res.status === 403 &&
          (lower.includes('quota') ||
            lower.includes('ratelimit') ||
            lower.includes('too many users')))
      ) {
        return {
          ok: false,
          code: 'QUOTA_EXCEEDED',
          httpStatus: 429,
          message: ABSTRAK_TEMPLATE_ERROR_MESSAGES.QUOTA_EXCEEDED
        };
      }
      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          code: 'PERMISSION_DENIED',
          httpStatus: 403,
          message: ABSTRAK_TEMPLATE_ERROR_MESSAGES.PERMISSION_DENIED
        };
      }
      return {
        ok: false,
        code: 'DOWNLOAD_FAILED',
        httpStatus: 502,
        message: ABSTRAK_TEMPLATE_ERROR_MESSAGES.DOWNLOAD_FAILED
      };
    }

    let contentType = res.headers.get('content-type') || 'application/octet-stream';
    let bytes = new Uint8Array(await res.arrayBuffer());

    // Handle Google Drive HTML confirmation or error responses cleanly
    if (isHtmlOrJsonPayload(bytes, contentType) === 'HTML') {
      const html = Buffer.from(bytes.slice(0, 16384)).toString('utf8');
      const confirmUrl = extractDriveConfirmUrl(html, fileId);
      if (confirmUrl && isAllowedGoogleDriveDownloadOrigin(confirmUrl)) {
        res = await fetchFn(confirmUrl, {
          method: 'GET',
          redirect: 'follow',
          signal: controller.signal,
          headers: {
            'User-Agent': 'AICON-2027-TemplateDownloader/1.0'
          }
        });
        if (!res.ok) {
          const code: AbstrakTemplateErrorCode =
            res.status === 404
              ? 'NOT_FOUND'
              : res.status === 429
                ? 'QUOTA_EXCEEDED'
                : res.status === 401 || res.status === 403
                  ? 'PERMISSION_DENIED'
                  : 'DOWNLOAD_FAILED';
          return {
            ok: false,
            code,
            httpStatus: res.status,
            message: ABSTRAK_TEMPLATE_ERROR_MESSAGES[code]
          };
        }
        contentType = res.headers.get('content-type') || 'application/octet-stream';
        bytes = new Uint8Array(await res.arrayBuffer());
      } else {
        const classified = classifyTemplateHtmlFailure(html);
        return {
          ok: false,
          code: classified.code,
          httpStatus: classified.httpStatus,
          message: ABSTRAK_TEMPLATE_ERROR_MESSAGES[classified.code]
        };
      }
    }

    if (isHtmlOrJsonPayload(bytes, contentType) === 'HTML') {
      const html = Buffer.from(bytes.slice(0, 16384)).toString('utf8');
      const classified = classifyTemplateHtmlFailure(html);
      return {
        ok: false,
        code: classified.code,
        httpStatus: classified.httpStatus,
        message: ABSTRAK_TEMPLATE_ERROR_MESSAGES[classified.code]
      };
    }

    if (
      bytes.length === 0 ||
      bytes.length > MAX_BINARY_BYTES ||
      !isWordDocumentMagicBytes(bytes)
    ) {
      return {
        ok: false,
        code: 'DOWNLOAD_FAILED',
        httpStatus: 502,
        message: ABSTRAK_TEMPLATE_ERROR_MESSAGES.DOWNLOAD_FAILED
      };
    }

    return {
      ok: true,
      bytes,
      fileName: ABSTRAK_TEMPLATE_CONFIG.fileName,
      mimeType: ABSTRAK_TEMPLATE_CONFIG.mimeType
    };
  } catch {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      httpStatus: 503,
      message: ABSTRAK_TEMPLATE_ERROR_MESSAGES.NETWORK_ERROR
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
