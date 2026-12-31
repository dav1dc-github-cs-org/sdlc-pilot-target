# Sudoku Lab

Sudoku Lab is a browser demo that compares two ways to solve a Sudoku puzzle:

- **Backtracking** fills empty cells in order, tries each digit, and goes back
  when a cell has no legal digit.
- **Constraint propagation** places forced digits (naked and hidden singles)
  first, and guesses only when nothing is forced, in the cell with the fewest
  candidates (MRV).

The algorithms are pure TypeScript in `src/sudoku/`. The page is static, in
`web/sudoku/`.

## Run

```sh
node src/sudoku/server.ts
```

Open the logged URL, `http://localhost:4174/` by default. Set `PORT` to use
another port. The server needs Node.js 24.8 or newer and has no dependencies.

## 60-second demo

1. (0:00) Open the page and choose the `anti-brute-force` preset. The board
   has 17 given digits and a very large search space.
2. (0:10) Select **Compare both** in the strategy selector and press **Solve**.
3. (0:20) Read the two stats panels side by side. Backtracking shows
   **Stopped at step limit** after 200,000 placements and no solution.
   Propagation shows **solved** with **0 guesses**, and the page highlights it
   as the strategy with fewer guesses.
4. (0:40) Explain the result: backtracking tries digits blindly, and one early
   wrong choice can cost an enormous search. Propagation uses the rules to
   find forced digits, so on this puzzle it never has to guess. A smarter
   search does much less work.
5. (0:50) Optionally load the `hard` preset: both strategies solve it, but
   propagation now makes at least one guess, and still far fewer than
   backtracking.

## Reading the board

Given, user, forced, and guessed digits use different text styles (shown in
the legend), so they can be told apart without color.

## Tests

```sh
npm run verify
```
