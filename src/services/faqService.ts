// src/services/faqService.ts
// Client API wrapper for AICON 2027 Role-Based FAQ System (Panduan Pengguna).
// - Regular workspace reads reuse the workspace Bearer session token (in-memory only).
// - Developer-Only FAQ Management uses a strictly separate Developer Bearer session token
//   held ONLY in JS module memory (never persisted in localStorage/sessionStorage).

import type { CircleUser } from '../types/circle';
import type {
  FaqCategory,
  FaqDeveloperAuthStatus,
  FaqDeveloperSession,
  FaqGovernanceRole,
  FaqMediaReference,
  FaqQuestionType,
  FaqStatus,
  FaqVersionRecord,
  FaqWorkspaceId,
  ManagedFaqRecord,
  WorkspaceFaqQueryResponse
} from '../types/faq';
import {
  clearWorkspaceSessionToken,
  ensureWorkspaceSessionToken
} from './guidedTourService';
import {
  INITIAL_FAQ_CATEGORIES,
  INITIAL_FAQ_RECORDS
} from '../../server/faqSeedData';

export interface FaqServiceResult<T> {
  ok: boolean;
  data?: T;
  unauthorized?: boolean;
  error?: string;
}

export interface FaqMappingPayload {
  workspace_id: FaqWorkspaceId;
  category_id?: string;
  display_order: number;
  active?: boolean;
}

export interface SaveFaqPayload {
  question: string;
  answer: string;
  question_type: FaqQuestionType;
  search_keywords: string[];
  synonyms: string[];
  tags: string[];
  media: FaqMediaReference[];
  content_owner: string;
  reviewer?: string | null;
  source_reference: string;
  next_review_date?: string | null;
  review_notes?: string | null;
  mappings: FaqMappingPayload[];
  change_summary?: string;
  minor_edit?: boolean;
}

export interface TransitionFaqPayload {
  target_status: FaqStatus;
  reviewer?: string | null;
  content_owner?: string;
  source_reference?: string;
  next_review_date?: string | null;
  review_notes?: string | null;
}

export interface AdminFaqOverviewResponse {
  faqs: ManagedFaqRecord[];
  categories: FaqCategory[];
  governance_roles: FaqGovernanceRole[];
  developer?: {
    developerId: string;
    developerName: string;
  };
}

import {
  clearDeveloperSession,
  getDeveloperSession,
  setDeveloperSession
} from './developerSessionMemory';

export { clearDeveloperSession, getDeveloperSession, setDeveloperSession };

