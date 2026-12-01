import assert from 'node:assert/strict';
import test from 'node:test';
import { createHeatController } from '../src/core/controller.js';
import { createExclusive } from '../src/host/locks.js';
import { fakeLocalStorage, fakeStore, fakeWebLocks } from './helpers.js';

test('controller reads and writes heat through the store', async () => {
  const store = fakeStore();
  let now = 0;
  const controller = createHeatController({ store, exclusive: createExclusive({ locks: fakeWebLocks() }), now: () => now });
  await controller.viewShort('a');
  assert.ok(store.data.has('heat'), 'heat persisted under the heat key');
  let status = await controller.getStatus();
  assert.equal(status.heat, 1);
  assert.equal(status.viewedCount, 1);

  await controller.leaveShorts();
  now = 75 * 60_000 / 2;
  status = await controller.getStatus();
  assert.ok(status.heat < 1, 'time away cools the stored heat');
  assert.equal(status.viewing, false);
});

test('two concurrent tabs lose no increments with navigator.locks', async () => {
  const store = fakeStore({ delay: 2 });
  store.data.set('settings', { incrementPerShort: 0.25 });
  const locks = fakeWebLocks();
  const tabA = createHeatController({ store, exclusive: createExclusive({ locks }), now: () => 0 });
  const tabB = createHeatController({ store, exclusive: createExclusive({ locks }), now: () => 0 });
  const jobs = [];
  for (let i = 0; i < 20; i += 1) {
    jobs.push((i % 2 === 0 ? tabA : tabB).viewShort(`video-${i}`));
  }
  await Promise.all(jobs);
  const status = await tabA.getStatus();
  // 20 distinct shorts at the minimum increment: nothing may be lost.
  assert.equal(status.viewedCount, 20);
  assert.equal(status.heat, 20 * 0.25);
});

test('two concurrent tabs lose no increments with the storage mutex fallback', async () => {
  const store = fakeStore({ delay: 1 });
  store.data.set('settings', { incrementPerShort: 0.25 });
  const storage = fakeLocalStorage();
  const sleep = () => new Promise((resolve) => setTimeout(resolve, 1));
  const tabA = createHeatController({ store, exclusive: createExclusive({ locks: null, storage, sleep }), now: () => 0 });
  const tabB = createHeatController({ store, exclusive: createExclusive({ locks: null, storage, sleep }), now: () => 0 });
  const jobs = [];
  for (let i = 0; i < 10; i += 1) {
    jobs.push((i % 2 === 0 ? tabA : tabB).viewShort(`video-${i}`));
  }
  await Promise.all(jobs);
  const status = await tabA.getStatus();
  assert.equal(status.viewedCount, 10);
  assert.equal(status.heat, 10 * 0.25);
});

test('changing thresholds preserves heat and re-evaluates the tier', async () => {
  const store = fakeStore();
  const controller = createHeatController({ store, exclusive: createExclusive({ locks: fakeWebLocks() }), now: () => 0 });
  for (let i = 0; i < 5; i += 1) await controller.viewShort(`video-${i}`);
  const before = await controller.getStatus();
  assert.equal(before.heat, 5);
  assert.equal(before.tier.tier, 2);

  await controller.updateSettings({ thresholds: { low: 6 } });
  const after = await controller.getStatus();
  assert.equal(after.heat, before.heat, 'heat is untouched by a settings change');
  assert.equal(after.tier.tier, 1, 'the same heat now maps to a lower tier');
  assert.equal(store.data.get('heat').value, before.heat);
});

test('cross-tab subscription notifies on writes', async () => {
  const store = fakeStore();
  const controller = createHeatController({ store, exclusive: createExclusive({ locks: fakeWebLocks() }), now: () => 0 });
  let notified = 0;
  controller.subscribe(() => { notified += 1; });
  await controller.viewShort('a');
  assert.equal(notified, 1);
});

test('settings and heat survive a simulated restart', async () => {
  const store = fakeStore();
  const exclusive = createExclusive({ locks: fakeWebLocks() });
  const before = createHeatController({ store, exclusive, now: () => 0 });
  await before.updateSettings({ incrementPerShort: 2 });
  await before.viewShort('a');

  // A new controller over the same storage stands in for a browser restart.
  const after = createHeatController({ store, exclusive, now: () => 10 * 60_000 });
  const status = await after.getStatus();
  assert.equal(status.settings.incrementPerShort, 2, 'settings persist');
  assert.equal(status.viewedCount, 1, 'the viewing period persists');
  assert.ok(status.heat > 0 && status.heat < 2, 'heat persists and cools while away');
});
