import { UsageError } from '@datenknoten/kit';

/**
 * The entries of `known` that a comma-separated list names.
 *
 * @throws {UsageError} for a name that `known` does not have.
 */
export function selectFrom<T extends string>(list: string, known: readonly T[], label: string) {
  function toKnown(name: string) {
    const found = known.find((candidate) => candidate === name.trim());
    if (found === undefined) {
      throw new UsageError(`Unknown ${label} "${name}"; known: ${known.join(', ')}.`);
    }
    return found;
  }
  return list.split(',').map(toKnown);
}
