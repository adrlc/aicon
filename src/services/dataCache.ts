// src/services/dataCache.ts
// Centralized 2-Layer Fetch-Once Cache Manager for AICON 2027:
// Layer 1: In-Memory Map (0 ms instant hits) + In-Flight Promise Deduplication
// Layer 2: sessionStorage with TTL (survives soft reload, auto-clears when browser closes)
// Safe against QuotaExceededError and clears cleanly on Logout.

export const CACHE_TTL = {
  EMPLOYEES: 15 * 60 * 1000, // 15 minutes (Personal Profile & Organization hierarchy)
  HC_SETTINGS: 10 * 60 * 1000, // 10 minutes (Committee HC schedule & WA settings)
  DASHBOARD: 5 * 60 * 1000 // 5 minutes (Circle / Reviewer / Committee operational data)
} as const;

export const CACHE_KEYS = {
  EMPLOYEES_DIRECTORY: 'employees_directory',
  ORG_HIERARCHY: 'org_hierarchy',
  HC_SCHEDULE_CONFIG: 'hc_schedule_config',
  DASHBOARD_CIRCLES_PREFIX: 'dashboard_circles_',
  CIRCLE_WORKSPACE_PREFIX: 'circle_workspace_'
} as const;

const SESSION_PREFIX = 'aicon_cache_v1::';

interface CacheEnvelope<T> {
  data: T;
  cachedAt: number;
  ttlMs: number;
}

const memoryCache = new Map<string, CacheEnvelope<unknown>>();
const inFlightPromises = new Map<string, Promise<unknown>>();

function isEnvelopeFresh<T>(env: CacheEnvelope<T> | null | undefined): env is CacheEnvelope<T> {
  if (!env || typeof env.cachedAt !== 'number' || typeof env.ttlMs !== 'number') {
    return false;
  }
  return Date.now() - env.cachedAt < env.ttlMs;
}

function readFromSession<T>(key: string): CacheEnvelope<T> | null {
  if (typeof window === 'undefined' || !window.sessionStorage) return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    if (!isEnvelopeFresh(parsed)) {
      window.sessionStorage.removeItem(SESSION_PREFIX + key);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeToSession<T>(key: string, envelope: CacheEnvelope<T>): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    window.sessionStorage.setItem(SESSION_PREFIX + key, JSON.stringify(envelope));
  } catch {
    // Graceful fallback to memoryCache on QuotaExceededError or private mode
  }
}

function removeFromSession(keyOrPrefix: string, isPrefix: boolean): void {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    if (!isPrefix) {
      window.sessionStorage.removeItem(SESSION_PREFIX + keyOrPrefix);
      return;
    }
    const fullPrefix = SESSION_PREFIX + keyOrPrefix;
    const keysToDelete: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const k = window.sessionStorage.key(i);
      if (k && k.startsWith(fullPrefix)) {
        keysToDelete.push(k);
      }
    }
    keysToDelete.forEach((k) => window.sessionStorage.removeItem(k));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Synchronous peek into L1 memory cache (and L2 sessionStorage) if fresh.
 */
export function getCachedSync<T>(key: string): T | null {
  const mem = memoryCache.get(key) as CacheEnvelope<T> | undefined;
  if (isEnvelopeFresh(mem)) {
    return mem.data;
  }
  if (mem) {
    memoryCache.delete(key);
  }
  const sess = readFromSession<T>(key);
  if (sess) {
    memoryCache.set(key, sess);
    return sess.data;
  }
  return null;
}

/**
 * Stores a value directly in L1 memoryCache and L2 sessionStorage.
 */
export function setCachedValue<T>(key: string, data: T, ttlMs: number): void {
  const envelope: CacheEnvelope<T> = {
    data,
    cachedAt: Date.now(),
    ttlMs
  };
  memoryCache.set(key, envelope);
  writeToSession(key, envelope);
}

/**
 * Fetch-once layered cache with in-flight request deduplication.
 * Only caches responses when `shouldCache(data)` returns true (defaults to `true`).
 */
export async function getOrFetchCached<T>(
  key: string,
  fetcher: () => Promise<T>,
  options: {
    ttlMs: number;
    forceRefresh?: boolean;
    shouldCache?: (value: T) => boolean;
  }
): Promise<T> {
  const { ttlMs, forceRefresh = false, shouldCache } = options;

  if (!forceRefresh) {
    const hit = getCachedSync<T>(key);
    if (hit !== null) {
      return hit;
    }

    const inFlight = inFlightPromises.get(key) as Promise<T> | undefined;
    if (inFlight) {
      return inFlight;
    }
  }

  const promise: Promise<T> = fetcher()
    .then((value) => {
      const allowCache = shouldCache ? shouldCache(value) : true;
      if (allowCache) {
        setCachedValue(key, value, ttlMs);
      }
      return value;
    })
    .finally(() => {
      if (inFlightPromises.get(key) === promise) {
        inFlightPromises.delete(key);
      }
    });

  inFlightPromises.set(key, promise);
  return promise;
}

/**
 * Patches an existing fresh cache entry in-place without triggering a network request.
 */
export function patchCache<T>(key: string, updaterFn: (current: T) => T): boolean {
  const current = getCachedSync<T>(key);
  if (current === null) return false;
  const mem = memoryCache.get(key) as CacheEnvelope<T> | undefined;
  const ttlMs = mem?.ttlMs || CACHE_TTL.DASHBOARD;
  const next = updaterFn(current);
  setCachedValue(key, next, ttlMs);
  return true;
}

/**
 * Invalidates an exact cache key or all keys matching a prefix (when `keyOrPrefix` ends with `_` or `prefix: true`).
 */
export function invalidateCache(keyOrPrefix: string, options?: { prefix?: boolean }): void {
  const isPrefix = options?.prefix ?? keyOrPrefix.endsWith('_');
  if (!isPrefix) {
    memoryCache.delete(keyOrPrefix);
    inFlightPromises.delete(keyOrPrefix);
    removeFromSession(keyOrPrefix, false);
    return;
  }

  for (const k of Array.from(memoryCache.keys())) {
    if (k.startsWith(keyOrPrefix)) {
      memoryCache.delete(k);
    }
  }
  for (const k of Array.from(inFlightPromises.keys())) {
    if (k.startsWith(keyOrPrefix)) {
      inFlightPromises.delete(k);
    }
  }
  removeFromSession(keyOrPrefix, true);
}

/**
 * Clears all application caches in memory and sessionStorage.
 * Must be called on Logout so data never leaks across user accounts or roles.
 */
export function clearAllAppCache(): void {
  memoryCache.clear();
  inFlightPromises.clear();
  removeFromSession('', true);
}