async function parseJsonSafe<T>(res: Response): Promise<T | null> {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (!ct.includes('application/json')) return null;
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function queryStaticFallbackFaqs(params: {
  workspaceId: FaqWorkspaceId;
  query?: string;
  categoryId?: string | null;
}): WorkspaceFaqQueryResponse {
  const now = new Date().toISOString();
  const categories: FaqCategory[] = INITIAL_FAQ_CATEGORIES.filter(
    c => c.workspace_id === params.workspaceId
  )
    .sort((a, b) => a.display_order - b.display_order)
    .map(c => ({
      ...c,
      status: 'active',
      created_at: now,
      updated_at: now
    }));

  const categoryMap = new Map(categories.map(c => [c.id, c.name]));
  const trimmedQ = String(params.query || '').trim();
  const qLower = trimmedQ.toLowerCase();
  const tokens = qLower.split(/\s+/).filter(Boolean);
  const selectedCategoryId = params.categoryId || null;

  const items = INITIAL_FAQ_RECORDS.filter(rec => rec.status === 'Published')
    .map(rec => {
      const mapping = rec.mappings.find(m => m.workspace_id === params.workspaceId);
      if (!mapping) return null;
      if (selectedCategoryId && mapping.category_id !== selectedCategoryId) return null;

      const catName = categoryMap.get(mapping.category_id) || 'Panduan Umum';
      let score = 0;
      if (tokens.length > 0) {
        const qText = rec.question.toLowerCase();
        const aText = rec.answer.toLowerCase();
        const kwText = [...rec.search_keywords, ...rec.synonyms, ...rec.tags, catName]
          .join(' ')
          .toLowerCase();

        const allMatched = tokens.every(
          tok => qText.includes(tok) || aText.includes(tok) || kwText.includes(tok)
        );
        if (!allMatched) return null;
        if (qText.includes(qLower)) score += 10;
        if (kwText.includes(qLower)) score += 5;
        if (aText.includes(qLower)) score += 2;
      }

      return {
        id: rec.id,
        question: rec.question,
        answer: rec.answer,
        question_type: rec.question_type,
        tags: rec.tags,
        media: rec.media,
        workspace_id: params.workspaceId,
        category_id: mapping.category_id,
        category_name: catName,
        display_order: mapping.display_order,
        content_version: rec.content_version,
        last_reviewed_at: rec.last_reviewed_at,
        source_reference: rec.source_reference,
        relevance_score: score
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => {
      if (tokens.length > 0 && (b.relevance_score || 0) !== (a.relevance_score || 0)) {
        return (b.relevance_score || 0) - (a.relevance_score || 0);
      }
      return a.display_order - b.display_order;
    });

  return {
    workspace_id: params.workspaceId,
    query: trimmedQ,
    selected_category_id: selectedCategoryId,
    is_search_mode: Boolean(trimmedQ),
    total_results: items.length,
    categories,
    items,
    can_manage_faq: false,
    governance_roles: []
  };
}

// =============================================================================
// WORKSPACE USER FAQ READER API (Read-Only, Workspace-Scoped)
// =============================================================================

export async function fetchWorkspaceFaqs(params: {
  user: CircleUser;
  workspaceId: FaqWorkspaceId;
  query?: string;
  categoryId?: string | null;
  signal?: AbortSignal;
}): Promise<FaqServiceResult<WorkspaceFaqQueryResponse>> {
  const session = await ensureWorkspaceSessionToken(params.user);
  if (!session) {
    // Graceful Static-SPA fallback (e.g. Vercel deployment without Express server.ts)
    return {
      ok: true,
      data: queryStaticFallbackFaqs({
        workspaceId: params.workspaceId,
        query: params.query,
        categoryId: params.categoryId
      })
    };
  }

  if (!session.authorizedWorkspaces.includes(params.workspaceId)) {
    return {
      ok: false,
      unauthorized: true,
      error: 'Anda tidak memiliki izin mengakses Panduan Pengguna untuk workspace ini.'
    };
  }

  const searchParams = new URLSearchParams({ workspace_id: params.workspaceId });
  const trimmedQ = String(params.query || '').trim();
  if (trimmedQ) searchParams.set('q', trimmedQ);
  if (params.categoryId) searchParams.set('category_id', params.categoryId);

  try {
    const res = await fetch(`/api/faq/workspace?${searchParams.toString()}`, {
      method: 'GET',
      cache: 'no-store',
      signal: params.signal,
      headers: {
        Authorization: `Bearer ${session.token}`
      }
    });

    const payload = await parseJsonSafe<{
      ok?: boolean;
      data?: WorkspaceFaqQueryResponse;
      error?: string;
    }>(res);

    if (res.status === 401 || res.status === 403) {
      if (res.status === 401) clearWorkspaceSessionToken();
      return {
        ok: false,
        unauthorized: true,
        error: payload?.error || 'Akses Panduan Pengguna tidak diizinkan.'
      };
    }

    if (res.status === 404 || res.status === 405 || !payload) {
      return {
        ok: true,
        data: queryStaticFallbackFaqs({
          workspaceId: params.workspaceId,
          query: params.query,
          categoryId: params.categoryId
        })
      };
    }

    if (!res.ok || !payload.ok || !payload.data) {
      return {
        ok: false,
        error: payload?.error || 'Gagal memuat daftar Panduan Pengguna dari server.'
      };
    }

    return { ok: true, data: payload.data };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, error: 'ABORTED' };
    }
    return {
      ok: true,
      data: queryStaticFallbackFaqs({
        workspaceId: params.workspaceId,
        query: params.query,
        categoryId: params.categoryId
      })
    };
  }
}

// =============================================================================
// DEVELOPER-ONLY FAQ AUTHENTICATION & MANAGEMENT API
// =============================================================================

export async function fetchDeveloperAuthStatus(): Promise<FaqServiceResult<FaqDeveloperAuthStatus>> {
  const current = getDeveloperSession();
  try {
    const headers: Record<string, string> = {};
    if (current) {
      headers.Authorization = `Bearer ${current.token}`;
    }
    const res = await fetch('/api/faq/dev/auth/status', {
      method: 'GET',
      cache: 'no-store',
      headers
    });
    const payload = await parseJsonSafe<{
      ok?: boolean;
      data?: FaqDeveloperAuthStatus;
      error?: string;
    }>(res);
    if (!res.ok || !payload?.ok || !payload.data) {
      return { ok: false, error: payload?.error || 'Gagal memeriksa status akses Developer.' };
    }
    if (!payload.data.authenticated && current) {
      clearDeveloperSession();
    }
    return { ok: true, data: payload.data };
  } catch {
    return { ok: false, error: 'Gagal menghubungi server autentikasi Developer.' };
  }
}

export async function setupDeveloperPasscode(params: {
  developerName: string;
  passcode: string;
}): Promise<FaqServiceResult<FaqDeveloperSession>> {
  try {
    const res = await fetch('/api/faq/dev/auth/setup', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params)
    });
    const payload = await parseJsonSafe<{
      ok?: boolean;
      data?: FaqDeveloperSession;
      error?: string;
    }>(res);
    if (!res.ok || !payload?.ok || !payload.data) {
      return { ok: false, error: payload?.error || 'Gagal menginisialisasi kredensial Developer.' };
    }
    setDeveloperSession(payload.data);
    return { ok: true, data: payload.data };
  } catch {
    return { ok: false, error: 'Koneksi gagal saat mendaftarkan kredensial Developer.' };
  }
}

