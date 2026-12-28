// scripts/dev-reset-guided-tour.ts
// Explicit Developer CLI runner for triggering Guided Tour Development Replay Mode
// across all 4 AICON 2027 workspaces via backend-authenticated API.
// Usage:
//   FAQ_DEVELOPER_PASSCODE="<your-dev-passcode>" npx tsx scripts/dev-reset-guided-tour.ts
// Optional:
//   AICON_API_BASE="http://127.0.0.1:3000"

import { GUIDED_TOUR_RESET_COMMAND } from '../src/types/guidedTour.ts';

const BASE_URL = (process.env.AICON_API_BASE || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const PASSCODE = String(process.env.FAQ_DEVELOPER_PASSCODE || '').trim();

async function main() {
  if (!PASSCODE) {
    console.error(
      'ERROR: Passcode Developer wajib diset melalui environment variable FAQ_DEVELOPER_PASSCODE.'
    );
    process.exit(1);
  }

  const loginRes = await fetch(`${BASE_URL}/api/faq/dev/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      passcode: PASSCODE,
      developerName: 'Developer CLI'
    })
  });
  const loginJson = (await loginRes.json().catch(() => null)) as {
    ok?: boolean;
    data?: { token?: string; developerId?: string };
    error?: string;
  } | null;

  if (!loginRes.ok || !loginJson?.ok || !loginJson.data?.token) {
    console.error(`ERROR: Autentikasi Developer gagal (${loginRes.status}): ${loginJson?.error || 'Unknown error'}`);
    process.exit(1);
  }

  const resetRes = await fetch(`${BASE_URL}/api/dev/guided-tour/reset`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${loginJson.data.token}`
    },
    body: JSON.stringify({
      command: GUIDED_TOUR_RESET_COMMAND
    })
  });

  const resetJson = (await resetRes.json().catch(() => null)) as {
    ok?: boolean;
    message?: string;
    data?: {
      replay_cycle_id: string;
      reset_count: number;
      workspaces: Record<string, { status: string }>;
    };
    error?: string;
  } | null;

  if (!resetRes.ok || !resetJson?.ok || !resetJson.data) {
    console.error(`ERROR: Reset Guided Tour gagal (${resetRes.status}): ${resetJson?.error || 'Unknown error'}`);
    process.exit(1);
  }

  console.log(`OK: ${resetJson.message}`);
  console.log(`Replay Cycle ID : ${resetJson.data.replay_cycle_id}`);
  console.log(`Reset Count     : ${resetJson.data.reset_count}`);
  for (const [ws, info] of Object.entries(resetJson.data.workspaces)) {
    console.log(`  - ${ws}: ${info.status}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
