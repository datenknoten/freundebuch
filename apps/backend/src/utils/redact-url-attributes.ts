import { redactUrl } from './redact-url.js';

// Span attributes that hold a URL or a path with its query (old and new
// OpenTelemetry semantic conventions).
const URL_ATTRIBUTES = ['http.url', 'url', 'url.full', 'url.path', 'http.target'];
// Span and breadcrumb attributes that hold only the query string or the
// fragment.
const QUERY_ATTRIBUTES = ['url.query', 'http.query', 'http.fragment'];

export function redactUrlAttributes(data: Record<string, unknown> | undefined) {
  if (data === undefined) {
    return;
  }
  for (const key of URL_ATTRIBUTES) {
    const value = data[key];
    if (typeof value === 'string') {
      data[key] = redactUrl(value);
    }
  }
  for (const key of QUERY_ATTRIBUTES) {
    delete data[key];
  }
}
