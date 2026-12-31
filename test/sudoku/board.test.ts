import assert from 'node:assert/strict';
import test from 'node:test';
import { candidates, conflicts, formatBoard, parseBoard, peers } from '../../src/sudoku/board.ts';

const EASY = '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79';

test('parseBoard ignores whitespace and accepts . and 0 for empty cells', () => {
  const spaced = `${EASY.slice(0, 40)}\n  ${EASY.slice(40)}\t`;
  const board = parseBoard(spaced);
  assert.equal(board.length, 81);
  assert.deepEqual(board.slice(0, 5), [5, 3, 0, 0, 7]);
  assert.deepEqual(parseBoard(EASY.replaceAll('.', '0')), board);
});

test('parseBoard throws RangeError for a wrong cell count or invalid character', () => {
  assert.throws(() => parseBoard(EASY.slice(1)), RangeError);
  assert.throws(() => parseBoard(`${EASY}1`), RangeError);
  assert.throws(() => parseBoard(`x${EASY.slice(1)}`), RangeError);
  assert.throws(() => parseBoard(`-${EASY.slice(1)}`), RangeError);
});

test('formatBoard round-trips with parseBoard', () => {
  const board = parseBoard(EASY.replaceAll('.', '0'));
  assert.equal(formatBoard(board), EASY);
  assert.deepEqual(parseBoard(formatBoard(board)), board);
});

test('peers returns the 20 other cells in the row, column, and box in order', () => {
  const list = peers(0);
  assert.equal(list.length, 20);
  assert.deepEqual(list, [...list].sort((a, b) => a - b));
  assert.deepEqual(list.slice(0, 10), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.ok(list.includes(18) && list.includes(20) && !list.includes(0));
  assert.equal(peers(80).length, 20);
  assert.ok(peers(40).includes(30) && peers(40).includes(50));
});

test('peers throws RangeError for invalid indexes', () => {
  for (const bad of [-1, 81, 1.5, Number.NaN]) {
    assert.throws(() => peers(bad), RangeError);
  }
});

test('candidates lists legal digits for empty cells and nothing for filled cells', () => {
  const board = parseBoard(EASY);
  assert.deepEqual(candidates(board, 0), []);
  assert.deepEqual(candidates(board, 2), [1, 2, 4]);
  assert.deepEqual(candidates(parseBoard('.'.repeat(81)), 0), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test('conflicts returns each filled cell that shares a digit with a peer', () => {
  assert.deepEqual(conflicts(parseBoard(EASY)), []);
  const cells = ['.'.repeat(81)].map((s) => [...s]);
  const grid = cells[0] as string[];
  grid[3] = '7';
  grid[8] = '7';
  grid[40] = '7';
  assert.deepEqual(conflicts(parseBoard(grid.join(''))), [3, 8]);
});
