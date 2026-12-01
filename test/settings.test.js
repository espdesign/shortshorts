import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_SETTINGS, HEAT_CAP, normalizeSettings } from '../src/core/settings.js';

test('defaults remind after 3-5 shorts and cool over at least an hour', () => {
  const settings = normalizeSettings(null);
  assert.equal(settings.thresholds.reminder, DEFAULT_SETTINGS.thresholds.reminder);
  assert.ok(settings.thresholds.reminder >= 3 && settings.thresholds.reminder <= 5);
  assert.ok(settings.coolingMinutes >= 60);
});

test('out-of-range values are clamped on read', () => {
  const settings = normalizeSettings({
    incrementPerShort: 0,
    coolingMinutes: 0,
    thresholds: { reminder: -10, low: 0, medium: 0, high: 1e9 },
  });
  assert.equal(settings.incrementPerShort, 0.25);
  assert.equal(settings.coolingMinutes, 30);
  assert.ok(settings.thresholds.reminder >= 1);
  assert.ok(settings.thresholds.high <= HEAT_CAP - 1);
  assert.ok(
    settings.thresholds.reminder < settings.thresholds.low &&
      settings.thresholds.low < settings.thresholds.medium &&
      settings.thresholds.medium < settings.thresholds.high,
  );
});

test('garbage values fall back to defaults instead of NaN', () => {
  for (const raw of [undefined, null, 'x', 42, [], { incrementPerShort: 'lots', coolingMinutes: NaN }]) {
    const settings = normalizeSettings(raw);
    assert.ok(Number.isFinite(settings.incrementPerShort) && settings.incrementPerShort > 0);
    assert.ok(Number.isFinite(settings.coolingMinutes) && settings.coolingMinutes >= 30);
    assert.ok(Number.isFinite(settings.thresholds.high));
  }
});

test('desaturation is opt-in and off by default', () => {
  assert.equal(normalizeSettings(null).grayscaleEnabled, false);
  assert.equal(normalizeSettings({ grayscaleEnabled: 'yes' }).grayscaleEnabled, false);
  assert.equal(normalizeSettings({ grayscaleEnabled: 1 }).grayscaleEnabled, false);
  assert.equal(normalizeSettings({ grayscaleEnabled: true }).grayscaleEnabled, true);
});

test('no stored value can disable tracking or zero out friction', () => {
  const attempts = [
    { incrementPerShort: 0 },
    { incrementPerShort: -1 },
    { coolingMinutes: 0.0001 },
    { thresholds: { reminder: Infinity, low: Infinity, medium: Infinity, high: Infinity } },
    { thresholds: { reminder: 1e12, low: 1e12, medium: 1e12, high: 1e12 } },
  ];
  for (const raw of attempts) {
    const settings = normalizeSettings(raw);
    assert.ok(settings.incrementPerShort > 0, 'increment stays positive');
    assert.ok(settings.coolingMinutes >= 30, 'cooling cannot be instant');
    assert.ok(settings.thresholds.reminder <= 9, 'reminder always reachable');
    assert.ok(settings.thresholds.high <= HEAT_CAP - 1, 'top tier always reachable');
  }
});
