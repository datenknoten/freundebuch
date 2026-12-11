import type * as Sentry from '@sentry/node';
import { redactSecretPaths } from './redact-secret-paths.js';
import { redactUrlAttributes } from './redact-url-attributes.js';

/**
 * Breadcrumbs are attached to *error* events, which pass through neither
 * `beforeSendLog` nor `beforeSendTransaction`. Sentry's HTTP instrumentation
 * records every outgoing request as a breadcrumb, so an unrelated exception
 * captured after a Telegram or Discord delivery ships the credential in
 * `data.url`, and one after a geocoder call ships the address in the query.
 * The SDK puts that query into `data['http.query']` (and the fragment into
 * `data['http.fragment']`), not into `data.url`, so the query attributes are
 * deleted as well as the URL cleaned.
 */
export function scrubBreadcrumb(crumb: Sentry.Breadcrumb) {
  redactUrlAttributes(crumb.data);
  // Messages are free text: only path credentials are redacted.
  if (typeof crumb.message === 'string') {
    crumb.message = redactSecretPaths(crumb.message);
  }
  return crumb;
}
