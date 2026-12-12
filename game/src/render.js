// Canvas rendering for Lantern Deep: the lantern-lit maze board and the
// chart (minimap) that fills in as the player explores.
// Everything is drawn with shapes and gradients; there are no image assets.

import { cellIndex } from "./maze.js";

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return ((h * 1274126177) >>> 0) / 4294967295;
}

export function boardGeometry(width, height, maze) {
  const cell = Math.floor(Math.min(width / maze.cols, height / maze.rows));
  return {
    cell,
    originX: Math.round((width - cell * maze.cols) / 2),
    originY: Math.round((height - cell * maze.rows) / 2),
  };
}

function cellCenter(geo, x, y) {
  return { cx: geo.originX + (x + 0.5) * geo.cell, cy: geo.originY + (y + 0.5) * geo.cell };
}

function drawFloor(ctx, geo, maze, explored) {
  for (const cell of maze.cells) {
    const px = geo.originX + cell.x * geo.cell;
    const py = geo.originY + cell.y * geo.cell;
    const seen = explored.has(cellIndex(maze, cell.x, cell.y));
    if (!seen) {
      ctx.fillStyle = "#0a1712";
      ctx.fillRect(px, py, geo.cell, geo.cell);
      continue;
    }
    const checker = (cell.x + cell.y) % 2 === 0;
    ctx.fillStyle = checker ? "#35634c" : "#2b5540";
    ctx.fillRect(px, py, geo.cell, geo.cell);
    // Stone speckles, fixed per cell so the floor never shimmers.
    ctx.fillStyle = "rgba(255, 240, 200, 0.07)";
    for (let i = 0; i < 3; i += 1) {
      const sx = px + 4 + hash2(cell.x * 3 + i, cell.y) * (geo.cell - 8);
      const sy = py + 4 + hash2(cell.x, cell.y * 3 + i) * (geo.cell - 8);
      ctx.fillRect(sx, sy, 2.4, 2.4);
    }
    ctx.strokeStyle = "rgba(6, 18, 13, 0.35)";
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, geo.cell - 1, geo.cell - 1);
  }
}

function drawWalls(ctx, geo, maze, explored) {
  const thick = Math.max(5, geo.cell * 0.17);
  for (const cell of maze.cells) {
    const seen = explored.has(cellIndex(maze, cell.x, cell.y));
    const px = geo.originX + cell.x * geo.cell;
    const py = geo.originY + cell.y * geo.cell;
    const segments = [];
    if (cell.walls.n) segments.push([px, py, geo.cell, thick]);
    if (cell.walls.s) segments.push([px, py + geo.cell - thick, geo.cell, thick]);
    if (cell.walls.w) segments.push([px, py, thick, geo.cell]);
    if (cell.walls.e) segments.push([px + geo.cell - thick, py, thick, geo.cell]);
    for (const [sx, sy, sw, sh] of segments) {
      ctx.fillStyle = seen ? "#0e2a20" : "#081410";
      ctx.fillRect(sx, sy, sw, sh);
      if (seen) {
        ctx.fillStyle = "#3d7a5c";
        if (sw > sh) ctx.fillRect(sx, sy, sw, Math.max(2, thick * 0.38));
        else ctx.fillRect(sx, sy, Math.max(2, thick * 0.38), sh);
        ctx.fillStyle = "rgba(190, 255, 214, 0.16)";
        if (sw > sh) ctx.fillRect(sx, sy, sw, 1.6);
        else ctx.fillRect(sx, sy, 1.6, sh);
      }
    }
  }
  // Outer rim so the maze reads as one carved block of stone.
  ctx.strokeStyle = "#4c8a68";
  ctx.lineWidth = 3;
  ctx.strokeRect(
    geo.originX - 1.5, geo.originY - 1.5,
    geo.cell * maze.cols + 3, geo.cell * maze.rows + 3,
  );
}

