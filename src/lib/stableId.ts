// src/lib/stableId.ts
// Stable UUID-based identity, canonical fingerprinting, and immutability utilities.

let monotonicFallbackCounter = 0;

/**
 * Generates a collision-resistant stable identifier using crypto.randomUUID() when available.
 * Avoids Date.now() / Math.random() as primary entity identity.
 */
export function generateStableId(prefix?: string): string {
  let rawUuid: string;

  if (typeof globalThis !== 'undefined' && globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    rawUuid = globalThis.crypto.randomUUID();
  } else if (typeof globalThis !== 'undefined' && globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    // RFC 4122 version 4 bits
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    rawUuid = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  } else {
    // Deterministic monotonic fallback for restricted environments without Web Crypto
    monotonicFallbackCounter += 1;
    const seq = monotonicFallbackCounter.toString(16).padStart(12, '0');
    rawUuid = `00000000-0000-4000-8000-${seq}`;
  }

  return prefix ? `${prefix}-${rawUuid}` : rawUuid;
}

/**
 * Produces a deterministic canonical string serialization for stable hashing.
 */
function canonicalize(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean' || typeof value === 'number') return JSON.stringify(value);
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map(item => canonicalize(item)).join(',')}]`;
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record)
      .filter(k => record[k] !== undefined)
      .sort();
    return `{${keys.map(k => `${JSON.stringify(k)}:${canonicalize(record[k])}`).join(',')}}`;
  }
  return JSON.stringify(String(value));
}

/**
 * Computes a deterministic dual-32-bit FNV-1a hex fingerprint for payload integrity & change detection.
 */
export function computeStableFingerprint(payload: unknown): string {
  const input = canonicalize(payload);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;

  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }

  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `fp-${part1}${part2}`;
}

/**
 * Creates a deep, detached clone of JSON-serializable data.
 */
export function deepClone<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value);
    } catch {
      // Fallback to JSON clone
    }
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Recursively freezes an object graph to prevent accidental in-memory mutation of frozen snapshots.
 */
export function deepFreeze<T>(value: T): Readonly<T> {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (!Object.isFrozen(value)) {
    Object.freeze(value);
  }
  const propNames = Object.getOwnPropertyNames(value);
  for (const prop of propNames) {
    const child = (value as Record<string, unknown>)[prop];
    if (child && typeof child === 'object' && !Object.isFrozen(child)) {
      deepFreeze(child);
    }
  }
  return value;
}
