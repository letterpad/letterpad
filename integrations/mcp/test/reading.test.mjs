import test from 'node:test';
import assert from 'node:assert/strict';
import { readingStats, formatReadingTime } from '../../../packages/sdk/reading-time.mjs';

test('reading time comes from saved content, not an omitted editor word count', () => {
  const stats = readingStats('<h2>Title</h2><p>' + 'word '.repeat(600) + '</p>');
  assert.equal(stats.words, 601);
  assert.equal(stats.reading_time, '4 mins');
});
test('markup, scripts and nonbreaking-space entities do not inflate words', () => {
  assert.equal(readingStats('<p>one&nbsp;two&#160;three</p><script>fake words</script><style>more fake</style>').words, 3);
  assert.equal(readingStats('<p></p>').reading_time, '1 min');
});
test('legacy numeric, missing and malformed reading times are safe and have units', () => {
  for (const value of [undefined, null, '', '0', 0, 'NaN', '-3', 'nonsense']) {
    assert.equal(formatReadingTime(value), '1 min read');
  }
  assert.equal(formatReadingTime('3'), '3 mins read');
  assert.equal(formatReadingTime('2 mins read'), '2 mins read');
  assert.equal(formatReadingTime('1 mins'), '1 min read');
});
