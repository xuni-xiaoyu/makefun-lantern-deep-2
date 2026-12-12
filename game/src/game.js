// Lantern Deep: game state, input, levels and the main loop.
// Explore a procedural maze by lantern light, find the brass key,
// and escape through the green door before the oil runs out.

import {
  DIRS, canStep, cellIndex, farthestCell, generateMaze,
  pickHidingSpots, shortestPath,
} from "./maze.js";
import { drawBoard, drawMinimap, boardGeometry } from "./render.js";
import { SoundKit } from "./audio.js";

const board = document.getElementById("board");
const boardCtx = board.getContext("2d");
const minimap = document.getElementById("minimap");
const minimapCtx = minimap.getContext("2d");
const sound = new SoundKit();
const params = new URLSearchParams(location.search);

const els = {};
for (const id of [
  "hud-level", "hud-time", "hud-steps", "hud-par", "hud-key", "hud-score",
  "map-progress", "oil-label", "oil-fill", "message", "overlay",
  "overlay-kicker", "overlay-title", "overlay-text", "overlay-stats",
  "overlay-button", "foot-best",
]) {
  els[id] = document.getElementById(id);
}

function levelConfig(level) {
  return {
    cols: Math.min(27, 15 + (level - 1) * 2),
    rows: Math.min(19, 11 + (level - 1)),
    loopChance: Math.max(0.04, 0.16 - level * 0.015),
    shards: 4 + level,
    flasks: 2 + Math.floor(level / 2),
    oil: 100,
    oilPerStep: 0.55 + level * 0.07,
  };
}

const state = {
  screen: "title", // title | playing | paused | complete | flameout
  level: 1,
  maze: null,
  player: { x: 0, y: 0, px: 0, py: 0, faceX: 1 },
  moving: false,
  moveFrom: null,
  moveTo: null,
  moveStartedAt: 0,
  queuedDir: null,
  explored: new Set(),
  exit: { x: 0, y: 0 },
  keySpot: { x: 0, y: 0 },
  hasKey: false,
  shards: [],
  flasks: [],
  trail: [],
  hintPath: [],
  hintUntil: 0,
  particles: [],
  shakeUntil: 0,
  steps: 0,
  par: 0,
  score: 0,
  scoreAtLevelStart: 0,
  oil: 100,
  lightRadius: 4.4,
  startedAt: 0,
  elapsedMs: 0,
  pausedAt: 0,
  hintsUsed: 0,
  seed: Number(params.get("seed")) || (Date.now() % 100000000),
};

function formatTime(ms) {
  const totalSeconds = ms / 1000;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds - minutes * 60;
  return `${minutes}:${seconds.toFixed(1).padStart(4, "0")}`;
}

function setMessage(text) {
  els.message.textContent = text;
}

function revealAround(x, y, radius) {
  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      const cx = x + dx;
      const cy = y + dy;
      if (cx < 0 || cy < 0 || cx >= state.maze.cols || cy >= state.maze.rows) continue;
      if (dx * dx + dy * dy <= radius * radius + 1) {
        state.explored.add(cellIndex(state.maze, cx, cy));
      }
    }
  }
}

function burst(x, y, colour, count) {
  for (let i = 0; i < count; i += 1) {
    state.particles.push({
      x: x + (Math.random() - 0.5) * 0.7,
      y: y + (Math.random() - 0.5) * 0.7,
      vx: (Math.random() - 0.5) * 0.02,
      vy: -0.012 - Math.random() * 0.02,
      life: 1,
      size: 2 + Math.random() * 3.4,
      colour,
    });
  }
}

