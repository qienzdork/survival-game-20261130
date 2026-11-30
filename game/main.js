// main.js — Ember Hollow: the game loop, input, camera, combat and wiring.
// A lone wanderer survives on a floating ember-isle: gather by day, keep a fire
// burning at night, and do not let the ash hounds close the distance.

import { createWorld, advanceDayNight, nearestNode, drawWorld, drawNightOverlay, WORLD_W, WORLD_H } from './world.js';
import { createPlayer, updatePlayer, updateNeeds, startSwing, drawPlayer, addItem, eatBerry, eatStew } from './player.js';
import { createHound, createMoth, updateHound, updateMoth, drawHound, drawMoth } from './creatures.js';
import { craft, computeScore } from './crafting.js';
import { renderHUD, bindCraftButtons, showToast } from './hud.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const VIEW_W = 1280, VIEW_H = 720;

const G = {
  world: createWorld(20261130),
  player: createPlayer(),
  hounds: [],
  moths: [],
  campfires: [],
  floaters: [],
  keys: {},
  mouse: { x: VIEW_W / 2, y: VIEW_H / 2, down: false },
  cam: { x: 0, y: 0 },
  screen: 'title', // 'title' | 'playing' | 'over'
  score: 0, slain: 0, crafted: 0,
  demoHunt: false, // scene presets: keep a hound hunting even in daylight, for screenshots
  demoCombat: false, // combat scene only: the wanderer auto-swings so the shot catches a fight
  spawnTimer: 0,
  time: 0,
  audio: null,
};

// ---- tiny synth: pickup blips and hit thuds, no audio files, no network ----
function blip(freq, dur = 0.08, type = 'sine', vol = 0.12) {
  try {
    if (!G.audio) G.audio = new (window.AudioContext || window.webkitAudioContext)();
    const o = G.audio.createOscillator();
    const g = G.audio.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, G.audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, G.audio.currentTime + dur);
    o.connect(g); g.connect(G.audio.destination);
    o.start(); o.stop(G.audio.currentTime + dur);
  } catch { /* sound is garnish; silence never breaks the game */ }
}

function floater(x, y, text, color = '#ffe9a0') {
  G.floaters.push({ x, y, text, color, life: 1.1, max: 1.1 });
}

// ---- scene presets for screenshots (?scene=day|night|combat|gather) ----
function applyScene(scene) {
  const p = G.player, w = G.world;
  G.screen = 'playing';
  document.getElementById('title-screen').classList.add('hidden');
  if (scene === 'day') {
    w.time = 14; w.day = 2;
    p.inv = { wood: 5, stone: 4, berry: 6, mushroom: 2, spear: 1, stew: 1, shard: 1 };
    p.hasSpear = true;
    G.campfires = [{ x: p.x + 90, y: p.y + 46, lit: true }];
    G.demoHunt = true; // the hound circles the firelight instead of fleeing by day
    G.hounds = [Object.assign(createHound(p.x + 190, p.y - 70, 2), { faceAngle: Math.PI })];
    floater(p.x, p.y - 60, '+1 Wood', '#ffd76a');
    showToast('Day 2 — the campfire is lit. Gather before dusk!', 4000);
  } else if (scene === 'night') {
    w.time = 62; w.day = 3; // deep night
    p.inv = { wood: 6, stone: 3, berry: 4, mushroom: 1, spear: 1, stew: 2, shard: 3 };
    p.hasSpear = true;
    p.hp = 82; p.hunger = 64; p.warmth = 88;
    G.campfires = [{ x: p.x + 70, y: p.y + 40, lit: true }];
    G.hounds = [
      Object.assign(createHound(p.x + 250, p.y - 90, 3), { faceAngle: Math.PI }),
      Object.assign(createHound(p.x - 230, p.y + 110, 3), { faceAngle: 0 }),
      Object.assign(createHound(p.x + 120, p.y + 210, 3), { faceAngle: -Math.PI / 2 }),
    ];
    showToast('Night 3 — the ash hounds hunt. Stay in the firelight!', 4000);
  } else if (scene === 'combat') {
    w.time = 46; w.day = 2; // late afternoon, dusk coming
    p.inv = { wood: 2, stone: 1, berry: 3, mushroom: 0, spear: 1, stew: 0, shard: 2 };
    p.hasSpear = true;
    p.hp = 78;
    G.demoHunt = true; // the hound keeps attacking in daylight for this shot
    G.demoCombat = true; // auto-swing so the shot catches the fight mid-swing
    const h = createHound(p.x + 95, p.y - 8, 2);
    h.faceAngle = Math.PI;
    G.hounds = [h];
    p.swing = 0.22; p.swingCd = 0.3;
    p.angle = 0.1;
    floater(p.x + 90, p.y - 50, '-12', '#ff6a4a');
    showToast('An ash hound lunges — strike back!', 4000);
  } else if (scene === 'gather') {
    w.time = 10; w.day = 1;
    p.inv = { wood: 3, stone: 2, berry: 2, mushroom: 1, spear: 0, stew: 0, shard: 0 };
    // stand beside the nearest emberberry bush so the shot reads as gathering
    let bush = null, bd = 600;
    for (const n of w.nodes) {
      if (n.kind !== 'bush' || n.depleted) continue;
      const d = Math.hypot(n.x - p.x, n.y - p.y);
      if (d < bd) { bd = d; bush = n; }
    }
    if (bush) { p.x = bush.x - 64; p.y = bush.y + 22; }
    floater(p.x + 40, p.y - 56, '+1 Emberberry', '#ff8fb0');
    floater(p.x + 90, p.y - 30, '+1 Wood', '#ffd76a');
    showToast('Emberberries gathered! Press 3 to cook a stew.', 4000);
  }
  updateCamera(true);
}

