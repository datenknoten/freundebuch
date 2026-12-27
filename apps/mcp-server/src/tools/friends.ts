import type { FriendUpdateData } from '@freundebuch/backend/services/friends/friends.service.js';
import {
  ARCHIVED_FILTERS,
  IsoDateStringSchema,
  MAX_SUB_RESOURCES,
  RELATIONSHIP_CATEGORIES,
  SEARCH_SORT_BY_FIELDS,
  SORT_ORDERS,
  searchSortOrderFor,
} from '@freundebuch/shared/index.js';
import type { McpServer } from '@modelcontextprotocol/server';
import { type Traversal, type } from 'arktype';
import type { Services } from '../utils/service-factory.js';
import { toAgentFriend, toAgentSearchResult, toEditedFriend } from './agent-output.js';
import { FriendDetailSchemas } from './friend-detail-schemas.js';
import { ADDITIVE_TOOL, IDEMPOTENT_EDIT_TOOL, READ_ONLY_TOOL } from './tool-annotations.js';
import { jsonResult, textResult } from './tool-result.js';
import { toolScope } from './tool-scope.js';
import { UuidSchema } from './uuid-schema.js';

const GetFriendInputSchema = toolScope.type({
  friendId: UuidSchema.describe('The friend ID (UUID)', 'self'),
});

const MetInfoFieldsSchema = type({
  'metDate?': IsoDateStringSchema.or('null').describe(
    'Date you met (ISO 8601 date, e.g. "2019-05-04")',
    'self',
  ),
  'metLocation?': type('string | null').describe('Where you met', 'self'),
  'metContext?': type('string | null').describe(
    'How or why you met, e.g. "Introduced by Anna at a conference"',
    'self',
  ),
});

function hasText(value: string | null | undefined) {
  return value !== null && value !== undefined && value.trim().length > 0;
}

function checkMetInfo(data: typeof MetInfoFieldsSchema.infer, ctx: Traversal) {
  if (
    hasText(data.metDate) === false &&
    hasText(data.metLocation) === false &&
    hasText(data.metContext) === false
  ) {
    return ctx.mustBe('a met info with at least one of metDate, metLocation, or metContext');
  }
  return true;
}

const MetInfoSchema = MetInfoFieldsSchema.narrow(checkMetInfo);

const CreateFriendFieldsSchema = toolScope.type({
  displayName: type('string > 0').describe(
    'Name shown everywhere for this friend, e.g. "Anna Schmidt"',
    'self',
  ),
  'nickname?': type('string').describe('Nickname', 'self'),
  'namePrefix?': type('string').describe('Name prefix, e.g. "Dr."', 'self'),
  'nameFirst?': type('string').describe('First name', 'self'),
  'nameMiddle?': type('string').describe('Middle name', 'self'),
  'nameLast?': type('string').describe('Last name', 'self'),
  'nameSuffix?': type('string').describe('Name suffix, e.g. "Jr."', 'self'),
  'maidenName?': type('string').describe('Maiden name', 'self'),
  'interests?': type('string').describe('Personal interests and hobbies, not job-related', 'self'),
  phones: FriendDetailSchemas.phone
    .array()
    .atMostLength(MAX_SUB_RESOURCES)
    .describe('Phone numbers', 'self')
    .default(() => []),
  emails: FriendDetailSchemas.email
    .array()
    .atMostLength(MAX_SUB_RESOURCES)
    .describe('Email addresses', 'self')
    .default(() => []),
  addresses: FriendDetailSchemas.address
    .array()
    .atMostLength(MAX_SUB_RESOURCES)
    .describe('Postal addresses', 'self')
    .default(() => []),
  urls: FriendDetailSchemas.url
    .array()
    .atMostLength(MAX_SUB_RESOURCES)
    .describe('Websites and other URLs', 'self')
    .default(() => []),
  dates: FriendDetailSchemas.date
    .array()
    .atMostLength(MAX_SUB_RESOURCES)
    .describe('Important dates such as birthday or anniversary', 'self')
    .default(() => []),
  socialProfiles: FriendDetailSchemas.social_profile
    .array()
    .atMostLength(MAX_SUB_RESOURCES)
    .describe('Social media profiles', 'self')
    .default(() => []),
  professionalHistory: FriendDetailSchemas.professional_history
    .array()
    .atMostLength(MAX_SUB_RESOURCES)
    .describe('Jobs and positions', 'self')
    .default(() => []),
  'metInfo?': MetInfoSchema.describe('How the user met the friend', 'self'),
});

function isPrimary(entry: { isPrimary: boolean }) {
  return entry.isPrimary === true;
}

function isBirthday(entry: { dateType: string }) {
  return entry.dateType === 'birthday';
}

