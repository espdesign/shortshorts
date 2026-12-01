# Tasks

## 1. Advancing signal

- [x] 1.1 Spike on live Shorts to record the order of `yt-navigate-start`, new
  `ytd-reel-video-renderer` insertion, and URL change relative to the visual slide; choose the
  earliest reliable signal and record the result in `design.md`, verified by observing at least
  five advances at a delay tier
- [x] 1.2 Expose the chosen early-advance signal from the adapter so it fires before the 150 ms
  debounce; verify with a fake-window test that it fires once per advance and earlier than the
  `yt-navigate-finish` path

## 2. Black curtain

- [x] 2.1 Add a theme-independent opaque black layer over the shorts feed with an instant raise
  and a short fade lift; verify DOM tests assert the layer exists, is opaque black, and sits
  below the gate card
- [x] 2.2 Pause the incoming video synchronously in the same handler that raises the layer;
  verify a fake-DOM test shows `pause()` is called and no `await` precedes the hide
- [x] 2.3 Lift the layer on gate resolve, `clear()`, leaving Shorts, and a bounded no-gate
  timeout; verify tests cover each path and assert the feed is restored exactly once
- [x] 2.4 Confirm the curtain adds no `blur(`, audio, volume, or playback-rate change; verify
  `test/playback-untouched.test.js` still passes and extend it to guard the curtain

## 3. Host wiring and gate prediction

- [x] 3.1 Raise the layer from the early signal before awaiting `viewShort`/`getStatus`, using
  the last applied status plus the increment to predict whether a gate will open (delay tier, or
  heat plus increment reaching the reminder); verify host tests cover both threshold crossings
  and the clean-tier no-cover case
- [x] 3.2 Keep the existing gate and countdown composited over the black layer, with the gate's
  own hide and pause retained as defense in depth; verify `test/feed-containment.test.js` still
  passes and the gate card stays interactive
- [x] 3.3 Update the README "How the ramp works" section to describe the advance blackout and
  the no-gate fail-safe; verify the documented behavior matches the shipped defaults

## 4. Integration verification

- [x] 4.1 Run `npm test` and `npm run check`; verify every test and the built-file syntax check
  pass
- [x] 4.2 In Firefox against real Shorts, advance at a delay tier and confirm no frame of the
  next short and none of its audio appears before the gate, and that the feed returns after the
  countdown

## Workflow follow-up

- Dogfood the blackout and record any tuning (fade duration, no-gate timeout) in `design.md`
  Open Questions.
- Archive the change after review is complete.
