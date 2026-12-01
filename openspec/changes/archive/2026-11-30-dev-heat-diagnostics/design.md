# Design

## Context

The userscript already has the pieces this change needs: `createHeatController` exposes
`getStatus()` (cooled heat, viewed count, tier, settings) and serializes all mutations through
an exclusive runner, `createGmStore` provides namespaced storage with cross-tab change
listeners, and `src/host/settingsPanel.js` shows how an in-page panel is built. The dev panel
is a sibling of that settings panel, not a modification of it. See proposal.md for motivation.

## Goals / Non-Goals

**Goals:**
- See the full heat picture at a glance, including derived timing (next threshold, full cool).
- Reach any tier instantly and return to a clean state instantly, for manual verification.
- Keep every diagnostic control out of the normal user experience.

**Non-Goals:**
- Changing heat math, tier mapping, or friction behavior.
- A user-facing statistics, history, or streaks view.
- Automated browser testing infrastructure; this is a manual testing aid.

## Decisions

### 1. Dev mode is a stored flag with a single menu toggle, and dev mode IS the panel
A `devMode` boolean lives in the same namespaced store, default `false`. One script manager
menu command toggles it: enabling opens the panel, disabling closes it. Closing the panel
writes `devMode: false`, so the two can never disagree. There is no separate "open panel"
command. The flag is subscribed cross-tab, so toggling in one tab opens or closes the panel in
the others, and on page load the panel opens automatically whenever the flag is set (waiting
for `document.body` at `document-start`). The normal settings panel gets no dev controls.

Why: two existing decisions are in deliberate tension with this change — no numeric heat
display in normal use (it could become a high score) and no off switch. Menu-gating plus an
opt-in persisted flag keeps both intact for real use while making testing practical.
Alternatives rejected: a settings-panel checkbox (puts a numeric display and a reset button in
the normal UI), and a build-time-only dev flag (makes dogfooding the real build impossible).

### 2. Derived diagnostics come from one pure core function
Add `describeHeat(state, now, settings)` in the core, returning the stored value, cooled value,
viewing/cooling/stale status, last-update age, minutes to the next threshold, and minutes to
fully cooled. `getTierState` supplies the tier; the panel only formats.

Why: the timing math (especially stale handling and "how long until clean") is exactly the kind
of thing that drifts if it is reimplemented in UI code. As a pure function it gets unit tests
next to the existing heat tests. Alternative rejected: computing values inline in the panel
(untested, duplicated logic).

### 3. Controller gains explicit dev operations, all through the exclusive path
`getDebugSnapshot()` (raw stored state plus `describeHeat` output and effective settings),
`resetHeat()`, `setHeat(value)`, and `resetSettings()`.

- `resetHeat()` writes a fresh zero state with `viewing: false`, clearing remembered ids and
  the viewed count, so the next short counts as new.
- `setHeat(value)` clamps to `[0, HEAT_CAP]`, sets `viewing: false` and `updatedAt = now`, so a
  seeded test starts cooling predictably the moment the tester leaves shorts.
- `resetSettings()` writes `DEFAULT_SETTINGS` and never touches heat, matching the existing
  "changing settings preserves heat" requirement.

Why: these are state writes, and all state writes already go through the exclusive runner to
avoid multi-tab corruption. Dev operations must not become a side channel around that.
Alternative rejected: writing storage directly from the panel (no clamping, no serialization,
easy to leave a malformed state behind).

### 4. The panel refreshes only while open
While open it re-reads the snapshot once per second and immediately on heat or settings change
notifications; closing it stops the interval and unsubscribes. When dev mode is off there is no
interval, no subscription, and no panel markup at all.

Why: diagnostics must not add background work or DOM to normal viewing.

### 5. Reset and seed are documented as testing tools, not features
README's development section explains the workflow (enable dev mode, seed heat to a threshold,
verify the tier, reset) and states plainly that resetting heat is a test action, not a way to
make the ramp leave you alone.

## Risks / Trade-offs

- **Reset heat becomes a de facto off switch** → menu-gated and off by default; no control in the
  normal settings panel; documented as testing-only. Accepted residual risk, since a determined
  user can already edit storage or disable the script.
- **A numeric readout normalizes score-watching** → the readout exists only inside the dev panel,
  which is hidden unless explicitly enabled; the normal UI keeps its no-numeric-heat rule.
- **Seeded state could confuse later dogfooding observations** → seeding sets `viewing: false`
  and a current timestamp, so seeded heat cools naturally instead of lingering.
- **Panel and friction overlays could stack awkwardly** → the dev panel is a small corner
  element with its own close control, separate from the gate cards.
- **Stale readings while the panel is open** → per-second refresh plus change subscriptions.

## Migration Plan

None: additive change. Existing installs simply gain two menu commands; no state migration is
needed because `devMode` defaults to false when absent.

## Live Verification

Checked in Firefox against real Shorts:

- The dev-mode menu command opens and closes the panel; closing the panel also turns dev mode
  off, and no diagnostic UI exists while dev mode is off (3.1).
- The panel updates the readout live while watching, and stops refreshing after close (3.2).
- Set heat reaches the top tier immediately, and Reset heat and Reset settings behave as
  documented (3.3).
- Each friction tier and the cooling path were spot-checked through the panel (4.1).

## Open Questions

- Whether any of this should later inform a user-facing, non-numeric awareness view. Out of
  scope here and additive if it ever happens.
