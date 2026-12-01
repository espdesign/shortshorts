# Proposal

## Why

The gate hides the feed only *after* the next short has already slid into view. The adapter
listens for `yt-navigate-finish`, `popstate`, and DOM mutations, then debounces 150 ms, then the
host awaits storage before calling `holdFeed()`. On a live tab that leaves the incoming short
visible — and briefly playing audio — for roughly 0.4-0.7 s before `visibility:hidden` lands.
The spec's "next short is hidden during a gate" is technically met, but the user still sees the
next clip on every advance at friction tiers.

## What Changes

- Black out the whole shorts feed at the **start** of an advance at friction tiers, not after
  the next short has rendered. The curtain is a solid black layer, not `visibility:hidden` alone
  (hiding the feed reveals the page background, which is white in light theme).
- Use the earliest reliable advance signal (spike: `yt-navigate-start`, reel insertion, or URL
  change) so the curtain is up before or on the first frame of the slide.
- Hide and pause synchronously on that signal, before the async heat read, so neither the next
  picture nor its audio leaks through the detection window.
- Keep the curtain up through the existing gate (card and countdown render on black) and lift it
  only when the gate resolves.
- Decide and record how the one-time reminder crossing is handled, since that interstitial fires
  on the clip that crosses the threshold rather than the next advance.
- No blur: this is containment of unwatched content, consistent with the existing
  "playback is never degraded" rule.

## Capabilities

### New Capabilities

_None._

### Modified Capabilities

- `friction-ramp`: the "hidden during a gate" behavior is strengthened so the next short is
  never visible (or audible) from the moment an advance begins at a friction tier, not only once
  the gate opens.

## Impact

- `src/core/youtube-adapter.js` — earlier advance detection (new listeners or a lower debounce).
- `src/core/interventions.js` — black curtain, synchronous hide/pause, lift on resolve; must not
  introduce `blur(` or touch audio state.
- `src/host/host.js` — apply the curtain before awaiting `viewShort`/`getStatus`.
- Spec/tests: `test/playback-untouched.test.js` and `test/feed-containment.test.js` extend to
  cover the advance window; `/shorts` DOM selectors remain in the adapter.
