import { ConfigurationError, ValidationError } from '@datenknoten/kit';
import { parseJson } from '@datenknoten/kit/schema';
import { type } from 'arktype';
import { Hono, type MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { ExternalServiceError } from '../errors/external-service.error.js';
import type { AppContext } from '../types/context.js';

// Cap the forwarded envelope size — this endpoint is unauthenticated.
const MAX_ENVELOPE_BYTES = 1_000_000; // 1 MB

// A slow upstream must not tie up the backend on an unauthenticated route.
const UPSTREAM_TIMEOUT_MS = 10_000;

const EnvelopeHeaderSchema = type({ 'dsn?': 'string' });

// Allowed Sentry ingest hosts: only official Sentry domains are forwarded, to
// prevent SSRF.
const ALLOWED_SENTRY_HOST_SUFFIXES = [
  '.ingest.sentry.io',
  '.ingest.us.sentry.io',
  '.ingest.de.sentry.io',
];

function isAllowedSentryHost(hostname: string) {
  const normalizedHost = hostname.toLowerCase();
  return ALLOWED_SENTRY_HOST_SUFFIXES.some((suffix) => normalizedHost.endsWith(suffix));
}

/** The parts of a DSN that identify one Sentry project. */
interface SentryProject {
  host: string;
  projectId: string;
  publicKey: string;
}

function parseDsn(value: string) {
  const dsn = new URL(value);
  const project: SentryProject = {
    host: dsn.host,
    projectId: dsn.pathname.replace('/', ''),
    publicKey: dsn.username,
  };
  return project;
}

export interface SentryTunnelRoutesOptions {
  rateLimitMiddleware: MiddlewareHandler<AppContext>;
  /** The frontend's public DSN; the only project the tunnel forwards to. */
  tunnelDsn: string | undefined;
}

export function createSentryTunnelRoutes(options: SentryTunnelRoutesOptions) {
  const { rateLimitMiddleware, tunnelDsn } = options;
  const sentryTunnelRoutes = new Hono<AppContext>();

  // Without a configured DSN the tunnel would relay envelopes to any Sentry
  // project: a free relay for anyone. It is off instead.
  if (tunnelDsn === undefined || tunnelDsn === '') {
    sentryTunnelRoutes.post('/', (c) => c.json({ error: 'Not Found' }, 404));
    return sentryTunnelRoutes;
  }

  let pinned: SentryProject;
  try {
    pinned = parseDsn(tunnelDsn);
  } catch {
    throw new ConfigurationError('SENTRY_TUNNEL_DSN is not a valid URL');
  }

  // A DSN for another host would turn the tunnel into a relay to that host.
  if (
    isAllowedSentryHost(pinned.host) === false ||
    /^\d+$/.test(pinned.projectId) === false ||
    pinned.publicKey === ''
  ) {
    throw new ConfigurationError(
      'SENTRY_TUNNEL_DSN must be a Sentry ingest DSN with a public key and a numeric project id',
    );
  }

  // Proxies Sentry events from the frontend through this origin, so ad blockers
  // that block direct Sentry requests do not drop them. The DSN is public
  // (GET /health/ready publishes it); the tunnel forwards envelopes only for
  // the pinned project.
  sentryTunnelRoutes.post(
    '/',
    rateLimitMiddleware,
    bodyLimit({
      maxSize: MAX_ENVELOPE_BYTES,
      onError(c) {
        return c.json({ error: 'Envelope too large' }, 413);
      },
    }),
    async (c) => {
      const logger = c.get('logger');
      const envelope = await c.req.text();
      const [headerLine = ''] = envelope.split('\n');
      const header = parseJson(EnvelopeHeaderSchema, headerLine);

      if (header.dsn === undefined || header.dsn === '') {
        throw new ValidationError('Missing or invalid DSN');
      }

      let dsn: SentryProject;
      try {
        dsn = parseDsn(header.dsn);
      } catch {
        throw new ValidationError('Invalid DSN URL');
      }

      // SECURITY: Validate that the DSN host is an allowed Sentry domain
      // This prevents SSRF attacks where an attacker could make the server
      // send requests to arbitrary URLs
      if (isAllowedSentryHost(dsn.host) === false) {
        logger.warn({ host: dsn.host }, 'Rejected Sentry tunnel request to non-allowed host');
        throw new ValidationError('Invalid Sentry host');
      }

      if (dsn.projectId === '' || /^\d+$/.test(dsn.projectId) === false) {
        throw new ValidationError('Invalid project ID');
      }

      // Only this deployment's own project: anything else would make the
      // backend a relay for other people's Sentry traffic.
      if (
        dsn.host !== pinned.host ||
        dsn.projectId !== pinned.projectId ||
        dsn.publicKey !== pinned.publicKey
      ) {
        throw new ValidationError('DSN not allowed');
      }

      const sentryIngestUrl = `https://${pinned.host}/api/${pinned.projectId}/envelope/`;

      let response: Response;
      try {
        response = await fetch(sentryIngestUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-sentry-envelope',
          },
          body: envelope,
          signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
          redirect: 'manual',
        });
      } catch {
        throw new ExternalServiceError('Sentry', 'Failed to tunnel Sentry request');
      }

      if (response.ok === true) {
        return c.json({ success: true }, 200);
      }

      // Pass an upstream 4xx through as-is (preserving e.g. 429 rate limiting),
      // and collapse upstream 5xx and redirects to 502 (a bad gateway from our
      // perspective; redirects are never followed).
      logger.warn({ upstreamStatus: response.status }, 'Sentry upstream rejected envelope');
      // What remains below 500 is an upstream 4xx, and every 4xx carries a body.
      const status: ContentfulStatusCode =
        response.status >= 500 || response.status < 400
          ? 502
          : (response.status as ContentfulStatusCode);
      return c.json({ success: false, error: 'Sentry rejected the envelope' }, status);
    },
  );

  return sentryTunnelRoutes;
}
