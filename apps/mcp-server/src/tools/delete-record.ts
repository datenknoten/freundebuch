import type { McpServer } from '@modelcontextprotocol/server';
import { type Traversal, type } from 'arktype';
import type { Services } from '../utils/service-factory.js';
import { FRIEND_DETAIL_KINDS, FRIEND_DETAIL_LABELS } from './friend-detail-schemas.js';
import { textResult } from './text-result.js';
import { DELETE_TOOL } from './tool-annotations.js';
import { toolScope } from './tool-scope.js';
import { UuidSchema } from './uuid-schema.js';

const DELETABLE_KINDS = ['friend', 'encounter', 'note', ...FRIEND_DETAIL_KINDS] as const;

const RECORD_LABELS = {
  ...FRIEND_DETAIL_LABELS,
  friend: 'Friend',
  encounter: 'Encounter',
  note: 'Note',
} as const satisfies Record<(typeof DELETABLE_KINDS)[number], string>;

const DeleteRecordFieldsSchema = toolScope.type({
  kind: type.enumerated(...DELETABLE_KINDS).describe('What to delete', 'self'),
  id: UuidSchema.describe(
    'ID (UUID) of the record, from get_friend (details, relationships), find_friends (friends), list_encounters or list_friend_notes',
    'self',
  ),
  'friendId?': UuidSchema.describe(
    'The friend ID (UUID) that the detail, relationship or note belongs to; required for every kind except friend and encounter',
    'self',
  ),
});

type DeleteRecordFields = typeof DeleteRecordFieldsSchema.infer;
type FriendDelete = DeleteRecordFields & { kind: 'friend' };
type EncounterDelete = DeleteRecordFields & { kind: 'encounter' };
type FriendRecordDelete = DeleteRecordFields & {
  kind: Exclude<DeleteRecordFields['kind'], 'friend' | 'encounter'>;
  friendId: string;
};

function checkFriendId(
  data: DeleteRecordFields,
  ctx: Traversal,
): data is FriendDelete | EncounterDelete | FriendRecordDelete {
  if (data.kind !== 'friend' && data.kind !== 'encounter' && data.friendId === undefined) {
    return ctx.mustBe('a delete that passes friendId for this kind');
  }
  return true;
}

const DeleteRecordInputSchema = DeleteRecordFieldsSchema.narrow(checkFriendId);

// Every service throws its not-found error, and the SDK turns it into an `isError` result.
export function registerDeleteRecordTool(
  server: McpServer,
  services: Services,
  getUserId: () => string,
) {
  function deleteOfKind(userId: string, input: typeof DeleteRecordInputSchema.infer) {
    switch (input.kind) {
      case 'friend':
        return services.friends.deleteFriend(userId, input.id);
      case 'encounter':
        return services.encounters.deleteEncounter(userId, input.id);
      case 'phone':
        return services.phones.delete(userId, input.friendId, input.id);
      case 'email':
        return services.emails.delete(userId, input.friendId, input.id);
      case 'address':
        return services.addresses.delete(userId, input.friendId, input.id);
      case 'url':
        return services.urls.delete(userId, input.friendId, input.id);
      case 'date':
        return services.dates.delete(userId, input.friendId, input.id);
      case 'social_profile':
        return services.socialProfiles.delete(userId, input.friendId, input.id);
      case 'professional_history':
        return services.professionalHistory.delete(userId, input.friendId, input.id);
      case 'relationship':
        return services.friends.deleteRelationship(userId, input.friendId, input.id);
      case 'note':
        return services.friendNotes.delete(userId, input.friendId, input.id);
    }
  }

  async function deleteRecord(input: typeof DeleteRecordInputSchema.infer) {
    await deleteOfKind(getUserId(), input);
    return textResult(`${RECORD_LABELS[input.kind]} deleted.`);
  }

  server.registerTool(
    'delete_record',
    {
      description:
        'Delete one record: a friend, an encounter, a note, or one contact detail or relationship of a friend. kind names the type and id its ID. Every kind except friend and encounter needs friendId. Deleting a relationship also deletes its reverse. Deleting a friend removes it everywhere.',
      inputSchema: DeleteRecordInputSchema,
      annotations: DELETE_TOOL,
    },
    deleteRecord,
  );
}