function startLevel(level, keepScore) {
  const config = levelConfig(level);
  const seed = state.seed + level * 7919;
  state.level = level;
  state.maze = generateMaze(config.cols, config.rows, seed, config.loopChance);
  state.player = { x: 0, y: 0, px: 0, py: 0, faceX: 1 };
  state.moving = false;
  state.queuedDir = null;
  state.explored = new Set();
  const far = farthestCell(state.maze, 0, 0);
  state.exit = { x: far.x, y: far.y };
  const spots = pickHidingSpots(
    state.maze, { x: 0, y: 0 }, [state.exit],
    1 + config.shards + config.flasks, seed,
  );
  state.keySpot = spots[0] || { x: state.maze.cols - 1, y: 0 };
  state.shards = spots.slice(1, 1 + config.shards)
    .map((spot) => ({ ...spot, taken: false }));
  state.flasks = spots.slice(1 + config.shards)
    .map((spot) => ({ ...spot, taken: false }));
  state.hasKey = false;
  state.trail = [];
  state.hintPath = [];
  state.hintUntil = 0;
  state.particles = [];
  state.steps = 0;
  state.hintsUsed = 0;
  state.oil = config.oil;
  if (!keepScore) state.score = 0;
  state.scoreAtLevelStart = state.score;
  const toKey = shortestPath(state.maze, 0, 0, state.keySpot.x, state.keySpot.y);
  const toDoor = shortestPath(
    state.maze, state.keySpot.x, state.keySpot.y, state.exit.x, state.exit.y,
  );
  state.par = Math.max(1, toKey.length - 1 + toDoor.length - 1);
  state.elapsedMs = 0;
  state.startedAt = performance.now();
  revealAround(0, 0, 3);
  updateLightRadius();
  setMessage(level === 1
    ? "The door is locked. Somewhere below, a brass key is waiting."
    : `Level ${level}: a deeper maze, thinner oil. Find the key.`);
  syncHud();
}

function updateLightRadius() {
  state.lightRadius = 1.7 + 2.9 * Math.max(0, Math.min(1, state.oil / 100));
}

function syncHud() {
  els["hud-level"].textContent = String(state.level);
  els["hud-time"].textContent = formatTime(state.elapsedMs);
  els["hud-steps"].textContent = String(state.steps);
  els["hud-par"].textContent = String(state.par);
  els["hud-key"].textContent = state.hasKey ? "in hand" : "not found";
  els["hud-key"].parentElement.classList.toggle("held", state.hasKey);
  els["hud-score"].textContent = String(state.score);
  const total = state.maze.cols * state.maze.rows;
  els["map-progress"].textContent =
    `${Math.round((state.explored.size / total) * 100)}% charted`;
  els["oil-label"].textContent = `${Math.max(0, Math.round(state.oil))}%`;
  els["oil-fill"].style.width = `${Math.max(0, Math.min(100, state.oil))}%`;
  els["oil-fill"].classList.toggle("low", state.oil < 28);
}

function showOverlay({ kicker, title, text, button, stats }) {
  els["overlay-kicker"].textContent = kicker;
  els["overlay-title"].textContent = title;
  els["overlay-text"].textContent = text;
  els["overlay-button"].textContent = button;
  const statsEl = els["overlay-stats"];
  statsEl.innerHTML = "";
  if (stats) {
    for (const [label, value] of stats) {
      const box = document.createElement("div");
      box.className = "stat";
      const span = document.createElement("span");
      span.textContent = label;
      const strong = document.createElement("strong");
      strong.textContent = value;
      box.append(span, strong);
      statsEl.append(box);
    }
    statsEl.classList.add("show");
  } else {
    statsEl.classList.remove("show");
  }
  els.overlay.classList.remove("hidden");
}

function hideOverlay() {
  els.overlay.classList.add("hidden");
}

function beginRun() {
  sound.ensureContext();
  sound.click();
  hideOverlay();
  state.screen = "playing";
  state.startedAt = performance.now() - state.elapsedMs;
}

