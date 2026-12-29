import * as Sentry from '@sentry/sveltekit';
import { dev } from '$app/environment';
import { probeInstance } from './instance-probe.js';

function startSentry(dsn: string) {
  Sentry.init({
    dsn,
    environment: dev === true ? 'development' : 'production',
    release: __APP_VERSION__,

    // Same-origin tunnel through the backend, because ad blockers drop requests to Sentry's hosts.
    tunnel: '/api/sentry-tunnel',

    tracesSampleRate: 1.0,
    replaysSessionSampleRate: 0.1,
    replaysOnErrorSampleRate: 1.0,

    integrations: [
      Sentry.replayIntegration(),
      Sentry.browserTracingIntegration({
        instrumentNavigation: true,
        instrumentPageLoad: true,
      }),
    ],

    // Adds sentry-trace and baggage headers to these outgoing requests for distributed tracing
    tracePropagationTargets: [
      // Same origin: production serves frontend and backend on one domain
      /^\/api\//,
      /^http:\/\/localhost:3000/,
      /^http:\/\/localhost:5173\/api/,
    ],
  });
}

/** Starts browser Sentry once, and only when the operator set SENTRY_TUNNEL_DSN on the backend. */
export async function startSentryIfConfigured() {
  const result = await probeInstance();
  if (
    result.ok === false ||
    result.info.sentryDsn === undefined ||
    Sentry.isInitialized() === true
  ) {
    return;
  }
  startSentry(result.info.sentryDsn);
}
