import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createGrid,
  moveCost,
  neighbours,
  parseGrid,
  withTerrain,
} from '../../src/pathfinding/grid.ts';

test('createGrid returns an all-open row-major grid', () => {
  const grid = createGrid(2, 3);
  assert.equal(grid.rows, 2);
  assert.equal(grid.cols, 3);
  assert.deepEqual(grid.terrain, new Array(6).fill('open'));
  assert.equal(createGrid(60, 60).terrain.length, 3600);
});

test('createGrid rejects invalid sizes', () => {
  for (const [rows, cols] of [
    [1, 5],
    [5, 1],
    [61, 5],
    [5, 61],
    [2.5, 5],
    [5, 2.5],
    [Number.NaN, 5],
  ] as const) {
    assert.throws(() => createGrid(rows, cols), RangeError);
  }
});

test('withTerrain returns a new grid and leaves the input unchanged', () => {
  const grid = createGrid(2, 2);
  const next = withTerrain(grid, { row: 1, col: 0 }, 'mud');
  assert.notEqual(next, grid);
  assert.deepEqual(next.terrain, ['open', 'open', 'mud', 'open']);
  assert.deepEqual(grid.terrain, ['open', 'open', 'open', 'open']);
});

test('withTerrain rejects out-of-bounds cells', () => {
  const grid = createGrid(2, 3);
  for (const cell of [
    { row: -1, col: 0 },
    { row: 2, col: 0 },
    { row: 0, col: -1 },
    { row: 0, col: 3 },
    { row: 0.5, col: 0 },
    { row: 0, col: 0.5 },
  ]) {
    assert.throws(() => withTerrain(grid, cell, 'wall'), RangeError);
  }
});

test('move costs are 1 for open, 5 for mud and impossible for walls', () => {
  assert.equal(moveCost('open'), 1);
  assert.equal(moveCost('mud'), 5);
  assert.equal(moveCost('wall'), null);
});

test('neighbours are ordered up, right, down, left with costs', () => {
  const { grid } = parseGrid(['.~.', '.S#', '.G.']);
  assert.deepEqual(neighbours(grid, { row: 1, col: 1 }), [
    { cell: { row: 0, col: 1 }, cost: 5 },
    { cell: { row: 2, col: 1 }, cost: 1 },
    { cell: { row: 1, col: 0 }, cost: 1 },
  ]);
});

test('neighbours omit out-of-bounds cells', () => {
  const grid = createGrid(2, 2);
  assert.deepEqual(neighbours(grid, { row: 0, col: 0 }), [
    { cell: { row: 0, col: 1 }, cost: 1 },
    { cell: { row: 1, col: 0 }, cost: 1 },
  ]);
});

test('parseGrid reads terrain, start and goal', () => {
  const { grid, start, goal } = parseGrid(['S~G', '.#.']);
  assert.equal(grid.rows, 2);
  assert.equal(grid.cols, 3);
  assert.deepEqual(grid.terrain, ['open', 'mud', 'open', 'open', 'wall', 'open']);
  assert.deepEqual(start, { row: 0, col: 0 });
  assert.deepEqual(goal, { row: 0, col: 2 });
});

test('parseGrid rejects malformed input', () => {
  const cases: string[][] = [
    ['S.', '.G.'],
    ['SG'],
    ['S', 'G'],
    [],
    ['S.G', 'x..'],
    ['S..', '...'],
    ['SG.', 'G..'],
    ['SSG', '...'],
    ['.S', '.G', ...new Array<string>(59).fill('..')],
    ['S' + '.'.repeat(60), 'G' + '.'.repeat(60)],
  ];
  for (const lines of cases) {
    assert.throws(() => parseGrid(lines), RangeError);
  }
});
