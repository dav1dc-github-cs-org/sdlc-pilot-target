import { parseGrid, withTerrain } from '/src/pathfinding/grid.ts';
import { presets } from '/src/pathfinding/presets.ts';
import { search } from '/src/pathfinding/search.ts';

const ALGORITHMS = [
  { id: 'bfs', name: 'BFS' },
  { id: 'dijkstra', name: 'Dijkstra' },
  { id: 'astar', name: 'A*' },
];

const LEGEND = [
  ['open', 'Open', ''],
  ['wall', 'Wall', '#'],
  ['mud', 'Mud (cost 5)', '~'],
  ['start', 'Start', 'S'],
  ['goal', 'Goal', 'G'],
  ['visited', 'Visited', '•'],
  ['path', 'Path', '*'],
];

const $ = (id) => document.getElementById(id);
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let grid;
let start;
let goal;
let runs = []; // { id, name, result, ms }
let shown = 0;
let timer = null;
let boards = []; // { id, cells }
let painting = false;

const same = (a, b) => a.row === b.row && a.col === b.col;

function setStatus(text) {
  $('status').textContent = text;
}

function stopTimer() {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
}

function selectedAlgorithms() {
  const value = $('algorithm').value;
  return value === 'all' ? ALGORITHMS : ALGORITHMS.filter((a) => a.id === value);
}

function longest() {
  return Math.max(0, ...runs.map((r) => r.result.visited.length));
}

function isDone() {
  return runs.length > 0 && shown >= longest();
}

function buildBoards() {
  const container = $('boards');
  container.replaceChildren();
  boards = [];
  const list = selectedAlgorithms();
  const compact = list.length > 1;
  for (const algo of list) {
    const section = document.createElement('div');
    section.className = compact ? 'board compact' : 'board';
    const title = document.createElement('h3');
    title.textContent = algo.name;
    const el = document.createElement('div');
    el.className = 'grid';
    el.style.gridTemplateColumns = `repeat(${grid.cols}, auto)`;
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', `${algo.name} grid`);
    const cells = [];
    for (let i = 0; i < grid.rows * grid.cols; i++) {
      const cell = document.createElement('div');
      cell.dataset.index = String(i);
      cells.push(cell);
      el.append(cell);
    }
    section.append(title, el);
    container.append(section);
    boards.push({ id: algo.id, cells });
  }
}

function paint() {
  for (const board of boards) {
    const run = runs.find((r) => r.id === board.id);
    const visitedCount = run ? Math.min(shown, run.result.visited.length) : 0;
    const visited = new Set();
    for (let i = 0; i < visitedCount; i++) {
      const c = run.result.visited[i];
      visited.add(c.row * grid.cols + c.col);
    }
    const path = new Set();
    if (run && run.result.path && shown >= run.result.visited.length) {
      for (const c of run.result.path) path.add(c.row * grid.cols + c.col);
    }
    board.cells.forEach((el, i) => {
      const cell = { row: Math.floor(i / grid.cols), col: i % grid.cols };
      const terrain = grid.terrain[i];
      let glyph = terrain === 'wall' ? '#' : terrain === 'mud' ? '~' : '';
      let cls = `cell ${terrain}`;
      if (visited.has(i)) {
        cls += ' visited';
        if (terrain === 'open') glyph = '•';
      }
      if (path.has(i)) {
        cls += ' path';
        glyph = '*';
      }
      if (same(cell, start)) {
        cls += ' start';
        glyph = 'S';
      } else if (same(cell, goal)) {
        cls += ' goal';
        glyph = 'G';
      }
      el.className = cls;
      el.textContent = glyph;
    });
  }
}

function renderStats() {
  const stats = $('stats');
  stats.replaceChildren();
  if (runs.length === 0 || !isDone()) return;
  const costs = runs.filter((r) => r.result.cost !== null).map((r) => r.result.cost);
  const bestCost = costs.length ? Math.min(...costs) : null;
  const bestExplored = Math.min(...runs.map((r) => r.result.visited.length));
  const table = document.createElement('table');
  table.className = 'stats';
  const head = table.createTHead().insertRow();
  for (const label of ['Algorithm', 'Moves', 'Cost', 'Cells explored', 'Time (ms)']) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = label;
    head.append(th);
  }
  const body = table.createTBody();
  for (const run of runs) {
    const row = body.insertRow();
    const name = document.createElement('th');
    name.scope = 'row';
    name.textContent = run.name;
    row.append(name);
    const { path, cost, visited } = run.result;
    const values = path
      ? [String(path.length - 1), String(cost), String(visited.length), run.ms.toFixed(3)]
      : ['No route', 'No route', String(visited.length), run.ms.toFixed(3)];
    values.forEach((text, i) => {
      const td = row.insertCell();
      td.textContent = text;
      if (runs.length > 1 && i === 1 && cost !== null && cost === bestCost) {
        td.className = 'best';
        td.textContent += ' (lowest cost)';
      }
      if (runs.length > 1 && i === 2 && visited.length === bestExplored) {
        td.className = 'best';
        td.textContent += ' (fewest explored)';
      }
    });
  }
  stats.append(table);
  const bfs = runs.find((r) => r.id === 'bfs')?.result;
  const dij = runs.find((r) => r.id === 'dijkstra')?.result;
  if (bfs?.path && dij?.path && bfs.path.length < dij.path.length && bfs.cost > dij.cost) {
    const note = document.createElement('p');
    note.textContent =
      `BFS used fewer moves (${bfs.path.length - 1} vs ${dij.path.length - 1}) ` +
      `but a higher cost (${bfs.cost} vs ${dij.cost}).`;
    stats.append(note);
  }
}

