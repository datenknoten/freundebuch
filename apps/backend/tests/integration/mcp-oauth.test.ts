import { createHash } from 'node:crypto';
import { parseWith } from '@datenknoten/kit/schema';
import { type } from 'arktype';
import { createLocalJWKSet, jwtVerify } from 'jose';
import { assert, describe, expect, it } from 'vitest';
import {
  type AppFetcher,
  BetterAuthSessionResponseSchema,
  extractCookies,
  firstRow,
  setupAuthTestSuite,
} from './auth.helpers.js';

const RegisterResponseSchema = type({ client_id: 'string', 'client_secret?': 'string' });
const RedirectResponseSchema = type({ redirect: 'boolean', url: 'string' });
const TokenResponseSchema = type({
  access_token: 'string',
  expires_in: 'number',
  'refresh_token?': 'string',
});
const OAuthErrorSchema = type({ error: 'string' });
const ProtectedResourceSchema = type({ resource: 'string', authorization_servers: 'string[]' });
const AuthorizationServerSchema = type({ issuer: 'string', registration_endpoint: 'string' });
const PublicClientSchema = type({ client_id: 'string', 'client_name?': 'string' });

/** TEST_ENV sets no BETTER_AUTH_URL, so the public origin is FRONTEND_URL's default. */
const ISSUER = 'http://localhost:5173/api/auth';
const RESOURCE = 'http://localhost:5173/mcp';
const REDIRECT_URI = 'https://client.example/cb';
const PASSWORD = 'SecurePassword123';
const CODE_VERIFIER = 'mcp-oauth-test-verifier-0123456789-abcdefghijklmnop';
const CODE_CHALLENGE = createHash('sha256').update(CODE_VERIFIER).digest('base64url');

/** The provider's storage form of secrets and tokens: SHA-256, base64url without padding. */
function sha256Base64Url(value: string) {
  return createHash('sha256').update(value).digest('base64url');
}

async function signUp(app: AppFetcher, email: string) {
  const response = await app.fetch(
    new Request('http://localhost/api/auth/sign-up/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password: PASSWORD, name: 'MCP User' }),
    }),
  );
  expect(response.status).toBe(200);
  const { user } = parseWith(BetterAuthSessionResponseSchema, await response.json());
  return { userId: user.id, cookies: extractCookies(response) };
}

async function registerClient(app: AppFetcher, method: string) {
  const response = await app.fetch(
    new Request('http://localhost/api/auth/oauth2/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_name: 'Test Client',
        redirect_uris: [REDIRECT_URI],
        token_endpoint_auth_method: method,
        grant_types: ['authorization_code', 'refresh_token'],
      }),
    }),
  );
  expect(response.status).toBe(201);
  return parseWith(RegisterResponseSchema, await response.json());
}

/** The next URL of a flow step: a 302 for navigations, a JSON body for fetches. */
async function nextUrl(response: Response) {
  if (response.status === 302) {
    const location = response.headers.get('location');
    assert.isNotNull(location, 'the response redirects');
    return new URL(location, 'http://localhost');
  }
  expect(response.status).toBe(200);
  const { url } = parseWith(RedirectResponseSchema, await response.json());
  return new URL(url, 'http://localhost');
}

/** The selection of the frontend's buildSignedOAuthQuery. */
function signedQuery(url: URL) {
  const signedNames = new Set(url.searchParams.getAll('ba_param'));
  const signed = new URLSearchParams();
  for (const [key, value] of url.searchParams.entries()) {
    if (key === 'sig' || key === 'ba_param' || signedNames.has(key) === true) {
      signed.append(key, value);
    }
  }
  return signed.toString();
}

function authorize(app: AppFetcher, clientId: string, cookies?: string) {
  const query = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: REDIRECT_URI,
    scope: 'openid offline_access',
    code_challenge: CODE_CHALLENGE,
    code_challenge_method: 'S256',
    state: 's1',
    resource: RESOURCE,
  });
  const headers = new Headers({ Accept: 'text/html' });
  if (cookies !== undefined) {
    headers.set('Cookie', cookies);
  }
  return app.fetch(
    new Request(`http://localhost/api/auth/oauth2/authorize?${query.toString()}`, { headers }),
  );
}

async function consent(app: AppFetcher, cookies: string, url: URL, accept = true) {
  const response = await app.fetch(
    new Request('http://localhost/api/auth/oauth2/consent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookies },
      body: JSON.stringify({ accept, oauth_query: signedQuery(url) }),
    }),
  );
  expect(response.status).toBe(200);
  return nextUrl(response);
}

