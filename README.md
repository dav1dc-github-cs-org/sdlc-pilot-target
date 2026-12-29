# sdlc-pilot-target

Sandbox target repository for the cross-repository SDLC pilot
([agentic-sdlc-prototype#35](https://github.com/dav1dc-github-cs-org/agentic-sdlc-prototype/issues/35)).
Its control plane is
[sdlc-pilot-control](https://github.com/dav1dc-github-cs-org/sdlc-pilot-control).

Small TypeScript text utilities under `src/`, tested with Node's test runner.

```sh
npm ci --ignore-scripts
npm run verify
```

## Pathfinding Lab

Pathfinding Lab is an interactive browser demo of Breadth-First Search (BFS),
Dijkstra's algorithm, and A*. Draw walls and slow mud terrain, move the start
and goal, and watch each algorithm explore the grid and draw its route. The
algorithms are pure TypeScript in `src/pathfinding/`; the page is static under
`web/`. The server has no dependencies and serves the TypeScript modules to the
browser as JavaScript.

```sh
node src/pathfinding/server.ts
```

Open <http://localhost:4173/> (set `PORT` to use another port).

### 60-second demo

1. (0:00) Open the page and choose the `swamp-crossing` preset. A band of mud
   crosses the direct line from start to goal; a longer way around it is open.
2. (0:15) Select **Compare all** and press **Run**. BFS, Dijkstra, and A* run
   side by side on the same grid, each with its own stats.
3. (0:30) Point at BFS: it takes the fewest moves, straight through the mud,
   so its cost is higher. Fewest steps is not always the cheapest route.
4. (0:45) Point at Dijkstra and A*: both detour around the mud and reach the
   same, lowest cost. A* explores fewer cells than Dijkstra, because its
   Manhattan-distance heuristic steers it toward the goal. The page highlights
   the lowest cost and the fewest cells explored.
