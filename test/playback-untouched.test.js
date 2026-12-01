import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// Guards the "playback is never degraded" requirement: friction is temporal and
// choice-based, so the interventions module must never touch audio, playback
// rate, or blur, and must only filter when the opt-in grayscale setting is on.
const source = readFileSync(new URL('../src/core/interventions.js', import.meta.url), 'utf8');

test('interventions never touch audio, playback rate, or blur', () => {
  for (const forbidden of ['.muted', '.volume', 'playbackRate', 'blur(']) {
    assert.equal(source.includes(forbidden), false, `interventions must not use ${forbidden}`);
  }
});

test('visual filtering is gated on the opt-in setting', () => {
  assert.ok(source.includes('status.settings.grayscaleEnabled === true'));
  assert.ok(source.includes('grayscale('), 'optional grayscale remains available');
});

test('an exit action is always offered', () => {
  assert.ok(source.includes('onStop'), 'the gate accepts a stop callback');
  assert.ok(source.includes("'Stop here'"), 'the exit control is present');
});

test('the advance curtain is containment, not sensory degradation', () => {
  assert.ok(source.includes("'shortshorts-curtain'"), 'the black curtain exists');
  assert.ok(source.includes("background = '#000'"), 'the cover is opaque black');
  assert.ok(source.includes("pointerEvents = 'none'"), 'the cover does not block navigation input');
});

test('gates never cover the viewport or block page navigation', () => {
  assert.equal(source.includes('width:100%'), false, 'no full-width blocking layer');
  assert.equal(source.includes('height:100%'), false, 'no full-height blocking layer');
  assert.ok(source.includes('max-width'), 'the gate is a contained card');
});
