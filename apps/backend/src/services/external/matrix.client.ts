import type { IncomingMessage } from 'node:http';
import https from 'node:https';
import { ValidationError } from '@datenknoten/kit';
import { NotificationDeliveryError } from '../../errors/notification-delivery.error.js';
import { isPrivateAddress } from '../../utils/is-private-address.js';
import { publicOnlyLookup } from '../../utils/public-only-lookup.js';

const REQUEST_TIMEOUT_MS = 10_000;
// The body is only used as the error message; a homeserver that streams
// more must not fill the backend's memory.
const MAX_RESPONSE_BYTES = 64 * 1024;

/**
 * Lexical checks on the homeserver URL: https only, no localhost, no private
 * IP literal. Hostnames are checked where the socket resolves them (see
 * sendMatrixMessage), not here.
 */
function assertPublicHomeserver(homeserver: string) {
  let parsed: URL;
  try {
    parsed = new URL(homeserver);
  } catch {
    throw new ValidationError('Invalid homeserver URL');
  }

  if (parsed.protocol !== 'https:') {
    throw new ValidationError('Homeserver URL must use https');
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|]$/g, '');

  if (hostname === 'localhost' || hostname.endsWith('.localhost') === true) {
    throw new ValidationError('Homeserver URL must be a public address');
  }

  if (isPrivateAddress(hostname) === true) {
    throw new ValidationError('Homeserver URL must be a public address');
  }
}

/** Sends one PUT and settles on the complete response; never follows redirects. */
function put(url: string, headers: Record<string, string>, body: string) {
  // The executor form: the lib target predates Promise.withResolvers.
  function send(resolve: () => void, reject: (err: Error) => void) {
    function onResponse(response: IncomingMessage) {
      const chunks: Buffer[] = [];
      let received = 0;
      function onData(chunk: Buffer) {
        received += chunk.length;
        if (received > MAX_RESPONSE_BYTES) {
          // Settles through onResponseError.
          response.destroy(new Error('Response too large'));
          return;
        }
        chunks.push(chunk);
      }
      function onEnd() {
        const status = response.statusCode ?? 0;
        if (status >= 200 && status < 300) {
          resolve();
          return;
        }
        // A 3xx lands here too: following it would carry the access token to
        // an unchecked target.
        reject(
          new NotificationDeliveryError('Matrix', Buffer.concat(chunks).toString('utf8'), status),
        );
      }
      function onResponseError(err: Error) {
        reject(new NotificationDeliveryError('Matrix', err.message));
      }
      response.on('data', onData);
      response.on('end', onEnd);
      response.on('error', onResponseError);
    }

    const request = https.request(
      url,
      {
        method: 'PUT',
        headers: { ...headers, 'Content-Length': String(Buffer.byteLength(body)) },
        lookup: publicOnlyLookup,
        timeout: REQUEST_TIMEOUT_MS,
      },
      onResponse,
    );

    // `timeout` above only bounds socket idle time; a server that trickles
    // bytes keeps it alive forever. The deadline bounds the whole request,
    // like the former AbortSignal.timeout.
    const deadline = setTimeout(onTimeout, REQUEST_TIMEOUT_MS);
    deadline.unref();
    function clearDeadline() {
      clearTimeout(deadline);
    }

    function onTimeout() {
      request.destroy(new NotificationDeliveryError('Matrix', 'Request timed out'));
    }
    function onRequestError(err: Error) {
      // The lookup refuses private addresses with a ValidationError (400).
      if (err instanceof ValidationError || err instanceof NotificationDeliveryError) {
        reject(err);
        return;
      }
      reject(new NotificationDeliveryError('Matrix', err.message));
    }
    request.on('timeout', onTimeout);
    request.on('error', onRequestError);
    request.on('close', clearDeadline);
    request.end(body);
  }

  return new Promise<void>(send);
}

/**
 * Posts a message to a Matrix room on the user's homeserver.
 *
 * The homeserver is user input, so the request must never reach a private
 * address. The hostname is resolved by the socket's own `lookup`, which
 * refuses private addresses: validation happens on the address the socket
 * connects to, which closes the DNS rebinding window that a separate
 * resolve-then-fetch leaves open. `node:https` is used because the bundled
 * fetch has no per-request lookup hook.
 */
export async function sendMatrixMessage(
  homeserver: string,
  accessToken: string,
  roomId: string,
  text: string,
  html: string,
) {
  assertPublicHomeserver(homeserver);

  const txnId = `freundebuch-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const encodedRoomId = encodeURIComponent(roomId);
  const url = `${homeserver}/_matrix/client/v3/rooms/${encodedRoomId}/send/m.room.message/${txnId}`;

  await put(
    url,
    {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    JSON.stringify({
      msgtype: 'm.text',
      body: text,
      format: 'org.matrix.custom.html',
      formatted_body: html,
    }),
  );
}
