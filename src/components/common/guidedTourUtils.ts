// src/components/common/guidedTourUtils.ts
// Pure, testable utilities for Guided Tour target resolution, ambiguity detection,
// viewport-safe popover placement, and navigation button rules.

import type { GuidedTourPlacement, GuidedTourStatus } from '../../types/guidedTour';

export interface TourRect {
  top: number;
  left: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export type TargetInspectionResult =
  | { status: 'VALID'; element: HTMLElement; rect: TourRect }
  | { status: 'NOT_FOUND' }
  | { status: 'AMBIGUOUS_SELECTOR'; matchCount: number }
  | { status: 'HIDDEN' };

export type GuidedTourNavAction = 'skip' | 'previous' | 'next' | 'finish';

export interface GuidedTourNavLayout {
  leftAction: 'skip' | 'previous';
  leftLabel: 'Skip' | 'Previous';
  rightAction: 'next' | 'finish';
  rightLabel: 'Next' | 'Finish';
}

export const LOGIN_SESSION_ID_STORAGE_KEY = 'aicon_login_session_id';
export const GUIDED_TOUR_SESSION_DISMISSED_PREFIX = 'aicon_guided_tour_session_dismissed:';

let fallbackInMemoryLoginSessionId: string | null = null;
const fallbackInMemoryDismissedKeys = new Set<string>();

function getSafeSessionStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
    if (typeof globalThis !== 'undefined' && 'sessionStorage' in globalThis) {
      const storage = (globalThis as unknown as { sessionStorage?: Storage }).sessionStorage;
      if (storage) return storage;
    }
  } catch {
    // Ignore restricted storage environments
  }
  return null;
}

/**
 * Generates a unique loginSessionId per login event.
 */
