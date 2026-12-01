# Design

## Context

Greenfield repository containing only OpenSpec files. See proposal.md for motivation.
The target is a userscript running in a Tampermonkey-style manager on YouTube Shorts, which is
a single-page application: shorts live under `/shorts/<video-id>`, navigation happens without
full page loads, and the player DOM is owned by YouTube and changes without notice. All state
must remain on the user's machine. The behavior contract lives in the three delta specs
(`scroll-heat`, `friction-ramp`, `friction-settings`); this document covers how to build it.

## Goals / Non-Goals

**Goals:**
- One authoritative heat value with correct time-based cooling, including across restarts and
  across tabs.
- Tiered interventions that are easy to retune without touching detection logic.
- YouTube DOM fragility contained in one place so the rest of the code is stable.
- A host-agnostic core: everything except storage, cross-tab coordination, and settings UI is
  plain JavaScript with no script-manager imports.
- No runtime dependencies, no backend, no telemetry.

**Non-Goals:**
- A packaged extension host for v1 (the core accommodates one later).
- Platforms other than YouTube Shorts (the heat model already accommodates them).
- Blocking, lockouts, daily budgets, streaks, statistics dashboards, or history views.
- Accounts, sync across devices, or any network traffic.
- Protection against a user who deliberately edits or disables the script.

## Decisions

### 1. Heat is a scalar with lazy, timestamp-based cooling
Store `{ value, updatedAt }`. On any read or write, first apply elapsed cooling, then apply the
operation. Cooling is linear: `value - (elapsedAway / coolingPeriod) * maxHeat`, clamped to
`[0, maxHeat]`.

Why: no timer to keep alive, no drift, and browser restarts are handled for free because
cooling is derived from wall-clock elapsed time. This is also what makes a userscript host
viable at all: there is no periodic background work that would require an extension background
page. Alternatives rejected: a per-session counter (cliff reset, gameable by reload), a
periodic decay ticker (loses time while suspended, needs a persistent worker), and exponential
decay (harder to reason about "how long until I'm clean", which the user wants to be roughly an
hour).

Cooling only accrues while not viewing shorts: while a shorts surface is active, the timestamp
keeps being refreshed without applying decay, so a long binge never forgives itself.

### 2. Heat increments per distinct short, keyed by video id
`/shorts/<video-id>` gives a stable identity. Increment on first view of a given id within the
current continuous viewing period; replays of the same id add nothing.

Why: advancing to a new clip is the loop behavior, and id-keying makes "replay the same short"
a non-event, matching the spec, without needing fragile swipe-gesture detection. Alternatives
rejected: counting raw swipe/scroll events (noisy, includes accidental scrolls and back
navigation) and pure time-on-page (punishes intentional long viewing).

### 3. Core is host-agnostic; storage and coordination sit behind one interface
The heat engine, tier table, interventions, and settings validation are plain modules. The only
host-dependent piece is a small `HeatStore` interface: read state, write state, subscribe to
external changes, and run an exclusive update.

The v1 host is a userscript: `GM_getValue`/`GM_setValue` for persistence,
`GM_addValueChangeListener` for cross-tab change notification, and `navigator.locks` (with a
`BroadcastChannel`-based leader fallback) to make read-modify-write exclusive across tabs.
Every heat mutation goes through that exclusive path, so the single-writer semantics are
preserved even though any tab can physically write the storage.

A future extension host implements the same interface with a background script as the single
writer and message passing from content scripts; no core module changes.

Why: userscript storage is shared across tabs and sites but offers no serialization, and
multi-tab races would corrupt exactly the value the whole design depends on. Isolating that
problem behind an interface keeps the heat engine pure and testable, and keeps the extension
option open without a rewrite. Alternatives rejected: letting each tab read/write storage
directly (lost increments, double counting, wrong cooling), forking a separate extension
codebase later (divergent behavior), and starting with the extension (signing and temporary
install friction slow down dogfooding; temporary add-ons do not even survive a restart, which
this design relies on).

### 4. Tier mapping is data, not code
A tier table maps thresholds to intervention flags/intensities, e.g.:

| tier | threshold | interventions |
|------|-----------|---------------|
| 0    | 0         | none |
| 1    | reminder  | non-blocking reminder with clip count |
| 2    | low       | grayscale ramp, short inter-clip delay |
| 3    | medium    | + blur, mute, playbackRate drift |
| 4    | high      | + hold-to-continue gate before next short |

Why: the specs define ordering and non-blocking behavior, but exact thresholds are expected to
move during dogfooding. Keeping them in one table (fed by settings) avoids logic edits.
Alternative rejected: hardcoded if/else chains per effect (tuning requires touching behavior
code, easy to create inconsistent tiers).

