// crafting.js — the recipes that turn gathering into survival: a campfire answers the
// night, a spear answers the hounds, a stew answers hunger. Every craft spends one
// resource to save another — that is the game's whole economy.

export const RECIPES = {
  campfire: {
    name: 'Campfire',
    cost: { wood: 3, stone: 2 },
    desc: 'Light & warmth — hounds will not cross its glow',
  },
  spear: {
    name: 'Ember Spear',
    cost: { wood: 2, stone: 1 },
    desc: 'A real weapon: longer reach, double damage',
  },
  stew: {
    name: 'Berry Stew',
    cost: { berry: 3, mushroom: 1 },
    desc: 'A hot meal: +45 hunger, +10 health',
  },
};

export function canCraft(inv, recipeKey) {
  const r = RECIPES[recipeKey];
  if (!r) return false;
  return Object.entries(r.cost).every(([k, n]) => (inv[k] || 0) >= n);
}

export function missingFor(inv, recipeKey) {
  const r = RECIPES[recipeKey];
  return Object.entries(r.cost)
    .filter(([k, n]) => (inv[k] || 0) < n)
    .map(([k, n]) => `${n - (inv[k] || 0)} more ${k}`);
}

// Apply a craft. Returns a message for the toast, or null when it cannot be made.
export function craft(player, campfires, recipeKey) {
  const r = RECIPES[recipeKey];
  if (!r) return null;
  if (!canCraft(player.inv, recipeKey)) {
    return `Need ${missingFor(player.inv, recipeKey).join(', ')} for a ${r.name}.`;
  }
  for (const [k, n] of Object.entries(r.cost)) player.inv[k] -= n;
  if (recipeKey === 'campfire') {
    // light it just ahead of the wanderer so it is never under their feet
    const fx = player.x + player.facing * 46;
    const fy = player.y + 30;
    campfires.push({ x: Math.max(40, Math.min(2360, fx)), y: Math.max(40, Math.min(1760, fy)), lit: true });
    return 'Campfire built! Its light keeps the hounds at bay.';
  }
  if (recipeKey === 'spear') {
    if (player.hasSpear) {
      player.inv.wood += 2; player.inv.stone += 1; // refund: one spear is enough
      return 'You already carry a spear.';
    }
    player.hasSpear = true;
    player.inv.spear = 1;
    return 'Ember Spear crafted! Click to strike with it.';
  }
  if (recipeKey === 'stew') {
    player.inv.stew = (player.inv.stew || 0) + 1;
    return 'Berry Stew cooked! Press F to eat it.';
  }
  return null;
}

// Score: a day survived is worth 10, a craft 3, a hound slain 5, an ember shard 2.
export function computeScore(day, crafted, slain, shards) {
  return (day - 1) * 10 + crafted * 3 + slain * 5 + shards * 2;
}
