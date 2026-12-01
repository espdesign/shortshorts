// Userscript storage implementation of the HeatStore interface. Keys are
// namespaced so additional platforms can share the same heat value later.
export function createGmStore({ prefix = 'shortshorts:', gm = globalThis } = {}) {
  const keyFor = (key) => `${prefix}${key}`;
  return {
    async read(key, fallback) {
      const value = await gm.GM_getValue(keyFor(key), undefined);
      return value === undefined || value === null ? fallback : value;
    },
    async write(key, value) {
      await gm.GM_setValue(keyFor(key), value);
    },
    subscribe(key, callback) {
      if (typeof gm.GM_addValueChangeListener !== 'function') return () => {};
      const listenerId = gm.GM_addValueChangeListener(keyFor(key), (name, oldValue, newValue, remote) => {
        // Only remote (other-tab) writes need a refresh here; local writes are
        // already reflected by the caller.
        if (remote) callback(newValue);
      });
      return () => {
        if (typeof gm.GM_removeValueChangeListener === 'function') {
          gm.GM_removeValueChangeListener(listenerId);
        }
      };
    },
  };
}
