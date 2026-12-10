// Utilitários matemáticos e de colisão
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Interpolação angular segura (evita giros de 360°)
export function angleLerp(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

// Converte horas (0..24) em HH:MM
export function formatClock(hours) {
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// Colisão 2D com caixas (AABB) — resolve eixo por eixo
export function moveWithCollision(pos, dx, dz, colliders, radius, height) {
  const test = (x, z) => {
    const feet = pos.y;
    const headY = pos.y + height;
    for (const c of colliders) {
      if (headY <= c.minY + 0.001 || feet >= c.maxY - 0.001) continue;
      if (x + radius > c.minX && x - radius < c.maxX && z + radius > c.minZ && z - radius < c.maxZ) {
        return true;
      }
    }
    return false;
  };

  if (dx !== 0) {
    const nx = pos.x + dx;
    if (!test(nx, pos.z)) pos.x = nx;
  }
  if (dz !== 0) {
    const nz = pos.z + dz;
    if (!test(pos.x, nz)) pos.z = nz;
  }
}

export function makeAABB(cx, cz, w, d, minY, maxY) {
  return {
    minX: cx - w / 2,
    maxX: cx + w / 2,
    minZ: cz - d / 2,
    maxZ: cz + d / 2,
    minY,
    maxY,
  };
}

export function dist2D(a, b) {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dz * dz);
}

// Sorteio determinístico (mesma cidade em toda partida)
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Formata dinheiro
export function money(v) {
  return Math.round(v).toLocaleString('pt-BR');
}
