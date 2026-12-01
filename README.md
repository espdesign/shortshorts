<img src="src/icon.svg" width="96" height="96" alt="ShortShorts icon">

# ShortShorts

A userscript that adds escalating, never-blocking friction to YouTube Shorts scroll loops.

Instead of blocking shorts, it tracks a single **heat** value: each distinct short you watch
raises it, and time away from the shorts player cools it gradually. Higher heat means longer
pauses between clips and an explicit, one-click **Stop here** exit. Playback itself is never
degraded — no muting, no slowdown, no blur. If you came for one clip, you never feel it.

The intervention mix follows published evidence: time delays and an effortless exit reduce
consumption, message-only reminders do not, and grayscale has not been shown to reduce video
watching (see `openspec/changes/shorts-friction-ramp/design.md` for sources). Grayscale is
therefore an opt-in extra, off by default.

## Install

1. Install a userscript manager in Firefox (Tampermonkey or Violentmonkey).
2. Open <https://espdesign.github.io/shortshorts/> and click **Install ShortShorts**. Your script
   manager offers to install it, and it updates itself automatically. The direct file is
   <https://espdesign.github.io/shortshorts/shortshorts.user.js>.
3. Visit <https://www.youtube.com/shorts/> and start watching. Settings are available from the
   reminder overlay or the script manager's **ShortShorts settings** menu command.

Each tagged release also attaches the built file under
<https://github.com/espdesign/shortshorts/releases>.

The script matches all of `youtube.com`, not just `/shorts`, because YouTube is a single-page
app: entering Shorts from a long-form video does not reload the page. Long-form watching still
counts as time away.

## Develop

```sh
node scripts/build.mjs        # bundle src/ into dist/shortshorts.user.js
node --test test/*.test.js    # unit tests, no dependencies
node --check dist/shortshorts.user.js   # syntax-check the built file
```

To publish an update, bump `version` in `package.json` and push a matching `v<version>` tag.
CI tests and builds the script, deploys it to GitHub Pages, and attaches it to a GitHub release.
The build injects that version into the userscript metadata, so installed copies see the update.

### With Nix

The flake provides both the build and a development shell, so no system Node.js is needed:

```sh
nix build          # tests run during the build; artifact in result/share/shortshorts.user.js
nix develop        # shell with Node.js, for the commands above
```

A `.envrc` with `use flake` is included; run `direnv allow` if you use direnv. Because Nix
flakes only see git-tracked files, brand-new files need `git add -N <file>` before `nix build`
will notice them. `dist/` is the local build output and `result/` is the Nix symlink; both are
gitignored, and the two builds produce byte-identical files.

After editing, rebuild and reload the YouTube tab. Tampermonkey re-reads the installed copy, so
re-open the built file and reinstall (or use the `@updateURL` once the file is hosted).

Layout: `src/core/` is host-agnostic (heat, settings, tiers, interventions, YouTube adapter).
`src/host/` is the userscript host (GM storage, cross-tab locking, settings panel, entry point).
`scripts/build.mjs` is a small bundler for these modules only: relative imports, named exports.

### Dev diagnostics

For manual testing there is a hidden dev mode, toggled only from the script manager menu:

1. Run **ShortShorts: toggle dev mode** in the Tampermonkey menu. The dev panel opens
   immediately and reappears automatically on later page loads and after restarts. Toggling
   again, or closing the panel, turns dev mode off.
2. Read the live state: stored and cooled heat, tier, shorts viewed, viewing/cooling/stale
   status, last update age, next threshold and shorts remaining, minutes to fully cold, and
   the settings in effect.
3. Use **Set heat** to seed any value (clamped to 0-13) and jump straight to a tier, **Reset
   heat** to return to a clean state, and **Reset settings** to restore defaults.

The panel refreshes once per second while open and unsubscribes when closed. Resetting heat is
a testing action, not a way to opt out of the ramp: tracking and friction keep working
normally, and no diagnostic UI exists while dev mode is off.

## How the ramp works

Heat is capped at **13**. Cooling is linear over the configured period and only runs while you
are not watching shorts; long-form video and other sites count as away. A viewing state that
stops being refreshed for 5 minutes (closed tab, killed browser) also starts cooling.

Default tiers (heat units, one per distinct short):

| Tier | Heat | Effect |
|------|------|--------|
| 0 clean | 0-2.9 | No interference |
| 1 reminder | 3-4.9 | Interstitial: clip count, short wait, **Stop here** / **Keep watching** |
| 2 low | 5-7.9 | Delay before the next short, growing with heat |
| 3 medium | 8-10.9 | Longer delay before the next short |
| 4 high | 11+ | Longest delay before the next short |

**Stop here** is available in every overlay, is never delayed, and leaves Shorts in one click.
At a friction tier the next short is blacked out from the moment you start an advance, not only
once the gate opens: an opaque black cover goes up before the incoming clip is visible, the
incoming video is paused with it, and any short that starts playing during the countdown is
paused again. The same cover applies when you enter Shorts at a friction tier. The cover stays
behind the countdown until the gate resolves. If a predicted gate does not materialize (for
example, replaying a clip adds no heat), the cover lifts on its own within about a second and
playback resumes.
During a gate the feed is also held — scrolling, swiping, arrow keys, and the player controls
cannot advance — and the whole shorts feed is hidden and paused: video, title, channel, actions,
comments, and the next short's preview all disappear while it loads in the background.
YouTube's sidebar and other navigation stay clickable, and leaving Shorts clears the
gate and starts cooling.
Tuning knobs are the settings below; the tier table itself lives in `src/core/tiers.js` and is
derived from them. Inter-clip delay is 2-8 seconds, longest at the top tier. Optional
grayscale intensity interpolates between the first friction threshold and the hold threshold.
Every gate always resolves — nothing is ever blocked outright, and audio, playback rate, and
blur are never touched. The cover is containment only: it hides a clip you are not meant to
watch yet, and never filters or degrades the clip you are watching.

## Settings

Open the panel from the gate overlay or the script manager menu. By default there is exactly
one control:

- **Escalate friction after the first warning** (on by default). Turn it off for **gentle mode**:
  you still get the exit-choice interstitial with **Stop here**, plus a fixed 3-second pause
  between shorts, flat no matter how high your heat is. There is no setting that leaves you with
  just a message, and none that turns the mechanism off.

Everything else lives under **Advanced** (collapsed by default). Values are validated in the
panel and clamped again on every read, so hand-edited storage cannot switch the mechanism off.

| Setting | Default | Allowed range |
|---------|---------|---------------|
| Heat added per short | 1 | 0.25 - 5 |
| Reminder threshold | 3 | 1 - 9 |
| First friction threshold | 5 | 1.5 - 10 |
| Longer delay threshold | 8 | 2 - 11 |
| Top delay threshold | 11 | 2.5 - 12 |
| Minutes to cool fully | 75 | 30 - 1440 |
| Grayscale during friction | off | on / off (optional) |

Thresholds must stay strictly increasing; the panel rejects anything else. There is no disable
control. Your script manager can still disable the whole script — that is outside what a
userscript can prevent.

## Privacy

All state (heat, settings) is stored locally through the script manager. No accounts, no
network calls, no analytics.
