export type Board = readonly number[];

const CELLS = 81;

export function parseBoard(text: string): Board {
  const chars = [...text.replace(/\s/g, '')];
  if (chars.length !== CELLS) {
    throw new RangeError(`A board needs ${CELLS} cells, got ${chars.length}`);
  }
  return chars.map((char) => {
    if (!/^[0-9.]$/.test(char)) {
      throw new RangeError(`Invalid board character: ${JSON.stringify(char)}`);
    }
    return char === '.' ? 0 : Number(char);
  });
}

export function formatBoard(board: Board): string {
  return board.map((value) => (value === 0 ? '.' : String(value))).join('');
}

export function peers(index: number): readonly number[] {
  if (!Number.isInteger(index) || index < 0 || index >= CELLS) {
    throw new RangeError(`Cell index out of range: ${index}`);
  }
  const row = Math.floor(index / 9);
  const col = index % 9;
  const boxRow = row - (row % 3);
  const boxCol = col - (col % 3);
  const result: number[] = [];
  for (let other = 0; other < CELLS; other += 1) {
    const otherRow = Math.floor(other / 9);
    const otherCol = other % 9;
    const sameBox = otherRow - (otherRow % 3) === boxRow && otherCol - (otherCol % 3) === boxCol;
    if (other !== index && (otherRow === row || otherCol === col || sameBox)) {
      result.push(other);
    }
  }
  return result;
}

export function candidates(board: Board, index: number): readonly number[] {
  if (board[index] !== 0) {
    return [];
  }
  const used = new Set(peers(index).map((peer) => Number(board[peer])));
  return [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((digit) => !used.has(digit));
}

export function conflicts(board: Board): readonly number[] {
  const result: number[] = [];
  for (let index = 0; index < CELLS; index += 1) {
    const value = Number(board[index]);
    if (value !== 0 && peers(index).some((peer) => board[peer] === value)) {
      result.push(index);
    }
  }
  return result;
}
