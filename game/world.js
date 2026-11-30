// world.js — the floating ember-isle: terrain, resource nodes, day/night cycle, ash weather.
// Ember Hollow sits on a meadow island at the edge of a dying volcano: green grass,
// black ember-rock, glowing vents, and ash that drifts down from a red sky.

export const WORLD_W = 2400;
export const WORLD_H = 1800;
export const DAY_LENGTH = 90; // seconds per full day/night cycle

// Deterministic seeded random so every fresh run grows the same island.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// One resource node: a tree, rock, berry bush or mushroom patch.
export class ResourceNode {
  constructor(kind, x, y, rng) {
    this.kind = kind; // 'tree' | 'rock' | 'bush' | 'mushroom'
    this.x = x; this.y = y;
    this.maxHits = kind === 'tree' ? 3 : kind === 'rock' ? 3 : kind === 'bush' ? 2 : 1;
    this.hits = this.maxHits;
    this.regrow = 0; // seconds until it regrows after depletion
    this.sway = rng() * Math.PI * 2;
    this.size = 0.85 + rng() * 0.4;
  }
  get depleted() { return this.hits <= 0; }
  harvest() {
    if (this.depleted) return null;
    this.hits--;
    if (this.hits <= 0) this.regrow = 22;
    return this.kind === 'tree' ? 'wood'
      : this.kind === 'rock' ? 'stone'
      : this.kind === 'bush' ? 'berry' : 'mushroom';
  }
  update(dt) {
    if (this.depleted) {
      this.regrow -= dt;
      if (this.regrow <= 0) this.hits = this.maxHits;
    }
  }
}

// A glowing volcanic vent: warm to stand near, pretty to look at.
export class EmberVent {
  constructor(x, y, rng) {
    this.x = x; this.y = y;
    this.r = 26 + rng() * 18;
    this.phase = rng() * Math.PI * 2;
  }
}

export function createWorld(seed = 20261130) {
  const rng = mulberry32(seed);
  const world = {
    seed,
    nodes: [],
    vents: [],
    flowers: [],
    embers: [], // drifting ash/ember particles
    time: 6, // seconds into the current day (0..DAY_LENGTH); 0 = 06:00 dawn
    day: 1,
    daylight: 1,
  };
  // Scatter resource nodes, keeping the spawn clearing in the middle free.
  const kinds = ['tree', 'tree', 'tree', 'rock', 'rock', 'bush', 'bush', 'mushroom'];
  for (let i = 0; i < 150; i++) {
    const kind = kinds[i % kinds.length];
    const x = 90 + rng() * (WORLD_W - 180);
    const y = 90 + rng() * (WORLD_H - 180);
    if (Math.hypot(x - WORLD_W / 2, y - WORLD_H / 2) < 190) continue;
    world.nodes.push(new ResourceNode(kind, x, y, rng));
  }
  for (let i = 0; i < 7; i++) {
    world.vents.push(new EmberVent(120 + rng() * (WORLD_W - 240), 120 + rng() * (WORLD_H - 240), rng));
  }
  for (let i = 0; i < 90; i++) {
    world.flowers.push({ x: rng() * WORLD_W, y: rng() * WORLD_H, c: ['#ff8fb0', '#ffd76a', '#c9a0ff'][i % 3], s: 2 + rng() * 2 });
  }
  for (let i = 0; i < 70; i++) {
    world.embers.push({ x: rng() * WORLD_W, y: rng() * WORLD_H, vy: 12 + rng() * 26, vx: (rng() - 0.5) * 18, s: 1 + rng() * 2.4, hot: rng() < 0.5 });
  }
  return world;
}

// Advance the clock; returns true when a new day dawns.
export function advanceDayNight(world, dt) {
  world.time += dt;
  let dawned = false;
  if (world.time >= DAY_LENGTH) {
    world.time -= DAY_LENGTH;
    world.day++;
    dawned = true;
  }
  // daylight: 1 through the morning/afternoon, dusk, 0 through the night, dawn.
  const f = world.time / DAY_LENGTH;
  if (f < 0.52) world.daylight = 1;
  else if (f < 0.64) world.daylight = 1 - smoothstep(0.52, 0.64, f);
  else if (f < 0.9) world.daylight = 0;
  else world.daylight = smoothstep(0.9, 1, f);
  return dawned;
}

export function phaseName(world) {
  const f = world.time / DAY_LENGTH;
  if (f < 0.12) return 'Dawn — the isle wakes';
  if (f < 0.52) return 'Day — gather while it is light';
  if (f < 0.64) return 'Dusk — build your fire NOW';
  if (f < 0.9) return 'Night — the ash hounds hunt';
  return 'First light — you survived the night';
}

