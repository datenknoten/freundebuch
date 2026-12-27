import { ResourceNotFoundError } from '@freundebuch/backend/errors/resource-not-found.error.js';
import type { McpServer } from '@modelcontextprotocol/server';
import { type Traversal, type } from 'arktype';
import type { Services } from '../utils/service-factory.js';
import { READ_ONLY_TOOL, WRITE_TOOL } from './tool-annotations.js';
import { jsonResult } from './tool-result.js';
import { toolScope } from './tool-scope.js';
import { UuidSchema } from './uuid-schema.js';

const ListFriendNotesInputSchema = toolScope.type({
  friendId: UuidSchema.describe('The friend ID (UUID)', 'self'),
});

const SaveFriendNoteFieldsSchema = toolScope.type({
  friendId: UuidSchema.describe('The friend ID (UUID) that the note is about', 'self'),
  'noteId?': UuidSchema.describe(
    'ID (UUID) of the note to change, from list_friend_notes; omit it to add a note',
    'self',
  ),
  // Plain describe(): a 'self' description does not survive into the
  // JSON Schema of a morph's input side.
  'content?': type('string.trim')
    .to('string > 0')
    .describe(
      'The note text as Markdown. Mention a friend, collective or encounter with a link such as [Anna](/friends/{id}), [Club](/collectives/{id}) or [Lunch](/encounters/{id}); required for a new note',
    ),
  'encounterId?': UuidSchema.or('null').describe(
    'The encounter ID (UUID) where the user learned this; null removes the link',
    'self',
  ),
  'sourceFriendId?': UuidSchema.or('null').describe(
    'The friend ID (UUID) of the friend who told the user this; null removes the link',
    'self',
  ),
  'supersedesNoteId?': UuidSchema.or('null').describe(
    'The ID (UUID) of an older note of the same friend that this note replaces; null removes the link',
    'self',
  ),
});

type SaveFriendNoteFields = typeof SaveFriendNoteFieldsSchema.infer;
type NoteChange = SaveFriendNoteFields & { noteId: string };
type NewNote = SaveFriendNoteFields & { noteId?: undefined; content: string };

function checkNewNote(data: SaveFriendNoteFields, ctx: Traversal): data is NoteChange | NewNote {
  if (data.noteId === undefined && data.content === undefined) {
    return ctx.mustBe('a new note with content');
  }
  return true;
}

const SaveFriendNoteInputSchema = SaveFriendNoteFieldsSchema.narrow(checkNewNote);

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

  async function createFriendNote(input: NewNote) {
    const note = await services.friendNotes.create(getUserId(), input.friendId, {
      content: input.content,
      encounterId: input.encounterId ?? null,
      sourceFriendId: input.sourceFriendId ?? null,
      supersedesNoteId: input.supersedesNoteId ?? null,
    });
    return jsonResult(note);
  }

  // update() replaces the whole note, so a link the input leaves out keeps its stored value.
  async function changeFriendNote(input: NoteChange) {
    const userId = getUserId();
    const { friendId, noteId } = input;
    // Read and write are separate statements: a concurrent change of this note in between is overwritten.
    const stored = (await services.friendNotes.list(userId, friendId)).find(
      (note) => note.id === noteId,
    );
    if (stored === undefined) {
      throw new ResourceNotFoundError('Note', noteId);
    }
    const note = await services.friendNotes.update(userId, friendId, noteId, {
      content: input.content ?? stored.content,
      encounterId:
        'encounterId' in input ? (input.encounterId ?? null) : (stored.encounter?.id ?? null),
      sourceFriendId:
        'sourceFriendId' in input
          ? (input.sourceFriendId ?? null)
          : (stored.sourceFriend?.id ?? null),
      supersedesNoteId:
        'supersedesNoteId' in input ? (input.supersedesNoteId ?? null) : stored.supersedesNoteId,
    });
    return jsonResult(note);
  }

  async function saveFriendNote(input: typeof SaveFriendNoteInputSchema.infer) {
    if (input.noteId === undefined) {
      return createFriendNote(input);
    }
    return changeFriendNote(input);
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
    'save_friend_note',
    {
      description:
        'Add a note about a friend (a fact or detail the user learned) or change one. Without noteId it adds a note and content is required. With noteId only the passed fields change, and null removes a link. Optionally link the encounter where the user learned it, the friend who told it, and an older note of the same friend that this note replaces. To delete a note, use delete_record. Returns the saved note.',
      inputSchema: SaveFriendNoteInputSchema,
      annotations: WRITE_TOOL,
    },
    saveFriendNote,
  );
}
