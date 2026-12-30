import { ValidationError } from '@datenknoten/kit';
import { ResourceNotFoundError } from '@freundebuch/backend/errors/resource-not-found.error.js';
import type {
  FriendCreateData,
  FriendEditData,
  FriendUpdateData,
} from '@freundebuch/backend/services/friends/friends.service.js';
import type {
  RelationshipCreateData,
  RelationshipUpdateData,
} from '@freundebuch/backend/services/friends/relationship.service.js';
import {
  DeceasedDatePrecisionSchema,
  type DeceasedProblem,
  type FriendResponse,
  findDeceasedProblem,
  IsoDateStringSchema,
  MAX_SUB_RESOURCES,
} from '@freundebuch/shared/index.js';
import type { McpServer } from '@modelcontextprotocol/server';
import { type ArkErrors, type Traversal, type } from 'arktype';
import type { Services } from '../utils/service-factory.js';
import { toAgentFriend } from './agent-output.js';
import {
  FRIEND_DETAIL_LABELS,
  type FriendDetailEntry,
  FriendDetailEntrySchema,
  type FriendDetailKind,
  FriendDetailSchemas,
} from './friend-detail-schemas.js';
import { PartialSaveError } from './partial-save.error.js';
import { textResult } from './text-result.js';
import { toEditedFriend } from './to-edited-friend.js';
import { WRITE_TOOL } from './tool-annotations.js';
import { jsonResult } from './tool-result.js';
import { toolScope } from './tool-scope.js';
import { UuidSchema } from './uuid-schema.js';
import { withoutCreatedAt } from './without-created-at.js';

//#region Input schema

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

const DeceasedFieldsSchema = type({
  date: IsoDateStringSchema.or('null').describe(
    'Date of death (ISO 8601), or null when unknown',
    'self',
  ),
  datePrecision: DeceasedDatePrecisionSchema.or('null').describe(
    'Precision of date: day, month or year; null together with a null date',
    'self',
  ),
});

const DECEASED_MESSAGES = {
  unpaired_precision: 'a date of death given together with its datePrecision',
  future_date: 'a date of death that is not in the future',
} as const satisfies Record<DeceasedProblem, string>;

function checkDeceased(data: typeof DeceasedFieldsSchema.infer, ctx: Traversal) {
  const problem = findDeceasedProblem(data);
  if (problem !== undefined) {
    return ctx.mustBe(DECEASED_MESSAGES[problem]);
  }
  return true;
}

const DeceasedSchema = DeceasedFieldsSchema.narrow(checkDeceased);

