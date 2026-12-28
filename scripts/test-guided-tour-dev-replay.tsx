// scripts/test-guided-tour-dev-replay.tsx
// Comprehensive Acceptance Tests (Tests A through G) for Developer-Only Guided Tour Reset
// (Development Replay Mode) across all 4 AICON 2027 workspaces.
//
// Part 1: Verifies live Express server on 127.0.0.1:3000 rejects unauthenticated (401),
//         rejects all 4 business roles (403), and ignores forged X-Aicon-Developer-Auth / ?replay=true.
// Part 2: Spins up an isolated in-memory Express + SQLite harness (leaving production SQLite files
//         100% untouched) and runs real HTTP + real React <WorkspaceGuidedTour> E2E tests for:
//         - Test A: Reset all 4 workspaces to development 'Not Started' (and zero auto-reset before command)
//         - Test B: Guided Tour replays from Step 1 across all 4 workspaces even when normal status is final
//         - Test C: Skip during replay marks development 'Skipped', stops re-open in same cycle, normal untouched
//         - Test D: Finish during replay marks development 'Completed', stops re-open in same cycle, normal untouched
//         - Test E: Re-running explicit reset starts a new cycle and replays from Step 1 again
//         - Test F: Normal users (Completed & Skipped) never auto-open and normal records remain untouched
//         - Test G: Unauthorized users & invalid/missing reset commands are blocked; zero reset UI in tour

import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import { DatabaseSync } from 'node:sqlite';
import { Window } from 'happy-dom';
import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';

const LIVE_BASE_URL = 'http://127.0.0.1:3000';

// Setup happy-dom environment BEFORE importing React components
const win = new Window({ url: `${LIVE_BASE_URL}/circle`, width: 1280, height: 800 });
Object.defineProperty(globalThis, 'window', { value: win, configurable: true });
Object.defineProperty(globalThis, 'document', { value: win.document, configurable: true });
Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true });
Object.defineProperty(globalThis, 'HTMLElement', { value: win.HTMLElement, configurable: true });
Object.defineProperty(globalThis, 'Node', { value: win.Node, configurable: true });
Object.defineProperty(globalThis, 'Element', { value: win.Element, configurable: true });
Object.defineProperty(globalThis, 'MutationObserver', { value: win.MutationObserver, configurable: true });
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

let activeFetchBaseUrl = LIVE_BASE_URL;
const nativeFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  if (typeof input === 'string' && input.startsWith('/')) {
    return nativeFetch(`${activeFetchBaseUrl}${input}`, init);
  }
  return nativeFetch(input, init);
}) as typeof fetch;

const { GuidedTourStore } = await import('../server/guidedTourStore.ts');
const { GuidedTourDevReplayStore } = await import('../server/guidedTourDevReplayStore.ts');
const {
  issueWorkspaceSessionToken,
  verifyWorkspaceSessionToken
} = await import('../server/guidedTourSession.ts');
const {
  claimFirstRunDeveloperPasscode,
  verifyDeveloperSessionToken
} = await import('../server/faqDeveloperAuth.ts');
const {
  GUIDED_TOUR_RESET_COMMAND,
  VALID_GUIDED_TOUR_WORKSPACES,
  isValidGuidedTourPersistableStatus,
  isValidGuidedTourResetCommand,
  isValidGuidedTourWorkspaceId,
  isValidTourVersion
} = await import('../src/types/guidedTour.ts');
const { GUIDED_TOUR_CONFIGS } = await import('../src/config/guidedTourConfig.ts');
const { WorkspaceGuidedTour } = await import('../src/components/common/WorkspaceGuidedTour.tsx');
const {
  clearWorkspaceSessionToken,
  fetchDevGuidedTourReplayStatus,
  triggerDevGuidedTourResetAllWorkspaces
} = await import('../src/services/guidedTourService.ts');
const {
  clearDeveloperSession,
  setDeveloperSession
} = await import('../src/services/developerSessionMemory.ts');

import type { CircleUser } from '../src/types/circle';
import type { GuidedTourWorkspaceId } from '../src/types/guidedTour';

let passed = 0;
let failed = 0;

