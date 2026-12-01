# Dev Diagnostics Specification

## Purpose

Gives developers a way to see and manipulate the live heat and settings state while testing,
without adding a numeric display or a bypass to the normal user experience.

## Requirements

### Requirement: Dev mode is off by default and menu-gated
The system SHALL keep all diagnostic UI hidden unless dev mode is enabled, and SHALL expose the
dev mode toggle only through the script manager menu, never through the normal settings panel.

#### Scenario: Default install has no diagnostics
- **WHEN** the script runs with default settings
- **THEN** no dev panel, heat readout, or reset control is available

#### Scenario: Enabling dev mode
- **WHEN** the user enables dev mode from the script manager menu
- **THEN** the dev panel opens automatically and shows live state

#### Scenario: Disabling dev mode
- **WHEN** the user disables dev mode or closes the dev panel
- **THEN** all diagnostic UI is removed and dev mode is off

### Requirement: Live heat inspection
The dev panel SHALL show stored heat, cooled heat, current tier, shorts viewed, viewing or
cooling or stale status, time since last update, time to the next threshold, time to fully
cooled, and the settings in effect.

#### Scenario: Values reflect real activity
- **WHEN** the user watches shorts with the dev panel open
- **THEN** the displayed heat, tier, and viewed count increase accordingly

#### Scenario: Cooling information is derived correctly
- **WHEN** the user is away from shorts and heat is cooling
- **THEN** the panel reports the remaining time to full cooling consistent with the cooling period

### Requirement: Reset heat for testing
The system SHALL provide a dev-only reset that returns heat to zero and clears the viewing
period, so friction returns to the clean tier immediately.

#### Scenario: Reset during a binge
- **WHEN** heat is high and the developer resets it
- **THEN** heat, viewed count, and remembered shorts are cleared and the tier is clean

#### Scenario: Tracking continues after reset
- **WHEN** the user watches another short after a reset
- **THEN** heat rises again normally from zero

### Requirement: Seed heat for testing
The system SHALL provide a dev-only way to set heat to a chosen value within its bounds, so any
friction tier can be reached without watching shorts first.

#### Scenario: Seeding the top tier
- **WHEN** the developer seeds heat at or above the highest threshold and advances to a short
- **THEN** the top tier's friction applies

#### Scenario: Out-of-range seed values
- **WHEN** the developer seeds a value outside the heat bounds
- **THEN** the value is clamped to those bounds

### Requirement: Reset settings to defaults
The system SHALL provide a dev-only reset of settings to their defaults without changing the
current heat value.

#### Scenario: Restoring defaults
- **WHEN** the developer resets settings after changing them
- **THEN** the defaults apply again and heat is unchanged

### Requirement: Dev mode never disables the mechanism
Dev mode SHALL NOT pause heat tracking, suppress friction, or otherwise turn the mechanism off;
it only inspects and modifies state.

#### Scenario: Friction still applies in dev mode
- **WHEN** dev mode is enabled and heat crosses a friction threshold
- **THEN** the tier's interventions apply exactly as they would with dev mode off

### Requirement: Dev mode persists across restarts
The dev mode flag SHALL persist locally so restart and cooling scenarios can be tested without
re-enabling it.

#### Scenario: Restart with dev mode on
- **WHEN** the browser restarts while dev mode is enabled
- **THEN** the dev panel reappears automatically on the next matching page
