import { hashOAuthSecret } from './hash-oauth-secret.js';

export interface HashedOAuthTokenRequest {
  /** Copy of the request with the client secret hashed. */
  request: Request;
  grantType: unknown;
  refreshToken: unknown;
}

/**
 * Rebuilds `Authorization: Basic` with a hashed secret. Better Auth decodes
 * both halves with decodeURIComponent, so they are encoded the same way.
 * Undefined when the header does not decode or carries no secret; the caller
 * then keeps the original header. Better Auth ignores Basic whenever the body
 * has a `client_secret`, and rejects a malformed header itself.
 */
function hashBasicCredentials(authorization: string) {
  const decoded = Buffer.from(authorization.slice('Basic '.length), 'base64').toString('utf8');
  const colonIndex = decoded.indexOf(':');
  if (colonIndex === -1) {
    return undefined;
  }
  let id: string;
  let secret: string;
  try {
    id = decodeURIComponent(decoded.slice(0, colonIndex));
    secret = decodeURIComponent(decoded.slice(colonIndex + 1));
  } catch {
    return undefined;
  }
  if (secret === '') {
    return undefined;
  }
  const credentials = `${encodeURIComponent(id)}:${encodeURIComponent(hashOAuthSecret(secret))}`;
  return `Basic ${Buffer.from(credentials, 'utf8').toString('base64')}`;
}

/**
 * Copies a token endpoint request with the presented client secret hashed.
 * Client secrets are stored as sha256 hex (see lib/oauth-secret-hashing.ts)
 * and Better Auth compares the presented value with the stored one, so the
 * secret must be hashed before Better Auth reads it.
 *
 * `body` is the already consumed request body. Returns undefined for a body
 * this function cannot parse; the caller then forwards the request unchanged
 * and Better Auth answers with its own error.
 */
export function hashOAuthTokenRequest(original: Request, body: string) {
  const headers = new Headers(original.headers);
  // The body length changes with the hashed secret.
  headers.delete('content-length');
  const contentType = (headers.get('content-type') ?? '').toLowerCase();

  let hashedBody: string;
  let grantType: unknown;
  let refreshToken: unknown;
  if (contentType.startsWith('application/x-www-form-urlencoded') === true) {
    const params = new URLSearchParams(body);
    const secret = params.get('client_secret');
    if (secret !== null && secret !== '') {
      params.set('client_secret', hashOAuthSecret(secret));
    }
    hashedBody = params.toString();
    grantType = params.get('grant_type') ?? undefined;
    refreshToken = params.get('refresh_token') ?? undefined;
  } else if (contentType.startsWith('application/json') === true) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(body);
    } catch {
      return undefined;
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed) === true) {
      return undefined;
    }
    const fields = parsed as Record<string, unknown>;
    if (typeof fields.client_secret === 'string' && fields.client_secret !== '') {
      fields.client_secret = hashOAuthSecret(fields.client_secret);
    }
    hashedBody = JSON.stringify(fields);
    grantType = fields.grant_type;
    refreshToken = fields.refresh_token;
  } else {
    return undefined;
  }

  const authorization = headers.get('authorization');
  if (authorization !== null && authorization.startsWith('Basic ') === true) {
    // An undecodable header must not cost the body secret its hashing.
    const hashedAuthorization = hashBasicCredentials(authorization);
    if (hashedAuthorization !== undefined) {
      headers.set('authorization', hashedAuthorization);
    }
  }

  const hashed: HashedOAuthTokenRequest = {
    request: new Request(original.url, { method: 'POST', headers, body: hashedBody }),
    grantType,
    refreshToken,
  };
  return hashed;
}
