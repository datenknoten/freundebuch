import dns from 'node:dns';
import { EventEmitter } from 'node:events';
import type { IncomingMessage } from 'node:http';
import https from 'node:https';
import { Readable } from 'node:stream';
import { ValidationError } from '@datenknoten/kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NotificationDeliveryError } from '../../src/errors/notification-delivery.error.js';
import { sendMatrixMessage } from '../../src/services/external/matrix.client.js';
import { publicOnlyLookup } from '../../src/utils/public-only-lookup.js';

type LookupCallback = (err: Error | null, addresses: dns.LookupAddress[]) => void;

/**
 * The SSRF guard has to survive a *public* hostname that resolves to a private
 * address, which is why the resolver is stubbed rather than the URL string.
 */
function stubLookup(...addresses: string[]) {
  function lookup(_hostname: string, _options: dns.LookupOptions, callback: LookupCallback) {
    callback(
      null,
      addresses.map((address) => ({ address, family: address.includes(':') === true ? 6 : 4 })),
    );
  }
  // lookup is overloaded; the stub implements the `all: true` form the code uses.
  return vi.spyOn(dns, 'lookup').mockImplementation(lookup as never);
}

/**
 * Answers every https request with `status` and `body`, without a network.
 * With `respond` false the request hangs until something destroys it.
 */
function stubHttps(status: number, body = '', respond = true) {
  function request(
    _url: string,
    _options: https.RequestOptions,
    onResponse: (response: IncomingMessage) => void,
  ) {
    const fake = new EventEmitter();
    function end() {
      if (respond === false) {
        return;
      }
      const response = Object.assign(Readable.from([Buffer.from(body)]), { statusCode: status });
      onResponse(response as unknown as IncomingMessage);
    }
    // Mirrors ClientRequest.destroy(err): 'error' with the reason, then 'close'.
    function destroy(err: Error) {
      fake.emit('error', err);
      fake.emit('close');
    }
    return Object.assign(fake, { end, destroy });
  }
  return vi.spyOn(https, 'request').mockImplementation(request as never);
}

function send(homeserver = 'https://matrix.example.com') {
  return sendMatrixMessage(homeserver, 'token', '!room:example.com', 'hi', '<b>hi</b>');
}

/** The arguments publicOnlyLookup hands to its callback. */
function lookupOnce(hostname: string, options: dns.LookupOptions) {
  function run(resolve: (args: unknown[]) => void) {
    publicOnlyLookup(hostname, options, (...args) => resolve(args));
  }
  return new Promise<unknown[]>(run);
}

describe('publicOnlyLookup', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('refuses a hostname that resolves to loopback', async () => {
    stubLookup('127.0.0.1');

    const [err] = await lookupOnce('matrix.example.org', {});

    expect(err).toBeInstanceOf(ValidationError);
  });

  it('passes a public address through in the single-address form', async () => {
    stubLookup('93.184.215.14');

    expect(await lookupOnce('matrix.example.org', {})).toEqual([null, '93.184.215.14', 4]);
  });

  it('passes every address through in the `all` form', async () => {
    stubLookup('93.184.215.14', '2606:2800:21f:cb07:6820:80da:af6b:8b2c');

    const [err, addresses] = await lookupOnce('matrix.example.org', { all: true });

    expect(err).toBeNull();
    expect(addresses).toHaveLength(2);
  });
});

describe('sendMatrixMessage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects a public hostname that resolves to loopback at connect time', async () => {
    stubLookup('127.0.0.1');

    await expect(send('https://matrix.example.org')).rejects.toThrow(ValidationError);
  });

  it('rejects when any resolved address is private', async () => {
    stubLookup('93.184.216.34', '169.254.169.254');

    await expect(send()).rejects.toThrow(ValidationError);
  });

  it('rejects a private IP literal without a lookup', async () => {
    const lookup = stubLookup('93.184.216.34');

    await expect(send('https://10.0.0.1')).rejects.toThrow(ValidationError);
    expect(lookup).not.toHaveBeenCalled();
  });

  it('rejects plain http', async () => {
    await expect(send('http://matrix.example.com')).rejects.toThrow(ValidationError);
  });

  it('sends with the public-only lookup', async () => {
    const request = stubHttps(200, '{}');

    await send();

    expect(request).toHaveBeenCalledOnce();
    const [url, options] = request.mock.calls[0] ?? [];
    expect(String(url)).toContain('https://matrix.example.com/_matrix/client/v3/rooms/');
    expect(options).toMatchObject({ method: 'PUT', lookup: publicOnlyLookup });
  });

  it('does not follow a redirect away from the checked homeserver', async () => {
    stubHttps(307);

    await expect(send()).rejects.toThrow(NotificationDeliveryError);
  });

  it('gives up on a request that never answers', async () => {
    vi.useFakeTimers();
    try {
      stubHttps(200, '{}', false);

      const result = expect(send()).rejects.toThrow(NotificationDeliveryError);
      await vi.advanceTimersByTimeAsync(10_000);

      await result;
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops reading an oversized error body', async () => {
    stubHttps(500, 'x'.repeat(70 * 1024));

    const error = await send().catch((err: unknown) => err);

    expect(error).toBeInstanceOf(NotificationDeliveryError);
    expect((error as NotificationDeliveryError).detail).toBe('Response too large');
  });
});