export async function loginDeveloperPasscode(params: {
  passcode: string;
  developerName?: string;
}): Promise<FaqServiceResult<FaqDeveloperSession>> {
  try {
    const res = await fetch('/api/faq/dev/auth/login', {
      method: 'POST',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params)
    });
    const payload = await parseJsonSafe<{
      ok?: boolean;
      data?: FaqDeveloperSession;
      error?: string;
    }>(res);
    if (!res.ok || !payload?.ok || !payload.data) {
      return {
        ok: false,
        unauthorized: res.status === 401 || res.status === 403,
        error: payload?.error || 'Passcode Developer tidak valid.'
      };
    }
    setDeveloperSession(payload.data);
    return { ok: true, data: payload.data };
  } catch {
    return { ok: false, error: 'Koneksi gagal saat autentikasi Developer.' };
  }
}

function getRequiredDeveloperToken(): string | null {
  return getDeveloperSession()?.token || null;
}

export async function fetchAdminFaqOverview(params: {
  status?: FaqStatus | '';
  workspaceId?: FaqWorkspaceId | '';
  query?: string;
  signal?: AbortSignal;
}): Promise<FaqServiceResult<AdminFaqOverviewResponse>> {
  const token = getRequiredDeveloperToken();
  if (!token) {
    return { ok: false, unauthorized: true, error: 'Sesi Developer tidak aktif.' };
  }

  const searchParams = new URLSearchParams();
  if (params.status) searchParams.set('status', params.status);
  if (params.workspaceId) searchParams.set('workspace_id', params.workspaceId);
  if (params.query && params.query.trim()) searchParams.set('q', params.query.trim());

  try {
    const qs = searchParams.toString();
    const res = await fetch(`/api/faq/admin/overview${qs ? `?${qs}` : ''}`, {
      method: 'GET',
      cache: 'no-store',
      signal: params.signal,
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    const payload = await parseJsonSafe<{
      ok?: boolean;
      data?: AdminFaqOverviewResponse;
      error?: string;
    }>(res);

    if (res.status === 401 || res.status === 403) {
      clearDeveloperSession();
      return {
        ok: false,
        unauthorized: true,
        error: payload?.error || 'Sesi Developer tidak valid atau telah berakhir.'
      };
    }

    if (!res.ok || !payload?.ok || !payload.data) {
      return { ok: false, error: payload?.error || 'Gagal memuat manajemen konten FAQ.' };
    }

    return { ok: true, data: payload.data };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, error: 'ABORTED' };
    }
    return { ok: false, error: 'Gagal menghubungi server manajemen FAQ.' };
  }
}