export function clockText(world) {
  // 06:00 at t=0, a full cycle is one 24h day.
  const hours = (6 + (world.time / DAY_LENGTH) * 24) % 24;
  const h = Math.floor(hours);
  const m = Math.floor((hours - h) * 60);
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}

export function nearestNode(world, x, y, maxDist) {
  let best = null; let bestD = maxDist;
  for (const n of world.nodes) {
    if (n.depleted) continue;
    const d = Math.hypot(n.x - x, n.y - y);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

export function drawWorld(ctx, world, cam, player, campfires, hounds, floaters, t) {
  const W = WORLD_W, H = WORLD_H;
  // --- ground: meadow gradient with scorched patches near the volcano edge ---
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#4a6b2f');
  g.addColorStop(0.55, '#3d5c28');
  g.addColorStop(1, '#54402a');
  ctx.fillStyle = g;
  ctx.fillRect(cam.x - 20, cam.y - 20, 1320, 760);
  // scorched patches
  ctx.fillStyle = 'rgba(40,26,14,0.35)';
  for (let i = 0; i < 14; i++) {
    const px = ((i * 733) % W), py = ((i * 991) % H);
    ctx.beginPath(); ctx.ellipse(px, py, 120 + (i % 5) * 40, 70 + (i % 3) * 30, i, 0, Math.PI * 2); ctx.fill();
  }
  // grass tufts
  ctx.strokeStyle = 'rgba(120,170,70,0.5)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 260; i++) {
    const px = ((i * 137) % W), py = ((i * 251) % H);
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - 3, py - 7); ctx.moveTo(px + 3, py); ctx.lineTo(px + 5, py - 6); ctx.stroke();
  }
  // flowers
  for (const f of world.flowers) {
    ctx.fillStyle = f.c;
    ctx.beginPath(); ctx.arc(f.x, f.y, f.s, 0, Math.PI * 2); ctx.fill();
  }
  // island edge: the meadow falls away into glowing lava haze
  ctx.strokeStyle = '#ff7b24';
  ctx.lineWidth = 10;
  ctx.strokeRect(6, 6, W - 12, H - 12);
  ctx.strokeStyle = 'rgba(255,123,36,0.35)';
  ctx.lineWidth = 26;
  ctx.strokeRect(14, 14, W - 28, H - 28);

  // ember vents
  for (const v of world.vents) {
    const pulse = 0.7 + 0.3 * Math.sin(t * 2 + v.phase);
    const vg = ctx.createRadialGradient(v.x, v.y, 2, v.x, v.y, v.r * 1.8 * pulse);
    vg.addColorStop(0, 'rgba(255,180,60,0.85)');
    vg.addColorStop(0.5, 'rgba(255,90,20,0.4)');
    vg.addColorStop(1, 'rgba(255,90,20,0)');
    ctx.fillStyle = vg;
    ctx.beginPath(); ctx.arc(v.x, v.y, v.r * 1.8 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1c1210';
    ctx.beginPath(); ctx.arc(v.x, v.y, v.r * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff9d2e';
    ctx.beginPath(); ctx.arc(v.x, v.y, v.r * 0.3 * pulse, 0, Math.PI * 2); ctx.fill();
  }

  // resource nodes
  for (const n of world.nodes) drawNode(ctx, n, t);
  // campfires
  for (const c of campfires) drawCampfire(ctx, c, t);
  // floating pickup texts
  ctx.font = 'bold 16px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  for (const f of floaters) {
    ctx.globalAlpha = Math.max(0, f.life / f.max);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y - (f.max - f.life) * 30);
  }
  ctx.globalAlpha = 1;
}

