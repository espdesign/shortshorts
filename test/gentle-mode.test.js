import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/core/settings.js';
import { GENTLE_DELAY_SECONDS, getTierState, interClipDelaySeconds } from '../src/core/tiers.js';

const standard = normalizeSettings(null);
const gentle = normalizeSettings({ escalationEnabled: false });

test('escalation is on by default and only an explicit false turns it off', () => {
  assert.equal(DEFAULT_SETTINGS.escalationEnabled, true);
  assert.equal(normalizeSettings(null).escalationEnabled, true);
  assert.equal(normalizeSettings({ escalationEnabled: 0 }).escalationEnabled, true);
  assert.equal(normalizeSettings({ escalationEnabled: 'no' }).escalationEnabled, true);
  assert.equal(normalizeSettings({ escalationEnabled: false }).escalationEnabled, false);
});

test('gentle mode is flat across heat', () => {
  const lowHeat = getTierState(5.5, gentle);
  const maxHeat = getTierState(13, gentle);
  assert.equal(lowHeat.tier, maxHeat.tier);
  assert.equal(interClipDelaySeconds(lowHeat), GENTLE_DELAY_SECONDS);
  assert.equal(interClipDelaySeconds(maxHeat), GENTLE_DELAY_SECONDS);
  assert.equal(maxHeat.intensity, 0);
});

test('gentle mode still reminds and never becomes message-only', () => {
  const reminder = getTierState(3, gentle);
  assert.equal(reminder.reminder, true, 'the exit-choice interstitial still arrives');
  assert.equal(interClipDelaySeconds(getTierState(0, gentle)), 0, 'early clips stay clean');
  const delay = interClipDelaySeconds(getTierState(13, gentle));
  assert.ok(delay > 0, 'there is always a real wait, never just a message');
});

test('escalation on keeps the escalating delays', () => {
  assert.ok(interClipDelaySeconds(getTierState(13, standard)) > GENTLE_DELAY_SECONDS);
  assert.equal(getTierState(13, standard).tier, 4);
});
