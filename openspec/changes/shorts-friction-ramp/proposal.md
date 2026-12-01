# Proposal

## Why

Existing short-form video blockers are binary: they deny access entirely. That fights the
user instead of helping them, so it gets disabled, and it also blocks the intentional
single-clip viewing the user explicitly wants to keep. The actual problem is losing agency
mid-scroll, not the clips themselves. This change introduces a Tampermonkey-style userscript
that makes the scroll loop visible and progressively unrewarding, so the session ends by the
user's own choice rather than by a wall.

## What Changes

- Track short-form viewing as a single **heat** value: watching and advancing through clips
  raises heat; time spent away from the shorts player cools it gradually.
- Map heat to **friction tiers**: no interference for the first few clips, a reminder around
  clip 3-5, then escalating interference (grayscale, pauses between clips, blur, playback
  drift, longer waits, muted hold-to-continue).
- Friction is **asymptotic**: it becomes genuinely unpleasant but never hard-blocks. There is
  no wall, no lockout, and no forbidden state.
- Cooling happens only while the user is not watching shorts, and "away" means away from the
  shorts player -- long-form video, search, and other pages all count as cooling. A full cool
  takes on the order of an hour or more.
- Build the heat engine, tier mapping, and interventions as **host-agnostic modules**, and ship
  a **userscript host first** (Tampermonkey/Violentmonkey) for fast iteration and permanent
  installation without extension signing. A packaged Firefox extension can later be added as a
  second host over the same core.
- Ship **YouTube Shorts only** for the first version, but store heat as a single global value
  so additional platforms can join the same state later without reopening the model.
- Expose configuration for sensitivity, tier thresholds, and cooling rate. Configuration tunes
  the shape of the ramp; it never disables it.

## Capabilities

### New Capabilities
- `scroll-heat`: Maintains the single heat value that represents recent short-form scrolling
  intensity, including how viewing activity raises it and how time away cools it.
- `friction-ramp`: Applies heat-thresholded interventions to the shorts player, from a passive
  reminder up to severe but non-blocking friction.
- `friction-settings`: Lets the user tune ramp sensitivity, thresholds, and cooling without
  being able to switch the mechanism off.

### Modified Capabilities
<!-- No existing capabilities: this is the first change in the project. -->

## Impact

- New userscript codebase in this repository (currently empty except OpenSpec files), with a
  core that is independent of the script manager's APIs.
- Runs on YouTube Shorts pages via `@match`; observes player and SPA navigation DOM.
- Heat and settings persist locally through the script manager's storage APIs; no backend, no
  accounts, no network calls, no data leaving the browser.
- Requires a userscript manager (Tampermonkey or similar) as the only install-time dependency.
- An optional future Firefox extension host would reuse the same core modules.
- No existing code, APIs, or dependencies are affected.
