import { conflicts, peers } from './board.ts';
import type { Board } from './board.ts';

export type Strategy = 'backtracking' | 'propagation';
export type Status = 'solved' | 'unsolvable' | 'invalid' | 'limit';

export interface Step {
  readonly index: number;
  readonly digit: number;
  readonly kind: 'guess' | 'force' | 'undo';
}

export interface SolveResult {
  readonly status: Status;
  readonly solution: Board | null;
  readonly steps: readonly Step[];
  readonly stats: {
    readonly guesses: number;
    readonly backtracks: number;
    readonly forced: number;
  };
}

const DEFAULT_MAX_STEPS = 200_000;
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

const PEERS: readonly (readonly number[])[] = Array.from({ length: 81 }, (_, index) => peers(index));

const UNITS: readonly (readonly number[])[] = [
  ...DIGITS.map((n) => Array.from({ length: 9 }, (_, k) => (n - 1) * 9 + k)),
  ...DIGITS.map((n) => Array.from({ length: 9 }, (_, k) => k * 9 + n - 1)),
  ...DIGITS.map((n) => {
    const top = Math.floor((n - 1) / 3) * 27 + ((n - 1) % 3) * 3;
    return Array.from({ length: 9 }, (_, k) => top + Math.floor(k / 3) * 9 + (k % 3));
  }),
];

function usedMask(cells: readonly number[], index: number): number {
  let mask = 0;
  for (const peer of PEERS[index] as readonly number[]) {
    mask |= 1 << (cells[peer] as number);
  }
  return mask;
}

function legalDigits(cells: readonly number[], index: number): number[] {
  const used = usedMask(cells, index);
  return DIGITS.filter((digit) => (used & (1 << digit)) === 0);
}

function finish(status: Status, cells: readonly number[], steps: Step[]): SolveResult {
  let guesses = 0;
  let backtracks = 0;
  let forced = 0;
  for (const step of steps) {
    if (step.kind === 'guess') {
      guesses += 1;
    } else if (step.kind === 'undo') {
      backtracks += 1;
    } else {
      forced += 1;
    }
  }
  return {
    status,
    solution: status === 'solved' ? [...cells] : null,
    steps,
    stats: { guesses, backtracks, forced },
  };
}

function solveBacktracking(board: Board, maxSteps: number): SolveResult {
  const cells = [...board];
  const steps: Step[] = [];
  const empties = cells.flatMap((value, index) => (value === 0 ? [index] : []));
  const next: number[] = [1];
  let placements = 0;
  let pos = 0;
  while (pos < empties.length) {
    const index = empties[pos] as number;
    const used = usedMask(cells, index);
    let digit = next[pos] as number;
    while (digit <= 9 && (used & (1 << digit)) !== 0) {
      digit += 1;
    }
    if (digit <= 9) {
      if (placements >= maxSteps) {
        return finish('limit', cells, steps);
      }
      placements += 1;
      cells[index] = digit;
      steps.push({ index, digit, kind: 'guess' });
      next[pos] = digit + 1;
      pos += 1;
      next[pos] = 1;
    } else if (pos === 0) {
      return finish('unsolvable', cells, steps);
    } else {
      pos -= 1;
      const prior = empties[pos] as number;
      steps.push({ index: prior, digit: cells[prior] as number, kind: 'undo' });
      cells[prior] = 0;
    }
  }
  return finish('solved', cells, steps);
}

type Forced = { readonly index: number; readonly digit: number } | 'contradiction' | null;

function findForced(cells: readonly number[]): Forced {
  let single: Forced = null;
  for (let index = 0; index < 81; index += 1) {
    if (cells[index] === 0) {
      const options = legalDigits(cells, index);
      if (options.length === 0) {
        return 'contradiction';
      }
      if (single === null && options.length === 1) {
        single = { index, digit: options[0] as number };
      }
    }
  }
  if (single !== null) {
    return single;
  }
  for (const unit of UNITS) {
    const present = unit.reduce((mask, index) => mask | (1 << (cells[index] as number)), 0);
    for (const digit of DIGITS) {
      if ((present & (1 << digit)) === 0) {
        const places = unit.filter(
          (index) => cells[index] === 0 && (usedMask(cells, index) & (1 << digit)) === 0,
        );
        if (places.length === 0) {
          return 'contradiction';
        }
        if (places.length === 1) {
          return { index: places[0] as number, digit };
        }
      }
    }
  }
  return null;
}

function pickCell(cells: readonly number[]): { index: number; options: number[] } | null {
  let best: { index: number; options: number[] } | null = null;
  for (let index = 0; index < 81; index += 1) {
    if (cells[index] === 0) {
      const options = legalDigits(cells, index);
      if (best === null || options.length < best.options.length) {
        best = { index, options };
      }
    }
  }
  return best;
}

interface Frame {
  readonly trailLength: number;
  readonly index: number;
  readonly remaining: number[];
}

function solvePropagation(board: Board, maxSteps: number): SolveResult {
  const cells = [...board];
  const steps: Step[] = [];
  const trail: number[] = [];
  const frames: Frame[] = [];
  let placements = 0;

  const place = (index: number, digit: number, kind: 'guess' | 'force'): boolean => {
    if (placements >= maxSteps) {
      return false;
    }
    placements += 1;
    cells[index] = digit;
    trail.push(index);
    steps.push({ index, digit, kind });
    return true;
  };

  const undoTo = (length: number): void => {
    while (trail.length > length) {
      const index = trail.pop() as number;
      steps.push({ index, digit: cells[index] as number, kind: 'undo' });
      cells[index] = 0;
    }
  };

  for (;;) {
    const forced = findForced(cells);
    if (forced !== null && forced !== 'contradiction') {
      if (!place(forced.index, forced.digit, 'force')) {
        return finish('limit', cells, steps);
      }
      continue;
    }
    if (forced === null) {
      const choice = pickCell(cells);
      if (choice === null) {
        return finish('solved', cells, steps);
      }
      frames.push({ trailLength: trail.length, index: choice.index, remaining: choice.options });
    }
    // A guess is needed, or the current branch failed: try the next candidate.
    let guessed = false;
    while (!guessed) {
      const frame = frames[frames.length - 1];
      if (frame === undefined) {
        return finish('unsolvable', cells, steps);
      }
      undoTo(frame.trailLength);
      const digit = frame.remaining.shift();
      if (digit === undefined) {
        frames.pop();
      } else if (place(frame.index, digit, 'guess')) {
        guessed = true;
      } else {
        return finish('limit', cells, steps);
      }
    }
  }
}

export function solve(
  strategy: Strategy,
  board: Board,
  options: { maxSteps?: number } = {},
): SolveResult {
  const maxSteps = options.maxSteps ?? DEFAULT_MAX_STEPS;
  if (!Number.isInteger(maxSteps) || maxSteps < 1) {
    throw new RangeError(`maxSteps must be a positive integer: ${maxSteps}`);
  }
  if (conflicts(board).length > 0) {
    return finish('invalid', board, []);
  }
  return strategy === 'backtracking'
    ? solveBacktracking(board, maxSteps)
    : solvePropagation(board, maxSteps);
}

export function countSolutions(board: Board, limit = 2): number {
  if (conflicts(board).length > 0) {
    return 0;
  }
  const cells = [...board];
  let count = 0;
  const search = (): void => {
    const choice = pickCell(cells);
    if (choice === null) {
      count += 1;
      return;
    }
    for (const digit of choice.options) {
      cells[choice.index] = digit;
      search();
      cells[choice.index] = 0;
      if (count >= limit) {
        return;
      }
    }
  };
  search();
  return count;
}
