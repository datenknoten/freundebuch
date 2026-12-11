import { createHash } from 'node:crypto';

/**
 * The stored form of an OAuth access token, refresh token or client secret:
 * full sha256 hex. The values are 32 random characters, so an unsalted fast
 * hash is enough; it only has to make a leaked row useless.
 */
export function hashOAuthSecret(value: string) {
  return createHash('sha256').update(value).digest('hex');
}
