import { handleError } from '@datenknoten/kit/http';
import { parseWith } from '@datenknoten/kit/schema';
import { ErrorResponseSchema } from '@freundebuch/shared/index.js';
import { type Context, Hono } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { Pool } from 'pg';
import pino from 'pino';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../src/config.js';
import type { Auth } from '../../src/lib/auth.js';
import { createAuthMiddleware } from '../../src/middleware/auth.js';
import { createRateLimitMiddleware } from '../../src/middleware/rate-limit.js';
import { createAuthRoutes } from '../../src/routes/auth.js';
import type { FriendsService } from '../../src/services/friends/friends.service.js';
import { UsersService } from '../../src/services/users.service.js';
import type { AppContext } from '../../src/types/context.js';
import { TEST_ENV } from '../helpers/test-env.js';

const mockGetSession = vi.fn<Auth['api']['getSession']>();
const mockHandler = vi.fn<Auth['handler']>();

const FAKE_AUTH: Auth = {
  handler: mockHandler,
  api: {
    getSession: mockGetSession,
    listPasskeys: vi.fn<Auth['api']['listPasskeys']>(),
    getJwks: vi.fn<Auth['api']['getJwks']>(),
  },
};

const mockQuery = vi.fn();
// The routes under test only reach the database through pool.query.
const FAKE_DB = { query: mockQuery } as unknown as Pool;

function renderError(err: Error, c: Context<AppContext>) {
  const { status, body } = handleError(err, pino({ level: 'silent' }));
  // handleError only answers with statuses that carry a body.
  return c.json(body, status as ContentfulStatusCode);
}

function buildApp(options: { allowSignup: boolean }) {
  const app = new Hono<AppContext>();
  const logger = pino({ level: 'silent' });
  const resetCache = vi.fn();

  app.use('*', async (c, next) => {
    c.set('logger', logger);
    await next();
  });

  app.route(
    '/api/auth',
    createAuthRoutes({
      auth: FAKE_AUTH,
      usersService: new UsersService({
        db: FAKE_DB,
        logger,
        // The auth routes under test never create a self-profile.
        friendsService: {} as FriendsService,
        allowSignup: options.allowSignup,
      }),
      readinessService: { resetCache },
      authMiddleware: createAuthMiddleware({ auth: FAKE_AUTH }),
      passkeyListRateLimitMiddleware: createRateLimitMiddleware({
        config: loadConfig({ ...TEST_ENV }),
        limiter: 'passkeyList',
      }),
    }),
  );

  app.onError(renderError);
  return { app, resetCache };
}

// These tests validate the auth route structure, the custom endpoints (/me,
// /preferences) and the sign-up gate in front of Better Auth. The Better Auth
// endpoints themselves (sign-up, sign-in, sign-out, etc.) are tested via
// integration tests that run against a real database.

describe('auth routes', () => {
  let app: Hono<AppContext>;

  beforeAll(() => {
    app = buildApp({ allowSignup: true }).app;
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('GET /api/auth/me', () => {
    it('answers 401 without a session', async () => {
      mockGetSession.mockResolvedValue(null);

      const res = await app.request('/api/auth/me');

      expect(res.status).toBe(401);
      const data = parseWith(ErrorResponseSchema, await res.json());
      expect(data.error).toBe('Unauthorized');
    });
  });

  describe('PATCH /api/auth/preferences', () => {
    it('answers 401 without a session', async () => {
      mockGetSession.mockResolvedValue(null);

      const res = await app.request('/api/auth/preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme: 'dark' }),
      });

      expect(res.status).toBe(401);
      const data = parseWith(ErrorResponseSchema, await res.json());
      expect(data.error).toBe('Unauthorized');
    });
  });

  describe('POST /api/auth/sign-in/email', () => {
    it('hands non-custom paths to the Better Auth handler', async () => {
      const mockResponse = new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
      mockHandler.mockResolvedValue(mockResponse);

      const res = await app.request('/api/auth/sign-in/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'test@example.com', password: 'password123' }),
      });

      expect(mockHandler).toHaveBeenCalled();
      expect(res.status).toBe(200);
    });
  });

  describe('POST /api/auth/sign-up/email with ALLOW_SIGNUP=false', () => {
    const SIGN_UP_REQUEST = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'a@example.com', password: 'password123', name: 'A' }),
    };

    it('answers 403 without calling Better Auth when an account exists', async () => {
      mockQuery.mockResolvedValue({ rows: [{ has_any_user: true }] });
      const { app: closedApp, resetCache } = buildApp({ allowSignup: false });

      const res = await closedApp.request('/api/auth/sign-up/email', SIGN_UP_REQUEST);

      expect(res.status).toBe(403);
      expect(parseWith(ErrorResponseSchema, await res.json()).code).toBe('SIGNUP_DISABLED');
      expect(mockHandler).not.toHaveBeenCalled();
      expect(resetCache).not.toHaveBeenCalled();
    });

    it('registers the first account and drops the readiness cache', async () => {
      mockQuery.mockResolvedValue({ rows: [{ has_any_user: false }] });
      mockHandler.mockResolvedValue(new Response('{}', { status: 200 }));
      const { app: emptyApp, resetCache } = buildApp({ allowSignup: false });

      const res = await emptyApp.request('/api/auth/sign-up/email', SIGN_UP_REQUEST);

      expect(res.status).toBe(200);
      expect(mockHandler).toHaveBeenCalledOnce();
      expect(resetCache).toHaveBeenCalledOnce();
    });
  });
});