async function runTest(name: string, fn: () => Promise<void> | void): Promise<void> {
  try {
    await fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL: ${name}`);
    console.error('  ', err instanceof Error ? err.message : String(err));
  }
}

async function waitFor(predicate: () => boolean, timeoutMs = 4500): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 25));
    });
  }
  throw new Error('Timed out waiting for condition');
}

async function sleepAct(ms: number): Promise<void> {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
}

function mountTargetsForWorkspace(host: HTMLElement, workspaceId: GuidedTourWorkspaceId): void {
  host.innerHTML = '';
  const cfg = GUIDED_TOUR_CONFIGS[workspaceId];
  cfg.steps
    .filter((s) => s.active)
    .forEach((step, idx) => {
      const m = step.target.match(/\[data-tour="([^"]+)"\]/);
      assert.ok(m, `Invalid target selector: ${step.target}`);
      const btn = document.createElement('button');
      btn.setAttribute('data-tour', m[1]);
      btn.textContent = step.title;
      btn.getBoundingClientRect = () =>
        ({
          top: 80 + idx * 52,
          left: 24,
          right: 210,
          bottom: 120 + idx * 52,
          width: 186,
          height: 40,
          x: 24,
          y: 80 + idx * 52,
          toJSON: () => ({})
        }) as DOMRect;
      host.appendChild(btn);
    });
}

const USERS: Record<GuidedTourWorkspaceId, CircleUser> = {
  circle: {
    userId: 'NORM-CIRCLE-01',
    username: 'qcc_alpha',
    role: 'CIRCLE',
    circleId: 'C001',
    participationId: 'CP00001',
    leaderEmployeeId: 'EMP-101',
    email: 'circle@adr-group.com',
    circleName: 'QCC Alpha'
  },
  facilitator: {
    userId: 'NORM-FAC-01',
    username: 'fac_alpha',
    role: 'FACILITATOR',
    circleId: 'FAC-01',
    participationId: 'FAC-01',
    leaderEmployeeId: 'EMP-201',
    email: 'fac@adr-group.com',
    circleName: 'Facilitator Alpha'
  },
  business_unit_committee: {
    userId: 'NORM-BU-01',
    username: 'bu_alpha',
    role: 'COMMITTEE',
    circleId: 'BU-01',
    participationId: 'BU-01',
    leaderEmployeeId: 'EMP-301',
    email: 'bu@adr-group.com',
    circleName: 'Komite Unit Alpha',
    picUnit: 'PT Selamat Sempurna Tbk',
    lokasi: 'Bitung'
  },
  central_committee_hc: {
    userId: 'NORM-HC-01',
    username: 'hc_alpha',
    role: 'COMMITTEE',
    circleId: 'ALL',
    participationId: 'HC',
    leaderEmployeeId: 'EMP-401',
    email: 'hc@adr-group.com',
    circleName: 'Central Committee HC',
    picUnit: 'ALL',
    lokasi: ''
  }
};

async function startIsolatedTestServer() {
  const normalStore = new GuidedTourStore(':memory:');
  const devReplayStore = new GuidedTourDevReplayStore(':memory:');
  const devAuthDb = new DatabaseSync(':memory:');
  devAuthDb.exec(`
    CREATE TABLE faq_developer_auth (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      developer_name TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      claimed_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  const claimed = claimFirstRunDeveloperPasscode(devAuthDb, {
    developerName: 'Dev QA Engineer',
    passcode: 'DevPasscode!2027'
  });
  assert.equal(claimed.ok, true);
  if (!claimed.ok) throw new Error('Failed to claim dev passcode');

  const app = express();
  app.use(express.json());

  app.post('/api/auth/workspace-session', (req, res) => {
    const issued = issueWorkspaceSessionToken({
      userId: String(req.body?.userId || ''),
      username: String(req.body?.username || ''),
      role: String(req.body?.role || ''),
      picUnit: req.body?.picUnit,
      lokasi: req.body?.lokasi,
      circleId: req.body?.circleId,
      participationId: req.body?.participationId
    });
    if (!issued.ok) {
      res.status(400).json({ ok: false, error: issued.error });
      return;
    }
    res.status(200).json({
      ok: true,
      token: issued.token,
      userId: issued.payload.userId,
      authorizedWorkspaces: issued.payload.authorizedWorkspaces
    });
  });

  app.get('/api/guided-tour/status', (req, res) => {
    const session = verifyWorkspaceSessionToken(req.headers.authorization);
    if (!session) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const workspaceId = String(req.query.workspace_id || '').trim();
    const tourVersion = String(req.query.tour_version || '').trim();
    if (!isValidGuidedTourWorkspaceId(workspaceId) || !isValidTourVersion(tourVersion)) {
      res.status(400).json({ ok: false, error: 'Invalid query' });
      return;
    }
    if (!session.authorizedWorkspaces.includes(workspaceId)) {
      res.status(403).json({ ok: false, error: 'Forbidden' });
      return;
    }
    const devHeader =
      typeof req.headers['x-aicon-developer-auth'] === 'string'
        ? req.headers['x-aicon-developer-auth']
        : undefined;
    const dev = verifyDeveloperSessionToken(devHeader);
    if (dev) {
      const replay = devReplayStore.getReplayStatusForWorkspace({
        developerId: dev.developerId,
        workspaceId,
        tourVersion
      });
      if (replay) {
        res.status(200).json({
          ok: true,
          replay_mode: true,
          replay_cycle_id: replay.replayCycleId,
          data: replay.record
        });
        return;
      }
    }
    const record = normalStore.getStatus({ userId: session.userId, workspaceId, tourVersion });
    res.status(200).json({ ok: true, replay_mode: false, data: record });
  });

  app.put('/api/guided-tour/status', (req, res) => {
    const session = verifyWorkspaceSessionToken(req.headers.authorization);
    if (!session) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const workspaceId = String(req.body?.workspace_id || '').trim();
    const tourVersion = String(req.body?.tour_version || '').trim();
    const status = String(req.body?.status || '').trim();
    if (
      !isValidGuidedTourWorkspaceId(workspaceId) ||
      !isValidTourVersion(tourVersion) ||
      !isValidGuidedTourPersistableStatus(status)
    ) {
      res.status(400).json({ ok: false, error: 'Invalid input' });
      return;
    }
    if (!session.authorizedWorkspaces.includes(workspaceId)) {
      res.status(403).json({ ok: false, error: 'Forbidden' });
      return;
    }
    const devHeader =
      typeof req.headers['x-aicon-developer-auth'] === 'string'
        ? req.headers['x-aicon-developer-auth']
        : undefined;
    const dev = verifyDeveloperSessionToken(devHeader);
    if (dev && devReplayStore.getActiveCycle(dev.developerId)) {
      const savedReplay = devReplayStore.upsertReplayStatus({
        developerId: dev.developerId,
        workspaceId,
        tourVersion,
        status
      });
      if (!savedReplay.ok) {
        res.status(savedReplay.code === 'INVALID_TRANSITION' ? 409 : 400).json({
          ok: false,
          code: savedReplay.code,
          error: savedReplay.message
        });
        return;
      }
      res.status(200).json({
        ok: true,
        replay_mode: true,
        replay_cycle_id: savedReplay.replayCycleId,
        idempotent: savedReplay.idempotent,
        data: savedReplay.record
      });
      return;
    }
    const saved = normalStore.upsertStatus({
      userId: session.userId,
      workspaceId,
      tourVersion,
      status
    });
    if (!saved.ok) {
      res.status(saved.code === 'INVALID_TRANSITION' ? 409 : 400).json({
        ok: false,
        code: saved.code,
        error: saved.message
      });
      return;
    }
    res.status(200).json({
      ok: true,
      replay_mode: false,
      idempotent: saved.idempotent,
      data: saved.record
    });
  });

  app.get('/api/dev/guided-tour/status', (req, res) => {
    const dev = verifyDeveloperSessionToken(req.headers.authorization);
    if (!dev) {
      const ws = verifyWorkspaceSessionToken(req.headers.authorization);
      res.status(ws ? 403 : 401).json({ ok: false, error: ws ? 'Forbidden' : 'Unauthorized' });
      return;
    }
    res.status(200).json({
      ok: true,
      data: devReplayStore.getOverview({ developerId: dev.developerId })
    });
  });

  app.post('/api/dev/guided-tour/reset', (req, res) => {
    const dev = verifyDeveloperSessionToken(req.headers.authorization);
    if (!dev) {
      const ws = verifyWorkspaceSessionToken(req.headers.authorization);
      res.status(ws ? 403 : 401).json({ ok: false, error: ws ? 'Forbidden' : 'Unauthorized' });
      return;
    }
    if (!isValidGuidedTourResetCommand(req.body?.command)) {
      res.status(400).json({ ok: false, error: 'Explicit reset command required' });
      return;
    }
    const overview = devReplayStore.resetAllWorkspaces({ developerId: dev.developerId });
    res.status(200).json({ ok: true, message: 'Reset OK', data: overview });
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  return {
    baseUrl,
    normalStore,
    devReplayStore,
    devToken: claimed.token,
    devPayload: claimed.payload,
    close: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      normalStore.close();
      devReplayStore.close();
      devAuthDb.close();
    }
  };
}

async function main() {
  // =========================================================================
  // PART 1: Live Dev Server Security Verification (127.0.0.1:3000)
  // =========================================================================
  await runTest('Test G (Live Server): 401 unauth, 403 all 4 business roles, forged header/query ignored', async () => {
    const unauthStatus = await nativeFetch(`${LIVE_BASE_URL}/api/dev/guided-tour/status`);
    assert.equal(unauthStatus.status, 401);

    const unauthReset = await nativeFetch(`${LIVE_BASE_URL}/api/dev/guided-tour/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ command: GUIDED_TOUR_RESET_COMMAND })
    });
    assert.equal(unauthReset.status, 401);

    // Every single business role token MUST receive 403 on dev replay endpoints
    for (const wsId of VALID_GUIDED_TOUR_WORKSPACES) {
      const u = USERS[wsId];
      const sessRes = await nativeFetch(`${LIVE_BASE_URL}/api/auth/workspace-session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(u)
      });
      const sessJson = (await sessRes.json()) as { token: string };
      assert.ok(sessJson.token);

      const devStatusRes = await nativeFetch(`${LIVE_BASE_URL}/api/dev/guided-tour/status`, {
        headers: { Authorization: `Bearer ${sessJson.token}` }
      });
      assert.equal(devStatusRes.status, 403, `${wsId} must get 403 on GET /api/dev/guided-tour/status`);

      const devResetRes = await nativeFetch(`${LIVE_BASE_URL}/api/dev/guided-tour/reset`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessJson.token}`
        },
        body: JSON.stringify({ command: GUIDED_TOUR_RESET_COMMAND })
      });
      assert.equal(devResetRes.status, 403, `${wsId} must get 403 on POST /api/dev/guided-tour/reset`);

      // Forged X-Aicon-Developer-Auth header & ?replay=true query param MUST NOT activate replay mode
      const forgedRes = await nativeFetch(
        `${LIVE_BASE_URL}/api/guided-tour/status?workspace_id=${wsId}&tour_version=v1.0&replay=true`,
        {
          headers: {
            Authorization: `Bearer ${sessJson.token}`,
            'X-Aicon-Developer-Auth': 'Bearer forged.tampered_sig'
          }
        }
      );
      assert.equal(forgedRes.status, 200);
      const forgedJson = (await forgedRes.json()) as { ok: boolean; replay_mode: boolean };
      assert.equal(forgedJson.ok, true);
      assert.equal(forgedJson.replay_mode, false, `Forged header must NOT activate replay mode on ${wsId}`);
    }
  });

  // =========================================================================
  // PART 2: Full Isolated End-to-End Acceptance Tests (Tests A through G)
  // =========================================================================
  const harness = await startIsolatedTestServer();
  activeFetchBaseUrl = harness.baseUrl;

  const targetHost = document.createElement('div');
  const tourMount = document.createElement('div');
  document.body.appendChild(targetHost);
  document.body.appendChild(tourMount);
  let root: Root = createRoot(tourMount);

  const remountRoot = async () => {
    await act(async () => root.unmount());
    root = createRoot(tourMount);
  };

  try {
    // Pre-seed normal user production onboarding statuses across ALL 4 workspaces
    // Circle = Completed, Facilitator = Skipped, BU Committee = Completed, Central Committee HC = Skipped
    assert.equal(
      harness.normalStore.upsertStatus({
        userId: USERS.circle.userId,
        workspaceId: 'circle',
        tourVersion: 'v1.0',
        status: 'Completed'
      }).ok,
      true
    );
    assert.equal(
      harness.normalStore.upsertStatus({
        userId: USERS.facilitator.userId,
        workspaceId: 'facilitator',
        tourVersion: 'v1.0',
        status: 'Skipped'
      }).ok,
      true
    );
    assert.equal(
      harness.normalStore.upsertStatus({
        userId: USERS.business_unit_committee.userId,
        workspaceId: 'business_unit_committee',
        tourVersion: 'v1.0',
        status: 'Completed'
      }).ok,
      true
    );
    assert.equal(
      harness.normalStore.upsertStatus({
        userId: USERS.central_committee_hc.userId,
        workspaceId: 'central_committee_hc',
        tourVersion: 'v1.0',
        status: 'Skipped'
      }).ok,
      true
    );

    // Activate Developer session in memory (WITHOUT running explicit reset yet!)
    setDeveloperSession({
      token: harness.devToken,
      developerId: harness.devPayload.developerId,
      developerName: harness.devPayload.developerName,
      expiresAt: harness.devPayload.exp * 1000
    });

    // -----------------------------------------------------------------------
    // Test A: Zero auto-reset before command + Explicit Reset initializes all 4 workspaces
    // -----------------------------------------------------------------------
    await runTest('Test A: No auto-reset on login; explicit RESET GUIDED TOUR — ALL WORKSPACES resets all 4 workspaces to Not Started', async () => {
      // Before explicit reset: Replay Mode must be inactive
      const preStatus = await fetchDevGuidedTourReplayStatus();
      assert.equal(preStatus.ok, true);
      if (preStatus.ok) {
        assert.equal(preStatus.data.active, false);
        assert.equal(preStatus.data.replay_cycle_id, null);
      }

      // Missing/invalid explicit command must be rejected with 400
      const badReset = await nativeFetch(`${harness.baseUrl}/api/dev/guided-tour/reset`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${harness.devToken}`
        },
        body: JSON.stringify({ command: 'reset everything' })
      });
      assert.equal(badReset.status, 400);

      // Execute explicit reset command
      const resetRes = await triggerDevGuidedTourResetAllWorkspaces();
      if (!resetRes.ok) {
        throw new Error(resetRes.error);
      }

      assert.equal(resetRes.data.active, true);
      assert.ok(resetRes.data.replay_cycle_id);
      assert.equal(resetRes.data.reset_count, 1);
      for (const wsId of VALID_GUIDED_TOUR_WORKSPACES) {
        assert.equal(
          resetRes.data.workspaces[wsId].status,
          'Not Started',
          `${wsId} development status must be Not Started after reset`
        );
      }
    });

    // -----------------------------------------------------------------------
    // Test B: Guided Tour starts from Step 1 across ALL 4 workspaces during Replay Mode
    // -----------------------------------------------------------------------
    await runTest('Test B: All 4 workspaces start Guided Tour from Step 1 in Development Replay Mode', async () => {
      for (const wsId of VALID_GUIDED_TOUR_WORKSPACES) {
        clearWorkspaceSessionToken();
        mountTargetsForWorkspace(targetHost, wsId);
        await remountRoot();

        await act(async () => {
          root.render(
            React.createElement(WorkspaceGuidedTour, {
              workspaceId: wsId,
              user: USERS[wsId],
              isWorkspaceReady: true
            })
          );
        });

        await waitFor(
          () => document.querySelector(`[data-guided-tour-workspace="${wsId}"]`) !== null
        );
        const tourRoot = document.querySelector(`[data-guided-tour-workspace="${wsId}"]`)!;
        assert.equal(
          tourRoot.getAttribute('data-guided-tour-replay-mode'),
          'true',
          `${wsId} must open in Development Replay Mode`
        );

        const activeStepCount = GUIDED_TOUR_CONFIGS[wsId].steps.filter((s) => s.active).length;
        assert.ok(
          (tourRoot.textContent || '').includes(`1 / ${activeStepCount}`),
          `${wsId} must start at Step 1 (1 / ${activeStepCount})`
        );
        // Zero reset buttons inside the Guided Tour UI
        assert.equal(tourRoot.querySelector('[data-dev-guided-tour-reset]'), null);
      }
    });

    // -----------------------------------------------------------------------
    // Test C: Skip during replay marks dev 'Skipped', stops re-open in cycle, normal 'Completed' untouched
    // -----------------------------------------------------------------------
    await runTest('Test C: Skip on Circle replay marks dev Skipped, prevents re-open in cycle, preserves normal Completed', async () => {
      clearWorkspaceSessionToken();
      mountTargetsForWorkspace(targetHost, 'circle');
      await remountRoot();

      await act(async () => {
        root.render(
          React.createElement(WorkspaceGuidedTour, {
            workspaceId: 'circle',
            user: USERS.circle,
            isWorkspaceReady: true
          })
        );
      });
      await waitFor(() => document.querySelector('[data-guided-tour-workspace="circle"]') !== null);

      const skipBtn = Array.from(document.querySelectorAll('button')).find(
        (b) => b.textContent?.trim() === 'Skip'
      ) as HTMLButtonElement | undefined;
      assert.ok(skipBtn, 'Skip button must be visible on Step 1');
      await act(async () => skipBtn.click());
      await waitFor(() => document.querySelector('[data-guided-tour-workspace="circle"]') === null);

      // Verify development status is Skipped
      const devOverview = await fetchDevGuidedTourReplayStatus();
      assert.equal(devOverview.ok, true);
      if (devOverview.ok) {
        assert.equal(devOverview.data.workspaces.circle.status, 'Skipped');
      }

      // Reopen Circle in the SAME replay cycle -> must NOT auto-open again
      await remountRoot();
      await act(async () => {
        root.render(
          React.createElement(WorkspaceGuidedTour, {
            workspaceId: 'circle',
            user: USERS.circle,
            isWorkspaceReady: true
          })
        );
      });
      await sleepAct(220);
      assert.equal(
        document.querySelector('[data-guided-tour-workspace="circle"]'),
        null,
        'Skipped replay workspace must NOT auto-open again in the same replay cycle'
      );

      // Verify NORMAL Circle onboarding status is STILL Completed
      const normalCircle = harness.normalStore.getStatus({
        userId: USERS.circle.userId,
        workspaceId: 'circle',
        tourVersion: 'v1.0'
      });
      assert.equal(normalCircle.status, 'Completed');
    });

    // -----------------------------------------------------------------------
    // Test D: Finish during replay marks dev 'Completed', stops re-open in cycle, normal 'Skipped' untouched
    // -----------------------------------------------------------------------
    await runTest('Test D: Finish on Facilitator replay marks dev Completed, prevents re-open in cycle, preserves normal Skipped', async () => {
      clearWorkspaceSessionToken();
      mountTargetsForWorkspace(targetHost, 'facilitator');
      await remountRoot();

      await act(async () => {
        root.render(
          React.createElement(WorkspaceGuidedTour, {
            workspaceId: 'facilitator',
            user: USERS.facilitator,
            isWorkspaceReady: true
          })
        );
      });
      await waitFor(
        () => document.querySelector('[data-guided-tour-workspace="facilitator"]') !== null
      );

      // Step through all active steps to Finish
      const totalSteps = GUIDED_TOUR_CONFIGS.facilitator.steps.filter((s) => s.active).length;
      for (let step = 1; step < totalSteps; step++) {
        const nextBtn = Array.from(document.querySelectorAll('button')).find(
          (b) => b.textContent?.trim() === 'Next'
        ) as HTMLButtonElement | undefined;
        assert.ok(nextBtn, `Next button expected on step ${step}`);
        await act(async () => nextBtn.click());
        await waitFor(() =>
          (document.querySelector('[data-guided-tour-workspace="facilitator"]')?.textContent || '').includes(
            `${step + 1} / ${totalSteps}`
          )
        );
      }

      const finishBtn = Array.from(document.querySelectorAll('button')).find(
        (b) => b.textContent?.trim() === 'Finish'
      ) as HTMLButtonElement | undefined;
      assert.ok(finishBtn, 'Finish button expected on final step');
      await act(async () => finishBtn.click());
      await waitFor(
        () => document.querySelector('[data-guided-tour-workspace="facilitator"]') === null
      );

      // Verify development status is Completed
      const devOverview = await fetchDevGuidedTourReplayStatus();
      assert.equal(devOverview.ok, true);
      if (devOverview.ok) {
        assert.equal(devOverview.data.workspaces.facilitator.status, 'Completed');
      }

      // Reopen Facilitator in the SAME cycle -> must NOT auto-open again
      await remountRoot();
      await act(async () => {
        root.render(
          React.createElement(WorkspaceGuidedTour, {
            workspaceId: 'facilitator',
            user: USERS.facilitator,
            isWorkspaceReady: true
          })
        );
      });
      await sleepAct(220);
      assert.equal(
        document.querySelector('[data-guided-tour-workspace="facilitator"]'),
        null,
        'Completed replay workspace must NOT auto-open again in the same replay cycle'
      );

      // Verify NORMAL Facilitator onboarding status is STILL Skipped
      const normalFac = harness.normalStore.getStatus({
        userId: USERS.facilitator.userId,
        workspaceId: 'facilitator',
        tourVersion: 'v1.0'
      });
      assert.equal(normalFac.status, 'Skipped');
    });

    // -----------------------------------------------------------------------
    // Test E: Re-running explicit reset starts a new cycle and replays from Step 1
    // -----------------------------------------------------------------------
    await runTest('Test E: Re-running explicit reset starts a new cycle and replays Circle & Facilitator from Step 1', async () => {
      const before = await fetchDevGuidedTourReplayStatus();
      assert.equal(before.ok, true);
      const prevCycleId = before.ok ? before.data.replay_cycle_id : null;

      const secondReset = await triggerDevGuidedTourResetAllWorkspaces();
      if (!secondReset.ok) {
        throw new Error(secondReset.error);
      }

      assert.notEqual(secondReset.data.replay_cycle_id, prevCycleId);
      assert.equal(secondReset.data.reset_count, 2);
      for (const wsId of VALID_GUIDED_TOUR_WORKSPACES) {
        assert.equal(secondReset.data.workspaces[wsId].status, 'Not Started');
      }

      // Circle (previously Skipped in cycle 1) must now open from Step 1 again!
      clearWorkspaceSessionToken();
      mountTargetsForWorkspace(targetHost, 'circle');
      await remountRoot();
      await act(async () => {
        root.render(
          React.createElement(WorkspaceGuidedTour, {
            workspaceId: 'circle',
            user: USERS.circle,
            isWorkspaceReady: true
          })
        );
      });
      await waitFor(() => document.querySelector('[data-guided-tour-workspace="circle"]') !== null);
      const tourText = document.querySelector('[data-guided-tour-workspace="circle"]')?.textContent || '';
      assert.ok(tourText.includes('1 / 5'), 'Circle must restart from Step 1 after new reset');
    });

    // -----------------------------------------------------------------------
    // Test F: Normal users (Completed & Skipped) are 100% protected after developer resets
    // -----------------------------------------------------------------------
    await runTest('Test F: Normal Completed and Skipped users never auto-open and their records remain intact', async () => {
      // Sign out developer session (regular user browser has NO developer session)
      clearDeveloperSession();

      // Normal Completed Circle user
      clearWorkspaceSessionToken();
      mountTargetsForWorkspace(targetHost, 'circle');
      await remountRoot();
      await act(async () => {
        root.render(
          React.createElement(WorkspaceGuidedTour, {
            workspaceId: 'circle',
            user: USERS.circle,
            isWorkspaceReady: true
          })
        );
      });
      await sleepAct(220);
      assert.equal(
        document.querySelector('[data-guided-tour-workspace="circle"]'),
        null,
        'Normal Completed Circle user must NOT get Guided Tour automatically'
      );

      // Normal Skipped Facilitator user
      clearWorkspaceSessionToken();
      mountTargetsForWorkspace(targetHost, 'facilitator');
      await remountRoot();
      await act(async () => {
        root.render(
          React.createElement(WorkspaceGuidedTour, {
            workspaceId: 'facilitator',
            user: USERS.facilitator,
            isWorkspaceReady: true
          })
        );
      });
      await sleepAct(220);
      assert.equal(
        document.querySelector('[data-guided-tour-workspace="facilitator"]'),
        null,
        'Normal Skipped Facilitator user must NOT get Guided Tour automatically'
      );

      // Confirm ALL 4 normal production records were NEVER modified
      assert.equal(
        harness.normalStore.getStatus({
          userId: USERS.circle.userId,
          workspaceId: 'circle',
          tourVersion: 'v1.0'
        }).status,
        'Completed'
      );
      assert.equal(
        harness.normalStore.getStatus({
          userId: USERS.facilitator.userId,
          workspaceId: 'facilitator',
          tourVersion: 'v1.0'
        }).status,
        'Skipped'
      );
      assert.equal(
        harness.normalStore.getStatus({
          userId: USERS.business_unit_committee.userId,
          workspaceId: 'business_unit_committee',
          tourVersion: 'v1.0'
        }).status,
        'Completed'
      );
      assert.equal(
        harness.normalStore.getStatus({
          userId: USERS.central_committee_hc.userId,
          workspaceId: 'central_committee_hc',
          tourVersion: 'v1.0'
        }).status,
        'Skipped'
      );
    });
  } finally {
    clearDeveloperSession();
    clearWorkspaceSessionToken();
    await act(async () => root.unmount());
    targetHost.remove();
    tourMount.remove();
    await harness.close();
  }

  console.log(`\nDev Replay Acceptance Summary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
