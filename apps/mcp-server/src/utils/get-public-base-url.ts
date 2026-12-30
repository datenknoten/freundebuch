import type { IncomingMessage } from 'node:http';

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
