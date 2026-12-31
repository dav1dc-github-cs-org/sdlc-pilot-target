import assert from 'node:assert/strict';
import test from 'node:test';
import { conflicts, formatBoard, parseBoard } from '../../src/sudoku/board.ts';
import type { Board } from '../../src/sudoku/board.ts';
import { countSolutions, solve } from '../../src/sudoku/solve.ts';
import type { Step, Strategy } from '../../src/sudoku/solve.ts';

const EASY = '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79';
const EASY_SOLUTION =
  '534678912672195348198342567859761423426853791713924856961537284287419635345286179';
const ANTI = '..............3.85..1.2.......5.7.....4...1...9.......5......73..2.1........4...9';
const ANTI_SOLUTION =
  '987654321246173985351928746128537694634892157795461832519286473472319568863745219';
const HARD = '8..........36......7..9.2...5...7.......457.....1...3...1....68..85...1..9....4..';
const HARD_SOLUTION =
  '812753649943682175675491283154237896369845721287169534521974368438526917796318452';
// Row 0 misses only a 9, but a 9 sits in the cell's column.
const UNSOLVABLE = `12345678.${'.'.repeat(8)}9${'.'.repeat(63)}`;
// Every empty cell has candidates, but no cell in row 0 can take a 5.
const HIDDEN_DEAD_END = Array.from({ length: 81 }, (_, index) =>
  [1, 2, 3, 4, 0, 6, 7, 0, 0][index] ?? ([15, 31].includes(index) ? 5 : 0),
).join('').replaceAll('0', '.');

const strategies: readonly Strategy[] = ['backtracking', 'propagation'];

function replay(board: Board, steps: readonly Step[]): Board {
  const cells = [...board];
  for (const step of steps) {
    cells[step.index] = step.kind === 'undo' ? 0 : step.digit;
  }
  return cells;
}

for (const strategy of strategies) {
  test(`${strategy} solves the easy puzzle and replays to the solution`, () => {
    const board = parseBoard(EASY);
    const result = solve(strategy, board);
    assert.equal(result.status, 'solved');
    assert.equal(formatBoard(result.solution as Board), EASY_SOLUTION);
    assert.deepEqual(replay(board, result.steps), result.solution);
    assert.equal(formatBoard(board), EASY);
  });

  test(`${strategy} solves the hard puzzle with the same solution`, () => {
    const board = parseBoard(HARD);
    const result = solve(strategy, board);
    assert.equal(result.status, 'solved');
    assert.equal(formatBoard(result.solution as Board), HARD_SOLUTION);
    assert.deepEqual(replay(board, result.steps), result.solution);
  });

  test(`${strategy} reports invalid boards without steps`, () => {
    const board = parseBoard(`11${'.'.repeat(79)}`);
    assert.deepEqual(conflicts(board), [0, 1]);
    const result = solve(strategy, board);
    assert.equal(result.status, 'invalid');
    assert.equal(result.solution, null);
    assert.deepEqual(result.steps, []);
  });

  test(`${strategy} reports unsolvable boards`, () => {
    const board = parseBoard(UNSOLVABLE);
    assert.deepEqual(conflicts(board), []);
    const result = solve(strategy, board);
    assert.equal(result.status, 'unsolvable');
    assert.equal(result.solution, null);
  });

  test(`${strategy} rejects a maxSteps that is not a positive integer`, () => {
    const board = parseBoard(EASY);
    for (const maxSteps of [0, -1, 1.5, Number.NaN]) {
      assert.throws(() => solve(strategy, board, { maxSteps }), RangeError);
    }
  });

  test(`${strategy} stops at maxSteps counting placements`, () => {
    const result = solve(strategy, parseBoard(HARD), { maxSteps: 5 });
    assert.equal(result.status, 'limit');
    assert.equal(result.solution, null);
    assert.equal(result.stats.guesses + result.stats.forced, 5);
  });
}

test('backtracking fills cells in order with guess and undo steps only', () => {
  const result = solve('backtracking', parseBoard(EASY));
  assert.equal(result.stats.forced, 0);
  assert.deepEqual(result.steps[0], { index: 2, digit: 1, kind: 'guess' });
  assert.ok(result.steps.every((step) => step.kind !== 'force'));
  assert.ok(result.stats.backtracks > 0);
  assert.equal(result.stats.guesses - result.stats.backtracks, 51);
});

test('backtracking stops at the default limit on the anti-brute-force puzzle', () => {
  const result = solve('backtracking', parseBoard(ANTI));
  assert.equal(result.status, 'limit');
  assert.equal(result.solution, null);
  assert.equal(result.stats.guesses, 200_000);
});

test('propagation solves the easy puzzle with forced placements only', () => {
  const result = solve('propagation', parseBoard(EASY));
  assert.equal(result.stats.guesses, 0);
  assert.equal(result.stats.backtracks, 0);
  assert.equal(result.stats.forced, 51);
});

test('propagation solves the anti-brute-force puzzle without guessing', () => {
  const board = parseBoard(ANTI);
  const result = solve('propagation', board);
  assert.equal(result.status, 'solved');
  assert.equal(result.stats.guesses, 0);
  assert.equal(formatBoard(result.solution as Board), ANTI_SOLUTION);
  assert.deepEqual(replay(board, result.steps), result.solution);
});

test('propagation guesses and undoes forced placements on the hard puzzle', () => {
  const result = solve('propagation', parseBoard(HARD));
  assert.ok(result.stats.guesses >= 1);
  assert.ok(result.stats.backtracks >= 1);
  assert.ok(result.steps.some((step) => step.kind === 'undo'));
});

test('propagation limit can stop on a retried guess', () => {
  const result = solve('propagation', parseBoard(HARD), { maxSteps: 21 });
  assert.equal(result.status, 'limit');
  assert.equal(result.steps.at(-1)?.kind, 'undo');
});

test('propagation limit can stop on a forced placement', () => {
  const result = solve('propagation', parseBoard(EASY), { maxSteps: 3 });
  assert.equal(result.status, 'limit');
  assert.equal(result.stats.forced, 3);
});

test('propagation detects a digit with no place left', () => {
  const board = parseBoard(HIDDEN_DEAD_END);
  assert.deepEqual(conflicts(board), []);
  for (const strategy of strategies) {
    assert.equal(solve(strategy, board).status, 'unsolvable');
  }
});

test('countSolutions counts up to the limit', () => {
  assert.equal(countSolutions(parseBoard('.'.repeat(81))), 2);
  assert.equal(countSolutions(parseBoard('.'.repeat(81)), 5), 5);
  assert.equal(countSolutions(parseBoard(HARD)), 1);
  assert.equal(countSolutions(parseBoard(UNSOLVABLE)), 0);
  assert.equal(countSolutions(parseBoard(`11${'.'.repeat(79)}`)), 0);
});
