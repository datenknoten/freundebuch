import type { Logger } from 'pino';
import { derived, type Readable, type Writable, writable } from 'svelte/store';
import { browser } from '$app/environment';
import { type InstanceInfo, probeInstance, resetInstanceProbe } from '../instance-probe.js';

export interface InstanceStoreOptions {
  logger: Logger;
}

type ProbeState = 'pending' | 'failed' | InstanceInfo;

const DEFAULT_INFO: InstanceInfo = { signupEnabled: true, demoMode: false, sentryDsn: undefined };

function pickSignupEnabled(state: ProbeState) {
  if (typeof state === 'object') {
    return state.signupEnabled;
  }
  // Hidden while the probe runs, so a closed instance does not show the register link briefly.
  // After a failure the link shows: the backend remains the authority.
  return state === 'failed';
}

function pickDemoMode(state: ProbeState) {
  if (typeof state === 'object') {
    return state.demoMode;
  }
  return false;
}

function pickSentryEnabled(state: ProbeState) {
  if (typeof state === 'object') {
    return state.sentryDsn !== undefined;
  }
  return undefined;
}

/**
 * Instance capabilities, read from the backend readiness probe: whether registration is open,
 * whether this is a public demo, and whether the browser reports errors to Sentry.
 *
 * The probe never runs on the server. The store keeps its result until `refresh()`, which
 * RegisterForm calls after a registration, because the first account can close registration.
 */
export class InstanceStore {
  public readonly signupEnabled: Readable<boolean>;
  public readonly demoMode: Readable<boolean>;
  /** undefined while the probe runs or after it failed: the page cannot know. */
  public readonly sentryEnabled: Readable<boolean | undefined>;
  private readonly logger: Logger;
  private readonly state: Writable<ProbeState>;
  private info: Promise<InstanceInfo> | undefined;

  public constructor(options: InstanceStoreOptions) {
    this.logger = options.logger;
    // The first subscriber starts the probe.
    this.state = writable<ProbeState>('pending', () => void this.load());
    this.signupEnabled = derived(this.state, pickSignupEnabled);
    this.demoMode = derived(this.state, pickDemoMode);
    this.sentryEnabled = derived(this.state, pickSentryEnabled);
  }

  public load() {
    if (browser === false) {
      return Promise.resolve(DEFAULT_INFO);
    }
    this.info ??= this.readInfo();
    return this.info;
  }

  /** Asks the backend again. The readables keep the old value until the answer arrives. */
  public refresh() {
    resetInstanceProbe();
    this.info = undefined;
    return this.load();
  }

  private async readInfo() {
    const result = await probeInstance();
    if (result.ok === false) {
      this.logger.warn({ err: result.error }, 'Failed to read the instance readiness');
      this.state.set('failed');
      return DEFAULT_INFO;
    }
    this.state.set(result.info);
    return result.info;
  }
}
