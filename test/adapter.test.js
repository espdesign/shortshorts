import assert from 'node:assert/strict';
import test from 'node:test';
import { createYouTubeAdapter } from '../src/core/youtube-adapter.js';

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
