# Tasks

## 1. Userscript scaffolding

- [x] 1.1 Create the source layout (host-agnostic core modules plus a thin userscript host) and a build that emits one `.user.js` with the metadata block (`@match`, `@grant`, `@run-at document-start`, update URLs), and verify the output installs in Tampermonkey
- [x] 1.2 Add a dependency-free unit test setup using `node --test` for the pure core modules, and verify a sample test runs green
- [x] 1.3 Write `README.md` with install and development instructions (userscript manager, build, reload) and verify the documented steps load the script on YouTube Shorts

## 2. Heat engine

- [x] 2.1 Implement the pure heat module (value + timestamp, lazy linear cooling, clamping to bounds) and verify unit tests cover partial cooling, full cooling, and both clamps
- [x] 2.2 Implement distinct-short increments keyed by video id, and verify unit tests show a new id raises heat while a replay of the same id does not
- [x] 2.3 Implement active-viewing behavior so elapsed time adds no cooling while shorts are being watched, and verify with a unit test simulating a long continuous binge
- [x] 2.4 Implement serialization for persistence including cooling across restarts, and verify a unit test restores state with elapsed away time applied

## 3. Host storage, coordination, and settings validation

- [x] 3.1 Implement the `HeatStore` interface with a userscript implementation over `GM_getValue`/`GM_setValue`, and verify unit tests against a fake store cover the core's read/write path
- [x] 3.2 Implement exclusive read-modify-write updates using `navigator.locks` with a `BroadcastChannel` fallback, and verify a test simulating two concurrent tabs loses no increments
- [x] 3.3 Implement cross-tab change notification via `GM_addValueChangeListener`, and verify in two open YouTube tabs that a tier change in one is reflected in the other
- [x] 3.4 Implement core settings defaults and clamping applied on every read, and verify unit tests show out-of-range stored values are clamped and no stored value can disable tracking or zero out all friction
- [x] 3.5 Verify with a test that changing thresholds preserves current heat and re-evaluates the tier against the new thresholds

## 4. YouTube adapter

- [x] 4.1 Implement shorts detection and video id extraction from `/shorts/<id>` URLs, and verify unit tests cover shorts, long-form, and non-YouTube URLs
- [x] 4.2 Implement SPA navigation handling and player element lookup via a narrow observer, and verify unit tests report each new id exactly once across simulated navigation
- [x] 4.3 Implement fail-safe behavior when player detection fails, and verify a host test shows interventions are removed while URL-based heat tracking continues

## 5. Friction tiers and interventions

- [x] 5.1 Implement the tier table and intensity interpolation as data, and verify unit tests map heat values to the expected tiers in both rising and cooling directions
- [x] 5.2 Implement the exit-choice interstitial with clip count, a finite countdown, and one-click stop / keep-watching actions, and verify in Firefox that stopping leaves the shorts player immediately via the app's own router (falling back to a full reload only when the route is ignored) while continuing resumes playback
- [x] 5.3 Implement optional grayscale (default off) with per-tier intensity, and verify DOM tests show no filter unless the setting is enabled and that it is removed after cooling
- [x] 5.4 Keep muting and playback-rate drift out of the interventions, and verify tests at maximum heat show volume, mute state, and playback rate unchanged
- [x] 5.5 Implement the growing inter-clip delay gates with guaranteed resolution and maximum wait, and verify tests show every gate resolves and the longest wait stays bounded
- [x] 5.6 Document the tier table and its tuning knobs in `README.md`, and verify the documented values match the shipped defaults
- [x] 5.7 Rework gate overlays into contained cards that hold the feed (scroll, swipe, navigation keys, and player controls) while leaving the sidebar and other navigation usable, and verify DOM and host tests show the feed cannot advance, navigation stays usable, and leaving Shorts clears the gate and starts cooling
- [x] 5.8 Hide the shorts player content while a gate is active (loading allowed, no watching or listening) and restore it on resolution, and verify DOM tests show the next short is invisible and silent during the countdown and visible again afterward

## 6. Settings panel

- [x] 6.1 Build the settings panel with a single escalation toggle (on by default) and a collapsed advanced section holding increment, tier thresholds, cooling period, and the optional desaturation toggle, and verify panel tests reject blank, out-of-range, and non-increasing values
- [x] 6.2 Verify with a simulated-restart test that settings persist and no setting or combination yields a message-only or zero-friction state
- [x] 6.3 Document each setting and its allowed range in `README.md`, and verify the documented ranges match the implemented clamps
- [x] 6.4 Implement gentle mode for escalation-off (exit-choice interstitial plus a fixed 3-second inter-clip delay, flat across heat), and verify unit tests show maximum heat produces no longer waits than low heat

## 7. Integration verification

- [x] 7.1 Walk the browser-only scenarios in Firefox (real install, real Shorts selectors, browser restart, and multi-tab) and record the results in the change
- [x] 7.2 Run the full unit test suite and a syntax/lint pass on the built `.user.js`, and verify both pass cleanly
- [x] 7.3 Dogfood the script for normal daily use and record any default tuning changes in `design.md` Open Questions

## 8. Automated verification

- [x] 8.1 Extract the host wiring into a testable `createHost` factory and add fake-window tests for the missing-player fail-safe and leaving Shorts
- [x] 8.2 Add fake-DOM tests for grayscale gating, untouched playback, hidden feed, and finite gate resolution
- [x] 8.3 Add fake-DOM settings-panel tests for blank, out-of-range, and non-increasing values
- [x] 8.4 Add a simulated-restart test for settings and cooled heat persistence

## Workflow follow-up

- Archive the change after implementation and review are complete.
- Verify the archived result lands the three capabilities in `openspec/specs/`.