function drawDoor(ctx, geo, state, now) {
  const { cx, cy } = cellCenter(geo, state.exit.x, state.exit.y);
  const s = geo.cell;
  const pulse = 0.75 + 0.25 * Math.sin(now / 380);
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, s * 1.15);
  glow.addColorStop(0, `rgba(63, 224, 140, ${0.5 * pulse})`);
  glow.addColorStop(1, "rgba(63, 224, 140, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(cx - s * 1.2, cy - s * 1.2, s * 2.4, s * 2.4);
  // Arched door slab.
  const w = s * 0.58;
  const h = s * 0.78;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, cy + h / 2);
  ctx.lineTo(cx - w / 2, cy - h / 6);
  ctx.arc(cx, cy - h / 6, w / 2, Math.PI, 0);
  ctx.lineTo(cx + w / 2, cy + h / 2);
  ctx.closePath();
  const slab = ctx.createLinearGradient(cx, cy - h / 2, cx, cy + h / 2);
  slab.addColorStop(0, state.hasKey ? "#57f2a2" : "#2e9e68");
  slab.addColorStop(1, "#0f5c38");
  ctx.fillStyle = slab;
  ctx.fill();
  ctx.strokeStyle = "#d9ffe9";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = "rgba(6, 40, 24, 0.55)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx, cy - h / 2 + 3);
  ctx.lineTo(cx, cy + h / 2 - 2);
  ctx.stroke();
  // Keyhole: amber while locked, open light once the key is held.
  ctx.fillStyle = state.hasKey ? "#fff7cf" : "#ffb648";
  ctx.beginPath();
  ctx.arc(cx, cy + s * 0.05, s * 0.085, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(cx - s * 0.035, cy + s * 0.05, s * 0.07, s * 0.16);
  drawLabel(ctx, cx, cy - s * 0.62, state.hasKey ? "EXIT · OPEN" : "EXIT · LOCKED");
}

function drawLabel(ctx, cx, cy, text) {
  ctx.font = "700 10px 'Avenir Next', 'Segoe UI', sans-serif";
  const w = ctx.measureText(text).width + 12;
  ctx.fillStyle = "rgba(4, 16, 11, 0.78)";
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, cy - 9, w, 17, 8);
  ctx.fill();
  ctx.fillStyle = "#b9ffd8";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, cx, cy);
}

function drawKey(ctx, geo, spot, now) {
  const { cx, cy } = cellCenter(geo, spot.x, spot.y);
  const bob = Math.sin(now / 300) * geo.cell * 0.05;
  const s = geo.cell;
  const glow = ctx.createRadialGradient(cx, cy + bob, 2, cx, cy + bob, s * 0.85);
  glow.addColorStop(0, "rgba(255, 200, 80, 0.55)");
  glow.addColorStop(1, "rgba(255, 200, 80, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(cx - s, cy - s + bob, s * 2, s * 2);
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.rotate(-0.6);
  ctx.strokeStyle = "#ffd257";
  ctx.lineWidth = Math.max(3, s * 0.09);
  ctx.beginPath();
  ctx.arc(-s * 0.16, 0, s * 0.15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-s * 0.02, 0);
  ctx.lineTo(s * 0.34, 0);
  ctx.moveTo(s * 0.2, 0);
  ctx.lineTo(s * 0.2, s * 0.15);
  ctx.moveTo(s * 0.33, 0);
  ctx.lineTo(s * 0.33, s * 0.19);
  ctx.stroke();
  ctx.restore();
  drawLabel(ctx, cx, cy - s * 0.58, "BRASS KEY");
}

function drawShard(ctx, geo, shard, now) {
  const { cx, cy } = cellCenter(geo, shard.x, shard.y);
  const s = geo.cell * (0.2 + 0.03 * Math.sin(now / 260 + shard.x));
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.PI / 4);
  const grad = ctx.createLinearGradient(-s, -s, s, s);
  grad.addColorStop(0, "#d8fdff");
  grad.addColorStop(1, "#1fa8c9");
  ctx.fillStyle = grad;
  ctx.fillRect(-s / 2, -s / 2, s, s);
  ctx.strokeStyle = "rgba(220, 255, 255, 0.85)";
  ctx.lineWidth = 1.4;
  ctx.strokeRect(-s / 2, -s / 2, s, s);
  ctx.restore();
}

