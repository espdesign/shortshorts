export function fakeStore({ delay = 0 } = {}) {
  const data = new Map();
  const listeners = new Map();
  const pause = () => (delay ? new Promise((resolve) => setTimeout(resolve, delay)) : Promise.resolve());
  return {
    data,
    async read(key, fallback) {
      await pause();
      return data.has(key) ? data.get(key) : fallback;
    },
    async write(key, value) {
      await pause();
      data.set(key, value);
      for (const callback of listeners.get(key) ?? []) callback(value);
    },
    subscribe(key, callback) {
      listeners.set(key, [...(listeners.get(key) ?? []), callback]);
      return () => listeners.set(key, (listeners.get(key) ?? []).filter((cb) => cb !== callback));
    },
  };
}

export function fakeWebLocks() {
  // Mimics the browser-wide exclusive lock shared by every tab.
  let tail = Promise.resolve();
  return {
    request(name, options, task) {
      const result = tail.then(task);
      tail = result.then(() => {}, () => {});
      return result;
    },
  };
}

export function fakeLocalStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}
