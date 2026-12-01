# Tasks

## 1. Debug read model

- [x] 1.1 Implement pure `describeHeat(state, now, settings)` in the core returning stored heat, cooled heat, viewing/cooling/stale status, last-update age, minutes to the next threshold, and minutes to fully cooled, and verify unit tests cover each derived value
- [x] 1.2 Add unit tests for the boundary cases (zero heat, exact threshold, stale viewing state, fully cooled) and verify they pass

## 2. Controller dev operations

- [x] 2.1 Implement `getDebugSnapshot()` combining the raw stored state with `describeHeat` output and effective settings, and verify with a fake store that the snapshot matches the stored state
- [x] 2.2 Implement `resetHeat()` through the exclusive path, and verify a test shows heat, viewed count, and remembered ids are cleared and the next short counts as new
- [x] 2.3 Implement `setHeat(value)` clamped to the heat bounds with `viewing: false` and a current timestamp, and verify tests cover clamping both directions and that seeded heat starts cooling
- [x] 2.4 Implement `resetSettings()` restoring defaults without touching heat, and verify a test shows custom settings revert while heat is preserved

## 3. Dev mode, panel, and documentation

- [x] 3.1 Implement the persisted `devMode` flag with a single menu toggle that opens and closes the panel (closing the panel also turns dev mode off), and verify in Firefox that no diagnostic UI exists while dev mode is off
- [x] 3.2 Build the dev panel showing every value from the debug snapshot with per-second refresh and change subscriptions that stop on close, and verify in Firefox that watching shorts updates the readout live
- [x] 3.3 Wire Reset heat, Set heat, and Reset settings buttons through the controller, and verify in Firefox that seeding heat reaches the top tier immediately and resetting returns to clean playback
- [x] 3.4 Document the dev workflow in `README.md` (enable dev mode, seed, verify, reset) including that reset is a testing action, and verify the documented steps match the implemented menu commands

## 4. Integration verification

- [x] 4.1 Use the dev panel to spot-check each friction tier and the cooling path in Firefox, and record the results in the change
- [x] 4.2 Run the full unit test suite and a syntax pass on the rebuilt `.user.js`, and verify both pass cleanly

## Workflow follow-up

- Archive the change after implementation and review are complete.
- Verify the archived result lands `dev-diagnostics` in `openspec/specs/`.
