import assert from 'node:assert/strict';
import test from 'node:test';
import { createHost } from '../src/host/host.js';
import { fakeStore } from './helpers.js';

function fakeElement() {
  return {
    style: {},
    children: [],
    appendChild(child) { this.children.push(child); return child; },
    remove() {},
    addEventListener() {},
  };
}

function fakeEnvironment(href = 'https://www.youtube.com/shorts/aaa') {
  const store = fakeStore();
  const calls = { applied: [], cleared: 0, begun: [] };
  const interventions = {
    apply(input) { calls.applied.push(input); },
    clear() { calls.cleared += 1; },
    beginAdvance(player) { calls.begun.push(player); },
  };
  const win = {
    location: { href, assign(url) { win.location.href = url; } },
    addEventListener() {},
    removeEventListener() {},
    setInterval() { return 1; },
    clearInterval() {},
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
  };
  const doc = {
    documentElement: {},
    body: null,
    createElement: () => fakeElement(),
    querySelector: () => null,
    addEventListener() {},
  };
  const host = createHost({
    win,
    doc,
    store,
    exclusive: (task) => task(),
    now: () => 0,
    interventions,
    gm: {},
  });
  return { host, store, calls, win, doc };
}

test('a missing player clears interventions but still counts the short', async () => {
  const { host, calls } = fakeEnvironment();
  await host.handleUpdate({ kind: 'shorts', videoId: 'aaa', isNewShort: true, player: null });
  const status = await host.controller.getStatus();
  assert.equal(status.heat, 1, 'URL-based heat still counts');
  assert.equal(status.viewedCount, 1);
  assert.ok(calls.cleared >= 1, 'interventions are removed');
  assert.equal(calls.applied.length, 0, 'nothing is rendered without a player');
});

test('a detected player receives the current status', async () => {
  const { host, calls } = fakeEnvironment();
  const player = { container: {}, feed: {}, video: {} };
  await host.handleUpdate({ kind: 'shorts', videoId: 'aaa', isNewShort: true, player });
  assert.equal(calls.applied.length, 1);
  assert.equal(calls.applied[0].player, player);
  assert.equal(calls.applied[0].status.viewedCount, 1);
});

test('leaving Shorts clears the gate and starts cooling', async () => {
  const { host, calls } = fakeEnvironment();
  const player = { container: {}, feed: {}, video: {} };
  await host.handleUpdate({ kind: 'shorts', videoId: 'aaa', isNewShort: true, player });
  await host.handleUpdate({ kind: 'longform', videoId: 'zzz', isNewShort: false, leftShorts: true, player: null });
  assert.ok(calls.cleared >= 1, 'the gate is removed on departure');
  const status = await host.controller.getStatus();
  assert.equal(status.viewing, false, 'cooling is not blocked by an active session');
  assert.equal(status.heat, 1, 'the watched short is still counted');
});

test('an advance that will not gate leaves the feed visible', async () => {
  const { host, calls } = fakeEnvironment();
  const player = { container: {}, feed: {}, video: {} };
  await host.controller.setHeat(0);
  await host.handleUpdate({ kind: 'shorts', videoId: 'aaa', isNewShort: true, player });
  host.advanceStarted({ player });
  assert.equal(calls.begun.length, 0, 'no cover below the reminder threshold');
});

test('an advance that crosses into the reminder raises the cover', async () => {
  const { host, calls } = fakeEnvironment();
  const player = { container: {}, feed: {}, video: {} };
  await host.controller.setHeat(1);
  await host.handleUpdate({ kind: 'shorts', videoId: 'aaa', isNewShort: true, player });
  host.advanceStarted({ player });
  assert.equal(calls.begun.length, 1, 'the crossing clip is covered before it appears');
});

test('an advance that crosses into the first delay tier raises the cover', async () => {
  const { host, calls } = fakeEnvironment();
  const player = { container: {}, feed: {}, video: {} };
  await host.controller.setHeat(3);
  await host.handleUpdate({ kind: 'shorts', videoId: 'aaa', isNewShort: true, player });
  host.advanceStarted({ player });
  assert.equal(calls.begun.length, 1, 'the delay tier starts covered');
});

test('an advance within the reminder tier does not re-cover', async () => {
  const { host, calls } = fakeEnvironment();
  const player = { container: {}, feed: {}, video: {} };
  await host.controller.setHeat(2);
  await host.handleUpdate({ kind: 'shorts', videoId: 'aaa', isNewShort: true, player });
  host.advanceStarted({ player });
  assert.equal(calls.begun.length, 0, 'the one-time reminder does not repeat every advance');
});

test('an advance at a delay tier raises the cover', async () => {
  const { host, calls } = fakeEnvironment();
  const player = { container: {}, feed: {}, video: {} };
  await host.controller.setHeat(6);
  await host.handleUpdate({ kind: 'shorts', videoId: 'aaa', isNewShort: true, player });
  host.advanceStarted({ player });
  assert.equal(calls.begun.length, 1, 'delay tiers cover every advance');
});
