// Procedural maze generation and pathfinding for Lantern Deep.
// A maze is a grid of cells; each cell records which of its four walls stand.
// Generation carves a spanning tree (recursive backtracker), then knocks down
// a few extra walls so the maze has loops: a wrong turn can still recover,
// but it costs lantern oil.

export const DIRS = [
  { name: "north", dx: 0, dy: -1, wall: "n", opposite: "s" },
  { name: "east", dx: 1, dy: 0, wall: "e", opposite: "w" },
  { name: "south", dx: 0, dy: 1, wall: "s", opposite: "n" },
  { name: "west", dx: -1, dy: 0, wall: "w", opposite: "e" },
];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function cellAt(maze, x, y) {
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return null;
  return maze.cells[cellIndex(maze, x, y)];
}

export function generateMaze(cols, rows, seed, loopChance) {
  const rand = mulberry32(seed);
  const cells = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, visited: false });
    }
  }
  const maze = { cols, rows, cells, seed };
  const stack = [cells[0]];
  cells[0].visited = true;
  let carved = 1;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = DIRS
      .map((dir) => ({ dir, next: cellAt(maze, current.x + dir.dx, current.y + dir.dy) }))
      .filter((option) => option.next && !option.next.visited);
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const pick = options[Math.floor(rand() * options.length)];
    current.walls[pick.dir.wall] = false;
    pick.next.walls[pick.dir.opposite] = false;
    pick.next.visited = true;
    carved += 1;
    stack.push(pick.next);
  }
  // Knock down extra interior walls to open loops and shortcuts.
  for (const cell of cells) {
    for (const dir of DIRS) {
      const next = cellAt(maze, cell.x + dir.dx, cell.y + dir.dy);
      if (next && cell.walls[dir.wall] && rand() < loopChance) {
        cell.walls[dir.wall] = false;
        next.walls[dir.opposite] = false;
      }
    }
  }
  for (const cell of cells) delete cell.visited;
  maze.carvedCells = carved;
  return maze;
}

export function openNeighbours(maze, x, y) {
  const cell = cellAt(maze, x, y);
  if (!cell) return [];
  const result = [];
  for (const dir of DIRS) {
    if (!cell.walls[dir.wall]) {
      result.push({ x: x + dir.dx, y: y + dir.dy, dir });
    }
  }
  return result;
}

export function canStep(maze, x, y, dir) {
  const cell = cellAt(maze, x, y);
  return Boolean(cell) && !cell.walls[dir.wall] &&
    cellAt(maze, x + dir.dx, y + dir.dy) !== null;
}

// Breadth-first distances from one cell to every reachable cell.
export function distanceField(maze, startX, startY) {
  const dist = new Array(maze.cols * maze.rows).fill(-1);
  const queue = [{ x: startX, y: startY }];
  dist[cellIndex(maze, startX, startY)] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head];
    const d = dist[cellIndex(maze, current.x, current.y)];
    for (const next of openNeighbours(maze, current.x, current.y)) {
      const idx = cellIndex(maze, next.x, next.y);
      if (dist[idx] === -1) {
        dist[idx] = d + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

// Shortest open path between two cells, inclusive of both ends.
export function shortestPath(maze, fromX, fromY, toX, toY) {
  const prev = new Map();
  const seen = new Set([cellIndex(maze, fromX, fromY)]);
  const queue = [{ x: fromX, y: fromY }];
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head];
    if (current.x === toX && current.y === toY) break;
    for (const next of openNeighbours(maze, current.x, current.y)) {
      const idx = cellIndex(maze, next.x, next.y);
      if (!seen.has(idx)) {
        seen.add(idx);
        prev.set(idx, current);
        queue.push(next);
      }
    }
  }
  if (!seen.has(cellIndex(maze, toX, toY))) return [];
  const path = [{ x: toX, y: toY }];
  let cursor = { x: toX, y: toY };
  while (!(cursor.x === fromX && cursor.y === fromY)) {
    cursor = prev.get(cellIndex(maze, cursor.x, cursor.y));
    path.push(cursor);
  }
  return path.reverse();
}

// The cell farthest (by walking distance) from a start cell: where the door goes.
export function farthestCell(maze, startX, startY) {
  const dist = distanceField(maze, startX, startY);
  let best = { x: startX, y: startY, dist: 0 };
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const d = dist[cellIndex(maze, x, y)];
      if (d > best.dist) best = { x, y, dist: d };
    }
  }
  return best;
}

// Pick spread-out hiding spots: far from the start, far from each other,
// preferring dead ends so detours feel like discoveries.
export function pickHidingSpots(maze, start, avoid, count, seed) {
  const rand = mulberry32(seed ^ 0x9e3779b9);
  const dist = distanceField(maze, start.x, start.y);
  const candidates = [];
  for (const cell of maze.cells) {
    const d = dist[cellIndex(maze, cell.x, cell.y)];
    if (d < 5) continue;
    if (avoid.some((spot) => spot.x === cell.x && spot.y === cell.y)) continue;
    const exits = openNeighbours(maze, cell.x, cell.y).length;
    const deadEndBonus = exits === 1 ? 14 : 0;
    candidates.push({ x: cell.x, y: cell.y, rank: d + deadEndBonus + rand() * 9 });
  }
  candidates.sort((a, b) => b.rank - a.rank);
  const chosen = [];
  for (const candidate of candidates) {
    if (chosen.length >= count) break;
    const tooClose = chosen.some(
      (spot) => Math.abs(spot.x - candidate.x) + Math.abs(spot.y - candidate.y) < 5,
    );
    if (!tooClose) chosen.push({ x: candidate.x, y: candidate.y });
  }
  return chosen;
}
