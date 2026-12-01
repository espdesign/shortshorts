import { coolState, createHeatState, leaveShorts, normalizeHeatState, viewShort } from './heat.js';
import { describeHeat } from './diagnostics.js';
import { HEAT_CAP, normalizeSettings } from './settings.js';
import { getTierState } from './tiers.js';

// Host-agnostic orchestration. The host supplies storage, an exclusive-update
// runner, and a clock; every heat mutation goes through the exclusive path so
// concurrent tabs cannot lose increments.
export function createHeatController({ store, exclusive, now = () => Date.now() }) {
  async function readSettings() {
    return normalizeSettings(await store.read('settings', null));
  }

  async function readState() {
    return normalizeHeatState(await store.read('heat', null), now());
  }

  async function mutate(mutator) {
    return exclusive(async () => {
      const settings = await readSettings();
      const next = await mutator(await readState(), settings);
      await store.write('heat', next);
      return next;
    });
  }

  return {
    async viewShort(videoId) {
      return mutate((state, settings) => viewShort(state, videoId, now(), settings));
    },

    async leaveShorts() {
      return mutate((state) => leaveShorts(state, now()));
    },

    async getStatus() {
      const settings = await readSettings();
      const raw = await readState();
      const cooled = coolState(raw, now(), settings);
      return {
        heat: cooled.value,
        viewedCount: cooled.viewedCount,
        viewing: raw.viewing,
        settings,
        tier: getTierState(cooled.value, settings),
      };
    },

    async getSettings() {
      return readSettings();
    },

    // Settings writes never touch heat: the current value is preserved and the
    // tier is simply re-evaluated against the new thresholds on the next read.
    async updateSettings(patch) {
      const current = await readSettings();
      const source = patch && typeof patch === 'object' ? patch : {};
      const next = normalizeSettings({
        ...current,
        ...source,
        thresholds: { ...current.thresholds, ...(source.thresholds ?? {}) },
      });
      await store.write('settings', next);
      return next;
    },

    subscribe(callback) {
      if (typeof store.subscribe !== 'function') return () => {};
      return store.subscribe('heat', callback);
    },

    // Development-only operations. They use the same exclusive write path as
    // normal mutations and never pause tracking or suppress friction.
    async getDebugSnapshot() {
      const settings = await readSettings();
      const state = await readState();
      return { state, settings, diagnostics: describeHeat(state, now(), settings) };
    },

    async resetHeat() {
      return mutate(() => createHeatState(now()));
    },

    async setHeat(value) {
      const numeric = typeof value === 'number' && Number.isFinite(value) ? value : 0;
      const clamped = Math.min(HEAT_CAP, Math.max(0, numeric));
      // A seeded period starts fresh and not-viewing, so it cools predictably
      // from the moment the tester walks away.
      return mutate(() => ({ ...createHeatState(now()), value: clamped }));
    },

    async resetSettings() {
      const defaults = normalizeSettings(null);
      await store.write('settings', defaults);
      return defaults;
    },
  };
}
