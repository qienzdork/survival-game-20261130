// hud.js — the HUD: vitals bars, day/night clock, inventory, crafting panel, toasts.
// The HUD lives in the DOM (crisp at any size) while the world lives on the canvas.

import { canCraft, RECIPES } from './crafting.js';
import { clockText, phaseName } from './world.js';

const $ = (id) => document.getElementById(id);
let toastTimer = null;

export function showToast(msg, ms = 2600) {
  const el = $('toast');
  el.textContent = msg;
  el.style.opacity = '1';
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.style.opacity = '0'; }, ms);
}

function setBar(id, numId, value, max) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  $(id).style.width = pct + '%';
  $(numId).textContent = String(Math.ceil(value));
  $(id).style.filter = pct < 25 ? 'brightness(1.4) saturate(1.6)' : '';
}

export function renderHUD(G) {
  const p = G.player;
  setBar('hp-fill', 'hp-num', p.hp, p.maxHp);
  setBar('hunger-fill', 'hunger-num', p.hunger, p.maxHunger);
  setBar('warmth-fill', 'warmth-num', p.warmth, p.maxWarmth);
  $('day-label').textContent = 'DAY ' + G.world.day;
  $('clock-time').textContent = clockText(G.world);
  $('sun-moon').textContent = G.world.daylight > 0.5 ? '☀️' : '🌙';
  $('phase-label').textContent = phaseName(G.world);
  $('score-num').textContent = String(G.score);
  $('slain-num').textContent = String(G.slain);
  $('crafted-num').textContent = String(G.crafted);
  for (const k of ['wood', 'stone', 'berry', 'mushroom', 'spear', 'stew']) {
    const n = p.inv[k] || 0;
    $('count-' + k).textContent = String(n);
    $('slot-' + k).classList.toggle('has', n > 0);
  }
  for (const key of Object.keys(RECIPES)) {
    const btn = $('craft-' + key);
    const ok = canCraft(p.inv, key);
    btn.disabled = !ok && !(key === 'spear' && p.hasSpear);
    btn.classList.toggle('ready', ok);
  }
  $('eat-berry').disabled = (p.inv.berry || 0) <= 0;
  $('eat-stew').disabled = (p.inv.stew || 0) <= 0;
}

export function bindCraftButtons(onCraft, onEat) {
  document.querySelectorAll('.craft-btn[data-recipe]').forEach((btn) => {
    btn.addEventListener('click', () => onCraft(btn.dataset.recipe));
  });
  $('eat-berry').addEventListener('click', () => onEat('berry'));
  $('eat-stew').addEventListener('click', () => onEat('stew'));
}