### 5. Interventions use the least invasive mechanism per effect
- Desaturation/blur: CSS `filter` on the player container, intensity interpolated within a tier
  so escalation feels continuous rather than stepped.
- Inter-clip delay and hold-to-continue: an overlay gate that pauses the video and resolves on
  timer or sustained press; it always resolves, never blocks permanently (asymptote).
- Mute/playbackRate: set on the video element and re-applied on player events, since YouTube
  resets playback state between shorts.
- Reminder: transient overlay, auto-dismissing, no required interaction.

All of these work from the userscript's isolated world on ordinary DOM and media elements; no
page-context (`unsafeWindow`) access is required.

Why: CSS and media-element properties are reversible in both directions, which the
"interventions follow heat in both directions" requirement depends on. Alternative rejected:
hiding or removing player controls (breaks the never-blocks requirement and is harder to undo
cleanly).

### 6. All YouTube selectors live in one adapter module
Detection of "am I on shorts", "which video id", and "where is the player" goes through a single
adapter using URL matching plus a narrow `MutationObserver` and YouTube's navigation events.

Why: YouTube markup churn is the main maintenance risk. If detection fails, the extension fails
safe: interventions are removed and heat tracking continues from the URL alone, rather than
leaving a broken overlay on the page.

### 7. Plain ES modules, no framework, trivial single-file build
Small core modules (heat engine, tier table, settings validation, interventions, YouTube
adapter) plus a thin userscript host. The deliverable is one `.user.js` file with a metadata
block (`@match` for YouTube shorts, `@grant` for the storage/listener APIs, `@run-at
document-start`, `@updateURL`/`@downloadURL` for auto-update), produced by simple bundling with
no runtime dependencies.

Why: the logic is small and DOM-heavy; a framework adds build complexity without helping.
Script managers consume a single file, so distribution and updates stay one-link simple.
Alternative rejected: React/TypeScript toolchain now (justifiable later if the settings UI or
platform count grows, not for v1).

### 8. Settings are clamped in the core and cannot disable the mechanism
An in-page settings panel (opened from the player overlay and the script manager menu) writes
validated values through the host store. Validation and clamping live in a core module and run
on every read as well, so hand-edited storage cannot produce an effective off switch:
thresholds are capped at a finite maximum, increments have a positive minimum, and the cooling
period has an upper bound.

Why: keeping validation in the core rather than in a host makes the "no off switch" guarantee
identical for any future host.

## Risks / Trade-offs

- **The script manager's own toolbar toggle is a one-click off switch we cannot remove** →
  accepted residual risk; the spec's no-off-switch requirement covers the settings we ship, not
  the host. Mitigated socially rather than technically: defaults are tuned to be tolerable so
  the impulse to disable stays low, and a packaged extension host remains an option if this
  proves to be the weak point.
- **Multi-tab coordination is hand-rolled instead of free** → all mutations go through the
  exclusive update path with `navigator.locks`; covered by tests simulating concurrent tabs;
  distinct-id counting limits double counting.
- **YouTube DOM or player API changes break interventions** → selectors isolated in the adapter;
  fail safe by removing interventions; URL-based heat tracking keeps working.
- **Friction becomes wallpaper and gets ignored** → escalation is continuous and reaches genuinely
  unpleasant tiers; defaults tuned by dogfooding rather than theory.
- **A visible heat meter would become a high score** → no numeric heat display in v1; the reminder
  shows only clip count.
- **Asymptote means a determined user can always push through** → accepted by design; the tool
  targets the trance, not adversarial circumvention.
- **Overlay gates could trap the user if a timer or event fails** → every gate has a guaranteed
  resolution path and a maximum wait; failure removes the overlay.
- **High heat punishes a deliberate single clip late in a binge-heavy day** → intended consequence
  of an hour-plus cooling period; cooling rate is configurable within safe bounds.

## Migration Plan

None: new codebase. Installed by opening the built `.user.js` URL in a browser with a
userscript manager. Iteration is edit, rebuild, reload the tab; no signing or store review.

## Open Questions

Deferrable because each is additive or a tuning value, and none changes the specs, the
architecture, or the task breakdown:

- Exact default increment, thresholds, and cooling period — chosen by dogfooding.
- Whether a packaged extension host becomes worthwhile for distribution or a harder-to-reach
  disable path; the host interface keeps this additive.
- Whether an optional ambient (non-numeric) heat indicator is worth adding later.
- Whether a deliberate, priced override for "a friend sent me this clip" is needed beyond the
  existing always-resolving gates.
- Which additional platforms join the shared heat value, and in what order.
