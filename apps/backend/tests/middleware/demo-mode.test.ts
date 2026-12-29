import { handleError } from '@datenknoten/kit/http';
import { type Context, Hono } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import pino from 'pino';
import { beforeAll, describe, expect, it } from 'vitest';
import { demoModeMiddleware } from '../../src/middleware/demo-mode.js';
import type { AppContext } from '../../src/types/context.js';

function renderError(err: Error, c: Context<AppContext>) {
  const { status, body } = handleError(err, pino({ level: 'silent' }));
  // handleError only answers with statuses that carry a body.
  return c.json(body, status as ContentfulStatusCode);
}

describe('demoModeMiddleware', () => {
  let app: Hono<AppContext>;

  beforeAll(() => {
    app = new Hono<AppContext>();
    app.use('/api/*', demoModeMiddleware);
    app.all('*', (c) => c.json({ ok: true }));
    app.onError(renderError);
  });

  it.each([
    ['POST', '/api/auth/sign-up/email'],
    ['GET', '/api/auth/list-sessions'],
    ['POST', '/api/auth/change-password'],
    ['POST', '/api/auth/change-password/'],
    ['GET', '/api/auth/delete-user/callback'],
    ['GET', '/api/auth/passkey/generate-register-options'],
    ['POST', '/api/notification-channels'],
    ['PUT', '/api/notification-channels/abc'],
    ['POST', '/api/notification-channels/abc/test'],
    ['POST', '/api/friends/abc/photo'],
  ])('refuses %s %s', async (method, path) => {
    const res = await app.request(path, { method });

    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toMatchObject({ code: 'DEMO_MODE' });
  });

  it.each([
    ['POST', '/api/auth/sign-in/email'],
    ['GET', '/api/notification-channels'],
    ['DELETE', '/api/notification-channels/abc'],
    ['POST', '/api/friends'],
  ])('lets %s %s through', async (method, path) => {
    const res = await app.request(path, { method });

    expect(res.status).toBe(200);
  });
});
