import { toSafeExternalHref } from '$lib/utils/to-safe-external-href.js';
import type { UrlResponse } from '$shared';

/**
 * A website is only openable when its URL is http(s); anything else renders
 * as text. Shared with `FriendDetail.svelte` like `hasProfileUrl`.
 */
export function hasSafeUrl(url: UrlResponse) {
  return toSafeExternalHref(url.url) !== undefined;
}
