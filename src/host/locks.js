// Exclusive read-modify-write across tabs.
//
// navigator.locks is the preferred mechanism. Where it is unavailable the
// fallback is a best-effort storage mutex with expiry, so a crashed tab cannot
// wedge the others. Both paths are always serialized within the tab as well.
export function createExclusive(options = {}) {
  const lockName = options.lockName ?? 'shortshorts-heat';
  const locks = options.locks ?? globalThis.navigator?.locks;
  const storage = options.storage ?? safeLocalStorage();
  const sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  let tail = Promise.resolve();

  return function exclusive(task) {
    const result = tail.then(() => {
      if (locks && typeof locks.request === 'function') {
        return locks.request(lockName, { mode: 'exclusive' }, task);
      }
      if (storage) return withStorageMutex(storage, lockName, task, sleep);
      return task();
    });
    tail = result.then(
      () => {},
      () => {},
    );
    return result;
  };
}

function safeLocalStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

async function withStorageMutex(storage, key, task, sleep) {
  const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const deadline = Date.now() + 4000;
  const lockKey = `shortshorts:mutex:${key}`;

  while (Date.now() < deadline) {
    const current = readLock(storage, lockKey);
    if (!current || current.expires < Date.now()) {
      writeLock(storage, lockKey, { token, expires: Date.now() + 5000 });
      const confirmed = readLock(storage, lockKey);
      if (confirmed && confirmed.token === token) {
        try {
          return await task();
        } finally {
          const held = readLock(storage, lockKey);
          if (held && held.token === token) storage.removeItem(lockKey);
        }
      }
    }
    await sleep(20 + Math.floor(Math.random() * 40));
  }
  // Better to apply the update than to hang the page; the next write repairs
  // the state, and heat is a heuristic rather than an exact counter.
  return task();
}

function readLock(storage, key) {
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeLock(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage may be full or blocked; the caller proceeds best-effort.
  }
}
