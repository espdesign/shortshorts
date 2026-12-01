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
    addEventListener() {},
    closest() { return null; },
  };
}

function fakeDocument() {
  return {
    body: fakeElement(),
    createElement: () => fakeElement(),
    listeners: new Map(),
    addEventListener(type, callback, options) { this.listeners.set(type, { callback, options }); },
    removeEventListener(type) { this.listeners.delete(type); },
  };
}

function fakePlayer(doc) {
  return {
    container: fakeElement(),
    feed: fakeElement(),
    video: { ownerDocument: doc, pause() {}, play: () => ({ catch() {} }) },
  };
}

const settings = normalizeSettings(null);
const status = { viewedCount: 6, settings, tier: getTierState(6, settings) };
const feedTarget = { closest: () => null };
const sidebarTarget = { closest: (selector) => (selector === 'ytd-guide' ? {} : null) };
const gateTarget = { closest: (selector) => (selector === '#shortshorts-gate' ? {} : null) };

function event(type, target, key) {
  return {
    type,
    target,
    key,
    preventDefault() { this.prevented = true; },
    stopImmediatePropagation() { this.stopped = true; },
  };
}

test('a gate holds feed gestures but lets the sidebar and its own controls through', () => {
  const doc = fakeDocument();
  const interventions = createInterventions();
  interventions.apply({ player: fakePlayer(doc), status, isNewShort: true });

  assert.ok(doc.listeners.has('wheel'), 'wheel is captured while the gate is open');
  assert.ok(doc.listeners.has('touchmove'), 'touch is captured');
  assert.ok(doc.listeners.has('keydown'), 'navigation keys are captured');

  const scroll = event('wheel', feedTarget);
  doc.listeners.get('wheel').callback(scroll);
  assert.equal(scroll.prevented, true, 'feed scrolling is blocked');
  assert.equal(scroll.stopped, true);

  const sidebar = event('wheel', sidebarTarget);
  doc.listeners.get('wheel').callback(sidebar);
  assert.equal(sidebar.prevented, undefined, 'sidebar scrolling still works');

  const arrow = event('keydown', feedTarget, 'ArrowDown');
  doc.listeners.get('keydown').callback(arrow);
  assert.equal(arrow.prevented, true, 'arrow keys cannot advance the feed');

  const otherKey = event('keydown', feedTarget, 'k');
  doc.listeners.get('keydown').callback(otherKey);
  assert.equal(otherKey.prevented, undefined, 'unrelated keys are left alone');

  const gateClick = event('wheel', gateTarget);
  doc.listeners.get('wheel').callback(gateClick);
  assert.equal(gateClick.prevented, undefined, 'the gate itself stays interactive');

  interventions.clear();
  assert.equal(doc.listeners.size, 0, 'all capture listeners are removed on clear');
});

test('the next short is hidden and paused during a gate, then restored', () => {
  const doc = fakeDocument();
  const player = fakePlayer(doc);
  player.feed.style.visibility = 'visible';
  let pauses = 0;
  player.video.pause = () => { pauses += 1; };
  const interventions = createInterventions();
  interventions.apply({ player, status, isNewShort: true });
  assert.equal(player.feed.style.visibility, 'hidden', 'video, title, and metadata are hidden');
  assert.notEqual(player.container.style.visibility, 'hidden', 'the player element itself is untouched');
  assert.equal(pauses, 1, 'playback is paused');
  interventions.clear();
  assert.equal(player.feed.style.visibility, 'visible', 'visibility is restored');
});

test('player pointer events are disabled during a gate and restored after', () => {
  const doc = fakeDocument();
  const player = fakePlayer(doc);
  player.feed.style.pointerEvents = 'auto';
  const interventions = createInterventions();
  interventions.apply({ player, status, isNewShort: true });
  assert.equal(player.feed.style.pointerEvents, 'none');
  interventions.clear();
  assert.equal(player.feed.style.pointerEvents, 'auto');
});