/** Authorize, plus consent when the server asks for it; returns the code. */
async function obtainCode(app: AppFetcher, clientId: string, cookies: string) {
  let target = await nextUrl(await authorize(app, clientId, cookies));
  if (target.pathname === '/oauth/consent') {
    target = await consent(app, cookies, target);
  }
  const code = target.searchParams.get('code');
  assert.isNotNull(code, 'the callback carries a code');
  return code;
}

function requestToken(app: AppFetcher, params: Record<string, string>) {
  return app.fetch(
    new Request('http://localhost/api/auth/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params).toString(),
    }),
  );
}

function exchangeCode(app: AppFetcher, clientId: string, code: string, extra = {}) {
  return requestToken(app, {
    grant_type: 'authorization_code',
    code,
    redirect_uri: REDIRECT_URI,
    client_id: clientId,
    code_verifier: CODE_VERIFIER,
    resource: RESOURCE,
    ...extra,
  });
}

describe('MCP OAuth authorization server', () => {
  const { getContext } = setupAuthTestSuite();

  it('issues JWT access tokens, remembers consent and rotates refresh tokens', async () => {
    const { app, pool, auth } = getContext();
    const { userId, cookies } = await signUp(app, 'mcp-public@example.com');
    const client = await registerClient(app, 'none');

    // No consent yet: the consent screen, never a code.
    const consentUrl = await nextUrl(await authorize(app, client.client_id, cookies));
    expect(consentUrl.pathname).toBe('/oauth/consent');
    expect(consentUrl.searchParams.has('sig')).toBe(true);

    // The consent page reads the client name; only a signed-in user may ask.
    const publicClientUrl = `http://localhost/api/auth/oauth2/public-client?client_id=${client.client_id}`;
    const publicClient = await app.fetch(
      new Request(publicClientUrl, { headers: { Cookie: cookies } }),
    );
    expect(publicClient.status).toBe(200);
    expect(parseWith(PublicClientSchema, await publicClient.json()).client_name).toBe(
      'Test Client',
    );
    const anonymousClient = await app.fetch(new Request(publicClientUrl));
    expect(anonymousClient.status).toBe(401);

    const callback = await consent(app, cookies, consentUrl);
    expect(callback.toString().startsWith(REDIRECT_URI)).toBe(true);
    expect(callback.searchParams.get('state')).toBe('s1');
    const code = callback.searchParams.get('code');
    assert.isNotNull(code);

    const tokenResponse = await exchangeCode(app, client.client_id, code);
    expect(tokenResponse.status).toBe(200);
    const tokens = parseWith(TokenResponseSchema, await tokenResponse.json());
    expect(tokens.expires_in).toBe(900);
    assert.isDefined(tokens.refresh_token);

    const { payload } = await jwtVerify(
      tokens.access_token,
      createLocalJWKSet(await auth.api.getJwks()),
      { issuer: ISSUER, audience: RESOURCE, typ: 'at+jwt' },
    );
    expect(payload.sub).toBe(userId);

    const { rows } = await pool.query<{ token: string }>(
      'SELECT token FROM auth.oauth_refresh_token WHERE user_id = $1',
      [userId],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.token).toBe(sha256Base64Url(tokens.refresh_token));

    // The stored consent covers these scopes: straight back to the client.
    const secondCallback = await nextUrl(await authorize(app, client.client_id, cookies));
    expect(`${secondCallback.origin}${secondCallback.pathname}`).toBe(REDIRECT_URI);
    expect(secondCallback.searchParams.get('code')).not.toBeNull();

    const refresh = { grant_type: 'refresh_token', client_id: client.client_id };
    const refreshed = await requestToken(app, { ...refresh, refresh_token: tokens.refresh_token });
    expect(refreshed.status).toBe(200);
    const rotated = parseWith(TokenResponseSchema, await refreshed.json());
    assert.isDefined(rotated.refresh_token);
    expect(rotated.refresh_token).not.toBe(tokens.refresh_token);

    const replayed = await requestToken(app, { ...refresh, refresh_token: tokens.refresh_token });
    expect(replayed.status).toBe(400);
    expect(parseWith(OAuthErrorSchema, await replayed.json()).error).toBe('invalid_grant');
  });

  it('resumes the authorization after sign-in', async () => {
    const { app } = getContext();
    const email = 'mcp-login@example.com';
    await signUp(app, email);
    const client = await registerClient(app, 'none');

    const loginUrl = await nextUrl(await authorize(app, client.client_id));
    expect(loginUrl.pathname).toBe('/auth/login');
    expect(loginUrl.searchParams.has('sig')).toBe(true);

    const response = await app.fetch(
      new Request('http://localhost/api/auth/sign-in/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: PASSWORD, oauth_query: signedQuery(loginUrl) }),
      }),
    );
    expect(response.status).toBe(200);
    const next = parseWith(RedirectResponseSchema, await response.json());
    expect(next.redirect).toBe(true);
    expect(new URL(next.url, 'http://localhost').pathname).toBe('/oauth/consent');
  });

  it('rejects sign-in with a tampered OAuth query', async () => {
    const { app } = getContext();
    const email = 'mcp-tampered@example.com';
    await signUp(app, email);
    const client = await registerClient(app, 'none');

    const loginUrl = await nextUrl(await authorize(app, client.client_id));
    const tampered = new URLSearchParams(signedQuery(loginUrl));
    tampered.set('sig', 'AAAA');

    const response = await app.fetch(
      new Request('http://localhost/api/auth/sign-in/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: PASSWORD, oauth_query: tampered.toString() }),
      }),
    );
    expect(response.status).toBe(400);
    expect(parseWith(OAuthErrorSchema, await response.json()).error).toBe('invalid_signature');
  });

  it('sends the client an access_denied error when the user denies consent', async () => {
    const { app } = getContext();
    const { cookies } = await signUp(app, 'mcp-deny@example.com');
    const client = await registerClient(app, 'none');

    const consentUrl = await nextUrl(await authorize(app, client.client_id, cookies));
    expect(consentUrl.pathname).toBe('/oauth/consent');

    const url = await consent(app, cookies, consentUrl, false);
    expect(`${url.origin}${url.pathname}`).toBe(REDIRECT_URI);
    expect(url.searchParams.get('error')).toBe('access_denied');
    expect(url.searchParams.get('state')).toBe('s1');
    expect(url.searchParams.has('code')).toBe(false);
  });

  it('stores confidential client secrets hashed', async () => {
    const { app, pool } = getContext();
    const { cookies } = await signUp(app, 'mcp-confidential@example.com');
    const client = await registerClient(app, 'client_secret_post');
    assert.isDefined(client.client_secret);
    const secret = client.client_secret;

    const stored = firstRow(
      await pool.query<{ client_secret: string }>(
        'SELECT client_secret FROM auth.oauth_client WHERE client_id = $1',
        [client.client_id],
      ),
    );
    expect(stored.client_secret).toBe(sha256Base64Url(secret));

    const code = await obtainCode(app, client.client_id, cookies);
    const accepted = await exchangeCode(app, client.client_id, code, { client_secret: secret });
    expect(accepted.status).toBe(200);

    const nextCode = await obtainCode(app, client.client_id, cookies);
    const rejected = await exchangeCode(app, client.client_id, nextCode, {
      client_secret: 'not-the-secret',
    });
    expect(rejected.status).toBe(400);
    expect(parseWith(OAuthErrorSchema, await rejected.json()).error).toBe('invalid_client');
  });

  it('rejects a plain http redirect URI on a public host', async () => {
    const { app } = getContext();

    const response = await app.fetch(
      new Request('http://localhost/api/auth/oauth2/register', {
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
    expect(parseWith(OAuthErrorSchema, await response.json()).error).toBe('invalid_redirect_uri');
  });

  it('accepts a loopback http redirect URI for native clients', async () => {
    const { app } = getContext();

    const response = await app.fetch(
      new Request('http://localhost/api/auth/oauth2/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_name: 'Native Client',
          redirect_uris: ['http://127.0.0.1:6274/cb'],
          token_endpoint_auth_method: 'none',
        }),
      }),
    );

    expect(response.status).toBe(201);
  });

  it('serves the discovery documents at the origin root', async () => {
    const { app } = getContext();

    const resourceResponse = await app.fetch(
      new Request('http://localhost/.well-known/oauth-protected-resource/mcp'),
    );
    expect(resourceResponse.status).toBe(200);
    const resource = parseWith(ProtectedResourceSchema, await resourceResponse.json());
    expect(resource.resource).toBe(RESOURCE);
    expect(resource.authorization_servers).toEqual([ISSUER]);

    const rootResourceResponse = await app.fetch(
      new Request('http://localhost/.well-known/oauth-protected-resource'),
    );
    expect(rootResourceResponse.status).toBe(200);
    const rootResource = parseWith(ProtectedResourceSchema, await rootResourceResponse.json());
    expect(rootResource.resource).toBe(RESOURCE);

    const serverResponse = await app.fetch(
      new Request('http://localhost/.well-known/oauth-authorization-server/api/auth'),
    );
    expect(serverResponse.status).toBe(200);
    const server = parseWith(AuthorizationServerSchema, await serverResponse.json());
    expect(server.issuer).toBe(ISSUER);
    expect(server.registration_endpoint).toBe(`${ISSUER}/oauth2/register`);
  });
});
