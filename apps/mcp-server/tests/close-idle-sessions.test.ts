import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeIdleSessions } from '../src/close-idle-sessions.js';
import { SESSION_IDLE_MS, type Session } from '../src/session.js';

function fakeSession(lastSeenAt: number) {
  const close = vi.fn().mockResolvedValue(undefined);
  const session = { transport: { close }, userId: 'u1', lastSeenAt } as unknown as Session;
  return { session, close };
}

describe('closeIdleSessions', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('closes and removes only sessions idle for longer than the limit', async () => {
    const idle = fakeSession(Date.now());
    const sessions = new Map<string, Session>([['idle', idle.session]]);

    vi.advanceTimersByTime(SESSION_IDLE_MS / 2);
    const active = fakeSession(Date.now());
    sessions.set('active', active.session);
    vi.advanceTimersByTime(SESSION_IDLE_MS / 2 + 1);

    expect(await closeIdleSessions(sessions)).toBe(1);
    expect([...sessions.keys()]).toEqual(['active']);
    expect(idle.close).toHaveBeenCalledOnce();
    expect(active.close).not.toHaveBeenCalled();
  });
});