function drawFlask(ctx, geo, flask, now) {
  const { cx, cy } = cellCenter(geo, flask.x, flask.y);
  const s = geo.cell;
  const flicker = 0.8 + 0.2 * Math.sin(now / 170 + flask.y * 2);
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, s * 0.7);
  glow.addColorStop(0, `rgba(255, 170, 60, ${0.45 * flicker})`);
  glow.addColorStop(1, "rgba(255, 170, 60, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(cx - s * 0.8, cy - s * 0.8, s * 1.6, s * 1.6);
  ctx.fillStyle = "#8a5410";
  ctx.fillRect(cx - s * 0.07, cy - s * 0.3, s * 0.14, s * 0.14);
  ctx.beginPath();
  ctx.roundRect(cx - s * 0.17, cy - s * 0.18, s * 0.34, s * 0.44, s * 0.1);
  const oil = ctx.createLinearGradient(cx, cy - s * 0.18, cx, cy + s * 0.26);
  oil.addColorStop(0, "#ffc46b");
  oil.addColorStop(1, "#c96a12");
  ctx.fillStyle = oil;
  ctx.fill();
  ctx.strokeStyle = "#ffe2a8";
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function drawTrailAndHint(ctx, geo, state, now) {
  ctx.fillStyle = "rgba(255, 226, 168, 0.28)";
  for (const print of state.trail) {
    const { cx, cy } = cellCenter(geo, print.x, print.y);
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(2, geo.cell * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
  if (state.hintPath.length > 1 && now < state.hintUntil) {
    for (let i = 1; i < state.hintPath.length; i += 1) {
      const step = state.hintPath[i];
      const { cx, cy } = cellCenter(geo, step.x, step.y);
      const pulse = 0.55 + 0.45 * Math.sin(now / 160 - i * 0.7);
      ctx.fillStyle = `rgba(125, 216, 255, ${0.35 + 0.5 * pulse})`;
      ctx.beginPath();
      ctx.arc(cx, cy, geo.cell * 0.13, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPlayer(ctx, geo, state, now) {
  const px = geo.originX + (state.player.px + 0.5) * geo.cell;
  const py = geo.originY + (state.player.py + 0.5) * geo.cell;
  const s = geo.cell;
  const bob = state.moving ? Math.abs(Math.sin(now / 70)) * s * 0.06 : Math.sin(now / 500) * s * 0.02;
  // Cloak.
  ctx.beginPath();
  ctx.ellipse(px, py + s * 0.16 - bob, s * 0.3, s * 0.34, 0, 0, Math.PI * 2);
  const cloak = ctx.createLinearGradient(px, py - s * 0.3, px, py + s * 0.5);
  cloak.addColorStop(0, "#b3541e");
  cloak.addColorStop(1, "#6e2f0e");
  ctx.fillStyle = cloak;
  ctx.fill();
  ctx.strokeStyle = "#ffd9a0";
  ctx.lineWidth = 1.8;
  ctx.stroke();
  // Hood and face.
  ctx.beginPath();
  ctx.arc(px, py - s * 0.14 - bob, s * 0.21, 0, Math.PI * 2);
  ctx.fillStyle = "#8a3f14";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(px + state.player.faceX * s * 0.05, py - s * 0.12 - bob, s * 0.13, 0, Math.PI * 2);
  ctx.fillStyle = "#f2c894";
  ctx.fill();
  ctx.fillStyle = "#2a1802";
  const eyeY = py - s * 0.14 - bob;
  ctx.beginPath();
  ctx.arc(px - s * 0.05 + state.player.faceX * s * 0.05, eyeY, 1.8, 0, Math.PI * 2);
  ctx.arc(px + s * 0.05 + state.player.faceX * s * 0.05, eyeY, 1.8, 0, Math.PI * 2);
  ctx.fill();
  // The lantern itself, held out to one side.
  const lx = px + s * 0.34;
  const ly = py + s * 0.1 - bob;
  const flame = 0.85 + 0.15 * Math.sin(now / 90);
  const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, s * 0.55);
  glow.addColorStop(0, `rgba(255, 230, 160, ${0.95 * flame})`);
  glow.addColorStop(0.4, "rgba(255, 182, 72, 0.55)");
  glow.addColorStop(1, "rgba(255, 182, 72, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(lx - s * 0.6, ly - s * 0.6, s * 1.2, s * 1.2);
  ctx.strokeStyle = "#2a1802";
  ctx.lineWidth = 2;
  ctx.strokeRect(lx - s * 0.09, ly - s * 0.12, s * 0.18, s * 0.24);
  ctx.fillStyle = "#ffe9a8";
  ctx.fillRect(lx - s * 0.06, ly - s * 0.09, s * 0.12, s * 0.18);
}

function drawParticles(ctx, geo, state) {
  for (const particle of state.particles) {
    const px = geo.originX + (particle.x + 0.5) * geo.cell;
    const py = geo.originY + (particle.y + 0.5) * geo.cell;
    ctx.globalAlpha = Math.max(0, particle.life);
    ctx.fillStyle = particle.colour;
    ctx.beginPath();
    ctx.arc(px, py, particle.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawBoard(ctx, width, height, state, now) {
  const geo = boardGeometry(width, height, state.maze);
  ctx.save();
  if (state.shakeUntil > now) {
    const shake = (state.shakeUntil - now) / 180;
    ctx.translate(Math.sin(now / 18) * 4 * shake, Math.cos(now / 23) * 3 * shake);
  }
  const backdrop = ctx.createRadialGradient(
    width / 2, height / 2, 80, width / 2, height / 2, width * 0.72,
  );
  backdrop.addColorStop(0, "#10241c");
  backdrop.addColorStop(1, "#050d0a");
  ctx.fillStyle = backdrop;
  ctx.fillRect(-8, -8, width + 16, height + 16);

  drawFloor(ctx, geo, state.maze, state.explored);
  drawTrailAndHint(ctx, geo, state, now);
  for (const shard of state.shards) if (!shard.taken) drawShard(ctx, geo, shard, now);
  for (const flask of state.flasks) if (!flask.taken) drawFlask(ctx, geo, flask, now);
  if (!state.hasKey) drawKey(ctx, geo, state.keySpot, now);
  drawDoor(ctx, geo, state, now);
  drawWalls(ctx, geo, state.maze, state.explored);

  // Lantern darkness: clear near the player, deep shadow at the edges.
  // Explored stone stays faintly readable through it, like memory.
  const px = geo.originX + (state.player.px + 0.5) * geo.cell;
  const py = geo.originY + (state.player.py + 0.5) * geo.cell;
  const light = state.lightRadius * geo.cell *
    (1 + 0.03 * Math.sin(now / 130) + 0.02 * Math.sin(now / 47));
  const darkness = ctx.createRadialGradient(px, py, light * 0.25, px, py, light);
  darkness.addColorStop(0, "rgba(3, 10, 8, 0)");
  darkness.addColorStop(0.55, "rgba(3, 10, 8, 0.08)");
  darkness.addColorStop(0.82, "rgba(3, 10, 8, 0.42)");
  darkness.addColorStop(1, "rgba(2, 7, 5, 0.68)");
  ctx.fillStyle = darkness;
  ctx.fillRect(-8, -8, width + 16, height + 16);

  // Warm tint inside the lantern's reach.
  const warmth = ctx.createRadialGradient(px, py, 4, px, py, light * 0.8);
  warmth.addColorStop(0, "rgba(255, 190, 90, 0.20)");
  warmth.addColorStop(1, "rgba(255, 190, 90, 0)");
  ctx.fillStyle = warmth;
  ctx.fillRect(px - light, py - light, light * 2, light * 2);

  // Charted landmarks stay findable through the dark once discovered.
  const exitSeen = state.explored.has(cellIndex(state.maze, state.exit.x, state.exit.y));
  if (exitSeen || state.hasKey) drawDoor(ctx, geo, state, now);
  const keySeen = state.explored.has(cellIndex(state.maze, state.keySpot.x, state.keySpot.y));
  if (!state.hasKey && keySeen) drawKey(ctx, geo, state.keySpot, now);

  drawParticles(ctx, geo, state);
  drawPlayer(ctx, geo, state, now);
  ctx.restore();
  return geo;
}

export function drawMinimap(ctx, width, height, state, now) {
  const { maze, explored } = state;
  ctx.fillStyle = "#08130f";
  ctx.fillRect(0, 0, width, height);
  const cell = Math.min(width / maze.cols, height / maze.rows);
  const ox = (width - cell * maze.cols) / 2;
  const oy = (height - cell * maze.rows) / 2;
  for (const mazeCell of maze.cells) {
    const seen = explored.has(cellIndex(maze, mazeCell.x, mazeCell.y));
    if (!seen) continue;
    const px = ox + mazeCell.x * cell;
    const py = oy + mazeCell.y * cell;
    ctx.fillStyle = "#2c5c44";
    ctx.fillRect(px, py, cell, cell);
    ctx.strokeStyle = "#0a1f16";
    ctx.lineWidth = Math.max(1.4, cell * 0.16);
    ctx.beginPath();
    if (mazeCell.walls.n) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
    if (mazeCell.walls.s) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
    if (mazeCell.walls.w) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
    if (mazeCell.walls.e) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
    ctx.stroke();
  }
  const marker = (spot, colour, radius) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(ox + (spot.x + 0.5) * cell, oy + (spot.y + 0.5) * cell, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,0.6)";
    ctx.lineWidth = 1;
    ctx.stroke();
  };
  for (const shard of state.shards) {
    if (!shard.taken && explored.has(cellIndex(maze, shard.x, shard.y))) {
      marker(shard, "#53d8ee", Math.max(2, cell * 0.16));
    }
  }
  if (!state.hasKey && explored.has(cellIndex(maze, state.keySpot.x, state.keySpot.y))) {
    marker(state.keySpot, "#ffd257", Math.max(3, cell * 0.24));
  }
  if (explored.has(cellIndex(maze, state.exit.x, state.exit.y)) || state.hasKey) {
    marker(state.exit, "#3fe08c", Math.max(3.4, cell * 0.27));
  }
  const pulse = 1 + 0.25 * Math.sin(now / 240);
  marker(state.player, "#ffb648", Math.max(3.2, cell * 0.24) * pulse);
  ctx.strokeStyle = "#35684e";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(ox - 1, oy - 1, cell * maze.cols + 2, cell * maze.rows + 2);
}
