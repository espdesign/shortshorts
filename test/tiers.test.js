import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeSettings } from '../src/core/settings.js';
import { getTierState, interClipDelaySeconds } from '../src/core/tiers.js';

const settings = normalizeSettings(null);

test('heat maps to tiers in both directions', () => {
  const rising = [
    [0, 0],
    [2.9, 0],
    [3, 1],
    [4.9, 1],
    [5, 2],
    [7.9, 2],
    [8, 3],
    [10.9, 3],
    [11, 4],
    [13, 4],
  ];
  for (const [heat, expected] of rising) {
    assert.equal(getTierState(heat, settings).tier, expected, `heat ${heat}`);
  }
  for (const [heat, expected] of [...rising].reverse()) {
    assert.equal(getTierState(heat, settings).tier, expected, `cooling heat ${heat}`);
  }
});

test('tier flags match the intended interventions', () => {
  assert.equal(getTierState(0, settings).visual, false);
  assert.equal(getTierState(3, settings).reminder, true);
  assert.equal(getTierState(5, settings).delay, true);
  assert.equal(getTierState(5, settings).visual, true);
  assert.equal(getTierState(11, settings).delay, true);
  assert.equal(getTierState(11, settings).tier, 4);
});

test('intensity rises continuously between the friction thresholds', () => {
  assert.equal(getTierState(3, settings).intensity, 0);
  assert.equal(getTierState(11, settings).intensity, 1);
  const middle = getTierState(8, settings).intensity;
  assert.ok(middle > 0 && middle < 1);
});

test('gates are always finite and resolvable', () => {
  assert.equal(interClipDelaySeconds(getTierState(0, settings)), 0);
  const delay = interClipDelaySeconds(getTierState(7, settings));
  assert.ok(delay > 0 && delay <= 8);
  const top = interClipDelaySeconds(getTierState(13, settings));
  assert.ok(top > 0 && top <= 8, 'the top tier is still just a bounded wait');
});

test('delays grow with heat and always stay finite', () => {
  const low = interClipDelaySeconds(getTierState(5.5, settings));
  const medium = interClipDelaySeconds(getTierState(8.5, settings));
  const high = interClipDelaySeconds(getTierState(10.9, settings));
  assert.ok(low < medium && medium < high, 'higher heat means a longer wait');
  assert.ok(high <= 8, 'the wait stays bounded');
});

test('changing thresholds re-evaluates tiers for the same heat', () => {
  const raised = normalizeSettings({ thresholds: { low: 9, medium: 10, high: 12 } });
  assert.equal(getTierState(5, settings).tier, 2);
  assert.equal(getTierState(5, raised).tier, 1);
});