export async function fetchFaqVersions(
  faqId: string
): Promise<FaqServiceResult<FaqVersionRecord[]>> {
  const token = getRequiredDeveloperToken();
  if (!token) return { ok: false, unauthorized: true, error: 'Sesi Developer tidak aktif.' };

  try {
    const res = await fetch(`/api/faq/admin/faqs/${encodeURIComponent(faqId)}/versions`, {
      method: 'GET',
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}` }
    });
    const payload = await parseJsonSafe<{
      ok?: boolean;
      data?: FaqVersionRecord[];
      error?: string;
    }>(res);
    if (res.status === 401 || res.status === 403) {
      clearDeveloperSession();
      return { ok: false, unauthorized: true, error: payload?.error || 'Akses ditolak.' };
    }
    if (!res.ok || !payload?.ok || !payload.data) {
      return { ok: false, error: payload?.error || 'Gagal memuat riwayat versi FAQ.' };
    }
    return { ok: true, data: payload.data };
  } catch {
    return { ok: false, error: 'Koneksi gagal saat memuat riwayat versi FAQ.' };
  }
}

export async function createManagedFaq(
  body: SaveFaqPayload
): Promise<FaqServiceResult<ManagedFaqRecord>> {
  const token = getRequiredDeveloperToken();
  if (!token) return { ok: false, unauthorized: true, error: 'Sesi Developer tidak aktif.' };

  try {
    const res = await fetch('/api/faq/admin/faqs', {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(body)
    });
    const payload = await parseJsonSafe<{
      ok?: boolean;
      data?: ManagedFaqRecord;
      error?: string;
    }>(res);
    if (res.status === 401 || res.status === 403) {
      clearDeveloperSession();
      return { ok: false, unauthorized: true, error: payload?.error || 'Akses ditolak.' };
    }
    if (!res.ok || !payload?.ok || !payload.data) {
      return { ok: false, error: payload?.error || 'Gagal menyimpan draf FAQ baru.' };
    }
    return { ok: true, data: payload.data };
  } catch {
    return { ok: false, error: 'Koneksi gagal saat menyimpan FAQ.' };
  }
}

export async function updateManagedFaq(
  faqId: string,
  body: Partial<SaveFaqPayload>
): Promise<FaqServiceResult<ManagedFaqRecord>> {
  const token = getRequiredDeveloperToken();
  if (!token) return { ok: false, unauthorized: true, error: 'Sesi Developer tidak aktif.' };

  try {
    const res = await fetch(`/api/faq/admin/faqs/${encodeURIComponent(faqId)}`, {
      method: 'PUT',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(body)
    });
    const payload = await parseJsonSafe<{
      ok?: boolean;
      data?: ManagedFaqRecord;
      error?: string;
    }>(res);
    if (res.status === 401 || res.status === 403) {
      clearDeveloperSession();
      return { ok: false, unauthorized: true, error: payload?.error || 'Akses ditolak.' };
    }
    if (!res.ok || !payload?.ok || !payload.data) {
      return { ok: false, error: payload?.error || 'Gagal memperbarui FAQ.' };
    }
    return { ok: true, data: payload.data };
  } catch {
    return { ok: false, error: 'Koneksi gagal saat memperbarui FAQ.' };
  }
}

export async function deleteManagedFaq(
  faqId: string
): Promise<FaqServiceResult<{ id: string; question: string }>> {
  const token = getRequiredDeveloperToken();
  if (!token) return { ok: false, unauthorized: true, error: 'Sesi Developer tidak aktif.' };

  try {
    const res = await fetch(`/api/faq/admin/faqs/${encodeURIComponent(faqId)}`, {
      method: 'DELETE',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`
      }
    });
    const payload = await parseJsonSafe<{
      ok?: boolean;
      data?: { id: string; question: string };
      error?: string;
    }>(res);
    if (res.status === 401 || res.status === 403) {
      clearDeveloperSession();
      return { ok: false, unauthorized: true, error: payload?.error || 'Akses ditolak.' };
    }
    if (!res.ok || !payload?.ok || !payload.data) {
      return { ok: false, error: payload?.error || 'Gagal menghapus FAQ.' };
    }
    return { ok: true, data: payload.data };
  } catch {
    return { ok: false, error: 'Koneksi gagal saat menghapus FAQ.' };
  }
}

export async function transitionManagedFaqStatus(
  faqId: string,
  body: TransitionFaqPayload
): Promise<FaqServiceResult<ManagedFaqRecord>> {
  const token = getRequiredDeveloperToken();
  if (!token) return { ok: false, unauthorized: true, error: 'Sesi Developer tidak aktif.' };

  try {
    const res = await fetch(`/api/faq/admin/faqs/${encodeURIComponent(faqId)}/transition`, {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(body)
    });
    const payload = await parseJsonSafe<{
      ok?: boolean;
      data?: ManagedFaqRecord;
      error?: string;
    }>(res);
    if (res.status === 401 || res.status === 403) {
      clearDeveloperSession();
      return { ok: false, unauthorized: true, error: payload?.error || 'Akses ditolak.' };
    }
    if (!res.ok || !payload?.ok || !payload.data) {
      return { ok: false, error: payload?.error || 'Gagal mengubah status publikasi FAQ.' };
    }
    return { ok: true, data: payload.data };
  } catch {
    return { ok: false, error: 'Koneksi gagal saat memproses perubahan status FAQ.' };
  }
}
