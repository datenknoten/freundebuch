import { parseWith } from '@datenknoten/kit/schema';
import { type } from 'arktype';
import { beforeAll, describe, expect, it } from 'vitest';
import { completeTestUserOnboarding, setupAuthTestSuite } from './auth.helpers.js';
import { createAuthenticatedUser, createTestFriend, sendAs } from './friends.helpers.js';

const CreatedSchema = type({ id: 'string' });

function utcDay(offset: number) {
  const day = new Date(Date.now() + offset * 24 * 60 * 60 * 1000);
  return day.toLocaleDateString('en-CA', { timeZone: 'UTC' });
}

describe('encounters in the future', () => {
  const { getContext } = setupAuthTestSuite();
  let sessionCookies = '';
  let friendId = '';

  beforeAll(async () => {
    const { pool } = getContext();
    const user = await createAuthenticatedUser(pool, 'future@example.com', 'Password123!');
    await completeTestUserOnboarding(pool, user.externalId);
    sessionCookies = user.sessionCookies;
    friendId = await createTestFriend(pool, user.externalId, 'Ada');
  });

  function send(method: string, path: string, body: unknown) {
    return sendAs(getContext().app, sessionCookies, method, path, body);
  }

  function encounter(date: string) {
    return { title: 'Coffee', encounter_date: date, friend_ids: [friendId] };
  }

  it('accepts today and rejects tomorrow on create and update', async () => {
    const created = await send('POST', '/api/encounters', encounter(utcDay(0)));
    expect(created.status).toBe(201);
    const { id } = parseWith(CreatedSchema, await created.json());

    const future = await send('POST', '/api/encounters', encounter(utcDay(1)));
    expect(future.status).toBe(400);
    expect(await future.json()).toHaveProperty('code', expect.any(String));

    const moved = await send('PUT', `/api/encounters/${id}`, { encounter_date: utcDay(1) });
    expect(moved.status).toBe(400);
    expect(await moved.json()).toHaveProperty('code', expect.any(String));
  });
});
