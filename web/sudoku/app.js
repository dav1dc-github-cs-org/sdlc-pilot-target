import { parseBoard, formatBoard, conflicts } from '/src/sudoku/board.ts';
import { solve } from '/src/sudoku/solve.ts';
import { presets } from '/src/sudoku/presets.ts';

const MAX_ANIMATED_STEPS = 2000;
const NAMES = { backtracking: 'Backtracking', propagation: 'Propagation' };
const MESSAGES = {
  solved: 'Solved',
  limit: 'Stopped at step limit',
  unsolvable: 'Unsolvable: no digits can complete this puzzle. No solution is shown.',
  invalid: 'Invalid puzzle: two equal digits share a row, column, or box. No solution is shown.',
};

const $ = (id) => document.getElementById(id);
const boardEl = $('board');
const messageEl = $('message');
const statsEl = $('stats');
const strategyEl = $('strategy');
const presetEl = $('preset');
const speedEl = $('speed');
const textEl = $('puzzle-text');

const cells = Array.from({ length: 81 }, () => ({ value: 0, origin: 'given' }));
let initial = Array(81).fill(0);
let selected = 0;
let plan = null;
let position = 0;
let timer = null;

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const values = () => cells.map((c) => c.value);
const statusLabel = (status) => (status === 'limit' ? MESSAGES.limit : status);

function setMessage(text, isError = false) {
  messageEl.textContent = text;
  messageEl.classList.toggle('error', isError);
}

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function buildBoard() {
  for (let i = 0; i < 81; i += 1) {
    const button = el('button', '', 'cell');
    button.type = 'button';
    button.dataset.row = String(Math.floor(i / 9));
    button.dataset.col = String(i % 9);
    button.addEventListener('click', () => select(i));
    button.addEventListener('keydown', (event) => onKey(event, i));
    boardEl.append(button);
  }
}

function render() {
  const bad = new Set(conflicts(values()));
  boardEl.childNodes.forEach((node, i) => {
    const { value, origin } = cells[i];
    node.textContent = value === 0 ? '' : String(value);
    node.dataset.origin = value === 0 ? 'empty' : origin;
    node.dataset.conflict = bad.has(i) ? 'true' : 'false';
    node.setAttribute('aria-selected', String(i === selected));
    node.tabIndex = i === selected ? 0 : -1;
    const kind = value === 0 ? 'empty' : `${value}, ${origin}`;
    node.setAttribute(
      'aria-label',
      `Row ${Math.floor(i / 9) + 1}, column ${(i % 9) + 1}, ${kind}${bad.has(i) ? ', conflict' : ''}`,
    );
  });
}

function select(i) {
  selected = i;
  render();
  boardEl.childNodes[selected].focus();
}

function stopAnimation() {
  if (timer !== null) clearTimeout(timer);
  timer = null;
}

function clearSolutionCells() {
  for (const cell of cells) {
    if (cell.origin === 'force' || cell.origin === 'guess') {
      cell.value = 0;
      cell.origin = 'given';
    }
  }
}

function discardPlan() {
  stopAnimation();
  plan = null;
  position = 0;
  clearSolutionCells();
}

function onKey(event, i) {
  const key = event.key;
  const moves = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  if (key in moves) {
    event.preventDefault();
    const row = Math.floor(i / 9) + moves[key][0];
    const col = (i % 9) + moves[key][1];
    if (row >= 0 && row < 9 && col >= 0 && col < 9) select(row * 9 + col);
    return;
  }
  const clear = key === '0' || key === '.' || key === 'Backspace' || key === 'Delete';
  if (!clear && !/^[1-9]$/.test(key)) return;
  event.preventDefault();
  discardPlan();
  cells[i].value = clear ? 0 : Number(key);
  cells[i].origin = 'user';
  setMessage('');
  statsEl.replaceChildren();
  render();
}

function applyStep(step) {
  const cell = cells[step.index];
  if (step.kind === 'undo') {
    cell.value = 0;
    cell.origin = 'given';
  } else {
    cell.value = step.digit;
    cell.origin = step.kind;
  }
}

function loadValues(board) {
  discardPlan();
  board.forEach((value, i) => {
    cells[i].value = value;
    cells[i].origin = 'given';
  });
  initial = [...board];
  statsEl.replaceChildren();
  setMessage('');
  render();
}

function statRow(list, label, value) {
  list.append(el('dt', label), el('dd', String(value)));
}

