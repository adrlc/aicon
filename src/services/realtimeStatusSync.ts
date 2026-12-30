// src/services/realtimeStatusSync.ts
// Real-time multi-workspace status synchronization hub for AICON 2027.
// Provides:
// 1. Instant cross-tab & cross-workspace event propagation (BroadcastChannel + localStorage storage signal)
// 2. Idempotent deduplicated merge utilities for Evidence Files and Review Records
// 3. Adaptive background sync & resilient reconnect/focus/visibility recovery without duplicate data or UI flicker

import type { GasEvidenceFile, GasReviewRecord } from './gasApi';
import type { RawDocumentRecord } from '../utils/risalahDocumentVersioning';

const SYNC_CHANNEL_NAME = 'aicon_2027_status_sync_v1';
const SYNC_STORAGE_SIGNAL_KEY = 'aicon_2027_status_sync_signal_v1';
const LOCAL_REVIEWS_STORAGE_PREFIX = 'aicon:risalah-step-reviews:v1:';

export type StatusSyncEventType =
  | 'DOCUMENT_UPLOADED'
  | 'REVIEW_SUBMITTED'
  | 'FACILITATOR_REASSIGNED'
  | 'WORKSPACE_REFRESH_REQUESTED';

export interface StatusSyncEvent {
  eventId: string;
  type: StatusSyncEventType;
  participationId: string;
  emittedAt: string;
  sourceTabId: string;
  step?: number;
  evidence?: GasEvidenceFile | RawDocumentRecord;
  records?: GasReviewRecord[];
  actorRole?: string;
  previousFacilitatorId?: string;
  previousFacilitatorName?: string;
  newFacilitatorId?: string;
  newFacilitatorName?: string;
  circleName?: string;
}

const TAB_INSTANCE_ID = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

// In-memory listeners (for same-tab reactivity if ever mounted together)
const localListeners = new Set<(event: StatusSyncEvent) => void>();
const processedEventIds = new Set<string>();
const MAX_PROCESSED_EVENT_IDS = 300;

let sharedChannel: BroadcastChannel | null = null;
let storageListenerAttached = false;

function rememberEventId(eventId: string): boolean {
  if (!eventId) return false;
  if (processedEventIds.has(eventId)) return true;
  processedEventIds.add(eventId);
  if (processedEventIds.size > MAX_PROCESSED_EVENT_IDS) {
    const oldest = processedEventIds.values().next().value;
    if (oldest) processedEventIds.delete(oldest);
  }
  return false;
}

function dispatchToListeners(event: StatusSyncEvent): void {
  if (!event || !event.eventId || !event.participationId) return;
  if (event.sourceTabId === TAB_INSTANCE_ID) return;
  if (rememberEventId(event.eventId)) return;

  localListeners.forEach((listener) => {
    try {
      listener(event);
    } catch {
      // Never let one subscriber break others
    }
  });
}

function ensureTransportInitialized(): void {
  if (typeof window === 'undefined') return;

  if (!sharedChannel && typeof BroadcastChannel !== 'undefined') {
    try {
      sharedChannel = new BroadcastChannel(SYNC_CHANNEL_NAME);
      sharedChannel.onmessage = (msg: MessageEvent<StatusSyncEvent>) => {
        if (msg?.data) {
          dispatchToListeners(msg.data);
        }
      };
    } catch {
      sharedChannel = null;
    }
  }

  if (!storageListenerAttached) {
    storageListenerAttached = true;
    window.addEventListener('storage', (e: StorageEvent) => {
      if (e.key !== SYNC_STORAGE_SIGNAL_KEY || !e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue) as StatusSyncEvent;
        dispatchToListeners(parsed);
      } catch {
        // Ignore malformed signal
      }
    });
  }
}

/**
 * Broadcasts an authoritative status-changing event (document upload/re-upload or Facilitator/Committee review)
 * to all open AICON 2027 workspaces (Circle Workspace, Facilitator Workspace, Committee Dashboard).
 */
export function emitStatusSyncEvent(
  payload: Omit<StatusSyncEvent, 'eventId' | 'emittedAt' | 'sourceTabId'>
): StatusSyncEvent {
  ensureTransportInitialized();

  const event: StatusSyncEvent = {
    ...payload,
    eventId: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    emittedAt: new Date().toISOString(),
    sourceTabId: TAB_INSTANCE_ID
  };

  rememberEventId(event.eventId);

  if (sharedChannel) {
    try {
      sharedChannel.postMessage(event);
    } catch {
      // Ignore closed channel errors
    }
  }

  // Also write to localStorage so tabs in browsers without BroadcastChannel (or Safari nuances) sync immediately
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(SYNC_STORAGE_SIGNAL_KEY, JSON.stringify(event));
    } catch {
      // Ignore storage quota or sandbox restrictions
    }
  }

  return event;
}

