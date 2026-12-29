import { createRootLogger } from '@datenknoten/kit/logger';
import { get } from 'svelte/store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetInstanceProbe } from '../instance-probe.js';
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
    // The probe is shared by the whole module, not by one store.
    resetInstanceProbe();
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

    it('hides sign-up and leaves Sentry unknown while the probe runs', () => {
      fetchMock.mockReturnValueOnce(new Promise(() => undefined));
      const store = createStore();
      const unsubscribe = store.signupEnabled.subscribe(() => undefined);

      expect(get(store.signupEnabled)).toBe(false);
      expect(get(store.sentryEnabled)).toBeUndefined();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      unsubscribe();
    });

    it('shows sign-up and leaves Sentry unknown when the probe fails', async () => {
      fetchMock.mockRejectedValueOnce(new TypeError('network'));
      const store = createStore();

      await expect(settled(store, 'signupEnabled')).resolves.toBe(true);
      await expect(settled(store, 'sentryEnabled')).resolves.toBeUndefined();
      await expect(store.load()).resolves.toEqual({
        signupEnabled: true,
        demoMode: false,
        sentryDsn: undefined,
      });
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
    it('resolves the DSN of the probe', async () => {
      fetchMock.mockResolvedValueOnce(
        new Response(JSON.stringify({ ...READINESS, sentryDsn: 'https://key@sentry.test/1' })),
      );

      await expect(createStore().load()).resolves.toMatchObject({
        sentryDsn: 'https://key@sentry.test/1',
      });
    });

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

  describe('refresh', () => {
    it('asks the backend again and publishes the new answer', async () => {
      fetchMock
        .mockResolvedValueOnce(new Response(JSON.stringify({ ...READINESS, signupEnabled: true })))
        .mockResolvedValueOnce(new Response(JSON.stringify(READINESS)));
      const store = createStore();
      const unsubscribe = store.signupEnabled.subscribe(() => undefined);
      await store.load();
      expect(get(store.signupEnabled)).toBe(true);

      await store.refresh();

      expect(get(store.signupEnabled)).toBe(false);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      unsubscribe();
    });
  });
});
