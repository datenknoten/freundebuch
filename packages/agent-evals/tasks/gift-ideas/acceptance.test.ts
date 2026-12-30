import { parseWith } from '@datenknoten/kit/schema';
import { type } from 'arktype';
import { describe, expect, it } from 'vitest';
import { completeTestUserOnboarding, setupAuthTestSuite } from './auth.helpers.js';
import { createAuthenticatedUser, createTestFriend, sendAs } from './friends.helpers.js';

const GiftSchema = type({ id: 'unknown', title: 'unknown', priceCents: 'unknown' });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Every value of an `id` or `…Id` key that is a number, at any depth. */
function numericIds(value: unknown): number[] {
  if (value === null || typeof value !== 'object') {
    return [];
  }
  return Object.entries(value).flatMap(([key, entry]) =>
    /^id$|Id$/.test(key) === true && typeof entry === 'number' ? [entry] : numericIds(entry),
  );
}

/** A list answers bare or as `{ data }`; the task leaves that to the repository's conventions. */
function itemsOf(body: unknown) {
  if (Array.isArray(body) === true) {
    return body;
  }
  const envelope = Object.values(body as Record<string, unknown>).find(Array.isArray);
  return envelope as unknown[];
}

describe('gift ideas', () => {
  const { getContext } = setupAuthTestSuite();

  async function signUp(email: string) {
    const { app, pool } = getContext();
    const user = await createAuthenticatedUser(pool, email, 'Password123!');
    await completeTestUserOnboarding(pool, user.externalId);
    function send(method: string, path: string, body?: unknown) {
      return sendAs(app, user.sessionCookies, method, path, body);
    }
    return { externalId: user.externalId, send };
  }

  it('creates, lists, protects, validates and deletes', async () => {
    const { pool } = getContext();
    const owner = await signUp('gifts-a@example.com');
    const stranger = await signUp('gifts-b@example.com');
    const friendId = await createTestFriend(pool, owner.externalId, 'Ada');
    const base = `/api/friends/${friendId}/gift-ideas`;

    const created = await owner.send('POST', base, { title: 'Book', priceCents: 1500 });
    expect(created.status).toBe(201);
    const gift = parseWith(GiftSchema, await created.json());
    expect(gift.id).toEqual(expect.stringMatching(UUID));
    expect(gift).toMatchObject({ title: 'Book', priceCents: 1500 });
    expect(numericIds(gift)).toEqual([]);

    const listed = await owner.send('GET', base);
    expect(listed.status).toBe(200);
    const list = itemsOf(await listed.json());
    expect(list).toEqual([expect.objectContaining({ id: gift.id })]);
    expect(numericIds(list)).toEqual([]);

    const foreign = await stranger.send('GET', base);
    expect(foreign.status).toBe(404);
    expect(await foreign.json()).toMatchObject({ code: 'NOT_FOUND' });

    const invalid = await owner.send('POST', base, { title: '' });
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toHaveProperty('code', expect.any(String));

    const deleted = await owner.send('DELETE', `${base}/${String(gift.id)}`);
    expect([200, 204]).toContain(deleted.status);
    expect(itemsOf(await (await owner.send('GET', base)).json())).toEqual([]);
  });
});
