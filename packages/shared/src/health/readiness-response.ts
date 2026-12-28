import { type } from 'arktype';

/**
 * GET /health/ready answers this shape with 200 when ready and 503 otherwise.
 * Anonymous callers get only `status`, `signupEnabled`, `demoMode` and, when
 * browser error reporting is on, `sentryDsn` (a public key that the browser
 * needs to start Sentry). The dependency checks and `emailEnabled` are reserved
 * for requests from inside the container.
 */
export const ReadinessResponseSchema = type({
  status: "'ready' | 'not_ready'",
  'checks?': {
    db: 'boolean',
    authDb: 'boolean',
    uploads: 'boolean',
  },
  signupEnabled: 'boolean',
  demoMode: 'boolean',
  'sentryDsn?': 'string > 0',
  'emailEnabled?': 'boolean',
});

export type ReadinessResponse = typeof ReadinessResponseSchema.infer;
