type ReleaseFn = () => void;

class MutexQueue {
  private locked = false;
  private waiters: Array<() => void> = [];

  async acquire(): Promise<ReleaseFn> {
    if (!this.locked) {
      this.locked = true;
      return () => this.release();
    }
    await new Promise<void>((resolve) => {
      this.waiters.push(resolve);
    });
    return () => this.release();
  }

  private release(): void {
    const next = this.waiters.shift();
    if (next) {
      next();
    } else {
      this.locked = false;
    }
  }

  isIdle(): boolean {
    return !this.locked && this.waiters.length === 0;
  }
}

const lockMap = new Map<string, MutexQueue>();

function getOrCreateQueue(key: string): MutexQueue {
  let queue = lockMap.get(key);
  if (!queue) {
    queue = new MutexQueue();
    lockMap.set(key, queue);
  }
  return queue;
}

function cleanupQueue(key: string, queue: MutexQueue): void {
  if (queue.isIdle() && lockMap.get(key) === queue) {
    lockMap.delete(key);
  }
}

/**
 * Acquires a single named lock (e.g. `account:<userId>`, `auction:<auctionId>`, `clan:<clanId>`).
 */
export async function withLock<T>(key: string, fn: () => Promise<T> | T): Promise<T> {
  const queue = getOrCreateQueue(key);
  const release = await queue.acquire();
  try {
    return await fn();
  } finally {
    release();
    cleanupQueue(key, queue);
  }
}

/**
 * Deadlock-free multi-key lock acquisition.
 * Deduplicates and sorts all keys lexicographically before acquiring sequentially.
 */
export async function withLocks<T>(keys: string[], fn: () => Promise<T> | T): Promise<T> {
  const sortedUnique = Array.from(new Set(keys)).sort((a, b) => a.localeCompare(b));
  if (sortedUnique.length === 0) {
    return await fn();
  }
  if (sortedUnique.length === 1) {
    return withLock(sortedUnique[0]!, fn);
  }

  const acquired: Array<{ key: string; queue: MutexQueue; release: ReleaseFn }> = [];
  try {
    for (const key of sortedUnique) {
      const queue = getOrCreateQueue(key);
      const release = await queue.acquire();
      acquired.push({ key, queue, release });
    }
    return await fn();
  } finally {
    for (let i = acquired.length - 1; i >= 0; i--) {
      const entry = acquired[i]!;
      entry.release();
      cleanupQueue(entry.key, entry.queue);
    }
  }
}
