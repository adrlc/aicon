// server.ts
// Full-stack Express + Vite entry point for AICON 2027.
// Provides server-side Google Drive source validation & binary download endpoints (/api/drive/*)
// so Risalah Full Version compilation works reliably without browser CORS failures or exposing credentials.

import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  extractSafeDriveFileId,
  fetchDriveSourceDocument
} from './server/driveAccessService';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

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
    const token = String(req.body?.token || '').trim();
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

  // Mount Vite dev middleware in development, or serve static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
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
