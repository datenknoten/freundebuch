import { getConnInfo } from '@hono/node-server/conninfo';
import { Hono } from 'hono';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isInternalRequest } from '../../src/utils/is-internal-request.js';

vi.mock('@hono/node-server/conninfo', () => ({ getConnInfo: vi.fn() }));

function peer(address: string) {
  vi.mocked(getConnInfo).mockReturnValue({ remote: { address } });
}

async function check(headers: Record<string, string> = {}) {
  const app = new Hono();
  app.get('/', (c) => c.json({ internal: isInternalRequest(c) }));
  const response = await app.request('/', { headers });
  const body: unknown = await response.json();
  return body;
}

describe('isInternalRequest', () => {
  afterEach(() => {
    vi.mocked(getConnInfo).mockReset();
  });

  it.each(['127.0.0.1', '::1', '::ffff:127.0.0.1'])(
    'accepts a loopback peer %s',
    async (address) => {
      peer(address);

      expect(await check()).toEqual({ internal: true });
    },
  );

  it('rejects a loopback peer with X-Forwarded-For', async () => {
    peer('127.0.0.1');

    expect(await check({ 'X-Forwarded-For': '203.0.113.7' })).toEqual({ internal: false });
  });

  it('rejects a peer on the Docker network', async () => {
    peer('10.0.0.5');

    expect(await check()).toEqual({ internal: false });
  });

  it('rejects when the connection info is unavailable', async () => {
    vi.mocked(getConnInfo).mockImplementation(function unavailable() {
      throw new Error('no node-server');
    });

    expect(await check()).toEqual({ internal: false });
  });
});