function completeLevel() {
  state.screen = "complete";
  sound.win();
  burst(state.exit.x, state.exit.y, "#3fe08c", 42);
  burst(state.exit.x, state.exit.y, "#ffe9a8", 26);
  const timeBonus = Math.max(0, 600 - Math.floor(state.elapsedMs / 1000) * 4);
  const oilBonus = Math.round(state.oil) * 3;
  const stepBonus = Math.max(0, (state.par * 2 - state.steps) * 5);
  state.score += 500 + timeBonus + oilBonus + stepBonus;
  const stars = state.steps <= state.par * 1.25 ? 3
    : state.steps <= state.par * 1.8 ? 2 : 1;
  const best = Number(localStorage.getItem("lantern-deep-best") || 0);
  if (state.score > best) localStorage.setItem("lantern-deep-best", String(state.score));
  els["foot-best"].textContent = `Best escape: ${Math.max(best, state.score)}`;
  syncHud();
  showOverlay({
    kicker: `Level ${state.level} escaped`,
    title: "The door swings open",
    text: `${"★".repeat(stars)}${"☆".repeat(3 - stars)}  ` +
      `You charted ${Math.round((state.explored.size / (state.maze.cols * state.maze.rows)) * 100)}% ` +
      `of the maze in ${state.steps} steps (par ${state.par}). ` +
      `Bonuses: escape 500 · time ${timeBonus} · oil ${oilBonus} · route ${stepBonus}.`,
    button: `Descend to level ${state.level + 1}`,
    stats: [
      ["Time", formatTime(state.elapsedMs)],
      ["Steps", `${state.steps} / par ${state.par}`],
      ["Oil left", `${Math.max(0, Math.round(state.oil))}%`],
      ["Score", String(state.score)],
    ],
  });
}

function flameOut() {
  state.screen = "flameout";
  sound.flameOut();
  showOverlay({
    kicker: `Level ${state.level}`,
    title: "The flame dies",
    text: "Darkness takes the corridor. The chart you drew is still yours — " +
      "try the level again, waste fewer steps, and drink from every amber flask.",
    button: "Relight and retry",
    stats: [
      ["Time", formatTime(state.elapsedMs)],
      ["Steps", String(state.steps)],
      ["Charted", `${Math.round((state.explored.size / (state.maze.cols * state.maze.rows)) * 100)}%`],
      ["Score", String(state.score)],
    ],
  });
}

function arriveAtCell(x, y) {
  revealAround(x, y, 3);
  if (!state.hasKey && x === state.keySpot.x && y === state.keySpot.y) {
    state.hasKey = true;
    state.score += 250;
    sound.key();
    burst(x, y, "#ffd257", 30);
    setMessage("Brass key in hand. The green door will open now — follow your chart.");
  }
  for (const shard of state.shards) {
    if (!shard.taken && shard.x === x && shard.y === y) {
      shard.taken = true;
      state.score += 100;
      state.oil = Math.min(100, state.oil + 4);
      sound.shard();
      burst(x, y, "#53d8ee", 16);
      setMessage("Ember shard gathered: +100 score, a little more light.");
    }
  }
  for (const flask of state.flasks) {
    if (!flask.taken && flask.x === x && flask.y === y) {
      flask.taken = true;
      state.oil = Math.min(100, state.oil + 35);
      sound.oil();
      burst(x, y, "#ffb648", 20);
      setMessage("Oil flask: the lantern flares back to life.");
    }
  }
  if (x === state.exit.x && y === state.exit.y) {
    if (state.hasKey) {
      completeLevel();
    } else {
      sound.locked();
      state.shakeUntil = performance.now() + 180;
      setMessage("Locked. The keyhole is brass — the key must be somewhere in the deep.");
    }
  }
  updateLightRadius();
  syncHud();
}

