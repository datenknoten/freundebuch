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
  RelationshipTypeIdSchema,
  SocialPlatformSchema,
  type SocialProfileProblem,
  UrlTypeSchema,
} from '@freundebuch/shared/index.js';
import { type Traversal, type } from 'arktype';
import { UuidSchema } from './uuid-schema.js';

export const FRIEND_DETAIL_KINDS = [
  'phone',
  'email',
  'address',
  'url',
  'date',
  'social_profile',
  'professional_history',
  'relationship',
] as const;

export type FriendDetailKind = (typeof FRIEND_DETAIL_KINDS)[number];

export const FRIEND_DETAIL_LABELS = {
  phone: 'Phone',
  email: 'Email',
  address: 'Address',
  url: 'URL',
  date: 'Date',
  social_profile: 'Social profile',
  professional_history: 'Professional history entry',
  relationship: 'Relationship',
} as const satisfies Record<FriendDetailKind, string>;

const LabelSchema = type('string').describe('Optional free-text label', 'self');
const ClearableLabelSchema = type('string | null').describe('Optional free-text label', 'self');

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

// Fields that the add schemas and the change schemas share, so both advertise the same texts.
const PhoneNumberField = PhoneNumberSchema.describe(
  'Phone number in international format with country code, e.g. "+49 30 1234567"',
  'self',
);
const PhoneTypeField = PhoneTypeSchema.describe(
  'Kind of number: mobile, home, work, fax, or other',
  'self',
);
const PhonePrimaryField = type('boolean').describe(
  'Whether this is the main phone number (default false for a new one); true replaces the previous main number',
  'self',
);
const EmailAddressField = type('string.email').describe('Email address', 'self');
const EmailTypeField = EmailTypeSchema.describe(
  'Kind of address: personal, work, or other',
  'self',
);
const EmailPrimaryField = type('boolean').describe(
  'Whether this is the main email address (default false for a new one); true replaces the previous main address',
  'self',
);
const ADDRESS_LINE_TEXTS = {
  streetLine1: 'Street and house number',
  streetLine2: 'Additional address line',
  city: 'City',
  stateProvince: 'State or province',
  postalCode: 'Postal code',
} as const;
const COUNTRY_TEXT = 'ISO 3166-1 alpha-2 country code, e.g. "DE"';
const AddressTypeField = AddressTypeSchema.describe(
  'Kind of address: home, work, or other',
  'self',
);
const AddressPrimaryField = type('boolean').describe(
  'Whether this is the main address (default false for a new one); true replaces the previous main address',
  'self',
);
const UrlField = type('string.url').describe('Full URL including https://', 'self');
const UrlTypeField = UrlTypeSchema.describe('Kind of URL: personal, work, blog, or other', 'self');
const DateValueField = IsoDateStringSchema.describe(
  'Date (ISO 8601, e.g. "1990-04-12"); use any year if the year is unknown and set yearKnown to false',
  'self',
);
const YearKnownField = type('boolean').describe(
  'Whether the year of dateValue is real (default true for a new date)',
  'self',
);
const DateTypeField = DateTypeSchema.describe(
  'Kind of date: birthday, anniversary, or other; a friend has at most one birthday',
  'self',
);
const PlatformField = SocialPlatformSchema.describe(
  'Platform: linkedin, twitter, facebook, instagram, github, or other',
  'self',
);
const ProfileUrlField = type('string | null').describe(
  'Profile URL starting with http:// or https://',
  'self',
);
const UsernameField = type('string | null').describe('User name on the platform', 'self');
const JobTitleField = type('string | null').describe('Job title, e.g. "Software Engineer"', 'self');
const OrganizationField = type('string | null').describe('Company or organization', 'self');
const DepartmentField = type('string | null').describe('Department or team', 'self');
const NotesField = type('string | null').describe('Free-text notes about the position', 'self');
const FromMonthField = type('1 <= number.integer <= 12').describe('Start month (1-12)', 'self');
const FromYearField = type('number.integer').describe('Start year', 'self');
const ToMonthField = type('1 <= number.integer <= 12 | null').describe(
  'End month (1-12); omit toMonth and toYear for the current position',
  'self',
);
const ToYearField = type('number.integer | null').describe(
  'End year; omit toMonth and toYear for the current position',
  'self',
);
const JobPrimaryField = type('boolean').describe(
  'Whether this is the main job (default false for a new one)',
  'self',
);
const RelatedFriendField = UuidSchema.describe(
  'ID (UUID) of the other friend; only when adding',
  'self',
);
const RelationshipTypeField = RelationshipTypeIdSchema.describe(
  "Role of the other friend for this friend: child means the other friend is this friend's child. The reverse relationship is stored automatically. Only when adding",
  'self',
);
const RELATIONSHIP_NOTES_TEXT = 'Free-text notes about the relationship';

