import { randomUUID } from 'node:crypto';
import { chmod, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseWith } from '@datenknoten/kit/schema';
import { type } from 'arktype';
import { Hono } from 'hono';
import pg from 'pg';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../src/config.js';
import { createHealthRoutes } from '../../src/routes/health.js';
import type { FriendsService } from '../../src/services/friends/friends.service.js';
import { ReadinessService } from '../../src/services/readiness.service.js';
import { UsersService } from '../../src/services/users.service.js';
import type { AppContext } from '../../src/types/context.js';
import { isInternalRequest } from '../../src/utils/is-internal-request.js';
import { TEST_ENV } from '../helpers/test-env.js';
import {
  type AuthTestContext,
  createTestUser,
  ignorePoolError,
  setupAuthTestSuite,
  truncateUserData,
} from './auth.helpers.js';

// Requests through app.fetch carry no peer address, so every case is
// anonymous unless it opts into the internal view.
vi.mock('../../src/utils/is-internal-request.js', () => ({
  isInternalRequest: vi.fn().mockReturnValue(false),
}));

// The repo's own apps/backend/uploads is created by the dev container and
// owned by root, so the check has to run against a directory this process
// controls.
const UPLOAD_DIR = path.join(tmpdir(), `fb-health-uploads-${randomUUID()}`);

/**
 * A health-only app with a fresh readiness cache, over the given main pool and
 * the suite's auth pool and config.
 */
function healthAppWith(context: AuthTestContext, pool: pg.Pool = context.pool) {
  const readinessService = new ReadinessService({
    db: pool,
    authDb: context.authPool,
    logger: context.logger,
    config: context.config,
    signupGate: new UsersService({
      db: pool,
      logger: context.logger,
      // The sign-up gate never touches friends.
      friendsService: {} as FriendsService,
      allowSignup: context.config.ALLOW_SIGNUP,
    }),
  });
  const app = new Hono<AppContext>();
  app.use('*', async (c, next) => {
    c.set('logger', context.logger);
    await next();
  });
  app.route('/health', createHealthRoutes({ readinessService }));
  return { app, readinessService };
}

/**
 * Root bypasses the DAC permission bits, so `chmod 0o500` denies it nothing and
 * an unwritable uploads directory cannot be produced at all. CI containers run
 * as root; developers and any non-root runner still execute this case.
 */
const RUNS_AS_ROOT = process.getuid?.() === 0;

/** What an anonymous caller (every request through nginx) gets. */
const PublicReadinessSchema = type({
  status: "'ready' | 'not_ready'",
  signupEnabled: 'boolean',
  demoMode: 'boolean',
  'sentryDsn?': 'string',
});

