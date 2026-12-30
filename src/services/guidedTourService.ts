// src/services/guidedTourService.ts
// Client service for authenticated Guided Tour status retrieval, persistence,
// and isolated Developer-Only Development Replay Mode control.
// Holds server-issued Bearer tokens strictly in JS memory (never localStorage/sessionStorage).

import type { CircleUser } from '../types/circle';
import {
  GUIDED_TOUR_RESET_COMMAND,
  type GuidedTourDevReplayOverview,
  type GuidedTourOnboardingRecord,
  type GuidedTourPersistableStatus,
  type GuidedTourWorkspaceId
} from '../types/guidedTour';
import { getDeveloperSession } from './developerSessionMemory';

interface MemorySessionState {
  cacheKey: string;
  token: string;
  userId: string;
  authorizedWorkspaces: GuidedTourWorkspaceId[];
}

let memorySession: MemorySessionState | null = null;
let inflightSessionPromise: Promise<MemorySessionState | null> | null = null;
let localWorkspaceApiUnavailable = false;

export function isLocalWorkspaceApiUnavailable(): boolean {
  return localWorkspaceApiUnavailable;
}

const LOCAL_TOUR_STORAGE_PREFIX = 'aicon_guided_tour_v1:';

function getLocalTourStorageKey(
  user: CircleUser,
  workspaceId: GuidedTourWorkspaceId,
  tourVersion: string
): string {
  const uid = String(user.userId || user.username || 'guest').trim();
  return `${LOCAL_TOUR_STORAGE_PREFIX}${uid}:${workspaceId}:${tourVersion}`;
}

function readLocalGuidedTourRecord(
  user: CircleUser,
  workspaceId: GuidedTourWorkspaceId,
  tourVersion: string
): GuidedTourOnboardingRecord {
  const uid = String(user.userId || user.username || 'guest').trim();
  const now = new Date().toISOString();
  const fallback: GuidedTourOnboardingRecord = {
    id: `local-${uid}-${workspaceId}-${tourVersion}`,
    user_id: uid,
    workspace_id: workspaceId,
    tour_version: tourVersion,
    status: 'Not Started',
    started_at: null,
    completed_at: null,
    skipped_at: null,
    updated_at: now
  };
  try {
    const raw = localStorage.getItem(getLocalTourStorageKey(user, workspaceId, tourVersion));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<GuidedTourOnboardingRecord>;
    if (parsed && parsed.status) {
      return { ...fallback, ...parsed };
    }
  } catch {
    // Ignore storage errors
  }
  return fallback;
}

