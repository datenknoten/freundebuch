import * as Sentry from '@sentry/sveltekit';
import { startSentryIfConfigured } from '$lib/sentry.js';

export const handleError = Sentry.handleErrorWithSentry();

/** Starts the readiness probe before the first render; Sentry starts when it answers, without delaying the page. */
export function init() {
  void startSentryIfConfigured();
}
