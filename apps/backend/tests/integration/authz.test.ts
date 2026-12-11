import { parseWith } from '@datenknoten/kit/schema';
import {
  CircleResponseSchema,
  CollectiveResponseSchema,
  CollectiveTypeListResponseSchema,
  CollectiveTypeResponseSchema,
  EmailResponseSchema,
  EncounterResponseSchema,
  FriendResponseSchema,
  NotificationChannelResponseSchema,
} from '@freundebuch/shared';
import { afterAll, assert, beforeAll, describe, expect, it } from 'vitest';

import {
  type AuthTestContext,
  completeTestUserOnboarding,
  firstRow,
  setupAuthTests,
  teardownAuthTests,
} from './auth.helpers.js';
import { createAuthenticatedUser, createTestFriend, sendAs } from './friends.helpers.js';
import { SUITE_HOOK_TIMEOUT_MS } from './timeouts.js';

/**
 * Cross-user authorization sweep (TEST-1).
 *
 * This is a multi-tenant personal-data app, so IDOR is the worst plausible
 * bug class. For every resource type, user B must never be able to read or
 * mutate user A's data via its external id: the owner-scoped queries should
 * make those rows invisible (404), not merely hidden from listings.
 */
describe('Cross-user authorization', () => {
  let context: AuthTestContext;
  let userA: { externalId: string; email: string; sessionCookies: string };
  let userB: { externalId: string; email: string; sessionCookies: string };

  beforeAll(async () => {
    context = await setupAuthTests();

    userA = await createAuthenticatedUser(context.pool, 'authz-a@example.com', 'Password123!');
    userB = await createAuthenticatedUser(context.pool, 'authz-b@example.com', 'Password123!');
    await completeTestUserOnboarding(context.pool, userA.externalId);
    await completeTestUserOnboarding(context.pool, userB.externalId);
  }, SUITE_HOOK_TIMEOUT_MS);

  afterAll(async () => {
    await teardownAuthTests(context);
  }, SUITE_HOOK_TIMEOUT_MS);

  function pool() {
    return context.pool;
  }

  /** Issue a request as user B (the attacker) against an id owned by user A. */
  function asB(method: string, path: string, body?: unknown) {
    return sendAs(context.app, userB.sessionCookies, method, path, body);
  }

  function asA(method: string, path: string, body?: unknown) {
    return sendAs(context.app, userA.sessionCookies, method, path, body);
  }

  describe('friends', () => {
    it('hides another user friend from GET/PUT/DELETE', async () => {
      const friendId = await createTestFriend(pool(), userA.externalId, 'A Friend');

      expect((await asB('GET', `/api/friends/${friendId}`)).status).toBe(404);
      expect(
        (await asB('PUT', `/api/friends/${friendId}`, { display_name: 'hacked' })).status,
      ).toBe(404);
      expect((await asB('DELETE', `/api/friends/${friendId}`)).status).toBe(404);

      // The friend must remain untouched and owned by A.
      const owner = await asA('GET', `/api/friends/${friendId}`);
      expect(owner.status).toBe(200);
      expect(parseWith(FriendResponseSchema, await owner.json()).displayName).toBe('A Friend');
    });
  });

  describe('friend sub-resources', () => {
    it('cannot create/update/delete emails on another user friend', async () => {
      const friendId = await createTestFriend(pool(), userA.externalId, 'A Friend');

      // A creates an email.
      const created = await asA('POST', `/api/friends/${friendId}/emails`, {
        email_address: 'a@example.com',
        email_type: 'personal',
      });
      expect(created.status).toBe(201);
      const emailId = parseWith(EmailResponseSchema, await created.json()).id;

      // B cannot touch the parent friend's sub-resources.
      expect(
        (
          await asB('POST', `/api/friends/${friendId}/emails`, {
            email_address: 'b@example.com',
            email_type: 'personal',
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await asB('PUT', `/api/friends/${friendId}/emails/${emailId}`, {
            email_address: 'hacked@example.com',
            email_type: 'personal',
          })
        ).status,
      ).toBe(404);
      expect((await asB('DELETE', `/api/friends/${friendId}/emails/${emailId}`)).status).toBe(404);
    });

    it('answers 404 when listing sub-resources of another user friend', async () => {
      const friendId = await createTestFriend(pool(), userA.externalId, 'A Friend');

      // An empty list would differ from every other sub-resource route.
      expect((await asB('GET', `/api/friends/${friendId}/phones`)).status).toBe(404);
      expect((await asB('GET', `/api/friends/${friendId}/urls`)).status).toBe(404);
      // The owner still gets the (empty) list.
      expect((await asA('GET', `/api/friends/${friendId}/phones`)).status).toBe(200);
    });
  });

  describe('photos', () => {
    it('cannot fetch another user friend photo', async () => {
      const friendId = await createTestFriend(pool(), userA.externalId, 'A Friend');
      // No file exists, but the ownership check must reject B before that matters.
      const res = await asB('GET', `/api/uploads/friends/${friendId}/photo.jpg`);
      expect(res.status).toBe(404);
    });
  });

  describe('circles', () => {
    it('hides another user circle from GET/PUT/DELETE', async () => {
      const created = await asA('POST', '/api/circles', { name: 'A Circle' });
      expect(created.status).toBe(201);
      const circleId = parseWith(CircleResponseSchema, await created.json()).id;

      expect((await asB('GET', `/api/circles/${circleId}`)).status).toBe(404);
      expect((await asB('PUT', `/api/circles/${circleId}`, { name: 'hacked' })).status).toBe(404);
      expect((await asB('DELETE', `/api/circles/${circleId}`)).status).toBe(404);
    });
  });

  describe('encounters', () => {
    it('hides another user encounter from GET/PUT/DELETE', async () => {
      const friendId = await createTestFriend(pool(), userA.externalId, 'A Friend');
      const created = await asA('POST', '/api/encounters', {
        encounter_date: '2026-06-13',
        encounter_type: 'in_person',
        friend_ids: [friendId],
      });
      expect(created.status).toBe(201);
      const encounterId = parseWith(EncounterResponseSchema, await created.json()).id;

      expect((await asB('GET', `/api/encounters/${encounterId}`)).status).toBe(404);
      expect((await asB('PUT', `/api/encounters/${encounterId}`, { title: 'hacked' })).status).toBe(
        404,
      );
      expect((await asB('DELETE', `/api/encounters/${encounterId}`)).status).toBe(404);
    });
  });

  describe('collectives', () => {
    it('hides another user collective from GET/PUT/DELETE', async () => {
      const typesRes = await asA('GET', '/api/collectives/types');
      const [systemType] = parseWith(CollectiveTypeListResponseSchema, await typesRes.json()).types;
      assert.isDefined(systemType, 'the system collective types are seeded by migration');
      const typeId = systemType.id;

      const created = await asA('POST', '/api/collectives', {
        name: 'A Collective',
        collective_type_id: typeId,
      });
      expect(created.status).toBe(201);
      const collectiveId = parseWith(CollectiveResponseSchema, await created.json()).id;

      expect((await asB('GET', `/api/collectives/${collectiveId}`)).status).toBe(404);
      expect(
        (await asB('PUT', `/api/collectives/${collectiveId}`, { name: 'hacked' })).status,
      ).toBe(404);
      expect((await asB('DELETE', `/api/collectives/${collectiveId}`)).status).toBe(404);
    });

    it('answers 404 for sub-resource lists of a foreign or deleted collective', async () => {
      const typesRes = await asA('GET', '/api/collectives/types');
      const [systemType] = parseWith(CollectiveTypeListResponseSchema, await typesRes.json()).types;
      assert.isDefined(systemType, 'the system collective types are seeded by migration');

      const created = await asA('POST', '/api/collectives', {
        name: 'A Listed Collective',
        collective_type_id: systemType.id,
      });
      expect(created.status).toBe(201);
      const collectiveId = parseWith(CollectiveResponseSchema, await created.json()).id;

      expect((await asB('GET', `/api/collectives/${collectiveId}/phones`)).status).toBe(404);
      expect((await asA('GET', `/api/collectives/${collectiveId}/phones`)).status).toBe(200);

      expect((await asA('DELETE', `/api/collectives/${collectiveId}`)).status).toBe(200);
      expect((await asA('GET', `/api/collectives/${collectiveId}/phones`)).status).toBe(404);
    });
  });

  describe('collective types', () => {
    it('hides another user custom type, including its roles and rules', async () => {
      // Custom types have no API to create them yet, so insert one for A.
      const inserted = await pool().query<{ external_id: string }>(
        `INSERT INTO collectives.collective_types (user_id, name, is_system_default)
           SELECT u.id, 'A Private Type', false
           FROM auth.users u WHERE u.external_id = $1::uuid
           RETURNING external_id`,
        [userA.externalId],
      );
      const typeId = firstRow(inserted).external_id;

      await pool().query(
        `INSERT INTO collectives.collective_roles (collective_type_id, role_key, label, sort_order)
           SELECT ct.id, 'secret', 'Secret Role', 1
           FROM collectives.collective_types ct WHERE ct.external_id = $1::uuid`,
        [typeId],
      );

      // A sees the type and its role.
      const owner = await asA('GET', `/api/collectives/types/${typeId}`);
      expect(owner.status).toBe(200);
      const ownerType = parseWith(CollectiveTypeResponseSchema, await owner.json());
      expect(ownerType.roles.map((role) => role.label)).toContain('Secret Role');

      // B must not, and must not learn the role labels either.
      expect((await asB('GET', `/api/collectives/types/${typeId}`)).status).toBe(404);

      const listed = await asB('GET', '/api/collectives/types');
      const ids = parseWith(CollectiveTypeListResponseSchema, await listed.json()).types.map(
        (type) => type.id,
      );
      expect(ids).not.toContain(typeId);
    });

    it('rejects a role id from another user private type when adding a member', async () => {
      const inserted = await pool().query<{ external_id: string }>(
        `INSERT INTO collectives.collective_types (user_id, name, is_system_default)
           SELECT u.id, 'A Role Donor Type', false
           FROM auth.users u WHERE u.external_id = $1::uuid
           RETURNING external_id`,
        [userA.externalId],
      );
      const donorTypeId = firstRow(inserted).external_id;

      const role = await pool().query<{ external_id: string }>(
        `INSERT INTO collectives.collective_roles (collective_type_id, role_key, label, sort_order)
           SELECT ct.id, 'donor', 'Donor Role', 1
           FROM collectives.collective_types ct WHERE ct.external_id = $1::uuid
           RETURNING external_id`,
        [donorTypeId],
      );
      const foreignRoleId = firstRow(role).external_id;

      // B builds a legitimate collective of a system type and a friend of their own.
      const typesRes = await asB('GET', '/api/collectives/types');
      const [systemType] = parseWith(CollectiveTypeListResponseSchema, await typesRes.json()).types;
      assert.isDefined(systemType, 'the system collective types are seeded by migration');
      const systemTypeId = systemType.id;
      const createdCollective = await asB('POST', '/api/collectives', {
        name: 'B Collective',
        collective_type_id: systemTypeId,
      });
      expect(createdCollective.status).toBe(201);
      const bCollectiveId = parseWith(CollectiveResponseSchema, await createdCollective.json()).id;
      const bFriendId = await createTestFriend(pool(), userB.externalId, 'B Friend');

      // The role belongs to A's type, so it must not resolve for B.
      const res = await asB('POST', `/api/collectives/${bCollectiveId}/members`, {
        friend_id: bFriendId,
        role_id: foreignRoleId,
      });
      expect(res.status).toBe(404);
    });
  });

  describe('notification channels', () => {
    it('hides another user channel from GET/PUT/DELETE', async () => {
      const created = await asA('POST', '/api/notification-channels', {
        platform: 'discord',
        isEnabled: false,
        lookaheadDays: 7,
        notifyTime: '09:00',
        credentials: {
          webhookUrl: 'https://discord.com/api/webhooks/123456789/abcdefghijklmnopqrstuvwxyz',
        },
      });
      expect(created.status).toBe(201);
      const channelId = parseWith(
        NotificationChannelResponseSchema,
        await created.json(),
      ).externalId;

      expect((await asB('GET', `/api/notification-channels/${channelId}`)).status).toBe(404);
      expect(
        (await asB('PUT', `/api/notification-channels/${channelId}`, { isEnabled: true })).status,
      ).toBe(404);
      expect((await asB('DELETE', `/api/notification-channels/${channelId}`)).status).toBe(404);
    });
  });
});
