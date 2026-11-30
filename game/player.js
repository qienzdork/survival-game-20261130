// player.js — the lone wanderer: movement, dodge-roll, health, hunger, warmth, inventory.

import { WORLD_W, WORLD_H } from './world.js';

export const PLAYER_SPEED = 175;
export const ROLL_SPEED = 520;
export const ROLL_TIME = 0.28;
export const ROLL_COOLDOWN = 0.9;

export function createPlayer() {
  return {
    x: WORLD_W / 2, y: WORLD_H / 2 + 60,
    vx: 0, vy: 0,
    facing: 1, // -1 left, 1 right (also used for the spear swing)
    angle: 0, // aim angle toward the mouse
    hp: 100, maxHp: 100,
    hunger: 100, maxHunger: 100,
    warmth: 100, maxWarmth: 100,
    inv: { wood: 0, stone: 0, berry: 0, mushroom: 0, spear: 0, stew: 0, shard: 0 },
    hasSpear: false,
    swing: 0, // seconds left of the attack swing animation
    swingCd: 0,
    roll: 0, // seconds left of the dodge-roll
    rollCd: 0,
    rollDx: 0, rollDy: 0,
    hurt: 0, // seconds of hurt flash / invulnerability after a bite
    moving: false,
    walkPhase: 0,
  };
}

export function addItem(p, kind, n = 1) {
  p.inv[kind] = (p.inv[kind] || 0) + n;
}

export function takeItem(p, kind, n = 1) {
  if ((p.inv[kind] || 0) < n) return false;
  p.inv[kind] -= n;
  return true;
}

// Eating: berries are a snack, stew is a real meal.
export function eatBerry(p) {
  if (!takeItem(p, 'berry', 1)) return false;
  p.hunger = Math.min(p.maxHunger, p.hunger + 12);
  return true;
}
export function eatStew(p) {
  if (!takeItem(p, 'stew', 1)) return false;
  p.hunger = Math.min(p.maxHunger, p.hunger + 45);
  p.hp = Math.min(p.maxHp, p.hp + 10);
  return true;
}

// Move with WASD/arrows; Space starts a dodge-roll in the current move direction.
export function updatePlayer(p, keys, dt) {
  let mx = 0, my = 0;
  if (keys['arrowleft'] || keys['a']) mx -= 1;
  if (keys['arrowright'] || keys['d']) mx += 1;
  if (keys['arrowup'] || keys['w']) my -= 1;
  if (keys['arrowdown'] || keys['s']) my += 1;
  const len = Math.hypot(mx, my) || 1;
  mx /= len; my /= len;
  p.moving = mx !== 0 || my !== 0;

  if (keys[' '] && p.rollCd <= 0 && p.roll <= 0 && p.moving) {
    p.roll = ROLL_TIME;
    p.rollCd = ROLL_COOLDOWN;
    p.rollDx = mx; p.rollDy = my;
  }
  if (p.roll > 0) {
    p.roll -= dt;
    p.x += p.rollDx * ROLL_SPEED * dt;
    p.y += p.rollDy * ROLL_SPEED * dt;
  } else {
    p.x += mx * PLAYER_SPEED * dt;
    p.y += my * PLAYER_SPEED * dt;
  }
  p.x = Math.max(30, Math.min(WORLD_W - 30, p.x));
  p.y = Math.max(30, Math.min(WORLD_H - 30, p.y));
  if (mx !== 0) p.facing = mx > 0 ? 1 : -1;
  if (p.moving) p.walkPhase += dt * 11;
  if (p.swing > 0) p.swing -= dt;
  if (p.swingCd > 0) p.swingCd -= dt;
  if (p.rollCd > 0) p.rollCd -= dt;
  if (p.hurt > 0) p.hurt -= dt;
}

// Hunger drains steadily; an empty belly eats your health. Warmth drains at night
// unless you stand by a campfire (or an ember vent); a warm belly by the fire heals.
export function updateNeeds(p, dt, isNight, nearFire, nearVent) {
  p.hunger = Math.max(0, p.hunger - dt * 0.65);
  if (p.hunger <= 0) p.hp -= dt * 2.2;
  if (isNight) {
    if (nearFire || nearVent) p.warmth = Math.min(p.maxWarmth, p.warmth + dt * 14);
    else p.warmth = Math.max(0, p.warmth - dt * 3.2);
  } else {
    p.warmth = Math.min(p.maxWarmth, p.warmth + dt * 10);
  }
  if (p.warmth <= 0) p.hp -= dt * 1.6;
  if (nearFire && p.hp < p.maxHp && p.hunger > 0) p.hp = Math.min(p.maxHp, p.hp + dt * 2.5);
  p.hp = Math.max(0, p.hp);
}

export function startSwing(p) {
  if (p.swingCd > 0) return false;
  p.swing = 0.22;
  p.swingCd = 0.34;
  return true;
}

export function drawPlayer(ctx, p, t) {
  ctx.save();
  ctx.translate(p.x, p.y);
  const bob = p.moving ? Math.sin(p.walkPhase) * 2 : Math.sin(t * 2) * 1;
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 14, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
  // dodge-roll: tuck into a ball
  if (p.roll > 0) {
    ctx.fillStyle = '#7a4a21';
    ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    return;
  }
  // cloak (hooded wanderer)
  ctx.fillStyle = p.hurt > 0 && Math.floor(t * 14) % 2 === 0 ? '#ff5a4a' : '#7a4a21';
  ctx.beginPath();
  ctx.moveTo(0, -26 + bob * 0.4);
  ctx.quadraticCurveTo(13, -12, 12, 12);
  ctx.quadraticCurveTo(0, 17, -12, 12);
  ctx.quadraticCurveTo(-13, -12, 0, -26 + bob * 0.4);
  ctx.fill();
  // belt + satchel
  ctx.fillStyle = '#3d2a12';
  ctx.fillRect(-11, 0, 22, 4);
  ctx.fillStyle = '#c98f2e';
  ctx.fillRect(p.facing * 8 - 3, 2, 6, 8);
  // hood + face
  ctx.fillStyle = '#5d3a17';
  ctx.beginPath(); ctx.arc(0, -22 + bob * 0.4, 10, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f0c898';
  ctx.beginPath(); ctx.arc(p.facing * 3, -21 + bob * 0.4, 6, 0, Math.PI * 2); ctx.fill();
  // eyes
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath(); ctx.arc(p.facing * 5, -22 + bob * 0.4, 1.4, 0, Math.PI * 2); ctx.fill();
  // spear in hand when crafted
  if (p.hasSpear) {
    const sw = p.swing > 0 ? Math.sin((0.22 - p.swing) / 0.22 * Math.PI) * -1.4 : 0;
    ctx.save();
    ctx.translate(p.facing * 12, -4);
    ctx.rotate(p.angle + sw * p.facing);
    ctx.strokeStyle = '#8a6a3a';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(26, 0); ctx.stroke();
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath(); ctx.moveTo(26, -5); ctx.lineTo(38, 0); ctx.lineTo(26, 5); ctx.fill();
    ctx.restore();
  } else if (p.swing > 0) {
    // bare-hand swipe arc
    ctx.strokeStyle = 'rgba(255,240,180,0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 34, p.angle - 0.9, p.angle + 0.9);
    ctx.stroke();
  }
  // spear swing arc flash
  if (p.swing > 0 && p.hasSpear) {
    ctx.strokeStyle = 'rgba(255,240,180,0.75)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 46, p.angle - 1.1, p.angle + 0.6);
    ctx.stroke();
  }
  ctx.restore();
}
