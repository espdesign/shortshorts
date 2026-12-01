import { interClipDelaySeconds } from './tiers.js';

const OVERLAY_Z = '2147483647';

// While a gate is open the feed must not advance, but real navigation must
// still work: only events landing in these regions are let through.
const NAVIGATION_KEYS = new Set(['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' ', 'Home', 'End']);
const ALLOWED_REGIONS = [
  '#shortshorts-gate', '#shortshorts-dev', '#shortshorts-settings',
  'ytd-guide', '#guide', 'ytd-mini-guide', '#masthead', 'tp-yt-app-drawer', 'nav', 'header',
];

function makeOverlay(doc) {
  const root = doc.createElement('div');
  root.id = 'shortshorts-gate';
  // A contained card, not a viewport-covering layer: pointer events outside
  // the card keep working, so YouTube's sidebar and navigation stay usable.
  root.style.cssText = [
    'position:fixed', 'top:50%', 'left:50%', 'transform:translate(-50%,-50%)',
    'max-width:340px', 'padding:22px', 'border-radius:14px',
    'background:rgba(15,15,15,0.95)', 'border:1px solid #444',
    'box-shadow:0 10px 40px rgba(0,0,0,0.55)',
    'display:flex', 'flex-direction:column', 'align-items:center', 'justify-content:center',
    'gap:14px', 'color:#fff', 'font:15px/1.5 sans-serif',
    'z-index:' + OVERLAY_Z, 'text-align:center',
  ].join(';');
  doc.body.appendChild(root);
  return root;
}

function makeButton(doc, label, primary = false) {
  const button = doc.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.style.cssText = [
    'padding:12px 22px', 'border-radius:8px', 'cursor:pointer', 'font:15px sans-serif',
    primary ? 'border:1px solid #888;background:#fff;color:#111;font-weight:bold'
      : 'border:1px solid #666;background:#222;color:#fff',
  ].join(';');
  return button;
}

// Friction is temporal and choice-based: pauses that grow with heat, an
// always-available one-click exit.
// Playback itself is never degraded -- no muting, no rate changes, no blur.
export function createInterventions() {
  let originalFilter = null;
  let overlay = null;
  let timers = [];
  let lastTier = 0;
  let gateRunning = false;
  let feedBlockers = [];
  let playerStyles = null;

  function allowedRegion(target) {
    if (!target || typeof target.closest !== 'function') return false;
    return ALLOWED_REGIONS.some((selector) => target.closest(selector));
  }

  function holdFeed(player) {
    const doc = player.video.ownerDocument;
    releaseFeed();
    const block = (event) => {
      if (event.type === 'keydown' && !NAVIGATION_KEYS.has(event.key)) return;
      if (allowedRegion(event.target)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    for (const type of ['wheel', 'touchmove', 'keydown']) {
      doc.addEventListener(type, block, { capture: true, passive: false });
      feedBlockers.push(() => doc.removeEventListener(type, block, { capture: true }));
    }
    // The next short may load, but it must not be watchable during the gate:
    // hide the whole feed (video, title, actions, comments, previews) and
    // disable its controls until the gate resolves.
    const feed = player.feed ?? player.container;
    playerStyles = {
      container: feed,
      pointerEvents: feed.style.pointerEvents,
      visibility: feed.style.visibility,
    };
    feed.style.pointerEvents = 'none';
    feed.style.visibility = 'hidden';
  }

  function releaseFeed() {
    for (const remove of feedBlockers) remove();
    feedBlockers = [];
    if (playerStyles) {
      try {
        playerStyles.container.style.pointerEvents = playerStyles.pointerEvents;
        playerStyles.container.style.visibility = playerStyles.visibility;
      } catch {
        // Player is gone; nothing to restore.
      }
      playerStyles = null;
    }
  }

  function clearTimers() {
    for (const id of timers) {
      clearTimeout(id);
      clearInterval(id);
    }
    timers = [];
  }

  function removeOverlay() {
    overlay?.remove();
    overlay = null;
    clearTimers();
    releaseFeed();
    gateRunning = false;
  }

  function restoreFilter() {
    if (!originalFilter) return;
    try {
      originalFilter.container.style.filter = originalFilter.filter;
    } catch {
      // Player is gone; nothing to restore.
    }
    originalFilter = null;
  }

  function clear() {
    removeOverlay();
    restoreFilter();
    lastTier = 0;
  }

  function resume(video) {
    try {
      video.play()?.catch?.(() => {});
    } catch {
      // Resuming is best-effort; the overlay is already gone.
    }
  }

  function runGate(player, tierState, context) {
    const { viewedCount, onStop, onOpenSettings, requireChoice } = context;
    const doc = player.video.ownerDocument;
    const delaySeconds = requireChoice
      ? Math.max(3, interClipDelaySeconds(tierState))
      : interClipDelaySeconds(tierState);

    removeOverlay();
    const panel = makeOverlay(doc);
    overlay = panel;
    gateRunning = true;
    holdFeed(player);

    const label = doc.createElement('div');
    label.style.cssText = 'max-width:320px';
    panel.appendChild(label);

    const finish = () => {
      if (overlay !== panel) return;
      removeOverlay();
      resume(player.video);
    };

    try {
      player.video.pause();
    } catch {
      finish();
      return;
    }

    // The exit is always available, always one click, and never delayed: the
    // evidence says an effortless way out matters more than the wait itself.
    if (onStop) {
      const stop = makeButton(doc, 'Stop here', true);
      stop.addEventListener('click', () => {
        removeOverlay();
        onStop();
      });
      panel.appendChild(stop);
    }

    let continueButton = null;
    if (requireChoice) {
      continueButton = makeButton(doc, 'Keep watching');
      continueButton.disabled = true;
      continueButton.style.opacity = '0.4';
      continueButton.addEventListener('click', finish);
      panel.appendChild(continueButton);
    }

    {
      const endsAt = Date.now() + delaySeconds * 1000;
      const tick = () => {
        if (overlay !== panel) return;
        const remaining = Math.max(0, (endsAt - Date.now()) / 1000);
        const seconds = Math.ceil(remaining);
        label.textContent = requireChoice
          ? `${viewedCount} shorts in. Still here on purpose? (${seconds}s)`
          : `Next short in ${seconds}s`;
        if (remaining <= 0) {
          if (continueButton) {
            continueButton.disabled = false;
            continueButton.style.opacity = '1';
            label.textContent = `${viewedCount} shorts in. Still here on purpose?`;
          } else {
            finish();
            return;
          }
        }
        timers.push(setTimeout(tick, 200));
      };
      tick();
      if (!requireChoice) {
        // Hard upper bound: a broken timer chain must never trap the user.
        timers.push(setTimeout(finish, delaySeconds * 1000 + 1500));
      }
    }

    if (onOpenSettings) {
      const settings = makeButton(doc, 'Settings');
      settings.addEventListener('click', onOpenSettings);
      panel.appendChild(settings);
    }
  }

  function apply({ player, status, isNewShort = false, onOpenSettings, onStop }) {
    const tierState = status.tier;
    const grayscale = status.settings.grayscaleEnabled === true && tierState.tier >= 2;

    if (grayscale) {
      if (!originalFilter || originalFilter.container !== player.container) {
        restoreFilter();
        originalFilter = { container: player.container, filter: player.container.style.filter };
      }
      const amount = Math.max(0.35, tierState.intensity).toFixed(2);
      originalFilter.container.style.filter = `grayscale(${amount})`;
    } else {
      restoreFilter();
    }

    const wantsChoice = tierState.reminder && lastTier < 1;
    const wantsGate = isNewShort && tierState.delay;
    if ((wantsChoice || wantsGate) && !gateRunning) {
      runGate(player, tierState, {
        viewedCount: status.viewedCount,
        onStop,
        onOpenSettings,
        requireChoice: wantsChoice,
      });
    }

    lastTier = tierState.tier;
  }

  return { apply, clear };
}