const SocialProfileFieldsSchema = type({
  platform: PlatformField,
  'profileUrl?': ProfileUrlField,
  'username?': UsernameField,
});

function checkSocialProfile(data: typeof SocialProfileFieldsSchema.infer, ctx: Traversal) {
  const problem = findSocialProfileProblem(data);
  if (problem !== undefined) {
    return ctx.mustBe(SOCIAL_PROFILE_MESSAGES[problem]);
  }
  return true;
}

const ProfessionalHistoryFieldsSchema = type({
  'jobTitle?': JobTitleField,
  'organization?': OrganizationField,
  'department?': DepartmentField,
  'notes?': NotesField,
  fromMonth: FromMonthField,
  fromYear: FromYearField,
  'toMonth?': ToMonthField,
  'toYear?': ToYearField,
  isPrimary: JobPrimaryField.default(false),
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
 * One camelCase input schema per friend detail kind, as a new detail needs it. The
 * fields match the backend `*Data` interfaces and the fields that get_friend returns.
 */
export const FriendDetailSchemas = {
  phone: type({
    phoneNumber: PhoneNumberField,
    phoneType: PhoneTypeField,
    'label?': LabelSchema,
    isPrimary: PhonePrimaryField.default(false),
  }),
  email: type({
    emailAddress: EmailAddressField,
    emailType: EmailTypeField,
    'label?': LabelSchema,
    isPrimary: EmailPrimaryField.default(false),
  }),
  address: type({
    'streetLine1?': type('string').describe(ADDRESS_LINE_TEXTS.streetLine1, 'self'),
    'streetLine2?': type('string').describe(ADDRESS_LINE_TEXTS.streetLine2, 'self'),
    'city?': type('string').describe(ADDRESS_LINE_TEXTS.city, 'self'),
    'stateProvince?': type('string').describe(ADDRESS_LINE_TEXTS.stateProvince, 'self'),
    'postalCode?': type('string').describe(ADDRESS_LINE_TEXTS.postalCode, 'self'),
    'country?': CountryCodeSchema.describe(COUNTRY_TEXT, 'self'),
    addressType: AddressTypeField,
    'label?': LabelSchema,
    isPrimary: AddressPrimaryField.default(false),
  }),
  url: type({ url: UrlField, urlType: UrlTypeField, 'label?': LabelSchema }),
  date: type({
    dateValue: DateValueField,
    yearKnown: YearKnownField.default(true),
    dateType: DateTypeField,
    'label?': LabelSchema,
  }),
  social_profile: SocialProfileFieldsSchema.narrow(checkSocialProfile),
  professional_history: ProfessionalHistoryFieldsSchema.narrow(checkProfessionalHistory),
  relationship: type({
    relatedFriendId: RelatedFriendField,
    relationshipTypeId: RelationshipTypeField,
    'notes?': type('string').describe(RELATIONSHIP_NOTES_TEXT, 'self'),
  }),
};

/**
 * The change schemas of save_friend: every field is optional and null clears an
 * optional field. The tool checks the merged detail with FriendDetailSchemas.
 */
export const FriendDetailPatchSchemas = {
  phone: type({
    'phoneNumber?': PhoneNumberField,
    'phoneType?': PhoneTypeField,
    'label?': ClearableLabelSchema,
    'isPrimary?': PhonePrimaryField,
  }),
  email: type({
    'emailAddress?': EmailAddressField,
    'emailType?': EmailTypeField,
    'label?': ClearableLabelSchema,
    'isPrimary?': EmailPrimaryField,
  }),
  address: type({
    'streetLine1?': type('string | null').describe(ADDRESS_LINE_TEXTS.streetLine1, 'self'),
    'streetLine2?': type('string | null').describe(ADDRESS_LINE_TEXTS.streetLine2, 'self'),
    'city?': type('string | null').describe(ADDRESS_LINE_TEXTS.city, 'self'),
    'stateProvince?': type('string | null').describe(ADDRESS_LINE_TEXTS.stateProvince, 'self'),
    'postalCode?': type('string | null').describe(ADDRESS_LINE_TEXTS.postalCode, 'self'),
    'country?': CountryCodeSchema.or('null').describe(COUNTRY_TEXT, 'self'),
    'addressType?': AddressTypeField,
    'label?': ClearableLabelSchema,
    'isPrimary?': AddressPrimaryField,
  }),
  url: type({ 'url?': UrlField, 'urlType?': UrlTypeField, 'label?': ClearableLabelSchema }),
  date: type({
    'dateValue?': DateValueField,
    'yearKnown?': YearKnownField,
    'dateType?': DateTypeField,
    'label?': ClearableLabelSchema,
  }),
  social_profile: type({
    'platform?': PlatformField,
    'profileUrl?': ProfileUrlField,
    'username?': UsernameField,
  }),
  professional_history: type({
    'jobTitle?': JobTitleField,
    'organization?': OrganizationField,
    'department?': DepartmentField,
    'notes?': NotesField,
    'fromMonth?': FromMonthField,
    'fromYear?': FromYearField,
    'toMonth?': ToMonthField,
    'toYear?': ToYearField,
    'isPrimary?': JobPrimaryField,
  }),
  relationship: type({
    'relatedFriendId?': RelatedFriendField,
    'relationshipTypeId?': RelationshipTypeField,
    'notes?': type('string | null').describe(RELATIONSHIP_NOTES_TEXT, 'self'),
  }),
};

const DetailIdField = UuidSchema.describe(
  'ID (UUID) of the detail to change, from get_friend; omit it to add a new one',
  'self',
);

/** One entry of save_friend details; nest it only inside a `toolScope.type(...)` root. */
export const FriendDetailEntrySchema = type({ kind: "'phone'", 'id?': DetailIdField })
  .and(FriendDetailPatchSchemas.phone)
  .or(type({ kind: "'email'", 'id?': DetailIdField }).and(FriendDetailPatchSchemas.email))
  .or(type({ kind: "'address'", 'id?': DetailIdField }).and(FriendDetailPatchSchemas.address))
  .or(type({ kind: "'url'", 'id?': DetailIdField }).and(FriendDetailPatchSchemas.url))
  .or(type({ kind: "'date'", 'id?': DetailIdField }).and(FriendDetailPatchSchemas.date))
  .or(
    type({ kind: "'social_profile'", 'id?': DetailIdField }).and(
      FriendDetailPatchSchemas.social_profile,
    ),
  )
  .or(
    type({ kind: "'professional_history'", 'id?': DetailIdField }).and(
      FriendDetailPatchSchemas.professional_history,
    ),
  )
  .or(
    type({ kind: "'relationship'", 'id?': DetailIdField }).and(
      FriendDetailPatchSchemas.relationship,
    ),
  )
  .describe(
    'One contact detail or relationship. kind chooses the type. Without id the entry adds a new one; with id it changes only the passed fields, and null clears an optional field. Required when adding: phone: phoneNumber, phoneType; email: emailAddress, emailType; address: addressType; url: url, urlType; date: dateValue, dateType; social_profile: platform plus profileUrl or username; professional_history: fromMonth, fromYear plus jobTitle or organization; relationship: relatedFriendId, relationshipTypeId. Only notes of a relationship can change.',
    'self',
  );

export type FriendDetailEntry = typeof FriendDetailEntrySchema.infer;