function checkSingleFlags(data: typeof CreateFriendFieldsSchema.infer, ctx: Traversal) {
  if (data.phones.filter(isPrimary).length > 1) {
    return ctx.mustBe('a friend with at most one primary phone');
  }
  if (data.emails.filter(isPrimary).length > 1) {
    return ctx.mustBe('a friend with at most one primary email');
  }
  if (data.addresses.filter(isPrimary).length > 1) {
    return ctx.mustBe('a friend with at most one primary address');
  }
  if (data.dates.filter(isBirthday).length > 1) {
    return ctx.mustBe('a friend with at most one birthday');
  }
  if (data.professionalHistory.filter(isPrimary).length > 1) {
    return ctx.mustBe('a friend with at most one primary professional history entry');
  }
  return true;
}

const CreateFriendInputSchema = CreateFriendFieldsSchema.narrow(checkSingleFlags);

const EditFriendFieldsSchema = toolScope.type({
  friendId: UuidSchema.describe('The friend ID (UUID) to update', 'self'),
  'displayName?': type('string > 0').describe('New name shown everywhere for this friend', 'self'),
  'nickname?': type('string | null').describe('New nickname; pass null to clear it', 'self'),
  'namePrefix?': type('string | null').describe('New name prefix; pass null to clear it', 'self'),
  'nameFirst?': type('string | null').describe('New first name; pass null to clear it', 'self'),
  'nameMiddle?': type('string | null').describe('New middle name; pass null to clear it', 'self'),
  'nameLast?': type('string | null').describe('New last name; pass null to clear it', 'self'),
  'nameSuffix?': type('string | null').describe('New name suffix; pass null to clear it', 'self'),
  'maidenName?': type('string | null').describe('New maiden name; pass null to clear it', 'self'),
  'interests?': type('string | null').describe(
    'New personal interests and hobbies; pass null to clear it',
    'self',
  ),
  'metInfo?': MetInfoSchema.or('null').describe(
    'Replaces the whole "how we met" record; pass null to remove it',
    'self',
  ),
  'isFavorite?': type('boolean').describe(
    'true marks the friend as favorite, false removes the mark',
    'self',
  ),
  'archived?': type('boolean').describe(
    'true archives the friend, false restores an archived friend',
    'self',
  ),
  'archiveReason?': type('string').describe(
    'Optional reason; stored only when archived is true and the friend is not archived yet',
    'self',
  ),
});

function checkArchiveReason(data: typeof EditFriendFieldsSchema.infer, ctx: Traversal) {
  if (data.archiveReason !== undefined && data.archived !== true) {
    return ctx.mustBe('an edit that passes archived: true together with archiveReason');
  }
  return true;
}

const EditFriendInputSchema = EditFriendFieldsSchema.narrow(checkArchiveReason);

const CLEARABLE_FRIEND_FIELDS = [
  'nickname',
  'namePrefix',
  'nameFirst',
  'nameMiddle',
  'nameLast',
  'nameSuffix',
  'maidenName',
  'interests',
] as const;

// An absent key leaves the column untouched, `null` clears it.
function toFriendUpdateData(input: typeof EditFriendInputSchema.infer) {
  const update: FriendUpdateData = {};
  if (input.displayName !== undefined) {
    update.displayName = input.displayName;
  }
  for (const field of CLEARABLE_FRIEND_FIELDS) {
    const value = input[field];
    if (value !== undefined) {
      update[field] = value;
    }
  }
  return update;
}

const FindFriendsInputSchema = toolScope.type({
  'query?': type('string').describe('Optional search query text', 'self'),
  page: type('number.integer >= 1').describe('Page number', 'self').default(1),
  pageSize: type('1 <= number.integer <= 100')
    .describe('Number of results per page', 'self')
    .default(25),
  'sortBy?': type
    .enumerated(...SEARCH_SORT_BY_FIELDS)
    .describe(
      'Sort field; default relevance with a query, display_name without; relevance needs a query',
      'self',
    ),
  'sortOrder?': type
    .enumerated(...SORT_ORDERS)
    .describe('Sort direction; default desc for relevance, asc otherwise', 'self'),
  filters: type({
    'country?': type('string[]').describe(
      'Filter by ISO 3166-1 alpha-2 country codes, e.g. "DE"',
      'self',
    ),
    'city?': type('string[]').describe('Filter by city names', 'self'),
    'organization?': type('string[]').describe('Filter by organization names', 'self'),
    'job_title?': type('string[]').describe('Filter by job titles', 'self'),
    'department?': type('string[]').describe('Filter by departments', 'self'),
    'relationship_category?': type
      .enumerated(...RELATIONSHIP_CATEGORIES)
      .array()
      .describe('Filter by relationship categories: family, professional, or social', 'self'),
    'circles?': UuidSchema.array().describe('Filter by circle IDs', 'self'),
    'favorites?': type('boolean').describe('Filter to favorites only', 'self'),
    'archived?': type.enumerated(...ARCHIVED_FILTERS).describe('Archived filter', 'self'),
  })
    .describe('Filter criteria', 'self')
    .default(() => ({})),
  includeFacets: type('boolean')
    .describe('Include facet counts in response for understanding data distribution', 'self')
    .default(false),
});

const GetUpcomingDatesInputSchema = toolScope.type({
  days: type('1 <= number.integer <= 365')
    .describe('Number of days ahead to look', 'self')
    .default(30),
  limit: type('1 <= number.integer <= 100').describe('Maximum number of dates', 'self').default(20),
});

