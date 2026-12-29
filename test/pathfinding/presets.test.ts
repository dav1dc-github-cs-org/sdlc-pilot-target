import assert from 'node:assert/strict';
import test from 'node:test';
import { parseGrid } from '../../src/pathfinding/grid.ts';
import { presets } from '../../src/pathfinding/presets.ts';
import { search, type Algorithm } from '../../src/pathfinding/search.ts';

const ALGORITHMS: readonly Algorithm[] = ['bfs', 'dijkstra', 'astar'];

function run(id: string, algorithm: Algorithm) {
  const preset = presets.find((p) => p.id === id);
  assert.ok(preset, `missing preset ${id}`);
  const { grid, start, goal } = parseGrid(preset.lines);
  return search(algorithm, grid, start, goal);
}

test('presets include the required ids and all parse', () => {
  const ids = presets.map((p) => p.id);
  for (const id of ['open-field', 'maze', 'swamp-crossing', 'no-route']) {
    assert.ok(ids.includes(id), id);
  }
  assert.equal(new Set(ids).size, ids.length);
  for (const preset of presets) {
    assert.ok(preset.name.length > 0);
    assert.doesNotThrow(() => parseGrid(preset.lines), preset.id);
  }
});

test('open-field is large, wall-free, and A* explores fewer cells than Dijkstra', () => {
  const preset = presets.find((p) => p.id === 'open-field')!;
  const { grid } = parseGrid(preset.lines);
  assert.ok(grid.rows * grid.cols >= 200);
  assert.ok(!grid.terrain.includes('wall'));
  assert.ok(run('open-field', 'astar').visited.length < run('open-field', 'dijkstra').visited.length);
});

test('maze has a route for every algorithm', () => {
  for (const algorithm of ALGORITHMS) {
    assert.notEqual(run('maze', algorithm).path, null, algorithm);
  }
});

test('swamp-crossing: BFS costs more than Dijkstra, A* matches Dijkstra', () => {
  const bfs = run('swamp-crossing', 'bfs');
  const dijkstra = run('swamp-crossing', 'dijkstra');
  const astar = run('swamp-crossing', 'astar');
  assert.ok(bfs.cost! > dijkstra.cost!);
  assert.equal(astar.cost, dijkstra.cost);
  assert.ok(bfs.path!.length < dijkstra.path!.length);
});

test('no-route has no path for any algorithm', () => {
  for (const algorithm of ALGORITHMS) {
    const result = run('no-route', algorithm);
    assert.equal(result.path, null);
    assert.equal(result.cost, null);
  }
});