const SaveFriendFieldsSchema = toolScope.type({
  'friendId?': UuidSchema.describe(
    'ID (UUID) of the friend to change; omit it to create a new friend',
    'self',
  ),
  'displayName?': type('string > 0').describe(
    'Name shown everywhere, e.g. "Anna Schmidt"; required for a new friend',
    'self',
  ),
  'nickname?': type('string | null').describe('Nickname; null clears it', 'self'),
  'namePrefix?': type('string | null').describe('Name prefix; null clears it', 'self'),
  'nameFirst?': type('string | null').describe('First name; null clears it', 'self'),
  'nameMiddle?': type('string | null').describe('Middle name; null clears it', 'self'),
  'nameLast?': type('string | null').describe('Last name; null clears it', 'self'),
  'nameSuffix?': type('string | null').describe('Name suffix; null clears it', 'self'),
  'maidenName?': type('string | null').describe('Maiden name; null clears it', 'self'),
  'interests?': type('string | null').describe(
    'Personal interests and hobbies; null clears it',
    'self',
  ),
  'metInfo?': MetInfoSchema.or('null').describe(
    'How the user met the friend; replaces the whole record, null removes it',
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
  'deceased?': DeceasedSchema.or('null').describe(
    'Marks the friend as deceased; date and datePrecision are both set or both null (date unknown); null marks the friend as alive',
    'self',
  ),
  'circleIds?': UuidSchema.array().describe(
    'Replaces all circles of the friend with these circle IDs (from list_circles); [] removes the friend from every circle',
    'self',
  ),
  'details?': FriendDetailEntrySchema.array()
    .atMostLength(MAX_SUB_RESOURCES)
    .describe('Contact details and relationships to add or change, at most 30 per call', 'self'),
});

type SaveFriendFields = typeof SaveFriendFieldsSchema.infer;
type FriendChange = SaveFriendFields & { friendId: string };
type NewFriend = SaveFriendFields & { friendId?: undefined; displayName: string };

function isPrimary(entry: { isPrimary?: boolean }) {
  return entry.isPrimary === true;
}

function isBirthday(entry: { dateType?: string }) {
  return entry.dateType === 'birthday';
}

function entriesOfKind<K extends FriendDetailKind>(details: readonly FriendDetailEntry[], kind: K) {
  return details.filter(
    (entry): entry is Extract<FriendDetailEntry, { kind: K }> => entry.kind === kind,
  );
}

function checkSaveFriend(data: SaveFriendFields, ctx: Traversal): data is FriendChange | NewFriend {
  if (data.friendId === undefined && data.displayName === undefined) {
    return ctx.mustBe('a new friend with displayName');
  }
  if (data.archiveReason !== undefined && data.archived !== true) {
    return ctx.mustBe('a save that passes archived: true together with archiveReason');
  }
  if (data.friendId !== undefined) {
    return true;
  }
  const details = data.details ?? [];
  if (details.some((entry) => entry.id !== undefined) === true) {
    return ctx.mustBe('a new friend whose details have no id');
  }
  if (entriesOfKind(details, 'phone').filter(isPrimary).length > 1) {
    return ctx.mustBe('a new friend with at most one primary phone');
  }
  if (entriesOfKind(details, 'email').filter(isPrimary).length > 1) {
    return ctx.mustBe('a new friend with at most one primary email');
  }
  if (entriesOfKind(details, 'address').filter(isPrimary).length > 1) {
    return ctx.mustBe('a new friend with at most one primary address');
  }
  if (entriesOfKind(details, 'professional_history').filter(isPrimary).length > 1) {
    return ctx.mustBe('a new friend with at most one primary professional history entry');
  }
  if (entriesOfKind(details, 'date').filter(isBirthday).length > 1) {
    return ctx.mustBe('a new friend with at most one birthday');
  }
  return true;
}

const SaveFriendInputSchema = SaveFriendFieldsSchema.narrow(checkSaveFriend);

//#endregion

//#region Core fields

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

type ClearableFriendField = (typeof CLEARABLE_FRIEND_FIELDS)[number];

// A new friend has nothing to clear, so a null is left out.
function toFriendCreateFields(input: NewFriend) {
  const fields: Partial<Record<ClearableFriendField, string>> = {};
  for (const field of CLEARABLE_FRIEND_FIELDS) {
    const value = input[field];
    if (typeof value === 'string') {
      fields[field] = value;
    }
  }
  return fields;
}

// An absent key leaves the column untouched, `null` clears it.
function toFriendUpdateData(input: FriendChange) {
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
  if (input.deceased !== undefined) {
    update.deceased = input.deceased;
  }
  return update;
}

//#endregion

//#region Details

type ContactDetailKind = Exclude<FriendDetailKind, 'relationship'>;

interface ContactDetailStep {
  index: number;
  kind: ContactDetailKind;
  id?: string;
  fields: Record<string, unknown>;
}

interface NewRelationshipStep {
  index: number;
  kind: 'relationship';
  id: undefined;
  data: RelationshipCreateData;
}

interface RelationshipNotesStep {
  index: number;
  kind: 'relationship';
  id: string;
  /** Absent when the entry passes no notes and so changes nothing. */
  update?: RelationshipUpdateData;
}

type DetailStep = ContactDetailStep | NewRelationshipStep | RelationshipNotesStep;

type NewContactDetails = Pick<
  FriendCreateData,
  'phones' | 'emails' | 'addresses' | 'urls' | 'dates' | 'socialProfiles' | 'professionalHistory'
>;

interface PreparedDetails {
  steps: DetailStep[];
  newContacts: NewContactDetails;
}

interface DetailStore<TData, TOutput extends { id: string }> {
  list(userExternalId: string, friendExternalId: string): Promise<TOutput[]>;
  add(userExternalId: string, friendExternalId: string, data: TData): Promise<TOutput>;
  update(
    userExternalId: string,
    friendExternalId: string,
    detailExternalId: string,
    data: TData,
  ): Promise<TOutput>;
}

interface DetailTarget {
  kind: ContactDetailKind;
  index: number;
  userId: string;
  friendId: string;
  detailId?: string;
  fields: Record<string, unknown>;
}

interface SaveDetailOptions<TData, TOutput extends { id: string }> extends DetailTarget {
  store: DetailStore<TData, TOutput>;
  validate: (input: unknown) => TData | ArkErrors;
}

// In a change null clears a field, and a stored detail marks an empty optional field with
// undefined. The add schemas accept neither and treat an absent optional field as empty.
function withoutNullish(fields: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== null && value !== undefined),
  );
}

