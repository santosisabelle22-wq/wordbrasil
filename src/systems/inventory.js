// Inventário do jogador: pilhas de itens por id, sem dados falsos.
import { ITEMS, itemDef } from './economy.js';

export function sanitizeInventory(raw) {
  const out = [];
  const seen = new Set();
  if (!Array.isArray(raw)) return out;
  for (const entry of raw) {
    const id = entry && typeof entry.id === 'string' ? entry.id : null;
    if (!id || !ITEMS[id] || seen.has(id)) continue;
    const qty = Math.max(1, Math.floor(Number(entry.qty) || 1));
    seen.add(id);
    out.push({ id, qty });
  }
  return out;
}

export function addItem(inventory, id, qty = 1) {
  if (!ITEMS[id] || qty <= 0) return false;
  const entry = inventory.find((it) => it.id === id);
  if (entry) entry.qty += Math.floor(qty);
  else inventory.push({ id, qty: Math.floor(qty) });
  return true;
}

export function removeItem(inventory, id, qty = 1) {
  const index = inventory.findIndex((it) => it.id === id);
  if (index < 0) return false;
  const entry = inventory[index];
  if (entry.qty < qty) return false;
  entry.qty -= qty;
  if (entry.qty <= 0) inventory.splice(index, 1);
  return true;
}

export function countItem(inventory, id) {
  const entry = inventory.find((it) => it.id === id);
  return entry ? entry.qty : 0;
}

export function inventoryEntries(inventory) {
  return inventory
    .map((entry) => ({ ...entry, def: itemDef(entry.id) }))
    .filter((entry) => !!entry.def);
}
