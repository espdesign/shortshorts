# Friction Ramp Specification

## Purpose

Makes the short-form scroll loop easier to leave by pairing growing inter-clip delays with an
explicit, effortless exit, while never denying access and never degrading the playback itself.

## Requirements

### Requirement: Early viewing is free of interference
The system SHALL leave shorts playback completely unmodified while heat is below the reminder
threshold.

#### Scenario: First few clips
- **WHEN** a user with zero heat views shorts without crossing the reminder threshold
- **THEN** no visual, audio, timing, or interaction changes are applied

### Requirement: Explicit exit choice at the reminder threshold
The system SHALL present an interstitial when heat crosses the reminder threshold, stating
viewing progress and offering two actions: stop watching or keep watching.

#### Scenario: Choice appears
- **WHEN** heat crosses the reminder threshold during a session
- **THEN** an interstitial shows how many shorts have been viewed and offers both actions

#### Scenario: Stopping is effortless
- **WHEN** the user chooses to stop watching
- **THEN** the system leaves the shorts player immediately with that single action

#### Scenario: Continuing stays possible
- **WHEN** the user chooses to keep watching
- **THEN** playback resumes without any additional penalty beyond the current tier's delay

### Requirement: Inter-clip delay escalates with heat
The system SHALL delay the start of the next short at successively higher heat thresholds, with
longer waits at higher heat, and every delay SHALL be finite and resolve on its own.

#### Scenario: Moderate heat
- **WHEN** heat crosses the threshold above the reminder tier and the user advances
- **THEN** the next short starts only after a short delay has elapsed

#### Scenario: High heat
- **WHEN** heat is at a higher threshold and the user advances
- **THEN** the delay before the next short is longer than at lower heat and still ends by itself

### Requirement: Escalation can be limited to gentle mode
When the user disables escalation, the system SHALL apply only the exit-choice interstitial and
a small fixed inter-clip delay, instead of the escalating tiers.

#### Scenario: Gentle mode is flat across heat
- **WHEN** escalation is off and the user advances at low heat and again at maximum heat
- **THEN** both cases show the same exit choice and the same small fixed delay, with no longer
  waits at higher heat

### Requirement: Playback is never degraded
The system MUST NOT mute, change volume, alter playback rate, or blur content. Desaturation
SHALL be applied only as an opt-in setting that is disabled by default.

#### Scenario: Audio and timing untouched at maximum heat
- **WHEN** heat is at its maximum
- **THEN** volume, mute state, and playback rate remain exactly as the user and site set them

#### Scenario: Grayscale only when enabled
- **WHEN** the user has not enabled the optional desaturation setting
- **THEN** no desaturation or other visual filter is applied at any heat level

### Requirement: Page navigation stays available during friction
While any interstitial or delay is displayed, the system SHALL keep the rest of the page
interactive, including YouTube's sidebar and navigation links, and SHALL NOT cover the viewport
with an input-blocking layer.

#### Scenario: Sidebar remains clickable during a delay
- **WHEN** an exit choice or inter-clip delay is displayed
- **THEN** YouTube's sidebar and other navigation links outside the gate panel remain clickable

#### Scenario: Navigating away during a delay
- **WHEN** the user navigates to a non-shorts page while a gate is displayed
- **THEN** the gate is removed and heat starts cooling as usual

#### Scenario: Gate controls remain usable
- **WHEN** a gate is displayed
- **THEN** its stop, continue, and settings controls remain clickable and its countdown proceeds

#### Scenario: The feed cannot advance past a gate
- **WHEN** a gate is displayed and the user scrolls, swipes, or presses navigation keys on the shorts feed
- **THEN** the current short and the gate remain until the countdown or choice resolves, while
  the sidebar and other page navigation continue to work

#### Scenario: The next short is hidden during a gate
- **WHEN** a gate is displayed after advancing to a new short
- **THEN** the shorts feed, including video, title, channel, actions, and comments, is not
  visible and does not play, although it may load, and it becomes visible again when the gate
  resolves

### Requirement: Friction never blocks access
The system SHALL always leave a way to keep watching, and MUST NOT lock out, forcibly
redirect, or permanently hide shorts content at any heat level.

#### Scenario: No forbidden state
- **WHEN** heat is at its maximum
- **THEN** every short remains reachable once the current tier's delay has elapsed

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
