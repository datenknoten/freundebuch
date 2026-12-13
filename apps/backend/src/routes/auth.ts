import { type PreferencesResponse, UserPreferencesSchema } from '@freundebuch/shared/index.js';
import { Hono, type MiddlewareHandler } from 'hono';
import type { Auth } from '../lib/auth.js';
import { getAuthUser } from '../middleware/auth.js';
import type { UsersService } from '../services/users.service.js';
import type { AppContext } from '../types/context.js';
import { parseBody } from '../utils/parse-body.js';

export interface AuthRoutesOptions {
  auth: Auth;
  usersService: UsersService;
  authMiddleware: MiddlewareHandler<AppContext>;
  passkeyListRateLimitMiddleware: MiddlewareHandler<AppContext>;
}

export function createAuthRoutes(options: AuthRoutesOptions) {
  const { auth, usersService, authMiddleware, passkeyListRateLimitMiddleware } = options;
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

    // Registration gate for private instances. Better Auth's `disableSignUp`
    // answers 400; this gate runs first so the client gets the documented 403
    // SIGNUP_DISABLED. The gate is checked only for that one path, so every other
    // auth request stays a pure passthrough.
    if (path === '/api/auth/sign-up/email') {
      usersService.assertSignupAllowed();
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
