import assert from 'node:assert/strict';
import test from 'node:test';
import { createInterventions } from '../src/core/interventions.js';
import { normalizeSettings } from '../src/core/settings.js';
import { getTierState } from '../src/core/tiers.js';

function fakeElement() {
  return {
    children: [],
    style: {},
    listeners: new Map(),
    appendChild(child) { this.children.push(child); return child; },
    remove() { this.removed = true; },
    addEventListener(type, callback) { this.listeners.set(type, callback); },
    closest() { return null; },
  };
}

function fakeDocument() {
  return {
    body: fakeElement(),
    createElement: () => fakeElement(),
    listeners: new Map(),
    addEventListener(type, callback) { this.listeners.set(type, { callback }); },
    removeEventListener(type) { this.listeners.delete(type); },
  };
}

function fakePlayer(doc) {
  const calls = { pauses: 0, plays: 0 };
  const player = {
    container: fakeElement(),
    feed: fakeElement(),
    video: {
      ownerDocument: doc,
      muted: false,
      volume: 0.7,
      playbackRate: 1,
      pause() { calls.pauses += 1; },
      play() { calls.plays += 1; return { catch() {} }; },
    },
    calls,
  };
  return player;
}

function statusFor(heat, settings = normalizeSettings(null)) {
  return { viewedCount: heat, settings, tier: getTierState(heat, settings) };
}

test('grayscale is opt-in, interpolated, and removed when cleared', () => {
  const off = normalizeSettings(null);
  const clean = fakePlayer(fakeDocument());
  const cleanInterventions = createInterventions();
  cleanInterventions.apply({ player: clean, status: statusFor(6, off), isNewShort: false });
  assert.equal(clean.container.style.filter, undefined, 'no filter unless enabled');
  cleanInterventions.clear();

  const on = normalizeSettings({ grayscaleEnabled: true });
  const filtered = fakePlayer(fakeDocument());
  const filteredInterventions = createInterventions();
  filteredInterventions.apply({ player: filtered, status: statusFor(6, on), isNewShort: false });
  assert.match(filtered.container.style.filter, /^grayscale\(/, 'enabled filtering applies');
  filteredInterventions.clear();
  assert.equal(filtered.container.style.filter, undefined, 'cooling removes it');
});

test('a gate hides the whole feed and clear restores it', () => {
  const doc = fakeDocument();
  const player = fakePlayer(doc);
  const interventions = createInterventions();
  interventions.apply({ player, status: statusFor(6), isNewShort: true });

  assert.equal(player.feed.style.visibility, 'hidden');
  assert.equal(player.feed.style.pointerEvents, 'none');
  assert.ok(doc.body.children.at(-1), 'a gate was rendered');

  interventions.clear();
  assert.equal(player.feed.style.visibility, undefined);
  assert.equal(player.feed.style.pointerEvents, undefined);
});

test('every delay gate resolves on its own, including the longest', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  for (const heat of [6, 13]) {
    const doc = fakeDocument();
    const player = fakePlayer(doc);
    const interventions = createInterventions();
    interventions.apply({ player, status: statusFor(heat), isNewShort: true });

    const gate = doc.body.children.at(-1);
    assert.ok(gate && !gate.removed, `the gate is open at heat ${heat}`);
    assert.equal(player.calls.pauses, 1, 'playback is paused during the gate');

    t.mock.timers.tick(10000);
    assert.equal(gate.removed, true, `the gate resolves by itself at heat ${heat}`);
    assert.equal(player.calls.plays, 1, 'playback resumes');
    assert.notEqual(player.feed.style.visibility, 'hidden');
  }
});

test('gates never touch audio, volume, or playback rate', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const doc = fakeDocument();
  const player = fakePlayer(doc);
  const interventions = createInterventions();
  interventions.apply({ player, status: statusFor(13), isNewShort: true });
  assert.equal(player.calls.pauses, 1);

  for (const snapshot of [player.video]) {
    assert.equal(snapshot.muted, false);
    assert.equal(snapshot.volume, 0.7);
    assert.equal(snapshot.playbackRate, 1);
  }

  t.mock.timers.tick(10000);
  assert.equal(player.video.muted, false);
  assert.equal(player.video.volume, 0.7);
  assert.equal(player.video.playbackRate, 1);
});

test('an advance raises an opaque black curtain and pauses in the same call', () => {
  const doc = fakeDocument();
  const player = fakePlayer(doc);
  const interventions = createInterventions();
  interventions.beginAdvance(player);

  const curtain = doc.body.children.find((child) => child.id === 'shortshorts-curtain');
  assert.ok(curtain, 'a curtain is rendered');
  assert.equal(curtain.style.background, '#000', 'the cover is opaque black in any theme');
  assert.equal(curtain.style.opacity, '1', 'the cover is up immediately');
  assert.equal(curtain.style.display, 'block');
  assert.equal(curtain.style.pointerEvents, 'none', 'the sidebar stays usable');
  assert.equal(curtain.style.zIndex, '2147483646', 'the curtain sits below the gate card');
  assert.equal(player.calls.pauses, 1, 'playback is paused synchronously');

  interventions.clear();
  assert.equal(curtain.removed, true, 'clear removes the curtain');
});

test('a short that starts playing during a gate is paused', () => {
  const doc = fakeDocument();
  const player = fakePlayer(doc);
  const interventions = createInterventions();
  interventions.apply({ player, status: statusFor(6), isNewShort: true });

  assert.ok(doc.listeners.has('play'), 'a play guard is installed while the gate is open');
  assert.ok(
    doc.body.children.find((child) => child.id === 'shortshorts-curtain'),
    'entry gates are covered in black too',
  );

  const before = player.calls.pauses;
  doc.listeners.get('play').callback({ target: player.video });
  assert.equal(player.calls.pauses, before + 1, 'late playback is stopped');

  interventions.clear();
  assert.equal(doc.listeners.has('play'), false, 'the guard is removed with the gate');
});

test('the curtain stays up through the gate and lifts when it resolves', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const doc = fakeDocument();
  const player = fakePlayer(doc);
  const interventions = createInterventions();
  interventions.beginAdvance(player);
  interventions.apply({ player, status: statusFor(6), isNewShort: true });

  const curtain = doc.body.children.find((child) => child.id === 'shortshorts-curtain');
  assert.equal(curtain.style.opacity, '1', 'the gate reads on black');
  assert.equal(player.calls.pauses, 2, 'the gate pauses the incoming short again');

  t.mock.timers.tick(10000);
  assert.equal(curtain.style.opacity, '0', 'the cover lifts after the gate resolves');
  assert.equal(player.calls.plays, 1, 'playback resumes');
});

test('the curtain lifts and resumes playback when no gate arrives', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const doc = fakeDocument();
  const player = fakePlayer(doc);
  const interventions = createInterventions();
  interventions.beginAdvance(player);

  const curtain = doc.body.children.find((child) => child.id === 'shortshorts-curtain');
  t.mock.timers.tick(1300);
  assert.equal(curtain.style.opacity, '0', 'the fail-safe lifts the cover');
  assert.equal(player.calls.plays, 1, 'the fail-safe resumes playback');
  interventions.clear();
});