export function registerFriendsTools(
  server: McpServer,
  services: Services,
  getUserId: () => string,
) {
  async function getFriend({ friendId }: typeof GetFriendInputSchema.infer) {
    const friend = await services.friends.findFriend(getUserId(), friendId);
    if (friend === undefined) {
      return textResult('Friend not found.');
    }
    return jsonResult(toAgentFriend(friend));
  }

  async function createFriend(input: typeof CreateFriendInputSchema.infer) {
    return jsonResult(toAgentFriend(await services.friends.createFriend(getUserId(), input)));
  }

  async function editFriend(input: typeof EditFriendInputSchema.infer) {
    const friend = await services.friends.editFriend(getUserId(), input.friendId, {
      fields: toFriendUpdateData(input),
      metInfo: input.metInfo,
      isFavorite: input.isFavorite,
      archived: input.archived,
      archiveReason: input.archiveReason,
    });
    if (friend === undefined) {
      return textResult('Friend not found.');
    }
    return jsonResult(toEditedFriend(friend));
  }

  async function findFriends(input: typeof FindFriendsInputSchema.infer) {
    const hasQuery = input.query !== undefined && input.query.trim() !== '';
    const sortBy = input.sortBy ?? (hasQuery === true ? 'relevance' : 'display_name');
    const options = {
      query: input.query,
      page: input.page,
      pageSize: input.pageSize,
      sortBy,
      sortOrder: input.sortOrder ?? searchSortOrderFor(sortBy),
      filters: input.filters,
      shouldIncludeFacets: input.includeFacets,
    };
    const result =
      hasQuery === true
        ? await services.friends.facetedSearch(getUserId(), options)
        : await services.friends.filterOnlyList(getUserId(), options);
    return jsonResult({ ...result, data: result.data.map(toAgentSearchResult) });
  }

  async function getUpcomingDates(input: typeof GetUpcomingDatesInputSchema.infer) {
    return jsonResult(await services.friends.getUpcomingDates(getUserId(), input));
  }

  async function getNetworkGraph() {
    return jsonResult(await services.friends.getNetworkGraphData(getUserId()));
  }

  server.registerTool(
    'find_friends',
    {
      description:
        'Find friends. Without query it lists friends, filtered and sorted (all friends when no filter is set). With query it runs a full-text search over names, nicknames, organization, job title, emails, phones, notes, addresses and met context, ranked by relevance with highlighted matches. Filters narrow by country, city, organization, job title, department, relationship category, circles, favorites and archived state. Returns a page of friend summaries with their IDs; call get_friend for all details.',
      inputSchema: FindFriendsInputSchema,
      annotations: READ_ONLY_TOOL,
    },
    findFriends,
  );

  server.registerTool(
    'get_friend',
    {
      description:
        'Get complete details for a single friend including all sub-resources: phones, emails, addresses, URLs, dates, relationships, professional history, social profiles, met info, and circle memberships.',
      inputSchema: GetFriendInputSchema,
      annotations: READ_ONLY_TOOL,
    },
    getFriend,
  );

  server.registerTool(
    'create_friend',
    {
      description:
        'Create a new friend. Only displayName is required. Optionally pass name parts, nickname, interests, and initial contact details: phones, emails, addresses, urls, dates (birthday, anniversary), socialProfiles, professionalHistory, and metInfo (how the user met the friend). Phone numbers need international format with country code. The first phone, email, and address becomes the main one automatically. Returns the created friend with all IDs.',
      inputSchema: CreateFriendInputSchema,
      annotations: ADDITIVE_TOOL,
    },
    createFriend,
  );

  server.registerTool(
    'edit_friend',
    {
      description:
        'Update an existing friend. Only the fields you pass change; omitted fields keep their value. Pass null for a name part, nickname, or interests to clear it. metInfo replaces the whole "how we met" record; null removes it. isFavorite sets or removes the favorite mark. archived: true archives the friend (optionally with archiveReason), archived: false restores it. To change phones, emails, addresses, URLs, dates, social profiles, or professional history, use save_friend_detail and remove_friend_detail. All changes apply together: if one part fails, nothing changes. Returns the changed core fields; call get_friend for contact details.',
      inputSchema: EditFriendInputSchema,
      annotations: IDEMPOTENT_EDIT_TOOL,
    },
    editFriend,
  );

  server.registerTool(
    'get_upcoming_dates',
    {
      description:
        'Get upcoming birthdays, anniversaries, and other important dates across all friends. Useful for reminders and planning.',
      inputSchema: GetUpcomingDatesInputSchema,
      annotations: READ_ONLY_TOOL,
    },
    getUpcomingDates,
  );

  server.registerTool(
    'get_network_graph',
    {
      description:
        'Get the relationship network graph showing how friends are connected to each other. Returns nodes (friends) and links (relationships between them). Useful for understanding social connections.',
      annotations: READ_ONLY_TOOL,
    },
    getNetworkGraph,
  );
}