function validateDetail<TData>(
  validate: (input: unknown) => TData | ArkErrors,
  kind: FriendDetailKind,
  input: Record<string, unknown>,
  index: number,
) {
  const result = validate(input);
  if (result instanceof type.errors) {
    throw new ValidationError(`Invalid ${kind} detail at details[${index}]: ${result.summary}`);
  }
  return result;
}

async function saveWith<TData, TOutput extends { id: string }>(
  options: SaveDetailOptions<TData, TOutput>,
) {
  const { store, validate, kind, index, userId, friendId, detailId, fields } = options;
  if (detailId === undefined) {
    return store.add(
      userId,
      friendId,
      validateDetail(validate, kind, withoutNullish(fields), index),
    );
  }
  // Read and write are separate statements: a concurrent change of this detail in between is overwritten.
  const stored = (await store.list(userId, friendId)).find((entry) => entry.id === detailId);
  if (stored === undefined) {
    throw new ResourceNotFoundError(FRIEND_DETAIL_LABELS[kind], detailId);
  }
  const merged = validateDetail(validate, kind, withoutNullish({ ...stored, ...fields }), index);
  return store.update(userId, friendId, detailId, merged);
}

function collectNewContact(
  newContacts: NewContactDetails,
  kind: ContactDetailKind,
  index: number,
  fields: Record<string, unknown>,
) {
  const input = withoutNullish(fields);
  switch (kind) {
    case 'phone':
      newContacts.phones.push(validateDetail(FriendDetailSchemas.phone, kind, input, index));
      return;
    case 'email':
      newContacts.emails.push(validateDetail(FriendDetailSchemas.email, kind, input, index));
      return;
    case 'address':
      newContacts.addresses.push(validateDetail(FriendDetailSchemas.address, kind, input, index));
      return;
    case 'url':
      newContacts.urls.push(validateDetail(FriendDetailSchemas.url, kind, input, index));
      return;
    case 'date':
      newContacts.dates.push(validateDetail(FriendDetailSchemas.date, kind, input, index));
      return;
    case 'social_profile':
      newContacts.socialProfiles.push(
        validateDetail(FriendDetailSchemas.social_profile, kind, input, index),
      );
      return;
    case 'professional_history':
      newContacts.professionalHistory.push(
        validateDetail(FriendDetailSchemas.professional_history, kind, input, index),
      );
      return;
  }
}

