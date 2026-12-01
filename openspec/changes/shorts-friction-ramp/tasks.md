# Tasks

## 1. Userscript scaffolding

- [ ] 1.1 Create the source layout (host-agnostic core modules plus a thin userscript host) and a build that emits one `.user.js` with the metadata block (`@match`, `@grant`, `@run-at document-start`, update URLs), and verify the output installs in Tampermonkey
- [x] 1.2 Add a dependency-free unit test setup using `node --test` for the pure core modules, and verify a sample test runs green
- [ ] 1.3 Write `README.md` with install and development instructions (userscript manager, build, reload) and verify the documented steps load the script on YouTube Shorts

## 2. Heat engine

- [x] 2.1 Implement the pure heat module (value + timestamp, lazy linear cooling, clamping to bounds) and verify unit tests cover partial cooling, full cooling, and both clamps
- [x] 2.2 Implement distinct-short increments keyed by video id, and verify unit tests show a new id raises heat while a replay of the same id does not
- [x] 2.3 Implement active-viewing behavior so elapsed time adds no cooling while shorts are being watched, and verify with a unit test simulating a long continuous binge
- [x] 2.4 Implement serialization for persistence including cooling across restarts, and verify a unit test restores state with elapsed away time applied

## 3. Host storage, coordination, and settings validation

- [x] 3.1 Implement the `HeatStore` interface with a userscript implementation over `GM_getValue`/`GM_setValue`, and verify unit tests against a fake store cover the core's read/write path
- [x] 3.2 Implement exclusive read-modify-write updates using `navigator.locks` with a `BroadcastChannel` fallback, and verify a test simulating two concurrent tabs loses no increments
- [ ] 3.3 Implement cross-tab change notification via `GM_addValueChangeListener`, and verify in two open YouTube tabs that a tier change in one is reflected in the other
- [x] 3.4 Implement core settings defaults and clamping applied on every read, and verify unit tests show out-of-range stored values are clamped and no stored value can disable tracking or zero out all friction
- [x] 3.5 Verify with a test that changing thresholds preserves current heat and re-evaluates the tier against the new thresholds

## 4. YouTube adapter

- [x] 4.1 Implement shorts detection and video id extraction from `/shorts/<id>` URLs, and verify unit tests cover shorts, long-form, and non-YouTube URLs
- [ ] 4.2 Implement SPA navigation handling and player element lookup via a narrow observer, and verify in Firefox that advancing between shorts reports each new id exactly once
- [ ] 4.3 Implement fail-safe behavior when player detection fails, and verify by temporarily breaking a selector that interventions are removed while URL-based heat tracking continues

## 5. Friction tiers and interventions

- [x] 5.1 Implement the tier table and intensity interpolation as data, and verify unit tests map heat values to the expected tiers in both rising and cooling directions
- [ ] 5.2 Implement the exit-choice interstitial with clip count, a finite countdown, and one-click stop / keep-watching actions, and verify in Firefox that stopping leaves the shorts player immediately while continuing resumes playback
- [ ] 5.3 Implement optional grayscale (default off) with per-tier intensity, and verify in Firefox that no visual filter is applied unless the setting is enabled and that it is removed after cooling
- [ ] 5.4 Remove muting and playback-rate drift from the interventions, and verify in Firefox at maximum heat that volume, mute state, and playback rate stay exactly as the user set them
- [ ] 5.5 Implement the growing inter-clip delay gates with guaranteed resolution and maximum wait, and verify at maximum heat that every short remains reachable once the delay elapses
- [x] 5.6 Document the tier table and its tuning knobs in `README.md`, and verify the documented values match the shipped defaults
- [ ] 5.7 Rework gate overlays into contained cards that hold the feed (scroll, swipe, navigation keys, and player controls) while leaving the sidebar and other navigation usable, and verify in Firefox that the feed cannot advance during a countdown, the sidebar works, and navigating away clears the gate and starts cooling
- [ ] 5.8 Hide the shorts player content while a gate is active (loading allowed, no watching or listening) and restore it on resolution, and verify in Firefox that the next short is invisible and silent during the countdown and visible again afterward

## 6. Settings panel

- [ ] 6.1 Build the settings panel with a single escalation toggle (on by default) and a collapsed advanced section holding increment, tier thresholds, cooling period, and the optional desaturation toggle, and verify invalid input is rejected
- [ ] 6.2 Verify in Firefox that settings persist across a browser restart and that no setting or combination yields a message-only or zero-friction state
- [ ] 6.4 Implement gentle mode for escalation-off (exit-choice interstitial plus a fixed 3-second inter-clip delay, flat across heat), and verify with unit tests and in Firefox that maximum heat produces no longer waits than low heat
- [x] 6.3 Document each setting and its allowed range in `README.md`, and verify the documented ranges match the implemented clamps

## 7. Integration verification

- [ ] 7.1 Walk every scenario in the three delta specs as a manual checklist in Firefox (including restart, long-form, and multi-tab cases) and record the results in the change
- [x] 7.2 Run the full unit test suite and a syntax/lint pass on the built `.user.js`, and verify both pass cleanly
- [ ] 7.3 Dogfood the script for normal daily use and record any default tuning changes in `design.md` Open Questions

## Workflow follow-up

- Archive the change after implementation and review are complete.
- Verify the archived result lands the three capabilities in `openspec/specs/`.
