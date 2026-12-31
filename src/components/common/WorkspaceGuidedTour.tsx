// src/components/common/WorkspaceGuidedTour.tsx
// Reusable First-Time Interactive Spotlight Guided Tour for all four AICON 2027 workspaces.
// Supports both automatic `first_time` onboarding and future `manual_replay` mode without
// mutating existing workspace workflows, business data, or sidebar preferences.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, ChevronLeft, ChevronRight, Check, Loader2, RefreshCw } from 'lucide-react';
import type { CircleUser } from '../../types/circle';
import type {
  GuidedTourMode,
  GuidedTourStepConfig,
  GuidedTourWorkspaceConfig,
  GuidedTourWorkspaceId
} from '../../types/guidedTour';
import {
  GUIDED_TOUR_CONFIGS,
  validateWorkspaceTourConfig
} from '../../config/guidedTourConfig';
import {
  fetchGuidedTourStatus,
  saveGuidedTourStatus
} from '../../services/guidedTourService';
import {
  computePopoverPosition,
  formatStepIndicator,
  getNavigationButtonsForStep,
  getOrCreateLoginSessionId,
  inspectTourTarget,
  isRectMostlyInViewport,
  markGuidedTourDismissedInSession,
  shouldAutoOpenGuidedTourForSession,
  type TourRect
} from './guidedTourUtils';

export interface GuidedTourSidebarControl {
  isCollapsed: boolean;
  setCollapsedTemporary: (collapsed: boolean) => void;
}

export interface WorkspaceGuidedTourProps {
  workspaceId: GuidedTourWorkspaceId;
  user: CircleUser | null;
  /** Must be true only after auth, role, workspace data, and primary navigation are rendered */
  isWorkspaceReady: boolean;
  /** Mode separation: 'first_time' (auto-trigger + persistent status) vs future 'manual_replay' */
  mode?: GuidedTourMode;
  /** Optional custom config override (defaults to GUIDED_TOUR_CONFIGS[workspaceId]) */
  configOverride?: GuidedTourWorkspaceConfig;
  /** Optional temporary sidebar control when desktop sidebar is collapsed */
  sidebarControl?: GuidedTourSidebarControl;
  /** Configurable wait timeout (ms) for async-rendered targets before fallback */
  targetWaitTimeoutMs?: number;
  /** Future manual replay controls (never mutates first-time persistent status) */
  manualOpen?: boolean;
  onManualClose?: () => void;
}

const SPOTLIGHT_PADDING = 6;
const DEFAULT_POPOVER_WIDTH = 344;
const DEFAULT_POPOVER_HEIGHT = 210;

