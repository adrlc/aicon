// scripts/test-faq-e2e.tsx
// Comprehensive E2E React DOM verification (happy-dom + live Express server on 127.0.0.1:3000)
// for the redesigned Compact Search-Centric Help Center (WorkspaceFaqPage & FaqRichAnswer)
// covering all 4 workspaces, standalone question bars, strict single-open accordion,
// neutral-first answer styling, search consistency, role isolation, and Desktop/Tablet/Mobile viewports.

import assert from 'node:assert/strict';
import { Window } from 'happy-dom';
import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';

const BASE_URL = 'http://127.0.0.1:3000';

// Setup happy-dom environment BEFORE importing components
const win = new Window({ url: `${BASE_URL}/circle`, width: 1440, height: 900 });
Object.defineProperty(globalThis, 'window', { value: win, configurable: true });
Object.defineProperty(globalThis, 'document', { value: win.document, configurable: true });
Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true });
Object.defineProperty(globalThis, 'HTMLElement', { value: win.HTMLElement, configurable: true });
Object.defineProperty(globalThis, 'Node', { value: win.Node, configurable: true });
Object.defineProperty(globalThis, 'Element', { value: win.Element, configurable: true });
Object.defineProperty(globalThis, 'MutationObserver', { value: win.MutationObserver, configurable: true });
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

// Route relative /api/* fetches to live localhost:3000 Express server
const nativeFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  if (typeof input === 'string' && input.startsWith('/')) {
    return nativeFetch(`${BASE_URL}${input}`, init);
  }
  return nativeFetch(input, init);
}) as typeof fetch;

const { WorkspaceFaqPage } = await import('../src/components/common/WorkspaceFaqPage.tsx');
const { FaqRichAnswer } = await import('../src/components/common/FaqRichAnswer.tsx');
const { clearWorkspaceSessionToken } = await import('../src/services/guidedTourService.ts');
import type { CircleUser } from '../src/types/circle';
import type { FaqWorkspaceId } from '../src/types/faq';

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
      await new Promise((r) => setTimeout(r, 30));
    });
  }
  throw new Error('Timed out waiting for UI condition');
}

function triggerReactInputChange(input: HTMLInputElement, value: string): void {
  const propsKey = Object.keys(input).find((k) => k.startsWith('__reactProps'));
  if (!propsKey) throw new Error('React props key not found on input element');
  const props = (input as unknown as Record<string, { onChange?: (e: unknown) => void }>)[propsKey];
  input.value = value;
  props?.onChange?.({ target: { value }, currentTarget: { value } });
}

const CIRCLE_USER: CircleUser = {
  userId: 'E2E-CIRCLE-01',
  username: 'qcc_hpk',
  role: 'CIRCLE',
  circleId: 'C001',
  participationId: 'CP00001',
  leaderEmployeeId: 'EMP-100',
  email: 'circle@adr-group.com',
  circleName: 'QCC HPK'
};

const FACILITATOR_USER: CircleUser = {
  userId: 'E2E-FAC-01',
  username: 'facilitator_demo',
  role: 'FACILITATOR',
  circleId: 'FAC-01',
  participationId: 'FAC-01',
  leaderEmployeeId: 'EMP-FAC-01',
  email: 'facilitator@adr-group.com',
  circleName: 'Fasilitator Demo'
};

const BU_COMMITTEE_USER: CircleUser = {
  userId: 'E2E-BU-01',
  username: 'committee_bu_demo',
  role: 'COMMITTEE',
  circleId: 'BU-01',
  participationId: 'BU-01',
  leaderEmployeeId: 'EMP-BU-01',
  email: 'bu-committee@adr-group.com',
  circleName: 'Komite QCC Unit',
  picUnit: 'PT Selamat Sempurna Tbk',
  lokasi: 'Bitung'
};

const HC_USER: CircleUser = {
  userId: 'E2E-HC-01',
  username: 'hc_pusat',
  role: 'COMMITTEE',
  circleId: 'ALL',
  participationId: 'HC',
  leaderEmployeeId: 'EMP-HC',
  email: 'hc@adr-group.com',
  circleName: 'Central Committee HC',
  picUnit: 'ALL',
  lokasi: ''
};

