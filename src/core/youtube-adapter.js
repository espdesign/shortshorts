import { parseYouTubeUrl } from './youtube-url.js';

// Every YouTube selector lives here. If these break, the adapter reports a
// missing player and the caller clears interventions while URL-based heat
// tracking keeps working.
const PLAYER_SELECTORS = ['#shorts-player', 'ytd-reel-video-renderer', 'ytd-shorts'];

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
export function createYouTubeAdapter({ win, doc, onUpdate }) {
  let currentKind = 'other';
  let currentVideoId = null;
  let observer = null;
  let scheduled = false;

  function evaluate() {
    scheduled = false;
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
    if (scheduled) return;
    scheduled = true;
    // Let YouTube finish swapping the player before reading the DOM.
    setTimeout(evaluate, 150);
  }

  return {
    start() {
      evaluate();
      win.addEventListener('yt-navigate-finish', schedule);
      win.addEventListener('popstate', schedule);
      observer = new win.MutationObserver(schedule);
      observer.observe(doc.documentElement, { childList: true, subtree: true });
    },
    stop() {
      win.removeEventListener('yt-navigate-finish', schedule);
      win.removeEventListener('popstate', schedule);
      observer?.disconnect();
    },
    evaluate,
  };
}
