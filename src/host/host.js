import { createHeatController } from '../core/controller.js';
import { createInterventions } from '../core/interventions.js';
import { createYouTubeAdapter, navigateHome } from '../core/youtube-adapter.js';
import { createDevPanel } from './devPanel.js';
import { createExclusive } from './locks.js';
import { createSettingsPanel } from './settingsPanel.js';
import { createGmStore } from './store.js';

// Host wiring lives here rather than in the boot file so tests can drive the
// real listeners and controller with a fake window, document, and storage.
// Every dependency is injectable; in the userscript the defaults apply.
export function createHost(options = {}) {
  const win = options.win ?? globalThis.window;
  const doc = options.doc ?? globalThis.document;
  const gm = options.gm ?? globalThis;
  const store = options.store ?? createGmStore({ gm });
  const exclusive = options.exclusive ?? createExclusive();
  const controller = createHeatController({ store, exclusive, now: options.now });
  const interventions = options.interventions ?? createInterventions();
  const settingsPanel = options.settingsPanel ?? createSettingsPanel({ controller, doc });
  const devPanel = options.devPanel ?? createDevPanel({ controller, store, doc });

  let currentKind = 'other';
  let currentVideoId = null;
  let currentPlayer = null;
  let lastStatus = null;
  let heartbeat = null;
  let started = false;

  // The exit action: leave the shorts player entirely, and start cooling now.
  // Home is reached through the app's own router so the already-loaded shell is
  // reused instead of reloaded; navigateHome falls back to a real navigation if
  // the synthetic click does not take.
  function stopWatching() {
    interventions.clear();
    currentKind = 'other';
    currentPlayer = null;
    currentVideoId = null;
    controller.leaveShorts().catch(() => {});
    navigateHome({ win, doc });
  }

  async function refresh() {
    if (currentKind !== 'shorts' || !currentPlayer) return;
    const status = await controller.getStatus();
    lastStatus = status;
    interventions.apply({ player: currentPlayer, status, onOpenSettings: settingsPanel.open, onStop: stopWatching });
  }

  async function handleUpdate(update) {
    currentKind = update.kind;

    if (update.kind !== 'shorts') {
      currentPlayer = null;
      currentVideoId = null;
      lastStatus = null;
      interventions.clear();
      if (update.leftShorts) await controller.leaveShorts();
      return;
    }

    if (update.isNewShort) {
      currentVideoId = update.videoId;
      await controller.viewShort(update.videoId);
    }

    if (!update.player) {
      // Fail safe: no player means no effects, but URL-based heat still counts.
      currentPlayer = null;
      lastStatus = null;
      interventions.clear();
      return;
    }

    currentPlayer = update.player;
    const status = await controller.getStatus();
    lastStatus = status;
    interventions.apply({
      player: update.player,
      status,
      isNewShort: update.isNewShort,
      onOpenSettings: settingsPanel.open,
      onStop: stopWatching,
    });
  }

  // Predict, synchronously, whether advancing off the last rendered short will
  // open a gate. The cover must be raised before the async heat read, so this
  // uses the cached status plus the configured increment. Over-covering a
  // replayed clip is acceptable; the no-gate timeout restores the feed.
  function willGateOnAdvance(status) {
    const { tier, settings, heat } = status;
    const predicted = heat + settings.incrementPerShort;
    return (
      tier.delay
      || (tier.tier < 1 && predicted >= settings.thresholds.reminder)
      || (tier.tier < 2 && predicted >= settings.thresholds.low)
    );
  }

  function advanceStarted({ player } = {}) {
    if (!player || !lastStatus) return;
    if (!willGateOnAdvance(lastStatus)) return;
    interventions.beginAdvance?.(player);
  }

  const adapter = createYouTubeAdapter({
    win,
    doc,
    onUpdate: (update) => {
      handleUpdate(update).catch(() => interventions.clear());
    },
    onAdvance: advanceStarted,
  });

  // Cross-tab writes re-evaluate this tab's friction against the shared heat.
  controller.subscribe(() => {
    refresh().catch(() => {});
  });

  // Dev mode and the dev panel are the same thing: enabling opens it, disabling
  // (or closing it) turns dev mode off. The flag syncs across tabs.
  async function syncDevPanel() {
    const enabled = (await store.read('devMode', false)) === true;
    if (!enabled) {
      devPanel.close();
      return;
    }
    if (doc.body) {
      await devPanel.open();
    } else {
      doc.addEventListener('DOMContentLoaded', () => devPanel.open().catch(() => {}), { once: true });
    }
  }

  if (typeof gm.GM_registerMenuCommand === 'function') {
    gm.GM_registerMenuCommand('ShortShorts settings', () => {
      settingsPanel.open().catch(() => {});
    });
    gm.GM_registerMenuCommand('ShortShorts: toggle dev mode', async () => {
      const enabled = (await store.read('devMode', false)) === true;
      await store.write('devMode', !enabled);
      await syncDevPanel();
    });
  }
  if (typeof store.subscribe === 'function') {
    store.subscribe('devMode', () => {
      syncDevPanel().catch(() => {});
    });
  }

  function onPageHide() {
    controller.leaveShorts().catch(() => {});
  }

  function start() {
    if (started) return;
    started = true;
    // While shorts are open, heartbeat so the state never looks abandoned; the
    // video id is already seen, so this refreshes the timestamp without adding heat.
    const every = typeof win.setInterval === 'function' ? win.setInterval.bind(win) : globalThis.setInterval;
    heartbeat = every(() => {
      if (currentKind === 'shorts' && currentVideoId) {
        controller.viewShort(currentVideoId).catch(() => {});
      }
    }, 60_000);
    // Best-effort: start cooling as soon as the page goes away.
    win.addEventListener('pagehide', onPageHide);
    syncDevPanel().catch(() => {});
    adapter.start();
  }

  function stop() {
    if (!started) return;
    started = false;
    adapter.stop();
    const clear = typeof win.clearInterval === 'function' ? win.clearInterval.bind(win) : globalThis.clearInterval;
    if (heartbeat !== null) clear(heartbeat);
    heartbeat = null;
    win.removeEventListener?.('pagehide', onPageHide);
    devPanel.close();
    settingsPanel.close();
  }

  return {
    start,
    stop,
    handleUpdate,
    refresh,
    advanceStarted,
    stopWatching,
    syncDevPanel,
    controller,
    store,
    adapter,
    interventions,
    settingsPanel,
    devPanel,
  };
}