function assertVisualAndInteractionRules(container: HTMLElement, workspaceId: FaqWorkspaceId) {
  const rootSection = container.querySelector(`[data-faq-workspace="${workspaceId}"]`) as HTMLElement | null;
  assert.ok(rootSection, `Missing root section for ${workspaceId}`);
  assert.ok(
    rootSection.className.includes('max-w-[1040px]'),
    `Expected proportional container max-w-[1040px] on ${workspaceId}`
  );

  // Zero redundant title/subtitle/categories/Kelola FAQ AND ZERO question count labels
  const text = container.textContent || '';
  assert.equal(container.querySelector('h1'), null, 'Must NOT render <h1> Panduan Pengguna');
  assert.equal(text.includes('Kelola FAQ'), false, 'Must NOT render Kelola FAQ tab');
  assert.equal(text.includes('Semua Kategori'), false, 'Must NOT render Category Filter');
  assert.equal(
    /pertanyaan tersedia|jumlah pertanyaan/i.test(text),
    false,
    'Must NOT display question count / FAQ statistics labels'
  );
  assert.equal(container.querySelector('[data-faq-count]'), null, 'Must NOT render count element');

  // Search bar visual rules
  const searchShell = container.querySelector('[data-faq-search-shell="true"]') as HTMLElement | null;
  assert.ok(searchShell, 'Search shell must exist');
  assert.ok(searchShell.className.includes('h-[48px]'), 'Search bar height must be 46-50px (48px)');
  assert.ok(searchShell.className.includes('bg-white'), 'Search bar must use crisp white neutral surface');
  assert.ok(searchShell.className.includes('rounded-[12px]'), 'Search bar radius must be 12-14px');
  assert.ok(searchShell.className.includes('focus-within:border-[#4B1C75]'));

  // Standalone question bars with 8-10px vertical spacing (space-y-2.5 = 10px)
  const listEl = container.querySelector('[data-faq-accordion-mode="single"]') as HTMLElement | null;
  assert.ok(listEl, 'Accordion container must declare single-open mode');
  assert.ok(listEl.className.includes('space-y-2.5'), 'Question bars must have 8-10px vertical spacing');

  const cards = Array.from(container.querySelectorAll('article[data-faq-item-id]')) as HTMLElement[];
  assert.ok(cards.length >= 2, 'Expected standalone <article> question bars');
  for (const card of cards) {
    assert.ok(card.className.includes('bg-white'), 'Each question bar must have white background');
    assert.ok(card.className.includes('rounded-[11px]'), 'Each question bar must have 10-12px radius');
    assert.ok(card.className.includes('border'), 'Each question bar must have 1px border');
  }

  // All closed initially
  const openCountInitial = cards.filter((c) => c.getAttribute('data-faq-expanded') === 'true').length;
  assert.equal(openCountInitial, 0, 'All questions must be closed on initial load');

  // Button typography & wrapping rules
  const firstBtn = cards[0].querySelector('button[aria-expanded]') as HTMLButtonElement;
  assert.ok(firstBtn.className.includes('min-h-[54px]'), 'Closed bar height must be 52-58px');
  assert.ok(firstBtn.className.includes('px-[18px]'), 'Horizontal padding must be 18-20px');
  assert.ok(firstBtn.innerHTML.includes('text-[15px]'), 'Question font size must be 15-16px');
  assert.ok(firstBtn.innerHTML.includes('break-words'), 'Long questions must wrap cleanly');
}

