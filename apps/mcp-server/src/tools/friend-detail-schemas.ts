import {
  AddressTypeSchema,
  CountryCodeSchema,
  DateTypeSchema,
  EmailTypeSchema,
  findProfessionalHistoryProblem,
  findSocialProfileProblem,
  IsoDateStringSchema,
  PhoneNumberSchema,
  PhoneTypeSchema,
  type ProfessionalHistoryProblem,
  SocialPlatformSchema,
  type SocialProfileProblem,
  UrlTypeSchema,
} from '@freundebuch/shared/index.js';
import { type Traversal, type } from 'arktype';

export const FRIEND_DETAIL_KINDS = [
  'phone',
  'email',
  'address',
  'url',
  'date',
  'social_profile',
  'professional_history',
] as const;

const LabelSchema = type('string').describe('Optional free-text label', 'self');

const SOCIAL_PROFILE_MESSAGES = {
  missing_url_or_username: 'a social profile with either profileUrl or username',
  invalid_url: 'a social profile with a valid profileUrl (must start with http:// or https://)',
} as const satisfies Record<SocialProfileProblem, string>;

const PROFESSIONAL_HISTORY_MESSAGES = {
  missing_title_or_organization:
    'a professional history entry with either jobTitle or organization',
  partial_end_date: 'a professional history entry with both toMonth and toYear set or both omitted',
  end_before_start: 'a professional history entry with end date after or equal to start date',
} as const satisfies Record<ProfessionalHistoryProblem, string>;

const SocialProfileFieldsSchema = type({
  platform: SocialPlatformSchema.describe(
    'Platform: linkedin, twitter, facebook, instagram, github, or other',
    'self',
  ),
  'profileUrl?': type('string | null').describe(
    'Profile URL starting with http:// or https://',
    'self',
  ),
  'username?': type('string | null').describe('User name on the platform', 'self'),
});

function checkSocialProfile(data: typeof SocialProfileFieldsSchema.infer, ctx: Traversal) {
  const problem = findSocialProfileProblem(data);
  if (problem !== undefined) {
    return ctx.mustBe(SOCIAL_PROFILE_MESSAGES[problem]);
  }
  return true;
}

const ProfessionalHistoryFieldsSchema = type({
  'jobTitle?': type('string | null').describe('Job title, e.g. "Software Engineer"', 'self'),
  'organization?': type('string | null').describe('Company or organization', 'self'),
  'department?': type('string | null').describe('Department or team', 'self'),
  'notes?': type('string | null').describe('Free-text notes about the position', 'self'),
  fromMonth: type('1 <= number.integer <= 12').describe('Start month (1-12)', 'self'),
  fromYear: type('number.integer').describe('Start year', 'self'),
  'toMonth?': type('1 <= number.integer <= 12 | null').describe(
    'End month (1-12); omit toMonth and toYear for the current position',
    'self',
  ),
  'toYear?': type('number.integer | null').describe(
    'End year; omit toMonth and toYear for the current position',
    'self',
  ),
  isPrimary: type('boolean').describe('Whether this is the main job', 'self').default(false),
});

function checkProfessionalHistory(
  data: typeof ProfessionalHistoryFieldsSchema.infer,
  ctx: Traversal,
) {
  const problem = findProfessionalHistoryProblem(data);
  if (problem !== undefined) {
    return ctx.mustBe(PROFESSIONAL_HISTORY_MESSAGES[problem]);
  }
  return true;
}

/**
 * One camelCase input schema per friend detail kind. The fields match the backend
 * `*Data` interfaces and the fields that get_friend returns.
 */
export const FriendDetailSchemas = {
  phone: type({
    phoneNumber: PhoneNumberSchema.describe(
      'Phone number in international format with country code, e.g. "+49 30 1234567"',
      'self',
    ),
    phoneType: PhoneTypeSchema.describe(
      'Kind of number: mobile, home, work, fax, or other',
      'self',
    ),
    'label?': LabelSchema,
    isPrimary: type('boolean')
      .describe(
        'Whether this is the main phone number; setting it replaces the previous main number',
        'self',
      )
      .default(false),
  }),
  email: type({
    emailAddress: type('string.email').describe('Email address', 'self'),
    emailType: EmailTypeSchema.describe('Kind of address: personal, work, or other', 'self'),
    'label?': LabelSchema,
    isPrimary: type('boolean')
      .describe(
        'Whether this is the main email address; setting it replaces the previous main address',
        'self',
      )
      .default(false),
  }),
  address: type({
    'streetLine1?': type('string').describe('Street and house number', 'self'),
    'streetLine2?': type('string').describe('Additional address line', 'self'),
    'city?': type('string').describe('City', 'self'),
    'stateProvince?': type('string').describe('State or province', 'self'),
    'postalCode?': type('string').describe('Postal code', 'self'),
    'country?': CountryCodeSchema.describe('ISO 3166-1 alpha-2 country code, e.g. "DE"', 'self'),
    addressType: AddressTypeSchema.describe('Kind of address: home, work, or other', 'self'),
    'label?': LabelSchema,
    isPrimary: type('boolean')
      .describe(
        'Whether this is the main address; setting it replaces the previous main address',
        'self',
      )
      .default(false),
  }),
  url: type({
    url: type('string.url').describe('Full URL including https://', 'self'),
    urlType: UrlTypeSchema.describe('Kind of URL: personal, work, blog, or other', 'self'),
    'label?': LabelSchema,
  }),
  date: type({
    dateValue: IsoDateStringSchema.describe(
      'Date (ISO 8601, e.g. "1990-04-12"); use any year if the year is unknown and set yearKnown to false',
      'self',
    ),
    yearKnown: type('boolean')
      .describe('Whether the year of dateValue is real', 'self')
      .default(true),
    dateType: DateTypeSchema.describe(
      'Kind of date: birthday, anniversary, or other; a friend has at most one birthday',
      'self',
    ),
    'label?': LabelSchema,
  }),
  social_profile: SocialProfileFieldsSchema.narrow(checkSocialProfile),
  professional_history: ProfessionalHistoryFieldsSchema.narrow(checkProfessionalHistory),
};
