import { ValidationError } from '@datenknoten/kit';
import { ResourceNotFoundError } from '@freundebuch/backend/errors/resource-not-found.error.js';
import type { McpServer } from '@modelcontextprotocol/server';
import { type ArkErrors, type } from 'arktype';
import type { Services } from '../utils/service-factory.js';
import { withoutCreatedAt } from './agent-output.js';
import {
  FRIEND_DETAIL_KINDS,
  FriendDetailPatchSchemas,
  FriendDetailSchemas,
} from './friend-detail-schemas.js';
import { DELETE_TOOL, WRITE_TOOL } from './tool-annotations.js';
import { jsonResult, textResult } from './tool-result.js';
import { toolScope } from './tool-scope.js';
import { UuidSchema } from './uuid-schema.js';

const FriendDetailPatchSchema = type({ kind: "'phone'" })
  .and(FriendDetailPatchSchemas.phone)
  .or(type({ kind: "'email'" }).and(FriendDetailPatchSchemas.email))
  .or(type({ kind: "'address'" }).and(FriendDetailPatchSchemas.address))
  .or(type({ kind: "'url'" }).and(FriendDetailPatchSchemas.url))
  .or(type({ kind: "'date'" }).and(FriendDetailPatchSchemas.date))
  .or(type({ kind: "'social_profile'" }).and(FriendDetailPatchSchemas.social_profile))
  .or(type({ kind: "'professional_history'" }).and(FriendDetailPatchSchemas.professional_history))
  .describe('The detail; kind chooses the type and the other fields depend on it', 'self');

const FriendIdSchema = UuidSchema.describe('The friend ID (UUID)', 'self');

const SaveFriendDetailInputSchema = toolScope.type({
  friendId: FriendIdSchema,
  'detailId?': UuidSchema.describe(
    'ID (UUID) of the detail to change, from get_friend; omit it to add a new detail',
    'self',
  ),
  detail: FriendDetailPatchSchema,
});

const RemoveFriendDetailInputSchema = toolScope.type({
  friendId: FriendIdSchema,
  kind: type.enumerated(...FRIEND_DETAIL_KINDS).describe('Type of the detail', 'self'),
  detailId: UuidSchema.describe('The ID (UUID) of the detail to remove, from get_friend', 'self'),
});

type FriendDetailKind = (typeof FRIEND_DETAIL_KINDS)[number];

const DETAIL_LABELS = {
  phone: 'Phone',
  email: 'Email',
  address: 'Address',
  url: 'URL',
  date: 'Date',
  social_profile: 'Social profile',
  professional_history: 'Professional history entry',
} as const satisfies Record<FriendDetailKind, string>;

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
  kind: FriendDetailKind;
  userId: string;
  friendId: string;
  detailId: string | undefined;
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
) {
  const result = validate(input);
  if (result instanceof type.errors) {
    throw new ValidationError(`Invalid ${kind} detail: ${result.summary}`);
  }
  return result;
}

async function saveWith<TData, TOutput extends { id: string }>(
  options: SaveDetailOptions<TData, TOutput>,
) {
  const { store, validate, kind, userId, friendId, detailId, fields } = options;
  if (detailId === undefined) {
    return store.add(userId, friendId, validateDetail(validate, kind, withoutNullish(fields)));
  }
  // Read and write are separate statements: a concurrent change of this detail in between is overwritten.
  const stored = (await store.list(userId, friendId)).find((entry) => entry.id === detailId);
  if (stored === undefined) {
    throw new ResourceNotFoundError(DETAIL_LABELS[kind], detailId);
  }
  const merged = validateDetail(validate, kind, withoutNullish({ ...stored, ...fields }));
  return store.update(userId, friendId, detailId, merged);
}

// Service errors (unknown friend or detail, second birthday) propagate: the SDK
// turns a thrown error into an `isError` tool result carrying the error message.
export function registerFriendDetailsTools(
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

  async function removeDetail(
    userId: string,
    friendId: string,
    kind: FriendDetailKind,
    detailId: string,
  ) {
    switch (kind) {
      case 'phone':
        return services.phones.delete(userId, friendId, detailId);
      case 'email':
        return services.emails.delete(userId, friendId, detailId);
      case 'address':
        return services.addresses.delete(userId, friendId, detailId);
      case 'url':
        return services.urls.delete(userId, friendId, detailId);
      case 'date':
        return services.dates.delete(userId, friendId, detailId);
      case 'social_profile':
        return services.socialProfiles.delete(userId, friendId, detailId);
      case 'professional_history':
        return services.professionalHistory.delete(userId, friendId, detailId);
    }
  }

  async function saveFriendDetail(input: typeof SaveFriendDetailInputSchema.infer) {
    const { kind, ...fields } = input.detail;
    const saved = await saveDetail({
      kind,
      userId: getUserId(),
      friendId: input.friendId,
      detailId: input.detailId,
      fields,
    });
    return jsonResult(withoutCreatedAt(saved));
  }

  async function removeFriendDetail(input: typeof RemoveFriendDetailInputSchema.infer) {
    await removeDetail(getUserId(), input.friendId, input.kind, input.detailId);
    return textResult('Detail removed.');
  }

  server.registerTool(
    'save_friend_detail',
    {
      description:
        'Add a contact detail to a friend, or change one. Without detailId it adds a new phone, email, address, url, date, social_profile, or professional_history entry; detail.kind chooses the type. With detailId (from get_friend) it changes that detail: only the fields you pass change, null clears an optional field, and kind must match the existing detail. Required when adding: phone: phoneNumber, phoneType; email: emailAddress, emailType; address: addressType; url: url, urlType; date: dateValue, dateType; social_profile: platform plus profileUrl or username; professional_history: fromMonth, fromYear plus jobTitle or organization. Phone numbers need international format with country code. A friend has at most one birthday. Returns the saved detail with its ID.',
      inputSchema: SaveFriendDetailInputSchema,
      annotations: WRITE_TOOL,
    },
    saveFriendDetail,
  );

  server.registerTool(
    'remove_friend_detail',
    {
      description:
        'Remove one contact detail from a friend. Pass its kind and its ID from get_friend.',
      inputSchema: RemoveFriendDetailInputSchema,
      annotations: DELETE_TOOL,
    },
    removeFriendDetail,
  );
}