function assertNeutralAnswerStyling(openCard: HTMLElement) {
  // Expanded card border & left vertical accent indicator
  assert.ok(openCard.className.includes('border-[#4B1C75]'), 'Expanded bar must use thin AICON #4B1C75 border');
  assert.ok(
    openCard.querySelector('[data-faq-active-indicator="true"]'),
    'Expanded bar must render subtle vertical active indicator'
  );
  // Answer sits inside the same accordion card
  const answerPanel = openCard.querySelector('[data-faq-answer-panel="true"]') as HTMLElement | null;
  assert.ok(answerPanel, 'Answer must render directly inside the active accordion bar');

  // Neutral gray section labels (NO purple background/border)
  const labels = Array.from(answerPanel.querySelectorAll('[data-faq-section-label="true"]')) as HTMLElement[];
  for (const label of labels) {
    assert.ok(label.className.includes('bg-[#F1F0F4]'), 'Section label must use neutral gray background');
    assert.equal(label.className.includes('bg-[#4B1C75]'), false, 'Section label must NOT be purple');
    assert.equal(label.className.includes('bg-[#F1EAF8]'), false, 'Section label must NOT be purple-tinted');
  }

  // Neutral gray step circles (22px, NO purple)
  const stepNums = Array.from(answerPanel.querySelectorAll('[data-faq-step-number="true"]')) as HTMLElement[];
  for (const badge of stepNums) {
    assert.ok(badge.className.includes('bg-[#ECEBF0]'), 'Step number circle must use neutral gray background');
    assert.ok(badge.className.includes('w-[22px] h-[22px]'), 'Step number circle must be 20-24px');
    assert.equal(badge.className.includes('bg-[#4B1C75]'), false, 'Step number circle must NOT be purple');
  }

  // Neutral gray troubleshooting box if present
  const troubleBoxes = Array.from(
    answerPanel.querySelectorAll('[data-faq-troubleshooting-box="true"]')
  ) as HTMLElement[];
  for (const box of troubleBoxes) {
    assert.ok(box.className.includes('bg-[#F5F4F8]'), 'Troubleshooting area must use neutral gray background');
    assert.equal(box.className.includes('bg-[#4B1C75]'), false, 'Troubleshooting area must NOT be purple');
  }

  // Forbidden section check
  assert.equal(
    /hasil yang diharapkan|expected result|output yang diharapkan/i.test(answerPanel.textContent || ''),
    false,
    'Answer must NEVER contain "Hasil yang diharapkan"'
  );
}

