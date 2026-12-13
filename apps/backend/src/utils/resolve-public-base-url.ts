import type { AuthConfig } from '../lib/auth.js';

/** Public origin of the deployment; FRONTEND_URL equals it in production. */
export function resolvePublicBaseUrl(config: Pick<AuthConfig, 'BETTER_AUTH_URL' | 'FRONTEND_URL'>) {
  return config.BETTER_AUTH_URL ?? config.FRONTEND_URL;
}
