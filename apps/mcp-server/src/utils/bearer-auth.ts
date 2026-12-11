import type { IncomingMessage } from 'node:http';
import type { Auth } from '@freundebuch/backend/lib/auth.js';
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
}

/**
 * Validate an `Authorization: Bearer <token>` header against the OAuth access
 * tokens issued by the co-located Better Auth authorization server.
 *
 * Returns undefined when the token is missing, unknown, or expired. getMcpSession
 * already rejects expired tokens; the local `accessTokenExpiresAt` check stays
 * as defense in depth against a library change.
 */
export async function verifyBearerToken(req: IncomingMessage, options: BearerAuthOptions) {
  const { auth, pool, logger } = options;
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ') !== true) {
    return undefined;
  }

  // Forward only the Authorization header — that is all getMcpSession reads.
  const headers = new Headers();
  headers.set('authorization', authHeader);

  let session: { userId?: string; accessTokenExpiresAt?: string | Date } | null;
  try {
    session = await auth.api.getMcpSession({ headers });
  } catch (err) {
    logger.warn({ err }, 'MCP bearer token verification failed');
    return undefined;
  }

  if (session?.userId === undefined || session.userId === '') {
    return undefined;
  }

  // Defense in depth: getMcpSession rejects expired tokens, but an undated or
  // expired row must never authenticate, whatever the library does.
  const expiresAt =
    session.accessTokenExpiresAt === undefined
      ? Number.NaN
      : new Date(session.accessTokenExpiresAt).getTime();
  if (Number.isFinite(expiresAt) === false || expiresAt <= Date.now()) {
    logger.warn('MCP bearer token missing expiry or expired');
    return undefined;
  }

  // The OAuth subject *is* the domain user id (ADR 0003); only the address for
  // the session log still needs a lookup.
  const result = await pool.query<{ email: string }>(
    'SELECT email FROM auth."user" WHERE id = $1 LIMIT 1',
    [session.userId],
  );
  const [row] = result.rows;
  if (row === undefined) {
    logger.warn({ userId: session.userId }, 'No user row for OAuth token subject');
    return undefined;
  }

  return { userId: session.userId, email: row.email } satisfies BearerAuthContext;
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
