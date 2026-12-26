import type { ToolAnnotations } from '@modelcontextprotocol/server';

/** Reads only the user's own data. */
export const READ_ONLY_TOOL = {
  readOnlyHint: true,
  openWorldHint: false,
} as const satisfies ToolAnnotations;

/** Only adds new records. */
export const ADDITIVE_TOOL = {
  destructiveHint: false,
  openWorldHint: false,
} as const satisfies ToolAnnotations;

/** Overwrites or clears values; a repeated call changes nothing more. */
export const IDEMPOTENT_EDIT_TOOL = {
  idempotentHint: true,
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
