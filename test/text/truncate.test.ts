import assert from 'node:assert/strict';
import test from 'node:test';
import { truncate } from '../../src/text/truncate.ts';

test('truncate returns input unchanged when it fits', () => {
  assert.equal(truncate('hello world', 11), 'hello world');
  assert.equal(truncate('hi', 50), 'hi');
});

test('truncate counts code points, not UTF-16 code units', () => {
  assert.equal(truncate('😀😀😀😀', 4), '😀😀😀😀');
  assert.equal(truncate('😀😀😀😀😀', 5), '😀😀😀😀😀');
});

test('truncate cuts at the last whitespace boundary and appends the default ellipsis', () => {
  assert.equal(truncate('hello brave new world', 15), 'hello brave...');
});

test('truncate removes trailing whitespace before the ellipsis', () => {
  assert.equal(truncate('hello    brave new world', 14), 'hello...');
});

test('truncate respects maxLength including a custom ellipsis', () => {
  const result = truncate('one two three four', 10, { ellipsis: '~' });
  assert.equal(result, 'one two~');
  assert.ok(Array.from(result).length <= 10);
  assert.equal(truncate('one two three four', 10, { ellipsis: '…' }), 'one two…');
});

test('truncate hard-cuts the first word when no boundary fits', () => {
  assert.equal(truncate('abcdefghij klm', 6), 'abc...');
  assert.equal(truncate('abcdefghij', 6, { ellipsis: '…' }), 'abcde…');
});

test('truncate hard-cut at an astral character never splits a surrogate pair', () => {
  const result = truncate('😀😀😀😀😀😀', 5, { ellipsis: '…' });
  assert.equal(result, '😀😀😀😀…');
  assert.equal(Array.from(result).length, 5);
  assert.equal(truncate('a😀😀😀😀', 4, { ellipsis: '…' }), 'a😀😀…');
});

test('truncate hard-cuts when the fitting prefix is only whitespace', () => {
  assert.equal(truncate('  abcdefgh', 5, { ellipsis: '…' }), '  ab…');
});

test('truncate allows an empty ellipsis and maxLength equal to the ellipsis length', () => {
  assert.equal(truncate('hello world', 5, { ellipsis: '' }), 'hello');
  assert.equal(truncate('hello world', 3), '...');
});

test('truncate throws RangeError for invalid maxLength', () => {
  for (const bad of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => truncate('hello', bad, { ellipsis: '' }), RangeError);
  }
  assert.throws(() => truncate('hello', 2), RangeError);
  assert.throws(() => truncate('hi', 2, { ellipsis: '...' }), RangeError);
  assert.equal(truncate('hello world', 1, { ellipsis: '😀' }), '😀');
});

test('truncate accepts a whitespace boundary that lands exactly at the budget', () => {
  assert.equal(truncate('hello world foo', 8), 'hello...');
  assert.equal(truncate('hello world foo', 7), 'hell...');
});
