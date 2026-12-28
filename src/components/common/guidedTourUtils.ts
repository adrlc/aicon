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

/**
 * Determines whether First-Time Guided Tour should auto-start based on persistent status.
 * Not Started and In Progress both start from Step 1; Skipped and Completed never auto-open.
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
