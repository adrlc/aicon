// src/services/developerSessionMemory.ts
// Strictly in-memory Developer session holder shared between FAQ Management and Guided Tour Dev Replay.
// NEVER persists Developer Bearer tokens in localStorage or sessionStorage.

import type { FaqDeveloperSession } from '../types/faq';

let inMemoryDeveloperSession: FaqDeveloperSession | null = null;

export function getDeveloperSession(): FaqDeveloperSession | null {
  if (!inMemoryDeveloperSession) return null;
  if (Date.now() >= inMemoryDeveloperSession.expiresAt) {
    inMemoryDeveloperSession = null;
    return null;
  }
  return inMemoryDeveloperSession;
}

export function setDeveloperSession(session: FaqDeveloperSession | null): void {
  inMemoryDeveloperSession = session;
}

export function clearDeveloperSession(): void {
  inMemoryDeveloperSession = null;
}
