import { type Context, Hono } from 'hono';
import type { Auth } from '../lib/auth.js';
import type { AppContext } from '../types/context.js';

export interface OAuthDiscoveryRoutesOptions {
  auth: Auth;
}

/**
 * RFC 9728 / RFC 8414 documents at the origin root. Better Auth answers them
 * in its onRequest hook by absolute path (outside /api/auth), so the request
 * reaches it unchanged.
 */
export function createOAuthDiscoveryRoutes(options: OAuthDiscoveryRoutesOptions) {
  const { auth } = options;
  const app = new Hono<AppContext>();
  function forward(c: Context<AppContext>) {
    return auth.handler(c.req.raw);
  }
  app.get('/oauth-protected-resource', forward);
  app.get('/oauth-protected-resource/mcp', forward);
  app.get('/oauth-authorization-server/api/auth', forward);
  return app;
}