export function drawNode(ctx, n, t) {
  if (n.depleted) {
    // a stump / empty patch while it regrows
    ctx.fillStyle = '#5a4630';
    ctx.beginPath(); ctx.arc(n.x, n.y, 8, 0, Math.PI * 2); ctx.fill();
    return;
  }
  const sway = Math.sin(t * 1.2 + n.sway) * 2;
  if (n.kind === 'tree') {
    ctx.fillStyle = '#5a3a1e';
    ctx.fillRect(n.x - 5, n.y - 6, 10, 26);
    ctx.fillStyle = '#2f6b2a';
    ctx.beginPath(); ctx.arc(n.x + sway, n.y - 26, 24 * n.size, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3f8a35';
    ctx.beginPath(); ctx.arc(n.x - 8 + sway, n.y - 34, 14 * n.size, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff8c2e';
    ctx.beginPath(); ctx.arc(n.x + 10 + sway, n.y - 30, 4, 0, Math.PI * 2); ctx.fill();
  } else if (n.kind === 'rock') {
    ctx.fillStyle = '#7d7d88';
    ctx.beginPath(); ctx.ellipse(n.x, n.y, 22 * n.size, 16 * n.size, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#9a9aa5';
    ctx.beginPath(); ctx.ellipse(n.x - 5, n.y - 5, 12 * n.size, 8 * n.size, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff9d2e';
    ctx.beginPath(); ctx.arc(n.x + 8, n.y - 6, 3, 0, Math.PI * 2); ctx.fill();
  } else if (n.kind === 'bush') {
    ctx.fillStyle = '#2a5c26';
    ctx.beginPath(); ctx.arc(n.x, n.y, 18 * n.size, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e23b6e';
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + n.sway;
      ctx.beginPath(); ctx.arc(n.x + Math.cos(a) * 11, n.y + Math.sin(a) * 9 - 2, 4.5, 0, Math.PI * 2); ctx.fill();
    }
  } else { // mushroom
    ctx.fillStyle = '#e8ddc0';
    ctx.fillRect(n.x - 3, n.y - 2, 6, 12);
    ctx.fillStyle = '#d94f3d';
    ctx.beginPath(); ctx.arc(n.x, n.y - 2, 11 * n.size, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(n.x - 4, n.y - 7, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(n.x + 4, n.y - 9, 2, 0, Math.PI * 2); ctx.fill();
  }
}

export function drawCampfire(ctx, c, t) {
  // stone ring
  ctx.fillStyle = '#8a8a92';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(c.x + Math.cos(a) * 22, c.y + Math.sin(a) * 16, 6, 0, Math.PI * 2); ctx.fill();
  }
  // logs
  ctx.strokeStyle = '#5a3a1e';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(c.x - 12, c.y + 6); ctx.lineTo(c.x + 12, c.y - 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(c.x + 12, c.y + 6); ctx.lineTo(c.x - 12, c.y - 4); ctx.stroke();
  // flame
  const flick = 1 + 0.18 * Math.sin(t * 9 + c.x) + 0.1 * Math.sin(t * 17);
  const fg = ctx.createRadialGradient(c.x, c.y - 8, 2, c.x, c.y - 8, 30 * flick);
  fg.addColorStop(0, 'rgba(255,240,150,0.95)');
  fg.addColorStop(0.45, 'rgba(255,150,40,0.85)');
  fg.addColorStop(1, 'rgba(255,60,10,0)');
  ctx.fillStyle = fg;
  ctx.beginPath(); ctx.arc(c.x, c.y - 8, 30 * flick, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffe9a0';
  ctx.beginPath();
  ctx.ellipse(c.x, c.y - 12, 7 * flick, 13 * flick, 0, 0, Math.PI * 2);
  ctx.fill();
}

// Darkness + light pools, drawn after everything else. One cached offscreen canvas,
// reused every frame so the night pass costs no allocation.
let nightCanvas = null;
export function drawNightOverlay(ctx, world, cam, player, campfires, w, h) {
  const dark = 1 - world.daylight;
  if (dark <= 0.02) return;
  if (!nightCanvas) nightCanvas = document.createElement('canvas');
  if (nightCanvas.width !== w || nightCanvas.height !== h) {
    nightCanvas.width = w; nightCanvas.height = h;
  }
  const off = nightCanvas;
  const o = off.getContext('2d');
  o.setTransform(1, 0, 0, 1, 0, 0);
  o.globalCompositeOperation = 'source-over';
  o.clearRect(0, 0, w, h);
  o.fillStyle = `rgba(8,10,34,${0.78 * dark})`;
  o.fillRect(0, 0, w, h);
  o.globalCompositeOperation = 'destination-out';
  const punch = (sx, sy, r) => {
    const g = o.createRadialGradient(sx, sy, 4, sx, sy, r);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.7, 'rgba(0,0,0,0.75)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    o.fillStyle = g;
    o.beginPath(); o.arc(sx, sy, r, 0, Math.PI * 2); o.fill();
  };
  // the wanderer carries a small lantern glow
  punch(player.x - cam.x, player.y - cam.y, 110);
  for (const c of campfires) {
    punch(c.x - cam.x, c.y - cam.y, 230);
  }
  for (const v of world.vents) {
    punch(v.x - cam.x, v.y - cam.y, 90);
  }
  ctx.drawImage(off, 0, 0);
}