/**
 * Subscribes to cross-workspace real-time status sync events.
 * Returns an unsubscribe cleanup function.
 */
export function subscribeStatusSync(
  listener: (event: StatusSyncEvent) => void
): () => void {
  ensureTransportInitialized();
  localListeners.add(listener);
  return () => {
    localListeners.delete(listener);
  };
}

// ============================================================================
// Idempotent Merge & Fingerprint Utilities (Prevents Duplicates & Flicker)
// ============================================================================

function getFileStableKey(file: GasEvidenceFile | RawDocumentRecord, fallbackIdx: number): string {
  const rec = file as RawDocumentRecord & Partial<GasEvidenceFile>;
  const primary = String(rec.evidenceId || rec.id || rec.driveFileId || rec.fileId || '').trim();
  if (primary) return primary;
  return `step-${Number(rec.step || 1)}::${String(rec.fileName || '')}::${String(rec.uploadedAt || '')}::${fallbackIdx}`;
}

/**
 * Idempotently merges incoming evidence files into existing list without creating duplicates
 * and without losing historical versions.
 */
export function mergeEvidenceFilesIdempotent<T extends GasEvidenceFile | RawDocumentRecord>(
  existing: T[],
  incoming: T[]
): T[] {
  const byKey = new Map<string, T>();
  const orderedKeys: string[] = [];

  const upsert = (item: T, idx: number) => {
    const key = getFileStableKey(item, idx);
    if (!byKey.has(key)) {
      orderedKeys.push(key);
    }
    byKey.set(key, item);
  };

  (existing || []).forEach((item, idx) => upsert(item, idx));
  (incoming || []).forEach((item, idx) => upsert(item, idx));

  return orderedKeys.map((k) => byKey.get(k)!);
}

/**
 * Idempotently merges review records keyed by recordId, preserving chronological history
 * and guaranteeing zero duplicates during concurrent optimistic updates + background re-syncs.
 */
export function mergeReviewRecordsIdempotent(
  existing: GasReviewRecord[],
  incoming: GasReviewRecord[]
): GasReviewRecord[] {
  const byId = new Map<string, GasReviewRecord>();
  const orderedIds: string[] = [];

  const upsert = (rec: GasReviewRecord, idx: number) => {
    const key = String(rec.recordId || '').trim() || `rev-fallback-${rec.sequence}-${rec.timestamp}-${idx}`;
    if (!byId.has(key)) {
      orderedIds.push(key);
    }
    byId.set(key, rec);
  };

  (existing || []).forEach((r, idx) => upsert(r, idx));
  (incoming || []).forEach((r, idx) => upsert(r, idx));

  return orderedIds.map((k) => byId.get(k)!);
}

/**
 * Computes a deterministic lightweight fingerprint for a Circle's files + reviews so silent background
 * sync only triggers React re-renders when authoritative state actually changed.
 */
export function computeCircleStatusFingerprint(
  files: (GasEvidenceFile | RawDocumentRecord)[],
  reviews: GasReviewRecord[]
): string {
  const fileSig = (files || [])
    .map((f, i) => {
      const rec = f as RawDocumentRecord & Partial<GasEvidenceFile>;
      return `${getFileStableKey(rec, i)}:${Number(rec.step || 1)}:${rec.uploadedAt || ''}`;
    })
    .join('|');
  const revSig = (reviews || [])
    .map((r) => `${r.recordId}:${r.decision}:${r.versionId}:${r.timestamp}`)
    .join('|');
  return `${files.length}#${fileSig}::${reviews.length}#${revSig}`;
}

/**
 * Local-mode fallback review storage (only used when GAS backend is not configured).
 */
