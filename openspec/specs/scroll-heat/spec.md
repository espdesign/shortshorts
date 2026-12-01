# Scroll Heat Specification

## Purpose

Represents recent short-form scrolling intensity as a single persisted heat value, so that
friction can respond to an ongoing binge rather than to any individual clip.

## Requirements

### Requirement: Viewing shorts raises heat
The system SHALL increase heat by a configurable increment for each distinct short viewed.

#### Scenario: Advancing to another short
- **WHEN** the user advances from one short to a different short
- **THEN** heat increases by the configured increment

#### Scenario: Replaying the same short
- **WHEN** the user replays the short they are already watching without advancing
- **THEN** heat does not increase again for that short

### Requirement: Heat cools gradually while away
The system SHALL decrease heat continuously over time while the user is not viewing shorts,
reaching zero after the configured cooling period.

#### Scenario: Partial cooling
- **WHEN** the user spends part of the configured cooling period away from shorts
- **THEN** heat is reduced proportionally but remains above zero

#### Scenario: Full cooling
- **WHEN** the user spends at least the full configured cooling period away from shorts
- **THEN** heat is zero

### Requirement: No cooling during active viewing
The system SHALL NOT decrease heat due to elapsed time while the user is viewing shorts.

#### Scenario: Long continuous binge
- **WHEN** the user keeps viewing shorts for an extended period without leaving
- **THEN** heat does not decrease as time passes

### Requirement: Away means away from the shorts player
The system SHALL treat all non-shorts activity as time away, including long-form video on the
same site and pages on other sites.

#### Scenario: Watching long-form video
- **WHEN** the user leaves shorts and watches a long-form video
- **THEN** heat cools for the duration of that viewing

### Requirement: Heat is a single shared value
The system SHALL store heat as one value shared by every short-form surface, never as
per-site values.

#### Scenario: Shared state across surfaces
- **WHEN** any supported short-form surface reads or updates heat
- **THEN** it reads or updates the same value used by every other surface

### Requirement: Heat persists across sessions
The system SHALL persist heat and its timestamp so that cooling is computed correctly across
browser restarts.

#### Scenario: Browser restart while away
- **WHEN** the browser restarts after the user has been away from shorts
- **THEN** heat is restored with cooling applied for the elapsed time away

### Requirement: Heat stays within bounds
The system SHALL keep heat between zero and a defined maximum so that friction tiers top out
and long absences cannot produce negative values.

#### Scenario: Extended binge
- **WHEN** the user views enough shorts to exceed the maximum
- **THEN** heat remains at the maximum

#### Scenario: Extended absence
- **WHEN** the user is away longer than the cooling period
- **THEN** heat remains zero
