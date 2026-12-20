import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

const MAX_TOKEN_LENGTH = 16_384;
const DEFAULT_CACHE_TTL_SECONDS = 300;
const MIN_CACHE_TTL_SECONDS = 60;
const MAX_CACHE_TTL_SECONDS = 86_400;
const DEFAULT_REFETCH_COOLDOWN_MS = 30_000;
const CLOCK_SKEW_SECONDS = 60;
const BASE64URL_RE = /^[A-Za-z0-9_-]+$/;

export interface JwkKey extends crypto.JsonWebKey {
  kid?: string;
  alg?: string;
  use?: string;
}

export interface JwksFetchResult {
  keys: JwkKey[];
  cacheControl?: string | null;
}

export type JwksFetcher = () => Promise<JwksFetchResult>;

export interface VerifiedFirebaseToken {
  uid: string;
  email?: string;
  emailVerified: boolean;
  claims: Record<string, unknown>;
}

export type IdTokenVerifier = (idToken: string) => Promise<VerifiedFirebaseToken>;

export interface FirebaseVerifierOptions {
  projectId?: string | (() => string);
  fetchJwks?: JwksFetcher;
  now?: () => number;
  minRefetchCooldownMs?: number;
}

export class AuthVerificationError extends Error {
  readonly statusCode: 401 | 503;

  constructor(message: string, statusCode: 401 | 503 = 401) {
    super(message);
    this.name = 'AuthVerificationError';
    this.statusCode = statusCode;
  }
}

export function extractBearerToken(authorizationHeader: string | undefined): string | null {
  if (!authorizationHeader) return null;
  const match = authorizationHeader.trim().match(/^Bearer\s+(\S+)$/i);
  if (!match) return null;
  return match[1] || null;
}

