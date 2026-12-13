import type { IncomingMessage } from 'node:http';
import type { Auth } from '@freundebuch/backend/lib/auth.js';
import { createLocalJWKSet, jwtVerify } from 'jose';
import type pg from 'pg';
import type { Logger } from 'pino';

export interface BearerAuthContext {
  /** The user's single identity: auth."user".id = auth.users.external_id. */
  userId: string;
  email: string;
}

export interface BearerAuthOptions {
  auth: Auth;
  /** Shared pg pool, for the email of the token's subject. */
  pool: pg.Pool;
  logger: Logger;
  /** Expected `iss` and `aud` of the access token. */
  oauth: { issuer: string; audience: string };
}

/**
 * Validate an `Authorization: Bearer <token>` header as a JWT access token of
 * the co-located Better Auth authorization server.
 *
 * The check is local: signature against the JWKS in auth.jwks, issuer,
 * audience, `typ` and expiry. It cannot see revocations, so the authorization
 * server limits access tokens to 15 minutes. Returns undefined when the token
 * is missing, malformed, opaque, expired or for another audience.
 */
export async function verifyBearerToken(req: IncomingMessage, options: BearerAuthOptions) {
  const { auth, pool, logger, oauth } = options;
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ') !== true) {
    return undefined;
  }
  const token = authHeader.slice('Bearer '.length).trim();

  let userId: string;
  try {
    // One key-set read per request: keys live in auth.jwks and rotate rarely.
    const keys = createLocalJWKSet(await auth.api.getJwks());
    const { payload } = await jwtVerify(token, keys, {
      issuer: oauth.issuer,
      audience: oauth.audience,
      typ: 'at+jwt',
      requiredClaims: ['sub', 'azp', 'exp'],
    });
    if (typeof payload.sub !== 'string' || payload.sub === '') {
      return undefined;
    }
    userId = payload.sub;
  } catch (err) {
    logger.warn({ err }, 'MCP bearer token rejected');
    return undefined;
  }

  // The OAuth subject *is* the domain user id (ADR 0003); only the address for
  // the session log still needs a lookup. The lookup also rejects tokens whose
  // subject is a client (client-credentials grant).
  const result = await pool.query<{ email: string }>(
    'SELECT email FROM auth."user" WHERE id = $1 LIMIT 1',
    [userId],
  );
  const [row] = result.rows;
  if (row === undefined) {
    logger.warn({ userId }, 'No user row for OAuth token subject');
    return undefined;
  }

  return { userId, email: row.email } satisfies BearerAuthContext;
}

/**
 * Build the public origin of this deployment for the RFC 9728 protected-resource
 * metadata URL. Prefer the configured BETTER_AUTH_URL (so it matches the OAuth
 * issuer exactly); otherwise derive it from the proxy headers nginx sets.
 */
export function getPublicBaseUrl(req: IncomingMessage, configuredBaseUrl?: string) {
  if (configuredBaseUrl !== undefined && configuredBaseUrl !== '') {
    return configuredBaseUrl.replace(/\/+$/, '');
  }
  const proto = firstNonEmpty(req.headers['x-forwarded-proto']) ?? 'https';
  const host =
    firstNonEmpty(req.headers['x-forwarded-host']) ??
    firstNonEmpty(req.headers.host) ??
    'localhost';
  // Only the first proto value is meaningful if a comma-joined list slips through.
  const scheme = (proto.split(',')[0] ?? proto).trim();
  return `${scheme}://${host}`;
}

function firstNonEmpty(value: string | string[] | undefined) {
  if (typeof value === 'string' && value !== '') {
    return value;
  }
  return undefined;
}
