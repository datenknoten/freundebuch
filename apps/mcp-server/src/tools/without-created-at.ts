/** Drops the bookkeeping timestamp of a friend detail; an agent never needs it. */
export function withoutCreatedAt<T extends { createdAt: string }>(entry: T) {
  const { createdAt: _createdAt, ...rest } = entry;
  return rest;
}
