import { MAX_SESSIONS_PER_USER, type Session } from './session.js';

/**
 * Makes room for one more session of `userId`: when the user already holds
 * MAX_SESSIONS_PER_USER sessions, the least recently used one is closed.
 */
export async function closeOldestSessionIfFull(sessions: Map<string, Session>, userId: string) {
  let count = 0;
  let oldest: [string, Session] | undefined;
  for (const entry of sessions) {
    const [, session] = entry;
    if (session.userId !== userId) {
      continue;
    }
    count += 1;
    if (oldest === undefined || session.lastSeenAt < oldest[1].lastSeenAt) {
      oldest = entry;
    }
  }
  if (count < MAX_SESSIONS_PER_USER || oldest === undefined) {
    return;
  }

  const [sessionId, session] = oldest;
  sessions.delete(sessionId);
  await session.transport.close();
}
