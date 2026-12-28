// scripts/test-faq-system.ts
// Automated verification for AICON 2027 Redesigned Role-Based FAQ System & Developer-Only Management.
// Covers:
// 1. Global Answer Rule: ZERO "Hasil yang diharapkan" / "Expected Result" / "Output yang diharapkan"
//    in seeded bank AND server-side rejection on create/update
// 2. Expanded verified role-based FAQ counts & strict workspace isolation across all 4 workspaces
// 3. Zero non-Published leaks (Draft/Review/Archived never returned to regular users)
// 4. Strict Developer-Only authorization: ALL 4 business roles (including Central Committee - HC)
//    receive HTTP 403 on /api/faq/admin/*; unauthenticated gets 401
// 5. Developer Auth lifecycle (atomic first-run setup, 409 lock, wrong passcode 401, login token)
// 6. Full Developer FAQ CRUD (Create, Edit, Minor Edit, Lifecycle Transitions, Version History, Hard Delete)
// 7. Weighted Search (exact, synonym, partial, typo, relevance ranking)
// 8. Additive v1 -> v2 content sync without deleting custom FAQs
// 9. URL/XSS safety & Cache-Control: private, no-store headers

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FaqStore } from '../server/faqStore.ts';
import {
  claimFirstRunDeveloperPasscode,
  getDeveloperAuthStatus,
  loginDeveloperWithPasscode,
  verifyDeveloperSessionToken
} from '../server/faqDeveloperAuth.ts';
import { INITIAL_FAQ_RECORDS } from '../server/faqSeedData.ts';
import { containsForbiddenExpectedResultSection } from '../src/types/faq.ts';

const BASE_URL = 'http://127.0.0.1:3000';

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

