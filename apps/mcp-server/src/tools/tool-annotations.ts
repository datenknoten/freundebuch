import type { ToolAnnotations } from '@modelcontextprotocol/server';

/** Reads only the user's own data. */
export const READ_ONLY_TOOL = {
  readOnlyHint: true,
  openWorldHint: false,
} as const satisfies ToolAnnotations;

/** Adds a record or overwrites one; not safe to repeat blindly. */
export const WRITE_TOOL = { openWorldHint: false } as const satisfies ToolAnnotations;

/** Deletes a record. */
export const DELETE_TOOL = {
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: false,
} as const satisfies ToolAnnotations;