export function createLoginSessionId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    // Fallback below
  }
  return `login-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Clears any active loginSessionId and per-session Guided Tour dismissal markers.
 * Must be called on logout and before establishing a new login session.
 */
export function clearLoginSessionTourState(): void {
  fallbackInMemoryLoginSessionId = null;
  fallbackInMemoryDismissedKeys.clear();

  const storage = getSafeSessionStorage();
  if (!storage) return;

  try {
    storage.removeItem(LOGIN_SESSION_ID_STORAGE_KEY);
    const keysToRemove: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key && key.startsWith(GUIDED_TOUR_SESSION_DISMISSED_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      storage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors
  }
}

/**
 * Starts a brand-new login session: clears previous session tour markers and stores a new loginSessionId.
 */
export function startNewLoginSession(): string {
  clearLoginSessionTourState();
  const nextId = createLoginSessionId();
  fallbackInMemoryLoginSessionId = nextId;

  const storage = getSafeSessionStorage();
  if (storage) {
    try {
      storage.setItem(LOGIN_SESSION_ID_STORAGE_KEY, nextId);
    } catch {
      // Ignore storage access errors
    }
  }
  return nextId;
}

/**
 * Returns the active loginSessionId (preserving it across page reloads within the same login session),
 * or initializes one if none exists yet.
 */
export function getOrCreateLoginSessionId(preferredSessionId?: string | null): string {
  const preferred = String(preferredSessionId || '').trim();
  if (preferred) {
    fallbackInMemoryLoginSessionId = preferred;
    const storage = getSafeSessionStorage();
    if (storage) {
      try {
        if (storage.getItem(LOGIN_SESSION_ID_STORAGE_KEY) !== preferred) {
          storage.setItem(LOGIN_SESSION_ID_STORAGE_KEY, preferred);
        }
      } catch {
        // Ignore
      }
    }
    return preferred;
  }

  const storage = getSafeSessionStorage();
  if (storage) {
    try {
      const existing = String(storage.getItem(LOGIN_SESSION_ID_STORAGE_KEY) || '').trim();
      if (existing) {
        fallbackInMemoryLoginSessionId = existing;
        return existing;
      }
    } catch {
      // Ignore
    }
  }

  if (fallbackInMemoryLoginSessionId) {
    return fallbackInMemoryLoginSessionId;
  }

  const created = createLoginSessionId();
  fallbackInMemoryLoginSessionId = created;
  if (storage) {
    try {
      storage.setItem(LOGIN_SESSION_ID_STORAGE_KEY, created);
    } catch {
      // Ignore
    }
  }
  return created;
}

export interface GuidedTourSessionKeyParams {
  loginSessionId: string;
  userIdentity: string;
  workspaceId: string;
  tourVersion: string;
}

export function buildGuidedTourSessionDismissKey(params: GuidedTourSessionKeyParams): string {
  return `${GUIDED_TOUR_SESSION_DISMISSED_PREFIX}${params.loginSessionId}:${params.userIdentity}:${params.workspaceId}:${params.tourVersion}`;
}

export function isGuidedTourDismissedInSession(params: GuidedTourSessionKeyParams): boolean {
  const key = buildGuidedTourSessionDismissKey(params);
  const storage = getSafeSessionStorage();
  if (storage) {
    try {
      if (storage.getItem(key) !== null) {
        return true;
      }
    } catch {
      // Fall back to in-memory set
    }
  }
  return fallbackInMemoryDismissedKeys.has(key);
}

export function markGuidedTourDismissedInSession(
  params: GuidedTourSessionKeyParams & { action: 'skip' | 'finish' }
): void {
  const key = buildGuidedTourSessionDismissKey(params);
  fallbackInMemoryDismissedKeys.add(key);

  const storage = getSafeSessionStorage();
  if (storage) {
    try {
      storage.setItem(
        key,
        JSON.stringify({
          action: params.action,
          dismissedAt: new Date().toISOString()
        })
      );
    } catch {
      // Ignore storage access errors
    }
  }
}

/**
 * Determines whether the Guided Tour should auto-open for the current login session.
 * Policy: Always auto-open once per loginSessionId + user + workspace + tourVersion,
 * regardless of historical Skipped/Completed status from previous logins.
 */
export function shouldAutoOpenGuidedTourForSession(params: GuidedTourSessionKeyParams): boolean {
  if (!params.loginSessionId || !params.userIdentity || !params.workspaceId) {
    return false;
  }
  return !isGuidedTourDismissedInSession(params);
}

/**
 * Legacy helper retained for compatibility with backend status enum utilities.
 */
export function shouldAutoOpenFirstTimeTour(status: GuidedTourStatus): boolean {
  return status === 'Not Started' || status === 'In Progress';
}

/**
 * Strictly enforces Section 7 navigation rules:
 * - Step 1: Skip (left) + Next (right)
 * - Middle: Previous (left) + Next (right)
 * - Last: Previous (left) + Finish (right)
 */
export function getNavigationButtonsForStep(
  stepIndex: number,
  totalSteps: number
): GuidedTourNavLayout {
  const isFirst = stepIndex <= 0;
  const isLast = stepIndex >= totalSteps - 1;
  return {
    leftAction: isFirst ? 'skip' : 'previous',
    leftLabel: isFirst ? 'Skip' : 'Previous',
    rightAction: isLast ? 'finish' : 'next',
    rightLabel: isLast ? 'Finish' : 'Next'
  };
}

/**
 * Formats dynamic step indicator (e.g. "1 / 5").
 */
export function formatStepIndicator(stepIndex: number, totalSteps: number): string {
  const safeTotal = Math.max(1, totalSteps);
  const safeCurrent = Math.min(Math.max(1, stepIndex + 1), safeTotal);
  return `${safeCurrent} / ${safeTotal}`;
}

/**
 * Inspects DOM for a data-tour target selector.
 * Explicitly flags duplicate selectors as AMBIGUOUS_SELECTOR rather than picking randomly.
 */
export function inspectTourTarget(
  selector: string,
  root: ParentNode = document
): TargetInspectionResult {
  if (!selector || typeof root.querySelectorAll !== 'function') {
    return { status: 'NOT_FOUND' };
  }

  let matches: NodeListOf<Element>;
  try {
    matches = root.querySelectorAll(selector);
  } catch {
    return { status: 'NOT_FOUND' };
  }

  if (matches.length === 0) {
    return { status: 'NOT_FOUND' };
  }

  if (matches.length > 1) {
    return { status: 'AMBIGUOUS_SELECTOR', matchCount: matches.length };
  }

  const el = matches[0] as HTMLElement;
  const style = window.getComputedStyle(el);
  if (
    style.display === 'none' ||
    style.visibility === 'hidden' ||
    (style.opacity !== '' && Number(style.opacity) === 0)
  ) {
    return { status: 'HIDDEN' };
  }

  const domRect = el.getBoundingClientRect();
  if (domRect.width <= 0 || domRect.height <= 0) {
    return { status: 'HIDDEN' };
  }

  return {
    status: 'VALID',
    element: el,
    rect: {
      top: domRect.top,
      left: domRect.left,
      width: domRect.width,
      height: domRect.height,
      right: domRect.right,
      bottom: domRect.bottom
    }
  };
}

export function isRectMostlyInViewport(rect: TourRect, viewport: ViewportSize, margin = 24): boolean {
  return (
    rect.top >= margin &&
    rect.left >= 0 &&
    rect.bottom <= viewport.height - margin &&
    rect.right <= viewport.width
  );
}

export interface ComputedPopoverPosition {
  top: number;
  left: number;
  placement: Exclude<GuidedTourPlacement, 'auto'>;
  maxWidth: number;
}

/**
 * Computes viewport-safe popover coordinates with automatic fallback placement
 * so the popover never clips off-screen or causes horizontal overflow on desktop, tablet, or mobile.
 */
export function computePopoverPosition(params: {
  targetRect: TourRect;
  popoverWidth: number;
  popoverHeight: number;
  preferredPlacement: GuidedTourPlacement;
  viewport: ViewportSize;
  gap?: number;
  edgeMargin?: number;
}): ComputedPopoverPosition {
  const {
    targetRect,
    popoverHeight,
    preferredPlacement,
    viewport,
    gap = 14,
    edgeMargin = 12
  } = params;

  const maxWidth = Math.max(240, Math.min(params.popoverWidth, viewport.width - edgeMargin * 2));
  const width = maxWidth;
  const height = Math.min(popoverHeight, viewport.height - edgeMargin * 2);

  const isNarrowViewport = viewport.width < 640;
  const order: Array<Exclude<GuidedTourPlacement, 'auto'>> = isNarrowViewport
    ? ['bottom', 'top', 'right', 'left']
    : preferredPlacement === 'auto'
      ? ['right', 'bottom', 'left', 'top']
      : [
          preferredPlacement,
          ...(
            (['right', 'bottom', 'left', 'top'] as const).filter(
              (p) => p !== preferredPlacement
            )
          )
        ];

  const fits = (p: Exclude<GuidedTourPlacement, 'auto'>): boolean => {
    if (p === 'right') return targetRect.right + gap + width + edgeMargin <= viewport.width;
    if (p === 'left') return targetRect.left - gap - width >= edgeMargin;
    if (p === 'bottom') return targetRect.bottom + gap + height + edgeMargin <= viewport.height;
    return targetRect.top - gap - height >= edgeMargin;
  };

  const chosen = order.find(fits) || (targetRect.top > viewport.height / 2 ? 'top' : 'bottom');

  let rawTop = edgeMargin;
  let rawLeft = edgeMargin;

  if (chosen === 'right') {
    rawLeft = targetRect.right + gap;
    rawTop = targetRect.top + targetRect.height / 2 - height / 2;
  } else if (chosen === 'left') {
    rawLeft = targetRect.left - gap - width;
    rawTop = targetRect.top + targetRect.height / 2 - height / 2;
  } else if (chosen === 'bottom') {
    rawTop = targetRect.bottom + gap;
    rawLeft = targetRect.left + targetRect.width / 2 - width / 2;
  } else {
    rawTop = targetRect.top - gap - height;
    rawLeft = targetRect.left + targetRect.width / 2 - width / 2;
  }

  const clampedLeft = Math.max(edgeMargin, Math.min(rawLeft, viewport.width - width - edgeMargin));
  const clampedTop = Math.max(edgeMargin, Math.min(rawTop, viewport.height - height - edgeMargin));

  return {
    top: Math.round(clampedTop),
    left: Math.round(clampedLeft),
    placement: chosen,
    maxWidth: Math.round(maxWidth)
  };
}
