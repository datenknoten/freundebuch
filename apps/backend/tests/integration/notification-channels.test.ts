import { parseWith } from '@datenknoten/kit/schema';
import { NotificationChannelResponseSchema } from '@freundebuch/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getEnabledChannelsDueAt } from '../../src/models/queries/notification-channels.queries.js';
import { credentialContext } from '../../src/utils/credential-context.js';
import { createCredentialKeyring } from '../../src/utils/credential-keyring.js';
import { decrypt } from '../../src/utils/decrypt.js';
import { encryptLegacyNotificationCredentials } from '../../src/utils/encrypt-legacy-notification-credentials.js';

import {
  type AuthTestContext,
  completeTestUserOnboarding,
  setupAuthTests,
  teardownAuthTests,
  truncateUserData,
} from './auth.helpers.js';
import { createAuthenticatedUser, sendAs } from './friends.helpers.js';
import { SUITE_HOOK_TIMEOUT_MS } from './timeouts.js';

const DISCORD_WEBHOOK = 'https://discord.com/api/webhooks/123456789/abcdefghijklmnopqrstuvwxyz';

/**
 * Notification channels integration suite (TEST-3). Covers CRUD, toggle and
 * the masked-credential behaviour. The test-send endpoint dispatches to a real
 * external service, so it is only exercised against a missing channel (404),
 * which short-circuits before any network call.
 */
