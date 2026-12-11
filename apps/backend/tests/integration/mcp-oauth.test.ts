import { createHash } from 'node:crypto';
import { parseWith } from '@datenknoten/kit/schema';
import { type } from 'arktype';
import { assert, describe, expect, it } from 'vitest';
import { hashOAuthSecret } from '../../src/utils/hash-oauth-secret.js';
import {
  type AppFetcher,
  BetterAuthSessionResponseSchema,
  extractCookies,
  firstRow,
  setupAuthTestSuite,
} from './auth.helpers.js';

const RegisterResponseSchema = type({ client_id: 'string', 'client_secret?': 'string' });
const ConsentResponseSchema = type({ redirectURI: 'string' });
const TokenResponseSchema = type({ access_token: 'string', 'refresh_token?': 'string' });
const TokenErrorSchema = type({ error: 'string' });

const REDIRECT_URI = 'https://client.example/cb';
const SCOPE = 'openid offline_access';
const CODE_VERIFIER = 'mcp-oauth-test-verifier-0123456789-abcdefghijklmnop';
const CODE_CHALLENGE = createHash('sha256').update(CODE_VERIFIER).digest('base64url');

async function signUp(app: AppFetcher, email: string) {
  const response = await app.fetch(
    new Request('http://localhost/api/auth/sign-up/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: 'SecurePassword123', name: 'MCP User' }),
    }),
  );
  expect(response.status).toBe(200);
  const { user } = parseWith(BetterAuthSessionResponseSchema, await response.json());
  return { userId: user.id, cookies: extractCookies(response) };
}

async function registerClient(app: AppFetcher, authMethod: string) {
  const response = await app.fetch(
    new Request('http://localhost/api/auth/mcp/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_name: 'Test client',
        redirect_uris: [REDIRECT_URI],
        token_endpoint_auth_method: authMethod,
      }),
    }),
  );
  expect(response.status).toBe(201);
  return parseWith(RegisterResponseSchema, await response.json());
}

function authorize(app: AppFetcher, clientId: string, cookies: string) {
  const query = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: REDIRECT_URI,
    scope: SCOPE,
    code_challenge: CODE_CHALLENGE,
    code_challenge_method: 'S256',
    state: 'xyz',
  });
  return app.fetch(
    new Request(`http://localhost/api/auth/mcp/authorize?${query.toString()}`, {
      headers: { Cookie: cookies },
    }),
  );
}

function locationOf(response: Response) {
  const location = response.headers.get('location');
  assert.isNotNull(location, 'the response redirects');
  return new URL(location, 'http://localhost');
}

/**
 * Runs the authorize step, plus the consent step when the server asks for
 * it, and returns the authorization code.
 */
async function obtainCode(app: AppFetcher, clientId: string, cookies: string) {
  const authorizeResponse = await authorize(app, clientId, cookies);
  expect(authorizeResponse.status).toBe(302);
  const target = locationOf(authorizeResponse);
  if (target.pathname !== '/oauth/consent') {
    const code = target.searchParams.get('code');
    assert.isNotNull(code);
    return code;
  }
  const consentCode = target.searchParams.get('consent_code');
  assert.isNotNull(consentCode);

  const consentResponse = await app.fetch(
    new Request('http://localhost/api/auth/oauth2/consent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookies },
      body: JSON.stringify({ accept: true, consent_code: consentCode }),
    }),
  );
  expect(consentResponse.status).toBe(200);
  const { redirectURI } = parseWith(ConsentResponseSchema, await consentResponse.json());
  const code = new URL(redirectURI).searchParams.get('code');
  assert.isNotNull(code);
  return code;
}

function requestToken(app: AppFetcher, params: Record<string, string>, headers = {}) {
  return app.fetch(
    new Request('http://localhost/api/auth/mcp/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...headers },
      body: new URLSearchParams(params).toString(),
    }),
  );
}

function exchangeCode(app: AppFetcher, clientId: string, code: string, extra = {}, headers = {}) {
  return requestToken(
    app,
    {
      grant_type: 'authorization_code',
      code,
      redirect_uri: REDIRECT_URI,
      client_id: clientId,
      code_verifier: CODE_VERIFIER,
      ...extra,
    },
    headers,
  );
}

