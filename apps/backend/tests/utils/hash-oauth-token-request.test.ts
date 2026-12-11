import { describe, expect, it } from 'vitest';
import { hashOAuthSecret } from '../../src/utils/hash-oauth-secret.js';
import { hashOAuthTokenRequest } from '../../src/utils/hash-oauth-token-request.js';

const FORM = 'application/x-www-form-urlencoded';

function tokenRequest(headers: Record<string, string>, body: string) {
  return new Request('http://localhost/api/auth/mcp/token', { method: 'POST', headers, body });
}

function hash(headers: Record<string, string>, body: string) {
  return hashOAuthTokenRequest(tokenRequest(headers, body), body);
}

function basic(credentials: string) {
  return `Basic ${Buffer.from(credentials).toString('base64')}`;
}

describe('hashOAuthTokenRequest', () => {
  it('hashes the client secret of a form body and reports the grant', async () => {
    const body = 'grant_type=refresh_token&refresh_token=r1&client_id=c&client_secret=s';

    const hashed = hash({ 'content-type': FORM, 'content-length': '70' }, body);

    const params = new URLSearchParams(await hashed?.request.text());
    expect(params.get('client_secret')).toBe(hashOAuthSecret('s'));
    expect(params.get('refresh_token')).toBe('r1');
    expect(hashed?.request.headers.get('content-length')).toBeNull();
    expect(hashed?.grantType).toBe('refresh_token');
    expect(hashed?.refreshToken).toBe('r1');
  });

  it('hashes the client secret of a JSON body', async () => {
    const body = JSON.stringify({ grant_type: 'authorization_code', client_secret: 's' });

    const hashed = hash({ 'content-type': 'application/json' }, body);

    const fields = JSON.parse((await hashed?.request.text()) ?? '{}');
    expect(fields.client_secret).toBe(hashOAuthSecret('s'));
  });

  it('hashes the secret in a Basic header and keeps both halves encoded', () => {
    const hashed = hash(
      { 'content-type': FORM, authorization: basic('my%20id:s%3Acret') },
      'grant_type=authorization_code',
    );

    const header = hashed?.request.headers.get('authorization') ?? '';
    const decoded = Buffer.from(header.slice('Basic '.length), 'base64').toString('utf8');
    expect(decoded).toBe(`my%20id:${encodeURIComponent(hashOAuthSecret('s:cret'))}`);
  });

  it('still hashes the body secret when the Basic header does not decode', async () => {
    const authorization = basic('nocolon');

    const hashed = hash({ 'content-type': FORM, authorization }, 'client_id=c&client_secret=s');

    expect(hashed).toBeDefined();
    const params = new URLSearchParams(await hashed?.request.text());
    expect(params.get('client_secret')).toBe(hashOAuthSecret('s'));
    expect(hashed?.request.headers.get('authorization')).toBe(authorization);
  });

  it('leaves a body it cannot parse to Better Auth', () => {
    expect(hash({ 'content-type': 'text/plain' }, 'client_secret=s')).toBeUndefined();
  });
});