describe('/api/notification-channels', () => {
  let context: AuthTestContext;
  let user: { externalId: string; email: string; sessionCookies: string };

  beforeAll(async () => {
    context = await setupAuthTests();
  }, SUITE_HOOK_TIMEOUT_MS);

  beforeEach(async () => {
    // Wipe every user-owned row and rebuild the fixture user, so no test
    // inherits channels (or a session) from its predecessors.
    await truncateUserData(context.pool);
    user = await createAuthenticatedUser(context.pool, 'notif@example.com', 'Password123!');
    await completeTestUserOnboarding(context.pool, user.externalId);
  });

  afterAll(async () => {
    await teardownAuthTests(context);
  }, SUITE_HOOK_TIMEOUT_MS);

  function req(method: string, path: string, body?: unknown) {
    return sendAs(context.app, user.sessionCookies, method, path, body);
  }

  async function createDiscordChannel() {
    const res = await req('POST', '/api/notification-channels', {
      platform: 'discord',
      isEnabled: true,
      lookaheadDays: 7,
      notifyTime: '09:00',
      credentials: { webhookUrl: DISCORD_WEBHOOK },
    });
    expect(res.status).toBe(201);
    return parseWith(NotificationChannelResponseSchema, await res.json()).externalId;
  }

  describe('channel lifecycle', () => {
    it('creates, lists, gets, updates and deletes a channel', async () => {
      const id = await createDiscordChannel();

      const list = await req('GET', '/api/notification-channels');
      expect(list.status).toBe(200);
      expect(parseWith(NotificationChannelResponseSchema.array(), await list.json())).toHaveLength(
        1,
      );

      const got = await req('GET', `/api/notification-channels/${id}`);
      expect(got.status).toBe(200);
      const body = parseWith(NotificationChannelResponseSchema, await got.json());
      expect(body.platform).toBe('discord');
      // The webhook secret must be masked in responses, not echoed in full.
      expect(body.credentials).not.toHaveProperty('webhookUrl', DISCORD_WEBHOOK);

      const updated = await req('PUT', `/api/notification-channels/${id}`, { lookaheadDays: 14 });
      expect(updated.status).toBe(200);
      expect(parseWith(NotificationChannelResponseSchema, await updated.json()).lookaheadDays).toBe(
        14,
      );

      const deleted = await req('DELETE', `/api/notification-channels/${id}`);
      expect(deleted.status).toBe(200);
      expect((await req('GET', `/api/notification-channels/${id}`)).status).toBe(404);
    });

    it('toggles enabled state', async () => {
      const id = await createDiscordChannel();
      const res = await req('PATCH', `/api/notification-channels/${id}/toggle`, {
        isEnabled: false,
      });
      expect(res.status).toBe(200);
      expect(parseWith(NotificationChannelResponseSchema, await res.json()).isEnabled).toBe(false);
    });
  });

  describe('input validation', () => {
    it('rejects an invalid notify time', async () => {
      const res = await req('POST', '/api/notification-channels', {
        platform: 'discord',
        isEnabled: true,
        lookaheadDays: 7,
        notifyTime: '99:99',
        credentials: { webhookUrl: DISCORD_WEBHOOK },
      });
      expect(res.status).toBe(400);
    });

    it('returns 404 when test-sending a missing channel', async () => {
      const res = await req(
        'POST',
        '/api/notification-channels/00000000-0000-0000-0000-000000000000/test',
      );
      expect(res.status).toBe(404);
    });

    /**
     * `sendMatrixMessage` rejects any protocol other than https as part of its
     * SSRF guard, and nothing validates the URL when the channel is created. An
     * `http://` homeserver therefore used to be accepted and stored, and the
     * failure only surfaced later - once a day, inside the digest scheduler.
     */
    it('rejects an http matrix homeserver at creation', async () => {
      const res = await req('POST', '/api/notification-channels', {
        platform: 'matrix',
        isEnabled: true,
        lookaheadDays: 7,
        notifyTime: '09:00',
        credentials: {
          homeserver: 'http://matrix.example.com',
          accessToken: 'syt_token',
          roomId: '!room:example.com',
        },
      });
      expect(res.status).toBe(400);
    });

    it('accepts an https matrix homeserver', async () => {
      const res = await req('POST', '/api/notification-channels', {
        platform: 'matrix',
        isEnabled: true,
        lookaheadDays: 7,
        notifyTime: '09:00',
        credentials: {
          homeserver: 'https://matrix.example.com',
          accessToken: 'syt_token',
          roomId: '!room:example.com',
        },
      });
      expect(res.status).toBe(201);
    });
  });

  describe('due channels', () => {
    const LONG_AGO = '2026-06-01T12:00:00Z';

    // Every channel sends at 23:59 UTC, and today is 2026-06-10.
    it.each([
      {
        name: 'sends at the notify time',
        lastNotified: '2026-06-09',
        updatedAt: LONG_AGO,
        now: '23:59',
        isDue: true,
      },
      {
        name: 'waits for the notify time after a digest yesterday',
        lastNotified: '2026-06-09',
        updatedAt: LONG_AGO,
        now: '00:01',
        isDue: false,
      },
      {
        name: 'sends only once per day',
        lastNotified: '2026-06-10',
        updatedAt: LONG_AGO,
        now: '23:59',
        isDue: false,
      },
      {
        name: 'catches up a digest that an outage across midnight skipped',
        lastNotified: '2026-06-08',
        updatedAt: LONG_AGO,
        now: '00:01',
        isDue: true,
      },
      {
        name: 'catches up when the last change was just before the missed send time',
        lastNotified: '2026-06-08',
        updatedAt: '2026-06-09T23:58:00Z',
        now: '00:01',
        isDue: true,
      },
      {
        name: 'does not send at once after a change past the missed send time',
        lastNotified: '2026-06-01',
        updatedAt: '2026-06-10T00:00:00Z',
        now: '00:01',
        isDue: false,
      },
      {
        name: 'waits for the notify time when it never sent a digest',
        lastNotified: null,
        updatedAt: LONG_AGO,
        now: '00:01',
        isDue: false,
      },
      {
        name: 'never sends for a disabled channel',
        lastNotified: '2026-06-08',
        updatedAt: LONG_AGO,
        now: '23:59',
        isEnabled: false,
        isDue: false,
      },
    ])('$name', async ({ lastNotified, updatedAt, now, isEnabled = true, isDue }) => {
      // Raw SQL: a trigger overwrites updated_at on every UPDATE.
      await context.pool.query(
        `INSERT INTO system.notification_channels
           (user_id, platform, is_enabled, discord_webhook_url, notify_time, last_notified_date, updated_at)
         SELECT id, 'discord', $2, $3, '23:59', $4, $5 FROM auth.users WHERE external_id = $1`,
        [user.externalId, isEnabled, DISCORD_WEBHOOK, lastNotified, updatedAt],
      );

      const due = await getEnabledChannelsDueAt.run(
        { notifyTime: now, today: '2026-06-10' },
        context.pool,
      );

      expect(due).toHaveLength(isDue === true ? 1 : 0);
    });
  });

  describe('boot backfill', () => {
    it('re-wraps v2 credentials under CREDENTIALS_ENCRYPTION_KEY', async () => {
      // The suite app runs without a dedicated key, so it writes enc:v2.
      await createDiscordChannel();
      const keyring = createCredentialKeyring({
        ...context.config,
        CREDENTIALS_ENCRYPTION_KEY: 'credential-key-a-0123456789abcdef0123456789abcdef',
      });

      const rewritten = await encryptLegacyNotificationCredentials(
        context.pool,
        context.logger,
        keyring,
      );

      expect(rewritten).toBe(1);
      const { rows } = await context.pool.query<{ discord_webhook_url: string }>(
        'SELECT discord_webhook_url FROM system.notification_channels',
      );
      const stored = rows[0]?.discord_webhook_url ?? '';
      expect(stored.startsWith(`enc:v3:${keyring.primary?.id}:`)).toBe(true);
      expect(
        decrypt(stored, credentialContext(user.externalId, 'discord_webhook_url'), keyring),
      ).toBe(DISCORD_WEBHOOK);
      // Idempotent: nothing left to re-wrap.
      expect(
        await encryptLegacyNotificationCredentials(context.pool, context.logger, keyring),
      ).toBe(0);
    });
  });
});
