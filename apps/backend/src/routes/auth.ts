import { type PreferencesResponse, UserPreferencesSchema } from '@freundebuch/shared/index.js';
import { Hono, type MiddlewareHandler } from 'hono';
import { AuthenticationError } from '../errors/authentication.error.js';
import type { Auth } from '../lib/auth.js';
import { getAuthUser } from '../middleware/auth.js';
import type { OAuthClientsService } from '../services/oauth-clients.service.js';
import type { UsersService } from '../services/users.service.js';
import type { AppContext } from '../types/context.js';
import { hashOAuthSecret } from '../utils/hash-oauth-secret.js';
import { hashOAuthTokenRequest } from '../utils/hash-oauth-token-request.js';
import { isAllowedOAuthRedirectUri } from '../utils/is-allowed-oauth-redirect-uri.js';
import { parseBody } from '../utils/parse-body.js';

export interface AuthRoutesOptions {
  auth: Auth;
  usersService: UsersService;
  oauthClientsService: OAuthClientsService;
  authMiddleware: MiddlewareHandler<AppContext>;
  passkeyListRateLimitMiddleware: MiddlewareHandler<AppContext>;
}

export function createAuthRoutes(options: AuthRoutesOptions) {
  const {
    auth,
    usersService,
    oauthClientsService,
    authMiddleware,
    passkeyListRateLimitMiddleware,
  } = options;
  const app = new Hono<AppContext>();

  // Better Auth handles sign-in/email, sign-up/email, sign-out,
  // forget-password, reset-password, get-session, etc.
  app.on(['POST', 'GET'], '/*', async (c, next) => {
    const path = new URL(c.req.url).pathname;
    const customPaths = [
      '/api/auth/me',
      '/api/auth/preferences',
      '/api/auth/passkey/list-user-passkeys',
      '/api/auth/mcp/authorize',
      '/api/auth/mcp/register',
      '/api/auth/mcp/token',
    ];
    // Prefixes for custom routes with dynamic path segments.
    const customPrefixes = ['/api/auth/oauth2/client/'];
    if (
      customPaths.includes(path) === true ||
      customPrefixes.some((p) => path.startsWith(p)) === true
    ) {
      return next();
    }

    // Registration gate for private instances. Better Auth's `disableSignUp`
    // answers 400; this gate runs first so the client gets the documented 403
    // SIGNUP_DISABLED. The gate is checked only for that one path, so every other
    // auth request stays a pure passthrough.
    if (path === '/api/auth/sign-up/email') {
      usersService.assertSignupAllowed();
    }

    return auth.handler(c.req.raw);
  });

  // Better Auth's MCP authorize endpoint issues a code without a consent
  // screen unless the request carries `prompt=consent`, and it never reads the
  // stored consents. Clients register anonymously, so a link to this endpoint
  // would otherwise hand a code for an attacker's client to any logged-in
  // user who clicks it. The consent screen is skipped only when this user
  // already consented to every requested scope for this client. A logged-out
  // request always gets `prompt=consent`: Better Auth keeps the query across
  // the login round trip.
  app.get('/mcp/authorize', async (c) => {
    const url = new URL(c.req.url);
    const clientId = url.searchParams.get('client_id');
    const scope = url.searchParams.get('scope') ?? '';
    const scopes = (scope.trim() === '' ? 'openid' : scope)
      .split(/\s+/)
      .filter((s) => s.length > 0);

    const session = await auth.api.getSession({ headers: c.req.raw.headers });
    if (
      session !== null &&
      clientId !== null &&
      (await oauthClientsService.hasConsent(clientId, session.user.id, scopes)) === true
    ) {
      return auth.handler(c.req.raw);
    }

    url.searchParams.set('prompt', 'consent');
    return auth.handler(new Request(url, c.req.raw));
  });

  // Client registration stays anonymous (claude.ai registers itself), but a
  // registered redirect URI must be https, or plain http on loopback for
  // native clients. Better Auth itself only rejects javascript:, data: and
  // vbscript: URIs.
  app.post('/mcp/register', async (c) => {
    let body: unknown;
    try {
      body = await c.req.raw.clone().json();
    } catch {
      // Not JSON: Better Auth answers 400 itself.
      return auth.handler(c.req.raw);
    }

    const redirectUris =
      typeof body === 'object' && body !== null && 'redirect_uris' in body
        ? body.redirect_uris
        : undefined;
    if (
      Array.isArray(redirectUris) === true &&
      (redirectUris as unknown[]).some(
        (uri) => typeof uri !== 'string' || isAllowedOAuthRedirectUri(uri) === false,
      ) === true
    ) {
      return c.json(
        {
          error: 'invalid_redirect_uri',
          error_description: 'redirect_uris must use https (http only for loopback)',
        },
        400,
      );
    }

    return auth.handler(c.req.raw);
  });

  // Client secrets are stored hashed, so the presented secret is hashed
  // before Better Auth compares it (see utils/hash-oauth-token-request.ts).
  // Better Auth keeps a used refresh token valid until it expires; after a
  // successful refresh, the row of the old token is deleted, so a stolen
  // refresh token works at most once.
  app.post('/mcp/token', async (c) => {
    const body = await c.req.raw.text();
    const hashed = hashOAuthTokenRequest(c.req.raw, body);
    if (hashed === undefined) {
      // The original body stream is consumed; forward a copy.
      return auth.handler(
        new Request(c.req.url, { method: 'POST', headers: c.req.raw.headers, body }),
      );
    }

    const response = await auth.handler(hashed.request);
    if (
      response.status === 200 &&
      hashed.grantType === 'refresh_token' &&
      typeof hashed.refreshToken === 'string'
    ) {
      await oauthClientsService.revokeRefreshToken(hashOAuthSecret(hashed.refreshToken));
    }
    return response;
  });

  // Reads the self-profile and preferences from the database rather than the
  // Better Auth session, whose cookie cache can be stale (see
  // UsersService.getMeWithPreferences).
  app.get('/me', authMiddleware, async (c) => {
    return c.json(await usersService.getMeWithPreferences(getAuthUser(c)));
  });

  app.patch('/preferences', authMiddleware, async (c) => {
    const authUser = getAuthUser(c);

    const validated = await parseBody(c, UserPreferencesSchema);

    return c.json<PreferencesResponse>(
      await usersService.updatePreferences(authUser.userId, validated),
    );
  });

  // Facade over Better Auth's internal API with a dedicated rate limit
  // (30 req/min) instead of the global auth rate limit (5 req/min), since this
  // read-only endpoint is called frequently by the UI.
  app.get(
    '/passkey/list-user-passkeys',
    authMiddleware,
    passkeyListRateLimitMiddleware,
    async (c) => {
      const passkeys = await auth.api.listPasskeys({
        headers: c.req.raw.headers,
      });
      return c.json(passkeys);
    },
  );

  // The /oauth/consent screen shows a friendly client name (e.g. "Claude")
  // instead of the opaque, DCR-generated client id. The Better Auth `mcp`
  // plugin does not expose the oidc-provider's `/oauth2/client/:id` endpoint
  // (it only re-exports the consent endpoint), so we provide it here.
  //
  // Gated on a valid session: the consent flow only reaches the page after
  // login, and this prevents anonymous enumeration of registered clients. We
  // don't use authMiddleware because this read doesn't need the legacy-user
  // bridge.
  app.get('/oauth2/client/:id', async (c) => {
    const session = await auth.api.getSession({ headers: c.req.raw.headers });
    if (session === null) {
      throw new AuthenticationError('Unauthorized');
    }

    return c.json(await oauthClientsService.getClientDisplay(c.req.param('id')));
  });

  return app;
}