function updateCamera(snap = false) {
  const tx = Math.max(0, Math.min(WORLD_W - VIEW_W, G.player.x - VIEW_W / 2));
  const ty = Math.max(0, Math.min(WORLD_H - VIEW_H, G.player.y - VIEW_H / 2));
  if (snap) { G.cam.x = tx; G.cam.y = ty; }
  else { G.cam.x += (tx - G.cam.x) * 0.12; G.cam.y += (ty - G.cam.y) * 0.12; }
}

function nearestCampfireDist(x, y) {
  let best = Infinity;
  for (const c of G.campfires) best = Math.min(best, Math.hypot(c.x - x, c.y - y));
  return best;
}
function nearestVentDist(x, y) {
  let best = Infinity;
  for (const v of G.world.vents) best = Math.min(best, Math.hypot(v.x - x, v.y - y));
  return best;
}

function doAttack() {
  const p = G.player;
  if (G.screen !== 'playing') return;
  if (!startSwing(p)) return;
  const reach = p.hasSpear ? 78 : 52;
  const dmg = p.hasSpear ? 26 : 10;
  const hx = p.x + Math.cos(p.angle) * reach * 0.6;
  const hy = p.y + Math.sin(p.angle) * reach * 0.6;
  // hit hounds in the swing arc
  for (const h of [...G.hounds]) {
    const d = Math.hypot(h.x - hx, h.y - hy);
    if (d < reach + 18) {
      h.hp -= dmg;
      h.hurt = 0.25;
      h.x += Math.cos(p.angle) * 26; h.y += Math.sin(p.angle) * 26;
      floater(h.x, h.y - 30, '-' + dmg, '#ff6a4a');
      blip(160, 0.1, 'square', 0.1);
      if (h.hp <= 0) {
        G.hounds.splice(G.hounds.indexOf(h), 1);
        G.slain++;
        addItem(p, 'shard', 1);
        floater(h.x, h.y - 40, '+1 Ember Shard', '#ffb347');
        showToast('Ash hound slain! +1 ember shard.');
        blip(520, 0.12, 'triangle', 0.14);
      }
    }
  }
  // chop / smash the nearest node in reach
  const node = nearestNode(G.world, hx, hy, reach + 26);
  if (node) {
    const got = node.harvest();
    if (got) {
      addItem(p, got, 1);
      floater(node.x, node.y - 30, '+1 ' + got[0].toUpperCase() + got.slice(1), '#ffe9a0');
      blip(got === 'wood' ? 300 : got === 'stone' ? 200 : 440, 0.07, 'sine', 0.12);
    }
  }
}

function doGather() {
  const p = G.player;
  if (G.screen !== 'playing') return;
  const node = nearestNode(G.world, p.x, p.y, 78);
  if (!node) { showToast('Nothing to gather here — walk up to a tree, rock, bush or mushroom.'); return; }
  const got = node.harvest();
  if (got) {
    addItem(p, got, 1);
    floater(node.x, node.y - 30, '+1 ' + got[0].toUpperCase() + got.slice(1), '#ffe9a0');
    blip(got === 'berry' ? 520 : got === 'mushroom' ? 480 : 300, 0.08, 'sine', 0.12);
  }
}

function doCraft(recipeKey) {
  if (G.screen !== 'playing') return;
  const before = G.campfires.length;
  const msg = craft(G.player, G.campfires, recipeKey);
  if (msg) showToast(msg);
  if (recipeKey === 'spear' && G.player.hasSpear && msg && msg.startsWith('Ember Spear')) G.crafted++;
  if (recipeKey === 'campfire' && G.campfires.length > before) { G.crafted++; blip(392, 0.15, 'triangle', 0.14); }
  if (recipeKey === 'stew' && msg && msg.startsWith('Berry Stew')) { G.crafted++; blip(440, 0.12, 'sine', 0.12); }
}

