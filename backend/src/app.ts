import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';
import {
  createFirebaseIdTokenVerifier,
  requireVerifiedFirebaseAuth,
  type IdTokenVerifier,
  type VerifiedFirebaseToken,
} from './auth';

dotenv.config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.env') });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const UPLOADS_DIR = path.resolve(__dirname, '../uploads');
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIMES = new Map<string, string>([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);

// Rate limiter is scoped inside createApiApp() so test instances stay isolated.

function detectMimeFromMagic(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return 'image/webp';
  }
  return null;
}

function sanitizeCsvCell(value: unknown): string {
  const raw = String(value ?? '').replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return /[",]/.test(neutralized) ? `"${neutralized.replace(/"/g, '""')}"` : neutralized;
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

const uploadSchema = z.object({
  filename: z.string().min(1).max(160),
  contentType: z.string().min(1).max(80),
  dataBase64: z.string().min(1).max(3_200_000),
  alt: z.string().max(240).optional(),
});

const csvValidateSchema = z.object({
  csvText: z.string().min(1).max(200_000),
  shelterId: z.string().min(1).max(128).regex(/^[a-zA-Z0-9_-]+$/),
  existingPets: z
    .array(
      z.object({
        name: z.string().max(80),
        species: z.string().max(40),
        shelterId: z.string().max(128),
      })
    )
    .max(500)
    .optional(),
});

const exportSchema = z.object({
  pets: z
    .array(
      z.object({
        name: z.string().max(80),
        species: z.string().max(40),
        breed: z.string().max(100),
        ageGroup: z.string().max(40),
        size: z.string().max(40),
        sex: z.string().max(40),
        city: z.string().max(80),
        state: z.string().max(40),
        postalCode: z.string().max(20),
        availabilityStatus: z.string().max(40),
        publicationState: z.string().max(40),
        lastConfirmedAt: z.string().max(60),
      })
    )
    .max(500),
});

const alertSchema = z.object({
  toEmail: z.string().email().max(200),
  alertType: z.enum(['search_alert', 'inquiry_update', 'reconfirmation_reminder', 'test_alert']),
  subject: z.string().min(3).max(160),
  summary: z.string().min(5).max(1000),
  preferences: z.object({
    emailNotificationsEnabled: z.boolean(),
    searchAlertsEnabled: z.boolean(),
    reconfirmationRemindersEnabled: z.boolean().optional(),
  }),
});

function resolveServerEmailStatus() {
  const provider = (process.env.EMAIL_PROVIDER ?? '').trim().toLowerCase();
  const apiKey = (process.env.EMAIL_API_KEY ?? '').trim();
  const fromAddress = (process.env.EMAIL_FROM_ADDRESS ?? '').trim();
  if (!provider || !apiKey) {
    return {
      configured: false,
      provider: provider || 'none',
      fromAddress: '',
      reason: 'EMAIL_PROVIDER and EMAIL_API_KEY are not configured on the server.',
    };
  }
  if (!['resend', 'sendgrid'].includes(provider)) {
    return {
      configured: false,
      provider,
      fromAddress,
      reason: `Unsupported EMAIL_PROVIDER "${provider}". Use "resend" or "sendgrid".`,
    };
  }
  if (!fromAddress) {
    return {
      configured: false,
      provider,
      fromAddress: '',
      reason: 'EMAIL_FROM_ADDRESS is required to send outbound emails.',
    };
  }
  return { configured: true, provider, fromAddress, reason: '' };
}

function resolveStorageMode(): { mode: 'firebase_storage' | 'cloud' | 'local_dev'; bucket: string } {
  const provider = (process.env.STORAGE_PROVIDER ?? '').trim().toLowerCase();
  const bucket = (process.env.STORAGE_BUCKET ?? '').trim();
  if (provider === 'firebase' || process.env.VITE_ENABLE_FIREBASE_STORAGE === 'true') {
    return { mode: 'firebase_storage', bucket };
  }
  if (provider === 'cloud' && bucket) {
    return { mode: 'cloud', bucket };
  }
  return { mode: 'local_dev', bucket };
}

export interface ApiAppOptions {
  verifyIdToken?: IdTokenVerifier;
}

export function createApiApp(options: ApiAppOptions = {}) {
  const app = express();
  const verifyIdToken = options.verifyIdToken ?? createFirebaseIdTokenVerifier();
  // In-memory sliding-window rate limiter scoped per app instance (per IP + route bucket)
  const rateBuckets = new Map<string, number[]>();
  const rateLimit = (bucketName: string, maxRequests: number, windowMs: number) => {
    return (req: Request, res: Response, next: NextFunction): void => {
      const ip = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.socket.remoteAddress || 'unknown';
      const key = `${bucketName}:${ip}`;
      const now = Date.now();
      const history = (rateBuckets.get(key) ?? []).filter((ts) => now - ts < windowMs);
      if (history.length >= maxRequests) {
        res.status(429).json({
          error: 'Too many requests. Please wait a moment and try again.',
          retryAfterSeconds: Math.ceil(windowMs / 1000),
        });
        return;
      }
      history.push(now);
      rateBuckets.set(key, history);
      next();
    };
  };

  app.set('trust proxy', 1);
  const allowedOrigins = (process.env.FRONTEND_ORIGIN ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use((req, res, next) => {
    const origin = req.header('Origin');
    if (!origin) {
      if (req.method === 'OPTIONS') {
        res.sendStatus(204);
        return;
      }
      next();
      return;
    }

    if (!allowedOrigins.includes(origin)) {
      res.status(403).json({ error: 'This frontend origin is not allowed.' });
      return;
    }

    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.use(express.json({ limit: '4mb' }));

  // Basic security headers (avoid X-Frame-Options because AI Studio embeds in iframe)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    const emailStatus = resolveServerEmailStatus();
    const mapsConfigured = Boolean((process.env.VITE_MAPS_API_KEY ?? '').trim());
    const storage = resolveStorageMode();
    const staleAfterDays = Math.max(1, Number(process.env.STALE_LISTING_DAYS || 14));
    const archiveAfterDays = Math.max(staleAfterDays + 1, Number(process.env.ARCHIVE_LISTING_DAYS || 30));

    res.json({
      status: 'ok',
      emailConfigured: emailStatus.configured,
      emailProvider: emailStatus.provider,
      mapsConfigured,
      storageMode: storage.mode,
      storageBucket: storage.bucket || undefined,
      authNote: 'Google Sign-In is ready. Email/Password login and password recovery require enabling the Email/Password provider in Firebase Authentication.',
      staleAfterDays,
      archiveAfterDays,
    });
  });

  // Optional server-side email alerts (never exposes EMAIL_API_KEY to browser)
  app.post(
    '/api/alerts/send',
    rateLimit('alerts', 10, 60_000),
    requireVerifiedFirebaseAuth(verifyIdToken),
    async (req, res) => {
      const parsed = alertSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ sent: false, error: 'Invalid alert request payload.' });
        return;
      }

      const { toEmail, alertType, subject, summary, preferences } = parsed.data;
      const authUser = res.locals.authUser as VerifiedFirebaseToken;
      if (alertType === 'test_alert') {
        const verifiedEmail = (authUser.email ?? '').trim().toLowerCase();
        if (!verifiedEmail || toEmail.trim().toLowerCase() !== verifiedEmail) {
          res.status(403).json({
            sent: false,
            error: 'Test alerts may only be sent to your verified account email address.',
          });
          return;
        }
      }
      if (!preferences.emailNotificationsEnabled) {
        res.json({ sent: false, skipped: true, reason: 'Email notifications are disabled in your preferences.' });
        return;
      }
      if (alertType === 'search_alert' && !preferences.searchAlertsEnabled) {
        res.json({ sent: false, skipped: true, reason: 'Saved-search alerts are paused in your preferences.' });
        return;
      }
      if (alertType === 'reconfirmation_reminder' && !preferences.reconfirmationRemindersEnabled) {
        res.json({ sent: false, skipped: true, reason: 'Reconfirmation reminders are paused in your preferences.' });
        return;
      }

    const emailStatus = resolveServerEmailStatus();
    if (!emailStatus.configured) {
      res.status(503).json({
        sent: false,
        configured: false,
        provider: emailStatus.provider,
        error: emailStatus.reason,
      });
      return;
    }

    const apiKey = (process.env.EMAIL_API_KEY ?? '').trim();
    try {
      let providerRes: globalThis.Response;
      if (emailStatus.provider === 'resend') {
        providerRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: emailStatus.fromAddress,
            to: [toEmail],
            subject,
            text: summary,
          }),
        });
      } else {
        providerRes = await fetch('https://api.sendgrid.com/v3/mail/send', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            personalizations: [{ to: [{ email: toEmail }] }],
            from: { email: emailStatus.fromAddress },
            subject,
            content: [{ type: 'text/plain', value: summary }],
          }),
        });
      }

      if (!providerRes.ok) {
        res.status(502).json({
          sent: false,
          configured: true,
          provider: emailStatus.provider,
          error: `Email provider rejected delivery (HTTP ${providerRes.status}). Check EMAIL_API_KEY and verified sender EMAIL_FROM_ADDRESS.`,
        });
        return;
      }

      res.json({
        sent: true,
        configured: true,
        provider: emailStatus.provider,
      });
    } catch {
      res.status(502).json({
        sent: false,
        configured: true,
        provider: emailStatus.provider,
        error: 'Could not reach the configured email provider. Try again later.',
      });
    }
  });

  // Validated local photo upload (explicitly dev-only fallback when cloud storage is not configured)
  app.post('/api/uploads/photo', rateLimit('upload', 20, 60_000), (req, res) => {
    const storage = resolveStorageMode();
    const isProd = process.env.NODE_ENV === 'production';
    if (isProd) {
      res.status(503).json({
        error: 'Local photo uploads are only available during development. Configure Firebase Storage in the client before uploading production photos.',
      });
      return;
    }

    const parsed = uploadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid upload payload.', details: parsed.error.flatten() });
      return;
    }

    const { contentType, dataBase64, alt } = parsed.data;
    if (!ALLOWED_MIMES.has(contentType)) {
      res.status(400).json({ error: 'Only JPEG, PNG, and WebP images are supported.' });
      return;
    }

    const base64Clean = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
    let buffer: Buffer;
    try {
      buffer = Buffer.from(base64Clean, 'base64');
    } catch {
      res.status(400).json({ error: 'Could not decode image data.' });
      return;
    }

    if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
      res.status(400).json({ error: 'Image must be between 1 byte and 2 MB.' });
      return;
    }

    const detectedMime = detectMimeFromMagic(buffer);
    if (!detectedMime || detectedMime !== contentType) {
      res.status(400).json({
        error: 'The uploaded file content does not match a valid JPEG, PNG, or WebP image.',
      });
      return;
    }

    const ext = ALLOWED_MIMES.get(detectedMime) ?? '.jpg';
    const safeFilename = `${crypto.randomUUID()}${ext}`;
    const targetPath = path.resolve(UPLOADS_DIR, safeFilename);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid target file path.' });
      return;
    }

    try {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      fs.writeFileSync(targetPath, buffer);
      res.status(201).json({
        url: `/api/uploads/${safeFilename}`,
        alt: alt?.trim() || 'Uploaded pet photograph',
        mimeType: detectedMime,
        sizeBytes: buffer.length,
        storageMode: 'local_dev',
        warning: 'Development storage only (./uploads/). Configure Firebase Storage for persistent production hosting.',
      });
    } catch (err) {
      console.error('Upload save failed:', err);
      res.status(500).json({ error: 'Failed to store uploaded photo. Please retry.' });
    }
  });

  app.get('/api/uploads/:filename', (req, res) => {
    if (process.env.NODE_ENV === 'production') {
      res.status(404).json({ error: 'Local development uploads are not served in production.' });
      return;
    }

    const filename = req.params.filename;
    if (!/^[a-f0-9-]+\.(jpg|png|webp)$/i.test(filename)) {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }
    const targetPath = path.resolve(UPLOADS_DIR, filename);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Photo not found.' });
      return;
    }
    res.sendFile(targetPath);
  });

  // CSV preview & validation without modifying records
  app.post('/api/csv/validate', rateLimit('csv', 30, 60_000), (req, res) => {
    const parsed = csvValidateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid CSV validation request.' });
      return;
    }

    const { csvText, shelterId, existingPets = [] } = parsed.data;
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length < 2) {
      res.status(400).json({ error: 'Include a header row and at least one pet row.' });
      return;
    }

    const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
    const idx = (k: string) => headers.indexOf(k.toLowerCase());

    const validSpecies = new Set(['dog', 'cat', 'rabbit', 'small_animal', 'bird']);
    const validAges = new Set(['baby', 'young', 'adult', 'senior']);
    const validSizes = new Set(['small', 'medium', 'large', 'extra_large']);
    const validSex = new Set(['female', 'male', 'unknown']);
    const validStatus = new Set(['available', 'pending', 'adopted', 'on_hold', 'unknown']);

    const existingKeys = new Set(
      existingPets
        .filter((p) => p.shelterId === shelterId)
        .map((p) => `${p.name.toLowerCase()}|${p.species.toLowerCase()}`)
    );
    const seen = new Set<string>();

    const rows = lines.slice(1, 101).map((line, i) => {
      const cols = splitCsvLine(line);
      const get = (k: string) => {
        const p = idx(k);
        return p >= 0 ? (cols[p] ?? '').trim() : '';
      };
      const name = get('name');
      const species = get('species').toLowerCase();
      const breed = get('breed');
      const ageGroup = get('ageGroup').toLowerCase();
      const size = get('size').toLowerCase();
      const sex = get('sex').toLowerCase() || 'unknown';
      const city = get('city');
      const state = get('state');
      const postalCode = get('postalCode');
      const availabilityStatus = get('availabilityStatus').toLowerCase() || 'unknown';

      const errors: string[] = [];
      const warnings: string[] = [];
      if (!name) errors.push('Missing pet name');
      if (!validSpecies.has(species)) errors.push(`Invalid species "${species || 'empty'}"`);
      if (!breed) warnings.push('Missing breed (will default to Mixed breed)');
      if (!validAges.has(ageGroup)) errors.push(`Invalid ageGroup "${ageGroup || 'empty'}"`);
      if (!validSizes.has(size)) errors.push(`Invalid size "${size || 'empty'}"`);
      if (!validSex.has(sex)) errors.push(`Invalid sex "${sex}"`);
      if (!city || !state || !postalCode) errors.push('City, state, and postalCode required');
      if (!validStatus.has(availabilityStatus)) errors.push(`Invalid status "${availabilityStatus}"`);

      const key = `${name.toLowerCase()}|${species}`;
      const isLikelyDuplicate = Boolean(name && (existingKeys.has(key) || seen.has(key)));
      if (isLikelyDuplicate) warnings.push('Likely duplicate of an existing or earlier row');
      if (name && species) seen.add(key);

      return {
        rowNumber: i + 2,
        name,
        species,
        breed: breed || 'Mixed breed',
        ageGroup,
        size,
        sex,
        city,
        state,
        postalCode,
        availabilityStatus,
        errors,
        warnings,
        isLikelyDuplicate,
      };
    });

    res.json({
      totalRows: rows.length,
      validCount: rows.filter((r) => r.errors.length === 0).length,
      errorCount: rows.filter((r) => r.errors.length > 0).length,
      duplicateCount: rows.filter((r) => r.isLikelyDuplicate).length,
      rows,
    });
  });

  app.post('/api/pets/export-csv', rateLimit('export', 30, 60_000), (req, res) => {
    const parsed = exportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid export payload.' });
      return;
    }

    const headers = [
      'name',
      'species',
      'breed',
      'ageGroup',
      'size',
      'sex',
      'city',
      'state',
      'postalCode',
      'availabilityStatus',
      'publicationState',
      'lastConfirmedAt',
    ];
    const lines = [headers.join(',')];
    for (const pet of parsed.data.pets) {
      lines.push(
        headers
          .map((h) => sanitizeCsvCell((pet as Record<string, string>)[h]))
          .join(',')
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="pawpath-listings.csv"');
    res.send(lines.join('\n'));
  });

  return app;
}