function tryStep(dir, instant) {
  if (state.screen !== "playing" && !instant) return false;
  const { x, y } = state.player;
  if (dir.dx !== 0) state.player.faceX = dir.dx;
  if (!canStep(state.maze, x, y, dir)) {
    if (!instant) {
      sound.bump();
      state.shakeUntil = performance.now() + 150;
      setMessage("Stone. The wall does not care how brave you are.");
    }
    return false;
  }
  const config = levelConfig(state.level);
  state.trail.push({ x, y });
  if (state.trail.length > 90) state.trail.shift();
  state.steps += 1;
  state.oil -= config.oilPerStep;
  const nx = x + dir.dx;
  const ny = y + dir.dy;
  if (instant) {
    state.player.x = nx;
    state.player.y = ny;
    state.player.px = nx;
    state.player.py = ny;
    arriveAtCell(nx, ny);
  } else {
    state.moving = true;
    state.moveFrom = { x, y };
    state.moveTo = { x: nx, y: ny };
    state.moveStartedAt = performance.now();
    state.player.x = nx;
    state.player.y = ny;
    sound.step();
  }
  if (state.oil <= 0 && state.screen === "playing") {
    state.oil = 0;
    updateLightRadius();
    flameOut();
  }
  updateLightRadius();
  syncHud();
  return true;
}

function requestMove(dir) {
  if (state.screen !== "playing") return;
  if (state.moving) {
    state.queuedDir = dir;
    return;
  }
  tryStep(dir, false);
}

function useHint() {
  if (state.screen !== "playing") return;
  const target = state.hasKey ? state.exit : state.keySpot;
  state.hintPath = shortestPath(
    state.maze, state.player.x, state.player.y, target.x, target.y,
  );
  state.hintUntil = performance.now() + 3200;
  state.hintsUsed += 1;
  state.score = Math.max(state.scoreAtLevelStart, state.score - 50);
  sound.hint();
  setMessage(state.hasKey
    ? "A cold blue trail winds toward the green door."
    : "A cold blue trail winds toward the brass key.");
  syncHud();
}

function togglePause() {
  if (state.screen === "playing") {
    state.screen = "paused";
    state.pausedAt = performance.now();
    showOverlay({
      kicker: `Level ${state.level}`,
      title: "Paused",
      text: "The lantern waits. Your chart, oil and time are exactly as you left them.",
      button: "Keep walking",
      stats: [
        ["Time", formatTime(state.elapsedMs)],
        ["Steps", String(state.steps)],
        ["Oil", `${Math.max(0, Math.round(state.oil))}%`],
      ],
    });
  } else if (state.screen === "paused") {
    state.screen = "playing";
    state.startedAt += performance.now() - state.pausedAt;
    hideOverlay();
  }
}

function restartLevel() {
  state.score = state.scoreAtLevelStart;
  startLevel(state.level, true);
  state.screen = "playing";
  hideOverlay();
  sound.click();
}

const KEY_DIRS = {
  ArrowNorth: 0, KeyW: 0, ArrowUp: 0,
  ArrowEast: 1, KeyD: 1, ArrowRight: 1,
  ArrowSouth: 2, KeyS: 2, ArrowDown: 2,
  ArrowWest: 3, KeyA: 3, ArrowLeft: 3,
};

window.addEventListener("keydown", (event) => {
  if (event.code in KEY_DIRS) {
    event.preventDefault();
    if (state.screen === "title") beginRun();
    requestMove(DIRS[KEY_DIRS[event.code]]);
  } else if (event.code === "KeyH") {
    useHint();
  } else if (event.code === "KeyP" || event.code === "Escape") {
    togglePause();
  } else if (event.code === "KeyR") {
    if (state.screen === "playing" || state.screen === "paused") restartLevel();
  } else if (event.code === "Enter" || event.code === "Space") {
    if (state.screen !== "playing") els["overlay-button"].click();
  }
});

board.addEventListener("pointerdown", (event) => {
  if (state.screen === "title") {
    beginRun();
    return;
  }
  if (state.screen !== "playing") return;
  const rect = board.getBoundingClientRect();
  const scaleX = board.width / rect.width;
  const scaleY = board.height / rect.height;
  const geo = boardGeometry(board.width, board.height, state.maze);
  const clickX = (event.clientX - rect.left) * scaleX;
  const clickY = (event.clientY - rect.top) * scaleY;
  const cellX = Math.floor((clickX - geo.originX) / geo.cell);
  const cellY = Math.floor((clickY - geo.originY) / geo.cell);
  const dx = cellX - state.player.x;
  const dy = cellY - state.player.y;
  if (dx === 0 && dy === 0) return;
  const dir = Math.abs(dx) >= Math.abs(dy)
    ? DIRS[dx > 0 ? 1 : 3]
    : DIRS[dy > 0 ? 2 : 0];
  requestMove(dir);
});