async function main() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root: Root = createRoot(container);

  try {
    // -----------------------------------------------------------------------
    // 1. All 4 Workspaces: Visual Design, Role Isolation, Single-Open & Neutral Answers
    // -----------------------------------------------------------------------
    const workspaceCases: Array<{
      workspaceId: FaqWorkspaceId;
      user: CircleUser;
      minCount: number;
      expectedId: string;
      forbiddenId: string;
    }> = [
      {
        workspaceId: 'circle',
        user: CIRCLE_USER,
        minCount: 12,
        expectedId: 'faq-circle-upload-step',
        forbiddenId: 'faq-hc-national-monitoring'
      },
      {
        workspaceId: 'facilitator',
        user: FACILITATOR_USER,
        minCount: 10,
        expectedId: 'faq-fac-review-step',
        forbiddenId: 'faq-circle-upload-step'
      },
      {
        workspaceId: 'business_unit_committee',
        user: BU_COMMITTEE_USER,
        minCount: 8,
        expectedId: 'faq-bu-readonly-scope',
        forbiddenId: 'faq-hc-national-monitoring'
      },
      {
        workspaceId: 'central_committee_hc',
        user: HC_USER,
        minCount: 8,
        expectedId: 'faq-hc-national-monitoring',
        forbiddenId: 'faq-circle-upload-step'
      }
    ];

    for (const tc of workspaceCases) {
      await runTest(
        `Workspace [${tc.workspaceId}]: Standalone bars, single-open accordion, neutral answers, strict role isolation`,
        async () => {
          clearWorkspaceSessionToken();
          await act(async () => {
            root.render(
              React.createElement(WorkspaceFaqPage, {
                key: tc.workspaceId,
                workspaceId: tc.workspaceId,
                user: tc.user
              })
            );
          });

          await waitFor(
            () =>
              container.querySelectorAll('article[data-faq-item-id]').length >= tc.minCount &&
              container.querySelector(`[data-faq-item-id="${tc.expectedId}"]`) !== null
          );

          assertVisualAndInteractionRules(container, tc.workspaceId);

          // Strict role isolation
          assert.equal(
            container.querySelector(`[data-faq-item-id="${tc.forbiddenId}"]`),
            null,
            `Cross-workspace FAQ ${tc.forbiddenId} must NOT leak into ${tc.workspaceId}`
          );

          // Single-open accordion test (Section 12.B scenarios 1-5)
          const cards = Array.from(container.querySelectorAll('article[data-faq-item-id]')) as HTMLElement[];
          const btn0 = cards[0].querySelector('button[aria-expanded]') as HTMLButtonElement;
          const btn1 = cards[1].querySelector('button[aria-expanded]') as HTMLButtonElement;

          // 1. Open question 1
          await act(async () => btn0.click());
          assert.equal(btn0.getAttribute('aria-expanded'), 'true');
          assert.equal(btn1.getAttribute('aria-expanded'), 'false');
          assert.equal(container.querySelectorAll('[data-faq-expanded="true"]').length, 1);
          assertNeutralAnswerStyling(cards[0]);

          // 2. Open question 2 -> question 1 MUST close automatically
          await act(async () => btn1.click());
          assert.equal(btn0.getAttribute('aria-expanded'), 'false', 'Previous question must auto-close');
          assert.equal(btn1.getAttribute('aria-expanded'), 'true', 'Clicked question must open');
          assert.equal(
            container.querySelectorAll('[data-faq-expanded="true"]').length,
            1,
            'Only ONE answer may be open at a time'
          );
          assertNeutralAnswerStyling(cards[1]);

          // 3. Click open question 2 again -> MUST close
          await act(async () => btn1.click());
          assert.equal(btn1.getAttribute('aria-expanded'), 'false', 'Clicking active question must close it');
          assert.equal(container.querySelectorAll('[data-faq-expanded="true"]').length, 0);
        }
      );
    }

    // -----------------------------------------------------------------------
    // 2. Search While Open + Auto-Close Filtered Item + Clear Button + Empty State
    // -----------------------------------------------------------------------
    await runTest(
      'Search consistency: closes active accordion if filtered out, clear button resets, exact empty state',
      async () => {
        clearWorkspaceSessionToken();
        await act(async () => {
          root.render(
            React.createElement(WorkspaceFaqPage, {
              key: 'circle-search-consistency',
              workspaceId: 'circle',
              user: CIRCLE_USER
            })
          );
        });
        await waitFor(() => container.querySelectorAll('article[data-faq-item-id]').length >= 12);

        // Open the password FAQ specifically
        const pwdCard = container.querySelector(
          'article[data-faq-item-id="faq-shared-change-password"]'
        ) as HTMLElement;
        assert.ok(pwdCard, 'Password FAQ should be present in Circle');
        const pwdBtn = pwdCard.querySelector('button[aria-expanded]') as HTMLButtonElement;
        await act(async () => pwdBtn.click());
        assert.equal(pwdBtn.getAttribute('aria-expanded'), 'true');

        // Now search for "abstrak" (which filters OUT faq-shared-change-password)
        const searchInput = container.querySelector('input[type="search"]') as HTMLInputElement;
        await act(async () => {
          triggerReactInputChange(searchInput, 'abstrak');
        });
        await waitFor(() => container.querySelector('[data-faq-results-mode="search"]') !== null);

        // Active accordion must have closed cleanly because the open question is no longer in results
        assert.equal(
          container.querySelectorAll('[data-faq-expanded="true"]').length,
          0,
          'Filtered-out active FAQ must close cleanly'
        );

        // Zero question count labels even in search mode
        assert.equal(/menampilkan \d+ hasil/i.test(container.textContent || ''), false);

        // Empty state test
        await act(async () => {
          triggerReactInputChange(searchInput, 'zzzzz_tidak_ada_sama_sekali_999');
        });
        await waitFor(() => container.querySelector('[data-faq-empty-state="true"]') !== null);
        const emptyText = container.querySelector('[data-faq-empty-state="true"]')?.textContent || '';
        assert.ok(
          emptyText.includes('Tidak ditemukan pertanyaan yang sesuai. Coba gunakan kata kunci lain.')
        );

        // Clear button resets cleanly
        const clearBtn = container.querySelector(
          'button[aria-label="Hapus kata kunci pencarian"]'
        ) as HTMLButtonElement;
        assert.ok(clearBtn, 'Clear button must exist when search has input');
        await act(async () => clearBtn.click());
        await waitFor(() => container.querySelectorAll('article[data-faq-item-id]').length >= 12);
        assert.equal(searchInput.value, '');
      }
    );

    // -----------------------------------------------------------------------
    // 3. Responsive Viewport Checks (Desktop, Tablet, Mobile)
    // -----------------------------------------------------------------------
    await runTest(
      'Responsive viewports (Desktop 1440px, Tablet 820px, Mobile 375px): single-open & wrapping intact',
      async () => {
        const viewports = [
          { name: 'Desktop', width: 1440, height: 900 },
          { name: 'Tablet', width: 820, height: 1180 },
          { name: 'Mobile', width: 375, height: 667 }
        ];

        for (const vp of viewports) {
          win.happyDOM.setInnerWidth(vp.width);
          win.happyDOM.setInnerHeight(vp.height);

          await act(async () => {
            root.render(
              React.createElement(WorkspaceFaqPage, {
                key: `vp-${vp.name}`,
                workspaceId: 'facilitator',
                user: FACILITATOR_USER
              })
            );
          });

          await waitFor(() => container.querySelectorAll('article[data-faq-item-id]').length >= 10);
          assertVisualAndInteractionRules(container, 'facilitator');
          assert.equal(window.innerWidth, vp.width);

          // Verify single-open works on every viewport size
          const btns = Array.from(
            container.querySelectorAll('article[data-faq-item-id] button[aria-expanded]')
          ) as HTMLButtonElement[];
          await act(async () => btns[0].click());
          await act(async () => btns[1].click());
          assert.equal(btns[0].getAttribute('aria-expanded'), 'false');
          assert.equal(btns[1].getAttribute('aria-expanded'), 'true');
        }
      }
    );

    // -----------------------------------------------------------------------
    // 4. FaqRichAnswer: Neutral Section Labels, Step Circles, Troubleshooting Box, Single Paragraph & XSS Safety
    // -----------------------------------------------------------------------
    await runTest(
      'FaqRichAnswer: neutral gray labels/circles/troubleshooting, clean single-paragraph, and XSS safety',
      async () => {
        const safeContainer = document.createElement('div');
        document.body.appendChild(safeContainer);
        const safeRoot = createRoot(safeContainer);
        try {
          // Structured answer with all 3 optional parts + XSS attempt
          await act(async () => {
            safeRoot.render(
              React.createElement(FaqRichAnswer, {
                answer: [
                  '### Sebelum Memulai',
                  'Pastikan file PDF siap diunggah.',
                  '',
                  '### Langkah-Langkah',
                  '1. Buka menu **Risalah 8-Step**.',
                  '2. Klik [Panduan Resmi](https://example.com) dan abaikan [Bahaya](javascript:alert(1)).',
                  '',
                  '### Jika Mengalami Kendala',
                  'Muat ulang halaman <script>window.__xss=1</script> lalu coba unggah kembali.'
                ].join('\n')
              })
            );
          });

          assert.equal(safeContainer.querySelector('script'), null);
          assert.equal(safeContainer.querySelectorAll('a').length, 1);
          assert.equal(safeContainer.querySelectorAll('[data-faq-section-label="true"]').length, 2);
          assert.equal(safeContainer.querySelectorAll('[data-faq-step-number="true"]').length, 2);
          assert.equal(safeContainer.querySelectorAll('[data-faq-troubleshooting-box="true"]').length, 1);

          // Single-paragraph answer must NOT render fabricated labels or boxes
          await act(async () => {
            safeRoot.render(
              React.createElement(FaqRichAnswer, {
                answer: 'Jawaban singkat dalam satu paragraf tanpa subbagian tambahan.'
              })
            );
          });
          assert.equal(safeContainer.querySelectorAll('[data-faq-section-label="true"]').length, 0);
          assert.equal(safeContainer.querySelectorAll('[data-faq-troubleshooting-box="true"]').length, 0);
        } finally {
          await act(async () => safeRoot.unmount());
          safeContainer.remove();
        }
      }
    );
  } finally {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  }

  console.log(`\nE2E Summary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
