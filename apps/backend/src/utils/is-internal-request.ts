import { getConnInfo } from '@hono/node-server/conninfo';
import type { Context } from 'hono';

const LOOPBACK_ADDRESSES = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];

/**
 * True for a request from inside the container: a loopback peer and no
 * X-Forwarded-For (nginx sets it on every proxied location, so a request
 * through the edge never qualifies). Used to keep operational details out of
 * anonymous responses.
 */
export function isInternalRequest(c: Context) {
  if (c.req.header('x-forwarded-for') !== undefined) {
    return false;
  }
  try {
    return LOOPBACK_ADDRESSES.includes(getConnInfo(c).remote.address ?? '') === true;
  } catch {
    // No connection info outside the node-server runtime (unit tests).
    return false;
  }
}
