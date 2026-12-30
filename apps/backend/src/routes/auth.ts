import { type PreferencesResponse, UserPreferencesSchema } from '@freundebuch/shared/index.js';
import { Hono, type MiddlewareHandler } from 'hono';
import type { Auth } from '../lib/auth.js';
import { getAuthUser } from '../middleware/get-auth-user.js';
import type { ReadinessService } from '../services/readiness.service.js';
import type { UsersService } from '../services/users.service.js';
import type { AppContext } from '../types/context.js';
import { parseBody } from '../utils/parse-body.js';

export interface AuthRoutesOptions {
  auth: Auth;
  usersService: UsersService;
  readinessService: Pick<ReadinessService, 'resetCache'>;
  authMiddleware: MiddlewareHandler<AppContext>;
  passkeyListRateLimitMiddleware: MiddlewareHandler<AppContext>;
}

export function createAuthRoutes(options: AuthRoutesOptions) {
  const { auth, usersService, readinessService, authMiddleware, passkeyListRateLimitMiddleware } =
    options;
  const app = new Hono<AppContext>();

  // Better Auth handles sign-in/email, sign-up/email, sign-out,
  // forget-password, reset-password, get-session, etc.
  app.on(['POST', 'GET'], '/*', async (c, next) => {
    const path = new URL(c.req.url).pathname;
    const customPaths = [
      '/api/auth/me',
      '/api/auth/preferences',
      '/api/auth/passkey/list-user-passkeys',
    ];
    if (customPaths.includes(path) === true) {
      return next();
    }

    // The only registration gate: Better Auth has sign-up enabled. Its router
    // matches this path only literally (no trailing slash, no percent-encoding),
    // so no spelling reaches sign-up around the comparison. Every other auth
    // request stays a pure passthrough.
    if (path === '/api/auth/sign-up/email') {
      await usersService.assertSignupAllowed();
      const response = await auth.handler(c.req.raw);
      // The first account closes registration; /health/ready must not report it open for 5 s more.
      if (response.ok === true) {
        readinessService.resetCache();
      }
      return response;
    }

    return auth.handler(c.req.raw);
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

  return app;
}
