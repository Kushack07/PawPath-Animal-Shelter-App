import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { createApiApp } from './app';
import {
  AuthVerificationError,
  createFirebaseIdTokenVerifier,
  extractBearerToken,
  type IdTokenVerifier,
  type JwkKey,
} from './auth';

const TEST_PROJECT_ID = 'pawpath-test-project';
const FIXED_NOW_MS = Date.parse('2026-12-20T10:00:00Z');
const FIXED_NOW_SEC = Math.floor(FIXED_NOW_MS / 1000);

const primaryKeyPair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const rotatedKeyPair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });

const primaryJwk: JwkKey = {
  ...primaryKeyPair.publicKey.export({ format: 'jwk' }),
  kid: 'kid-primary',
  alg: 'RS256',
  use: 'sig',
};

const rotatedJwk: JwkKey = {
  ...rotatedKeyPair.publicKey.export({ format: 'jwk' }),
  kid: 'kid-rotated',
  alg: 'RS256',
  use: 'sig',
};

function signJwt(
  header: Record<string, unknown>,
  payload: Record<string, unknown>,
  privateKey: crypto.KeyObject = primaryKeyPair.privateKey
): string {
  const headerB64 = Buffer.from(JSON.stringify(header)).toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signingInput = `${headerB64}.${payloadB64}`;
  const signature = crypto.sign('RSA-SHA256', Buffer.from(signingInput, 'utf8'), privateKey);
  return `${signingInput}.${signature.toString('base64url')}`;
}

function makeValidPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    aud: TEST_PROJECT_ID,
    iss: `https://securetoken.google.com/${TEST_PROJECT_ID}`,
    sub: 'uid-adopter-123',
    email: 'adopter@example.com',
    email_verified: true,
    iat: FIXED_NOW_SEC - 30,
    auth_time: FIXED_NOW_SEC - 60,
    exp: FIXED_NOW_SEC + 3600,
    ...overrides,
  };
}