function writeLocalGuidedTourRecord(
  user: CircleUser,
  workspaceId: GuidedTourWorkspaceId,
  tourVersion: string,
  status: GuidedTourPersistableStatus
): { record: GuidedTourOnboardingRecord; idempotent: boolean } {
  const existing = readLocalGuidedTourRecord(user, workspaceId, tourVersion);
  const idempotent = existing.status === status;
  const now = new Date().toISOString();
  const next: GuidedTourOnboardingRecord = {
    ...existing,
    status,
    started_at: existing.started_at || now,
    completed_at: status === 'Completed' ? existing.completed_at || now : existing.completed_at,
    skipped_at: status === 'Skipped' ? existing.skipped_at || now : existing.skipped_at,
    updated_at: now
  };
  try {
    localStorage.setItem(getLocalTourStorageKey(user, workspaceId, tourVersion), JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return { record: next, idempotent };
}

function buildUserSessionCacheKey(user: CircleUser): string {
  return [
    String(user.userId || user.username || '').trim(),
    String(user.role || '').trim().toUpperCase(),
    String(user.picUnit || '').trim(),
    String(user.lokasi || '').trim(),
    String(user.circleId || '').trim()
  ].join('|');
}

export function clearWorkspaceSessionToken(): void {
  memorySession = null;
  inflightSessionPromise = null;
}

function buildGuidedTourAuthHeaders(workspaceToken: string): Record<string, string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${workspaceToken}`
  };
  const devSession = getDeveloperSession();
  if (devSession?.token) {
    headers['X-Aicon-Developer-Auth'] = `Bearer ${devSession.token}`;
  }
  return headers;
}

export async function ensureWorkspaceSessionToken(
  user: CircleUser
): Promise<MemorySessionState | null> {
  if (localWorkspaceApiUnavailable) {
    return null;
  }

  const key = buildUserSessionCacheKey(user);
  if (memorySession && memorySession.cacheKey === key) {
    return memorySession;
  }

  if (inflightSessionPromise) {
    const resolved = await inflightSessionPromise;
    if (resolved && resolved.cacheKey === key) {
      return resolved;
    }
  }

  const requestPromise = (async (): Promise<MemorySessionState | null> => {
    try {
      const res = await fetch('/api/auth/workspace-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({
          userId: user.userId || user.username,
          username: user.username,
          role: user.role,
          picUnit: user.picUnit,
          lokasi: user.lokasi,
          circleId: user.circleId,
          participationId: user.participationId
        })
      });

      if (res.status === 404 || res.status === 405) {
        localWorkspaceApiUnavailable = true;
        return null;
      }

      if (!res.ok) {
        return null;
      }

      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('application/json')) {
        localWorkspaceApiUnavailable = true;
        return null;
      }

      const payload = (await res.json()) as {
        ok?: boolean;
        token?: string;
        userId?: string;
        authorizedWorkspaces?: GuidedTourWorkspaceId[];
      };

      if (!payload?.ok || !payload.token || !payload.userId) {
        return null;
      }

      const nextState: MemorySessionState = {
        cacheKey: key,
        token: payload.token,
        userId: payload.userId,
        authorizedWorkspaces: Array.isArray(payload.authorizedWorkspaces)
          ? payload.authorizedWorkspaces
          : []
      };
      memorySession = nextState;
      return nextState;
    } catch {
      return null;
    } finally {
      inflightSessionPromise = null;
    }
  })();

  inflightSessionPromise = requestPromise;
  return requestPromise;
}

export async function fetchGuidedTourStatus(params: {
  user: CircleUser;
  workspaceId: GuidedTourWorkspaceId;
  tourVersion: string;
}): Promise<
  | {
      ok: true;
      record: GuidedTourOnboardingRecord;
      replayMode: boolean;
      replayCycleId: string | null;
    }
  | { ok: false; unauthorized?: boolean; error: string }
> {
  const session = await ensureWorkspaceSessionToken(params.user);
  if (!session) {
    // Graceful Static-SPA fallback (e.g. Vercel deployment without Express server.ts)
    const record = readLocalGuidedTourRecord(
      params.user,
      params.workspaceId,
      params.tourVersion
    );
    return {
      ok: true,
      record,
      replayMode: false,
      replayCycleId: null
    };
  }

  if (!session.authorizedWorkspaces.includes(params.workspaceId)) {
    return {
      ok: false,
      unauthorized: true,
      error: 'Pengguna tidak memiliki akses ke workspace ini.'
    };
  }

  try {
    const query = new URLSearchParams({
      workspace_id: params.workspaceId,
      tour_version: params.tourVersion
    });
    const res = await fetch(`/api/guided-tour/status?${query.toString()}`, {
      method: 'GET',
      cache: 'no-store',
      headers: buildGuidedTourAuthHeaders(session.token)
    });

    if (res.status === 401 || res.status === 403) {
      if (res.status === 401) clearWorkspaceSessionToken();
      return {
        ok: false,
        unauthorized: true,
        error: 'Akses ke status onboarding tidak diizinkan.'
      };
    }

    if (!res.ok) {
      return { ok: false, error: 'Gagal memuat status Guided Tour.' };
    }

    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('application/json')) {
      return { ok: false, error: 'Respons server status Guided Tour tidak valid.' };
    }

    const payload = (await res.json()) as {
      ok?: boolean;
      replay_mode?: boolean;
      replay_cycle_id?: string | null;
      data?: GuidedTourOnboardingRecord;
      error?: string;
    };
    if (!payload?.ok || !payload.data) {
      return { ok: false, error: payload?.error || 'Gagal memuat status Guided Tour.' };
    }

    return {
      ok: true,
      record: payload.data,
      replayMode: Boolean(payload.replay_mode),
      replayCycleId: payload.replay_cycle_id ?? null
    };
  } catch {
    return { ok: false, error: 'Koneksi ke server gagal saat memeriksa status Guided Tour.' };
  }
}

export async function saveGuidedTourStatus(params: {
  user: CircleUser;
  workspaceId: GuidedTourWorkspaceId;
  tourVersion: string;
  status: GuidedTourPersistableStatus;
}): Promise<
  | {
      ok: true;
      record: GuidedTourOnboardingRecord;
      idempotent: boolean;
      replayMode: boolean;
      replayCycleId: string | null;
    }
  | { ok: false; error: string }
> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      ok: false,
      error: 'Koneksi internet terputus. Status onboarding belum tersimpan.'
    };
  }

  const session = await ensureWorkspaceSessionToken(params.user);
  if (!session) {
    // Graceful Static-SPA fallback (e.g. Vercel deployment without Express server.ts)
    const { record, idempotent } = writeLocalGuidedTourRecord(
      params.user,
      params.workspaceId,
      params.tourVersion,
      params.status
    );
    return {
      ok: true,
      record,
      idempotent,
      replayMode: false,
      replayCycleId: null
    };
  }

  try {
    const res = await fetch('/api/guided-tour/status', {
      method: 'PUT',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        ...buildGuidedTourAuthHeaders(session.token)
      },
      body: JSON.stringify({
        workspace_id: params.workspaceId,
        tour_version: params.tourVersion,
        status: params.status
      })
    });

    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const payload = ct.includes('application/json')
      ? ((await res.json().catch(() => null)) as {
          ok?: boolean;
          idempotent?: boolean;
          replay_mode?: boolean;
          replay_cycle_id?: string | null;
          data?: GuidedTourOnboardingRecord;
          error?: string;
        } | null)
      : null;

    if (!res.ok || !payload?.ok || !payload.data) {
      if (res.status === 401) clearWorkspaceSessionToken();
      return {
        ok: false,
        error:
          payload?.error ||
          'Gagal menyimpan status onboarding ke server. Silakan periksa koneksi dan coba lagi.'
      };
    }

    return {
      ok: true,
      record: payload.data,
      idempotent: Boolean(payload.idempotent),
      replayMode: Boolean(payload.replay_mode),
      replayCycleId: payload.replay_cycle_id ?? null
    };
  } catch {
    return {
      ok: false,
      error: 'Koneksi ke server terputus saat menyimpan status onboarding. Silakan coba lagi.'
    };
  }
}

// =============================================================================
// DEVELOPER-ONLY DEVELOPMENT REPLAY MODE API CLIENT
// =============================================================================

export async function fetchDevGuidedTourReplayStatus(
  tourVersion = 'v1.0'
): Promise<
  | { ok: true; data: GuidedTourDevReplayOverview }
  | { ok: false; unauthorized?: boolean; error: string }
> {
  const devSession = getDeveloperSession();
  if (!devSession?.token) {
    return {
      ok: false,
      unauthorized: true,
      error: 'Autentikasi Developer diperlukan untuk membaca status Development Replay Mode.'
    };
  }

  try {
    const query = new URLSearchParams({ tour_version: tourVersion });
    const res = await fetch(`/api/dev/guided-tour/status?${query.toString()}`, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${devSession.token}`
      }
    });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const payload = ct.includes('application/json')
      ? ((await res.json().catch(() => null)) as {
          ok?: boolean;
          data?: GuidedTourDevReplayOverview;
          error?: string;
        } | null)
      : null;

    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        unauthorized: true,
        error: payload?.error || 'Akses Developer ditolak.'
      };
    }
    if (!res.ok || !payload?.ok || !payload.data) {
      return {
        ok: false,
        error: payload?.error || 'Gagal memuat status Development Replay Mode.'
      };
    }
    return { ok: true, data: payload.data };
  } catch {
    return { ok: false, error: 'Koneksi ke server gagal saat memuat status replay.' };
  }
}

