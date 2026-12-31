import assert from 'node:assert/strict';
import test from 'node:test';
import { conflicts, parseBoard } from '../../src/sudoku/board.ts';
import { presets } from '../../src/sudoku/presets.ts';
import { solve } from '../../src/sudoku/solve.ts';
import type { Strategy } from '../../src/sudoku/solve.ts';

const strategies: readonly Strategy[] = ['backtracking', 'propagation'];

function puzzle(id: string): string {
  const preset = presets.find((item) => item.id === id);
  assert.ok(preset, `missing preset ${id}`);
  return preset.puzzle;
}

test('presets include the required ids with unique ids and names', () => {
  const ids = presets.map((item) => item.id);
  for (const id of ['easy', 'hard', 'anti-brute-force', 'unsolvable']) {
    assert.ok(ids.includes(id), id);
  }
  assert.equal(new Set(ids).size, ids.length);
  for (const item of presets) assert.notEqual(item.name, '');
});

test('every preset puzzle parses to 81 cells', () => {
  for (const item of presets) assert.equal(parseBoard(item.puzzle).length, 81, item.id);
});

test('reference puzzles match the issue', () => {
  assert.equal(
    puzzle('easy'),
    '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79',
  );
  assert.equal(
    puzzle('hard'),
    '8..........36......7..9.2...5...7.......457.....1...3...1....68..85...1..9....4..',
  );
  assert.equal(
    puzzle('anti-brute-force'),
    '..............3.85..1.2.......5.7.....4...1...9.......5......73..2.1........4...9',
  );
});

test('unsolvable preset has no conflicts and no solution', () => {
  const board = parseBoard(puzzle('unsolvable'));
  assert.deepEqual(conflicts(board), []);
  for (const strategy of strategies) assert.equal(solve(strategy, board).status, 'unsolvable');
});
