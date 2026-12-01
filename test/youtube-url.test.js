import assert from 'node:assert/strict';
import test from 'node:test';
import { parseYouTubeUrl } from '../src/core/youtube-url.js';

test('shorts URLs yield a video id', () => {
  assert.deepEqual(parseYouTubeUrl('https://www.youtube.com/shorts/abc123XYZ_-'), {
    kind: 'shorts',
    videoId: 'abc123XYZ_-',
  });
  assert.equal(parseYouTubeUrl('https://www.youtube.com/shorts/abc123/?feature=share').videoId, 'abc123');
  assert.equal(parseYouTubeUrl('https://m.youtube.com/shorts/xyz').kind, 'shorts');
});

test('long-form watch URLs are not shorts', () => {
  assert.deepEqual(parseYouTubeUrl('https://www.youtube.com/watch?v=abc123'), {
    kind: 'longform',
    videoId: 'abc123',
  });
});

test('other YouTube pages count as away', () => {
  for (const url of [
    'https://www.youtube.com/',
    'https://www.youtube.com/feed/subscriptions',
    'https://www.youtube.com/results?search_query=shorts',
    'https://www.youtube.com/shorts/',
  ]) {
    assert.equal(parseYouTubeUrl(url).kind, 'other', url);
  }
});

test('non-YouTube and lookalike hosts are not shorts', () => {
  for (const url of [
    'https://example.com/shorts/abc123',
    'https://www.youtube.com.evil.com/shorts/abc123',
    'https://www.tiktok.com/@user/video/1',
    'not a url',
    '',
  ]) {
    assert.equal(parseYouTubeUrl(url).kind, 'other', url);
  }
});
