import type { McpServer } from '@modelcontextprotocol/server';
import { type } from 'arktype';
import type { Services } from '../utils/service-factory.js';
import { textResult } from './text-result.js';
import { READ_ONLY_TOOL } from './tool-annotations.js';
import { jsonResult } from './tool-result.js';
import { toolScope } from './tool-scope.js';
import { UuidSchema } from './uuid-schema.js';

const ListCollectivesInputSchema = toolScope.type({
  page: type('number.integer >= 1').describe('Page number (1-based)', 'self').default(1),
  pageSize: type('1 <= number.integer <= 100')
    .describe('Number of collectives per page', 'self')
    .default(20),
  'typeId?': UuidSchema.describe('Filter by collective type ID (UUID)', 'self'),
  'search?': type('string').describe('Search by collective name', 'self'),
});

const GetCollectiveInputSchema = toolScope.type({
  collectiveId: UuidSchema.describe('The collective ID (UUID)', 'self'),
});

export function registerCollectivesTools(
  server: McpServer,
  services: Services,
  getUserId: () => string,
) {
  async function listCollectives(input: typeof ListCollectivesInputSchema.infer) {
    return jsonResult(await services.collectives.listCollectives(getUserId(), input));
  }

  async function getCollective({ collectiveId }: typeof GetCollectiveInputSchema.infer) {
    const collective = await services.collectives.findCollective(getUserId(), collectiveId);
    if (collective === undefined) {
      return textResult('Collective not found.');
    }
    return jsonResult(collective);
  }

  server.registerTool(
    'list_collectives',
    {
      description:
        'List all collectives (families, companies, clubs, friend groups) with pagination. Each collective includes a member preview showing the first few members.',
      inputSchema: ListCollectivesInputSchema,
      annotations: READ_ONLY_TOOL,
    },
    listCollectives,
  );

  server.registerTool(
    'get_collective',
    {
      description:
        'Get complete details for a single collective including all members with their roles, addresses, phones, emails, URLs, and circle memberships.',
      inputSchema: GetCollectiveInputSchema,
      annotations: READ_ONLY_TOOL,
    },
    getCollective,
  );
}
