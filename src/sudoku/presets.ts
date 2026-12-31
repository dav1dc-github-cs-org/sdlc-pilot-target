export const presets: readonly { id: string; name: string; puzzle: string }[] = [
  {
    id: 'easy',
    name: 'Easy',
    puzzle: '53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79',
  },
  {
    id: 'hard',
    name: 'Hard',
    puzzle: '8..........36......7..9.2...5...7.......457.....1...3...1....68..85...1..9....4..',
  },
  {
    id: 'anti-brute-force',
    name: 'Anti-brute-force',
    puzzle: '..............3.85..1.2.......5.7.....4...1...9.......5......73..2.1........4...9',
  },
  {
    id: 'unsolvable',
    name: 'Unsolvable',
    puzzle: `12345678.${'.'.repeat(8)}9${'.'.repeat(63)}`,
  },
];