export function loadLocalSyncReviews(participationId: string): GasReviewRecord[] {
  if (typeof window === 'undefined' || !participationId) return [];
  try {
    const raw = localStorage.getItem(`${LOCAL_REVIEWS_STORAGE_PREFIX}${participationId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as GasReviewRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalSyncReviews(participationId: string, records: GasReviewRecord[]): void {
  if (typeof window === 'undefined' || !participationId) return;
  try {
    const existing = loadLocalSyncReviews(participationId);
    const merged = mergeReviewRecordsIdempotent(existing, records);
    localStorage.setItem(`${LOCAL_REVIEWS_STORAGE_PREFIX}${participationId}`, JSON.stringify(merged));
  } catch {
    // Ignore storage quota errors
  }
}

// ============================================================================
// Resilient Adaptive Sync Controller (Visibility + Focus + Online + Backoff)
// ============================================================================

export interface RealtimeSyncControllerOptions {
  /** Base interval in ms when tab is visible and healthy (default 50000ms). */
  baseIntervalMs?: number;
  /** Maximum random jitter in ms added per cycle to spread concurrent polling (default 10000ms). */
  jitterMs?: number;
  /** Maximum backoff interval in ms during transient network failures (default 180000ms). */
  maxBackoffMs?: number;
  /** Minimum gap between rapid-fire focus/visibility triggers in ms (default 12000ms). */
  minGapMs?: number;
  /** Async fetcher returning true on success, false on recoverable error. */
  onSync: () => Promise<boolean>;
  /** Whether polling is enabled (e.g., true when cloud backend is configured). */
  enabled?: boolean;
}

/**
 * Starts a resilient, non-blocking background synchronization loop that:
 * - Pauses automatically when the browser tab is hidden
 * - Re-syncs when the tab regains focus, visibility, or network connectivity (throttled by minGapMs)
 * - Adds random jitter per cycle so 50+ concurrent browsers never hit GAS at the exact same second
 * - Deduplicates concurrent in-flight syncs (never overlaps)
 * - Uses exponential backoff on transient failures and resets immediately on recovery
 */
export function startResilientBackgroundSync(
  options: RealtimeSyncControllerOptions
): { triggerNow: () => void; stop: () => void } {
  const baseIntervalMs = options.baseIntervalMs ?? 50000;
  const jitterMs = options.jitterMs ?? 10000;
  const maxBackoffMs = options.maxBackoffMs ?? 180000;
  const minGapMs = options.minGapMs ?? 12000;
  const enabled = options.enabled ?? true;

  let stopped = false;
  let inFlight = false;
  let pendingTrigger = false;
  let consecutiveFailures = 0;
  let lastFinishedAt = 0;
  let timerId: number | null = null;

  const clearTimer = () => {
    if (timerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(timerId);
      timerId = null;
    }
  };

  const scheduleNext = () => {
    clearTimer();
    if (stopped || !enabled || typeof window === 'undefined') return;
    if (typeof document !== 'undefined' && document.hidden) return;

    const backoffMultiplier = Math.pow(2, Math.min(consecutiveFailures, 4));
    const randomJitter = jitterMs > 0 ? Math.floor(Math.random() * jitterMs) : 0;
    const delay = Math.min(baseIntervalMs * backoffMultiplier, maxBackoffMs) + randomJitter;
    timerId = window.setTimeout(() => {
      void runSync(false);
    }, delay);
  };

  const runSync = async (force: boolean) => {
    if (stopped || !enabled) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      scheduleNext();
      return;
    }
    if (!force && typeof document !== 'undefined' && document.hidden) {
      return;
    }
    if (inFlight) {
      if (force) pendingTrigger = true;
      return;
    }
    const now = Date.now();
    if (!force && now - lastFinishedAt < minGapMs) {
      scheduleNext();
      return;
    }

    inFlight = true;
    clearTimer();
    let ok = false;
    try {
      ok = await options.onSync();
    } catch {
      ok = false;
    } finally {
      inFlight = false;
      lastFinishedAt = Date.now();
    }

    if (stopped) return;

    if (ok) {
      consecutiveFailures = 0;
    } else {
      consecutiveFailures += 1;
    }

    if (pendingTrigger) {
      pendingTrigger = false;
      void runSync(true);
      return;
    }

    scheduleNext();
  };

  const handleVisibilityChange = () => {
    if (stopped || !enabled) return;
    if (!document.hidden) {
      consecutiveFailures = 0;
      if (Date.now() - lastFinishedAt >= minGapMs) {
        void runSync(true);
      } else {
        scheduleNext();
      }
    } else {
      clearTimer();
    }
  };

  const handleWindowFocus = () => {
    if (stopped || !enabled) return;
    if (Date.now() - lastFinishedAt >= minGapMs) {
      void runSync(true);
    }
  };

  const handleOnline = () => {
    if (stopped || !enabled) return;
    consecutiveFailures = 0;
    void runSync(true);
  };

  if (typeof window !== 'undefined' && enabled) {
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('online', handleOnline);
    scheduleNext();
  }

  return {
    triggerNow: () => {
      if (stopped || !enabled) return;
      consecutiveFailures = 0;
      void runSync(true);
    },
    stop: () => {
      stopped = true;
      clearTimer();
      if (typeof window !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        window.removeEventListener('focus', handleWindowFocus);
        window.removeEventListener('online', handleOnline);
      }
    }
  };
}

export { resolveCanonicalStepStatus } from './risalahWorkflowEngine';

