/**
 * The one way a frontend test replaces `fetch` and builds its answers.
 */
import { vi } from 'vitest';

type FetchHandler = (input: RequestInfo | URL, init?: RequestInit) => Response | Promise<Response>;

/** Replace the global `fetch` with a mock that answers through `handler`. */
export function stubFetch(handler: FetchHandler) {
  const fetchMock = vi.fn(handler);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** Undo {@link stubFetch}. Vitest can only restore all stubbed globals at once. */
export function restoreFetch() {
  vi.unstubAllGlobals();
}

export function jsonResponse(body: unknown, init?: ResponseInit) {
  const headers = new Headers(init?.headers);
  headers.set('content-type', 'application/json');
  return new Response(JSON.stringify(body), { ...init, headers });
}

export function unauthorizedResponse() {
  return jsonResponse({ error: 'Unauthorized', code: 'UNAUTHORIZED' }, { status: 401 });
}

export function nonJsonResponse(text: string, status = 200) {
  return new Response(text, { status });
}