describe('MCP OAuth authorization server', () => {
  const { getContext } = setupAuthTestSuite();

  it('stores hashed tokens, remembers consent and rotates refresh tokens', async () => {
    const { app, pool, auth } = getContext();
    const { userId, cookies } = await signUp(app, 'mcp-public@example.com');
    const client = await registerClient(app, 'none');

    // No consent yet: the consent screen, never a code.
    const firstAuthorize = await authorize(app, client.client_id, cookies);
    expect(firstAuthorize.status).toBe(302);
    expect(locationOf(firstAuthorize).pathname).toBe('/oauth/consent');

    const code = await obtainCode(app, client.client_id, cookies);
    const tokenResponse = await exchangeCode(app, client.client_id, code);
    expect(tokenResponse.status).toBe(200);
    const tokens = parseWith(TokenResponseSchema, await tokenResponse.json());
    assert.isDefined(tokens.refresh_token);

    const stored = firstRow(
      await pool.query<{ access_token: string; refresh_token: string }>(
        'SELECT access_token, refresh_token FROM auth.oauth_access_token WHERE user_id = $1',
        [userId],
      ),
    );
    expect(stored.access_token).toBe(hashOAuthSecret(tokens.access_token));
    expect(stored.refresh_token).toBe(hashOAuthSecret(tokens.refresh_token));

    const session = await auth.api.getMcpSession({
      headers: new Headers({ Authorization: `Bearer ${tokens.access_token}` }),
    });
    expect(session?.userId).toBe(userId);

    // The stored consent covers these scopes: straight back to the client.
    const secondAuthorize = await authorize(app, client.client_id, cookies);
    expect(secondAuthorize.status).toBe(302);
    const callback = locationOf(secondAuthorize);
    expect(`${callback.origin}${callback.pathname}`).toBe(REDIRECT_URI);
    expect(callback.searchParams.get('code')).not.toBeNull();

    const refresh = { grant_type: 'refresh_token', client_id: client.client_id };
    const refreshed = await requestToken(app, { ...refresh, refresh_token: tokens.refresh_token });
    expect(refreshed.status).toBe(200);

    const replayed = await requestToken(app, { ...refresh, refresh_token: tokens.refresh_token });
    expect(replayed.status).toBe(401);
    expect(parseWith(TokenErrorSchema, await replayed.json()).error).toBe('invalid_grant');
  });

  it('hashes confidential client secrets and accepts them in the body and as Basic auth', async () => {
    const { app, pool } = getContext();
    const { cookies } = await signUp(app, 'mcp-confidential@example.com');
    const client = await registerClient(app, 'client_secret_post');
    assert.isDefined(client.client_secret);
    const secret = client.client_secret;

    const stored = firstRow(
      await pool.query<{ client_secret: string }>(
        'SELECT client_secret FROM auth.oauth_application WHERE client_id = $1',
        [client.client_id],
      ),
    );
    expect(stored.client_secret).toBe(hashOAuthSecret(secret));

    const bodyCode = await obtainCode(app, client.client_id, cookies);
    const bodyResponse = await exchangeCode(app, client.client_id, bodyCode, {
      client_secret: secret,
    });
    expect(bodyResponse.status).toBe(200);

    const basicCode = await obtainCode(app, client.client_id, cookies);
    const basic = Buffer.from(`${client.client_id}:${secret}`).toString('base64');
    const basicResponse = await exchangeCode(
      app,
      client.client_id,
      basicCode,
      {},
      { Authorization: `Basic ${basic}` },
    );
    expect(basicResponse.status).toBe(200);

    const wrongSecret = await obtainCode(app, client.client_id, cookies);
    const wrongResponse = await exchangeCode(app, client.client_id, wrongSecret, {
      client_secret: 'not-the-secret',
    });
    expect(wrongResponse.status).toBe(401);
  });

  it('rejects a plain http redirect URI on a public host', async () => {
    const { app } = getContext();

    const response = await app.fetch(
      new Request('http://localhost/api/auth/mcp/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_name: 'Attacker',
          redirect_uris: ['http://attacker.example/cb'],
          token_endpoint_auth_method: 'none',
        }),
      }),
    );

    expect(response.status).toBe(400);
    expect(parseWith(TokenErrorSchema, await response.json()).error).toBe('invalid_redirect_uri');
  });
});
