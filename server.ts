// server.ts
// Full-stack Express + Vite entry point for AICON 2027.
// Provides server-side Google Drive source validation & binary download endpoints (/api/drive/*)
// so Risalah Full Version compilation works reliably without browser CORS failures or exposing credentials.

import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  extractSafeDriveFileId,
  fetchAbstrakTemplateFromDrive,
  fetchDriveSourceDocument
} from './server/driveAccessService.ts';
import {
  issueWorkspaceSessionToken,
  verifyWorkspaceSessionToken
} from './server/guidedTourSession.ts';
import {
  claimFirstRunDeveloperPasscode,
  getDeveloperAuthStatus,
  loginDeveloperWithPasscode,
  verifyDeveloperSessionToken,
  type DeveloperSessionPayload
} from './server/faqDeveloperAuth.ts';
import { getDefaultFaqStore } from './server/faqStore.ts';
import { getDefaultGuidedTourDevReplayStore } from './server/guidedTourDevReplayStore.ts';
import { getDefaultGuidedTourStore } from './server/guidedTourStore.ts';
import {
  buildOtpWaMessage,
  maskWaPhoneDisplay,
  normalizeCircleNameKey,
  normalizeWaPhoneId,
  passwordRecoveryStore,
  resolveServerGasApiKey,
  resolveServerGasApiUrl,
  resolveServerWaGatewayConfig
} from './server/passwordRecoveryStore.ts';
import { isValidFaqStatus, type FaqGovernanceRole } from './src/types/faq.ts';
import {
  isValidGuidedTourPersistableStatus,
  isValidGuidedTourResetCommand,
  isValidGuidedTourWorkspaceId,
  isValidTourVersion
} from './src/types/guidedTour.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveServerPort(): number {
  const portFlagIndex = process.argv.findIndex((arg) => arg === '--port' || arg === '-p');
  if (portFlagIndex !== -1 && process.argv[portFlagIndex + 1]) {
    const parsed = Number(process.argv[portFlagIndex + 1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const eqArg = process.argv.find((arg) => arg.startsWith('--port='));
  if (eqArg) {
    const parsed = Number(eqArg.slice('--port='.length));
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const envPort = Number(process.env.PORT);
  if (Number.isFinite(envPort) && envPort > 0) return envPort;
  return 3000;
}

async function startServer() {
  const app = express();
  const PORT = resolveServerPort();

  app.use(express.json({ limit: '2mb' }));

  // Health probe for server-side Drive integration
  app.get('/api/drive/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'AICON 2027 Drive Source Proxy',
      oauthConfigured: Boolean(
        process.env.GOOGLE_DRIVE_ACCESS_TOKEN ||
          (process.env.GOOGLE_OAUTH_CLIENT_ID &&
            process.env.GOOGLE_OAUTH_CLIENT_SECRET &&
            process.env.GOOGLE_OAUTH_REFRESH_TOKEN)
      )
    });
  });

  // Batch validate source documents before compilation
  app.post('/api/drive/validate', async (req, res) => {
    const participationId = String(req.body?.participationId || '').trim();
    const items = Array.isArray(req.body?.items) ? req.body.items : [];

    if (!participationId || items.length === 0) {
      res.status(400).json({
        ok: false,
        error: 'participationId dan daftar dokumen wajib disertakan.'
      });
      return;
    }

    const results = [];
    for (const item of items.slice(0, 8)) {
      const safeId = extractSafeDriveFileId(item?.driveFileId, item?.viewUrl);
      const checked = await fetchDriveSourceDocument({
        participationId,
        driveFileId: safeId,
        fileName: String(item?.fileName || ''),
        mimeType: String(item?.mimeType || '')
      });

      results.push({
        step: Number(item?.step || 0),
        driveFileId: safeId,
        ok: checked.ok,
        status: checked.status,
        httpStatus: checked.httpStatus,
        mimeType: checked.mimeType,
        sizeBytes: checked.sizeBytes,
        reason: checked.reason
      });
    }

    res.json({
      ok: true,
      data: { results }
    });
  });

  // Fetch verified binary content of a single Google Drive source document
  app.post('/api/drive/content', async (req, res) => {
    const participationId = String(req.body?.participationId || '').trim();
    const driveFileId = extractSafeDriveFileId(req.body?.driveFileId, req.body?.viewUrl);
    const fileName = String(req.body?.fileName || '').trim();
    const mimeType = String(req.body?.mimeType || '').trim();
    const exportPdf = Boolean(req.body?.exportPdf);

    if (!participationId || !driveFileId) {
      res.status(400).json({
        ok: false,
        status: 'NOT_FOUND',
        reason: 'participationId atau Google Drive File ID tidak valid.'
      });
      return;
    }

    const result = await fetchDriveSourceDocument({
      participationId,
      driveFileId,
      fileName,
      mimeType,
      exportPdf
    });

    res.status(200).json(result);
  });

  // Validated Google Drive Direct Download for the single master Template Abstrak (.docx)
  app.get('/api/drive/template-abstrak', async (_req, res) => {
    const result = await fetchAbstrakTemplateFromDrive();
    if (!result.ok) {
      res.status(result.httpStatus).json({
        ok: false,
        code: result.code,
        message: result.message
      });
      return;
    }

    res.setHeader('Content-Type', result.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.fileName}"`
    );
    res.setHeader('Content-Length', String(result.bytes.length));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(Buffer.from(result.bytes));
  });

  // Workspace session issuance for server-validated Guided Tour authorization
  app.post('/api/auth/workspace-session', (req, res) => {
    const issued = issueWorkspaceSessionToken({
      userId: String(req.body?.userId || ''),
      username: String(req.body?.username || ''),
      role: String(req.body?.role || ''),
      picUnit: req.body?.picUnit ? String(req.body.picUnit) : undefined,
      lokasi: req.body?.lokasi ? String(req.body.lokasi) : undefined,
      circleId: req.body?.circleId ? String(req.body.circleId) : undefined,
      participationId: req.body?.participationId ? String(req.body.participationId) : undefined
    });

    if (!issued.ok) {
      res.status(400).json({ ok: false, error: issued.error });
      return;
    }

    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Vary', 'Authorization');
    res.status(200).json({
      ok: true,
      token: issued.token,
      userId: issued.payload.userId,
      authorizedWorkspaces: issued.payload.authorizedWorkspaces,
      faqGovernanceRoles: issued.payload.faqGovernanceRoles
    });
  });

  // Read authenticated user's onboarding status for a specific workspace & active tour version
  app.get('/api/guided-tour/status', (req, res) => {
    const session = verifyWorkspaceSessionToken(req.headers.authorization);
    if (!session) {
      res.status(401).json({
        ok: false,
        error: 'Sesi autentikasi tidak valid atau telah berakhir.'
      });
      return;
    }

    const workspaceId = String(req.query.workspace_id || '').trim();
    const tourVersion = String(req.query.tour_version || '').trim();

    if (!isValidGuidedTourWorkspaceId(workspaceId) || !isValidTourVersion(tourVersion)) {
      res.status(400).json({
        ok: false,
        error: 'Parameter workspace_id atau tour_version tidak valid.'
      });
      return;
    }

    if (!session.authorizedWorkspaces.includes(workspaceId)) {
      res.status(403).json({
        ok: false,
        error: 'Anda tidak memiliki akses ke status onboarding workspace ini.'
      });
      return;
    }

    // Isolated Development Replay Mode: activates ONLY when a cryptographically verified
    // Developer Bearer token is supplied in X-Aicon-Developer-Auth AND an explicit replay cycle is active.
    const devAuthHeader =
      typeof req.headers['x-aicon-developer-auth'] === 'string'
        ? req.headers['x-aicon-developer-auth']
        : undefined;
    const verifiedDev = verifyDeveloperSessionToken(devAuthHeader);
    if (verifiedDev) {
      const devReplayStore = getDefaultGuidedTourDevReplayStore();
      const replayEntry = devReplayStore.getReplayStatusForWorkspace({
        developerId: verifiedDev.developerId,
        workspaceId,
        tourVersion
      });
      if (replayEntry) {
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('Vary', 'Authorization, X-Aicon-Developer-Auth');
        res.status(200).json({
          ok: true,
          replay_mode: true,
          replay_cycle_id: replayEntry.replayCycleId,
          data: replayEntry.record
        });
        return;
      }
    }

    const store = getDefaultGuidedTourStore();
    const record = store.getStatus({
      userId: session.userId,
      workspaceId,
      tourVersion
    });

    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ ok: true, replay_mode: false, data: record });
  });

  // Idempotent update of authenticated user's onboarding status (In Progress / Skipped / Completed)
  app.put('/api/guided-tour/status', (req, res) => {
    const session = verifyWorkspaceSessionToken(req.headers.authorization);
    if (!session) {
      res.status(401).json({
        ok: false,
        error: 'Sesi autentikasi tidak valid atau telah berakhir.'
      });
      return;
    }

    // Reject spoofed user_id in request payload if provided and mismatched
    if (req.body?.user_id && String(req.body.user_id).trim() !== session.userId) {
      res.status(403).json({
        ok: false,
        error: 'Tidak diizinkan mengubah status onboarding pengguna lain.'
      });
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
      res.status(400).json({
        ok: false,
        error: 'Data status onboarding tidak valid.'
      });
      return;
    }

    if (!session.authorizedWorkspaces.includes(workspaceId)) {
      res.status(403).json({
        ok: false,
        error: 'Anda tidak memiliki izin mengakses workspace ini.'
      });
      return;
    }

    // Isolated Development Replay Mode write path: NEVER touches normal onboarding records
    const devAuthHeader =
      typeof req.headers['x-aicon-developer-auth'] === 'string'
        ? req.headers['x-aicon-developer-auth']
        : undefined;
    const verifiedDev = verifyDeveloperSessionToken(devAuthHeader);
    if (verifiedDev) {
      const devReplayStore = getDefaultGuidedTourDevReplayStore();
      if (devReplayStore.getActiveCycle(verifiedDev.developerId)) {
        const savedReplay = devReplayStore.upsertReplayStatus({
          developerId: verifiedDev.developerId,
          workspaceId,
          tourVersion,
          status
        });
        if (!savedReplay.ok) {
          const httpStatus =
            savedReplay.code === 'INVALID_TRANSITION'
              ? 409
              : savedReplay.code === 'INVALID_INPUT'
                ? 400
                : 500;
          res.status(httpStatus).json({
            ok: false,
            code: savedReplay.code,
            error: savedReplay.message
          });
          return;
        }
        res.setHeader('Cache-Control', 'private, no-store');
        res.setHeader('Vary', 'Authorization, X-Aicon-Developer-Auth');
        res.status(200).json({
          ok: true,
          replay_mode: true,
          replay_cycle_id: savedReplay.replayCycleId,
          idempotent: savedReplay.idempotent,
          data: savedReplay.record
        });
        return;
      }
    }

    const store = getDefaultGuidedTourStore();
    const saved = store.upsertStatus({
      userId: session.userId,
      workspaceId,
      tourVersion,
      status
    });

    if (!saved.ok) {
      const httpStatus = saved.code === 'INVALID_TRANSITION' ? 409 : saved.code === 'INVALID_INPUT' ? 400 : 500;
      res.status(httpStatus).json({
        ok: false,
        code: saved.code,
        error: saved.message
      });
      return;
    }

    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      ok: true,
      replay_mode: false,
      idempotent: saved.idempotent,
      data: saved.record
    });
  });

  // =========================================================================
  // DEVELOPER-ONLY GUIDED TOUR DEVELOPMENT REPLAY MODE API
  // =========================================================================

  const requireGuidedTourDeveloperSession = (
    req: express.Request,
    res: express.Response
  ): DeveloperSessionPayload | null => {
    const devSession = verifyDeveloperSessionToken(req.headers.authorization);
    if (devSession) {
      return devSession;
    }
    const workspaceSession = verifyWorkspaceSessionToken(req.headers.authorization);
    if (workspaceSession) {
      res.status(403).json({
        ok: false,
        error:
          'Development Replay Mode Guided Tour hanya dapat diakses oleh Developer AICON 2027 yang terotorisasi.'
      });
      return null;
    }
    res.status(401).json({
      ok: false,
      error: 'Autentikasi Developer diperlukan untuk mengakses Development Replay Mode Guided Tour.'
    });
    return null;
  };

  // Developer-Only: inspect active Development Replay Mode status across all 4 workspaces
  app.get('/api/dev/guided-tour/status', (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Vary', 'Authorization');
    const devSession = requireGuidedTourDeveloperSession(req, res);
    if (!devSession) return;

    const tourVersionParam = String(req.query.tour_version || '').trim();
    const tourVersion = isValidTourVersion(tourVersionParam) ? tourVersionParam : 'v1.0';
    const devReplayStore = getDefaultGuidedTourDevReplayStore();
    const overview = devReplayStore.getOverview({
      developerId: devSession.developerId,
      tourVersion
    });

    res.status(200).json({ ok: true, data: overview });
  });

  // Developer-Only: explicit reset command initializing Development Replay Mode to 'Not Started' for all 4 workspaces
  app.post('/api/dev/guided-tour/reset', (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Vary', 'Authorization');
    const devSession = requireGuidedTourDeveloperSession(req, res);
    if (!devSession) return;

    if (!isValidGuidedTourResetCommand(req.body?.command)) {
      res.status(400).json({
        ok: false,
        error:
          'Instruksi reset eksplisit tidak valid. Kirimkan perintah: RESET GUIDED TOUR — ALL WORKSPACES'
      });
      return;
    }

    const tourVersionParam = String(req.body?.tour_version || '').trim();
    const tourVersion = isValidTourVersion(tourVersionParam) ? tourVersionParam : 'v1.0';
    const devReplayStore = getDefaultGuidedTourDevReplayStore();
    const overview = devReplayStore.resetAllWorkspaces({
      developerId: devSession.developerId,
      tourVersion
    });

    res.status(200).json({
      ok: true,
      message:
        'Development Replay Mode aktif. Seluruh 4 workspace di-reset ke status development Not Started tanpa mengubah status normal pengguna.',
      data: overview
    });
  });

  // =========================================================================
  // ROLE-BASED FAQ SYSTEM (PANDUAN PENGGUNA) API — AICON 2027
  // =========================================================================

  const applyPrivateFaqHeaders = (res: express.Response) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Vary', 'Authorization');
  };

  const mapFaqStoreErrorStatus = (
    code: 'INVALID_INPUT' | 'NOT_FOUND' | 'FORBIDDEN' | 'INVALID_TRANSITION' | 'CONFLICT'
  ): number => {
    switch (code) {
      case 'NOT_FOUND':
        return 404;
      case 'FORBIDDEN':
        return 403;
      case 'INVALID_TRANSITION':
      case 'CONFLICT':
        return 409;
      default:
        return 400;
    }
  };

  const DEVELOPER_GOVERNANCE_ROLES: FaqGovernanceRole[] = [
    'faq_admin',
    'content_reviewer',
    'publisher'
  ];

  const requireFaqDeveloperSession = (
    req: express.Request,
    res: express.Response
  ): DeveloperSessionPayload | null => {
    const devSession = verifyDeveloperSessionToken(req.headers.authorization);
    if (devSession) {
      return devSession;
    }
    const workspaceSession = verifyWorkspaceSessionToken(req.headers.authorization);
    if (workspaceSession) {
      res.status(403).json({
        ok: false,
        error:
          'Pengelolaan konten Panduan Pengguna hanya dapat diakses oleh Developer AICON 2027.'
      });
      return null;
    }
    res.status(401).json({
      ok: false,
      error: 'Autentikasi Developer diperlukan untuk mengakses manajemen FAQ.'
    });
    return null;
  };

  // Developer-Only FAQ Auth: status probe (never returns secrets)
  app.get('/api/faq/dev/auth/status', (req, res) => {
    applyPrivateFaqHeaders(res);
    const store = getDefaultFaqStore();
    const status = getDeveloperAuthStatus(store.getDatabase(), req.headers.authorization);
    res.status(200).json({ ok: true, data: status });
  });

  // Developer-Only FAQ Auth: one-time atomic first-run developer passcode setup
  // (automatically locked once claimed or whenever FAQ_DEVELOPER_PASSCODE env var is set)
  app.post('/api/faq/dev/auth/setup', (req, res) => {
    applyPrivateFaqHeaders(res);
    const store = getDefaultFaqStore();
    const result = claimFirstRunDeveloperPasscode(store.getDatabase(), {
      developerName:
        typeof req.body?.developerName === 'string' ? req.body.developerName : undefined,
      passcode: String(req.body?.passcode || '')
    });
    if (!result.ok) {
      res.status(result.httpStatus).json({ ok: false, error: result.error });
      return;
    }
    res.status(201).json({
      ok: true,
      data: {
        token: result.token,
        developerId: result.payload.developerId,
        developerName: result.payload.developerName,
        expiresAt: result.payload.exp * 1000
      }
    });
  });

  // Developer-Only FAQ Auth: passcode login issuing HMAC-signed Developer Bearer token
  app.post('/api/faq/dev/auth/login', (req, res) => {
    applyPrivateFaqHeaders(res);
    const store = getDefaultFaqStore();
    const result = loginDeveloperWithPasscode(store.getDatabase(), {
      passcode: String(req.body?.passcode || ''),
      developerName:
        typeof req.body?.developerName === 'string' ? req.body.developerName : undefined
    });
    if (!result.ok) {
      res.status(result.httpStatus).json({ ok: false, error: result.error });
      return;
    }
    res.status(200).json({
      ok: true,
      data: {
        token: result.token,
        developerId: result.payload.developerId,
        developerName: result.payload.developerName,
        expiresAt: result.payload.exp * 1000
      }
    });
  });

  // Workspace-scoped Published FAQ listing & weighted relevance search
  app.get('/api/faq/workspace', (req, res) => {
    applyPrivateFaqHeaders(res);
    const session = verifyWorkspaceSessionToken(req.headers.authorization);
    if (!session) {
      res.status(401).json({
        ok: false,
        error: 'Sesi autentikasi tidak valid atau telah berakhir.'
      });
      return;
    }

    const workspaceId = String(req.query.workspace_id || '').trim();
    if (!isValidGuidedTourWorkspaceId(workspaceId)) {
      res.status(400).json({
        ok: false,
        error: 'Parameter workspace_id tidak valid.'
      });
      return;
    }

    if (!session.authorizedWorkspaces.includes(workspaceId)) {
      res.status(403).json({
        ok: false,
        error: 'Anda tidak memiliki izin mengakses Panduan Pengguna untuk workspace ini.'
      });
      return;
    }

    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const categoryId =
      typeof req.query.category_id === 'string' && req.query.category_id.trim()
        ? req.query.category_id.trim()
        : null;

    const store = getDefaultFaqStore();
    const data = store.queryWorkspaceFaqs({
      workspaceId,
      query: q,
      categoryId,
      governanceRoles: []
    });

    res.status(200).json({ ok: true, data });
  });

  // Direct single Published FAQ lookup — enforces active workspace & Published-only isolation
  app.get('/api/faq/item/:id', (req, res) => {
    applyPrivateFaqHeaders(res);
    const session = verifyWorkspaceSessionToken(req.headers.authorization);
    if (!session) {
      res.status(401).json({
        ok: false,
        error: 'Sesi autentikasi tidak valid atau telah berakhir.'
      });
      return;
    }

    const workspaceId = String(req.query.workspace_id || '').trim();
    const faqId = String(req.params.id || '').trim();
    if (!isValidGuidedTourWorkspaceId(workspaceId) || !faqId) {
      res.status(400).json({
        ok: false,
        error: 'Parameter workspace_id atau id FAQ tidak valid.'
      });
      return;
    }

    if (!session.authorizedWorkspaces.includes(workspaceId)) {
      res.status(403).json({
        ok: false,
        error: 'Anda tidak memiliki akses ke workspace ini.'
      });
      return;
    }

    const store = getDefaultFaqStore();
    const item = store.getPublishedFaqByIdForWorkspace(faqId, workspaceId);
    if (!item) {
      res.status(404).json({
        ok: false,
        error: 'FAQ tidak ditemukan pada workspace aktif.'
      });
      return;
    }

    res.status(200).json({ ok: true, data: item });
  });

  // Developer-Only overview: list all managed FAQs (all statuses) and categories
  app.get('/api/faq/admin/overview', (req, res) => {
    applyPrivateFaqHeaders(res);
    const devSession = requireFaqDeveloperSession(req, res);
    if (!devSession) return;

    const statusParam = String(req.query.status || '').trim();
    const workspaceParam = String(req.query.workspace_id || '').trim();
    const queryParam = typeof req.query.q === 'string' ? req.query.q : '';
    const statusFilter = isValidFaqStatus(statusParam) ? statusParam : undefined;
    const workspaceFilter = isValidGuidedTourWorkspaceId(workspaceParam)
      ? workspaceParam
      : undefined;

    const store = getDefaultFaqStore();
    const faqs = store.listManagedFaqs({
      status: statusFilter,
      workspaceId: workspaceFilter,
      query: queryParam
    });
    const categories = store.listAllCategories();

    res.status(200).json({
      ok: true,
      data: {
        faqs,
        categories,
        governance_roles: DEVELOPER_GOVERNANCE_ROLES,
        developer: {
          developerId: devSession.developerId,
          developerName: devSession.developerName
        }
      }
    });
  });

  // Developer-Only: read immutable version history for a specific FAQ
  app.get('/api/faq/admin/faqs/:id/versions', (req, res) => {
    applyPrivateFaqHeaders(res);
    const devSession = requireFaqDeveloperSession(req, res);
    if (!devSession) return;

    const faqId = String(req.params.id || '').trim();
    const store = getDefaultFaqStore();
    const existing = store.getManagedFaqById(faqId);
    if (!existing) {
      res.status(404).json({ ok: false, error: 'FAQ tidak ditemukan.' });
      return;
    }

    res.status(200).json({ ok: true, data: store.getFaqVersions(faqId) });
  });

  // Developer-Only: create new FAQ (always starts in Draft)
  app.post('/api/faq/admin/faqs', (req, res) => {
    applyPrivateFaqHeaders(res);
    const devSession = requireFaqDeveloperSession(req, res);
    if (!devSession) return;

    const store = getDefaultFaqStore();
    const result = store.createFaq({
      question: String(req.body?.question || ''),
      answer: String(req.body?.answer || ''),
      question_type: req.body?.question_type,
      search_keywords: Array.isArray(req.body?.search_keywords) ? req.body.search_keywords : [],
      synonyms: Array.isArray(req.body?.synonyms) ? req.body.synonyms : [],
      tags: Array.isArray(req.body?.tags) ? req.body.tags : [],
      media: Array.isArray(req.body?.media) ? req.body.media : [],
      content_owner: String(req.body?.content_owner || devSession.developerName),
      source_reference: String(req.body?.source_reference || ''),
      next_review_date: req.body?.next_review_date ?? null,
      review_notes: req.body?.review_notes ?? null,
      mappings: Array.isArray(req.body?.mappings) ? req.body.mappings : [],
      editor: devSession.developerName
    });

    if (!result.ok) {
      res.status(mapFaqStoreErrorStatus(result.code)).json({
        ok: false,
        code: result.code,
        error: result.message
      });
      return;
    }

    res.status(201).json({ ok: true, data: result.data });
  });

  // Developer-Only: update FAQ content, keywords/synonyms, media, or workspace mappings
  app.put('/api/faq/admin/faqs/:id', (req, res) => {
    applyPrivateFaqHeaders(res);
    const devSession = requireFaqDeveloperSession(req, res);
    if (!devSession) return;

    const faqId = String(req.params.id || '').trim();
    const store = getDefaultFaqStore();
    const result = store.updateFaq(faqId, {
      question: req.body?.question,
      answer: req.body?.answer,
      question_type: req.body?.question_type,
      search_keywords: req.body?.search_keywords,
      synonyms: req.body?.synonyms,
      tags: req.body?.tags,
      media: req.body?.media,
      content_owner: req.body?.content_owner,
      reviewer: req.body?.reviewer,
      source_reference: req.body?.source_reference,
      next_review_date: req.body?.next_review_date,
      review_notes: req.body?.review_notes,
      mappings: req.body?.mappings,
      change_summary: req.body?.change_summary,
      minor_edit: Boolean(req.body?.minor_edit),
      editor: devSession.developerName
    });

    if (!result.ok) {
      res.status(mapFaqStoreErrorStatus(result.code)).json({
        ok: false,
        code: result.code,
        error: result.message
      });
      return;
    }

    res.status(200).json({ ok: true, data: result.data });
  });

  // Developer-Only: delete FAQ permanently when genuinely required
  app.delete('/api/faq/admin/faqs/:id', (req, res) => {
    applyPrivateFaqHeaders(res);
    const devSession = requireFaqDeveloperSession(req, res);
    if (!devSession) return;

    const faqId = String(req.params.id || '').trim();
    const store = getDefaultFaqStore();
    const result = store.deleteFaq(faqId);
    if (!result.ok) {
      res.status(mapFaqStoreErrorStatus(result.code)).json({
        ok: false,
        code: result.code,
        error: result.message
      });
      return;
    }

    res.status(200).json({ ok: true, data: result.data });
  });

  // Developer-Only: controlled publication lifecycle transition
  app.post('/api/faq/admin/faqs/:id/transition', (req, res) => {
    applyPrivateFaqHeaders(res);
    const devSession = requireFaqDeveloperSession(req, res);
    if (!devSession) return;

    const faqId = String(req.params.id || '').trim();
    const store = getDefaultFaqStore();
    const result = store.transitionFaqStatus({
      faqId,
      targetStatus: req.body?.target_status,
      actor: devSession.developerName,
      governanceRoles: DEVELOPER_GOVERNANCE_ROLES,
      reviewer: req.body?.reviewer,
      content_owner: req.body?.content_owner,
      source_reference: req.body?.source_reference,
      next_review_date: req.body?.next_review_date,
      review_notes: req.body?.review_notes
    });

    if (!result.ok) {
      res.status(mapFaqStoreErrorStatus(result.code)).json({
        ok: false,
        code: result.code,
        error: result.message
      });
      return;
    }

    res.status(200).json({ ok: true, data: result.data });
  });

  // Developer-Only: create internal category record (backward compatibility)
  app.post('/api/faq/admin/categories', (req, res) => {
    applyPrivateFaqHeaders(res);
    const devSession = requireFaqDeveloperSession(req, res);
    if (!devSession) return;

    const store = getDefaultFaqStore();
    const result = store.createCategory({
      workspace_id: req.body?.workspace_id,
      name: String(req.body?.name || ''),
      description: String(req.body?.description || ''),
      display_order: req.body?.display_order,
      status: req.body?.status
    });

    if (!result.ok) {
      res.status(mapFaqStoreErrorStatus(result.code)).json({
        ok: false,
        code: result.code,
        error: result.message
      });
      return;
    }

    res.status(201).json({ ok: true, data: result.data });
  });

  // Developer-Only: update internal category record (backward compatibility)
  app.put('/api/faq/admin/categories/:id', (req, res) => {
    applyPrivateFaqHeaders(res);
    const devSession = requireFaqDeveloperSession(req, res);
    if (!devSession) return;

    const categoryId = String(req.params.id || '').trim();
    const store = getDefaultFaqStore();
    const result = store.updateCategory(categoryId, {
      name: req.body?.name,
      description: req.body?.description,
      display_order: req.body?.display_order,
      status: req.body?.status
    });

    if (!result.ok) {
      res.status(mapFaqStoreErrorStatus(result.code)).json({
        ok: false,
        code: result.code,
        error: result.message
      });
      return;
    }

    res.status(200).json({ ok: true, data: result.data });
  });

  // Server-side WhatsApp Gateway proxy for instant testing & sending without exposing CORS issues.
  // Never logs or persists API tokens.
  const isBlockedWaHost = (hostname: string): boolean => {
    const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
    if (!h || h === 'localhost' || h === '127.0.0.1' || h === '0.0.0.0' || h === '::1') {
      return true;
    }
    if (h.endsWith('.local') || h.endsWith('.internal')) return true;
    if (/^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) return true;
    const match172 = h.match(/^172\.(\d{1,3})\./);
    if (match172) {
      const secondOctet = Number(match172[1]);
      if (secondOctet >= 16 && secondOctet <= 31) return true;
    }
    return false;
  };

  const normalizeWaPhone = (raw: unknown): string => {
    const digits = String(raw || '').replace(/\D+/g, '');
    if (!digits) return '';
    if (digits.startsWith('62')) return digits;
    if (digits.startsWith('0')) return `62${digits.slice(1)}`;
    if (digits.startsWith('8')) return `62${digits}`;
    return digits;
  };

  const sanitizeMetaTemplateParam = (raw: unknown): string => {
    const cleaned = String(raw ?? '')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
    if (!cleaned) return '-';
    return cleaned.length > 900 ? `${cleaned.slice(0, 897)}...` : cleaned;
  };

  app.post('/api/wa/send', async (req, res) => {
    const providerRaw = String(req.body?.provider || 'fonnte').trim().toLowerCase();
    const provider =
      providerRaw === 'meta_cloud' || providerRaw === 'wablas' || providerRaw === 'webhook'
        ? providerRaw
        : 'fonnte';
    const envWaCfg = resolveServerWaGatewayConfig(__dirname);
    const token = String(req.body?.token || '').trim() || envWaCfg.token;
    const phone = normalizeWaPhone(req.body?.phone);
    const message = String(req.body?.message || '').trim();
    const templateParamsRaw = Array.isArray(req.body?.templateParams)
      ? (req.body.templateParams as unknown[])
      : [];

    if (!token) {
      res.status(400).json({ ok: false, error: 'API Token WA Gateway wajib diisi.' });
      return;
    }
    if (!phone) {
      res.status(400).json({ ok: false, error: 'Nomor WhatsApp tujuan tidak valid.' });
      return;
    }
    if (!message && provider !== 'meta_cloud') {
      res.status(400).json({ ok: false, error: 'Isi pesan WhatsApp tidak boleh kosong.' });
      return;
    }

    let rawUrl = String(
      req.body?.url || (provider === 'fonnte' ? 'https://api.fonnte.com/send' : '')
    ).trim();
    let headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: token
    };
    let payloadObj: Record<string, unknown> = {
      target: phone,
      message,
      countryCode: '62'
    };

    if (provider === 'meta_cloud') {
      const cleanPhoneId = String(req.body?.metaPhoneNumberId || '').replace(/[^\d]/g, '').trim();
      const verRaw = String(req.body?.metaApiVersion || 'v21.0').trim();
      const cleanVer = /^v\d+\.\d+$/.test(verRaw) ? verRaw : 'v21.0';
      if (!cleanPhoneId) {
        res.status(400).json({
          ok: false,
          error: 'Phone Number ID Meta Developers wajib diisi untuk Meta Cloud API.'
        });
        return;
      }
      rawUrl =
        rawUrl.startsWith('https://graph.facebook.com/') && rawUrl.includes('/messages')
          ? rawUrl
          : `https://graph.facebook.com/${cleanVer}/${cleanPhoneId}/messages`;
      headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      };

      const metaMode =
        String(req.body?.metaMessageMode || 'template').trim().toLowerCase() === 'text'
          ? 'text'
          : 'template';

      if (metaMode === 'text') {
        if (!message) {
          res.status(400).json({ ok: false, error: 'Isi pesan WhatsApp tidak boleh kosong.' });
          return;
        }
        payloadObj = {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: phone,
          type: 'text',
          text: {
            preview_url: false,
            body: message
          }
        };
      } else {
        const tplName =
          String(req.body?.metaTemplateName || 'aicon_laporan_mingguan_qcc').trim() ||
          'aicon_laporan_mingguan_qcc';
        const defaultLang = tplName === 'hello_world' ? 'en_US' : 'id';
        const tplLang = String(req.body?.metaTemplateLang || defaultLang).trim() || defaultLang;
        const templateObj: Record<string, unknown> = {
          name: tplName,
          language: { code: tplLang }
        };

        if (tplName !== 'hello_world') {
          const paramsArr = templateParamsRaw.length > 0 ? templateParamsRaw : [message];
          templateObj.components = [
            {
              type: 'body',
              parameters: paramsArr.map(val => ({
                type: 'text',
                text: sanitizeMetaTemplateParam(val)
              }))
            }
          ];
        }

        payloadObj = {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: phone,
          type: 'template',
          template: templateObj
        };
      }
    } else if (provider === 'wablas') {
      payloadObj = { phone, message };
    } else if (provider === 'webhook') {
      headers = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      };
      payloadObj = { phone, message };
    }

    let targetUrl: URL;
    try {
      targetUrl = new URL(rawUrl);
    } catch {
      res.status(400).json({ ok: false, error: 'URL endpoint WA Gateway tidak valid.' });
      return;
    }
    if (targetUrl.protocol !== 'https:' || isBlockedWaHost(targetUrl.hostname)) {
      res.status(400).json({
        ok: false,
        error: 'Endpoint WA Gateway wajib menggunakan HTTPS publik.'
      });
      return;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20000);

    try {
      const upstream = await fetch(targetUrl.toString(), {
        method: 'POST',
        headers,
        body: JSON.stringify(payloadObj),
        signal: controller.signal
      });
      const bodyText = await upstream.text();
      let parsed: Record<string, unknown> | null = null;
      try {
        parsed = JSON.parse(bodyText) as Record<string, unknown>;
      } catch {
        parsed = null;
      }

      if (provider === 'meta_cloud' && parsed && parsed.error && typeof parsed.error === 'object') {
        const metaErr = parsed.error as Record<string, unknown>;
        const errData = (metaErr.error_data || {}) as Record<string, unknown>;
        const errCode = String(metaErr.code || upstream.status);
        const errMsg = String(metaErr.message || 'Kesalahan Meta Graph API');
        const errDetail = errData.details ? ` — ${String(errData.details)}` : '';
        res.status(200).json({
          ok: false,
          error: `Meta Error #${errCode}: ${errMsg}${errDetail}`
        });
        return;
      }

      if (!upstream.ok) {
        res.status(200).json({
          ok: false,
          error: `HTTP ${upstream.status}: ${bodyText.slice(0, 200)}`
        });
        return;
      }

      if (parsed && parsed.status === false) {
        res.status(200).json({
          ok: false,
          error: String(parsed.reason || parsed.message || 'Gagal mengirim pesan via WA Gateway.')
        });
        return;
      }

      const metaMessages =
        provider === 'meta_cloud' && parsed && Array.isArray(parsed.messages)
          ? (parsed.messages as Array<Record<string, unknown>>)
          : [];
      const detailText =
        metaMessages.length > 0
          ? `Message ID: ${String(metaMessages[0].id || 'ok')}`
          : parsed && (parsed.detail || parsed.process)
          ? String(parsed.detail || parsed.process)
          : 'Terkirim ke antrean gateway';

      res.status(200).json({
        ok: true,
        data: {
          sent: true,
          phone,
          provider,
          detail: detailText,
          via: 'local-proxy'
        }
      });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        res.status(200).json({
          ok: false,
          error: 'Koneksi ke WA Gateway melebihi batas waktu (20 detik).'
        });
        return;
      }
      res.status(200).json({
        ok: false,
        error: `Gagal menghubungi WA Gateway: ${err instanceof Error ? err.message : String(err)}`
      });
    } finally {
      clearTimeout(timeoutId);
    }
  });

  // ============================================================================
  // Server-side WhatsApp OTP Password Recovery Endpoints (/api/auth/recovery/*)
  // Reuses the existing GAS Fonnte gateway config & toggle without exposing tokens or raw OTPs.
  // ============================================================================
  const callServerGas = async <T = Record<string, unknown>>(
    action: string,
    payload: Record<string, unknown> = {}
  ): Promise<{ ok: boolean; data?: T; error?: string; code?: string; attemptsLeft?: number; cooldownRemainingSeconds?: number }> => {
    const gasUrl = resolveServerGasApiUrl(__dirname);
    const apiKey = resolveServerGasApiKey(__dirname);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);
    try {
      const upstream = await fetch(gasUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        redirect: 'follow',
        signal: controller.signal,
        body: JSON.stringify({
          action,
          ...(apiKey ? { apiKey } : {}),
          payload
        })
      });
      const text = await upstream.text();
      return JSON.parse(text) as {
        ok: boolean;
        data?: T;
        error?: string;
        code?: string;
        attemptsLeft?: number;
        cooldownRemainingSeconds?: number;
      };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error && err.name === 'AbortError'
            ? 'Koneksi ke server backend melebihi batas waktu.'
            : `Gagal menghubungi backend GAS: ${err instanceof Error ? err.message : String(err)}`
      };
    } finally {
      clearTimeout(timeoutId);
    }
  };

  const isUnknownGasAction = (res: { ok: boolean; error?: string }): boolean =>
    !res.ok && typeof res.error === 'string' && res.error.toLowerCase().includes('unknown action');

  interface FallbackCircleRecord {
    circleId: string;
    participationId: string;
    circleName: string;
    unit: string;
    departemen: string;
  }

  const lookupCircleViaFallbackGas = async (
    queryRaw: string
  ): Promise<{ ok: true; circle: FallbackCircleRecord } | { ok: false; error: string }> => {
    const queryNorm = normalizeCircleNameKey(queryRaw);
    if (!queryNorm) {
      return { ok: false, error: 'Nama Circle wajib diisi.' };
    }
    const listRes = await callServerGas<{ circles?: Array<Record<string, unknown>> }>(
      'reviewer.getCircles',
      { role: 'COMMITTEE', committeeScope: 'HC' }
    );
    if (!listRes.ok) {
      return { ok: false, error: listRes.error || 'Gagal memeriksa data Circle di database.' };
    }
    const circles = Array.isArray(listRes.data?.circles) ? listRes.data.circles : [];
    const match = circles.find((item) => {
      const p = (item?.participation || {}) as Record<string, unknown>;
      return (
        normalizeCircleNameKey(p.circleName || p.circleNameSnapshot) === queryNorm ||
        normalizeCircleNameKey(p.circleId) === queryNorm
      );
    });
    if (!match) {
      return {
        ok: false,
        error: 'Nama Circle tidak ditemukan. Pastikan penulisan sesuai data terdaftar.'
      };
    }
    const p = (match.participation || {}) as Record<string, unknown>;
    return {
      ok: true,
      circle: {
        circleId: String(p.circleId || '').trim(),
        participationId: String(p.participationId || '').trim(),
        circleName: String(p.circleName || p.circleNameSnapshot || '').trim(),
        unit: String(match.picUnit || p.departemen || p.subDivisi || '').trim(),
        departemen: String(p.departemen || '').trim()
      }
    };
  };

  app.post('/api/auth/recovery/lookup', async (req, res) => {
    const circleName = String(req.body?.circleName || '').trim();
    if (!circleName) {
      res.status(400).json({ ok: false, error: 'Nama Circle wajib diisi.' });
      return;
    }

    const gasRes = await callServerGas('auth.recoveryLookupCircle', { circleName });
    if (!isUnknownGasAction(gasRes)) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json(gasRes);
      return;
    }

    // Fallback when deployed GAS does not yet include auth.recoveryLookupCircle
    const fallback = await lookupCircleViaFallbackGas(circleName);
    if (!fallback.ok) {
      res.status(200).json({ ok: false, error: fallback.error });
      return;
    }
    const c = fallback.circle;
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      ok: true,
      data: {
        found: true,
        circleId: c.circleId,
        participationId: c.participationId,
        circleName: c.circleName,
        unit: c.unit,
        departemen: c.departemen
      }
    });
  });

  app.post('/api/auth/recovery/send-otp', async (req, res) => {
    const circleId = String(req.body?.circleId || '').trim();
    const circleName = String(req.body?.circleName || '').trim();
    const phone = String(req.body?.phone || '').trim();

    if (!circleId && !circleName) {
      res.status(400).json({ ok: false, error: 'Data Circle tidak valid.' });
      return;
    }

    const gasRes = await callServerGas('auth.recoverySendOtp', { circleId, circleName, phone });
    if (!isUnknownGasAction(gasRes)) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json(gasRes);
      return;
    }

    // Fallback orchestration: check WA Gateway toggle via GAS -> generate OTP -> send via GAS wa.sendDirect
    const gwRes = await callServerGas<{ isWaGatewayEnabled?: boolean; configured?: boolean; provider?: string }>(
      'wa.getGatewayStatus'
    );
    if (gwRes.ok && gwRes.data && gwRes.data.isWaGatewayEnabled === false) {
      res.status(200).json({
        ok: false,
        error: 'Layanan WhatsApp Gateway sedang tidak aktif. Hubungi Committee HC.'
      });
      return;
    }

    const fallback = await lookupCircleViaFallbackGas(circleId || circleName);
    if (!fallback.ok) {
      res.status(200).json({ ok: false, error: fallback.error });
      return;
    }
    const circle = fallback.circle;
    const phoneDigits = normalizeWaPhoneId(phone);
    if (!phoneDigits) {
      res.status(200).json({
        ok: false,
        error: 'Format No. WhatsApp tidak valid. Gunakan awalan 08xxx, +628xxx, atau 628xxx.'
      });
      return;
    }

    const circleKey = normalizeCircleNameKey(circle.circleId || circle.circleName);
    const cooldownRem = passwordRecoveryStore.getCooldownRemainingSeconds(circleKey);
    if (cooldownRem > 0) {
      res.status(200).json({
        ok: false,
        code: 'OTP_COOLDOWN',
        cooldownRemainingSeconds: cooldownRem,
        error: `Mohon tunggu ${cooldownRem} detik sebelum meminta kode OTP baru.`
      });
      return;
    }

    const { otpCode, record } = passwordRecoveryStore.generateAndStageOtp({
      circleKey,
      circleId: circle.circleId,
      participationId: circle.participationId,
      circleName: circle.circleName,
      unit: circle.unit,
      userId: circle.circleId,
      phoneDigits
    });

    const message = buildOtpWaMessage(circle.circleName, otpCode);
    let sendRes = await callServerGas<{ provider?: string }>('wa.sendDirect', {
      phone: phoneDigits,
      message,
      unit: circle.unit || 'OTP-RECOVERY',
      picName: circle.circleName,
      actorName: 'Password Recovery OTP',
      metaMessageMode: 'text'
    });

    // Server-side fallback to .env.local Fonnte credentials if GAS Script Properties are not configured yet
    if (!sendRes.ok) {
      const envWa = resolveServerWaGatewayConfig(__dirname);
      if (envWa.url && envWa.token) {
        const fonnteController = new AbortController();
        const fonnteTimeout = setTimeout(() => fonnteController.abort(), 20000);
        try {
          const upstream = await fetch(envWa.url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: envWa.token
            },
            body: JSON.stringify({
              target: phoneDigits,
              message,
              countryCode: '62'
            }),
            signal: fonnteController.signal
          });
          const bodyText = await upstream.text();
          let parsed: Record<string, unknown> | null = null;
          try {
            parsed = JSON.parse(bodyText) as Record<string, unknown>;
          } catch {
            parsed = null;
          }
          if (!upstream.ok || (parsed && parsed.status === false)) {
            sendRes = {
              ok: false,
              error: String(
                (parsed && (parsed.reason || parsed.message || parsed.error)) ||
                  `Fonnte mengembalikan HTTP ${upstream.status}.`
              )
            };
          } else {
            sendRes = { ok: true, data: { provider: 'fonnte' } };
          }
        } catch (err) {
          sendRes = {
            ok: false,
            error:
              err instanceof Error && err.name === 'AbortError'
                ? 'Koneksi ke Fonnte melebihi batas waktu (20 detik).'
                : `Gagal menghubungi Fonnte: ${err instanceof Error ? err.message : String(err)}`
          };
        } finally {
          clearTimeout(fonnteTimeout);
        }
      }
    }

    if (!sendRes.ok) {
      res.status(200).json({
        ok: false,
        error:
          sendRes.error ||
          'Gagal mengirim kode OTP melalui WhatsApp Gateway. Pastikan layanan Fonnte aktif dan terhubung.'
      });
      return;
    }

    passwordRecoveryStore.commitChallenge(circleKey, record);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      ok: true,
      data: {
        sent: true,
        maskedPhone: maskWaPhoneDisplay(phoneDigits),
        expiresInSeconds: 300,
        resendCooldownSeconds: 60,
        provider: sendRes.data?.provider || gwRes.data?.provider || 'fonnte'
      }
    });
  });

  app.post('/api/auth/recovery/verify-otp', async (req, res) => {
    const circleId = String(req.body?.circleId || '').trim();
    const circleName = String(req.body?.circleName || '').trim();
    const otp = String(req.body?.otp || '').replace(/[^\d]/g, '');

    if ((!circleId && !circleName) || otp.length !== 6) {
      res.status(400).json({ ok: false, error: 'Masukkan 6 digit kode OTP yang valid.' });
      return;
    }

    const gasRes = await callServerGas('auth.recoveryVerifyOtp', { circleId, circleName, otp });
    if (!isUnknownGasAction(gasRes)) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json(gasRes);
      return;
    }

    const circleKey = normalizeCircleNameKey(circleId || circleName);
    const verified = passwordRecoveryStore.verifyOtp(circleKey, otp);
    if (!verified.ok) {
      res.status(200).json(verified);
      return;
    }

    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      ok: true,
      data: {
        verified: true,
        resetToken: verified.resetToken,
        circleId: verified.record.circleId,
        circleName: verified.record.circleName
      }
    });
  });

  app.post('/api/auth/recovery/reset-password', async (req, res) => {
    const resetToken = String(req.body?.resetToken || '').trim();
    const newPassword = String(req.body?.newPassword || '');
    const confirmPassword =
      req.body?.confirmPassword !== undefined ? String(req.body.confirmPassword) : newPassword;

    if (!resetToken) {
      res.status(400).json({ ok: false, error: 'Token verifikasi OTP tidak ditemukan.' });
      return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ ok: false, error: 'Password baru minimal 6 karakter.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ ok: false, error: 'Konfirmasi password baru tidak cocok.' });
      return;
    }

    const gasRes = await callServerGas('auth.recoveryResetPassword', {
      resetToken,
      newPassword,
      confirmPassword
    });
    if (!isUnknownGasAction(gasRes)) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json(gasRes);
      return;
    }

    const tokenRec = passwordRecoveryStore.consumeResetToken(resetToken);
    if (!tokenRec) {
      res.status(200).json({
        ok: false,
        error: 'Sesi verifikasi OTP sudah kedaluwarsa. Silakan ulangi proses pemulihan password.'
      });
      return;
    }

    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      ok: false,
      error:
        'Kode OTP valid, tetapi Web App Google Apps Script (gas/Code.gs) belum diperbarui ke versi terbaru untuk menulis password baru ke sheet Users. Silakan deploy ulang gas/Code.gs.'
    });
  });

  // Mount Vite dev middleware in development, or serve static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: !disableHmr,
        ws: disableHmr ? false : undefined,
        watch: disableHmr ? null : {}
      },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AICON 2027 server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AICON 2027 server:', err);
  process.exit(1);
});
