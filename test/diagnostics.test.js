import assert from 'node:assert/strict';
import test from 'node:test';
import { describeHeat } from '../src/core/diagnostics.js';
import { createHeatState, leaveShorts, STALE_VIEWING_MS, viewShort } from '../src/core/heat.js';
import { HEAT_CAP, normalizeSettings } from '../src/core/settings.js';

const settings = normalizeSettings(null);
const MINUTE = 60_000;

function viewedState(ids, now = 0) {
  let state = createHeatState(0);
  for (const [index, id] of ids.entries()) state = viewShort(state, id, index * 1000, settings);
  return leaveShorts(state, now);
}

test('a cold state reports zero and the reminder as next threshold', () => {
  const info = describeHeat(createHeatState(0), 0, settings);
  assert.equal(info.heat, 0);
  assert.equal(info.status, 'cold');
  assert.equal(info.minutesToFullCool, 0);
  assert.equal(info.nextThreshold.name, 'reminder');
  assert.equal(info.shortsToNextThreshold, 3);
  assert.equal(info.tier.tier, 0);
});

test('a partially cooled state reports cooling and proportional time to clean', () => {
  const state = viewedState(['a', 'b', 'c', 'd', 'e', 'f']);
  const info = describeHeat(state, 0, settings);
  assert.equal(info.heat, 6);
  assert.equal(info.status, 'cooling');
  assert.equal(info.viewedCount, 6);
  assert.equal(info.nextThreshold.name, 'medium');
  assert.equal(info.shortsToNextThreshold, 2);
  assert.ok(Math.abs(info.minutesToFullCool - (6 / HEAT_CAP) * settings.coolingMinutes) < 1e-9);
});

test('an active viewing state is reported as viewing, not cooling', () => {
  let state = createHeatState(0);
  state = viewShort(state, 'a', 0, settings);
  const info = describeHeat(state, 60_000, settings);
  assert.equal(info.status, 'viewing');
  assert.equal(info.heat, 1);
  assert.equal(info.lastUpdateAgeMinutes, 1);
});

test('a stale viewing state is flagged and cools', () => {
  let state = createHeatState(0);
  state = viewShort(state, 'a', 0, settings);
  const later = STALE_VIEWING_MS + settings.coolingMinutes * MINUTE;
  const info = describeHeat(state, later, settings);
  assert.equal(info.status, 'stale');
  assert.equal(info.heat, 0, 'heat fully cooled after a long abandonment');
});

test('an exact threshold belongs to that tier and points at the next one', () => {
  const state = viewedState(['a', 'b', 'c']);
  const info = describeHeat(state, 0, settings);
  assert.equal(info.heat, 3);
  assert.equal(info.tier.tier, 1);
  assert.equal(info.nextThreshold.name, 'low');
  assert.equal(info.shortsToNextThreshold, 2);
});

test('above the highest threshold there is no next tier', () => {
  const ids = Array.from({ length: 13 }, (_, i) => `v${i}`);
  const info = describeHeat(viewedState(ids), 0, settings);
  assert.equal(info.heat, HEAT_CAP);
  assert.equal(info.nextThreshold, null);
  assert.equal(info.shortsToNextThreshold, 0);
  assert.equal(info.tier.tier, 4);
});

test('a fully cooled viewing period forgets its count', () => {
  const state = viewedState(['a', 'b', 'c']);
  const info = describeHeat(state, settings.coolingMinutes * MINUTE * 2, settings);
  assert.equal(info.heat, 0);
  assert.equal(info.viewedCount, 0);
  assert.equal(info.status, 'cold');
});
