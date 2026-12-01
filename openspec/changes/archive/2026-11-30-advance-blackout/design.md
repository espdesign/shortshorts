# Design

## Context

See proposal.md — Why. The current gate path is: adapter signal (`yt-navigate-finish`,
`popstate`, DOM mutation) → 150 ms debounce → `handleUpdate` awaits `viewShort` and
`getStatus` → `interventions.apply` → `holdFeed` sets `ytd-shorts` to `visibility:hidden` and
pauses. Detection therefore completes after YouTube has already swapped the reel, so the
incoming short is visible for roughly 0.4-0.7 s. The design also forbids blur and other
sensory degradation of watched playback (`design.md` §5, `friction-ramp` "Playback is never
degraded", `test/playback-untouched.test.js`).

## Goals / Non-Goals

**Goals:**
- The incoming short is not visible (or audible) on any advance that will produce a gate.
- The cover is a true black, independent of YouTube's light/dark theme.
- The existing gate card and countdown remain unchanged, now composited over black.
- Fail safe: a raised cover never strands the feed hidden.

**Non-Goals:**
- Masking only the incoming reel while keeping the current one visible (fragile DOM targeting).
- Blocking the advance before it happens (gate-before-advance); the feed may still load the next
  short underneath the cover.
- Any blur, mute, volume, or rate change.
- Covering advances that will not produce a gate.

## Decisions

### 1. Raise an explicit black layer, not `visibility:hidden` alone
`visibility:hidden` on `ytd-shorts` reveals the page background, which is white in light theme.
Use an opaque black element positioned over the shorts feed (or a black background on the feed
container) so the result is black in both themes. The existing `holdFeed` hide stays as a
defense-in-depth once the gate is up; the black layer is what the user sees.

Alternative rejected: reusing only `visibility:hidden` — not a blackout in light theme.

### 2. Trigger on the earliest reliable advance signal, and hide+pause synchronously
The adapter gains the earliest signal that reliably precedes the visual swap. Candidates, in
order to probe on a live tab: `yt-navigate-start`, insertion of a new
`ytd-reel-video-renderer`, and a URL change. The handler for that signal raises the black layer
and pauses synchronously, **before** any `await`, so the async heat read cannot widen the gap.
The 150 ms debounce is removed or bypassed for this path. The gate then reuses the already-black
feed and proceeds as today.

Implementation note: rather than betting on one signal, the adapter listens to
`yt-navigate-start`, `yt-page-data-updated`, `yt-navigate-finish`, and `popstate`, runs a
synchronous URL check inside the mutation observer, and deduplicates by short id. Whichever
signal arrives first raises the cover, so the cover does not depend on the observed event order.
Live verification at a delay tier confirmed the cover rises before the next short is visible, so
the exact signal order no longer needs recording.

Alternative rejected: shrinking the existing debounce only — reduces but does not remove the
transition window.

### 3. Predict whether a gate will open using the last known heat
The cover decision must be synchronous, so it uses the last applied status plus the configured
increment: raise the cover when the current tier already has a delay, or when
`heat + increment` reaches the reminder threshold. This covers both threshold crossings (the
reminder and the first delay tier). If the last status is stale, over-covering is acceptable;
under-covering a real gate is not.

Alternative rejected: awaiting a fresh `getStatus` before deciding — reintroduces the latency
the cover exists to remove.

### 4. Instant cover up, short fade out
Raising the layer is instant (a fade would show the incoming short). Lifting it may fade over
~120 ms once the gate resolves, which is safe because the next short is now meant to be watched.
The lift is idempotent and also runs on `clear()`, navigation away, and a bounded no-gate timeout.

### 5. No blur, no audio mutation
The cover is pure containment: an opaque layer plus the gate's existing `pause()`. It adds no
filter and touches no media properties, keeping the "playback is never degraded" rule and the
`blur(` guard test intact.

## Risks / Trade-offs

- **Signal timing is unproven on live Shorts** → task 1 is a browser spike that records which
  event precedes the slide; the cover still relies on a bounded no-gate timeout if it arrives
  early.
- **The current clip snaps to black on advance** → accepted trade-off of the guarantee; reviewed
  during dogfooding.
- **Over-covering near thresholds** → a clip may black out when no gate actually opens; the
  bounded timeout restores the feed and the cost is a brief black flash.
- **Audio could leak if pause is async** → pause in the same synchronous handler as the cover.
- **Layer fights YouTube's z-index or stacking context** → keep the layer inside/over the shorts
  feed with a very high z-index below the gate card, and never cover the gate itself.
- **Cover left up after navigation** → every resolution path (`finish`, `clear`, leaving Shorts,
  no-gate timeout) removes it; tests assert removal.

## Migration Plan

No data or storage changes. Ship as a normal script rebuild; roll back by reverting the change.
