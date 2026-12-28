import { parseWith } from '@datenknoten/kit/schema';
import type { Logger } from 'pino';
import { type Readable, readable } from 'svelte/store';
import { browser } from '$app/environment';
import { ReadinessResponseSchema } from '$shared';

export interface InstanceStoreOptions {
  logger: Logger;
}

export interface InstanceInfo {
  signupEnabled: boolean;
  demoMode: boolean;
  /** The public DSN for browser Sentry; undefined when the operator did not turn it on. */
  sentryDsn: string | undefined;
}

const DEFAULT_INFO: InstanceInfo = { signupEnabled: true, demoMode: false, sentryDsn: undefined };

/**
 * Instance capabilities, read from the backend readiness probe: whether registration is open,
 * whether this is a public demo, and whether the browser reports errors to Sentry.
 *
 * The probe runs at most once per page session and never on the server. When it cannot be read,
 * the register link stays (the backend remains the authority), and the demo banner and Sentry
 * stay off.
 */
export class InstanceStore {
  public readonly signupEnabled: Readable<boolean>;
  public readonly demoMode: Readable<boolean>;
  public readonly sentryEnabled: Readable<boolean>;
  private readonly logger: Logger;
  private info: Promise<InstanceInfo> | undefined;

  public constructor(options: InstanceStoreOptions) {
    this.logger = options.logger;
    this.signupEnabled = this.capability(true, (info) => info.signupEnabled);
    this.demoMode = this.capability(false, (info) => info.demoMode);
    this.sentryEnabled = this.capability(false, (info) => info.sentryDsn !== undefined);
  }

  public load() {
    if (browser === false) {
      return Promise.resolve(DEFAULT_INFO);
    }
    this.info ??= this.probe();
    return this.info;
  }

  /** A readable that starts with `initial` and publishes the picked flag once the probe settled. */
  private capability(initial: boolean, pick: (info: InstanceInfo) => boolean) {
    const load = this.load.bind(this);
    async function publish(set: (value: boolean) => void) {
      set(pick(await load()));
    }
    return readable(initial, (set) => void publish(set));
  }

  private async probe() {
    try {
      // A 503 (not ready) still carries the capabilities, so the status is not checked.
      const response = await fetch('/health/ready', { credentials: 'omit' });
      const readiness = parseWith(ReadinessResponseSchema, await response.json());
      const info: InstanceInfo = {
        signupEnabled: readiness.signupEnabled,
        demoMode: readiness.demoMode,
        sentryDsn: readiness.sentryDsn,
      };
      return info;
    } catch (err) {
      this.logger.warn({ err }, 'Failed to read the instance readiness');
      return DEFAULT_INFO;
    }
  }
}
