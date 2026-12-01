import assert from 'node:assert/strict';
import test from 'node:test';
import { createYouTubeAdapter, navigateHome } from '../src/core/youtube-adapter.js';

function fakeEnvironment({ withPlayer = true } = {}) {
  const player = withPlayer
    ? { container: { style: {} }, video: { style: {} } }
    : null;
  const doc = {
    documentElement: {},
    querySelector(selector) {
      if (!player) return null;
      if (selector === '#shorts-player') return { querySelector: (inner) => (inner === 'video' ? player.video : null) };
      return null;
    },
  };
  const listeners = new Map();
  const win = {
    location: { href: 'https://www.youtube.com/' },
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
    addEventListener: (name, callback) => listeners.set(name, callback),
    removeEventListener: (name) => listeners.delete(name),
  };
  return {
    doc,
    win,
    fire(name) {
      listeners.get(name)?.();
    },
    navigate(url) {
      win.location.href = url;
      listeners.get('yt-navigate-finish')?.();
    },
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 220));

test('advancing between shorts reports each new id exactly once', async () => {
  const env = fakeEnvironment();
  const updates = [];
  const adapter = createYouTubeAdapter({ ...env, onUpdate: (update) => updates.push(update) });
  adapter.start();
  env.navigate('https://www.youtube.com/shorts/aaa');
  await settle();
  env.navigate('https://www.youtube.com/shorts/bbb');
  await settle();
  env.navigate('https://www.youtube.com/shorts/bbb');
  await settle();

  const shortsUpdates = updates.filter((update) => update.kind === 'shorts');
  assert.deepEqual(shortsUpdates.map((update) => update.videoId), ['aaa', 'bbb', 'bbb']);
  assert.deepEqual(shortsUpdates.map((update) => update.isNewShort), [true, true, false]);
  assert.ok(shortsUpdates.every((update) => update.player), 'player found on shorts');
  adapter.stop();
});

test('an advance is reported synchronously, once, before the debounced update', async () => {
  const env = fakeEnvironment();
  const events = [];
  const adapter = createYouTubeAdapter({
    ...env,
    onUpdate: () => events.push('update'),
    onAdvance: () => events.push('advance'),
  });
  adapter.start();
  env.navigate('https://www.youtube.com/shorts/aaa');
  await settle();
  events.length = 0;

  env.win.location.href = 'https://www.youtube.com/shorts/bbb';
  env.fire('yt-navigate-start');
  assert.equal(events[0], 'advance', 'the advance is reported on the earliest signal');
  assert.equal(events.filter((event) => event === 'advance').length, 1, 'reports once per advance');

  env.fire('yt-navigate-start');
  assert.equal(events.filter((event) => event === 'advance').length, 1, 'repeat signals are deduplicated');

  await settle();
  assert.deepEqual(events, ['advance', 'update'], 'the debounced update follows');
  adapter.stop();
});

test('leaving shorts for long-form reports the departure', async () => {
  const env = fakeEnvironment();
  const updates = [];
  const adapter = createYouTubeAdapter({ ...env, onUpdate: (update) => updates.push(update) });
  adapter.start();
  env.navigate('https://www.youtube.com/shorts/aaa');
  await settle();
  env.navigate('https://www.youtube.com/watch?v=zzz');
  await settle();
  const last = updates.at(-1);
  assert.equal(last.kind, 'longform');
  assert.equal(last.leftShorts, true);
  assert.equal(last.player, null);
  adapter.stop();
});

function fakeExit({ href = 'https://www.youtube.com/shorts/aaa', withLink = true } = {}) {
  const calls = { clicks: 0, assigned: [] };
  const win = {
    location: {
      href,
      assign(url) {
        calls.assigned.push(url);
        win.location.href = url;
      },
    },
  };
  const link = withLink
    ? {
        click() {
          calls.clicks += 1;
          win.location.href = 'https://www.youtube.com/';
        },
      }
    : null;
  const doc = { querySelector: () => link };
  return { win, doc, calls, link };
}

// Verification is scheduled, so the tests run it immediately instead of waiting.
const immediately = (fn) => fn();

test('stop exits through the app router when the home link navigates', () => {
  const { win, doc, calls } = fakeExit();
  navigateHome({ win, doc, schedule: immediately, verifyMs: 0 });
  assert.equal(calls.clicks, 1, 'the real home link is activated');
  assert.deepEqual(calls.assigned, [], 'no reload when the route took');
});

test('stop falls back to a real navigation when the router ignores the click', () => {
  const { win, doc, calls } = fakeExit();
  doc.querySelector = () => ({ click: () => { calls.clicks += 1; } });
  navigateHome({ win, doc, schedule: immediately, verifyMs: 0 });
  assert.equal(calls.clicks, 1);
  assert.deepEqual(calls.assigned, ['https://www.youtube.com/'], 'the exit is never left stuck');
});

test('stop treats /shorts without an id as still on shorts', () => {
  const { win, doc, calls } = fakeExit();
  doc.querySelector = () => ({ click: () => { win.location.href = 'https://www.youtube.com/shorts'; } });
  navigateHome({ win, doc, schedule: immediately, verifyMs: 0 });
  assert.deepEqual(calls.assigned, ['https://www.youtube.com/']);
});

test('stop navigates directly when no home link is present', () => {
  const { win, doc, calls } = fakeExit({ withLink: false });
  navigateHome({ win, doc, schedule: immediately, verifyMs: 0 });
  assert.equal(calls.clicks, 0);
  assert.deepEqual(calls.assigned, ['https://www.youtube.com/']);
});

test('a missing player still reports the short so heat can count it', async () => {
  const env = fakeEnvironment({ withPlayer: false });
  const updates = [];
  const adapter = createYouTubeAdapter({ ...env, onUpdate: (update) => updates.push(update) });
  adapter.start();
  env.navigate('https://www.youtube.com/shorts/aaa');
  await settle();
  const last = updates.at(-1);
  assert.equal(last.kind, 'shorts');
  assert.equal(last.isNewShort, true);
  assert.equal(last.player, null, 'fail-safe: no player, but the id is still reported');
  adapter.stop();
});
