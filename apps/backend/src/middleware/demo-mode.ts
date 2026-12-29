import type { Context, Next } from 'hono';
import { DemoModeError } from '../errors/demo-mode.error.js';
import type { AppContext } from '../types/context.js';

interface BlockedRequest {
  /** 'any' for Better Auth: some of its endpoints that change state answer GET. */
  methods: 'any' | readonly string[];
  path: RegExp;
}

/**
 * Every visitor of a public demo shares one account. Blocked is what would lock
 * the others out of it (credentials, sessions), registration and the session
 * list, which shows the browsers and sign-in times of other visitors, and what
 * would reach third parties (notification channels) or store arbitrary files
 * (photos). Sign-in, sign-out, app passwords, preferences and all friend,
 * circle and encounter data stay allowed, because visitors must be able to try
 * the product; the regular reset clears those.
 */
const BLOCKED_REQUESTS: readonly BlockedRequest[] = [
  {
    methods: 'any',
    path: /^\/api\/auth\/(sign-up\/email|change-password|change-email|update-user|delete-user(\/.*)?|list-sessions|revoke-session|revoke-sessions|revoke-other-sessions|request-password-reset|reset-password(\/.*)?|send-verification-email)$/,
  },
  {
    methods: 'any',
    path: /^\/api\/auth\/passkey\/(generate-register-options|verify-registration|register|delete-passkey|update-passkey)$/,
  },
  { methods: ['POST'], path: /^\/api\/notification-channels$/ },
  { methods: ['PUT'], path: /^\/api\/notification-channels\/[^/]+$/ },
  { methods: ['POST'], path: /^\/api\/notification-channels\/[^/]+\/test$/ },
  { methods: ['POST'], path: /^\/api\/friends\/[^/]+\/photo$/ },
];

function isBlocked(method: string, path: string) {
  return BLOCKED_REQUESTS.some(
    (blocked) =>
      (blocked.methods === 'any' || blocked.methods.includes(method) === true) &&
      blocked.path.test(path) === true,
  );
}

/** Answers 403 DEMO_MODE for the requests in BLOCKED_REQUESTS. Mounted only when DEMO_MODE is set. */
export async function demoModeMiddleware(c: Context<AppContext>, next: Next) {
  if (isBlocked(c.req.method, c.req.path.replace(/\/+$/, '')) === true) {
    throw new DemoModeError();
  }
  await next();
}
