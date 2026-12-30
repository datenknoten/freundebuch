import type { EncounterUpdateData } from '@freundebuch/backend/services/encounters.service.js';
import {
  ENCOUNTER_TITLE_MAX_LENGTH,
  ENCOUNTER_TYPES,
  IsoDateStringSchema,
} from '@freundebuch/shared/index.js';
import type { McpServer } from '@modelcontextprotocol/server';
import { type Traversal, type } from 'arktype';
import type { Services } from '../utils/service-factory.js';
import { textResult } from './text-result.js';
import { READ_ONLY_TOOL, WRITE_TOOL } from './tool-annotations.js';
import { jsonResult } from './tool-result.js';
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

const SaveEncounterFieldsSchema = toolScope.type({
  'encounterId?': UuidSchema.describe(
    'ID (UUID) of the encounter to change; omit it to create one',
    'self',
  ),
  'encounterDate?': IsoDateStringSchema.describe(
    'Date the encounter took place (ISO 8601 date, e.g. "2024-06-15"); required for a new encounter',
    'self',
  ),
  'friendIds?': UuidSchema.array()
    .atLeastLength(1)
    .describe(
      'IDs (UUIDs) of the friends involved; required for a new encounter; on a change it replaces all friends, so include everyone',
      'self',
    ),
  'encounterType?': type
    .enumerated(...ENCOUNTER_TYPES)
    .describe(
      'Kind of contact: in_person, phone_call, video_call, or message; default in_person for a new encounter',
      'self',
    ),
  // Plain describe() on the trimmed field: a 'self' description does not
  // survive into the JSON Schema of a morph's input side.
  'title?': type('string.trim')
    .to(`0 < string <= ${ENCOUNTER_TITLE_MAX_LENGTH}`)
    .or('null')
    .describe(
      'Optional title; if omitted the UI derives a label for calls/messages; pass null to clear it',
    ),
  'locationText?': type('string | null').describe(
    'Free-text location where the encounter took place; pass null to clear it',
    'self',
  ),
  'description?': type('string | null').describe(
    'Notes or description of what happened; pass null to clear it',
    'self',
  ),
});

type SaveEncounterFields = typeof SaveEncounterFieldsSchema.infer;
type EncounterChange = SaveEncounterFields & { encounterId: string };
type NewEncounter = SaveEncounterFields & {
  encounterId?: undefined;
  encounterDate: string;
  friendIds: string[];
};

function checkNewEncounter(
  data: SaveEncounterFields,
  ctx: Traversal,
): data is EncounterChange | NewEncounter {
  if (
    data.encounterId === undefined &&
    (data.encounterDate === undefined || data.friendIds === undefined)
  ) {
    return ctx.mustBe('a new encounter with encounterDate and friendIds');
  }
  return true;
}

const SaveEncounterInputSchema = SaveEncounterFieldsSchema.narrow(checkNewEncounter);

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

  async function createEncounter(input: NewEncounter) {
    const encounter = await services.encounters.createEncounter(getUserId(), {
      encounterDate: input.encounterDate,
      friendIds: input.friendIds,
      encounterType: input.encounterType ?? 'in_person',
      // `title` has no null variant on create; treat an explicit null as unset.
      title: input.title ?? undefined,
      locationText: input.locationText,
      description: input.description,
    });
    return jsonResult(encounter);
  }

  async function editEncounter(input: EncounterChange) {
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

  async function saveEncounter(input: typeof SaveEncounterInputSchema.infer) {
    if (input.encounterId === undefined) {
      return createEncounter(input);
    }
    return editEncounter(input);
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
    'save_encounter',
    {
      description:
        'Create an encounter (meeting, call, message or other contact with friends) or change one. Without encounterId it creates one: encounterDate and at least one friend are required. With encounterId (from list_encounters) only the fields you pass change; null clears title, locationText or description, and friendIds replaces all friends. To delete an encounter, use delete_record. Returns the encounter with its ID and friends.',
      inputSchema: SaveEncounterInputSchema,
      annotations: WRITE_TOOL,
    },
    saveEncounter,
  );
}
