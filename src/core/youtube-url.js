const YOUTUBE_HOSTS = new Set(['www.youtube.com', 'm.youtube.com', 'youtube.com']);

// Pure URL classification: shorts raise heat, everything else (including
// long-form on the same site) counts as time away.
export function parseYouTubeUrl(input) {
  let url;
  try {
    url = new URL(String(input));
  } catch {
    return { kind: 'other', videoId: null };
  }
  if (!YOUTUBE_HOSTS.has(url.hostname)) return { kind: 'other', videoId: null };

  const shorts = url.pathname.match(/^\/shorts\/([A-Za-z0-9_-]+)/);
  if (shorts) return { kind: 'shorts', videoId: shorts[1] };

  if (url.pathname === '/watch') {
    return { kind: 'longform', videoId: url.searchParams.get('v') };
  }
  return { kind: 'other', videoId: null };
}
