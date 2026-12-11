import dns from 'node:dns';
import { ValidationError } from '@datenknoten/kit';
import { isPrivateAddress } from './is-private-address.js';

type LookupCallback = (
  err: NodeJS.ErrnoException | null,
  address: string | dns.LookupAddress[],
  family?: number,
) => void;

/**
 * A `lookup` for outbound sockets (the `net.LookupFunction` shape) that
 * refuses private addresses. Passed to `https.request`, it runs for the
 * connection itself, so the address that is checked is the address the socket
 * connects to: a resolver that answers a second lookup differently (DNS
 * rebinding) gains nothing.
 */
export function publicOnlyLookup(
  hostname: string,
  options: dns.LookupOptions,
  callback: LookupCallback,
) {
  function onResolved(err: NodeJS.ErrnoException | null, addresses: dns.LookupAddress[]) {
    if (err !== null) {
      callback(err, '');
      return;
    }
    if (addresses.some((entry) => isPrivateAddress(entry.address)) === true) {
      callback(new ValidationError('Homeserver URL must be a public address'), '');
      return;
    }
    if (options.all === true) {
      callback(null, addresses);
      return;
    }
    const [first] = addresses;
    if (first === undefined) {
      callback(new ValidationError('Homeserver hostname does not resolve'), '');
      return;
    }
    callback(null, first.address, first.family);
  }

  dns.lookup(hostname, { ...options, all: true }, onResolved);
}
