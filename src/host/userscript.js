import { createHeatController } from '../core/controller.js';
import { createInterventions } from '../core/interventions.js';
import { createYouTubeAdapter } from '../core/youtube-adapter.js';
import { createDevPanel } from './devPanel.js';
import { createExclusive } from './locks.js';
import { createSettingsPanel } from './settingsPanel.js';
import { createGmStore } from './store.js';

const store = createGmStore();
const controller = createHeatController({ store, exclusive: createExclusive() });
const interventions = createInterventions();
const settingsPanel = createSettingsPanel({ controller });
const devPanel = createDevPanel({ controller, store });

let currentKind = 'other';
let currentVideoId = null;
let currentPlayer = null;

// The exit action: leave the shorts player entirely, and start cooling now.
function stopWatching() {
  interventions.clear();
  currentKind = 'other';
  currentPlayer = null;
  currentVideoId = null;
  controller.leaveShorts().catch(() => {});
  window.location.assign('https://www.youtube.com/');
}

async function refresh() {
  if (currentKind !== 'shorts' || !currentPlayer) return;
  const status = await controller.getStatus();
  interventions.apply({ player: currentPlayer, status, onOpenSettings: settingsPanel.open, onStop: stopWatching });
}

async function handleUpdate(update) {
  currentKind = update.kind;

  if (update.kind !== 'shorts') {
    currentPlayer = null;
    currentVideoId = null;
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
    interventions.clear();
    return;
  }

  currentPlayer = update.player;
  const status = await controller.getStatus();
  interventions.apply({
    player: update.player,
    status,
    isNewShort: update.isNewShort,
    onOpenSettings: settingsPanel.open,
    onStop: stopWatching,
  });
}

const adapter = createYouTubeAdapter({
  win: window,
  doc: document,
  onUpdate: (update) => {
    handleUpdate(update).catch(() => interventions.clear());
  },
});

// Cross-tab writes re-evaluate this tab's friction against the shared heat.
controller.subscribe(() => {
  refresh().catch(() => {});
});

// While shorts are open, heartbeat so the state never looks abandoned; the
// video id is already seen, so this refreshes the timestamp without adding heat.
setInterval(() => {
  if (currentKind === 'shorts' && currentVideoId) {
    controller.viewShort(currentVideoId).catch(() => {});
  }
}, 60_000);

// Best-effort: start cooling as soon as the page goes away.
window.addEventListener('pagehide', () => {
  controller.leaveShorts().catch(() => {});
});

if (typeof GM_registerMenuCommand === 'function') {
  GM_registerMenuCommand('ShortShorts settings', () => {
    settingsPanel.open().catch(() => {});
  });
}

// Dev mode and the dev panel are the same thing: enabling opens it, disabling
// (or closing it) turns dev mode off. The flag syncs across tabs.
async function syncDevPanel() {
  const enabled = (await store.read('devMode', false)) === true;
  if (!enabled) {
    devPanel.close();
    return;
  }
  if (document.body) {
    await devPanel.open();
  } else {
    document.addEventListener('DOMContentLoaded', () => devPanel.open().catch(() => {}), { once: true });
  }
}

if (typeof GM_registerMenuCommand === 'function') {
  GM_registerMenuCommand('ShortShorts: toggle dev mode', async () => {
    const enabled = (await store.read('devMode', false)) === true;
    await store.write('devMode', !enabled);
    await syncDevPanel();
  });
}
store.subscribe('devMode', () => {
  syncDevPanel().catch(() => {});
});
syncDevPanel().catch(() => {});

adapter.start();
