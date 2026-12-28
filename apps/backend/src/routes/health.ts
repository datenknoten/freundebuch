import { createRequire } from 'node:module';
import type { ReadinessResponse } from '@freundebuch/shared/index.js';
import { Hono } from 'hono';
import type { ReadinessService } from '../services/readiness.service.js';
import type { AppContext } from '../types/context.js';
import { isInternalRequest } from '../utils/is-internal-request.js';

const require = createRequire(import.meta.url);
// biome-ignore lint/correctness/useImportExtensions: package.json is correct, not package.js
const pkg: Record<string, unknown> = require('../../package.json');
const RELEASE = typeof pkg.version === 'string' ? pkg.version : 'unknown';

/** GET /health — liveness. The release is only shown to internal callers. */
interface LivenessResponse {
  status: 'ok';
  release?: string;
}

export interface HealthRoutesOptions {
  readinessService: ReadinessService;
}

export function createHealthRoutes(options: HealthRoutesOptions) {
  const { readinessService } = options;
  const health = new Hono<AppContext>();

  /**
   * Liveness: is the process up and serving? Deliberately does not touch the
   * database — this is what the container HEALTHCHECK used to hit, and a database
   * blip must not get a perfectly healthy process restarted. Use /health/ready
   * for dependency state.
   *
   * Both endpoints are public through nginx. Anonymous callers learn only what
   * the frontend needs: the status, whether sign-up is open, whether this is a
   * demo, and the browser's Sentry DSN when one is set. The exact release, the
   * dependency checks and whether mail is configured stay visible from inside
   * the container only.
   */
  health.get('/', (c) => {
    const body: LivenessResponse =
      isInternalRequest(c) === true ? { status: 'ok', release: RELEASE } : { status: 'ok' };
    return c.json(body);
  });

  health.get('/ready', async (c) => {
    const readiness = await readinessService.getReadiness();
    const status = readiness.status === 'ready' ? 200 : 503;

    if (isInternalRequest(c) === true) {
      return c.json(readiness, status);
    }
    const body: ReadinessResponse = {
      status: readiness.status,
      signupEnabled: readiness.signupEnabled,
      demoMode: readiness.demoMode,
      ...(readiness.sentryDsn !== undefined ? { sentryDsn: readiness.sentryDsn } : {}),
    };
    return c.json(body, status);
  });

  return health;
}
