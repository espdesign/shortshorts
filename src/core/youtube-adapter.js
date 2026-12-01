import { parseYouTubeUrl } from './youtube-url.js';

// Every YouTube selector lives here. If these break, the adapter reports a
// missing player and the caller clears interventions while URL-based heat
// tracking keeps working.
const PLAYER_SELECTORS = ['#shorts-player', 'ytd-reel-video-renderer', 'ytd-shorts'];

// The site is a single-page app: activating its own home link reuses the loaded
// shell instead of reloading the document. A synthetic click can be ignored, so
// the exit verifies it actually left /shorts and hard-navigates only if not.
const HOME_LINK_SELECTORS = [
  '#masthead a#logo',
  'ytd-masthead a#logo',
  'ytd-topbar-logo-renderer a#logo',
  '#masthead a[href="/"]',
];
const HOME_URL = 'https://www.youtube.com/';
const HOME_FALLBACK_MS = 400;

// Signals fired early enough to cover the visual swap. The caller only needs the
// first one that reports a changed short id, so listening to all of them is
// order-independent: whichever arrives first raises the cover, the rest are
// deduplicated by id.
const EARLY_SIGNALS = ['yt-navigate-start', 'yt-page-data-updated', 'yt-navigate-finish', 'popstate'];

function onShorts(win) {
  try {
    return new URL(win.location.href).pathname.startsWith('/shorts');
  } catch {
    return false;
  }
}

// Leave the player for the home page. `schedule` is injectable so tests can
// decide when the verification runs.
export function navigateHome({ win, doc, schedule = setTimeout, verifyMs = HOME_FALLBACK_MS }) {
  const link = HOME_LINK_SELECTORS.map((selector) => doc.querySelector(selector)).find(Boolean);
  if (!link) {
    win.location.assign(HOME_URL);
    return;
  }
  link.click();
  schedule(() => {
    if (onShorts(win)) win.location.assign(HOME_URL);
  }, verifyMs);
}

export function findShortsPlayer(doc) {
  for (const selector of PLAYER_SELECTORS) {
    const container = doc.querySelector(selector);
    if (!container) continue;
    const video = container.querySelector('video') ?? doc.querySelector(`${selector} video`);
    if (video) {
      // The player container alone only covers the video element. The feed is
      // what carries the title, channel, action buttons, comments, and the next
      // short's preview, so that is what a gate must hide.
      const feed = doc.querySelector('ytd-shorts') ?? container;
      return { container, video, feed };
    }
  }
  return null;
}

// Watches SPA navigation and player replacement, and reports a single state
// object per update so the caller can decide what to count and what to render.
export function createYouTubeAdapter({ win, doc, onUpdate, onAdvance }) {
  let currentKind = 'other';
  let currentVideoId = null;
  let advanceHandledId = null;
  let observer = null;
  let scheduled = false;

  // Report a changed short id synchronously, before the debounced evaluation.
  // This is what lets the host raise the black cover on the first frame of an
  // advance instead of after the next short has already rendered.
  function checkAdvance() {
    const parsed = parseYouTubeUrl(win.location.href);
    if (parsed.kind !== 'shorts' || !parsed.videoId) return false;
    // The first shorts entry is not an advance; there is no prior clip to leave.
    if (currentVideoId === null || parsed.videoId === currentVideoId) return false;
    if (parsed.videoId === advanceHandledId) return false;
    advanceHandledId = parsed.videoId;
    onAdvance?.({ videoId: parsed.videoId, player: findShortsPlayer(doc) });
    return true;
  }

  function evaluate() {
    scheduled = false;
    checkAdvance();
    const parsed = parseYouTubeUrl(win.location.href);
    const isShorts = parsed.kind === 'shorts';
    const isNewShort = isShorts && (currentKind !== 'shorts' || parsed.videoId !== currentVideoId);
    const wasShorts = currentKind === 'shorts';
    currentKind = parsed.kind;
    currentVideoId = isShorts ? parsed.videoId : null;
    onUpdate({
      kind: parsed.kind,
      videoId: parsed.videoId,
      isNewShort,
      leftShorts: wasShorts && !isShorts,
      player: isShorts ? findShortsPlayer(doc) : null,
    });
  }

  function schedule() {
    checkAdvance();
    if (scheduled) return;
    scheduled = true;
    // Let YouTube finish swapping the player before reading the DOM.
    setTimeout(evaluate, 150);
  }

  return {
    start() {
      evaluate();
      for (const signal of EARLY_SIGNALS) win.addEventListener(signal, schedule);
      observer = new win.MutationObserver(() => {
        checkAdvance();
        schedule();
      });
      observer.observe(doc.documentElement, { childList: true, subtree: true });
    },
    stop() {
      for (const signal of EARLY_SIGNALS) win.removeEventListener(signal, schedule);
      observer?.disconnect();
    },
    evaluate,
  };
}
