import { type Traversal, type } from 'arktype';
import { SocialPlatformSchema } from './social-platform.js';

const URL_PATTERN = /^https?:\/\/.+/i;

const SocialProfileFieldsSchema = type({
  platform: SocialPlatformSchema,
  'profile_url?': 'string | null',
  'username?': 'string | null',
});

export interface SocialProfileRuleInput {
  profileUrl?: string | null;
  username?: string | null;
}

export type SocialProfileProblem = 'missing_url_or_username' | 'invalid_url';

const SOCIAL_PROFILE_MESSAGES = {
  missing_url_or_username: 'a social profile with either profile_url or username',
  invalid_url: 'a social profile with a valid URL (must start with http:// or https://)',
} as const satisfies Record<SocialProfileProblem, string>;

/**
 * Returns the rule a social profile breaks, or `undefined` when it holds. Each
 * boundary maps the code to messages with its own field names.
 */
export function findSocialProfileProblem(profile: SocialProfileRuleInput) {
  const profileUrl = profile.profileUrl ?? '';
  const hasUrl = profileUrl.trim().length > 0;
  const hasUsername = (profile.username ?? '').trim().length > 0;

  if (hasUrl === false && hasUsername === false) {
    return 'missing_url_or_username';
  }
  if (hasUrl === true && URL_PATTERN.test(profileUrl) === false) {
    return 'invalid_url';
  }
  return undefined;
}

function checkSocialProfile(data: typeof SocialProfileFieldsSchema.infer, ctx: Traversal) {
  const problem = findSocialProfileProblem({
    profileUrl: data.profile_url,
    username: data.username,
  });
  if (problem !== undefined) {
    return ctx.mustBe(SOCIAL_PROFILE_MESSAGES[problem]);
  }
  return true;
}

export const SocialProfileInputSchema = SocialProfileFieldsSchema.narrow(checkSocialProfile);

export type SocialProfileInput = typeof SocialProfileInputSchema.infer;