function decodeBase64UrlJson(segment: string): Record<string, unknown> {
  if (!segment || !BASE64URL_RE.test(segment)) {
    throw new AuthVerificationError('Malformed authentication token.', 401);
  }
  try {
    const parsed: unknown = JSON.parse(Buffer.from(segment, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new AuthVerificationError('Malformed authentication token.', 401);
    }
    return parsed as Record<string, unknown>;
  } catch (err) {
    if (err instanceof AuthVerificationError) throw err;
    throw new AuthVerificationError('Malformed authentication token.', 401);
  }
}

function parseMaxAgeSeconds(cacheControl: string | null | undefined): number {
  if (!cacheControl) return DEFAULT_CACHE_TTL_SECONDS;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return DEFAULT_CACHE_TTL_SECONDS;
  const parsed = Number.parseInt(match[1], 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return MIN_CACHE_TTL_SECONDS;
  return Math.min(Math.max(parsed, MIN_CACHE_TTL_SECONDS), MAX_CACHE_TTL_SECONDS);
}

async function fetchGoogleFirebaseJwks(): Promise<JwksFetchResult> {
  const res = await fetch(FIREBASE_JWKS_URL, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new AuthVerificationError(
      'Unable to fetch Firebase public signing keys right now.',
      503
    );
  }
  const body = (await res.json()) as { keys?: unknown };
  if (!body || !Array.isArray(body.keys)) {
    throw new AuthVerificationError('Received invalid Firebase JWKS payload.', 503);
  }
  return {
    keys: body.keys as JwkKey[],
    cacheControl: res.headers.get('cache-control'),
  };
}

function findMatchingKey(keys: JwkKey[], kid: string): JwkKey | undefined {
  return keys.find(
    (key) =>
      key.kid === kid &&
      key.kty === 'RSA' &&
      (!key.alg || key.alg === 'RS256') &&
      (!key.use || key.use === 'sig') &&
      typeof key.n === 'string' &&
      typeof key.e === 'string'
  );
}

export function createFirebaseIdTokenVerifier(
  options: FirebaseVerifierOptions = {}
): IdTokenVerifier {
  const projectIdOption = options.projectId;
  const resolveProjectId =
    typeof projectIdOption === 'function'
      ? projectIdOption
      : () => (projectIdOption ?? process.env.FIREBASE_PROJECT_ID ?? '').trim();
  const fetchJwks = options.fetchJwks ?? fetchGoogleFirebaseJwks;
  const now = options.now ?? (() => Date.now());
  const minRefetchCooldownMs = options.minRefetchCooldownMs ?? DEFAULT_REFETCH_COOLDOWN_MS;

  let cachedKeys: JwkKey[] = [];
  let cacheExpiresAtMs = 0;
  let lastFetchedAtMs = Number.NEGATIVE_INFINITY;

  const loadKeys = async (forceRefresh: boolean): Promise<JwkKey[]> => {
    const currentMs = now();
    if (!forceRefresh && cachedKeys.length > 0 && currentMs < cacheExpiresAtMs) {
      return cachedKeys;
    }
    if (forceRefresh && cachedKeys.length > 0 && currentMs - lastFetchedAtMs < minRefetchCooldownMs) {
      return cachedKeys;
    }

    let result: JwksFetchResult;
    try {
      result = await fetchJwks();
    } catch (err) {
      if (err instanceof AuthVerificationError) throw err;
      throw new AuthVerificationError(
        'Unable to reach Firebase authentication key service.',
        503
      );
    }

    cachedKeys = result.keys;
    lastFetchedAtMs = currentMs;
    cacheExpiresAtMs = currentMs + parseMaxAgeSeconds(result.cacheControl) * 1000;
    return cachedKeys;
  };

  return async (idToken: string): Promise<VerifiedFirebaseToken> => {
    const projectId = resolveProjectId().trim();
    if (!projectId) {
      throw new AuthVerificationError(
        'FIREBASE_PROJECT_ID is not configured on the server.',
        503
      );
    }

    if (!idToken || idToken.length > MAX_TOKEN_LENGTH) {
      throw new AuthVerificationError('Invalid authentication token.', 401);
    }

    const parts = idToken.split('.');
    if (parts.length !== 3) {
      throw new AuthVerificationError('Malformed authentication token.', 401);
    }

    const [headerB64, payloadB64, signatureB64] = parts;
    const header = decodeBase64UrlJson(headerB64);
    const payload = decodeBase64UrlJson(payloadB64);

    if (header.alg !== 'RS256') {
      throw new AuthVerificationError('Unsupported authentication token algorithm.', 401);
    }
    if (header.typ !== undefined && header.typ !== 'JWT') {
      throw new AuthVerificationError('Invalid authentication token type.', 401);
    }
    if (typeof header.kid !== 'string' || header.kid.trim().length === 0) {
      throw new AuthVerificationError('Authentication token is missing a key ID.', 401);
    }
    if (!signatureB64 || !BASE64URL_RE.test(signatureB64)) {
      throw new AuthVerificationError('Malformed authentication token signature.', 401);
    }

    const signature = Buffer.from(signatureB64, 'base64url');
    if (signature.length === 0) {
      throw new AuthVerificationError('Malformed authentication token signature.', 401);
    }

    let keys = await loadKeys(false);
    let matchingKey = findMatchingKey(keys, header.kid);
    if (!matchingKey) {
      keys = await loadKeys(true);
      matchingKey = findMatchingKey(keys, header.kid);
    }
    if (!matchingKey) {
      throw new AuthVerificationError('Unknown authentication token signing key.', 401);
    }

    let publicKey: crypto.KeyObject;
    try {
      publicKey = crypto.createPublicKey({ key: matchingKey, format: 'jwk' });
    } catch {
      throw new AuthVerificationError('Invalid Firebase signing key.', 503);
    }

    const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
    const signatureValid = crypto.verify('RSA-SHA256', signingInput, publicKey, signature);
    if (!signatureValid) {
      throw new AuthVerificationError('Invalid authentication token signature.', 401);
    }

    const nowSec = Math.floor(now() / 1000);
    const expectedIssuer = `https://securetoken.google.com/${projectId}`;

    if (payload.aud !== projectId) {
      throw new AuthVerificationError('Authentication token audience mismatch.', 401);
    }
    if (payload.iss !== expectedIssuer) {
      throw new AuthVerificationError('Authentication token issuer mismatch.', 401);
    }
    if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
      throw new AuthVerificationError('Authentication token is missing a valid subject.', 401);
    }
    if (typeof payload.exp !== 'number' || !Number.isFinite(payload.exp) || nowSec >= payload.exp) {
      throw new AuthVerificationError('Authentication token has expired.', 401);
    }
    if (
      typeof payload.iat !== 'number' ||
      !Number.isFinite(payload.iat) ||
      payload.iat > nowSec + CLOCK_SKEW_SECONDS
    ) {
      throw new AuthVerificationError('Authentication token issued-at claim is invalid.', 401);
    }
    if (
      payload.auth_time !== undefined &&
      (typeof payload.auth_time !== 'number' ||
        !Number.isFinite(payload.auth_time) ||
        payload.auth_time > nowSec + CLOCK_SKEW_SECONDS)
    ) {
      throw new AuthVerificationError('Authentication token auth_time claim is invalid.', 401);
    }

    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : undefined,
      emailVerified: payload.email_verified === true,
      claims: payload,
    };
  };
}

export function requireVerifiedFirebaseAuth(verifyIdToken: IdTokenVerifier) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const token = extractBearerToken(req.header('Authorization'));
    if (!token) {
      res.status(401).json({
        sent: false,
        error: 'Authentication required. Provide a valid Authorization: Bearer token.',
      });
      return;
    }

    let verified: VerifiedFirebaseToken;
    try {
      verified = await verifyIdToken(token);
    } catch (err) {
      if (err instanceof AuthVerificationError) {
        res.status(err.statusCode).json({ sent: false, error: err.message });
        return;
      }
      res.status(401).json({
        sent: false,
        error: 'Invalid or expired authentication token.',
      });
      return;
    }

    if (verified.emailVerified !== true) {
      res.status(403).json({
        sent: false,
        error: 'Please verify your email address before sending email alerts.',
      });
      return;
    }

    res.locals.authUser = verified;
    next();
  };
}
