# Proposal

## Why

Verifying the friction ramp currently means watching a dozen shorts or hand-editing userscript
storage, with no way to see what the script thinks the heat, tier, or cooling state is. That
makes dogfooding and the manual spec walkthrough slow and error-prone. We need a development
only way to inspect the live heat state and to reset or seed it on demand.

## What Changes

- Add a **dev mode**, toggled only from the script manager menu, never from the normal settings
  panel, and off by default.
- Add a **dev panel** showing the live state: stored heat value, cooled heat, current tier,
  shorts viewed this period, viewing vs cooling vs stale, time since last update, time to the
  next tier threshold, time until fully cooled, and the settings in effect.
- Add **Reset heat** (back to zero, clearing the viewing period) and **Set heat** (seed any
  value, so every tier can be reached immediately for testing), plus **Reset settings** to
  defaults.
- No changes to heat math, tier mapping, or friction behavior. Production behavior is
  unchanged when dev mode is off.

## Capabilities

### New Capabilities
- `dev-diagnostics`: Development-only inspection and manipulation of heat and settings state,
  including how it is exposed and how it is kept out of normal use.

### Modified Capabilities
<!-- None: heat, friction, and settings behavior stay as specified in shorts-friction-ramp. -->

## Impact

- New dev panel module in the userscript host, plus read/reset/seed entry points on the heat
  controller.
- Two new script manager menu commands (dev mode toggle, open dev panel).
- README development section documents the workflow.
- Deliberate tension with two existing decisions, handled in design.md: the ramp has no off
  switch and no numeric heat display in normal use, so dev mode is menu-gated, off by default,
  and documented as a testing tool rather than a user feature.
