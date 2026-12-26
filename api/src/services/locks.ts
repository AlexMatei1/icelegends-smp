const locks = new Map<string, Promise<unknown>>();

/**
 * Serializes async operations sharing the same key (e.g. `account:12` or `auction:4`)
 * to prevent TOCTOU double-spend or double-bid race conditions.
 */
export async function withLock<T>(key: string, fn: () => Promise<T> | T): Promise<T> {
  const prev = locks.get(key) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const tail = prev.then(() => gate);
  locks.set(key, tail);

  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (locks.get(key) === tail) {
      locks.delete(key);
    }
  }
}
