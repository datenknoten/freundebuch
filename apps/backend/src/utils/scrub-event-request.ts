import type * as Sentry from '@sentry/node';
import { redactUrl } from './redact-url.js';

/**
 * Error and transaction events both carry the incoming request. Its query
 * string holds search terms (friend names, emails, phone numbers) and its
 * body holds whatever the user submitted; neither may leave the process.
 */
export function scrubEventRequest(event: Sentry.Event) {
  if (event.request === undefined) {
    return;
  }
  if (typeof event.request.url === 'string') {
    event.request.url = redactUrl(event.request.url);
  }
  delete event.request.query_string;
  delete event.request.data;
}