export async function triggerDevGuidedTourResetAllWorkspaces(
  tourVersion = 'v1.0'
): Promise<
  | { ok: true; message: string; data: GuidedTourDevReplayOverview }
  | { ok: false; unauthorized?: boolean; error: string }
> {
  const devSession = getDeveloperSession();
  if (!devSession?.token) {
    return {
      ok: false,
      unauthorized: true,
      error: 'Autentikasi Developer diperlukan untuk menjalankan reset Guided Tour.'
    };
  }

  try {
    const res = await fetch('/api/dev/guided-tour/reset', {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${devSession.token}`
      },
      body: JSON.stringify({
        command: GUIDED_TOUR_RESET_COMMAND,
        tour_version: tourVersion
      })
    });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const payload = ct.includes('application/json')
      ? ((await res.json().catch(() => null)) as {
          ok?: boolean;
          message?: string;
          data?: GuidedTourDevReplayOverview;
          error?: string;
        } | null)
      : null;

    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        unauthorized: true,
        error: payload?.error || 'Otorisasi Developer diperlukan untuk reset Guided Tour.'
      };
    }
    if (!res.ok || !payload?.ok || !payload.data) {
      return {
        ok: false,
        error: payload?.error || 'Gagal menjalankan reset Development Replay Mode.'
      };
    }
    return {
      ok: true,
      message: payload.message || 'Development Replay Mode diaktifkan untuk seluruh 4 workspace.',
      data: payload.data
    };
  } catch {
    return { ok: false, error: 'Koneksi ke server gagal saat menjalankan reset Guided Tour.' };
  }
}
