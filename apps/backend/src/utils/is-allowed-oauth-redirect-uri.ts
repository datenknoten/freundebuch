const LOOPBACK_HOSTNAMES = ['localhost', '127.0.0.1', '[::1]'];

/**
 * Redirect URIs that anonymous client registration accepts: `https:` anywhere,
 * plain `http:` only on loopback (native and CLI clients listen there).
 */
export function isAllowedOAuthRedirectUri(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }

  if (url.protocol === 'https:') {
    return true;
  }
  return url.protocol === 'http:' && LOOPBACK_HOSTNAMES.includes(url.hostname) === true;
}
