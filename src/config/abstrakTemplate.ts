// src/config/abstrakTemplate.ts
// Single authoritative master configuration for Template Abstrak AICON 2027.
// Served directly from the bundled local template in public/templates/ (zero external Drive quota/permission dependency).

export const ABSTRAK_TEMPLATE_CONFIG = {
  fileName: 'Template_Abstrak_AICON_2027.docx',
  mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  localAssetPath: '/templates/Template_Abstrak_AICON_2027.docx',
  directDownloadUrl: '/templates/Template_Abstrak_AICON_2027.docx'
} as const;

export type AbstrakTemplateErrorCode =
  | 'NOT_FOUND'
  | 'PERMISSION_DENIED'
  | 'NETWORK_ERROR'
  | 'QUOTA_EXCEEDED'
  | 'INVALID_URL'
  | 'DOWNLOAD_FAILED';

export const ABSTRAK_TEMPLATE_ERROR_MESSAGES: Record<AbstrakTemplateErrorCode, string> = {
  NOT_FOUND: 'Template Abstrak tidak ditemukan atau sedang tidak tersedia.',
  PERMISSION_DENIED:
    'Unduhan gagal karena akses ke file Template Abstrak ditolak. Pastikan file dapat diakses oleh peserta.',
  NETWORK_ERROR:
    'Unduhan gagal karena koneksi terputus. Periksa jaringan internet Anda dan coba lagi.',
  QUOTA_EXCEEDED:
    'Unduhan Template Abstrak sementara tidak tersedia karena batas kuota unduhan Google Drive tercapai. Silakan coba beberapa saat lagi.',
  INVALID_URL: 'Konfigurasi tautan unduhan Template Abstrak tidak valid.',
  DOWNLOAD_FAILED: 'Gagal mengunduh Template Abstrak. Silakan coba beberapa saat lagi.'
};

const DRIVE_FILE_ID_PATTERN = /^[a-zA-Z0-9_-]{10,120}$/;

/**
 * Validates that the configured URL is strictly a Google Drive Direct Download URL
 * (`https://drive.google.com/uc?export=download&id=<FILE_ID>`), never a preview URL or unsafe scheme.
 */
export function isValidGoogleDriveDirectDownloadUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    if (parsed.protocol !== 'https:') return false;
    if (parsed.hostname !== 'drive.google.com') return false;
    if (parsed.pathname !== '/uc') return false;
    if (parsed.searchParams.get('export') !== 'download') return false;
    const fileId = parsed.searchParams.get('id') || '';
    return DRIVE_FILE_ID_PATTERN.test(fileId);
  } catch {
    return false;
  }
}
