import { describe, expect, it } from 'vitest';
import { isAllowedOAuthRedirectUri } from '../../src/utils/is-allowed-oauth-redirect-uri.js';

describe('isAllowedOAuthRedirectUri', () => {
  it.each([
    'https://claude.ai/api/mcp/auth_callback',
    'http://localhost:6274/cb',
    'http://127.0.0.1/cb',
    'http://[::1]:8080/cb',
  ])('allows %s', (uri) => {
    expect(isAllowedOAuthRedirectUri(uri)).toBe(true);
  });

  it.each(['http://attacker.example/cb', 'javascript:alert(1)', 'not a url', 'ftp://x/'])(
    'rejects %s',
    (uri) => {
      expect(isAllowedOAuthRedirectUri(uri)).toBe(false);
    },
  );
});
