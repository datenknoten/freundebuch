import {
  ARCHIVED_FILTERS,
  RELATIONSHIP_CATEGORIES,
  SEARCH_SORT_BY_FIELDS,
  SORT_ORDERS,
  searchSortOrderFor,
} from '@freundebuch/shared/index.js';
import type { McpServer } from '@modelcontextprotocol/server';
import { type } from 'arktype';
import type { Services } from '../utils/service-factory.js';
import { toAgentFriend } from './agent-output.js';
import { textResult } from './text-result.js';
import { toAgentSearchResult } from './to-agent-search-result.js';
import { READ_ONLY_TOOL } from './tool-annotations.js';
import { jsonResult } from './tool-result.js';
import { toolScope } from './tool-scope.js';
import { UuidSchema } from './uuid-schema.js';

const GetFriendInputSchema = toolScope.type({
  friendId: UuidSchema.describe('The friend ID (UUID)', 'self'),
});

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
