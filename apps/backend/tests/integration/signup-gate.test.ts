import { parseWith } from '@datenknoten/kit/schema';
import { ErrorResponseSchema } from '@freundebuch/shared/index.js';
import { type } from 'arktype';
import { describe, expect, it } from 'vitest';
import { getUserByEmail, setupAuthTestSuite, truncateUserData } from './auth.helpers.js';

const SignupCapabilitySchema = type({ signupEnabled: 'boolean' });

describe('sign-up gate with ALLOW_SIGNUP=false', () => {
  const { getContext } = setupAuthTestSuite({ ALLOW_SIGNUP: 'false' });

  async function signUpUser(email: string) {
    return getContext().app.fetch(
      new Request('http://localhost/api/auth/sign-up/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'SecurePassword123', name: 'Test User' }),
      }),
    );
  }

  async function readSignupEnabled() {
    const response = await getContext().app.fetch(new Request('http://localhost/health/ready'));
    return parseWith(SignupCapabilitySchema, await response.json()).signupEnabled;
  }

  it('opens registration for the first account only', async () => {
    const { pool } = getContext();
    await truncateUserData(pool);
    await expect(readSignupEnabled()).resolves.toBe(true);

    const first = await signUpUser('first@example.com');
    expect(first.status).toBe(200);
    // Within the cache TTL: only the reset after the sign-up can change the answer.
    await expect(readSignupEnabled()).resolves.toBe(false);

    const second = await signUpUser('second@example.com');
    expect(second.status).toBe(403);
    expect(parseWith(ErrorResponseSchema, await second.json()).code).toBe('SIGNUP_DISABLED');
    await expect(getUserByEmail(pool, 'second@example.com')).resolves.toBeUndefined();
  });
});
