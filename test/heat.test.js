import assert from 'node:assert/strict';
import test from 'node:test';
import {
  coolState,
  createHeatState,
  leaveShorts,
  normalizeHeatState,
  readHeat,
  STALE_VIEWING_MS,
  viewShort,
} from '../src/core/heat.js';
import { HEAT_CAP, normalizeSettings } from '../src/core/settings.js';

const settings = normalizeSettings(null);
const MINUTE = 60_000;

test('partial cooling reduces heat proportionally', () => {
  const state = { ...createHeatState(0), value: 10, updatedAt: 0, viewing: false };
  const half = (settings.coolingMinutes * MINUTE) / 2;
  assert.equal(readHeat(state, half, settings), 10 - HEAT_CAP / 2);
});

test('full cooling reaches zero after the cooling period', () => {
  const state = { ...createHeatState(0), value: 10, updatedAt: 0, viewing: false };
  assert.equal(readHeat(state, settings.coolingMinutes * MINUTE, settings), 0);
});

test('heat never exceeds the cap during an extended binge', () => {
  let state = createHeatState(0);
  for (let i = 0; i < 40; i += 1) {
    state = viewShort(state, `video-${i}`, i * 1000, settings);
  }
  assert.equal(state.value, HEAT_CAP);
});

test('heat never goes below zero during an extended absence', () => {
  const state = { ...createHeatState(0), value: 4, updatedAt: 0, viewing: false };
  assert.equal(readHeat(state, settings.coolingMinutes * MINUTE * 10, settings), 0);
});

test('a new video id raises heat, a replay does not', () => {
  let state = createHeatState(0);
  state = viewShort(state, 'a', 0, settings);
  assert.equal(state.value, 1);
  assert.equal(state.viewedCount, 1);
  state = viewShort(state, 'a', 1000, settings);
  assert.equal(state.value, 1);
  assert.equal(state.viewedCount, 1);
  state = viewShort(state, 'b', 2000, settings);
  assert.equal(state.value, 2);
  assert.equal(state.viewedCount, 2);
});

test('a long continuous binge with heartbeats never cools itself', () => {
  let state = createHeatState(0);
  state = viewShort(state, 'a', 0, settings);
  state = viewShort(state, 'b', 1000, settings);
  const heat = state.value;
  for (let minutes = 1; minutes <= 180; minutes += 1) {
    state = viewShort(state, 'b', minutes * MINUTE, settings);
    assert.equal(state.value, heat);
    assert.equal(readHeat(state, minutes * MINUTE + 1000, settings), heat);
  }
});

test('an abandoned viewing state starts cooling once stale', () => {
  const state = { ...createHeatState(0), value: 10, updatedAt: 0, viewing: true };
  assert.equal(readHeat(state, STALE_VIEWING_MS, settings), 10);
  const halfCool = STALE_VIEWING_MS + (settings.coolingMinutes * MINUTE) / 2;
  assert.equal(readHeat(state, halfCool, settings), 10 - HEAT_CAP / 2);
});

test('serialization round-trips and applies cooling across a restart', () => {
  let state = createHeatState(0);
  state = viewShort(state, 'a', 0, settings);
  state = viewShort(state, 'b', 1000, settings);
  state = leaveShorts(state, 2000);
  const persisted = JSON.stringify(state);
  const restored = normalizeHeatState(JSON.parse(persisted), 2000);
  assert.equal(restored.value, 2, 'persisted heat survives the restart');
  const oneUnit = (settings.coolingMinutes * MINUTE) / HEAT_CAP;
  assert.ok(Math.abs(readHeat(restored, 2000 + oneUnit, settings) - 1) < 1e-9);
  const fullyCooled = coolState(restored, 2000 + settings.coolingMinutes * MINUTE * 2, settings);
  assert.equal(fullyCooled.value, 0);
  assert.equal(fullyCooled.viewedCount, 0);
  assert.deepEqual(fullyCooled.seen, []);
});

test('malformed persisted state falls back to safe values', () => {
  const restored = normalizeHeatState({ value: 'lots', updatedAt: 'yesterday', seen: 'nope' }, 123);
  assert.equal(restored.value, 0);
  assert.equal(restored.updatedAt, 123);
  assert.deepEqual(restored.seen, []);
  assert.equal(normalizeHeatState(null, 5).value, 0);
});