async function withTestServer(
  verifyIdToken: IdTokenVerifier,
  run: (baseUrl: string) => Promise<void>
): Promise<void> {
  const app = createApiApp({ verifyIdToken });
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  try {
    const addr = server.address() as AddressInfo;
    await run(`http://127.0.0.1:${addr.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
}

test('extractBearerToken parses valid Bearer headers and rejects malformed values', () => {
  assert.equal(extractBearerToken('Bearer abc.def.ghi'), 'abc.def.ghi');
  assert.equal(extractBearerToken('bearer   token123  '), 'token123');
  assert.equal(extractBearerToken(undefined), null);
  assert.equal(extractBearerToken(''), null);
  assert.equal(extractBearerToken('Bearer '), null);
  assert.equal(extractBearerToken('Basic abc123'), null);
  assert.equal(extractBearerToken('Bearer two tokens'), null);
  assert.equal(extractBearerToken('raw-token-only'), null);
});

test('createFirebaseIdTokenVerifier verifies a valid RS256 ID token against JWKS', async () => {
  let fetchCount = 0;
  const verifier = createFirebaseIdTokenVerifier({
    projectId: TEST_PROJECT_ID,
    now: () => FIXED_NOW_MS,
    fetchJwks: async () => {
      fetchCount += 1;
      return { keys: [primaryJwk], cacheControl: 'public, max-age=3600' };
    },
  });

  const token = signJwt({ alg: 'RS256', typ: 'JWT', kid: 'kid-primary' }, makeValidPayload());
  const first = await verifier(token);
  const second = await verifier(token);

  assert.equal(fetchCount, 1);
  assert.equal(first.uid, 'uid-adopter-123');
  assert.equal(first.email, 'adopter@example.com');
  assert.equal(first.emailVerified, true);
  assert.equal(second.uid, 'uid-adopter-123');
});

test('createFirebaseIdTokenVerifier rejects invalid signatures, algorithms, and claims', async () => {
  const verifier = createFirebaseIdTokenVerifier({
    projectId: TEST_PROJECT_ID,
    now: () => FIXED_NOW_MS,
    fetchJwks: async () => ({ keys: [primaryJwk], cacheControl: 'public, max-age=3600' }),
  });

  const wrongSignature = signJwt(
    { alg: 'RS256', kid: 'kid-primary' },
    makeValidPayload(),
    rotatedKeyPair.privateKey
  );
  const wrongAlg = signJwt({ alg: 'HS256', kid: 'kid-primary' }, makeValidPayload());
  const expired = signJwt(
    { alg: 'RS256', kid: 'kid-primary' },
    makeValidPayload({ exp: FIXED_NOW_SEC - 1 })
  );
  const futureIat = signJwt(
    { alg: 'RS256', kid: 'kid-primary' },
    makeValidPayload({ iat: FIXED_NOW_SEC + 300 })
  );
  const wrongAud = signJwt(
    { alg: 'RS256', kid: 'kid-primary' },
    makeValidPayload({ aud: 'other-project' })
  );
  const wrongIss = signJwt(
    { alg: 'RS256', kid: 'kid-primary' },
    makeValidPayload({ iss: 'https://securetoken.google.com/other-project' })
  );
  const emptySub = signJwt(
    { alg: 'RS256', kid: 'kid-primary' },
    makeValidPayload({ sub: '' })
  );

  for (const [label, token] of [
    ['wrong signature', wrongSignature],
    ['wrong alg', wrongAlg],
    ['expired', expired],
    ['future iat', futureIat],
    ['wrong aud', wrongAud],
    ['wrong iss', wrongIss],
    ['empty sub', emptySub],
  ] as const) {
    await assert.rejects(
      () => verifier(token),
      (err: unknown) => err instanceof AuthVerificationError && err.statusCode === 401,
      `Expected 401 for ${label}`
    );
  }

  const stringVerified = signJwt(
    { alg: 'RS256', kid: 'kid-primary' },
    makeValidPayload({ email_verified: 'true' })
  );
  const verified = await verifier(stringVerified);
  assert.equal(verified.emailVerified, false);
});

test('createFirebaseIdTokenVerifier refreshes JWKS on rotated kid and fails closed without project ID', async () => {
  let currentNowMs = FIXED_NOW_MS;
  let fetchCount = 0;
  const verifier = createFirebaseIdTokenVerifier({
    projectId: TEST_PROJECT_ID,
    now: () => currentNowMs,
    minRefetchCooldownMs: 30_000,
    fetchJwks: async () => {
      fetchCount += 1;
      return {
        keys: fetchCount === 1 ? [primaryJwk] : [primaryJwk, rotatedJwk],
        cacheControl: 'public, max-age=3600',
      };
    },
  });

  const firstToken = signJwt({ alg: 'RS256', kid: 'kid-primary' }, makeValidPayload());
  await verifier(firstToken);
  assert.equal(fetchCount, 1);

  currentNowMs += 60_000;
  const rotatedToken = signJwt(
    { alg: 'RS256', kid: 'kid-rotated' },
    makeValidPayload(),
    rotatedKeyPair.privateKey
  );
  const result = await verifier(rotatedToken);
  assert.equal(fetchCount, 2);
  assert.equal(result.uid, 'uid-adopter-123');

  const unconfigured = createFirebaseIdTokenVerifier({
    projectId: '',
    fetchJwks: async () => ({ keys: [primaryJwk] }),
  });
  await assert.rejects(
    () => unconfigured(firstToken),
    (err: unknown) => err instanceof AuthVerificationError && err.statusCode === 503
  );

  const jwksOutage = createFirebaseIdTokenVerifier({
    projectId: TEST_PROJECT_ID,
    fetchJwks: async () => {
      throw new Error('network down');
    },
  });
  await assert.rejects(
    () => jwksOutage(firstToken),
    (err: unknown) => err instanceof AuthVerificationError && err.statusCode === 503
  );
});

test('POST /api/alerts/send enforces auth (401), verified email (403), and matching test_alert recipient (403)', async () => {
  const prevProvider = process.env.EMAIL_PROVIDER;
  const prevKey = process.env.EMAIL_API_KEY;
  const prevFrom = process.env.EMAIL_FROM_ADDRESS;
  delete process.env.EMAIL_PROVIDER;
  delete process.env.EMAIL_API_KEY;
  delete process.env.EMAIL_FROM_ADDRESS;

  const mockVerifier: IdTokenVerifier = async (token) => {
    if (token === 'valid-verified') {
      return {
        uid: 'uid-1',
        email: 'adopter@example.com',
        emailVerified: true,
        claims: {},
      };
    }
    if (token === 'valid-unverified') {
      return {
        uid: 'uid-2',
        email: 'adopter@example.com',
        emailVerified: false,
        claims: {},
      };
    }
    throw new AuthVerificationError('Invalid or expired authentication token.', 401);
  };

  const basePayload = {
    toEmail: 'adopter@example.com',
    alertType: 'test_alert',
    subject: 'PawPath test',
    summary: 'Testing alert endpoint authentication.',
    preferences: {
      emailNotificationsEnabled: true,
      searchAlertsEnabled: true,
    },
  };

  try {
    await withTestServer(mockVerifier, async (baseUrl) => {
      const healthRes = await fetch(`${baseUrl}/api/health`);
      assert.equal(healthRes.status, 200);

      const missingHeader = await fetch(`${baseUrl}/api/alerts/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(basePayload),
      });
      assert.equal(missingHeader.status, 401);

      const malformedHeader = await fetch(`${baseUrl}/api/alerts/send`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Basic not-a-bearer-token',
        },
        body: JSON.stringify(basePayload),
      });
      assert.equal(malformedHeader.status, 401);

      const invalidToken = await fetch(`${baseUrl}/api/alerts/send`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer expired-or-bad',
        },
        body: JSON.stringify(basePayload),
      });
      assert.equal(invalidToken.status, 401);

      const unverified = await fetch(`${baseUrl}/api/alerts/send`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer valid-unverified',
        },
        body: JSON.stringify(basePayload),
      });
      assert.equal(unverified.status, 403);

      const mismatchedEmail = await fetch(`${baseUrl}/api/alerts/send`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer valid-verified',
        },
        body: JSON.stringify({ ...basePayload, toEmail: 'someone-else@example.com' }),
      });
      assert.equal(mismatchedEmail.status, 403);

      const skippedByPrefs = await fetch(`${baseUrl}/api/alerts/send`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer valid-verified',
        },
        body: JSON.stringify({
          ...basePayload,
          toEmail: 'Adopter@Example.com',
          preferences: {
            emailNotificationsEnabled: false,
            searchAlertsEnabled: false,
          },
        }),
      });
      assert.equal(skippedByPrefs.status, 200);
      const skippedBody = (await skippedByPrefs.json()) as { skipped?: boolean };
      assert.equal(skippedBody.skipped, true);

      const passedAuth = await fetch(`${baseUrl}/api/alerts/send`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer valid-verified',
        },
        body: JSON.stringify(basePayload),
      });
      assert.equal(passedAuth.status, 503);
      const passedBody = (await passedAuth.json()) as { configured?: boolean };
      assert.equal(passedBody.configured, false);
    });
  } finally {
    if (prevProvider !== undefined) process.env.EMAIL_PROVIDER = prevProvider;
    if (prevKey !== undefined) process.env.EMAIL_API_KEY = prevKey;
    if (prevFrom !== undefined) process.env.EMAIL_FROM_ADDRESS = prevFrom;
  }
});
