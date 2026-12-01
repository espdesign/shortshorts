import { interClipDelaySeconds } from './tiers.js';

const OVERLAY_Z = '2147483647';
// The curtain sits just under the gate card so the countdown reads on black.
const CURTAIN_Z = '2147483646';
// If a predicted gate never arrives (e.g. a replayed clip adds no heat), the
// curtain must not strand the feed: lift it and resume playback.
const CURTAIN_NO_GATE_MS = 1200;
const CURTAIN_FADE_MS = 120;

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
  let curtain = null;
  let curtainDoc = null;
  let curtainTimer = null;
  let curtainHideTimer = null;
  let curtainSilenceTimer = null;
  let playGuard = null;

  function allowedRegion(target) {
    if (!target || typeof target.closest !== 'function') return false;
    return ALLOWED_REGIONS.some((selector) => target.closest(selector));
  }

  // A true black cover, independent of YouTube's light/dark theme. Hiding the
  // feed alone would reveal the page background, which is white in light mode.
  function ensureCurtain(doc) {
    if (curtain && curtainDoc === doc) return curtain;
    try {
      curtain?.remove();
    } catch {
      // No prior curtain.
    }
    curtain = doc.createElement('div');
    curtain.id = 'shortshorts-curtain';
    curtain.style.position = 'fixed';
    curtain.style.left = '0';
    curtain.style.top = '0';
    curtain.style.width = '100%';
    curtain.style.height = '100%';
    curtain.style.background = '#000';
    curtain.style.opacity = '1';
    curtain.style.pointerEvents = 'none';
    curtain.style.zIndex = CURTAIN_Z;
    curtain.style.transition = 'none';
    curtain.style.display = 'none';
    curtainDoc = doc;
    doc.body.appendChild(curtain);
    return curtain;
  }

  function placeCurtain(element, feed) {
    const rect = feed && typeof feed.getBoundingClientRect === 'function' ? feed.getBoundingClientRect() : null;
    if (rect && rect.width > 0 && rect.height > 0) {
      element.style.left = `${rect.left}px`;
      element.style.top = `${rect.top}px`;
      element.style.width = `${rect.width}px`;
      element.style.height = `${rect.height}px`;
    } else {
      element.style.left = '0';
      element.style.top = '0';
      element.style.width = '100%';
      element.style.height = '100%';
    }
  }

  function pauseFeedVideos(feed) {
    if (!feed || typeof feed.querySelectorAll !== 'function') return;
    const videos = feed.querySelectorAll('video');
    if (!videos) return;
    for (const video of videos) {
      try {
        video.pause();
      } catch {
        // Not a media element; ignore.
      }
    }
  }

  // Media events do not bubble, but they still pass through the capture phase,
  // so a capture listener catches a short that starts playing after the gate
  // paused the element it first found. Scoped to the feed when it can be.
  function ensurePlayGuard(doc, feed) {
    if (playGuard && playGuard.doc === doc) {
      playGuard.feed = feed;
      return;
    }
    removePlayGuard();
    const handler = (event) => {
      const target = event?.target;
      if (!target || typeof target.pause !== 'function') return;
      const scope = playGuard?.feed;
      if (scope && typeof scope.contains === 'function' && !scope.contains(target)) return;
      try {
        target.pause();
      } catch {
        // Pausing is best-effort.
      }
    };
    doc.addEventListener('play', handler, true);
    playGuard = { doc, handler, feed };
  }

  function removePlayGuard() {
    if (!playGuard) return;
    try {
      playGuard.doc.removeEventListener('play', playGuard.handler, true);
    } catch {
      // Document is gone; nothing to remove.
    }
    playGuard = null;
  }

  function showCurtain(player) {
    const doc = player?.video?.ownerDocument;
    if (!doc || !doc.body) return null;
    const feed = player.feed ?? player.container;
    const element = ensureCurtain(doc);
    clearTimeout(curtainHideTimer);
    curtainHideTimer = null;
    element.style.transition = 'none';
    element.style.display = 'block';
    placeCurtain(element, feed);
    element.style.opacity = '1';
    ensurePlayGuard(doc, feed);
    pauseFeedVideos(feed);
    return element;
  }

  // Raise the cover and pause in the same synchronous call, before any storage
  // read. The pause is best-effort because the incoming player may not exist
  // yet; the gate pauses it again once it does.
  function beginAdvance(player) {
    if (!showCurtain(player)) return;
    try {
      player.video.pause();
    } catch {
      // Pausing is best-effort; the gate still pauses once it opens.
    }
    clearTimeout(curtainTimer);
    curtainTimer = setTimeout(() => {
      curtainTimer = null;
      if (gateRunning) return;
      hideCurtain();
      resume(player.video);
    }, CURTAIN_NO_GATE_MS);

    // The player element may be reused or replaced mid-advance, so keep
    // pausing briefly until the gate takes over or the cover lifts. Best
    // effort: the gate performs the authoritative pause once it opens.
    const until = Date.now() + CURTAIN_NO_GATE_MS;
    const keepQuiet = () => {
      curtainSilenceTimer = null;
      if (gateRunning || !curtain || curtain.style.opacity === '0') return;
      try {
        player.video.pause();
      } catch {
        return;
      }
      if (Date.now() < until) curtainSilenceTimer = setTimeout(keepQuiet, 60);
    };
    clearTimeout(curtainSilenceTimer);
    curtainSilenceTimer = setTimeout(keepQuiet, 40);
  }

  function cancelCurtainTimer() {
    clearTimeout(curtainTimer);
    curtainTimer = null;
    clearTimeout(curtainSilenceTimer);
    curtainSilenceTimer = null;
  }

  function hideCurtain({ remove = false } = {}) {
    cancelCurtainTimer();
    removePlayGuard();
    clearTimeout(curtainHideTimer);
    curtainHideTimer = null;
    if (!curtain) return;
    if (remove) {
      try {
        curtain.remove();
      } catch {
        // Already gone.
      }
      curtain = null;
      curtainDoc = null;
      return;
    }
    curtain.style.transition = `opacity ${CURTAIN_FADE_MS}ms linear`;
    curtain.style.opacity = '0';
    curtainHideTimer = setTimeout(() => {
      curtainHideTimer = null;
      if (curtain) curtain.style.display = 'none';
    }, CURTAIN_FADE_MS);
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
    ensurePlayGuard(doc, feed);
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
    removePlayGuard();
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
    hideCurtain({ remove: true });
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
    showCurtain(player);
    const panel = makeOverlay(doc);
    overlay = panel;
    gateRunning = true;
    // A gate has arrived, so the no-gate fail-safe must not lift the cover.
    cancelCurtainTimer();
    holdFeed(player);

    const label = doc.createElement('div');
    label.style.cssText = 'max-width:320px';
    panel.appendChild(label);

    const finish = () => {
      if (overlay !== panel) return;
      removeOverlay();
      hideCurtain();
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

  return { apply, clear, beginAdvance };
}