export const WorkspaceGuidedTour: React.FC<WorkspaceGuidedTourProps> = ({
  workspaceId,
  user,
  isWorkspaceReady,
  mode = 'first_time',
  configOverride,
  sidebarControl,
  targetWaitTimeoutMs = 3500,
  manualOpen = false,
  onManualClose
}) => {
  const config = configOverride ?? GUIDED_TOUR_CONFIGS[workspaceId];

  const validation = useMemo(() => validateWorkspaceTourConfig(config), [config]);
  const activeSteps = validation.activeSteps;

  // Runtime state (separated cleanly from persistent database state)
  const [isOpen, setIsOpen] = useState(false);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<TourRect | null>(null);
  const [popoverSize, setPopoverSize] = useState({
    width: DEFAULT_POPOVER_WIDTH,
    height: DEFAULT_POPOVER_HEIGHT
  });
  const [savingAction, setSavingAction] = useState<'skip' | 'finish' | null>(null);
  const [saveError, setSaveError] = useState<{ action: 'skip' | 'finish'; message: string } | null>(
    null
  );
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800
  }));
  const [isDevReplayMode, setIsDevReplayMode] = useState(false);

  const popoverRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const sidebarTemporarilyExpandedRef = useRef(false);
  const sidebarControlRef = useRef<GuidedTourSidebarControl | undefined>(sidebarControl);
  sidebarControlRef.current = sidebarControl;

  const userRef = useRef<CircleUser | null>(user);
  userRef.current = user;

  // Tracks the last user+workspace+version key that reached a completed decision
  // (either opened the tour or confirmed Skipped/Completed). Never locked prior to async completion
  // so React StrictMode cleanup+remount or transient re-renders never permanently block onboarding.
  const resolvedTriggerKeyRef = useRef<string | null>(null);
  const serverStatusIsTerminalRef = useRef<boolean>(false);
  const isMountedRef = useRef(true);
  const inFlightFinishOrSkipRef = useRef(false);

  const restoreSidebarIfNeeded = useCallback(() => {
    if (sidebarTemporarilyExpandedRef.current) {
      sidebarTemporarilyExpandedRef.current = false;
      sidebarControlRef.current?.setCollapsedTemporary(true);
    }
  }, []);

  const restoreFocusIfNeeded = useCallback(() => {
    const prevEl = previousFocusRef.current;
    previousFocusRef.current = null;
    if (prevEl && typeof prevEl.focus === 'function' && document.contains(prevEl)) {
      window.requestAnimationFrame(() => {
        try {
          prevEl.focus({ preventScroll: true });
        } catch {
          // ignore focus error
        }
      });
    }
  }, []);

  const closeTourCleanly = useCallback(() => {
    setIsOpen(false);
    setTargetRect(null);
    setSaveError(null);
    setSavingAction(null);
    inFlightFinishOrSkipRef.current = false;
    restoreSidebarIfNeeded();
    restoreFocusIfNeeded();
    if (mode === 'manual_replay') {
      onManualClose?.();
    }
  }, [mode, onManualClose, restoreFocusIfNeeded, restoreSidebarIfNeeded]);

  // Always restore temporary sidebar expansion on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      restoreSidebarIfNeeded();
    };
  }, [restoreSidebarIfNeeded]);

  // Wait for a step's target to become uniquely available & visible within timeout
  const waitForValidTarget = useCallback(
    (step: GuidedTourStepConfig, timeoutMs: number): Promise<{ element: HTMLElement; rect: TourRect } | null> => {
      return new Promise((resolve) => {
        const deadline = Date.now() + Math.max(200, timeoutMs);

        const check = () => {
          if (!isMountedRef.current) {
            resolve(null);
            return;
          }

          const inspection = inspectTourTarget(step.target);
          if (inspection.status === 'VALID') {
            resolve({ element: inspection.element, rect: inspection.rect });
            return;
          }

          if (inspection.status === 'AMBIGUOUS_SELECTOR') {
            console.warn(
              `[GuidedTour] Ambiguous selector "${step.target}" for step "${step.step_id}" (${inspection.matchCount} matches). Skipping invalid target.`
            );
            resolve(null);
            return;
          }

          if (Date.now() >= deadline) {
            console.warn(
              `[GuidedTour] Target "${step.target}" for step "${step.step_id}" unavailable (${inspection.status}) after ${timeoutMs}ms.`
            );
            resolve(null);
            return;
          }

          window.setTimeout(check, 80);
        };

        check();
      });
    },
    []
  );

  // Locate the nearest valid step starting from candidateIndex in given direction
  const resolveValidStepIndex = useCallback(
    async (
      startIndex: number,
      direction: 1 | -1,
      timeoutMs: number
    ): Promise<{ index: number; element: HTMLElement; rect: TourRect } | null> => {
      let idx = startIndex;
      while (idx >= 0 && idx < activeSteps.length) {
        const step = activeSteps[idx];
        const found = await waitForValidTarget(step, timeoutMs);
        if (found) {
          return { index: idx, ...found };
        }
        idx += direction;
      }
      return null;
    },
    [activeSteps, waitForValidTarget]
  );

  // Start tour helper (shared by First-Time auto-trigger and future Manual Replay)
  const beginTourFromFirstStep = useCallback(
    async (isCancelled?: () => boolean): Promise<boolean> => {
      const stillActive = () => isMountedRef.current && !(isCancelled?.() ?? false);

      if (!validation.valid) {
        console.warn(`[GuidedTour] ${validation.reason}`);
        return false;
      }

      // Temporarily expand desktop sidebar if collapsed so navigation targets can be spotlighted
      const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 1024;
      if (isDesktop && sidebarControlRef.current?.isCollapsed) {
        sidebarTemporarilyExpandedRef.current = true;
        sidebarControlRef.current.setCollapsedTemporary(false);
        // Allow React + CSS layout transition to paint the expanded sidebar
        await new Promise((r) => window.setTimeout(r, 220));
      }

      if (!stillActive()) {
        restoreSidebarIfNeeded();
        return false;
      }

      const firstValid = await resolveValidStepIndex(0, 1, targetWaitTimeoutMs);
      if (!stillActive()) {
        restoreSidebarIfNeeded();
        return false;
      }

      if (!firstValid) {
        console.warn(
          `[GuidedTour] No valid targets found for workspace "${workspaceId}". Cancelling tour safely without altering persistent status.`
        );
        restoreSidebarIfNeeded();
        if (mode === 'manual_replay') {
          onManualClose?.();
        }
        return false;
      }

      // Capture focus prior to opening so focus can be restored cleanly on exit
      if (document.activeElement instanceof HTMLElement) {
        previousFocusRef.current = document.activeElement;
      }

      setCurrentStepIndex(firstValid.index);
      setTargetRect(firstValid.rect);
      setSaveError(null);
      setIsOpen(true);

      // Non-blocking activity log sync (only writes to backend if server status is not already final,
      // preventing noisy 409 responses on subsequent logins while keeping first-run persistence intact)
      const activeUser = userRef.current;
      if (mode === 'first_time' && activeUser) {
        serverStatusIsTerminalRef.current = false;
        void fetchGuidedTourStatus({
          user: activeUser,
          workspaceId,
          tourVersion: config.tour_version
        })
          .then((statusRes) => {
            if (!statusRes.ok) return;
            const currentStatus = statusRes.record.status;
            if (currentStatus === 'Completed' || currentStatus === 'Skipped') {
              serverStatusIsTerminalRef.current = true;
              return;
            }
            return saveGuidedTourStatus({
              user: activeUser,
              workspaceId,
              tourVersion: config.tour_version,
              status: 'In Progress'
            });
          })
          .catch(() => {
            // Non-fatal by design
          });
      }
      return true;
    },
    [
      config.tour_version,
      mode,
      onManualClose,
      resolveValidStepIndex,
      restoreSidebarIfNeeded,
      targetWaitTimeoutMs,
      validation.reason,
      validation.valid,
      workspaceId
    ]
  );

  const beginTourRef = useRef(beginTourFromFirstStep);
  beginTourRef.current = beginTourFromFirstStep;

  const userIdentityKey = user ? String(user.userId || user.username || '').trim() : '';
  const loginSessionId = userIdentityKey
    ? getOrCreateLoginSessionId(user?.loginSessionId)
    : '';

  // Automatic Per-Login-Session Trigger (runs once per loginSessionId + user + workspace + tourVersion
  // after workspace is ready). Never blocked by historical Skipped/Completed records from previous logins.
  // StrictMode-safe: only marks resolvedTriggerKeyRef after an uncancelled decision completes,
  // and depends strictly on primitive identity keys so unrelated parent re-renders cannot cancel it.
  useEffect(() => {
    if (mode !== 'first_time') return;
    if (!isWorkspaceReady || !userIdentityKey || !loginSessionId) return;

    if (!validation.valid) {
      console.warn(`[GuidedTour] ${validation.reason}`);
      return;
    }

    const triggerKey = `${loginSessionId}|${userIdentityKey}|${workspaceId}|${config.tour_version}`;
    if (resolvedTriggerKeyRef.current === triggerKey) {
      return;
    }

    if (
      !shouldAutoOpenGuidedTourForSession({
        loginSessionId,
        userIdentity: userIdentityKey,
        workspaceId,
        tourVersion: config.tour_version
      })
    ) {
      resolvedTriggerKeyRef.current = triggerKey;
      return;
    }

    let cancelled = false;

    const runAutoOpen = async () => {
      const opened = await beginTourRef.current(() => cancelled);
      if (!cancelled && isMountedRef.current && opened) {
        resolvedTriggerKeyRef.current = triggerKey;
      }
    };

    void runAutoOpen();

    return () => {
      cancelled = true;
    };
  }, [
    config.tour_version,
    isWorkspaceReady,
    loginSessionId,
    mode,
    userIdentityKey,
    validation.reason,
    validation.valid,
    workspaceId
  ]);

  // Future Manual Replay Trigger (strictly decoupled from persistent first-time status)
  useEffect(() => {
    if (mode !== 'manual_replay') return;
    if (!manualOpen || !isWorkspaceReady) return;
    void beginTourFromFirstStep();
  }, [beginTourFromFirstStep, isWorkspaceReady, manualOpen, mode]);

  // Measure active target, scroll into view if needed, and keep synced on scroll/resize
  const refreshActiveTargetRect = useCallback(() => {
    if (!isOpen) return;
    const step = activeSteps[currentStepIndex];
    if (!step) return;

    const inspection = inspectTourTarget(step.target);
    if (inspection.status === 'VALID') {
      setTargetRect(inspection.rect);
    }
  }, [activeSteps, currentStepIndex, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const step = activeSteps[currentStepIndex];
    if (!step) return;

    const inspection = inspectTourTarget(step.target);
    if (inspection.status === 'VALID') {
      const vp = { width: window.innerWidth, height: window.innerHeight };
      // Use zero-margin containment check so fixed bottom-bar nav elements on mobile do not trigger page jumps
      if (!isRectMostlyInViewport(inspection.rect, vp, 0)) {
        try {
          inspection.element.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
            inline: 'nearest'
          });
        } catch {
          inspection.element.scrollIntoView();
        }
      }
      setTargetRect(inspection.rect);
      const rafId = window.requestAnimationFrame(refreshActiveTargetRect);
      const timer = window.setTimeout(refreshActiveTargetRect, 220);
      return () => {
        window.cancelAnimationFrame(rafId);
        window.clearTimeout(timer);
      };
    }
  }, [activeSteps, currentStepIndex, isOpen, refreshActiveTargetRect]);

  useEffect(() => {
    if (!isOpen) return;

    let pendingRafId: number | null = null;
    const handleViewportUpdate = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
      refreshActiveTargetRect();
      // Re-measure one frame later so breakpoint switches (Desktop Sidebar <-> Mobile Bottom Nav) lock cleanly
      if (pendingRafId !== null) {
        window.cancelAnimationFrame(pendingRafId);
      }
      pendingRafId = window.requestAnimationFrame(() => {
        pendingRafId = null;
        refreshActiveTargetRect();
      });
    };

    window.addEventListener('resize', handleViewportUpdate);
    window.addEventListener('scroll', handleViewportUpdate, true);

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (popoverRef.current) {
              const r = popoverRef.current.getBoundingClientRect();
              if (r.width > 0 && r.height > 0) {
                setPopoverSize({ width: r.width, height: r.height });
              }
            }
            refreshActiveTargetRect();
          })
        : null;

    if (resizeObserver && popoverRef.current) {
      resizeObserver.observe(popoverRef.current);
    }

    return () => {
      if (pendingRafId !== null) {
        window.cancelAnimationFrame(pendingRafId);
      }
      window.removeEventListener('resize', handleViewportUpdate);
      window.removeEventListener('scroll', handleViewportUpdate, true);
      resizeObserver?.disconnect();
    };
  }, [isOpen, refreshActiveTargetRect]);

  // Keyboard accessibility: focus trap inside popover + block Escape from closing tour
  useEffect(() => {
    if (!isOpen) return;

    // Move initial focus inside popover
    window.requestAnimationFrame(() => {
      const container = popoverRef.current;
      if (!container) return;
      const focusables = container.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusables.length > 0) {
        focusables[focusables.length - 1].focus();
      } else {
        container.focus();
      }
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      // Section 8.1 / GT-22: Escape MUST NOT close the Guided Tour
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      if (e.key === 'Tab' && popoverRef.current) {
        const focusables = Array.from(
          popoverRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (e.shiftKey) {
          if (!active || active === first || !popoverRef.current.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (!active || active === last || !popoverRef.current.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, currentStepIndex]);

  const handleNavigateStep = async (direction: 1 | -1) => {
    if (savingAction !== null) return;
    setSaveError(null);
    const nextCandidate = currentStepIndex + direction;
    const found = await resolveValidStepIndex(nextCandidate, direction, 800);
    if (!found) {
      if (direction === 1) {
        // No more valid steps forward -> close safely without altering persistent status
        console.warn('[GuidedTour] No valid remaining steps. Closing tour safely.');
        closeTourCleanly();
      }
      return;
    }
    setCurrentStepIndex(found.index);
    setTargetRect(found.rect);
  };

  const handleTerminalAction = async (action: 'skip' | 'finish') => {
    if (inFlightFinishOrSkipRef.current || savingAction !== null) return;

    // Manual Replay NEVER alters session dismissal or persistent status (Requirement 12.2 / GT-24)
    if (mode === 'manual_replay') {
      closeTourCleanly();
      return;
    }

    const activeUser = userRef.current;
    if (userIdentityKey && loginSessionId) {
      markGuidedTourDismissedInSession({
        loginSessionId,
        userIdentity: userIdentityKey,
        workspaceId,
        tourVersion: config.tour_version,
        action
      });
      resolvedTriggerKeyRef.current = `${loginSessionId}|${userIdentityKey}|${workspaceId}|${config.tour_version}`;
    }

    // Close overlay immediately & smoothly without blocking on network/API
    closeTourCleanly();

    // Non-blocking activity log persistence (kept compatible with guidedTourService / guidedTourStore;
    // skips redundant PUT if server record is already terminal to avoid HTTP 409 noise on re-logins)
    if (activeUser && !serverStatusIsTerminalRef.current) {
      const targetStatus = action === 'finish' ? 'Completed' : 'Skipped';
      serverStatusIsTerminalRef.current = true;
      void saveGuidedTourStatus({
        user: activeUser,
        workspaceId,
        tourVersion: config.tour_version,
        status: targetStatus
      }).catch(() => {
        // Non-fatal: per-login-session dismissal is already recorded in sessionStorage
      });
    }
  };

  if (!isOpen || !targetRect || activeSteps.length < 2) {
    return null;
  }

  const activeStep = activeSteps[currentStepIndex];
  if (!activeStep) return null;

  const navLayout = getNavigationButtonsForStep(currentStepIndex, activeSteps.length);
  const stepIndicatorText = formatStepIndicator(currentStepIndex, activeSteps.length);

  const spotlightTop = Math.max(0, targetRect.top - SPOTLIGHT_PADDING);
  const spotlightLeft = Math.max(0, targetRect.left - SPOTLIGHT_PADDING);
  const spotlightRight = Math.min(viewport.width, targetRect.right + SPOTLIGHT_PADDING);
  const spotlightBottom = Math.min(viewport.height, targetRect.bottom + SPOTLIGHT_PADDING);
  const spotlightWidth = Math.max(0, spotlightRight - spotlightLeft);
  const spotlightHeight = Math.max(0, spotlightBottom - spotlightTop);

  const popoverPos = computePopoverPosition({
    targetRect: {
      top: spotlightTop,
      left: spotlightLeft,
      right: spotlightRight,
      bottom: spotlightBottom,
      width: spotlightWidth,
      height: spotlightHeight
    },
    popoverWidth: DEFAULT_POPOVER_WIDTH,
    popoverHeight: popoverSize.height || DEFAULT_POPOVER_HEIGHT,
    preferredPlacement: activeStep.placement,
    viewport
  });

  const blockOverlayClick = (e: React.MouseEvent) => {
    // Section 8.1 / GT-22: Clicking overlay MUST NOT close the tour
    e.preventDefault();
    e.stopPropagation();
  };

  const overlayContent = (
    <div
      data-guided-tour-root="true"
      data-guided-tour-workspace={workspaceId}
      data-guided-tour-replay-mode={isDevReplayMode ? 'true' : 'false'}
      className="fixed inset-0 z-[90] pointer-events-none"
    >
      {/* 4-Quadrant Spotlight Backdrop (keeps target visible & crisp; clicks outside do not dismiss tour) */}
      <div
        aria-hidden="true"
        onClick={blockOverlayClick}
        className="fixed bg-[#241B2B]/55 pointer-events-auto transition-all duration-200"
        style={{ top: 0, left: 0, right: 0, height: `${spotlightTop}px` }}
      />
      <div
        aria-hidden="true"
        onClick={blockOverlayClick}
        className="fixed bg-[#241B2B]/55 pointer-events-auto transition-all duration-200"
        style={{
          top: `${spotlightBottom}px`,
          left: 0,
          right: 0,
          bottom: 0
        }}
      />
      <div
        aria-hidden="true"
        onClick={blockOverlayClick}
        className="fixed bg-[#241B2B]/55 pointer-events-auto transition-all duration-200"
        style={{
          top: `${spotlightTop}px`,
          left: 0,
          width: `${spotlightLeft}px`,
          height: `${spotlightHeight}px`
        }}
      />
      <div
        aria-hidden="true"
        onClick={blockOverlayClick}
        className="fixed bg-[#241B2B]/55 pointer-events-auto transition-all duration-200"
        style={{
          top: `${spotlightTop}px`,
          left: `${spotlightRight}px`,
          right: 0,
          height: `${spotlightHeight}px`
        }}
      />

      {/* Interactive Spotlight Ring around Target */}
      <div
        aria-hidden="true"
        className="fixed rounded-2xl border-2 border-[#8B3FC7] ring-4 ring-[#F1EAF8]/45 pointer-events-none transition-all duration-200"
        style={{
          top: `${spotlightTop}px`,
          left: `${spotlightLeft}px`,
          width: `${spotlightWidth}px`,
          height: `${spotlightHeight}px`
        }}
      />

      {/* Guided Tour Popover (No Close button — strictly Skip / Previous / Next / Finish) */}
      <div
        ref={popoverRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="guided-tour-step-title"
        aria-describedby="guided-tour-step-desc"
        tabIndex={-1}
        className="fixed z-[95] pointer-events-auto rounded-2xl border border-[#DDC9EB] bg-white shadow-[0_20px_50px_-14px_rgba(75,28,117,0.35)] p-5 text-[#241B2B] focus:outline-hidden transition-all duration-200"
        style={{
          top: `${popoverPos.top}px`,
          left: `${popoverPos.left}px`,
          width: `${popoverPos.maxWidth}px`,
          maxWidth: `calc(100vw - 24px)`
        }}
      >
        {/* Header: Step Counter Badge */}
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <span className="inline-flex items-center rounded-full bg-[#F1EAF8] border border-[#DDC9EB] px-2.5 py-0.5 text-[11px] font-bold text-[#4B1C75] tabular-nums">
            {stepIndicatorText}
          </span>
          <span className="text-[11px] font-semibold text-[#756B7D]">
            Panduan Workspace
          </span>
        </div>

        {/* Title & Concise Description */}
        <h2
          id="guided-tour-step-title"
          className="text-base font-extrabold font-heading text-[#241B2B] leading-snug"
        >
          {activeStep.title}
        </h2>
        <p
          id="guided-tour-step-desc"
          className="mt-1.5 text-xs sm:text-[13px] text-[#5B5263] leading-relaxed"
        >
          {activeStep.description}
        </p>

        {/* Backend Save Failure Notice + Retry (never falsely marks Completed/Skipped) */}
        {saveError && (
          <div
            role="alert"
            className="mt-3.5 rounded-xl border border-[#F5C6CB] bg-[#FDECEF] p-3 text-xs text-[#9F1239] space-y-2"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#DC4C5A]" />
              <span className="leading-snug font-medium">{saveError.message}</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => void handleTerminalAction(saveError.action)}
                disabled={savingAction !== null}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#4B1C75] hover:bg-[#3D155F] text-white px-3 py-1.5 text-[11px] font-bold transition-colors disabled:opacity-60"
              >
                <RefreshCw className="h-3 w-3 shrink-0" />
                <span>Coba Lagi</span>
              </button>
              <button
                type="button"
                onClick={closeTourCleanly}
                disabled={savingAction !== null}
                className="text-[11px] font-semibold text-[#756B7D] hover:text-[#241B2B] underline underline-offset-2"
              >
                Lanjutkan ke Workspace
              </button>
            </div>
          </div>
        )}

        {/* Navigation Footer: Strictly 2 buttons positioned Left & Right per Section 7 */}
        <div className="mt-4 pt-3.5 border-t border-[#E8E1EF] flex items-center justify-between gap-3">
          {/* Left Button: Skip (Step 1) or Previous (Middle / Last) */}
          {navLayout.leftAction === 'skip' ? (
            <button
              type="button"
              disabled={savingAction !== null}
              onClick={() => void handleTerminalAction('skip')}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E8E1EF] bg-white hover:bg-[#F8F5FC] px-3.5 py-2 text-xs font-semibold text-[#5B5263] hover:text-[#241B2B] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {savingAction === 'skip' && <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />}
              <span>{navLayout.leftLabel}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={savingAction !== null}
              onClick={() => void handleNavigateStep(-1)}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#DDC9EB] bg-white hover:bg-[#F8F5FC] px-3.5 py-2 text-xs font-semibold text-[#4B1C75] transition-colors disabled:opacity-60 cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5 shrink-0" />
              <span>{navLayout.leftLabel}</span>
            </button>
          )}

          {/* Right Button: Next (Step 1 / Middle) or Finish (Last) */}
          {navLayout.rightAction === 'finish' ? (
            <button
              type="button"
              disabled={savingAction !== null}
              onClick={() => void handleTerminalAction('finish')}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#4B1C75] hover:bg-[#3D155F] text-white px-4 py-2 text-xs font-bold shadow-xs transition-colors disabled:opacity-60 cursor-pointer"
            >
              {savingAction === 'finish' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
              ) : (
                <Check className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>{navLayout.rightLabel}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={savingAction !== null}
              onClick={() => void handleNavigateStep(1)}
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#4B1C75] hover:bg-[#3D155F] text-white px-4 py-2 text-xs font-bold shadow-xs transition-colors disabled:opacity-60 cursor-pointer"
            >
              <span>{navLayout.rightLabel}</span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(overlayContent, document.body);
};

export default WorkspaceGuidedTour;