function refresh() {
  paint();
  renderStats();
}

function clearPath() {
  stopTimer();
  runs = [];
  shown = 0;
  $('stats').replaceChildren();
  paint();
}

function compute() {
  runs = selectedAlgorithms().map((algo) => {
    const t0 = performance.now();
    const result = search(algo.id, grid, start, goal);
    return { id: algo.id, name: algo.name, result, ms: performance.now() - t0 };
  });
  shown = 0;
}

function finishStatus() {
  setStatus(
    runs
      .map((r) =>
        r.result.path
          ? `${r.name}: cost ${r.result.cost}, ${r.result.visited.length} explored.`
          : `${r.name}: No route.`,
      )
      .join(' '),
  );
}

function tick() {
  timer = null;
  const speed = Number($('speed').value);
  shown = Math.min(longest(), shown + Math.max(1, Math.ceil(speed / 20)));
  refresh();
  if (isDone()) {
    finishStatus();
  } else {
    setStatus(`Exploring… ${shown} cells expanded.`);
    timer = setTimeout(tick, 210 - speed * 2);
  }
}

function run() {
  stopTimer();
  if (runs.length === 0 || isDone()) compute();
  if (reducedMotion()) {
    shown = longest();
    refresh();
    finishStatus();
    return;
  }
  tick();
}

function step() {
  stopTimer();
  if (runs.length === 0 || isDone()) compute();
  shown += 1;
  refresh();
  if (isDone()) finishStatus();
  else setStatus(`Step: ${shown} cells expanded.`);
}

function loadPreset() {
  const preset = presets.find((p) => p.id === $('preset').value);
  ({ grid, start, goal } = parseGrid(preset.lines));
  buildBoards();
  clearPath();
  setStatus(`Loaded ${preset.name}.`);
}

function applyTool(index) {
  const cell = { row: Math.floor(index / grid.cols), col: index % grid.cols };
  const tool = document.querySelector('input[name="tool"]:checked').value;
  if (tool === 'start' || tool === 'goal') {
    const other = tool === 'start' ? goal : start;
    if (same(cell, other)) return;
    if (grid.terrain[index] !== 'open') grid = withTerrain(grid, cell, 'open');
    if (tool === 'start') start = cell;
    else goal = cell;
  } else {
    if (same(cell, start) || same(cell, goal) || grid.terrain[index] === tool) return;
    grid = withTerrain(grid, cell, tool);
  }
  clearPath();
}

function cellIndexOf(target) {
  const el = target instanceof Element ? target.closest('[data-index]') : null;
  return el ? Number(el.dataset.index) : null;
}

function init() {
  for (const preset of presets) {
    const option = document.createElement('option');
    option.value = preset.id;
    option.textContent = preset.name;
    $('preset').append(option);
  }
  $('preset').value = 'swamp-crossing';
  for (const [cls, label, glyph] of LEGEND) {
    const item = document.createElement('li');
    const swatch = document.createElement('span');
    swatch.className = `cell ${cls === 'visited' || cls === 'path' ? `open ${cls}` : cls}`;
    swatch.textContent = glyph;
    item.append(swatch, document.createTextNode(label));
    $('legend').append(item);
  }

  const boardsEl = $('boards');
  boardsEl.addEventListener('pointerdown', (event) => {
    const index = cellIndexOf(event.target);
    if (index === null) return;
    event.preventDefault();
    painting = true;
    applyTool(index);
  });
  boardsEl.addEventListener('pointerover', (event) => {
    if (!painting) return;
    const index = cellIndexOf(event.target);
    if (index !== null) applyTool(index);
  });
  window.addEventListener('pointerup', () => {
    painting = false;
  });

  $('algorithm').addEventListener('change', () => {
    stopTimer();
    runs = [];
    shown = 0;
    buildBoards();
    clearPath();
    setStatus('Ready.');
  });
  $('preset').addEventListener('change', loadPreset);
  $('run').addEventListener('click', run);
  $('step').addEventListener('click', step);
  $('clear').addEventListener('click', () => {
    clearPath();
    setStatus('Path cleared.');
  });
  $('reset').addEventListener('click', loadPreset);

  loadPreset();
}

init();
