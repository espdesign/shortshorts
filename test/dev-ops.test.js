import assert from 'node:assert/strict';
import test from 'node:test';
import { createHeatController } from '../src/core/controller.js';
import { createExclusive } from '../src/host/locks.js';
import { DEFAULT_SETTINGS, HEAT_CAP } from '../src/core/settings.js';
import { fakeStore, fakeWebLocks } from './helpers.js';

function setup() {
  const store = fakeStore();
  let now = 0;
  const controller = createHeatController({
    store,
    exclusive: createExclusive({ locks: fakeWebLocks() }),
    now: () => now,
  });
  return { store, controller, setNow: (value) => { now = value; } };
}

test('debug snapshot reflects the stored state and settings', async () => {
  const { store, controller } = setup();
  await controller.viewShort('a');
  await controller.viewShort('b');
  const snapshot = await controller.getDebugSnapshot();
  assert.equal(snapshot.state.value, 2);
  assert.equal(snapshot.diagnostics.heat, 2);
  assert.equal(snapshot.diagnostics.viewedCount, 2);
  assert.equal(snapshot.settings.thresholds.reminder, DEFAULT_SETTINGS.thresholds.reminder);
  assert.equal(store.data.has('heat'), true);
});

test('resetHeat clears the viewing period and the next short counts as new', async () => {
  const { controller } = setup();
  await controller.viewShort('a');
  await controller.viewShort('b');
  await controller.resetHeat();
  let snapshot = await controller.getDebugSnapshot();
  assert.equal(snapshot.diagnostics.heat, 0);
  assert.equal(snapshot.diagnostics.viewedCount, 0);
  assert.deepEqual(snapshot.state.seen, []);
  assert.equal(snapshot.state.viewing, false);

  await controller.viewShort('a');
  snapshot = await controller.getDebugSnapshot();
  assert.equal(snapshot.diagnostics.heat, 1, 'previously seen id counts again after reset');
});

test('setHeat clamps to the heat bounds and starts not-viewing', async () => {
  const { controller } = setup();
  await controller.setHeat(HEAT_CAP + 100);
  let snapshot = await controller.getDebugSnapshot();
  assert.equal(snapshot.diagnostics.heat, HEAT_CAP);
  assert.equal(snapshot.diagnostics.tier.tier, 4);
  assert.equal(snapshot.state.viewing, false);

  await controller.setHeat(-50);
  snapshot = await controller.getDebugSnapshot();
  assert.equal(snapshot.diagnostics.heat, 0);

  await controller.setHeat('not a number');
  snapshot = await controller.getDebugSnapshot();
  assert.equal(snapshot.diagnostics.heat, 0);
});

test('seeded heat cools once time passes', async () => {
  const { controller, setNow } = setup();
  await controller.setHeat(HEAT_CAP);
  setNow(DEFAULT_SETTINGS.coolingMinutes * 60_000);
  const snapshot = await controller.getDebugSnapshot();
  assert.equal(snapshot.diagnostics.heat, 0, 'seeded heat cools naturally over the cooling period');
});

test('resetSettings restores defaults and preserves heat', async () => {
  const { controller } = setup();
  await controller.viewShort('a');
  await controller.viewShort('b');
  await controller.updateSettings({ incrementPerShort: 2, thresholds: { reminder: 1 } });
  await controller.resetSettings();
  const snapshot = await controller.getDebugSnapshot();
  assert.deepEqual(snapshot.settings, DEFAULT_SETTINGS);
  assert.equal(snapshot.diagnostics.heat, 2, 'heat is untouched by a settings reset');
});