els["overlay-button"].addEventListener("click", () => {
  if (state.screen === "complete") {
    const next = state.level + 1;
    startLevel(next, true);
    state.screen = "playing";
    hideOverlay();
    sound.click();
  } else if (state.screen === "flameout") {
    restartLevel();
  } else if (state.screen === "paused") {
    togglePause();
  } else {
    beginRun();
  }
});
document.getElementById("btn-hint").addEventListener("click", useHint);
document.getElementById("btn-restart").addEventListener("click", () => {
  if (state.screen !== "title") restartLevel();
});
document.getElementById("btn-pause").addEventListener("click", togglePause);
document.getElementById("btn-sound").addEventListener("click", (event) => {
  sound.enabled = !sound.enabled;
  event.target.textContent = sound.enabled ? "Sound: on" : "Sound: off";
  if (sound.enabled) sound.click();
});

// Demo walk: ?level=2&seed=7&walk=24 replays real steps along the true route
// (key first, then door) so a screenshot can show a run mid-exploration.
function demoWalk(stepCount) {
  state.screen = "playing";
  hideOverlay();
  let remaining = stepCount;
  while (remaining > 0 && state.screen === "playing") {
    const target = state.hasKey ? state.exit : state.keySpot;
    const path = shortestPath(
      state.maze, state.player.x, state.player.y, target.x, target.y,
    );
    if (path.length < 2) break;
    const next = path[1];
    const dir = DIRS.find(
      (d) => state.player.x + d.dx === next.x && state.player.y + d.dy === next.y,
    );
    if (!dir || !tryStep(dir, true)) break;
    state.elapsedMs = state.steps * 1450;
    remaining -= 1;
  }
  state.particles = [];
  state.elapsedMs = state.steps * 1450;
  state.startedAt = performance.now() - state.elapsedMs;
  if (params.get("hint") === "1" && state.screen === "playing") useHint();
  syncHud();
}

function frame(now) {
  if (state.screen === "playing") {
    state.elapsedMs = now - state.startedAt;
    els["hud-time"].textContent = formatTime(state.elapsedMs);
  }
  if (state.moving) {
    const t = Math.min(1, (now - state.moveStartedAt) / 115);
    const ease = 1 - (1 - t) * (1 - t);
    state.player.px = state.moveFrom.x + (state.moveTo.x - state.moveFrom.x) * ease;
    state.player.py = state.moveFrom.y + (state.moveTo.y - state.moveFrom.y) * ease;
    if (t >= 1) {
      state.moving = false;
      state.player.px = state.moveTo.x;
      state.player.py = state.moveTo.y;
      arriveAtCell(state.moveTo.x, state.moveTo.y);
      if (state.queuedDir && state.screen === "playing") {
        const dir = state.queuedDir;
        state.queuedDir = null;
        tryStep(dir, false);
      }
    }
  }
  state.particles = state.particles.filter((particle) => particle.life > 0);
  for (const particle of state.particles) {
    particle.x += particle.vx;
    particle.y += particle.vy;
    particle.life -= 0.022;
  }
  drawBoard(boardCtx, board.width, board.height, state, now);
  drawMinimap(minimapCtx, minimap.width, minimap.height, state, now);
  requestAnimationFrame(frame);
}

const best = Number(localStorage.getItem("lantern-deep-best") || 0);
if (best > 0) els["foot-best"].textContent = `Best escape: ${best}`;
startLevel(Math.max(1, Number(params.get("level")) || 1), false);
if (params.has("walk")) {
  demoWalk(Math.max(0, Number(params.get("walk")) || 0));
}
requestAnimationFrame(frame);
