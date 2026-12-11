import { parseWith } from '@datenknoten/kit/schema';
import { UserResponseSchema } from '@freundebuch/shared';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Config } from '../../src/config.js';

import {
  type AuthTestContext,
  completeTestUserOnboarding,
  createAppWithConfig,
  setupAuthTests,
  teardownAuthTests,
} from './auth.helpers.js';
import {
  authHeaders,
  createAuthenticatedUser,
  createTestFriend,
  sendAs,
} from './friends.helpers.js';
import { SUITE_HOOK_TIMEOUT_MS } from './timeouts.js';

/**
 * Integration coverage for the smaller route groups (TEST-3): photo serving,
 * the unauthenticated Sentry tunnel (SSRF + validation), and the
 * users/onboarding flow.
 */
describe('Misc routes', () => {
  let context: AuthTestContext;
  // Onboarded user for the upload tests (uploads are behind the onboarding gate).
  let user: { externalId: string; email: string; sessionCookies: string };

  beforeAll(async () => {
    context = await setupAuthTests();
    user = await createAuthenticatedUser(context.pool, 'misc@example.com', 'Password123!');
    await completeTestUserOnboarding(context.pool, user.externalId);
  }, SUITE_HOOK_TIMEOUT_MS);

  afterAll(async () => {
    await teardownAuthTests(context);
  }, SUITE_HOOK_TIMEOUT_MS);

  function asUser(method: string, path: string, body?: unknown) {
    return sendAs(context.app, user.sessionCookies, method, path, body);
  }

  describe('uploads', () => {
    it('rejects a non-UUID friend id with 400', async () => {
      const res = await asUser('GET', '/api/uploads/friends/not-a-uuid/photo.jpg');
      expect(res.status).toBe(400);
    });

    it('rejects a path-traversal filename', async () => {
      const friendId = await createTestFriend(context.pool, user.externalId, 'Photo Friend');
      const res = await context.app.fetch(
        new Request(
          `http://localhost/api/uploads/friends/${friendId}/${encodeURIComponent('../../etc/passwd')}`,
          { headers: authHeaders(user.sessionCookies) },
        ),
      );
      expect([400, 404]).toContain(res.status);
    });

    it('returns 404 for an owned friend with no photo on disk', async () => {
      const friendId = await createTestFriend(context.pool, user.externalId, 'No Photo');
      const res = await asUser('GET', `/api/uploads/friends/${friendId}/photo.jpg`);
      expect(res.status).toBe(404);
    });
  });

  describe('sentry tunnel', () => {
    const TUNNEL_DSN = 'https://publickey@o1.ingest.sentry.io/42';

    function envelopeFor(dsn: string) {
      return `${JSON.stringify({ dsn })}\n{}\n`;
    }

    async function tunnel(
      body: string,
      overrides: Partial<Config> = { SENTRY_TUNNEL_DSN: TUNNEL_DSN },
    ) {
      const app = await createAppWithConfig(context, overrides);
      return app.fetch(new Request('http://localhost/api/sentry-tunnel', { method: 'POST', body }));
    }

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('answers 404 when no tunnel DSN is configured', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch');

      const res = await tunnel(envelopeFor(TUNNEL_DSN), {});

      expect(res.status).toBe(404);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('refuses to boot with a tunnel DSN outside the Sentry ingest hosts', async () => {
      await expect(
        createAppWithConfig(context, {
          SENTRY_TUNNEL_DSN: 'https://publickey@sentry.example.com/42',
        }),
      ).rejects.toThrow('SENTRY_TUNNEL_DSN must be a Sentry ingest DSN');
    });

    it('rejects an unparseable envelope header', async () => {
      const res = await tunnel('not-json\n{}\n');
      expect(res.status).toBe(400);
    });

    it('rejects a non-Sentry ingest host (SSRF guard)', async () => {
      const res = await tunnel(envelopeFor('https://abc@evil.example.com/1'));
      expect(res.status).toBe(400);
    });

    it('rejects another Sentry project', async () => {
      const fetchSpy = vi.spyOn(globalThis, 'fetch');

      const res = await tunnel(envelopeFor('https://publickey@o1.ingest.sentry.io/7'));

      expect(res.status).toBe(400);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('forwards an envelope for the configured project', async () => {
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValue(new Response('{}', { status: 200 }));

      const res = await tunnel(envelopeFor(TUNNEL_DSN));

      expect(res.status).toBe(200);
      expect(fetchSpy).toHaveBeenCalledWith(
        'https://o1.ingest.sentry.io/api/42/envelope/',
        expect.objectContaining({ method: 'POST', redirect: 'manual' }),
      );
    });
  });

  describe('users / onboarding', () => {
    it('reports onboarding status and completes onboarding via self-profile', async () => {
      // A fresh, un-onboarded user drives the full onboarding flow.
      const fresh = await createAuthenticatedUser(
        context.pool,
        'onboard@example.com',
        'Password123!',
      );
      const meHeaders = authHeaders(fresh.sessionCookies);

      const me = await context.app.fetch(
        new Request('http://localhost/api/users/me', { headers: meHeaders }),
      );
      expect(me.status).toBe(200);
      expect(parseWith(UserResponseSchema, await me.json()).hasCompletedOnboarding).toBe(false);

      const created = await context.app.fetch(
        new Request('http://localhost/api/users/me/self-profile', {
          method: 'POST',
          headers: meHeaders,
          body: JSON.stringify({ display_name: 'Onboard User' }),
        }),
      );
      expect(created.status).toBe(201);

      const after = await context.app.fetch(
        new Request('http://localhost/api/users/me', { headers: meHeaders }),
      );
      expect(parseWith(UserResponseSchema, await after.json()).hasCompletedOnboarding).toBe(true);
    });

    it('blocks an onboarding-gated route until the self-profile exists', async () => {
      // A separate user that never onboards must be refused by the gate.
      const gated = await createAuthenticatedUser(
        context.pool,
        'gated@example.com',
        'Password123!',
      );
      const res = await context.app.fetch(
        new Request('http://localhost/api/friends', { headers: authHeaders(gated.sessionCookies) }),
      );
      expect(res.status).toBe(403);
    });
  });
});
