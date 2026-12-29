export type Terrain = 'open' | 'wall' | 'mud';

export interface Cell {
  readonly row: number;
  readonly col: number;
}

export interface Grid {
  readonly rows: number;
  readonly cols: number;
  readonly terrain: readonly Terrain[];
}

export interface Move {
  readonly cell: Cell;
  readonly cost: number;
}

const MIN_SIZE = 2;
const MAX_SIZE = 60;
const MUD_COST = 5;

// Up, right, down, left.
const DIRECTIONS: readonly (readonly [number, number])[] = [
  [-1, 0],
  [0, 1],
  [1, 0],
  [0, -1],
];

function isValidSize(value: number): boolean {
  return Number.isInteger(value) && value >= MIN_SIZE && value <= MAX_SIZE;
}

export function inBounds(grid: Grid, cell: Cell): boolean {
  return (
    Number.isInteger(cell.row) &&
    Number.isInteger(cell.col) &&
    cell.row >= 0 &&
    cell.row < grid.rows &&
    cell.col >= 0 &&
    cell.col < grid.cols
  );
}

export function cellIndex(grid: Grid, cell: Cell): number {
  return cell.row * grid.cols + cell.col;
}

export function createGrid(rows: number, cols: number): Grid {
  if (!isValidSize(rows) || !isValidSize(cols)) {
    throw new RangeError(
      `Grid size must be integers from ${MIN_SIZE} through ${MAX_SIZE}`,
    );
  }
  return { rows, cols, terrain: new Array<Terrain>(rows * cols).fill('open') };
}

export function withTerrain(grid: Grid, cell: Cell, terrain: Terrain): Grid {
  if (!inBounds(grid, cell)) {
    throw new RangeError(`Cell (${cell.row},${cell.col}) is out of bounds`);
  }
  const next = grid.terrain.slice();
  next[cellIndex(grid, cell)] = terrain;
  return { rows: grid.rows, cols: grid.cols, terrain: next };
}

export function moveCost(terrain: Terrain): number | null {
  if (terrain === 'wall') return null;
  return terrain === 'mud' ? MUD_COST : 1;
}

export function neighbours(grid: Grid, cell: Cell): Move[] {
  const moves: Move[] = [];
  for (const [dRow, dCol] of DIRECTIONS) {
    const next = { row: cell.row + dRow, col: cell.col + dCol };
    if (!inBounds(grid, next)) continue;
    const cost = moveCost(grid.terrain[cellIndex(grid, next)]!);
    if (cost !== null) moves.push({ cell: next, cost });
  }
  return moves;
}

export function parseGrid(lines: readonly string[]): {
  grid: Grid;
  start: Cell;
  goal: Cell;
} {
  const rows = lines.length;
  const cols = lines[0]?.length ?? 0;
  if (lines.some((line) => line.length !== cols)) {
    throw new RangeError('All grid lines must have the same length');
  }
  if (!isValidSize(rows) || !isValidSize(cols)) {
    throw new RangeError(
      `Grid size must be from ${MIN_SIZE} through ${MAX_SIZE} in each dimension`,
    );
  }
  const terrain: Terrain[] = [];
  const starts: Cell[] = [];
  const goals: Cell[] = [];
  lines.forEach((line, row) => {
    [...line].forEach((char, col) => {
      if (char === '#') terrain.push('wall');
      else if (char === '~') terrain.push('mud');
      else if (char === '.' || char === 'S' || char === 'G') {
        terrain.push('open');
        if (char === 'S') starts.push({ row, col });
        if (char === 'G') goals.push({ row, col });
      } else {
        throw new RangeError(`Unknown grid character ${JSON.stringify(char)}`);
      }
    });
  });
  if (starts.length !== 1 || goals.length !== 1) {
    throw new RangeError('Grid must contain exactly one S and one G');
  }
  return { grid: { rows, cols, terrain }, start: starts[0]!, goal: goals[0]! };
}
