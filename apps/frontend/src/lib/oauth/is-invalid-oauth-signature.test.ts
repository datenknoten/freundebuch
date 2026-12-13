import { describe, expect, it } from 'vitest';
import { isInvalidOAuthSignature } from './is-invalid-oauth-signature.js';

describe('isInvalidOAuthSignature', () => {
  it('returns true for the invalid_signature error of the sign-in endpoint', () => {
    expect(
      isInvalidOAuthSignature({
        error: 'invalid_signature',
        status: 400,
        statusText: 'Bad Request',
      }),
    ).toBe(true);
  });

  it('returns false for wrong credentials', () => {
    expect(
      isInvalidOAuthSignature({
        code: 'INVALID_EMAIL_OR_PASSWORD',
        message: 'bad creds',
        status: 401,
      }),
    ).toBe(false);
  });

  it('returns false for null', () => {
    expect(isInvalidOAuthSignature(null)).toBe(false);
  });
});
