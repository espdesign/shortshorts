# Spec Delta

## Purpose

Makes the short-form scroll loop noticeable and progressively unrewarding by applying stronger
player interventions as heat rises, while never denying access to content.

## ADDED Requirements

### Requirement: Early viewing is free of interference
The system SHALL leave shorts playback completely unmodified while heat is below the reminder
threshold.

#### Scenario: First few clips
- **WHEN** a user with zero heat views shorts without crossing the reminder threshold
- **THEN** no visual, audio, timing, or interaction changes are applied

### Requirement: Reminder at the reminder threshold
The system SHALL present a non-blocking reminder stating viewing progress when heat crosses
the reminder threshold, without requiring any interaction to continue.

#### Scenario: Reminder appears
- **WHEN** heat crosses the reminder threshold during a session
- **THEN** a reminder showing how many shorts have been viewed is displayed and playback may
  continue without dismissing it

### Requirement: Sensory interventions escalate with heat
The system SHALL apply progressively stronger sensory degradation at successively higher heat
thresholds, including desaturation, blur, muting, and slowed playback.

#### Scenario: Moderate heat
- **WHEN** heat crosses the threshold above the reminder tier
- **THEN** the shorts player becomes desaturated and transitions between shorts are delayed

#### Scenario: High heat
- **WHEN** heat crosses a higher threshold
- **THEN** degradation intensifies, including blur, muting, and slowed playback

### Requirement: Deliberate action required at the highest tier
The system SHALL require a deliberate sustained action, such as holding a control for a
period, before the next short plays at the highest heat tier.

#### Scenario: Continuing at maximum heat
- **WHEN** the user at maximum heat attempts to advance to another short
- **THEN** the next short plays only after the user completes the sustained action

### Requirement: Friction never blocks access
The system SHALL always leave a way to keep watching, and MUST NOT lock out, redirect, or
permanently hide shorts content at any heat level.

#### Scenario: No forbidden state
- **WHEN** heat is at its maximum
- **THEN** every short remains reachable by completing the current tier's required action

### Requirement: Interventions follow heat in both directions
The system SHALL remove interventions as heat cools below their thresholds, restoring clean
playback when heat returns below the reminder threshold.

#### Scenario: Returning after cooling
- **WHEN** the user returns to shorts after heat has fully cooled
- **THEN** playback is unmodified until heat rises again

### Requirement: Interventions are scoped to shorts
The system SHALL apply interventions only to the shorts player and SHALL NOT modify long-form
playback or any other page.

#### Scenario: Leaving shorts mid-tier
- **WHEN** the user navigates from shorts to a long-form video while friction is active
- **THEN** the long-form video plays without any intervention
