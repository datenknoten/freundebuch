import { redactSecretPaths } from './redact-secret-paths.js';

// Query strings and fragments carry search terms (`/api/friends/search?q=`)
// and geocoder input (street, city, postal code of a friend's address).
const QUERY_OR_FRAGMENT = /[?#]\S*/g;

/**
 * Redacts path credentials and drops the query and fragment of every URL in
 * the value. Span descriptions are `"<METHOD> <url>"`, so the value need not
 * be a bare URL. Not for free text: it would cut a sentence at any `?`.
 */
export function redactUrl(value: string) {
  return redactSecretPaths(value).replace(QUERY_OR_FRAGMENT, '');
}
