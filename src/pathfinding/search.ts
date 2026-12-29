import {
  cellIndex,
  inBounds,
  moveCost,
  neighbours,
  type Cell,
  type Grid,
} from './grid.ts';

export type Algorithm = 'bfs' | 'dijkstra' | 'astar';

export interface SearchResult {
  readonly path: readonly Cell[] | null;
  readonly cost: number | null;
  readonly visited: readonly Cell[];
}

interface Entry {
  readonly index: number;
  readonly priority: number;
  readonly tieBreak: number;
  readonly order: number;
}

function manhattan(a: Cell, b: Cell): number {
  return Math.abs(a.row - b.row) + Math.abs(a.col - b.col);
}

function assertUsable(grid: Grid, cell: Cell, name: string): void {
  if (!inBounds(grid, cell)) {
    throw new RangeError(`${name} (${cell.row},${cell.col}) is out of bounds`);
  }
  if (moveCost(grid.terrain[cellIndex(grid, cell)]!) === null) {
    throw new RangeError(`${name} (${cell.row},${cell.col}) is a wall`);
  }
}

function cellAt(grid: Grid, index: number): Cell {
  return { row: Math.floor(index / grid.cols), col: index % grid.cols };
}

function isBefore(a: Entry, b: Entry): boolean {
  if (a.priority !== b.priority) return a.priority < b.priority;
  if (a.tieBreak !== b.tieBreak) return a.tieBreak < b.tieBreak;
  return a.order < b.order;
}

function takeBest(queue: Entry[]): Entry {
  let best = 0;
  for (let i = 1; i < queue.length; i++) {
    if (isBefore(queue[i]!, queue[best]!)) best = i;
  }
  return queue.splice(best, 1)[0]!;
}

function buildResult(
  grid: Grid,
  parents: readonly number[],
  goalIndex: number,
  visited: Cell[],
): SearchResult {
  const indexes: number[] = [];
  for (let at = goalIndex; at !== -1; at = parents[at]!) indexes.push(at);
  indexes.reverse();
  const path = indexes.map((index) => cellAt(grid, index));
  let cost = 0;
  for (const index of indexes.slice(1)) cost += moveCost(grid.terrain[index]!)!;
  return { path, cost, visited };
}

function bfs(grid: Grid, start: Cell, goal: Cell): SearchResult {
  const startIndex = cellIndex(grid, start);
  const goalIndex = cellIndex(grid, goal);
  const parents = new Array<number>(grid.terrain.length).fill(-1);
  const seen = new Set<number>([startIndex]);
  const queue: number[] = [startIndex];
  const visited: Cell[] = [];
  for (let head = 0; head < queue.length; head++) {
    const index = queue[head]!;
    const cell = cellAt(grid, index);
    visited.push(cell);
    if (index === goalIndex) return buildResult(grid, parents, index, visited);
    for (const move of neighbours(grid, cell)) {
      const next = cellIndex(grid, move.cell);
      if (seen.has(next)) continue;
      seen.add(next);
      parents[next] = index;
      queue.push(next);
    }
  }
  return { path: null, cost: null, visited };
}

function weighted(
  grid: Grid,
  start: Cell,
  goal: Cell,
  useHeuristic: boolean,
): SearchResult {
  const startIndex = cellIndex(grid, start);
  const goalIndex = cellIndex(grid, goal);
  const parents = new Array<number>(grid.terrain.length).fill(-1);
  const best = new Map<number, number>([[startIndex, 0]]);
  const heuristic = (cell: Cell): number =>
    useHeuristic ? manhattan(cell, goal) : 0;
  let order = 0;
  const queue: Entry[] = [
    {
      index: startIndex,
      priority: heuristic(start),
      tieBreak: heuristic(start),
      order: order++,
    },
  ];
  const visited: Cell[] = [];
  const expanded = new Set<number>();
  while (queue.length > 0) {
    const { index } = takeBest(queue);
    if (expanded.has(index)) continue;
    expanded.add(index);
    const cell = cellAt(grid, index);
    visited.push(cell);
    if (index === goalIndex) return buildResult(grid, parents, index, visited);
    const g = best.get(index)!;
    for (const move of neighbours(grid, cell)) {
      const next = cellIndex(grid, move.cell);
      const nextCost = g + move.cost;
      const known = best.get(next);
      if (known !== undefined && known <= nextCost) continue;
      best.set(next, nextCost);
      parents[next] = index;
      const h = heuristic(move.cell);
      queue.push({ index: next, priority: nextCost + h, tieBreak: h, order: order++ });
    }
  }
  return { path: null, cost: null, visited };
}

export function search(
  algorithm: Algorithm,
  grid: Grid,
  start: Cell,
  goal: Cell,
): SearchResult {
  assertUsable(grid, start, 'Start');
  assertUsable(grid, goal, 'Goal');
  if (start.row === goal.row && start.col === goal.col) {
    return { path: [start], cost: 0, visited: [start] };
  }
  if (algorithm === 'bfs') return bfs(grid, start, goal);
  return weighted(grid, start, goal, algorithm === 'astar');
}
