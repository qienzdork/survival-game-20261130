// creatures.js — the things that live on the isle: ash hounds (the threat) and ember moths
// (harmless daylight critters that make the meadow feel alive).

import { WORLD_W, WORLD_H } from './world.js';

export function createHound(x, y, day) {
  return {
    kind: 'hound',
    x, y,
    hp: 26 + day * 4,
    speed: 118 + Math.min(46, day * 5),
    state: 'chase', // 'chase' | 'circle' (kept at bay by campfire light) | 'flee' (dawn)
    biteCd: 0,
    hurt: 0,
    phase: Math.random() * Math.PI * 2,
    circleDir: Math.random() < 0.5 ? 1 : -1,
    circleAngle: Math.random() * Math.PI * 2,
  };
}

export function createMoth(x, y) {
  return {
    kind: 'moth',
    x, y,
    vx: 0, vy: 0,
    phase: Math.random() * Math.PI * 2,
    glow: Math.random() < 0.5,
  };
}

// Hounds hunt the player at night. They will not cross into a campfire's light —
// they circle it, waiting for you to step out. At dawn they flee and despawn.
export function updateHound(h, player, campfires, dt, isNight, t) {
  if (h.biteCd > 0) h.biteCd -= dt;
  if (h.hurt > 0) h.hurt -= dt;
  const dx = player.x - h.x, dy = player.y - h.y;
  const d = Math.hypot(dx, dy) || 1;
  const nearFire = campfires.some((c) => Math.hypot(c.x - h.x, c.y - h.y) < 215);
  // A hound also will not rush a player who stands in campfire light.
  const playerInFirelight = campfires.some((c) => Math.hypot(c.x - player.x, c.y - player.y) < 230);

  if (!isNight) { h.state = 'flee'; }
  else if ((nearFire || playerInFirelight) && d > 120) { h.state = 'circle'; }
  else { h.state = 'chase'; }

  if (h.state === 'flee') {
    // run for the nearest edge, away from the player
    h.x -= (dx / d) * h.speed * 1.25 * dt;
    h.y -= (dy / d) * h.speed * 1.25 * dt;
  } else if (h.state === 'circle') {
    h.circleAngle += h.circleDir * dt * 0.9;
    const tx = player.x + Math.cos(h.circleAngle) * 190;
    const ty = player.y + Math.sin(h.circleAngle) * 190;
    h.x += (tx - h.x) * dt * 1.6;
    h.y += (ty - h.y) * dt * 1.6;
  } else {
    // chase, with a loping wobble so they feel like animals, not missiles
    const wob = Math.sin(t * 3 + h.phase) * 0.35;
    const nx = dx / d, ny = dy / d;
    const px = -ny * wob, py = nx * wob;
    h.x += (nx + px) * h.speed * dt;
    h.y += (ny + py) * h.speed * dt;
  }
  h.x = Math.max(24, Math.min(WORLD_W - 24, h.x));
  h.y = Math.max(24, Math.min(WORLD_H - 24, h.y));

  // bite when close
  if (d < 40 && h.biteCd <= 0 && player.hurt <= 0 && h.state !== 'flee') {
    h.biteCd = 1.1;
    return 8 + Math.floor(Math.random() * 4); // damage dealt
  }
  return 0;
}

export function updateMoth(m, dt, t) {
  m.phase += dt;
  if (Math.random() < 0.02) {
    m.vx = (Math.random() - 0.5) * 60;
    m.vy = (Math.random() - 0.5) * 60;
  }
  m.x += (m.vx + Math.sin(t * 2 + m.phase) * 14) * dt;
  m.y += (m.vy + Math.cos(t * 1.7 + m.phase) * 12) * dt;
  m.x = Math.max(20, Math.min(WORLD_W - 20, m.x));
  m.y = Math.max(20, Math.min(WORLD_H - 20, m.y));
}

export function drawHound(ctx, h, t) {
  ctx.save();
  ctx.translate(h.x, h.y);
  const run = Math.sin(t * 10 + h.phase) * 3;
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 12, 16, 5, 0, 0, Math.PI * 2); ctx.fill();
  // body: dark ash-grey wolf with ember cracks
  ctx.fillStyle = h.hurt > 0 ? '#8a4a4a' : '#2e2a33';
  ctx.beginPath(); ctx.ellipse(0, 0, 20, 11, 0, 0, Math.PI * 2); ctx.fill();
  // tail
  ctx.strokeStyle = '#2e2a33';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-18, -2); ctx.quadraticCurveTo(-30, -8 + run, -32, 2 + run); ctx.stroke();
  // head + snout (faces the direction of travel — approximated by facing the player via angle stored on draw)
  const a = h.faceAngle || 0;
  ctx.save();
  ctx.rotate(a);
  ctx.fillStyle = '#2e2a33';
  ctx.beginPath(); ctx.arc(18, 0, 10, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(24, -4); ctx.lineTo(34, 0); ctx.lineTo(24, 4); ctx.fill();
  // ears
  ctx.beginPath(); ctx.moveTo(12, -8); ctx.lineTo(15, -16); ctx.lineTo(19, -8); ctx.fill();
  // glowing ember eyes — the thing you see first in the dark
  ctx.fillStyle = '#ff5a1e';
  ctx.beginPath(); ctx.arc(20, -4, 2.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(20, 4, 2.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // legs
  ctx.strokeStyle = '#241f28';
  ctx.lineWidth = 4;
  for (const lx of [-10, 10]) {
    ctx.beginPath(); ctx.moveTo(lx, 6); ctx.lineTo(lx + run * 0.5, 13); ctx.stroke();
  }
  // ember cracks along the back
  ctx.strokeStyle = 'rgba(255,110,30,0.8)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(-8, -8); ctx.lineTo(0, -10); ctx.lineTo(8, -7); ctx.stroke();
  ctx.restore();
}

export function drawMoth(ctx, m, t) {
  const flap = Math.sin(t * 14 + m.phase) * 0.7;
  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.fillStyle = m.glow ? 'rgba(255,200,90,0.9)' : 'rgba(220,190,255,0.85)';
  ctx.beginPath(); ctx.ellipse(-4, -flap * 3, 5, 3, -0.5 - flap * 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(4, -flap * 3, 5, 3, 0.5 + flap * 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3a2c1a';
  ctx.beginPath(); ctx.ellipse(0, 0, 2, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
