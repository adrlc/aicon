// scripts/test-guided-tour.ts
// Comprehensive verification suite for AICON 2027 First-Time Guided Tour (GT-01..GT-25 + Edge Cases).

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { GuidedTourStore } from '../server/guidedTourStore.ts';
import {
  issueWorkspaceSessionToken,
  resolveAuthorizedWorkspacesForRole,
  verifyWorkspaceSessionToken
} from '../server/guidedTourSession.ts';
import {
  GUIDED_TOUR_CONFIGS,
  MIN_ACTIVE_GUIDED_TOUR_STEPS,
  getActiveStepsForConfig,
  validateWorkspaceTourConfig
} from '../src/config/guidedTourConfig.ts';
import {
  computePopoverPosition,
  formatStepIndicator,
  getNavigationButtonsForStep,
  inspectTourTarget,
  isRectMostlyInViewport,
  shouldAutoOpenFirstTimeTour
} from '../src/components/common/guidedTourUtils.ts';
import { VALID_GUIDED_TOUR_WORKSPACES } from '../src/types/guidedTour.ts';

let passed = 0;
async function test(name: string, fn: () => void | Promise<void>) {
  await fn();
  passed += 1;
  console.log(`  [PASS] ${name}`);
}

async function run() {
  console.log('\n=== AICON 2027 First-Time Guided Tour Automated Verification ===\n');

  // 1. Config & Selector Audit (GT-01..GT-04, GT-15)
  await test('GT-01..GT-04: Independent configs exist for all 4 workspaces with >= 2 active steps', () => {
    assert.equal(VALID_GUIDED_TOUR_WORKSPACES.length, 4);
    for (const ws of VALID_GUIDED_TOUR_WORKSPACES) {
      const cfg = GUIDED_TOUR_CONFIGS[ws];
      assert.ok(cfg, `Missing config for ${ws}`);
      assert.equal(cfg.workspace_id, ws);
      assert.equal(cfg.tour_version, 'v1.0');
      const validation = validateWorkspaceTourConfig(cfg);
      assert.equal(validation.valid, true, `${ws} config must be runnable`);
      assert.ok(
        validation.activeSteps.length >= MIN_ACTIVE_GUIDED_TOUR_STEPS,
        `${ws} must have at least 2 active steps`
      );

      // Unique step_ids & semantic [data-tour="..."] targets
      const stepIds = new Set<string>();
      const targets = new Set<string>();
      for (const step of validation.activeSteps) {
        assert.ok(!stepIds.has(step.step_id), `Duplicate step_id ${step.step_id}`);
        assert.ok(!targets.has(step.target), `Duplicate target ${step.target}`);
        assert.match(step.target, /^\[data-tour="[a-z0-9-]+"\]$/);
        assert.ok(step.title.trim().length > 0);
        assert.ok(step.description.trim().length > 0);
        stepIds.add(step.step_id);
        targets.add(step.target);
      }
    }
  });

  await test('GT-01..GT-04 (DOM Binding Audit): Every configured data-tour target is wired in its workspace component', () => {
    const circleSrc =
      fs.readFileSync(path.resolve('src/components/circle/CircleSidebar.tsx'), 'utf8') +
      fs.readFileSync(path.resolve('src/components/circle/CircleDashboard.tsx'), 'utf8');
    const facSrc = fs.readFileSync(
      path.resolve('src/components/reviewer/ReviewerDashboard.tsx'),
      'utf8'
    );
    const committeeSrc = fs.readFileSync(
      path.resolve('src/components/committee/CommitteeDashboard.tsx'),
      'utf8'
    );

    const checkTargets = (ws: keyof typeof GUIDED_TOUR_CONFIGS, src: string) => {
      for (const step of GUIDED_TOUR_CONFIGS[ws].steps) {
        const match = step.target.match(/^\[data-tour="([^"]+)"\]$/);
        assert.ok(match, `Invalid selector ${step.target}`);
        const token = match[1];
        // Handle dynamic template patterns like `circle-nav-${item.key}` or `hc-nav-${item.id}`
        const isMatchedDirectly = src.includes(token);
        const isCircleNavTemplate =
          ws === 'circle' && token.startsWith('circle-nav-') && src.includes('circle-nav-${item.key}');
        const isBuNavTemplate =
          ws === 'business_unit_committee' &&
          token.startsWith('bu-nav-') &&
          src.includes('bu-nav-${item.id}');
        const isHcNavTemplate =
          ws === 'central_committee_hc' &&
          token.startsWith('hc-nav-') &&
          src.includes('hc-nav-${item.id}');
        assert.ok(
          isMatchedDirectly || isCircleNavTemplate || isBuNavTemplate || isHcNavTemplate,
          `Target ${token} for ${ws} is not wired in workspace source`
        );
      }
    };

    checkTargets('circle', circleSrc);
    checkTargets('facilitator', facSrc);
    checkTargets('business_unit_committee', committeeSrc);
    checkTargets('central_committee_hc', committeeSrc);
  });

  await test('GT-05 & GT-09 & GT-23: Primary color #4B1C75, no Close/X button, Escape blocked, mode separation', () => {
    const tourSrc = fs.readFileSync(
      path.resolve('src/components/common/WorkspaceGuidedTour.tsx'),
      'utf8'
    );
    assert.ok(tourSrc.includes('#4B1C75'), 'Primary brand color #4B1C75 must be used');
    assert.ok(tourSrc.includes("key === 'Escape'"), 'Escape key must be explicitly intercepted');
    assert.ok(
      tourSrc.includes("mode === 'first_time'"),
      'Architectural separation between first_time and manual_replay must exist'
    );
    // Ensure no close icon button or confirmation dialog in popover
    assert.ok(!tourSrc.includes('window.confirm'), 'No confirmation dialog allowed');
    assert.ok(!tourSrc.includes('aria-label="Close"'), 'No Close button allowed on popover');
    assert.ok(!tourSrc.includes('aria-label="Tutup"'), 'No Tutup button allowed on popover');
  });

  await test('GT-06..GT-08: Strict navigation button rules and dynamic step indicator', () => {
    const total = 5;
    assert.deepEqual(getNavigationButtonsForStep(0, total), {
      leftAction: 'skip',
      leftLabel: 'Skip',
      rightAction: 'next',
      rightLabel: 'Next'
    });
    assert.equal(formatStepIndicator(0, total), '1 / 5');

    for (let idx = 1; idx < total - 1; idx++) {
      assert.deepEqual(getNavigationButtonsForStep(idx, total), {
        leftAction: 'previous',
        leftLabel: 'Previous',
        rightAction: 'next',
        rightLabel: 'Next'
      });
      assert.equal(formatStepIndicator(idx, total), `${idx + 1} / 5`);
    }

    assert.deepEqual(getNavigationButtonsForStep(total - 1, total), {
      leftAction: 'previous',
      leftLabel: 'Previous',
      rightAction: 'finish',
      rightLabel: 'Finish'
    });
    assert.equal(formatStepIndicator(total - 1, total), '5 / 5');
  });

  await test('GT-15 (Edge Case): Config with < 2 active steps refuses to run', () => {
    const oneStepConfig = {
      workspace_id: 'circle' as const,
      tour_version: 'v1.0',
      active: true,
      steps: [
        {
          step_id: 'only-one',
          order: 1,
          target: '[data-tour="only-one"]',
          title: 'Only Step',
          description: 'Single step',
          placement: 'bottom' as const,
          active: true
        },
        {
          step_id: 'disabled-step',
          order: 2,
          target: '[data-tour="disabled-step"]',
          title: 'Disabled',
          description: 'Inactive',
          placement: 'bottom' as const,
          active: false
        }
      ]
    };
    assert.equal(getActiveStepsForConfig(oneStepConfig).length, 1);
    const res = validateWorkspaceTourConfig(oneStepConfig);
    assert.equal(res.valid, false);
    assert.ok(res.reason);
  });

  await test('GT-16 (Edge Case): Selector ambiguity detection distinguishes NOT_FOUND vs AMBIGUOUS_SELECTOR', () => {
    const fakeRootZero = {
      querySelectorAll: () => [] as unknown as NodeListOf<Element>
    } as unknown as ParentNode;
    assert.deepEqual(inspectTourTarget('[data-tour="missing"]', fakeRootZero), {
      status: 'NOT_FOUND'
    });

    const fakeRootTwo = {
      querySelectorAll: () => [{}, {}] as unknown as NodeListOf<Element>
    } as unknown as ParentNode;
    assert.deepEqual(inspectTourTarget('[data-tour="dup"]', fakeRootTwo), {
      status: 'AMBIGUOUS_SELECTOR',
      matchCount: 2
    });
  });

  await test('GT-17..GT-19 (Responsive & Off-Screen): Popover always clamps inside viewport on desktop, tablet, mobile', () => {
    const viewports = [
      { name: 'Desktop', width: 1440, height: 900 },
      { name: 'Tablet', width: 820, height: 1180 },
      { name: 'Mobile', width: 375, height: 667 }
    ];
    const targetRects = [
      { top: 10, left: 10, width: 180, height: 40, right: 190, bottom: 50 },
      { top: 610, left: 260, width: 100, height: 44, right: 360, bottom: 654 },
      { top: 400, left: 50, width: 280, height: 180, right: 330, bottom: 580 }
    ];

    for (const vp of viewports) {
      for (const rect of targetRects) {
        const popoverW = Math.min(344, vp.width - 24);
        const popoverH = 220;
        const pos = computePopoverPosition({
          targetRect: rect,
          popoverWidth: popoverW,
          popoverHeight: popoverH,
          preferredPlacement: 'right',
          viewport: vp
        });
        assert.ok(pos.left >= 12, `${vp.name} left out of bounds: ${pos.left}`);
        assert.ok(pos.top >= 12, `${vp.name} top out of bounds: ${pos.top}`);
        assert.ok(
          pos.left + popoverW <= vp.width - 12 + 0.5,
          `${vp.name} right overflow: ${pos.left + popoverW} > ${vp.width - 12}`
        );
        assert.ok(
          pos.top + popoverH <= vp.height - 12 + 0.5,
          `${vp.name} bottom overflow: ${pos.top + popoverH} > ${vp.height - 12}`
        );
      }
    }

    assert.equal(
      isRectMostlyInViewport(
        { top: 1200, left: 20, width: 300, height: 100, right: 320, bottom: 1300 },
        { width: 1280, height: 800 }
      ),
      false
    );
    assert.equal(
      isRectMostlyInViewport(
        { top: 120, left: 20, width: 300, height: 100, right: 320, bottom: 220 },
        { width: 1280, height: 800 }
      ),
      true
    );
  });

  // 2. Persistence Store & State Transitions (GT-10..GT-14, GT-22)
  await test('GT-10..GT-14 & GT-22: SQLite store handles statuses, timestamps, isolation, versioning, and idempotency', () => {
    const store = new GuidedTourStore(':memory:');
    try {
      // Initial state -> Not Started
      const initial = store.getStatus({
        userId: 'USR-MULTI-01',
        workspaceId: 'circle',
        tourVersion: 'v1.0'
      });
      assert.equal(initial.status, 'Not Started');
      assert.equal(shouldAutoOpenFirstTimeTour(initial.status), true);

      // Start tour -> In Progress
      const t1 = '2026-12-27T10:00:00.000Z';
      const rStart = store.upsertStatus({
        userId: 'USR-MULTI-01',
        workspaceId: 'circle',
        tourVersion: 'v1.0',
        status: 'In Progress',
        nowIso: t1
      });
      assert.equal(rStart.ok, true);
      if (rStart.ok) {
        assert.equal(rStart.record.status, 'In Progress');
        assert.equal(rStart.record.started_at, t1);
        assert.equal(rStart.record.completed_at, null);
        assert.equal(rStart.record.skipped_at, null);
        // GT-12: Refresh / leave mid-tour -> In Progress still auto-starts from Step 1
        assert.equal(shouldAutoOpenFirstTimeTour(rStart.record.status), true);
      }

      // Finish tour -> Completed (preserves started_at, sets completed_at, skipped_at stays null)
      const t2 = '2026-12-27T10:02:00.000Z';
      const rFinish = store.upsertStatus({
        userId: 'USR-MULTI-01',
        workspaceId: 'circle',
        tourVersion: 'v1.0',
        status: 'Completed',
        nowIso: t2
      });
      assert.equal(rFinish.ok, true);
      if (rFinish.ok) {
        assert.equal(rFinish.record.status, 'Completed');
        assert.equal(rFinish.record.started_at, t1);
        assert.equal(rFinish.record.completed_at, t2);
        assert.equal(rFinish.record.skipped_at, null);
        assert.equal(shouldAutoOpenFirstTimeTour(rFinish.record.status), false);
      }

      // GT-22: Double-click Finish -> Idempotent (same record, no duplicate)
      const rFinishDup = store.upsertStatus({
        userId: 'USR-MULTI-01',
        workspaceId: 'circle',
        tourVersion: 'v1.0',
        status: 'Completed',
        nowIso: '2026-12-27T10:02:01.000Z'
      });
      assert.equal(rFinishDup.ok, true);
      if (rFinishDup.ok) {
        assert.equal(rFinishDup.idempotent, true);
        assert.equal(rFinishDup.record.completed_at, t2);
      }

      // Terminal Completed cannot downgrade to In Progress or overwrite to Skipped
      const rDowngrade = store.upsertStatus({
        userId: 'USR-MULTI-01',
        workspaceId: 'circle',
        tourVersion: 'v1.0',
        status: 'In Progress'
      });
      assert.equal(rDowngrade.ok, false);
      if (!rDowngrade.ok) assert.equal(rDowngrade.code, 'INVALID_TRANSITION');

      // GT-13: Workspace isolation — same user in facilitator is still Not Started
      const facStatus = store.getStatus({
        userId: 'USR-MULTI-01',
        workspaceId: 'facilitator',
        tourVersion: 'v1.0'
      });
      assert.equal(facStatus.status, 'Not Started');
      assert.equal(shouldAutoOpenFirstTimeTour(facStatus.status), true);

      // GT-10: Skip in facilitator sets skipped_at and keeps completed_at null
      const t3 = '2026-12-27T10:05:00.000Z';
      const rSkip = store.upsertStatus({
        userId: 'USR-MULTI-01',
        workspaceId: 'facilitator',
        tourVersion: 'v1.0',
        status: 'Skipped',
        nowIso: t3
      });
      assert.equal(rSkip.ok, true);
      if (rSkip.ok) {
        assert.equal(rSkip.record.status, 'Skipped');
        assert.equal(rSkip.record.skipped_at, t3);
        assert.equal(rSkip.record.completed_at, null);
        assert.equal(shouldAutoOpenFirstTimeTour(rSkip.record.status), false);
      }

      // GT-14: Versioning isolation — v2.0 in circle is still Not Started even though v1.0 is Completed
      const v2Status = store.getStatus({
        userId: 'USR-MULTI-01',
        workspaceId: 'circle',
        tourVersion: 'v2.0'
      });
      assert.equal(v2Status.status, 'Not Started');
      assert.equal(shouldAutoOpenFirstTimeTour(v2Status.status), true);
    } finally {
      store.close();
    }
  });

  // 3. Session Token & Role Authorization (GT-24, GT-25)
  await test('GT-24 & GT-25 (Unit): Session token signing, tamper rejection, and role-to-workspace mapping', () => {
    assert.deepEqual(resolveAuthorizedWorkspacesForRole({ role: 'CIRCLE' }), ['circle']);
    assert.deepEqual(resolveAuthorizedWorkspacesForRole({ role: 'FACILITATOR' }), ['facilitator']);
    assert.deepEqual(
      resolveAuthorizedWorkspacesForRole({ role: 'COMMITTEE', picUnit: 'SSF - Spin On' }),
      ['business_unit_committee']
    );
    assert.deepEqual(
      resolveAuthorizedWorkspacesForRole({ role: 'COMMITTEE', picUnit: 'ALL', lokasi: '' }),
      ['central_committee_hc']
    );
    assert.deepEqual(
      resolveAuthorizedWorkspacesForRole({
        role: 'COMMITTEE',
        picUnit: '',
        lokasi: '',
        circleId: 'COMM-HC'
      }),
      ['central_committee_hc']
    );

    const issued = issueWorkspaceSessionToken({
      userId: 'USR-TEST-AUTH',
      username: 'qcc_test',
      role: 'CIRCLE'
    });
    assert.equal(issued.ok, true);
    if (issued.ok) {
      const verified = verifyWorkspaceSessionToken(`Bearer ${issued.token}`);
      assert.ok(verified);
      assert.equal(verified?.userId, 'USR-TEST-AUTH');
      assert.deepEqual(verified?.authorizedWorkspaces, ['circle']);

      // Tampered token must fail verification
      const tampered = `${issued.token.slice(0, -3)}xxx`;
      assert.equal(verifyWorkspaceSessionToken(`Bearer ${tampered}`), null);
    }
  });

  // 4. Live HTTP API Integration Tests against port 3000
  const baseUrl = 'http://127.0.0.1:3000';
  const testUserCircle = `TEST_GT_CIRCLE_${Date.now()}`;
  const testUserBu = `TEST_GT_BU_${Date.now()}`;
  const testUserHc = `TEST_GT_HC_${Date.now()}`;

  try {
    await test('GT-24 (HTTP): Unauthenticated & tampered requests return 401', async () => {
      const r1 = await fetch(`${baseUrl}/api/guided-tour/status?workspace_id=circle&tour_version=v1.0`);
      assert.equal(r1.status, 401);

      const r2 = await fetch(`${baseUrl}/api/guided-tour/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer invalid.token.here'
        },
        body: JSON.stringify({
          workspace_id: 'circle',
          tour_version: 'v1.0',
          status: 'Completed'
        })
      });
      assert.equal(r2.status, 401);
    });

    await test('GT-25 (HTTP): Cross-workspace and spoofed user_id requests return 403', async () => {
      // Issue Circle session
      const sRes = await fetch(`${baseUrl}/api/auth/workspace-session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: testUserCircle,
          username: 'circle_test',
          role: 'CIRCLE'
        })
      });
      assert.equal(sRes.status, 200);
      const sJson = (await sRes.json()) as { token: string };
      assert.ok(sJson.token);

      // Cross-workspace GET (Circle trying to access facilitator) -> 403
      const rCrossGet = await fetch(
        `${baseUrl}/api/guided-tour/status?workspace_id=facilitator&tour_version=v1.0`,
        { headers: { Authorization: `Bearer ${sJson.token}` } }
      );
      assert.equal(rCrossGet.status, 403);

      // Cross-workspace PUT (Circle trying to update central_committee_hc) -> 403
      const rCrossPut = await fetch(`${baseUrl}/api/guided-tour/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sJson.token}`
        },
        body: JSON.stringify({
          workspace_id: 'central_committee_hc',
          tour_version: 'v1.0',
          status: 'Skipped'
        })
      });
      assert.equal(rCrossPut.status, 403);

      // Spoofed user_id in body -> 403
      const rSpoof = await fetch(`${baseUrl}/api/guided-tour/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sJson.token}`
        },
        body: JSON.stringify({
          user_id: 'VICTIM_USER_999',
          workspace_id: 'circle',
          tour_version: 'v1.0',
          status: 'Completed'
        })
      });
      assert.equal(rSpoof.status, 403);

      // Business Unit Committee vs Central Committee HC isolation
      const buRes = await fetch(`${baseUrl}/api/auth/workspace-session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: testUserBu,
          username: 'bu_test',
          role: 'COMMITTEE',
          picUnit: 'SSF - Spin On'
        })
      });
      const buJson = (await buRes.json()) as { token: string };
      const rBuToHc = await fetch(
        `${baseUrl}/api/guided-tour/status?workspace_id=central_committee_hc&tour_version=v1.0`,
        { headers: { Authorization: `Bearer ${buJson.token}` } }
      );
      assert.equal(rBuToHc.status, 403);

      const hcRes = await fetch(`${baseUrl}/api/auth/workspace-session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: testUserHc,
          username: 'hc_test',
          role: 'COMMITTEE',
          picUnit: 'ALL',
          lokasi: ''
        })
      });
      const hcJson = (await hcRes.json()) as { token: string };
      const rHcToBu = await fetch(
        `${baseUrl}/api/guided-tour/status?workspace_id=business_unit_committee&tour_version=v1.0`,
        { headers: { Authorization: `Bearer ${hcJson.token}` } }
      );
      assert.equal(rHcToBu.status, 403);

      // Happy path lifecycle for Circle user
      const rInit = await fetch(
        `${baseUrl}/api/guided-tour/status?workspace_id=circle&tour_version=v1.0`,
        { headers: { Authorization: `Bearer ${sJson.token}` } }
      );
      assert.equal(rInit.status, 200);
      const initBody = (await rInit.json()) as { data: { status: string } };
      assert.equal(initBody.data.status, 'Not Started');

      const rInProg = await fetch(`${baseUrl}/api/guided-tour/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sJson.token}`
        },
        body: JSON.stringify({
          workspace_id: 'circle',
          tour_version: 'v1.0',
          status: 'In Progress'
        })
      });
      assert.equal(rInProg.status, 200);

      const rComplete = await fetch(`${baseUrl}/api/guided-tour/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sJson.token}`
        },
        body: JSON.stringify({
          workspace_id: 'circle',
          tour_version: 'v1.0',
          status: 'Completed'
        })
      });
      assert.equal(rComplete.status, 200);
      const completeBody = (await rComplete.json()) as {
        data: { status: string; started_at: string | null; completed_at: string | null; skipped_at: string | null };
      };
      assert.equal(completeBody.data.status, 'Completed');
      assert.ok(completeBody.data.started_at);
      assert.ok(completeBody.data.completed_at);
      assert.equal(completeBody.data.skipped_at, null);

      // Idempotent duplicate Completed
      const rCompleteDup = await fetch(`${baseUrl}/api/guided-tour/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sJson.token}`
        },
        body: JSON.stringify({
          workspace_id: 'circle',
          tour_version: 'v1.0',
          status: 'Completed'
        })
      });
      assert.equal(rCompleteDup.status, 200);
      const dupBody = (await rCompleteDup.json()) as { idempotent: boolean };
      assert.equal(dupBody.idempotent, true);

      // Attempt downgrade -> 409 Conflict
      const rDowngrade = await fetch(`${baseUrl}/api/guided-tour/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sJson.token}`
        },
        body: JSON.stringify({
          workspace_id: 'circle',
          tour_version: 'v1.0',
          status: 'In Progress'
        })
      });
      assert.equal(rDowngrade.status, 409);
    });
  } finally {
    // Clean up synthetic HTTP test user records so production DB stays clean
    const dbPath = path.resolve(process.cwd(), 'data', 'guided_tour_onboarding.sqlite');
    if (fs.existsSync(dbPath)) {
      const cleanupDb = new DatabaseSync(dbPath);
      try {
        const del = cleanupDb.prepare(
          'DELETE FROM guided_tour_onboarding WHERE user_id IN (?, ?, ?)'
        );
        del.run(testUserCircle, testUserBu, testUserHc);
      } finally {
        cleanupDb.close();
      }
    }
  }

  console.log(`\nALL ${passed} GUIDED TOUR TESTS PASSED!\n`);
}

run().catch(err => {
  console.error('\n[FAIL]', err);
  process.exit(1);
});
