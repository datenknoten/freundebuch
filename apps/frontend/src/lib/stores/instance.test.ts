import { createRootLogger } from '@datenknoten/kit/logger';
import { get } from 'svelte/store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InstanceStore } from './instance.js';

vi.mock('$app/environment', () => ({ browser: true }));

const fetchMock = vi.fn<typeof fetch>();

const READINESS = {
  status: 'ready',
  checks: { db: true, authDb: true, uploads: true },
  signupEnabled: false,
  demoMode: false,
  emailEnabled: true,
};

function createStore() {
  return new InstanceStore({ logger: createRootLogger({ LOG_LEVEL: 'silent' }) });
}

type Capability = 'signupEnabled' | 'demoMode' | 'sentryEnabled';

/** Subscribes until the probe settled and returns the published value. */
async function settled(store: InstanceStore, capability: Capability) {
  const unsubscribe = store[capability].subscribe(() => undefined);
  await store.load();
  const value = get(store[capability]);
  unsubscribe();
  return value;
}

describe('InstanceStore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('signupEnabled', () => {
    it('publishes the flag of the readiness probe, also from a 503', async () => {
      fetchMock.mockResolvedValueOnce(
        new Response(JSON.stringify({ ...READINESS, status: 'not_ready' }), { status: 503 }),
      );

      await expect(settled(createStore(), 'signupEnabled')).resolves.toBe(false);
    });
  });

  describe('demoMode', () => {
    it('publishes the flag of the readiness probe', async () => {
      fetchMock.mockResolvedValueOnce(
        new Response(JSON.stringify({ ...READINESS, demoMode: true })),
      );

      await expect(settled(createStore(), 'demoMode')).resolves.toBe(true);
    });
  });

  describe('sentryEnabled', () => {
    it('is on when the probe reports a DSN', async () => {
      fetchMock.mockResolvedValueOnce(
        new Response(JSON.stringify({ ...READINESS, sentryDsn: 'https://key@sentry.test/1' })),
      );

      await expect(settled(createStore(), 'sentryEnabled')).resolves.toBe(true);
    });

    it('stays off without a DSN', async () => {
      fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(READINESS)));

      await expect(settled(createStore(), 'sentryEnabled')).resolves.toBe(false);
    });
  });

  describe('load', () => {
    it('keeps sign-up open and the rest off when the probe answers a malformed body', async () => {
      fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ signupEnabled: 'no' })));

      await expect(createStore().load()).resolves.toEqual({
        signupEnabled: true,
        demoMode: false,
        sentryDsn: undefined,
      });
    });

    it('probes once for every readable of the page', async () => {
      fetchMock.mockResolvedValueOnce(
        new Response(JSON.stringify({ ...READINESS, demoMode: true })),
      );
      const store = createStore();

      await expect(settled(store, 'signupEnabled')).resolves.toBe(false);
      await expect(settled(store, 'demoMode')).resolves.toBe(true);
      await expect(settled(store, 'sentryEnabled')).resolves.toBe(false);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });
});
