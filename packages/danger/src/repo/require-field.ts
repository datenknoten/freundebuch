import { ValidationError } from '@datenknoten/kit';

/**
 * The first capture of `pattern` in a document.
 *
 * @throws {ValidationError} when no line matches; an index row without the field is a broken
 *   document.
 */
export function requireField(path: string, content: string, pattern: RegExp) {
  const value = pattern.exec(content)?.[1];
  if (value === undefined) {
    throw new ValidationError(`${path} has no line that matches ${pattern}`);
  }
  return value.trim();
}
