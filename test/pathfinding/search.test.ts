import assert from 'node:assert/strict';
import test from 'node:test';
import { createGrid, parseGrid, withTerrain } from '../../src/pathfinding/grid.ts';
import { search, type Algorithm } from '../../src/pathfinding/search.ts';
import { presets } from '../../src/pathfinding/presets.ts';

const ALGORITHMS: readonly Algorithm[] = ['bfs', 'dijkstra', 'astar'];

function coords(path: readonly { row: number; col: number }[] | null) {
  return path?.map((c) => [c.row, c.col]);
}

test('reference case: BFS minimises moves, Dijkstra and A* minimise cost', () => {
  const { grid, start, goal } = parseGrid(['S~G', '...', '...']);
  const bfs = search('bfs', grid, start, goal);
  assert.deepEqual(coords(bfs.path), [[0, 0], [0, 1], [0, 2]]);
  assert.equal(bfs.cost, 6);
  for (const algorithm of ['dijkstra', 'astar'] as const) {
    const result = search(algorithm, grid, start, goal);
    assert.deepEqual(coords(result.path), [[0, 0], [1, 0], [1, 1], [1, 2], [0, 2]]);
    assert.equal(result.cost, 4);
  }
});

test('enclosed goal yields no route and visits every reachable cell', () => {
  const { grid, start, goal } = parseGrid(['S#.', '.##', '##G']);
  for (const algorithm of ALGORITHMS) {
    const result = search(algorithm, grid, start, goal);
    assert.equal(result.path, null);
    assert.equal(result.cost, null);
    assert.deepEqual(coords(result.visited), [[0, 0], [1, 0]]);
  }
});

test('start equal to goal is a zero-cost single-cell path', () => {
  const grid = createGrid(3, 3);
  const cell = { row: 1, col: 1 };
  for (const algorithm of ALGORITHMS) {
    assert.deepEqual(search(algorithm, grid, cell, cell), {
      path: [cell],
      cost: 0,
      visited: [cell],
    });
  }
});

test('invalid start or goal throws RangeError', () => {
  const grid = withTerrain(createGrid(3, 3), { row: 2, col: 2 }, 'wall');
  const ok = { row: 0, col: 0 };
  for (const bad of [
    { row: -1, col: 0 },
    { row: 0, col: 3 },
    { row: 2, col: 2 },
  ]) {
    for (const algorithm of ALGORITHMS) {
      assert.throws(() => search(algorithm, grid, bad, ok), RangeError);
      assert.throws(() => search(algorithm, grid, ok, bad), RangeError);
    }
  }
});

test('visited order is deterministic and starts at the start cell', () => {
  const { grid, start, goal } = parseGrid(['S..', '...', '..G']);
  const first = search('bfs', grid, start, goal);
  assert.deepEqual(first, search('bfs', grid, start, goal));
  assert.deepEqual(coords(first.visited.slice(0, 4)), [[0, 0], [0, 1], [1, 0], [0, 2]]);
  assert.deepEqual(coords(first.path), [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]]);
});

test('A* matches Dijkstra cost and explores fewer cells on open terrain', () => {
  const { grid, start, goal } = parseGrid([
    'S.........',
    '..........',
    '..........',
    '.........G',
  ]);
  const dijkstra = search('dijkstra', grid, start, goal);
  const astar = search('astar', grid, start, goal);
  assert.equal(astar.cost, dijkstra.cost);
  assert.ok(astar.visited.length < dijkstra.visited.length);
});

test('A* ties on f prefer lower heuristic, then earlier insertion', () => {
  const { grid, start, goal } = parseGrid(['S..', '...', '..G']);
  const result = search('astar', grid, start, goal);
  assert.deepEqual(coords(result.visited), [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]]);
});

test('visited lists each expanded cell once for every algorithm and preset', () => {
  for (const preset of presets) {
    const { grid, start, goal } = parseGrid(preset.lines);
    for (const algorithm of ALGORITHMS) {
      const { visited } = search(algorithm, grid, start, goal);
      const keys = visited.map((c) => `${c.row},${c.col}`);
      assert.equal(new Set(keys).size, keys.length, `${preset.id} ${algorithm}`);
    }
  }
});

test('no-route visited length equals the reachable cell count', () => {
  const preset = presets.find((p) => p.id === 'no-route')!;
  const { grid, start, goal } = parseGrid(preset.lines);
  const reachable = new Set([`${start.row},${start.col}`]);
  const stack = [start];
  while (stack.length > 0) {
    const { row, col } = stack.pop()!;
    for (const [dr, dc] of [[-1, 0], [0, 1], [1, 0], [0, -1]] as const) {
      const r = row + dr;
      const c = col + dc;
      if (r < 0 || c < 0 || r >= grid.rows || c >= grid.cols) continue;
      if (grid.terrain[r * grid.cols + c] === 'wall') continue;
      if (reachable.has(`${r},${c}`)) continue;
      reachable.add(`${r},${c}`);
      stack.push({ row: r, col: c });
    }
  }
  for (const algorithm of ALGORITHMS) {
    assert.equal(search(algorithm, grid, start, goal).visited.length, reachable.size);
  }
});
