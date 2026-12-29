import { parseWith } from '@datenknoten/kit/schema';
import { ReadinessResponseSchema } from '$shared';

export interface InstanceInfo {
  signupEnabled: boolean;
  demoMode: boolean;
  /** The public DSN for browser Sentry; undefined when the operator did not turn it on. */
  sentryDsn: string | undefined;
}

export type InstanceProbeResult = { ok: true; info: InstanceInfo } | { ok: false; error: unknown };

let pending: Promise<InstanceProbeResult> | undefined;

async function readInstance() {
  try {
    // A 503 (not ready) still carries the capabilities, so the status is not checked.
    const response = await fetch('/health/ready', { credentials: 'omit' });
    const readiness = parseWith(ReadinessResponseSchema, await response.json());
    const result: InstanceProbeResult = {
      ok: true,
      info: {
        signupEnabled: readiness.signupEnabled,
        demoMode: readiness.demoMode,
        sentryDsn: readiness.sentryDsn,
      },
    };
    return result;
  } catch (error) {
    const result: InstanceProbeResult = { ok: false, error };
    return result;
  }
}

/** One readiness probe per page session, shared by the client init hook (Sentry) and InstanceStore. */
export function probeInstance() {
  pending ??= readInstance();
  return pending;
}

/** Forgets the shared result, so the next probeInstance() asks the backend again. */
export function resetInstanceProbe() {
  pending = undefined;
}