async function issueWorkspaceToken(body: Record<string, unknown>): Promise<{
  token: string;
  authorizedWorkspaces: string[];
  faqGovernanceRoles: string[];
}> {
  const res = await fetch(`${BASE_URL}/api/auth/workspace-session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  assert.equal(res.status, 200, `Expected 200 from workspace-session, got ${res.status}`);
  const data = (await res.json()) as {
    ok: boolean;
    token: string;
    authorizedWorkspaces: string[];
    faqGovernanceRoles: string[];
  };
  assert.equal(data.ok, true);
  return data;
}

async function main() {
  // -------------------------------------------------------------------------
  // 1. Global Answer Rule across entire seed bank
  // -------------------------------------------------------------------------
  await runTest('1. Zero forbidden "Hasil yang diharapkan" / "Expected Result" in all seeded FAQs', () => {
    assert.ok(INITIAL_FAQ_RECORDS.length >= 28, `Expected expanded seed bank, got ${INITIAL_FAQ_RECORDS.length}`);
    for (const faq of INITIAL_FAQ_RECORDS) {
      assert.equal(
        containsForbiddenExpectedResultSection(faq.answer),
        false,
        `Seeded FAQ ${faq.id} contains forbidden Expected Result heading/section`
      );
      assert.equal(
        /hasil yang diharapkan|expected result|output yang diharapkan/i.test(faq.answer),
        false,
        `Seeded FAQ ${faq.id} mentions forbidden phrase in answer`
      );
    }
  });

  // -------------------------------------------------------------------------
  // 2. Live HTTP Workspace Sessions: ZERO business role gets FAQ governance
  // -------------------------------------------------------------------------
  const circleSession = await issueWorkspaceToken({
    userId: 'USR-CIRCLE-01',
    username: 'qcc_hpk',
    role: 'CIRCLE',
    circleId: 'C001',
    participationId: 'CP00001'
  });
  const facSession = await issueWorkspaceToken({
    userId: 'USR-FAC-01',
    username: 'fac_budi',
    role: 'FACILITATOR'
  });
  const buSession = await issueWorkspaceToken({
    userId: 'USR-BU-01',
    username: 'pic_ssf',
    role: 'COMMITTEE',
    picUnit: 'SSF',
    lokasi: 'SSF'
  });
  const hcSession = await issueWorkspaceToken({
    userId: 'USR-HC-01',
    username: 'hc_pusat',
    role: 'COMMITTEE',
    picUnit: 'ALL',
    lokasi: ''
  });

  await runTest('2. ALL 4 business roles (including Central Committee - HC) have ZERO FAQ governance roles', () => {
    assert.deepEqual(circleSession.faqGovernanceRoles, []);
    assert.deepEqual(facSession.faqGovernanceRoles, []);
    assert.deepEqual(buSession.faqGovernanceRoles, []);
    assert.deepEqual(hcSession.faqGovernanceRoles, []);
    assert.deepEqual(hcSession.authorizedWorkspaces, ['central_committee_hc']);
  });

  // -------------------------------------------------------------------------
  // 3. Expanded verified FAQ counts, flat ordering & strict workspace isolation
  // -------------------------------------------------------------------------
  await runTest('3. Expanded Published FAQ counts across all 4 workspaces with strict workspace isolation & no Draft/Review leaks', async () => {
    const checks: Array<{
      token: string;
      ws: string;
      minCount: number;
      forbiddenWs: string;
    }> = [
      { token: circleSession.token, ws: 'circle', minCount: 12, forbiddenWs: 'facilitator' },
      { token: facSession.token, ws: 'facilitator', minCount: 10, forbiddenWs: 'circle' },
      { token: buSession.token, ws: 'business_unit_committee', minCount: 8, forbiddenWs: 'central_committee_hc' },
      { token: hcSession.token, ws: 'central_committee_hc', minCount: 8, forbiddenWs: 'business_unit_committee' }
    ];

    for (const c of checks) {
      const res = await fetch(`${BASE_URL}/api/faq/workspace?workspace_id=${c.ws}`, {
        headers: { Authorization: `Bearer ${c.token}` }
      });
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('cache-control'), 'private, no-store');

      const body = (await res.json()) as {
        ok: boolean;
        data: {
          can_manage_faq: boolean;
          governance_roles: string[];
          items: Array<{ id: string; workspace_id: string; answer: string }>;
        };
      };
      assert.equal(body.ok, true);
      assert.equal(body.data.can_manage_faq, false, `${c.ws} must have can_manage_faq=false`);
      assert.deepEqual(body.data.governance_roles, []);
      assert.ok(
        body.data.items.length >= c.minCount,
        `Expected >= ${c.minCount} Published FAQs for ${c.ws}, got ${body.data.items.length}`
      );
      for (const item of body.data.items) {
        assert.equal(item.workspace_id, c.ws);
        assert.notEqual(item.id, 'faq-gov-draft-qcp-guide');
        assert.notEqual(item.id, 'faq-gov-review-judging-prep');
        assert.equal(containsForbiddenExpectedResultSection(item.answer), false);
      }

      // Cross-workspace query must be 403
      const crossRes = await fetch(`${BASE_URL}/api/faq/workspace?workspace_id=${c.forbiddenWs}`, {
        headers: { Authorization: `Bearer ${c.token}` }
      });
      assert.equal(crossRes.status, 403, `Expected 403 for ${c.ws} querying ${c.forbiddenWs}`);
    }

    // Direct lookup of Draft/Review item must return 404
    const draftRes = await fetch(
      `${BASE_URL}/api/faq/item/faq-gov-review-judging-prep?workspace_id=circle`,
      { headers: { Authorization: `Bearer ${circleSession.token}` } }
    );
    assert.equal(draftRes.status, 404);
  });

  // -------------------------------------------------------------------------
  // 4. Strict Developer-Only HTTP Enforcement on ALL /api/faq/admin/* routes
  // -------------------------------------------------------------------------
  await runTest('4. Unauthenticated gets 401 and ALL 4 business roles (including HC Pusat) get 403 on /api/faq/admin/*', async () => {
    // Unauthenticated
    const unauth = await fetch(`${BASE_URL}/api/faq/admin/overview`);
    assert.equal(unauth.status, 401);

    // Every single business workspace token MUST be rejected with 403!
    const tokens = [
      { label: 'Circle', token: circleSession.token },
      { label: 'Facilitator', token: facSession.token },
      { label: 'BU Committee', token: buSession.token },
      { label: 'Central Committee HC', token: hcSession.token }
    ];

    for (const actor of tokens) {
      const ov = await fetch(`${BASE_URL}/api/faq/admin/overview`, {
        headers: { Authorization: `Bearer ${actor.token}` }
      });
      assert.equal(ov.status, 403, `${actor.label} must receive 403 on GET /api/faq/admin/overview`);

      const create = await fetch(`${BASE_URL}/api/faq/admin/faqs`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${actor.token}`
        },
        body: JSON.stringify({ question: 'Test unauthorized', answer: 'Unauthorized body content' })
      });
      assert.equal(create.status, 403, `${actor.label} must receive 403 on POST /api/faq/admin/faqs`);

      const del = await fetch(`${BASE_URL}/api/faq/admin/faqs/faq-shared-change-password`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${actor.token}` }
      });
      assert.equal(del.status, 403, `${actor.label} must receive 403 on DELETE /api/faq/admin/faqs/:id`);
    }
  });

  // -------------------------------------------------------------------------
  // 5. Weighted Search: Synonyms, Partial Match, Typo Tolerance & Isolation
  // -------------------------------------------------------------------------
  await runTest('5. Search supports synonyms, partial match, typo tolerance, and strict workspace isolation', async () => {
    // Synonym search in Circle
    const synRes = await fetch(
      `${BASE_URL}/api/faq/workspace?workspace_id=circle&q=${encodeURIComponent('cara submit step')}`,
      { headers: { Authorization: `Bearer ${circleSession.token}` } }
    );
    const synBody = (await synRes.json()) as { data: { items: Array<{ id: string }> } };
    assert.ok(synBody.data.items.length > 0);
    assert.equal(synBody.data.items[0].id, 'faq-circle-upload-step');

    // Typo tolerance ("abstark" -> "abstrak")
    const typoRes = await fetch(
      `${BASE_URL}/api/faq/workspace?workspace_id=circle&q=${encodeURIComponent('abstark')}`,
      { headers: { Authorization: `Bearer ${circleSession.token}` } }
    );
    const typoBody = (await typoRes.json()) as { data: { items: Array<{ id: string }> } };
    assert.ok(
      typoBody.data.items.some((i) => i.id === 'faq-circle-abstrak-template'),
      'Expected typo query "abstark" to match Abstrak FAQ'
    );

    // Search for Facilitator-only term inside Circle returns 0 Facilitator items
    const isoRes = await fetch(
      `${BASE_URL}/api/faq/workspace?workspace_id=circle&q=${encodeURIComponent('sequential approval gate')}`,
      { headers: { Authorization: `Bearer ${circleSession.token}` } }
    );
    const isoBody = (await isoRes.json()) as { data: { items: Array<{ id: string }> } };
    assert.equal(
      isoBody.data.items.some((i) => i.id === 'faq-fac-sequential-approval'),
      false
    );
  });

  // -------------------------------------------------------------------------
  // 6. Isolated Store Tests: Developer Auth, CRUD, Forbidden Section Gate, Delete & v1->v2 Sync
  // -------------------------------------------------------------------------
  await runTest('6. Developer Auth atomic first-run claim, scrypt verification, lock-on-claim, and signed token', () => {
    const store = new FaqStore(':memory:');
    const db = store.getDatabase();

    // Initially unconfigured (assuming env var unset in unit test)
    const savedEnv = process.env.FAQ_DEVELOPER_PASSCODE;
    delete process.env.FAQ_DEVELOPER_PASSCODE;
    try {
      const st0 = getDeveloperAuthStatus(db);
      assert.equal(st0.configured, false);
      assert.equal(st0.mode, 'unconfigured');

      // Short passcode rejected
      const badSetup = claimFirstRunDeveloperPasscode(db, {
        developerName: 'Dev QA',
        passcode: 'short'
      });
      assert.equal(badSetup.ok, false);

      // Valid atomic first-run claim succeeds
      const claimed = claimFirstRunDeveloperPasscode(db, {
        developerName: 'Dev QA',
        passcode: 'AiconDevPass#2027!'
      });
      assert.equal(claimed.ok, true);
      if (claimed.ok) {
        const verified = verifyDeveloperSessionToken(`Bearer ${claimed.token}`);
        assert.ok(verified);
        assert.equal(verified?.scope, 'faq_developer');
        assert.equal(verified?.developerName, 'Dev QA');
      }

      // Second claim attempt MUST fail with 409 (locked permanently)
      const secondClaim = claimFirstRunDeveloperPasscode(db, {
        developerName: 'Attacker',
        passcode: 'AnotherPass#2027!'
      });
      assert.equal(secondClaim.ok, false);
      if (!secondClaim.ok) {
        assert.equal(secondClaim.httpStatus, 409);
      }

      // Wrong passcode login MUST fail with 401
      const wrongLogin = loginDeveloperWithPasscode(db, { passcode: 'WrongPass#2027!' });
      assert.equal(wrongLogin.ok, false);
      if (!wrongLogin.ok) {
        assert.equal(wrongLogin.httpStatus, 401);
      }

      // Correct passcode login succeeds
      const okLogin = loginDeveloperWithPasscode(db, { passcode: 'AiconDevPass#2027!' });
      assert.equal(okLogin.ok, true);
    } finally {
      if (savedEnv !== undefined) process.env.FAQ_DEVELOPER_PASSCODE = savedEnv;
      store.close();
    }
  });

  await runTest('7. Store rejects forbidden "Hasil yang diharapkan" & unsafe javascript: URLs on create/update', () => {
    const store = new FaqStore(':memory:');
    try {
      const forbiddenCreate = store.createFaq({
        question: 'Bagaimana cara uji validasi jawaban terlarang?',
        answer: 'Langkah singkat.\n\n### Hasil yang Diharapkan\nSistem otomatis tersimpan.',
        question_type: 'How-to',
        search_keywords: ['uji'],
        synonyms: [],
        tags: [],
        media: [],
        content_owner: 'Developer AICON 2027',
        source_reference: 'Unit Test',
        mappings: [{ workspace_id: 'circle', display_order: 20 }],
        editor: 'Developer AICON 2027'
      });
      assert.equal(forbiddenCreate.ok, false);
      if (!forbiddenCreate.ok) {
        assert.equal(forbiddenCreate.code, 'INVALID_INPUT');
      }

      const xssCreate = store.createFaq({
        question: 'Bagaimana cara uji validasi tautan berbahaya?',
        answer: 'Klik [tautan ini](javascript:alert(1)) untuk menguji.',
        question_type: 'Information',
        search_keywords: ['xss'],
        synonyms: [],
        tags: [],
        media: [],
        content_owner: 'Developer AICON 2027',
        source_reference: 'Unit Test',
        mappings: [{ workspace_id: 'circle', display_order: 21 }],
        editor: 'Developer AICON 2027'
      });
      assert.equal(xssCreate.ok, false);
    } finally {
      store.close();
    }
  });

  await runTest('8. Full Developer FAQ Lifecycle: Create -> Review -> Publish -> Minor Edit -> Archive -> Delete + Version History', () => {
    const store = new FaqStore(':memory:');
    try {
      // Create without category_id (auto-resolves internal workspace category)
      const created = store.createFaq({
        question: 'Bagaimana cara mencetak ringkasan progres Circle?',
        answer: 'Gunakan fitur **Preview** pada dokumen Risalah 8-Step lalu pilih tombol **Unduh**.',
        question_type: 'How-to',
        search_keywords: ['cetak', 'print', 'unduh'],
        synonyms: ['cara print risalah'],
        tags: ['risalah'],
        media: [],
        content_owner: 'Developer AICON 2027',
        source_reference: 'RisalahFullVersionPreviewModal.tsx',
        next_review_date: '2027-06-27',
        mappings: [
          { workspace_id: 'circle', display_order: 20 },
          { workspace_id: 'facilitator', display_order: 20 }
        ],
        editor: 'Developer AICON 2027'
      });
      assert.equal(created.ok, true);
      if (!created.ok) return;
      const faqId = created.data.id;
      assert.equal(created.data.status, 'Draft');
      assert.equal(created.data.mappings.length, 2);

      // Direct Draft -> Published must be rejected
      const directPub = store.transitionFaqStatus({
        faqId,
        targetStatus: 'Published',
        actor: 'Developer AICON 2027',
        governanceRoles: ['faq_admin', 'content_reviewer', 'publisher']
      });
      assert.equal(directPub.ok, false);

      // Draft -> Review -> Published
      const toRev = store.transitionFaqStatus({
        faqId,
        targetStatus: 'Review',
        actor: 'Developer AICON 2027',
        governanceRoles: ['faq_admin', 'content_reviewer', 'publisher']
      });
      assert.equal(toRev.ok, true);

      const toPub = store.transitionFaqStatus({
        faqId,
        targetStatus: 'Published',
        actor: 'Developer AICON 2027',
        governanceRoles: ['faq_admin', 'content_reviewer', 'publisher'],
        reviewer: 'QA Verifier',
        content_owner: 'Developer AICON 2027',
        source_reference: 'RisalahFullVersionPreviewModal.tsx',
        next_review_date: '2027-06-27'
      });
      assert.equal(toPub.ok, true);
      if (toPub.ok) assert.equal(toPub.data.status, 'Published');

      // Minor edit keeps Published status & logs change_type = 'minor_edit'
      const minorUpdated = store.updateFaq(faqId, {
        answer: 'Gunakan fitur **Preview** pada dokumen Risalah 8-Step, lalu pilih tombol **Unduh**.',
        minor_edit: true,
        change_summary: 'Perbaikan tanda baca',
        editor: 'Developer AICON 2027'
      });
      assert.equal(minorUpdated.ok, true);
      if (minorUpdated.ok) assert.equal(minorUpdated.data.status, 'Published');

      // Check version history metadata
      const versions = store.getFaqVersions(faqId);
      assert.ok(versions.length >= 4, `Expected >= 4 version records, got ${versions.length}`);
      assert.equal(versions[0].change_type, 'minor_edit');
      assert.deepEqual(versions[0].affected_workspaces, ['circle', 'facilitator']);

      // Archive then Permanent Delete
      const archived = store.transitionFaqStatus({
        faqId,
        targetStatus: 'Archived',
        actor: 'Developer AICON 2027',
        governanceRoles: ['faq_admin', 'content_reviewer', 'publisher']
      });
      assert.equal(archived.ok, true);

      const deleted = store.deleteFaq(faqId);
      assert.equal(deleted.ok, true);
      assert.equal(store.getManagedFaqById(faqId), null);
      assert.equal(store.getFaqVersions(faqId).length, 0);
    } finally {
      store.close();
    }
  });

  await runTest('9. Additive v1 -> v2 content sync removes "Hasil yang diharapkan" & preserves custom FAQs', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aicon-faq-v2-sync-'));
    const dbFile = path.join(tmpDir, 'test_sync.sqlite');
    try {
      // Simulate a v1 database with a legacy FAQ containing "Hasil yang diharapkan" + a custom FAQ
      const store1 = new FaqStore(dbFile, { skipInitialSeed: true });
      const db = store1.getDatabase();
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO faq_categories (id, workspace_id, name, description, display_order, status, created_at, updated_at)
         VALUES ('cat-circle-start', 'circle', 'Memulai & Akun', 'Desc', 1, 'active', ?, ?)`
      ).run(now, now);
      db.prepare(
        `INSERT INTO faqs (id, question, answer, question_type, search_keywords_json, synonyms_json, tags_json, media_json, status, content_owner, reviewer, publisher, last_reviewed_at, next_review_date, source_reference, content_version, review_notes, created_at, updated_at)
         VALUES ('faq-shared-change-password', 'Q old', 'Old answer\n\n### Hasil yang Diharapkan\nOld result', 'How-to', '[]', '[]', '[]', '[]', 'Published', 'HC', 'Rev', 'Pub', ?, '2027-06-27', 'Spec', '1.0', NULL, ?, ?)`
      ).run(now, now, now);
      db.prepare(
        `INSERT INTO faqs (id, question, answer, question_type, search_keywords_json, synonyms_json, tags_json, media_json, status, content_owner, reviewer, publisher, last_reviewed_at, next_review_date, source_reference, content_version, review_notes, created_at, updated_at)
         VALUES ('faq-custom-preserved', 'FAQ Kustom Developer Tetap Ada?', 'Isi panduan kustom yang dibuat sebelumnya oleh developer.', 'Information', '[]', '[]', '[]', '[]', 'Published', 'Dev', 'Rev', 'Pub', ?, '2027-06-27', 'Custom', '1.0', NULL, ?, ?)`
      ).run(now, now, now);
      store1.close();

      // Reopen with normal constructor -> runs idempotent v2 sync
      const store2 = new FaqStore(dbFile);
      const upgraded = store2.getManagedFaqById('faq-shared-change-password');
      assert.ok(upgraded);
      assert.equal(containsForbiddenExpectedResultSection(upgraded!.answer), false);
      assert.equal(upgraded!.content_version, '2.0');

      const preserved = store2.getManagedFaqById('faq-custom-preserved');
      assert.ok(preserved, 'Custom developer FAQ must be preserved intact after v2 sync');

      const circleItems = store2.queryWorkspaceFaqs({ workspaceId: 'circle' }).items;
      assert.ok(circleItems.length >= 12);
      store2.close();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