describe('/health', () => {
  const { getContext } = setupAuthTestSuite({ UPLOAD_DIR });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('GET /health (liveness)', () => {
    it('returns 200 with the status only to anonymous callers', async () => {
      const { app } = getContext();
      const response = await app.fetch(new Request('http://localhost/health'));
      const body = parseWith(type('Record<string, unknown>'), await response.json());

      expect(response.status).toBe(200);
      // No release, uptime or database state for anonymous callers.
      expect(body).toEqual({ status: 'ok' });
    });

    it('adds the release for internal callers', async () => {
      vi.mocked(isInternalRequest).mockReturnValueOnce(true);
      const { app } = healthAppWith(getContext());

      const response = await app.fetch(new Request('http://localhost/health'));
      const body = parseWith(
        type({ status: "'ok'", release: 'string > 0' }),
        await response.json(),
      );

      expect(body.status).toBe('ok');
      expect(body.release.length).toBeGreaterThan(0);
    });

    it('does not touch the database', async () => {
      const { app, pool } = getContext();
      const connect = vi.spyOn(pool, 'connect');

      const response = await app.fetch(new Request('http://localhost/health'));

      expect(response.status).toBe(200);
      expect(connect).not.toHaveBeenCalled();
    });
  });

  describe('GET /health/ready (readiness)', () => {
    const uploadDir = UPLOAD_DIR;

    beforeEach(async () => {
      await mkdir(uploadDir, { recursive: true });
    });

    afterEach(async () => {
      await chmod(uploadDir, 0o700).catch(() => undefined);
      await rm(uploadDir, { recursive: true, force: true });
    });

    it('reports every dependency healthy', async () => {
      // The readiness body is memoised for a few seconds; every case changes the
      // environment it reports on, so it gets an app with a fresh cache.
      const { app, readinessService } = healthAppWith(getContext());
      const response = await app.fetch(new Request('http://localhost/health/ready'));
      const body = parseWith(type('Record<string, unknown>'), await response.json());
      // The details stay internal; the service holds them.
      const readiness = await readinessService.getReadiness();

      // Assert the individual checks first: a failure then names the broken
      // dependency instead of just reporting 503.
      expect(readiness.checks).toEqual({ db: true, authDb: true, uploads: true });
      expect(response.status).toBe(200);
      // No SMTP_HOST in the test environment.
      expect(readiness.emailEnabled).toBe(false);
      // Anonymous callers get the status and the public capabilities only.
      expect(body).toEqual({ status: 'ready', signupEnabled: true, demoMode: false });
    });

    it.each([
      [{ DEMO_MODE: 'true' }, { demoMode: true }],
      [
        { SENTRY_TUNNEL_DSN: 'https://key@o1.ingest.sentry.io/1' },
        { sentryDsn: 'https://key@o1.ingest.sentry.io/1' },
      ],
    ])('reports %o to anonymous callers', async (env, capability) => {
      const context = getContext();
      const config = loadConfig({
        ...TEST_ENV,
        DATABASE_URL: context.config.DATABASE_URL,
        UPLOAD_DIR,
        ...env,
      });
      const { app } = healthAppWith({ ...context, config });

      const response = await app.fetch(new Request('http://localhost/health/ready'));
      const body = parseWith(PublicReadinessSchema, await response.json());

      expect(body).toMatchObject(capability);
    });

    it('reports sign-up closed once an account exists', async () => {
      const context = getContext();
      const config = loadConfig({
        ...TEST_ENV,
        DATABASE_URL: context.config.DATABASE_URL,
        UPLOAD_DIR,
        ALLOW_SIGNUP: 'false',
      });
      await truncateUserData(context.pool);

      const { app: emptyApp } = healthAppWith({ ...context, config });
      const before = await emptyApp.fetch(new Request('http://localhost/health/ready'));
      expect(parseWith(PublicReadinessSchema, await before.json()).signupEnabled).toBe(true);

      await createTestUser(context.pool, 'health-gate@example.com', 'x');
      // The readiness cache is per app.
      const { app: closedApp } = healthAppWith({ ...context, config });
      const after = await closedApp.fetch(new Request('http://localhost/health/ready'));
      expect(parseWith(PublicReadinessSchema, await after.json()).signupEnabled).toBe(false);
    });

    it('reports sign-up closed when the account lookup fails', async () => {
      const context = getContext();
      const config = loadConfig({
        ...TEST_ENV,
        DATABASE_URL: context.config.DATABASE_URL,
        UPLOAD_DIR,
        ALLOW_SIGNUP: 'false',
      });
      const failingPool = new pg.Pool({
        connectionString: 'postgresql://invalid:5432/invalid',
        connectionTimeoutMillis: 1000,
      });
      // Expected while the pool fails to connect.
      failingPool.on('error', ignorePoolError);
      const { app } = healthAppWith({ ...context, config }, failingPool);

      const response = await app.fetch(new Request('http://localhost/health/ready'));
      const body = parseWith(PublicReadinessSchema, await response.json());

      expect(response.status).toBe(503);
      expect(body.signupEnabled).toBe(false);

      // Ending an already-failed pool may reject; that is expected.
      await failingPool.end().catch(ignorePoolError);
    });

    it('reports the dependency checks to internal callers', async () => {
      vi.mocked(isInternalRequest).mockReturnValueOnce(true);
      const { app } = healthAppWith(getContext());

      const response = await app.fetch(new Request('http://localhost/health/ready'));
      const body = parseWith(type('Record<string, unknown>'), await response.json());

      expect(response.status).toBe(200);
      expect(body.checks).toEqual({ db: true, authDb: true, uploads: true });
      expect(body.emailEnabled).toBe(false);
    });

    it('returns 503 when the uploads directory is not writable', {
      skip: RUNS_AS_ROOT,
    }, async () => {
      const { app, readinessService } = healthAppWith(getContext());
      // Read+execute only: the photo service could not create a friend
      // directory here, which is exactly the read-only-mount case.
      await chmod(uploadDir, 0o500);

      const response = await app.fetch(new Request('http://localhost/health/ready'));
      const body = parseWith(PublicReadinessSchema, await response.json());
      const readiness = await readinessService.getReadiness();

      expect(readiness.checks).toEqual({ db: true, authDb: true, uploads: false });
      expect(response.status).toBe(503);
      expect(body.status).toBe('not_ready');
    });

    it('returns 503 and marks the failing check when the main pool is down', async () => {
      // A dedicated app over an unreachable pool: the suite's own pool must
      // stay usable for the remaining tests and for teardown.
      const failingPool = new pg.Pool({
        connectionString: 'postgresql://invalid:5432/invalid',
        connectionTimeoutMillis: 1000,
      });
      // Expected while the pool fails to connect.
      failingPool.on('error', ignorePoolError);
      const { app: failingApp, readinessService } = healthAppWith(getContext(), failingPool);

      const response = await failingApp.fetch(new Request('http://localhost/health/ready'));
      const body = parseWith(PublicReadinessSchema, await response.json());
      const readiness = await readinessService.getReadiness();

      expect(response.status).toBe(503);
      expect(body.status).toBe('not_ready');
      expect(readiness.checks.db).toBe(false);
      // The auth pool is independent and still healthy.
      expect(readiness.checks.authDb).toBe(true);

      // Ending an already-failed pool may reject; that is expected.
      await failingPool.end().catch(ignorePoolError);
    });

    it('keeps liveness green while readiness fails', async () => {
      const failingPool = new pg.Pool({
        connectionString: 'postgresql://invalid:5432/invalid',
        connectionTimeoutMillis: 1000,
      });
      // Expected while the pool fails to connect.
      failingPool.on('error', ignorePoolError);
      const { app: failingApp } = healthAppWith(getContext(), failingPool);

      const response = await failingApp.fetch(new Request('http://localhost/health'));

      expect(response.status).toBe(200);
      // Ending an already-failed pool may reject; that is expected.
      await failingPool.end().catch(ignorePoolError);
    });

    /**
     * /health/ready is public and the frontend fetches it on every page load,
     * so an uncached check would take a client out of both pools per anonymous
     * request and starve sign-in under a burst.
     */
    it('computes the readiness body at most once per TTL', async () => {
      const { pool } = getContext();
      const { app, readinessService } = healthAppWith(getContext());
      const connect = vi.spyOn(pool, 'connect');

      const [first, second] = await Promise.all([
        app.fetch(new Request('http://localhost/health/ready')),
        app.fetch(new Request('http://localhost/health/ready')),
      ]);
      const third = await app.fetch(new Request('http://localhost/health/ready'));

      expect([first.status, second.status, third.status]).toEqual([200, 200, 200]);
      expect(connect).toHaveBeenCalledTimes(1);

      readinessService.resetCache();
      await app.fetch(new Request('http://localhost/health/ready'));
      expect(connect).toHaveBeenCalledTimes(2);
    });
  });
});
