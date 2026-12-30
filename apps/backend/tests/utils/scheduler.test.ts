import type pg from 'pg';
import type { Logger } from 'pino';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../../src/config.js';
import { createCredentialKeyring } from '../../src/utils/credential-keyring.js';
import { setupNotificationScheduler } from '../../src/utils/setup-notification-scheduler.js';
import { TEST_ENV } from '../helpers/test-env.js';

const CONFIG = loadConfig({ ...TEST_ENV });
const KEYRING = createCredentialKeyring(CONFIG);

/**
 * The digest dispatcher, driven through the real cron seam.
 *
 * The invariant under test is at-most-once per day: the channel is claimed
 * *before* the message is sent, so a crash between the two drops today's
 * digest rather than re-sending it on the next tick. The previous order (send,
 * then mark) treated duplicates as the retry mechanism.
 *
 * `cron.schedule` is mocked to capture the callback instead of waiting a
 * minute, and the dispatcher because the scheduler options take no sender.
 * `vi.hoisted` is needed because `vi.mock` factories are hoisted above these
 * declarations and would otherwise read them in their temporal dead zone.
 */
function createMocks() {
  const scheduled: (() => Promise<void>)[] = [];
  function schedule(_expression: string, task: () => Promise<void>) {
    scheduled.push(task);
    return { stop: vi.fn(), start: vi.fn() };
  }
  return { scheduled, schedule, dispatchNotification: vi.fn() };
}

const mocks = vi.hoisted(createMocks);

vi.mock('node-cron', () => ({ default: { schedule: mocks.schedule } }));

vi.mock('../../src/services/external/notification-dispatcher.js', () => ({
  dispatchNotification: mocks.dispatchNotification,
}));

function silentLogger() {
  // The scheduler only logs at these four levels; a full pino instance adds nothing.
  return {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  } as unknown as Logger;
}

function fakePool(query: (text: string) => Promise<{ rows: unknown[] }>) {
  // The dispatcher only calls pool.query; the fake covers exactly that surface.
  return { query: vi.fn(query) } as unknown as pg.Pool;
}

/** One channel due right now, so the dispatcher has something to claim. */
const DUE_CHANNEL = {
  id: 1,
  external_id: '11111111-1111-4111-8111-111111111111',
  user_external_id: '22222222-2222-4222-8222-222222222222',
  platform: 'telegram',
  telegram_bot_token: 'token',
  telegram_chat_id: 'chat',
  matrix_homeserver: null,
  matrix_access_token: null,
  matrix_room_id: null,
  discord_webhook_url: null,
  lookahead_days: 14,
  user_language: 'de',
};

const UPCOMING_DATE = {
  external_id: '33333333-3333-4333-8333-333333333333',
  friend_display_name: 'Alice',
  label: 'Geburtstag',
  date_value: '2026-09-10',
  days_until: 4,
  date_month: 9,
  date_day: 10,
  is_year_known: false,
  friend_external_id: '44444444-4444-4444-8444-444444444444',
  friend_photo_thumbnail_url: null,
};

function failQuery() {
  return Promise.reject(new Error('connection terminated'));
}

describe('setupNotificationScheduler', () => {
  /** SQL text in call order, so ordering assertions are possible. */
  let statements: string[];

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.scheduled.length = 0;
    statements = [];
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function poolFor(isClaimWon: boolean) {
    async function query(text: string) {
      statements.push(text);
      if (text.includes('UPDATE system.notification_channels') === true) {
        return { rows: isClaimWon === true ? [{ id: DUE_CHANNEL.id }] : [] };
      }
      if (text.includes('system.notification_channels') === true) {
        return { rows: [DUE_CHANNEL] };
      }
      if (text.includes('friend_dates') === true) {
        return { rows: [UPCOMING_DATE] };
      }
      return { rows: [] };
    }
    return fakePool(query);
  }

  async function runOneTick(pool: pg.Pool) {
    setupNotificationScheduler({
      pool: pool,
      logger: silentLogger(),
      credentialKeyring: KEYRING,
      config: CONFIG,
    });
    expect(mocks.scheduled).toHaveLength(1);
    await mocks.scheduled[0]?.();
  }

  it('claims the channel before sending, and sends when the claim wins', async () => {
    await runOneTick(poolFor(true));

    expect(mocks.dispatchNotification).toHaveBeenCalledTimes(1);

    const claimAt = statements.findIndex((sql) =>
      sql.includes('UPDATE system.notification_channels'),
    );
    const datesAt = statements.findIndex((sql) => sql.includes('friend_dates'));
    expect(claimAt).toBeGreaterThanOrEqual(0);
    // The dates query is the first thing the send path does, so the claim
    // preceding it is what "claim before send" means in call order.
    expect(claimAt).toBeLessThan(datesAt);
  });

  it('sends nothing when another tick already claimed the channel today', async () => {
    await runOneTick(poolFor(false));

    expect(mocks.dispatchNotification).not.toHaveBeenCalled();
    // It must also stop before doing the work the send would have needed.
    expect(statements.some((sql) => sql.includes('friend_dates'))).toBe(false);
  });

  it('skips a tick while the previous dispatch is still in flight', async () => {
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });

    async function query(text: string) {
      statements.push(text);
      if (text.includes('system.notification_channels') === true) {
        await gate;
        return { rows: [] };
      }
      return { rows: [] };
    }
    const logger = silentLogger();

    setupNotificationScheduler({
      pool: fakePool(query),
      logger: logger,
      credentialKeyring: KEYRING,
      config: CONFIG,
    });
    const first = mocks.scheduled[0]?.();
    // Second tick arrives while the first is blocked on the query.
    await mocks.scheduled[0]?.();

    expect(logger.warn).toHaveBeenCalledWith(
      'Notification dispatch still running from a previous tick, skipping',
    );

    release?.();
    await first;
  });

  it('reports a failed channel query and dispatches nothing', async () => {
    const logger = silentLogger();

    setupNotificationScheduler({
      pool: fakePool(failQuery),
      logger: logger,
      credentialKeyring: KEYRING,
      config: CONFIG,
    });
    // A broken query must not throw out of the cron callback: an unhandled
    // rejection there would take the scheduler down for every later tick.
    await expect(mocks.scheduled[0]?.()).resolves.toBeUndefined();

    expect(mocks.dispatchNotification).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalled();
  });
});
