import type { McpServer } from '@modelcontextprotocol/server';
import { type } from 'arktype';
import type { Services } from '../utils/service-factory.js';
import { ADDITIVE_TOOL, READ_ONLY_TOOL } from './tool-annotations.js';
import { jsonResult } from './tool-result.js';
import { toolScope } from './tool-scope.js';
import { UuidSchema } from './uuid-schema.js';

const ListFriendNotesInputSchema = toolScope.type({
  friendId: UuidSchema.describe('The friend ID (UUID)', 'self'),
});

const CreateFriendNoteInputSchema = toolScope.type({
  friendId: UuidSchema.describe('The friend ID (UUID) that the note is about', 'self'),
  // Plain describe(): a 'self' description does not survive into the
  // JSON Schema of a morph's input side.
  content: type('string.trim')
    .to('string > 0')
    .describe(
      'The note text as Markdown. Mention a friend, collective or encounter with a link such as [Anna](/friends/{id}), [Club](/collectives/{id}) or [Lunch](/encounters/{id}).',
    ),
  'encounterId?': UuidSchema.or('null').describe(
    'The encounter ID (UUID) where the user learned this',
    'self',
  ),
  'sourceFriendId?': UuidSchema.or('null').describe(
    'The friend ID (UUID) of the friend who told the user this',
    'self',
  ),
  'supersedesNoteId?': UuidSchema.or('null').describe(
    'The ID (UUID) of an older note of the same friend that this note replaces',
    'self',
  ),
});

// Service errors (unknown friend, encounter or note, self-reference, double
// supersede) propagate: the SDK turns a thrown error into an `isError` tool
// result carrying the error message.
export function registerFriendNotesTools(
  server: McpServer,
  services: Services,
  getUserId: () => string,
) {
  async function listFriendNotes({ friendId }: typeof ListFriendNotesInputSchema.infer) {
    return jsonResult(await services.friendNotes.list(getUserId(), friendId));
  }

  async function createFriendNote(input: typeof CreateFriendNoteInputSchema.infer) {
    const note = await services.friendNotes.create(getUserId(), input.friendId, {
      content: input.content,
      encounterId: input.encounterId ?? null,
      sourceFriendId: input.sourceFriendId ?? null,
      supersedesNoteId: input.supersedesNoteId ?? null,
    });
    return jsonResult(note);
  }

  server.registerTool(
    'list_friend_notes',
    {
      description:
        'List all notes about a friend, newest first. Each note has its Markdown text, creation time, the encounter where it was learned, the friend who told it, and supersede links (supersedesNoteId / supersededByNoteId; a superseded note is outdated).',
      inputSchema: ListFriendNotesInputSchema,
      annotations: READ_ONLY_TOOL,
    },
    listFriendNotes,
  );

  server.registerTool(
    'create_friend_note',
    {
      description:
        'Add a note about a friend: a fact or detail the user learned. Optionally link the encounter where it was learned, the friend who told it, and an older note of the same friend that this note replaces. Returns the created note.',
      inputSchema: CreateFriendNoteInputSchema,
      annotations: ADDITIVE_TOOL,
    },
    createFriendNote,
  );
}