// The service does not check self-relations, and the database check would surface as an
// unmapped error, so the tool refuses them before the first write.
function prepareRelationship(
  friendId: string | undefined,
  index: number,
  entry: Extract<FriendDetailEntry, { kind: 'relationship' }>,
) {
  const { kind: _kind, id, ...fields } = entry;
  if (id !== undefined) {
    if ('relatedFriendId' in fields || 'relationshipTypeId' in fields) {
      throw new ValidationError(
        `Invalid relationship detail at details[${index}]: only notes can change; delete the relationship with delete_record and add a new one`,
      );
    }
    const update = 'notes' in fields ? { notes: fields.notes } : undefined;
    return { index, kind: 'relationship', id, update } satisfies RelationshipNotesStep;
  }
  const data = validateDetail(
    FriendDetailSchemas.relationship,
    'relationship',
    withoutNullish(fields),
    index,
  );
  if (data.relatedFriendId === friendId) {
    throw new ValidationError(
      `Invalid relationship detail at details[${index}]: a friend cannot be related to themselves`,
    );
  }
  return { index, kind: 'relationship', id: undefined, data } satisfies NewRelationshipStep;
}

/** Validates every entry before the first write; throws `ValidationError` naming its index. */
function prepareDetails(input: FriendChange | NewFriend) {
  const prepared: PreparedDetails = {
    steps: [],
    newContacts: {
      phones: [],
      emails: [],
      addresses: [],
      urls: [],
      dates: [],
      socialProfiles: [],
      professionalHistory: [],
    },
  };
  for (const [index, entry] of (input.details ?? []).entries()) {
    if (entry.kind === 'relationship') {
      prepared.steps.push(prepareRelationship(input.friendId, index, entry));
      continue;
    }
    const { kind, id, ...fields } = entry;
    if (id === undefined) {
      collectNewContact(prepared.newContacts, kind, index, fields);
    }
    prepared.steps.push({ index, kind, id, fields });
  }
  return prepared;
}

//#endregion

/**
 * Runs the writes of one save in order. A failure after a written step becomes a
 * `PartialSaveError` that names the saved steps; a failure of the first step propagates.
 */
function createStepRunner() {
  const saved: string[] = [];

  async function step<T>(label: string, run: () => Promise<T>) {
    try {
      const result = await run();
      saved.push(label);
      return result;
    } catch (error) {
      if (saved.length === 0) {
        throw error;
      }
      throw new PartialSaveError(label, saved, error);
    }
  }

  return { saved, step };
}

