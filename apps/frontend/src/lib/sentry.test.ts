import * as Sentry from '@sentry/sveltekit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { probeInstance } from './instance-probe.js';
import { startSentryIfConfigured } from './sentry.js';

vi.mock('@sentry/sveltekit', () => ({
  init: vi.fn(),
  isInitialized: vi.fn(),
  replayIntegration: vi.fn(),
  browserTracingIntegration: vi.fn(),
}));
vi.mock('$app/environment', () => ({ dev: false, browser: true }));
vi.mock('$lib/instance-probe.js', () => ({ probeInstance: vi.fn() }));

const DSN = 'https://key@sentry.test/1';

function probeAnswers(sentryDsn: string | undefined) {
  vi.mocked(probeInstance).mockResolvedValue({
    ok: true,
    info: { signupEnabled: true, demoMode: false, sentryDsn },
  });
}

describe('startSentryIfConfigured', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(Sentry.isInitialized).mockReturnValue(false);
  });

  it('starts Sentry through the tunnel with the DSN of the instance', async () => {
    probeAnswers(DSN);

    await startSentryIfConfigured();

    expect(Sentry.init).toHaveBeenCalledOnce();
    expect(Sentry.init).toHaveBeenCalledWith(
      expect.objectContaining({ dsn: DSN, tunnel: '/api/sentry-tunnel' }),
    );
  });

  it('stays off without a DSN', async () => {
    probeAnswers(undefined);

    await startSentryIfConfigured();

    expect(Sentry.init).not.toHaveBeenCalled();
  });

  it('stays off when the probe fails', async () => {
    vi.mocked(probeInstance).mockResolvedValue({ ok: false, error: new TypeError('network') });

    await startSentryIfConfigured();

    expect(Sentry.init).not.toHaveBeenCalled();
  });

  it('does not start a second time', async () => {
    probeAnswers(DSN);
    vi.mocked(Sentry.isInitialized).mockReturnValue(true);

    await startSentryIfConfigured();

    expect(Sentry.init).not.toHaveBeenCalled();
  });
});