function doEat(kind) {
  const p = G.player;
  if (G.screen !== 'playing') return;
  const ok = kind === 'berry' ? eatBerry(p) : eatStew(p);
  if (ok) { showToast(kind === 'berry' ? 'Ate an emberberry. +12 hunger.' : 'Ate a berry stew. +45 hunger, +10 health.'); blip(600, 0.1, 'sine', 0.1); }
}

function gameOver() {
  G.screen = 'over';
  G.score = computeScore(G.world.day, G.crafted, G.slain, G.player.inv.shard || 0);
  document.getElementById('gameover-stats').textContent =
    `You survived ${G.world.day} day${G.world.day === 1 ? '' : 's'} on the ember-isle.`;
  document.getElementById('gameover-detail').textContent =
    `Score ${G.score} · ${G.slain} hound${G.slain === 1 ? '' : 's'} slain · ${G.crafted} thing${G.crafted === 1 ? '' : 's'} crafted · ${G.player.inv.shard || 0} ember shards.`;
  document.getElementById('gameover-screen').classList.remove('hidden');
}

function resetGame() {
  G.world = createWorld(20261130 + G.world.day); // a fresh island each run
  G.player = createPlayer();
  G.hounds = []; G.moths = []; G.campfires = []; G.floaters = [];
  G.score = 0; G.slain = 0; G.crafted = 0; G.spawnTimer = 0;
  for (let i = 0; i < 6; i++) G.moths.push(createMoth(400 + Math.random() * 1600, 300 + Math.random() * 1200));
  document.getElementById('gameover-screen').classList.add('hidden');
  document.getElementById('title-screen').classList.remove('hidden');
  G.screen = 'title';
}

function spawnHounds(dt, isNight) {
  if (!isNight) return;
  G.spawnTimer -= dt;
  const cap = Math.min(2 + Math.floor(G.world.day / 2), 6);
  if (G.spawnTimer <= 0 && G.hounds.length < cap) {
    G.spawnTimer = 4 + Math.random() * 4;
    const edge = Math.floor(Math.random() * 4);
    let x, y;
    if (edge === 0) { x = G.player.x - 500; y = G.player.y + (Math.random() - 0.5) * 500; }
    else if (edge === 1) { x = G.player.x + 500; y = G.player.y + (Math.random() - 0.5) * 500; }
    else if (edge === 2) { x = G.player.x + (Math.random() - 0.5) * 500; y = G.player.y - 380; }
    else { x = G.player.x + (Math.random() - 0.5) * 500; y = G.player.y + 380; }
    x = Math.max(40, Math.min(WORLD_W - 40, x));
    y = Math.max(40, Math.min(WORLD_H - 40, y));
    G.hounds.push(createHound(x, y, G.world.day));
    if (G.hounds.length === 1) showToast('🌙 Night falls — ash hounds are coming. Get to your fire!');
  }
}

function update(dt) {
  const p = G.player, w = G.world;
  const dawned = advanceDayNight(w, dt);
  if (dawned) {
    showToast(`☀️ Day ${w.day} dawns — you survived the night!`, 3600);
    blip(660, 0.15, 'sine', 0.12);
  }
  const isNight = w.daylight < 0.5;
  for (const n of w.nodes) n.update(dt);
  for (const m of G.moths) updateMoth(m, dt, G.time);
  // drifting ash
  for (const e of w.embers) {
    e.y += e.vy * dt; e.x += e.vx * dt;
    if (e.y > WORLD_H) { e.y = -10; e.x = Math.random() * WORLD_W; }
  }
  updatePlayer(p, G.keys, dt);
  // aim at the mouse
  p.angle = Math.atan2(G.mouse.y - (p.y - G.cam.y), G.mouse.x - (p.x - G.cam.x));
  const nearFire = nearestCampfireDist(p.x, p.y) < 230;
  const nearVent = nearestVentDist(p.x, p.y) < 110;
  updateNeeds(p, dt, isNight, nearFire, nearVent);
  spawnHounds(dt, isNight);
  // screenshot demo: in the combat scene the wanderer keeps swinging at the hound
  // and a slain hound is replaced, so the shot always catches a fight in progress.
  if (G.demoHunt && G.demoCombat && G.screen === 'playing') {
    if (G.hounds.length === 0) {
      const h = createHound(p.x + 95, p.y - 10, 2);
      h.faceAngle = Math.PI;
      G.hounds.push(h);
    }
    const h = G.hounds[0];
    if (h && Math.hypot(h.x - p.x, h.y - p.y) < 150 && p.swingCd <= 0) doAttack();
  }
  for (const h of [...G.hounds]) {
    h.faceAngle = Math.atan2(p.y - h.y, p.x - h.x);
    const dmg = updateHound(h, p, G.campfires, dt, isNight || G.demoHunt, G.time);
    if (dmg > 0) {
      p.hp -= dmg;
      p.hurt = 0.7;
      floater(p.x, p.y - 44, '-' + dmg + ' HP', '#ff5a4a');
      showToast('An ash hound bit you! Roll away (Space) or fight back!');
      blip(110, 0.16, 'sawtooth', 0.14);
    }
    if (h.state === 'flee' && (h.x < 30 || h.x > WORLD_W - 30 || h.y < 30 || h.y > WORLD_H - 30)) {
      G.hounds.splice(G.hounds.indexOf(h), 1);
    }
  }
  for (const f of [...G.floaters]) {
    f.life -= dt;
    if (f.life <= 0) G.floaters.splice(G.floaters.indexOf(f), 1);
  }
  G.score = computeScore(w.day, G.crafted, G.slain, p.inv.shard || 0);
  updateCamera();
  renderHUD(G);
  if (p.hp <= 0) gameOver();
}

