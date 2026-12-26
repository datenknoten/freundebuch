import { type JsonSchema, scope } from 'arktype';

function advertiseNarrowBase(ctx: { base: JsonSchema }) {
  return ctx.base;
}

/**
 * Scope for tool input schemas that nest a narrowed schema (phone number, country
 * code, social profile, ...). A narrow has no JSON Schema form, and ArkType throws
 * when the SDK converts it for tools/list. Root schemas created through this scope
 * advertise the base type instead, and validation still runs the narrow.
 */
export const toolScope = scope(
  {},
  { toJsonSchema: { fallback: { predicate: advertiseNarrowBase } } },
);
