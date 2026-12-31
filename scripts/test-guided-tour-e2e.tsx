// scripts/test-guided-tour-e2e.tsx
// Real React 19 <StrictMode> + happy-dom + Live Express HTTP Backend E2E verification
// covering all 7 mandatory scenarios (Existing Circle, New Circle, Interrupted Tour,
// Skip, Finish, Selector Validation, and Responsive Desktop/Tablet/Mobile).

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Window } from 'happy-dom';
import React, { StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { WorkspaceGuidedTour } from '../src/components/common/WorkspaceGuidedTour.tsx';
import {
  clearLoginSessionTourState,
  startNewLoginSession
} from '../src/components/common/guidedTourUtils.ts';
import { clearWorkspaceSessionToken } from '../src/services/guidedTourService.ts';
import { GUIDED_TOUR_CONFIGS } from '../src/config/guidedTourConfig.ts';
import type { CircleUser } from '../src/types/circle.ts';

const BASE_URL = 'http://127.0.0.1:3000';

// Setup happy-dom globals BEFORE React DOM renders
const happyWindow = new Window({ url: BASE_URL, width: 1440, height: 900 });
const originalFetch = globalThis.fetch.bind(globalThis);

function installDomGlobals(win: Window) {
  Object.defineProperty(globalThis, 'window', { value: win, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'document', { value: win.document, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'HTMLElement', { value: win.HTMLElement, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'Element', { value: win.Element, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'Node', { value: win.Node, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'KeyboardEvent', { value: win.KeyboardEvent, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'MouseEvent', { value: win.MouseEvent, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'requestAnimationFrame', {
    value: (cb: FrameRequestCallback) => setTimeout(() => cb(Date.now()), 0),
    configurable: true,
    writable: true
  });
  Object.defineProperty(globalThis, 'cancelAnimationFrame', {
    value: (id: number) => clearTimeout(id),
    configurable: true,
    writable: true
  });
  (win as unknown as Record<string, unknown>).requestAnimationFrame = globalThis.requestAnimationFrame;
  (win as unknown as Record<string, unknown>).cancelAnimationFrame = globalThis.cancelAnimationFrame;

  // Route relative /api/* fetch calls to live Express server on 127.0.0.1:3000
  const routedFetch: typeof fetch = (input, init) => {
    if (typeof input === 'string' && input.startsWith('/')) {
      return originalFetch(`${BASE_URL}${input}`, init);
    }
    return originalFetch(input, init);
  };
  Object.defineProperty(globalThis, 'fetch', { value: routedFetch, configurable: true, writable: true });
  (win as unknown as Record<string, unknown>).fetch = routedFetch;
}

installDomGlobals(happyWindow);

const CIRCLE_NAV_KEYS = ['overview', 'profile', 'members', 'risalah', 'feedback'] as const;

function setViewportSize(width: number, height: number) {
  Object.defineProperty(happyWindow, 'innerWidth', { value: width, configurable: true });
  Object.defineProperty(happyWindow, 'innerHeight', { value: height, configurable: true });
}

function mountCircleNavTargets(container: HTMLElement, viewport: { width: number; height: number }) {
  const isDesktop = viewport.width >= 1024;
  container.innerHTML = '';

  // Mirrors CircleDashboard + CircleSidebar: desktop sidebar + mobile bottom nav coexist,
  // with data-tour attached ONLY to the active breakpoint's nav elements.
  const desktopAside = document.createElement('aside');
  const mobileNav = document.createElement('nav');

  CIRCLE_NAV_KEYS.forEach((key, idx) => {
    const dBtn = document.createElement('button');
    dBtn.type = 'button';
    dBtn.textContent = `Desktop ${key}`;
    if (isDesktop) {
      dBtn.setAttribute('data-tour', `circle-nav-${key}`);
      dBtn.style.display = 'flex';
      dBtn.getBoundingClientRect = () =>
        ({
          top: 90 + idx * 52,
          left: 16,
          width: 220,
          height: 42,
          right: 236,
          bottom: 132 + idx * 52,
          x: 16,
          y: 90 + idx * 52,
          toJSON: () => ({})
        }) as DOMRect;
    } else {
      dBtn.style.display = 'none';
      dBtn.getBoundingClientRect = () =>
        ({ top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    }
    desktopAside.appendChild(dBtn);

    const mBtn = document.createElement('button');
    mBtn.type = 'button';
    mBtn.textContent = `Mobile ${key}`;
    if (!isDesktop) {
      mBtn.setAttribute('data-tour', `circle-nav-${key}`);
      mBtn.style.display = 'flex';
      const slotW = Math.floor(viewport.width / 5);
      mBtn.getBoundingClientRect = () =>
        ({
          top: viewport.height - 58,
          left: idx * slotW + 4,
          width: slotW - 8,
          height: 48,
          right: (idx + 1) * slotW - 4,
          bottom: viewport.height - 10,
          x: idx * slotW + 4,
          y: viewport.height - 58,
          toJSON: () => ({})
        }) as DOMRect;
    } else {
      mBtn.style.display = 'none';
      mBtn.getBoundingClientRect = () =>
        ({ top: 0, left: 0, width: 0, height: 0, right: 0, bottom: 0, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    }
    mobileNav.appendChild(mBtn);
  });

  container.appendChild(desktopAside);
  container.appendChild(mobileNav);
}

async function waitForCondition(predicate: () => boolean, timeoutMs = 4000, label = 'condition') {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise(r => setTimeout(r, 30));
  }
  throw new Error(`Timed out waiting for ${label} after ${timeoutMs}ms`);
}

function getDialog(): HTMLElement | null {
  return document.body.querySelector('[data-guided-tour-root="true"] [role="dialog"]');
}

function getDialogButtons(): HTMLButtonElement[] {
  const dialog = getDialog();
  if (!dialog) return [];
  return Array.from(dialog.querySelectorAll('button'));
}

function readDbRecord(userId: string, workspaceId = 'circle', tourVersion = 'v1.0') {
  const dbPath = path.resolve(process.cwd(), 'data', 'guided_tour_onboarding.sqlite');
  const db = new DatabaseSync(dbPath);
  try {
    return db
      .prepare(
        `SELECT status, started_at, completed_at, skipped_at
         FROM guided_tour_onboarding
         WHERE user_id = ? AND workspace_id = ? AND tour_version = ?`
      )
      .get(userId, workspaceId, tourVersion) as
      | {
          status: string;
          started_at: string | null;
          completed_at: string | null;
          skipped_at: string | null;
        }
      | undefined;
  } finally {
    db.close();
  }
}

let passed = 0;
async function test(name: string, fn: () => Promise<void>) {
  await fn();
  passed += 1;
  console.log(`  [PASS] ${name}`);
}

async function run() {
  console.log('\n=== AICON 2027 First-Time Guided Tour React <StrictMode> E2E Verification ===\n');

  const ts = Date.now();
  const existingCircleUser: CircleUser = {
    userId: `E2E_EXISTING_CIRCLE_${ts}`,
    username: `qcc_existing_${ts}`,
    role: 'CIRCLE',
    circleId: 'C008',
    participationId: 'CP00008',
    leaderEmployeeId: 'EMP-1008',
    email: 'existing@adr-group.com',
    circleName: 'QCC Pia'
  };

  const newCircleUser: CircleUser = {
    userId: `E2E_NEW_CIRCLE_${ts}`,
    username: `qcc_new_${ts}`,
    role: 'CIRCLE',
    circleId: 'C099',
    participationId: 'CP00099',
    leaderEmployeeId: 'EMP-1099',
    email: 'newcircle@adr-group.com',
    circleName: 'QCC Baru 2027'
  };

  const finishCircleUser: CircleUser = {
    userId: `E2E_FINISH_CIRCLE_${ts}`,
    username: `qcc_finish_${ts}`,
    role: 'CIRCLE',
    circleId: 'C077',
    participationId: 'CP00077',
    leaderEmployeeId: 'EMP-1077',
    email: 'finish@adr-group.com',
    circleName: 'QCC Finish Test'
  };

  const responsiveUser: CircleUser = {
    userId: `E2E_RESP_CIRCLE_${ts}`,
    username: `qcc_resp_${ts}`,
    role: 'CIRCLE',
    circleId: 'C055',
    participationId: 'CP00055',
    leaderEmployeeId: 'EMP-1055',
    email: 'resp@adr-group.com',
    circleName: 'QCC Responsive'
  };

  const allTestUserIds = [
    existingCircleUser.userId,
    newCircleUser.userId,
    finishCircleUser.userId,
    responsiveUser.userId
  ];

  const navHost = document.createElement('div');
  const appHost = document.createElement('div');
  document.body.appendChild(navHost);
  document.body.appendChild(appHost);

  const mountTourInStrictMode = (user: CircleUser): Root => {
    const root = createRoot(appHost);
    root.render(
      <StrictMode>
        <WorkspaceGuidedTour workspaceId="circle" user={user} isWorkspaceReady={true} />
      </StrictMode>
    );
    return root;
  };

  try {
    // TEST 1: Existing Circle auto-opens in <StrictMode> from Step 1 + persists In Progress + blocks Escape/overlay
    await test('Test 1 — Existing Circle: Auto-opens in React <StrictMode> from Step 1, persists In Progress, blocks Escape/Overlay', async () => {
      clearWorkspaceSessionToken();
      setViewportSize(1440, 900);
      mountCircleNavTargets(navHost, { width: 1440, height: 900 });

      const root = mountTourInStrictMode(existingCircleUser);
      try {
        await waitForCondition(() => Boolean(getDialog()), 4000, 'Guided Tour popover to mount');
        const dialog = getDialog()!;
        assert.ok(dialog.textContent?.includes('1 / 5'), 'Must display 1 / 5 indicator');
        assert.ok(dialog.textContent?.includes('Overview Circle'), 'Must start at Step 1');

        const buttons = getDialogButtons();
        assert.equal(buttons.length, 2, 'Step 1 must have strictly 2 buttons (no Close/X)');
        assert.equal(buttons[0].textContent?.trim(), 'Skip');
        assert.equal(buttons[1].textContent?.trim(), 'Next');

        // Wait for non-blocking In Progress persistence to land in SQLite
        await waitForCondition(
          () => readDbRecord(existingCircleUser.userId)?.status === 'In Progress',
          3000,
          'In Progress DB persistence'
        );

        // Escape MUST NOT close tour
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        await new Promise(r => setTimeout(r, 80));
        assert.ok(getDialog(), 'Escape must NOT close Guided Tour');

        // Overlay click MUST NOT close tour
        const backdrop = document.body.querySelector(
          '[data-guided-tour-root="true"] > div[aria-hidden="true"]'
        ) as HTMLElement | null;
        assert.ok(backdrop, 'Spotlight backdrop must exist');
        backdrop.click();
        await new Promise(r => setTimeout(r, 80));
        assert.ok(getDialog(), 'Overlay click must NOT close Guided Tour');
      } finally {
        root.unmount();
        await new Promise(r => setTimeout(r, 50));
      }
    });

    // TEST 2: Newly registered Circle auto-opens in <StrictMode> from Step 1
    await test('Test 2 — New Circle: Newly registered Circle account auto-opens from Step 1', async () => {
      clearWorkspaceSessionToken();
      setViewportSize(1440, 900);
      mountCircleNavTargets(navHost, { width: 1440, height: 900 });

      const root = mountTourInStrictMode(newCircleUser);
      try {
        await waitForCondition(() => Boolean(getDialog()), 4000, 'New Circle Guided Tour popover');
        const dialog = getDialog()!;
        assert.ok(dialog.textContent?.includes('1 / 5'));
        assert.ok(dialog.textContent?.includes('Overview Circle'));
      } finally {
        root.unmount();
        await new Promise(r => setTimeout(r, 50));
      }
    });

    // TEST 3: Interrupted Tour (advance to Step 2, unmount/refresh, remount -> restarts from Step 1)
    await test('Test 3 — Interrupted Tour: Advancing to Step 2 then refreshing restarts from Step 1', async () => {
      clearWorkspaceSessionToken();
      setViewportSize(1440, 900);
      mountCircleNavTargets(navHost, { width: 1440, height: 900 });

      const root1 = mountTourInStrictMode(existingCircleUser);
      try {
        await waitForCondition(() => Boolean(getDialog()), 4000, 'Interrupted tour initial open');
        // Click Next -> Step 2
        const nextBtn = getDialogButtons()[1];
        nextBtn.click();
        await waitForCondition(
          () => Boolean(getDialog()?.textContent?.includes('2 / 5')),
          3000,
          'Step 2 transition'
        );
        assert.ok(getDialog()?.textContent?.includes('Circle Profile'));
        const step2Buttons = getDialogButtons();
        assert.equal(step2Buttons[0].textContent?.trim(), 'Previous');
        assert.equal(step2Buttons[1].textContent?.trim(), 'Next');
      } finally {
        // Simulate browser refresh / leaving before Skip or Finish
        root1.unmount();
        await new Promise(r => setTimeout(r, 60));
      }

      // Re-enter workspace (fresh mount, status in DB is 'In Progress')
      clearWorkspaceSessionToken();
      const root2 = mountTourInStrictMode(existingCircleUser);
      try {
        await waitForCondition(() => Boolean(getDialog()), 4000, 'Tour reopen after interrupt');
        const dialog = getDialog()!;
        assert.ok(dialog.textContent?.includes('1 / 5'), 'Interrupted tour MUST restart from Step 1');
        assert.ok(dialog.textContent?.includes('Overview Circle'));
      } finally {
        root2.unmount();
        await new Promise(r => setTimeout(r, 50));
      }
    });

    // TEST 4: Skip persists Skipped and never auto-opens again on v1.0
    await test('Test 4 — Skip: Clicking Skip saves Skipped and prevents auto-open on revisit', async () => {
      clearWorkspaceSessionToken();
      setViewportSize(1440, 900);
      mountCircleNavTargets(navHost, { width: 1440, height: 900 });

      const root1 = mountTourInStrictMode(existingCircleUser);
      try {
        await waitForCondition(() => Boolean(getDialog()), 4000, 'Tour open before Skip');
        const skipBtn = getDialogButtons()[0];
        assert.equal(skipBtn.textContent?.trim(), 'Skip');
        skipBtn.click();

        await waitForCondition(() => !getDialog(), 4000, 'Tour close after Skip');
        const rec = readDbRecord(existingCircleUser.userId);
        assert.equal(rec?.status, 'Skipped');
        assert.ok(rec?.started_at, 'started_at must be preserved');
        assert.ok(rec?.skipped_at, 'skipped_at must be populated');
        assert.equal(rec?.completed_at, null, 'completed_at must remain null');
      } finally {
        root1.unmount();
        await new Promise(r => setTimeout(r, 50));
      }

      // Revisit -> MUST NOT auto-open
      clearWorkspaceSessionToken();
      const root2 = mountTourInStrictMode(existingCircleUser);
      try {
        await new Promise(r => setTimeout(r, 450));
        assert.equal(getDialog(), null, 'Skipped tour MUST NOT auto-open again on v1.0');
      } finally {
        root2.unmount();
        await new Promise(r => setTimeout(r, 50));
      }
    });

    // TEST 5: Finish steps through 1..5, tests Previous, clicks Finish -> saves Completed -> no auto-open
    await test('Test 5 — Finish: Full 5-step walkthrough saves Completed and prevents auto-open on revisit', async () => {
      clearWorkspaceSessionToken();
      setViewportSize(1440, 900);
      mountCircleNavTargets(navHost, { width: 1440, height: 900 });

      const root1 = mountTourInStrictMode(finishCircleUser);
      try {
        await waitForCondition(() => Boolean(getDialog()), 4000, 'Tour open for Finish test');

        for (let step = 2; step <= 5; step++) {
          getDialogButtons()[1].click();
          await waitForCondition(
            () => Boolean(getDialog()?.textContent?.includes(`${step} / 5`)),
            3000,
            `Step ${step} / 5`
          );
        }

        // Verify Previous from Step 5 -> Step 4 and back to Step 5
        assert.equal(getDialogButtons()[0].textContent?.trim(), 'Previous');
        assert.equal(getDialogButtons()[1].textContent?.trim(), 'Finish');
        getDialogButtons()[0].click();
        await waitForCondition(() => Boolean(getDialog()?.textContent?.includes('4 / 5')), 3000, 'Back to 4 / 5');
        getDialogButtons()[1].click();
        await waitForCondition(() => Boolean(getDialog()?.textContent?.includes('5 / 5')), 3000, 'Return to 5 / 5');

        // Click Finish
        const finishBtn = getDialogButtons()[1];
        assert.equal(finishBtn.textContent?.trim(), 'Finish');
        finishBtn.click();

        await waitForCondition(() => !getDialog(), 4000, 'Tour close after Finish');
        const rec = readDbRecord(finishCircleUser.userId);
        assert.equal(rec?.status, 'Completed');
        assert.ok(rec?.started_at, 'started_at must be preserved');
        assert.ok(rec?.completed_at, 'completed_at must be populated');
        assert.equal(rec?.skipped_at, null, 'skipped_at must remain null');
      } finally {
        root1.unmount();
        await new Promise(r => setTimeout(r, 50));
      }

      // Revisit -> MUST NOT auto-open
      clearWorkspaceSessionToken();
      const root2 = mountTourInStrictMode(finishCircleUser);
      try {
        await new Promise(r => setTimeout(r, 450));
        assert.equal(getDialog(), null, 'Completed tour MUST NOT auto-open again on v1.0');
      } finally {
        root2.unmount();
        await new Promise(r => setTimeout(r, 50));
      }
    });

    // TEST 6: Selector Validation across Desktop and Mobile
    await test('Test 6 — Selector Validation: All 5 Circle selectors are uniquely matched on Desktop & Mobile', async () => {
      for (const vp of [
        { name: 'Desktop', width: 1440, height: 900 },
        { name: 'Mobile', width: 375, height: 667 }
      ]) {
        setViewportSize(vp.width, vp.height);
        mountCircleNavTargets(navHost, vp);
        for (const step of GUIDED_TOUR_CONFIGS.circle.steps) {
          const matches = document.querySelectorAll(step.target);
          assert.equal(
            matches.length,
            1,
            `${vp.name} selector ${step.target} expected 1 match, got ${matches.length}`
          );
        }
      }
    });

    // TEST 7: Responsive rendering across Desktop, Tablet, and Mobile
    await test('Test 7 — Responsive: Popover renders inside viewport bounds on Desktop (1440x900), Tablet (820x1180), and Mobile (375x667)', async () => {
      const viewports = [
        { name: 'Desktop', width: 1440, height: 900 },
        { name: 'Tablet', width: 820, height: 1180 },
        { name: 'Mobile', width: 375, height: 667 }
      ];

      for (const vp of viewports) {
        clearWorkspaceSessionToken();
        setViewportSize(vp.width, vp.height);
        mountCircleNavTargets(navHost, vp);

        const root = mountTourInStrictMode(responsiveUser);
        try {
          await waitForCondition(() => Boolean(getDialog()), 4000, `${vp.name} popover mount`);
          const dialog = getDialog()!;
          const left = Number.parseFloat(dialog.style.left);
          const top = Number.parseFloat(dialog.style.top);
          const width = Number.parseFloat(dialog.style.width);
          assert.ok(Number.isFinite(left) && left >= 12, `${vp.name} left=${left}`);
          assert.ok(Number.isFinite(top) && top >= 12, `${vp.name} top=${top}`);
          assert.ok(
            left + width <= vp.width - 12 + 0.5,
            `${vp.name} right overflow: ${left + width} > ${vp.width - 12}`
          );
        } finally {
          root.unmount();
          await new Promise(r => setTimeout(r, 50));
        }
      }
    });

    // TEST 8: Per-Login-Session policy — re-opens after logout + re-login even when previously Skipped/Completed
    await test('Test 8 — Per-Login-Session: Re-opens from Step 1 on new loginSessionId after logout even when previously Completed/Skipped', async () => {
      setViewportSize(1440, 900);
      mountCircleNavTargets(navHost, { width: 1440, height: 900 });

      // Simulate logout + fresh login for finishCircleUser (already Completed in Test 5)
      clearWorkspaceSessionToken();
      clearLoginSessionTourState();
      const newSessionId = startNewLoginSession();
      const reLoggedInUser: CircleUser = {
        ...finishCircleUser,
        loginSessionId: newSessionId
      };

      const rootReLogin = mountTourInStrictMode(reLoggedInUser);
      try {
        await waitForCondition(() => Boolean(getDialog()), 4000, 're-login tour dialog');
        const dialogText = getDialog()!.textContent || '';
        assert.ok(dialogText.includes('1 / 5'), `Expected Step 1 / 5 on re-login, got: ${dialogText}`);

        // Skip in this new session
        const skipBtn = getDialogButtons().find(b => b.textContent?.trim() === 'Skip');
        assert.ok(skipBtn, 'Expected Skip button on Step 1');
        skipBtn.click();
        await waitForCondition(() => !getDialog(), 2000, 'tour close on Skip');
      } finally {
        rootReLogin.unmount();
        await new Promise(r => setTimeout(r, 50));
      }

      // Same loginSessionId remount (simulating F5 reload or tab navigation): MUST stay closed
      const rootSameSession = mountTourInStrictMode(reLoggedInUser);
      try {
        await new Promise(r => setTimeout(r, 350));
        assert.equal(getDialog(), null, 'Tour must remain closed within the same loginSessionId');
      } finally {
        rootSameSession.unmount();
        await new Promise(r => setTimeout(r, 50));
      }

      // Logout + login again -> brand new loginSessionId -> MUST open again from 1 / 5
      clearWorkspaceSessionToken();
      clearLoginSessionTourState();
      const thirdSessionId = startNewLoginSession();
      const thirdLoginUser: CircleUser = {
        ...finishCircleUser,
        loginSessionId: thirdSessionId
      };
      const rootThirdLogin = mountTourInStrictMode(thirdLoginUser);
      try {
        await waitForCondition(() => Boolean(getDialog()), 4000, 'third-login tour dialog');
        const dialogText = getDialog()!.textContent || '';
        assert.ok(dialogText.includes('1 / 5'), `Expected Step 1 / 5 on third login, got: ${dialogText}`);
      } finally {
        rootThirdLogin.unmount();
        await new Promise(r => setTimeout(r, 50));
      }
    });
  } finally {
    // Clean up synthetic E2E test records from SQLite
    const dbPath = path.resolve(process.cwd(), 'data', 'guided_tour_onboarding.sqlite');
    if (fs.existsSync(dbPath)) {
      const db = new DatabaseSync(dbPath);
      try {
        const placeholders = allTestUserIds.map(() => '?').join(', ');
        db.prepare(`DELETE FROM guided_tour_onboarding WHERE user_id IN (${placeholders})`).run(
          ...allTestUserIds
        );
      } finally {
        db.close();
      }
    }
    happyWindow.close();
  }

  console.log(`\nALL ${passed} E2E STRICT-MODE GUIDED TOUR SCENARIOS PASSED!\n`);
}

run().catch(err => {
  console.error('\n[E2E FAIL]', err);
  process.exit(1);
});