function render() {
  const p = G.player, w = G.world;
  ctx.save();
  ctx.translate(-Math.round(G.cam.x), -Math.round(G.cam.y));
  drawWorld(ctx, w, G.cam, p, G.campfires, G.hounds, G.floaters, G.time);
  for (const m of G.moths) if (w.daylight > 0.4) drawMoth(ctx, m, G.time);
  // campfire light pools in daylight too (a warm glow reads well in screenshots)
  for (const c of G.campfires) {
    const g = ctx.createRadialGradient(c.x, c.y, 6, c.x, c.y, 120);
    g.addColorStop(0, 'rgba(255,170,60,0.20)');
    g.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(c.x, c.y, 120, 0, Math.PI * 2); ctx.fill();
  }
  for (const h of G.hounds) drawHound(ctx, h, G.time);
  drawPlayer(ctx, p, G.time);
  // drifting ash/embers over everything
  for (const e of w.embers) {
    ctx.fillStyle = e.hot ? 'rgba(255,140,50,0.7)' : 'rgba(200,200,210,0.45)';
    ctx.beginPath(); ctx.arc(e.x, e.y, e.s, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  drawNightOverlay(ctx, w, G.cam, p, G.campfires, VIEW_W, VIEW_H);
  // vignette
  const vg = ctx.createRadialGradient(640, 360, 320, 640, 360, 760);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // night warning banner
  if (G.screen === 'playing' && w.daylight < 0.5 && G.hounds.length > 0) {
    ctx.font = 'bold 17px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,90,60,0.95)';
    ctx.fillText('⚠ ASH HOUNDS ARE HUNTING — STAY IN THE FIRELIGHT ⚠', 640, 700);
  }
}

// ---- input ----
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  G.keys[k] = true;
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  if (G.screen !== 'playing') return;
  if (k === 'e') doGather();
  if (k === '1') doCraft('campfire');
  if (k === '2') doCraft('spear');
  if (k === '3') doCraft('stew');
  if (k === 'q') doEat('berry');
  if (k === 'f') doEat('stew');
});
window.addEventListener('keyup', (e) => { G.keys[e.key.toLowerCase()] = false; });
canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  G.mouse.x = e.clientX - r.left;
  G.mouse.y = e.clientY - r.top;
});
canvas.addEventListener('mousedown', (e) => {
  const r = canvas.getBoundingClientRect();
  G.mouse.x = e.clientX - r.left;
  G.mouse.y = e.clientY - r.top;
  if (G.screen === 'playing') doAttack();
});
document.getElementById('start-btn').addEventListener('click', () => {
  document.getElementById('title-screen').classList.add('hidden');
  G.screen = 'playing';
  showToast('Day 1 — gather wood, stone and berries before dark!', 3600);
});
document.getElementById('restart-btn').addEventListener('click', resetGame);
bindCraftButtons(doCraft, doEat);

// ---- boot ----
for (let i = 0; i < 6; i++) G.moths.push(createMoth(400 + Math.random() * 1600, 300 + Math.random() * 1200));
const params = new URLSearchParams(location.search);
const scene = params.get('scene');
if (scene) applyScene(scene);
updateCamera(true);
renderHUD(G);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  G.time += dt;
  if (G.screen === 'playing') update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
