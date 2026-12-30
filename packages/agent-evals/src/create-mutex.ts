/** Returns a function that runs its tasks one after the other, in call order. */
export function createMutex() {
  let tail: Promise<unknown> = Promise.resolve();
  return function runExclusive<T>(task: () => Promise<T>) {
    const result = tail.then(task);
    tail = result.catch(() => undefined);
    return result;
  };
}
