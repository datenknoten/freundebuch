/**
 * The value as a link target when it is an http(s) URL, else undefined.
 *
 * Friend URLs and social profile links arrive from CardDAV clients as well as
 * from the app; a `javascript:` or `data:` value in an `href` would run in the
 * owner's session. Callers render anything else as plain text.
 */
export function toSafeExternalHref(value: string | undefined | null) {
  if (value === undefined || value === null) {
    return undefined;
  }
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:' ? value : undefined;
  } catch {
    return undefined;
  }
}
