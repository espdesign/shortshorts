# Design

## Context

Greenfield repository containing only OpenSpec files. See proposal.md for motivation.
The target is a userscript running in a Tampermonkey-style manager on YouTube Shorts, which is
a single-page application: shorts live under `/shorts/<video-id>`, navigation happens without
full page loads, and the player DOM is owned by YouTube and changes without notice. All state
must remain on the user's machine. The behavior contract lives in the three delta specs
(`scroll-heat`, `friction-ramp`, `friction-settings`); this document covers how to build it.

## Evidence

The intervention mix was revised after dogfooding and a literature pass, and is chosen by
evidence rather than intuition:

- **Time delays and an easy explicit exit work; messages alone do not.** The *one sec* field
  study (280 users, 6 weeks; [PNAS 2023](https://www.pnas.org/doi/10.1073/pnas.2213114120))
  reduced target-app openings substantially, and its preregistered N=500 experiment found the
  option to dismiss strongest, the time delay also effective, and the deliberation message
  alone ineffective. A Danish Competition and Consumer Authority teen field experiment
  replicated the pattern: a 6-second wait and self-set planning limits each cut use by roughly
  a third, while a reflection prompt did not significantly help.
- **Awareness-only interventions barely work**, and hurdles at entry can be compensated by
  longer sessions once inside ([Biedermann 2021 systematic
  review](https://onlinelibrary.wiley.com/doi/full/10.1111/jcal.12581)). This supports in-loop
  friction rather than an entry gate, and means the reminder must carry a real choice.
- **Grayscale reduces overall phone screen time but has not been shown to reduce video
  watching**, and users rate it annoying ([Holte
  2020](https://www.tandfonline.com/doi/full/10.1080/03623319.2020.1737461), [Dekker
  2023](https://journals.sagepub.com/doi/full/10.1177/20501579231212062)). Blur, muting, and
  slowed playback have no evidence base and produced bad dogfooding results, so they are
  removed; desaturation survives only as an opt-in.

Limitation: nearly all of this evidence concerns app-open interventions on phones, not per-clip
delays on desktop. Per-clip delay is an extrapolation, which is why defaults are tuned by
dogfooding rather than treated as settled.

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
| 1    | reminder  | interstitial with clip count, short wait, and two actions: stop / keep watching |
| 2    | low       | inter-clip delay, growing with heat (+ optional grayscale) |
| 3    | medium    | longer inter-clip delay (+ optional grayscale) |
| 4    | high      | longest inter-clip delay (+ optional grayscale) |

Why: the specs define ordering and non-blocking behavior, but exact thresholds are expected to
move during dogfooding. Keeping them in one table (fed by settings) avoids logic edits.
Alternative rejected: hardcoded if/else chains per effect (tuning requires touching behavior
code, easy to create inconsistent tiers).

### 5. Interventions are temporal and choice-based, never sensory-degrading
- Exit choice and gates: an overlay interstitial that pauses the video, shows the clip count
  and a finite countdown, and offers **Stop here** (leaves the shorts player in one click) and
  **Keep watching** (resumes). The stop action is deliberately the easiest control in the
  overlay, because the evidence says an effortless exit outperforms the delay itself.
- **Stop exits through the app's own router, not a reload.** The already-loaded YouTube shell
  is reused by activating the masthead home link, so the destination renders without
  re-parsing the app or re-running the script. Because a synthetic click can be ignored, the
  exit then verifies it actually left `/shorts/` and falls back to a full
  `location.assign('/')` when it did not. Why: making the good choice wait through a cold
  reload punishes exactly the action the ramp is trying to make easy, and it also throws away
  the shell the browser is already holding.
- **Gates are contained panels, never full-viewport layers.** The overlay is a small centered
  card that only receives pointer events inside its own bounds; everything outside it,
  including YouTube's sidebar and navigation links, stays clickable. Dimming, if wanted, is a
  visual effect on the card (border/shadow), not a page-covering backdrop.
- **While a gate is open, the feed is held but navigation is not.** Capturing listeners for
  `wheel`, `touchmove`, and navigation keys (`ArrowUp/Down`, `PageUp/Down`, space, Home/End)
  swallow the event unless its target is inside the gate card, the dev/settings panels, or a
  navigation region (`ytd-guide`, `#guide`, `ytd-mini-guide`, `#masthead`,
  `tp-yt-app-drawer`, `nav`, `header`), and the shorts player container gets
  `pointer-events: none` so its next/previous controls cannot advance. The whole `ytd-shorts`
  feed is also set to `visibility: hidden` for the duration of the gate, because hiding only the
  video element leaves the title, channel, action buttons, comments, and the next short's
  preview visible. The next short may load in the background, but nothing in the feed can be
  watched or read while the gate is up. Everything is removed
  and restored when the gate resolves or is cleared, and navigating away from shorts clears
  the gate and starts cooling.
- Inter-clip delay: the same overlay without a required choice at higher tiers; the countdown
  grows with heat and always resolves, so nothing is ever blocked.
- Optional desaturation: CSS `grayscale()` on the player container, only when the user has
  enabled it, interpolated within tiers and removed as heat cools.
- Explicitly absent: muting, volume changes, playback-rate changes, and blur. They have no
  evidence base, and re-asserting `muted` on every DOM evaluation fought the user's own
  unmute attempts during dogfooding.

All of these work from the userscript's isolated world on ordinary DOM and media elements; no
page-context (`unsafeWindow`) access is required.

Why: overlays and countdowns are reversible in both directions, which the "interventions
follow heat in both directions" requirement depends on, and leaving playback untouched keeps
intentional single-clip watching fully comprehensible. Alternative rejected: degrading the
sensory reward directly (blur/mute/slowdown) — unsupported by evidence and actively annoying.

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

### 9. Settings are one toggle plus an advanced section, and "off" is gentle, not nothing
The settings panel shows a single **escalation toggle** (default on). Increment, thresholds,
cooling period, and desaturation move into an advanced section that is collapsed by default.

With escalation off the script runs in **gentle mode**: the tier-1 exit-choice interstitial with
its countdown and Stop here, plus a small fixed inter-clip delay (3 seconds), flat across all
heat values. The escalating delays and tier progression apply only while escalation is on.

Why: a six-field panel is a tuning console, and most users should never need it. But a toggle
whose off position means "only a warning" would recreate exactly the intervention the evidence
says does not work (a message with no wait and no exit), and would function as the off switch
this design deliberately lacks. Gentle mode keeps the two effective components — a wait and an
effortless exit — at every setting combination. Alternative considered: a Gentle / Standard /
Strict preset selector mapping to threshold presets; also acceptable, but the toggle matches
what the user asked for and gentle mode preserves the invariant.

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
- **Friction becomes wallpaper and gets ignored** → the reminder carries a real, effortless exit
  choice rather than a dismissible message, and delays grow with heat; defaults tuned by
  dogfooding rather than theory.
- **Per-clip delays may not transfer from app-open evidence** → treated as a hypothesis: defaults
  are provisional, and dogfooding (task 7.3) is expected to adjust delay lengths and thresholds.
- **An easy exit could become as automatic as the swipe** → the stop action requires one click
  but no habit-forming confirmation loop; its placement is reviewed during dogfooding.
- **A visible heat meter would become a high score** → no numeric heat display in v1; the reminder
  shows only clip count.
- **Asymptote means a determined user can always push through** → accepted by design; the tool
  targets the trance, not adversarial circumvention.
- **Overlay gates could trap the user if a timer or event fails** → every gate has a guaranteed
  resolution path and a maximum wait; failure removes the overlay.
- **Feed containment could block a legitimate gesture or leak past the gate** → capture listeners
  use an explicit allowlist (gate card, dev/settings panels, sidebar and header regions) and are
  removed on every resolution path; the guard tests assert both registration and removal. A
  missed gesture type is a bug to fix, not a reason to block the whole viewport again.
- **High heat punishes a deliberate single clip late in a binge-heavy day** → intended consequence
  of an hour-plus cooling period; cooling rate is configurable within safe bounds.

## Migration Plan

None: new codebase. Installed by opening the built `.user.js` URL in a browser with a
userscript manager. Iteration is edit, rebuild, reload the tab; no signing or store review.

## Open Questions

Deferrable because each is additive or a tuning value, and none changes the specs, the
architecture, or the task breakdown:

- Exact default increment, thresholds, delay lengths, and cooling period — chosen by dogfooding.
  Hold-to-continue was dropped after review: the evidence supports delays and an effortless
  exit, and the hold added annoyance and accessibility cost without direct evidence.
- Whether self-set session planning ("I'm here for five minutes", with a re-prompt) is worth
  adding; it has independent evidence behind it and would give intentional viewing a first-class
  path, but it is additive and not needed for v1.
- Whether the opt-in desaturation earns its place or should be removed entirely.
- Whether a packaged extension host becomes worthwhile for distribution or a harder-to-reach
  disable path; the host interface keeps this additive.
- Whether an optional ambient (non-numeric) heat indicator is worth adding later.
- Whether a deliberate, priced override for "a friend sent me this clip" is needed beyond the
  existing always-resolving gates.
- Which additional platforms join the shared heat value, and in what order.