// Service errors (unknown friend, detail or circle, second birthday, duplicate relationship)
// propagate: the SDK turns a thrown error into an `isError` tool result carrying the message.
export function registerSaveFriendTool(
  server: McpServer,
  services: Services,
  getUserId: () => string,
) {
  function saveDetail(target: DetailTarget) {
    switch (target.kind) {
      case 'phone':
        return saveWith({ ...target, store: services.phones, validate: FriendDetailSchemas.phone });
      case 'email':
        return saveWith({ ...target, store: services.emails, validate: FriendDetailSchemas.email });
      case 'address':
        return saveWith({
          ...target,
          store: services.addresses,
          validate: FriendDetailSchemas.address,
        });
      case 'url':
        return saveWith({ ...target, store: services.urls, validate: FriendDetailSchemas.url });
      case 'date':
        return saveWith({ ...target, store: services.dates, validate: FriendDetailSchemas.date });
      case 'social_profile':
        return saveWith({
          ...target,
          store: services.socialProfiles,
          validate: FriendDetailSchemas.social_profile,
        });
      case 'professional_history':
        return saveWith({
          ...target,
          store: services.professionalHistory,
          validate: FriendDetailSchemas.professional_history,
        });
    }
  }

  async function saveDetailStep(
    userId: string,
    friendId: string,
    detail: DetailStep,
    edited: FriendResponse,
  ) {
    if (detail.kind !== 'relationship') {
      return saveDetail({
        kind: detail.kind,
        index: detail.index,
        userId,
        friendId,
        detailId: detail.id,
        fields: detail.fields,
      });
    }
    if (detail.id === undefined) {
      return services.friends.addRelationship(userId, friendId, detail.data);
    }
    if (detail.update !== undefined) {
      return services.friends.updateRelationship(userId, friendId, detail.id, detail.update);
    }
    const relationshipId = detail.id;
    const stored = edited.relationships?.find((entry) => entry.id === relationshipId);
    if (stored === undefined) {
      throw new ResourceNotFoundError('Relationship', relationshipId);
    }
    return stored;
  }

  async function createFriend(input: NewFriend, prepared: PreparedDetails) {
    const userId = getUserId();
    const { saved, step } = createStepRunner();
    const data: FriendCreateData = {
      displayName: input.displayName,
      ...toFriendCreateFields(input),
      ...(input.metInfo === undefined || input.metInfo === null ? {} : { metInfo: input.metInfo }),
      ...prepared.newContacts,
    };
    const friend = await step('friend', () => services.friends.createFriend(userId, data));
    saved[0] = `friend ${friend.id}`;

    if (
      input.isFavorite !== undefined ||
      input.archived !== undefined ||
      input.deceased !== undefined
    ) {
      const state: FriendEditData = {
        fields: input.deceased === undefined ? {} : { deceased: input.deceased },
        isFavorite: input.isFavorite,
        archived: input.archived,
        archiveReason: input.archiveReason,
      };
      await step('favorite, archive and deceased state', () =>
        services.friends.editFriend(userId, friend.id, state),
      );
    }

    for (const detail of prepared.steps) {
      if (detail.kind === 'relationship' && detail.id === undefined) {
        const relationship = detail.data;
        await step(`details[${detail.index}] (relationship)`, () =>
          services.friends.addRelationship(userId, friend.id, relationship),
        );
      }
    }

    const { circleIds } = input;
    if (circleIds !== undefined) {
      await step('circles', () => services.circles.setFriendCircles(userId, friend.id, circleIds));
    }

    return jsonResult(toAgentFriend(await services.friends.getFriend(userId, friend.id)));
  }

  async function changeFriend(input: FriendChange, prepared: PreparedDetails) {
    const userId = getUserId();
    const { friendId } = input;
    // Always runs: with nothing to change it only locks and reads the friend, which
    // doubles as the existence check before any detail is written.
    const edited = await services.friends.editFriend(userId, friendId, {
      fields: toFriendUpdateData(input),
      metInfo: input.metInfo,
      isFavorite: input.isFavorite,
      archived: input.archived,
      archiveReason: input.archiveReason,
    });
    if (edited === undefined) {
      return textResult('Friend not found.');
    }
    const { saved, step } = createStepRunner();
    saved.push('core fields');

    const details = [];
    for (const detail of prepared.steps) {
      const result = await step(`details[${detail.index}] (${detail.kind})`, () =>
        saveDetailStep(userId, friendId, detail, edited),
      );
      details.push({ kind: detail.kind, ...withoutCreatedAt(result) });
    }

    const { circleIds } = input;
    if (circleIds === undefined) {
      return jsonResult({ friend: toEditedFriend(edited), details });
    }
    const circles = await step('circles', () =>
      services.circles.setFriendCircles(userId, friendId, circleIds),
    );
    return jsonResult({
      friend: toEditedFriend(edited),
      details,
      circles: circles.map((circle) => ({ id: circle.id, name: circle.name })),
    });
  }

  async function saveFriend(input: typeof SaveFriendInputSchema.infer) {
    const prepared = prepareDetails(input);
    if (input.friendId === undefined) {
      return createFriend(input, prepared);
    }
    return changeFriend(input, prepared);
  }

  server.registerTool(
    'save_friend',
    {
      description:
        'Create a friend or change one. Without friendId it creates a friend, and displayName is required. With friendId (from find_friends or get_friend) it changes that friend: only the fields you pass change, and null clears a name part, nickname, interests, metInfo (the "how we met" record) or deceased. details adds or changes phones, emails, addresses, urls, dates, social profiles, professional history and relationships: an entry without id adds one, and an entry with id (from get_friend) changes only its passed fields. circleIds replaces all circles of the friend. Phone numbers need international format with country code. A friend has at most one birthday. To remove a detail, a relationship or the friend, use delete_record. Changes apply in order: core fields, then details, then circles. If one fails, the error names the changes that were already saved. Returns the created friend with all IDs, or the changed core fields, each saved detail and the circles.',
      inputSchema: SaveFriendInputSchema,
      annotations: WRITE_TOOL,
    },
    saveFriend,
  );
}
