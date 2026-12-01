# Spec Delta

## Purpose

Lets the user tune how quickly friction arrives and how slowly it fades, while keeping the
friction mechanism permanently active so it cannot be switched off in a weak moment.

## ADDED Requirements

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

### Requirement: Changing settings preserves heat
The system SHALL retain the current heat value when settings change and apply the new
thresholds to that heat.

#### Scenario: Threshold change mid-session
- **WHEN** the user lowers a tier threshold while heat is already above the new value
- **THEN** the interventions for that tier apply without resetting heat
