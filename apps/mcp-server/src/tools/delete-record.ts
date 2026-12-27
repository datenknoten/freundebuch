import type { McpServer } from '@modelcontextprotocol/server';
import { type Traversal, type } from 'arktype';
import type { Services } from '../utils/service-factory.js';
import { FRIEND_DETAIL_KINDS, FRIEND_DETAIL_LABELS } from './friend-detail-schemas.js';
import { DELETE_TOOL } from './tool-annotations.js';
import { textResult } from './tool-result.js';
import { toolScope } from './tool-scope.js';
import { UuidSchema } from './uuid-schema.js';

const DELETABLE_KINDS = ['friend', ...FRIEND_DETAIL_KINDS] as const;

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
type FriendRecordDelete = DeleteRecordFields & {
  kind: Exclude<DeleteRecordFields['kind'], 'friend'>;
  friendId: string;
};

function checkFriendId(
  data: DeleteRecordFields,
  ctx: Traversal,
): data is FriendDelete | FriendRecordDelete {
  if (data.kind !== 'friend' && data.friendId === undefined) {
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
  function deleteFriendRecord(userId: string, input: FriendRecordDelete) {
    const { friendId, id } = input;
    switch (input.kind) {
      case 'phone':
        return services.phones.delete(userId, friendId, id);
      case 'email':
        return services.emails.delete(userId, friendId, id);
      case 'address':
        return services.addresses.delete(userId, friendId, id);
      case 'url':
        return services.urls.delete(userId, friendId, id);
      case 'date':
        return services.dates.delete(userId, friendId, id);
      case 'social_profile':
        return services.socialProfiles.delete(userId, friendId, id);
      case 'professional_history':
        return services.professionalHistory.delete(userId, friendId, id);
      case 'relationship':
        return services.friends.deleteRelationship(userId, friendId, id);
    }
  }

  async function deleteRecord(input: typeof DeleteRecordInputSchema.infer) {
    const userId = getUserId();
    if (input.kind === 'friend') {
      await services.friends.deleteFriend(userId, input.id);
      return textResult('Friend deleted.');
    }
    await deleteFriendRecord(userId, input);
    return textResult(`${FRIEND_DETAIL_LABELS[input.kind]} deleted.`);
  }

  server.registerTool(
    'delete_record',
    {
      description:
        'Delete one record: a friend, or one contact detail or relationship of a friend. kind names the type and id its ID. Every kind except friend needs friendId. Deleting a relationship also deletes its reverse. Deleting a friend removes it everywhere.',
      inputSchema: DeleteRecordInputSchema,
      annotations: DELETE_TOOL,
    },
    deleteRecord,
  );
}
