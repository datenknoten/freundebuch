import { toSafeExternalHref } from '$lib/utils/to-safe-external-href.js';
import type { SocialProfileResponse } from '$shared';

/**
 * A social profile is only openable when it carries an http(s) URL. Shared
 * with `FriendDetail.svelte`, which builds the "o" link list from the same
 * rule.
 */
export function hasProfileUrl(
  profile: SocialProfileResponse,
): profile is SocialProfileResponse & { profileUrl: string } {
  return toSafeExternalHref(profile.profileUrl) !== undefined;
}
