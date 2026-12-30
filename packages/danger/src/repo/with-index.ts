import { ValidationError } from '@datenknoten/kit';

/**
 * The README with the table between the markers of `name` replaced by `table`.
 *
 * @throws {ValidationError} when a marker is missing.
 */
export function withIndex(readme: string, name: string, table: string) {
  const start = `<!-- generated:${name}:start -->`;
  const end = `<!-- generated:${name}:end -->`;
  const before = readme.indexOf(start);
  const after = readme.indexOf(end);
  if (before === -1 || after === -1) {
    throw new ValidationError(`The README lacks the ${start} and ${end} markers`);
  }
  return `${readme.slice(0, before + start.length)}\n${table}\n${readme.slice(after)}`;
}
