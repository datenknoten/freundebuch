import { SESSION_IDLE_MS, type Session } from './session.js';

/**
 * Closes every session without a request for SESSION_IDLE_MS. Entries leave
 * the map before their transports close, so a request that races the sweep
 * opens a new session instead of reaching a closing one.
 */
export async function closeIdleSessions(sessions: Map<string, Session>, now = Date.now()) {
  const idle = [...sessions].filter(([, session]) => now - session.lastSeenAt > SESSION_IDLE_MS);
  for (const [sessionId] of idle) {
    sessions.delete(sessionId);
  }
  await Promise.allSettled(idle.map(([, session]) => session.transport.close()));
  return idle.length;
}
