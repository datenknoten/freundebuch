import { parseWith } from '@datenknoten/kit/schema';
import { ErrorResponseSchema } from '@freundebuch/shared/index.js';
import { describe, expect, it } from 'vitest';
import { type AppFetcher, createAppWithConfig, setupAuthTestSuite } from './auth.helpers.js';

async function postJson(app: AppFetcher, path: string, body: Record<string, string>) {
  return app.fetch(
    new Request(`http://localhost${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

const PASSWORD_CHANGE = { currentPassword: 'SecurePassword123', newPassword: 'OtherPassword123' };

describe('DEMO_MODE in createApp', () => {
  const { getContext } = setupAuthTestSuite();

  it('refuses account changes and registration when it is on', async () => {
    const app = await createAppWithConfig(getContext(), { DEMO_MODE: true });

    const change = await postJson(app, '/api/auth/change-password', PASSWORD_CHANGE);
    const signUp = await postJson(app, '/api/auth/sign-up/email', {
      email: 'demo@example.com',
      password: 'SecurePassword123',
      name: 'Demo',
    });

    for (const response of [change, signUp]) {
      expect(response.status).toBe(403);
      expect(parseWith(ErrorResponseSchema, await response.json()).code).toBe('DEMO_MODE');
    }
  });

  it('refuses nothing by default', async () => {
    const response = await postJson(getContext().app, '/api/auth/change-password', PASSWORD_CHANGE);

    expect(response.status).not.toBe(403);
  });
});
