# Friction Settings Specification

## Purpose

Lets the user tune how quickly friction arrives and how slowly it fades, while keeping the
friction mechanism permanently active so it cannot be switched off in a weak moment.

## Requirements

### Requirement: Ramp parameters are configurable
The system SHALL let the user configure the heat increment per short, the heat threshold of
each friction tier, and the cooling period, with defaults that remind after roughly 3-5 shorts
and cool fully over an hour or more.

#### Scenario: Adjusting sensitivity
- **WHEN** the user changes the heat increment or a tier threshold
- **THEN** subsequent viewing raises heat and reaches tiers according to the new values

#### Scenario: Default configuration
- **WHEN** the extension is used without changing any settings
- **THEN** the reminder appears after roughly 3-5 shorts and a full cool takes at least an hour

### Requirement: Settings persist
The system SHALL persist settings locally so they survive browser restarts, without sending
them to any remote service.

#### Scenario: Restart with custom settings
- **WHEN** the browser restarts after the user has changed settings
- **THEN** the custom settings are still in effect

### Requirement: No off switch
The system SHALL NOT offer any setting that disables heat tracking or eliminates friction at
all heat levels, and SHALL constrain configurable values to ranges that keep the mechanism
effective.

#### Scenario: Settings offer no disable
- **WHEN** the user inspects the available settings
- **THEN** there is no toggle, value, or combination that turns the mechanism off

#### Scenario: Out-of-range values are rejected
- **WHEN** a setting is given a value outside its allowed range
- **THEN** the value is rejected or clamped to the allowed range

### Requirement: Settings are one toggle plus an advanced section
The settings panel SHALL present a single escalation toggle, enabled by default, and place all
numeric parameters and the desaturation option in an advanced section that is collapsed by
default.

#### Scenario: Default panel is simple
- **WHEN** the user opens the settings panel without expanding anything
- **THEN** the only visible control is the escalation toggle

#### Scenario: Advanced section holds the parameters
- **WHEN** the user expands the advanced section
- **THEN** heat increment, tier thresholds, cooling period, and desaturation are configurable there

### Requirement: Escalation off still means gentle friction
With escalation off, the system SHALL keep the exit-choice interstitial with its countdown and
SHALL apply a small fixed inter-clip delay at any heat, and SHALL NOT reduce the intervention
to a passive message or to nothing.

#### Scenario: High heat with escalation off
- **WHEN** escalation is off and heat is at its maximum
- **THEN** the exit choice remains available and the small fixed delay still applies between shorts

#### Scenario: No message-only configuration
- **WHEN** any combination of settings is used
- **THEN** there is no configuration in which the only intervention is a message with no wait
  and no exit choice

### Requirement: Optional desaturation setting
The system SHALL offer a desaturation setting that is disabled by default and, when enabled,
applies grayscale only while friction tiers are active.

#### Scenario: Disabled by default
- **WHEN** the extension is used without changing settings
- **THEN** no desaturation is applied at any heat level

#### Scenario: Enabled desaturation follows heat
- **WHEN** the user enables desaturation and heat enters a friction tier
- **THEN** grayscale is applied and removed again as heat cools below the tier

### Requirement: Changing settings preserves heat
The system SHALL retain the current heat value when settings change and apply the new
thresholds to that heat.

#### Scenario: Threshold change mid-session
- **WHEN** the user lowers a tier threshold while heat is already above the new value
- **THEN** the interventions for that tier apply without resetting heat
