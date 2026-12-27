import type { EncounterUpdateData } from '@freundebuch/backend/services/encounters.service.js';
import {
  ENCOUNTER_TITLE_MAX_LENGTH,
  ENCOUNTER_TYPES,
  IsoDateStringSchema,
} from '@freundebuch/shared/index.js';
import type { McpServer } from '@modelcontextprotocol/server';
import { type } from 'arktype';
import type { Services } from '../utils/service-factory.js';
import { ADDITIVE_TOOL, IDEMPOTENT_EDIT_TOOL, READ_ONLY_TOOL } from './tool-annotations.js';
import { jsonResult, textResult } from './tool-result.js';
import { toolScope } from './tool-scope.js';
import { UuidSchema } from './uuid-schema.js';

const ListEncountersInputSchema = toolScope.type({
  page: type('number.integer >= 1').describe('Page number (1-based)', 'self').default(1),
  pageSize: type('1 <= number.integer <= 100')
    .describe('Number of encounters per page', 'self')
    .default(20),
  'friendId?': UuidSchema.describe('Filter to encounters with a specific friend', 'self'),
  // Validated like the create/edit dates: a malformed value would otherwise
  // reach the date cast in SQL and fail there with a 500.
  'fromDate?': IsoDateStringSchema.describe(
    'Filter encounters from this date (ISO 8601 format, e.g. "2024-01-01")',
    'self',
  ),
  'toDate?': IsoDateStringSchema.describe(
    'Filter encounters up to this date (ISO 8601 format, e.g. "2024-12-31")',
    'self',
  ),
  'search?': type('string').describe('Search by encounter title, description, or location', 'self'),
});

const GetEncounterInputSchema = toolScope.type({
  encounterId: UuidSchema.describe('The encounter ID (UUID)', 'self'),
});

const CreateEncounterInputSchema = toolScope.type({
  encounterDate: IsoDateStringSchema.describe(
    'Date the encounter took place (ISO 8601 date, e.g. "2024-06-15")',
    'self',
  ),
  friendIds: UuidSchema.array()
    .atLeastLength(1)
    .describe(
      'IDs (UUIDs) of the friends involved in the encounter; at least one is required',
      'self',
    ),
  encounterType: type
    .enumerated(...ENCOUNTER_TYPES)
    .describe('Kind of contact: in_person, phone_call, video_call, or message', 'self')
    .default('in_person'),
  // Plain describe() on the trimmed fields: a 'self' description does not
  // survive into the JSON Schema of a morph's input side.
  'title?': type('string.trim')
    .to(`0 < string <= ${ENCOUNTER_TITLE_MAX_LENGTH}`)
    .or('null')
    .describe('Optional title; if omitted the UI derives a label for calls/messages'),
  'locationText?': type('string | null').describe(
    'Optional free-text location where the encounter took place',
    'self',
  ),
  'description?': type('string | null').describe(
    'Optional notes or description of what happened',
    'self',
  ),
});

const EditEncounterInputSchema = toolScope.type({
  encounterId: UuidSchema.describe('The encounter ID (UUID) to update', 'self'),
  'encounterDate?': IsoDateStringSchema.describe(
    'New date the encounter took place (ISO 8601 date, e.g. "2024-06-15")',
    'self',
  ),
  'friendIds?': UuidSchema.array()
    .atLeastLength(1)
    .describe(
      'Replacement list of friend IDs (UUIDs); replaces all current friends, so include everyone who was involved',
      'self',
    ),
  'encounterType?': type
    .enumerated(...ENCOUNTER_TYPES)
    .describe('New kind of contact: in_person, phone_call, video_call, or message', 'self'),
  'title?': type('string.trim')
    .to(`0 < string <= ${ENCOUNTER_TITLE_MAX_LENGTH}`)
    .or('null')
    .describe('New title; pass null to clear it'),
  'locationText?': type('string | null').describe(
    'New free-text location; pass null to clear it',
    'self',
  ),
  'description?': type('string | null').describe(
    'New notes or description; pass null to clear it',
    'self',
  ),
});

export function registerEncountersTools(
  server: McpServer,
  services: Services,
  getUserId: () => string,
) {
  async function listEncounters(input: typeof ListEncountersInputSchema.infer) {
    return jsonResult(await services.encounters.listEncounters(getUserId(), input));
  }

  async function getEncounter({ encounterId }: typeof GetEncounterInputSchema.infer) {
    const encounter = await services.encounters.findEncounter(getUserId(), encounterId);
    if (encounter === undefined) {
      return textResult('Encounter not found.');
    }
    return jsonResult(encounter);
  }

  async function createEncounter(input: typeof CreateEncounterInputSchema.infer) {
    const encounter = await services.encounters.createEncounter(getUserId(), {
      encounterDate: input.encounterDate,
      friendIds: input.friendIds,
      encounterType: input.encounterType,
      // `title` has no null variant on create; treat an explicit null as unset.
      title: input.title ?? undefined,
      locationText: input.locationText,
      description: input.description,
    });
    return jsonResult(encounter);
  }

  async function editEncounter(input: typeof EditEncounterInputSchema.infer) {
    const userId = getUserId();
    const existing = await services.encounters.findEncounter(userId, input.encounterId);
    if (existing === undefined) {
      return textResult('Encounter not found.');
    }

    // An absent key leaves the field untouched, `null` clears it.
    const update: EncounterUpdateData = {};
    if (input.encounterDate !== undefined) {
      update.encounterDate = input.encounterDate;
    }
    if (input.friendIds !== undefined) {
      update.friendIds = input.friendIds;
    }
    if (input.encounterType !== undefined) {
      update.encounterType = input.encounterType;
    }
    if (input.title !== undefined) {
      update.title = input.title;
    }
    if (input.locationText !== undefined) {
      update.locationText = input.locationText;
    }
    if (input.description !== undefined) {
      update.description = input.description;
    }

    const encounter = await services.encounters.updateEncounter(userId, input.encounterId, update);
    return jsonResult(encounter);
  }

  server.registerTool(
    'list_encounters',
    {
      description:
        'List encounters (meetings, events, interactions) with pagination and filtering. Can filter by friend, date range, or search text. Each encounter shows the title, date, location, and a preview of associated friends.',
      inputSchema: ListEncountersInputSchema,
      annotations: READ_ONLY_TOOL,
    },
    listEncounters,
  );

  server.registerTool(
    'get_encounter',
    {
      description:
        'Get complete details for a single encounter including its title, date, location, description, and all associated friends.',
      inputSchema: GetEncounterInputSchema,
      annotations: READ_ONLY_TOOL,
    },
    getEncounter,
  );

  server.registerTool(
    'create_encounter',
    {
      description:
        'Create a new encounter (meeting, event, or interaction) and associate it with one or more friends. Requires a date and at least one friend. Returns the created encounter with its ID and associated friends.',
      inputSchema: CreateEncounterInputSchema,
      annotations: ADDITIVE_TOOL,
    },
    createEncounter,
  );

  server.registerTool(
    'edit_encounter',
    {
      description:
        'Update an existing encounter. Only the fields you pass are changed; omitted fields keep their current value. Pass null for title, locationText, or description to clear them. Passing friendIds replaces the full list of associated friends. Returns the updated encounter.',
      inputSchema: EditEncounterInputSchema,
      annotations: IDEMPOTENT_EDIT_TOOL,
    },
    editEncounter,
  );
}
