# Spec Delta

## ADDED Requirements

### Requirement: Advance is blacked out from its first frame
When the current tier will open a gate on the next short, the system SHALL cover the shorts feed
with an opaque black layer as soon as an advance begins, before the incoming short is visible.

#### Scenario: Next short is never glimpsed
- **WHEN** the user advances at a friction tier and the next short will trigger a gate
- **THEN** the feed is black from the start of the advance and the incoming short is not visible
  at any point before the gate is displayed

#### Scenario: Clean tier is unaffected
- **WHEN** the user advances below the reminder threshold and no gate will open
- **THEN** no black layer is shown and playback is unchanged

### Requirement: Incoming audio is silenced with the picture
When the black layer is raised, the system SHALL pause playback immediately rather than waiting
for the asynchronous heat read.

#### Scenario: No audio before the gate
- **WHEN** an advance raises the black layer
- **THEN** the incoming short is paused within the same frame and no audio from it is heard
  before the gate resolves

### Requirement: Blackout covers threshold crossings
The system SHALL raise the black layer on any advance that will produce a gate, including the
clip that crosses the reminder threshold and the clip that crosses into the first delay tier.

#### Scenario: Crossing into the reminder
- **WHEN** the current heat plus one increment reaches the reminder threshold
- **THEN** the black layer is raised before that clip appears and the reminder gate follows

#### Scenario: Crossing into the first delay tier
- **WHEN** the current heat plus one increment reaches the first friction threshold
- **THEN** the black layer is raised before that clip appears and the delay gate follows

### Requirement: Blackout is lifted when the gate resolves
The system SHALL remove the black layer and restore the feed when the gate resolves, and SHALL
never leave the feed covered if no gate arrives.

#### Scenario: Gate resolves
- **WHEN** a gate's countdown ends or the user chooses to continue
- **THEN** the black layer is removed and the next short is visible and playing

#### Scenario: No gate arrives
- **WHEN** an advance signal raises the black layer but no gate opens
- **THEN** the black layer is removed within a short bounded interval and the feed is restored

### Requirement: Blackout contains content without degrading playback
The system SHALL NOT blur, mute, change volume, or alter playback rate as part of the blackout.

#### Scenario: No sensory degradation
- **WHEN** the black layer is raised
- **THEN** no blur or other visual filter is applied and audio settings are untouched