function statCard(strategy, result, ms, best) {
  const card = el('div', undefined, best ? 'stat-card best' : 'stat-card');
  card.append(el('h3', NAMES[strategy]));
  const list = el('dl');
  statRow(list, 'Strategy', NAMES[strategy]);
  statRow(list, 'Status', statusLabel(result.status));
  statRow(list, 'Guesses', result.stats.guesses);
  statRow(list, 'Backtracks', result.stats.backtracks);
  statRow(list, 'Forced placements', result.stats.forced);
  statRow(list, 'Time (ms)', ms.toFixed(2));
  card.append(list);
  if (best) card.append(el('p', 'Fewer guesses', 'badge'));
  if (result.status === 'unsolvable' || result.status === 'invalid') {
    card.append(el('p', MESSAGES[result.status]));
  }
  return card;
}

function run(strategy, board) {
  const start = performance.now();
  const result = solve(strategy, board);
  return { strategy, result, ms: performance.now() - start };
}

function showStats(entries) {
  const guesses = entries.map((e) => e.result.stats.guesses);
  const compare = entries.length > 1 && guesses[0] !== guesses[1];
  const fewest = Math.min(...guesses);
  statsEl.replaceChildren(
    ...entries.map((e, i) => statCard(e.strategy, e.result, e.ms, compare && guesses[i] === fewest)),
  );
}

function summarize(entries) {
  if (entries.length > 1) {
    setMessage(
      entries
        .map((e) => `${NAMES[e.strategy]}: ${statusLabel(e.result.status)}, ${e.result.stats.guesses} guesses`)
        .join('. '),
    );
    return;
  }
  const { status } = entries[0].result;
  setMessage(MESSAGES[status], status === 'invalid' || status === 'unsolvable');
}

// Returns whether the whole plan should be shown at once, or null when nothing can be shown.
function prepare() {
  discardPlan();
  render();
  const board = values();
  const choice = strategyEl.value;
  if (choice === 'compare') {
    const entries = ['backtracking', 'propagation'].map((s) => run(s, board));
    showStats(entries);
    summarize(entries);
    const solved = entries.find((e) => e.result.status === 'solved');
    if (!solved) return null;
    plan = solved.result.steps;
    return true;
  }
  const entry = run(choice, board);
  showStats([entry]);
  summarize([entry]);
  plan = entry.result.steps;
  return false;
}

function finish() {
  for (; position < plan.length; position += 1) applyStep(plan[position]);
  render();
}

function tick() {
  timer = null;
  const speed = Number(speedEl.value);
  const batch = Math.max(1, Math.floor(speed / 10));
  const end = Math.min(plan.length, position + batch);
  for (; position < end; position += 1) applyStep(plan[position]);
  render();
  if (position < plan.length) timer = setTimeout(tick, (1000 / speed) * batch);
}

$('solve').addEventListener('click', () => {
  const instant = prepare();
  if (instant === null || plan.length === 0) return;
  if (instant || reducedMotion() || plan.length > MAX_ANIMATED_STEPS) finish();
  else tick();
});

$('step').addEventListener('click', () => {
  stopAnimation();
  if (plan === null) {
    const instant = prepare();
    if (instant !== false) {
      if (instant) finish();
      return;
    }
  }
  if (position < plan.length) {
    applyStep(plan[position]);
    position += 1;
    render();
  }
});

$('clear-solution').addEventListener('click', () => {
  discardPlan();
  statsEl.replaceChildren();
  setMessage('');
  render();
});

$('reset').addEventListener('click', () => {
  loadValues(initial);
});

$('load').addEventListener('click', () => {
  try {
    const board = parseBoard(textEl.value);
    presetEl.value = '';
    loadValues(board);
  } catch (error) {
    setMessage(error instanceof Error ? error.message : 'Invalid puzzle', true);
  }
});

presetEl.addEventListener('change', () => {
  const preset = presets.find((p) => p.id === presetEl.value);
  if (preset) {
    textEl.value = preset.puzzle;
    loadValues(parseBoard(preset.puzzle));
  }
});

function init() {
  buildBoard();
  const custom = el('option', 'Custom');
  custom.value = '';
  presetEl.append(custom);
  for (const preset of presets) {
    const option = el('option', preset.name);
    option.value = preset.id;
    presetEl.append(option);
  }
  presetEl.value = presets[0].id;
  loadValues(parseBoard(presets[0].puzzle));
  textEl.value = formatBoard(initial);
}

init();
