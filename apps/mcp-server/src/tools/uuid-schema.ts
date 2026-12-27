import { type Traversal, type } from 'arktype';

const StandardUuidSchema = type('string.uuid');

function checkUuid(value: string, ctx: Traversal) {
  if (StandardUuidSchema.allows(value) === false) {
    return ctx.mustBe('a UUID');
  }
  return true;
}

/**
 * A UUID that tools/list advertises as a plain string. `string.uuid` renders as a
 * three-branch anyOf with a regex, about 430 characters per field. Use it only
 * inside a `toolScope.type(...)` root.
 */
export const UuidSchema = type('string').narrow(checkUuid);
