import * as THREE from 'three';
import { rand, randInt } from '../utils.js';

// ---------------------------------------------------------------------------
// Utilidades base
// ---------------------------------------------------------------------------

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function texFromCanvas(canvas, srgb = true, repeat) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  // O renderer limita ao máximo suportado; 16 é um bom teto para nitidez de perto.
  tex.anisotropy = 16;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  if (repeat) tex.repeat.set(repeat[0], repeat[1]);
  return tex;
}

export function canvasTexture(w, h, draw, repeat) {
  const c = makeCanvas(w, h);
  draw(c.getContext('2d'), w, h);
  return texFromCanvas(c, true, repeat);
}

// Gera um normal map a partir da luminância de uma textura de cor. Isso mantém
// o relevo alinhado às manchas/rachaduras/juntas desenhadas e substitui o bump
// genérico (que deixava tudo com a mesma "casca de laranja").
function deriveNormalMap(source, strength = 1.8) {
  const w = source.width;
  const h = source.height;
  const src = source.getContext('2d').getImageData(0, 0, w, h).data;
  const lum = new Float32Array(w * h);
  for (let i = 0, p = 0; i < lum.length; i++, p += 4) {
    lum[i] = (src[p] * 0.299 + src[p + 1] * 0.587 + src[p + 2] * 0.114) / 255;
  }
  const out = makeCanvas(w, h);
  const ctx = out.getContext('2d');
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    const ym = ((y - 1 + h) % h) * w;
    const yp = ((y + 1) % h) * w;
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w;
      const xp = (x + 1) % w;
      const dx = (lum[row + xp] - lum[row + xm]) * strength;
      const dy = (lum[yp + x] - lum[ym + x]) * strength;
      let nx = -dx;
      let ny = -dy;
      const nz = 1;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      const p = (row + x) * 4;
      d[p] = (nx * 0.5 + 0.5) * 255;
      d[p + 1] = (ny * 0.5 + 0.5) * 255;
      d[p + 2] = (nz / len * 0.5 + 0.5) * 255;
      d[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

function surfaceFrom(draw, size, normalStrength = 1.6) {
  const c = makeCanvas(size, size);
  draw(c.getContext('2d'), size, size);
  const map = texFromCanvas(c, true);
  const normalMap = texFromCanvas(deriveNormalMap(c, normalStrength), false);
  return { map, normalMap };
}

// Ruído fino em pixels (grão) para tirar o aspecto "liso demais".
function grain(ctx, w, h, count, alpha, lightness = true) {
  for (let i = 0; i < count; i++) {
    const v = lightness ? randInt(60, 235) : randInt(0, 70);
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha * rand(0.25, 1)})`;
    const s = rand(0.6, 1.8);
    ctx.fillRect(rand(0, w), rand(0, h), s, s);
  }
}

// Manchas suaves de grande escala (umidade, desgaste, sujeira).
function blotches(ctx, w, h, count, color, alphaMin, alphaMax, rMin, rMax) {
  for (let i = 0; i < count; i++) {
    const x = rand(0, w);
    const y = rand(0, h);
    const r = rand(rMin, rMax);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const a = rand(alphaMin, alphaMax);
    g.addColorStop(0, `rgba(${color},${a})`);
    g.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function cracks(ctx, w, h, count, color, maxSegments = 7, spread = 34) {
  for (let i = 0; i < count; i++) {
    ctx.strokeStyle = color;
    ctx.lineWidth = rand(0.6, 1.6);
    ctx.beginPath();
    let x = rand(0, w);
    let y = rand(0, h);
    ctx.moveTo(x, y);
    for (let k = 0; k < maxSegments; k++) {
      x += rand(-spread, spread);
      y += rand(-spread, spread);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

// ---------------------------------------------------------------------------
// Relevo genérico (poças / água / detalhes pontuais)
// ---------------------------------------------------------------------------

export function surfaceBumpTexture(seed = 0) {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const v = Math.floor(rand(70, 186)) + seed;
    ctx.fillStyle = `rgba(${v},${v},${v},${rand(0.15, 0.6)})`;
    const r = rand(0.6, 3.2);
    ctx.beginPath();
    ctx.arc(rand(0, 256), rand(0, 256), r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 14; i++) {
    ctx.strokeStyle = `rgba(60,60,60,${rand(0.2, 0.5)})`;
    ctx.lineWidth = rand(0.6, 1.6);
    ctx.beginPath();
    let x = rand(0, 256);
    let y = rand(0, 256);
    ctx.moveTo(x, y);
    for (let k = 0; k < 4; k++) {
      x += rand(-22, 22);
      y += rand(-22, 22);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 16;
  return tex;
}

// ---------------------------------------------------------------------------
// Fachadas (queda por cor/tamanho, por isso em resolução moderada)
// ---------------------------------------------------------------------------

export function facadePair(opts = {}) {
  const {
    base = '#c9b9a4',
    trim = '#8e7f6d',
    cols = 4,
    rows = 5,
    litChance = 0.45,
    balcony = false,
  } = opts;

  const W = 256;
  const H = 512;

  const map = canvasTexture(W, H, (ctx) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, W, H);

    // textura de reboco: grão + manchas grandes
    grain(ctx, W, H, 2600, 0.09);
    blotches(ctx, W, H, 10, '120,110,98', 0.03, 0.09, 20, 80);

    // variação vertical de tom (sombreado natural da fachada)
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(255,255,255,0.10)');
    g.addColorStop(0.45, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.26)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // faixas de andar com leve sombra (dão profundidade)
    const rowH = H / rows;
    for (let r = 0; r <= rows; r++) {
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(0, r * rowH - 1, W, 2);
      ctx.fillStyle = trim;
      ctx.globalAlpha = 0.35;
      ctx.fillRect(0, r * rowH + 1, W, 1);
      ctx.globalAlpha = 1;
    }

    const marginX = 20;
    const cellW = (W - marginX * 2) / cols;
    const winW = cellW * 0.62;
    const winH = rowH * 0.5;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = marginX + c * cellW + (cellW - winW) / 2;
        const y = r * rowH + rowH * 0.24;

        // sombra de profundidade da moldura
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(x - 4, y - 4, winW + 8, winH + 8);
        ctx.fillStyle = '#403d38';
        ctx.fillRect(x - 3, y - 3, winW + 6, winH + 6);
        // peitoril claro
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fillRect(x - 3, y + winH + 2, winW + 6, 2);

        // vidro com reflexo de céu
        const glass = ctx.createLinearGradient(x, y, x + winW, y + winH);
        glass.addColorStop(0, '#9db9c4');
        glass.addColorStop(0.35, '#6c8a96');
        glass.addColorStop(0.7, '#45616b');
        glass.addColorStop(1, '#2b4149');
        ctx.fillStyle = glass;
        ctx.fillRect(x, y, winW, winH);

        // reflexo diagonal
        ctx.fillStyle = 'rgba(255,255,255,0.20)';
        ctx.beginPath();
        ctx.moveTo(x + winW * 0.08, y);
        ctx.lineTo(x + winW * 0.42, y);
        ctx.lineTo(x + winW * 0.16, y + winH);
        ctx.lineTo(x, y + winH);
        ctx.closePath();
        ctx.fill();

        // caixilho (moldura central + horizontal)
        ctx.strokeStyle = 'rgba(18,26,30,0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + winW / 2, y);
        ctx.lineTo(x + winW / 2, y + winH);
        ctx.moveTo(x, y + winH * 0.55);
        ctx.lineTo(x + winW, y + winH * 0.55);
        ctx.stroke();

        if (rand() < 0.3) {
          ctx.fillStyle = rand() < 0.5 ? 'rgba(244,234,216,0.6)' : 'rgba(190,160,120,0.55)';
          ctx.fillRect(x, y, winW, winH * rand(0.25, 0.7));
        }

        if (balcony && r > 0 && r % 2 === 0) {
          ctx.fillStyle = 'rgba(35,35,35,0.6)';
          ctx.fillRect(x - 6, y + winH + 4, winW + 12, 5);
          ctx.strokeStyle = 'rgba(230,230,230,0.55)';
          ctx.lineWidth = 1.5;
          for (let b = 0; b < 6; b++) {
            const bx = x - 4 + (b / 5) * (winW + 8);
            ctx.beginPath();
            ctx.moveTo(bx, y + winH + 4);
            ctx.lineTo(bx, y + winH - 10);
            ctx.stroke();
          }
        }
      }
    }

    // umidade na base do prédio
    blotches(ctx, W, H * 0.5, 6, '60,70,55', 0.04, 0.1, 16, 60);
  });

  const emissive = canvasTexture(W, H, (ctx) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);

    const rowH = H / rows;
    const marginX = 20;
    const cellW = (W - marginX * 2) / cols;
    const winW = cellW * 0.62;
    const winH = rowH * 0.5;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (rand() > litChance) continue;
        const x = marginX + c * cellW + (cellW - winW) / 2;
        const y = r * rowH + rowH * 0.24;
        const warm = ctx.createLinearGradient(x, y, x, y + winH);
        warm.addColorStop(0, 'rgba(255,214,150,0.95)');
        warm.addColorStop(1, 'rgba(255,170,90,0.65)');
        ctx.fillStyle = warm;
        ctx.fillRect(x, y, winW, winH);
        if (rand() < 0.4) {
          ctx.fillStyle = 'rgba(0,0,0,0.55)';
          ctx.fillRect(x, y, winW, winH * rand(0.2, 0.5));
        }
      }
    }
  });

  return { map, emissive };
}

// ---------------------------------------------------------------------------
// Superfícies do chão (mapa de cor + normal map)
// ---------------------------------------------------------------------------

export function asphaltMaps() {
  return surfaceFrom((ctx, w, h) => {
    ctx.fillStyle = '#30353a';
    ctx.fillRect(0, 0, w, h);

    // manchas de remendo/desgaste
    blotches(ctx, w, h, 28, '24,28,32', 0.05, 0.16, 30, 120);
    blotches(ctx, w, h, 18, '92,98,104', 0.02, 0.07, 26, 90);

    // agregado: pedrinhas claras e escuras
    for (let i = 0; i < 26000; i++) {
      const v = randInt(28, 150);
      ctx.fillStyle = `rgba(${v},${v + randInt(-4, 6)},${v + randInt(-2, 8)},${rand(0.25, 0.9)})`;
      const r = rand(0.4, 1.5);
      ctx.beginPath();
      ctx.arc(rand(0, w), rand(0, h), r, 0, Math.PI * 2);
      ctx.fill();
    }
    // brilho de pedrinhas de quartzo
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = `rgba(180,184,188,${rand(0.2, 0.55)})`;
      ctx.fillRect(rand(0, w), rand(0, h), rand(0.6, 1.4), rand(0.6, 1.4));
    }

    grain(ctx, w, h, 6000, 0.1, false);
    cracks(ctx, w, h, 14, 'rgba(14,16,18,0.4)', 7, 30);
  }, 512, 2.2);
}

export function sidewalkMaps() {
  return surfaceFrom((ctx, w, h) => {
    ctx.fillStyle = '#9c968a';
    ctx.fillRect(0, 0, w, h);
    const tiles = 4;
    const s = w / tiles;
    for (let i = 0; i < tiles; i++) {
      for (let j = 0; j < tiles; j++) {
        const tone = randInt(150, 185);
        ctx.fillStyle = `rgb(${tone},${tone - 4},${tone - 14})`;
        ctx.fillRect(i * s + 3, j * s + 3, s - 6, s - 6);
        // bisel do piso
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(i * s + 3, j * s + 3, s - 6, 2);
        ctx.fillRect(i * s + 3, j * s + 3, 2, s - 6);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(i * s + 3, j * s + s - 5, s - 6, 2);
        ctx.fillRect(i * s + s - 5, j * s + 3, 2, s - 6);
      }
    }
    // junta escura entre placas
    ctx.strokeStyle = 'rgba(70,66,58,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= tiles; i++) {
      ctx.beginPath();
      ctx.moveTo(i * s, 0);
      ctx.lineTo(i * s, h);
      ctx.moveTo(0, i * s);
      ctx.lineTo(w, i * s);
      ctx.stroke();
    }
    grain(ctx, w, h, 9000, 0.09);
    blotches(ctx, w, h, 12, '80,74,62', 0.03, 0.1, 20, 70);
    cracks(ctx, w, h, 6, 'rgba(60,56,48,0.35)', 6, 26);
  }, 512, 1.6);
}

export function grassMaps() {
  return surfaceFrom((ctx, w, h) => {
    ctx.fillStyle = '#436f33';
    ctx.fillRect(0, 0, w, h);
    // manchas de grama seca / terra
    blotches(ctx, w, h, 22, '120,104,58', 0.05, 0.14, 16, 70);
    blotches(ctx, w, h, 16, '30,54,28', 0.05, 0.14, 20, 80);

    // folhas: tracinhos curtos em direções variadas
    for (let i = 0; i < 52000; i++) {
      const x = rand(0, w);
      const y = rand(0, h);
      const len = rand(2.5, 7);
      const ang = rand(-0.5, 0.5) + (rand() < 0.5 ? 0 : Math.PI);
      const g = randInt(70, 165);
      ctx.strokeStyle = `rgba(${randInt(30, 80)},${g},${randInt(28, 64)},${rand(0.25, 0.7)})`;
      ctx.lineWidth = rand(0.7, 1.4);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * 1.2, y - Math.sin(ang) * len);
      ctx.stroke();
    }
    grain(ctx, w, h, 5000, 0.08, false);
  }, 512, 1.0);
}

export function sandMaps() {
  return surfaceFrom((ctx, w, h) => {
    ctx.fillStyle = '#d9c08c';
    ctx.fillRect(0, 0, w, h);
    blotches(ctx, w, h, 16, '190,164,116', 0.06, 0.16, 26, 90);
    // grão fino
    for (let i = 0; i < 30000; i++) {
      const v = randInt(150, 230);
      ctx.fillStyle = `rgba(${v},${v - 18},${v - 58},${rand(0.2, 0.7)})`;
      ctx.fillRect(rand(0, w), rand(0, h), rand(0.5, 1.3), rand(0.5, 1.3));
    }
    // ondulações de vento
    for (let i = 0; i < 26; i++) {
      ctx.strokeStyle = `rgba(178,148,104,${rand(0.06, 0.18)})`;
      ctx.lineWidth = rand(1, 2.4);
      ctx.beginPath();
      const y = rand(0, h);
      ctx.moveTo(0, y);
      for (let x = 0; x <= w; x += 20) {
        ctx.lineTo(x, y + Math.sin(x * 0.03 + i) * rand(2, 7));
      }
      ctx.stroke();
    }
    // pedrinhas e conchinhas
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = `rgba(${randInt(90, 150)},${randInt(84, 138)},${randInt(72, 118)},${rand(0.4, 0.8)})`;
      ctx.beginPath();
      ctx.ellipse(rand(0, w), rand(0, h), rand(0.8, 2.2), rand(0.6, 1.6), rand(0, 3), 0, Math.PI * 2);
      ctx.fill();
    }
  }, 512, 1.2);
}

export function concreteMaps(color = '#8f8b83') {
  return surfaceFrom((ctx, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    blotches(ctx, w, h, 22, '70,66,60', 0.03, 0.1, 30, 120);
    blotches(ctx, w, h, 14, '210,206,198', 0.02, 0.07, 30, 110);
    // poros do concreto
    for (let i = 0; i < 9000; i++) {
      const v = randInt(60, 150);
      ctx.fillStyle = `rgba(${v},${v},${v - 6},${rand(0.08, 0.3)})`;
      ctx.beginPath();
      ctx.arc(rand(0, w), rand(0, h), rand(0.3, 1.4), 0, Math.PI * 2);
      ctx.fill();
    }
    grain(ctx, w, h, 6000, 0.08);
    cracks(ctx, w, h, 8, 'rgba(55,52,46,0.3)', 6, 30);
  }, 512, 1.4);
}

export function woodMaps() {
  return surfaceFrom((ctx, w, h) => {
    ctx.fillStyle = '#8a5c38';
    ctx.fillRect(0, 0, w, h);
    const planks = 6;
    const ph = h / planks;
    for (let i = 0; i < planks; i++) {
      const r = randInt(120, 158);
      const g = randInt(76, 108);
      const b = randInt(44, 66);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(0, i * ph + 1, w, ph - 2);
      // veios da madeira
      for (let k = 0; k < 46; k++) {
        const y = i * ph + rand(3, ph - 3);
        ctx.strokeStyle = `rgba(${randInt(56, 92)},${randInt(34, 56)},${randInt(18, 34)},${rand(0.08, 0.24)})`;
        ctx.lineWidth = rand(0.5, 1.8);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(w * 0.33, y + rand(-5, 5), w * 0.66, y + rand(-5, 5), w, y + rand(-3, 3));
        ctx.stroke();
      }
      // nós da madeira ocasionais
      if (rand() < 0.6) {
        const kx = rand(40, w - 40);
        const ky = i * ph + ph * rand(0.35, 0.65);
        for (let ring = 0; ring < 4; ring++) {
          ctx.strokeStyle = `rgba(70,42,22,${0.22 - ring * 0.04})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.ellipse(kx, ky, 4 + ring * 3, 2 + ring * 1.6, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      // sulco entre tábuas
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(0, i * ph, w, 2);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(0, i * ph + 2, w, 1);
    }
    grain(ctx, w, h, 4000, 0.06, false);
  }, 512, 1.2);
}

export function tileMaps() {
  return surfaceFrom((ctx, w, h) => {
    ctx.fillStyle = '#bdb7aa';
    ctx.fillRect(0, 0, w, h);
    const n = 8;
    const s = w / n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const v = randInt(208, 238);
        ctx.fillStyle = `rgb(${v},${v - 3},${v - 10})`;
        ctx.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
        // brilho do esmalte
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(i * s + 2, j * s + 2, s - 4, 2);
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.fillRect(i * s + 2, j * s + s - 4, s - 4, 2);
      }
    }
    // rejunte
    ctx.strokeStyle = 'rgba(90,86,78,0.55)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= n; i++) {
      ctx.beginPath();
      ctx.moveTo(i * s, 0);
      ctx.lineTo(i * s, h);
      ctx.moveTo(0, i * s);
      ctx.lineTo(w, i * s);
      ctx.stroke();
    }
    grain(ctx, w, h, 2200, 0.04);
  }, 512, 1.0);
}

// Wrappers antigos (compatibilidade) -----------------------------------------

export function asphaltTexture() { return asphaltMaps().map; }
export function sidewalkTexture() { return sidewalkMaps().map; }
export function grassTexture() { return grassMaps().map; }
export function sandTexture() { return sandMaps().map; }
export function concreteTexture(color) { return concreteMaps(color).map; }
export function woodTexture() { return woodMaps().map; }
export function tileTexture() { return tileMaps().map; }

// ---------------------------------------------------------------------------
// Letreiros, toldos, bandeira, faixas e cartazes
// ---------------------------------------------------------------------------

export function awningTexture(a = '#1d7a57', b = '#f4ead8') {
  return canvasTexture(256, 64, (ctx, w, h) => {
    const stripes = 8;
    const sw = w / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? a : b;
      ctx.fillRect(i * sw, 0, sw, h);
    }
    // sombreado do tecido
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,0.12)');
    g.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, h - 8, w, 8);
  }, [1, 1]);
}

export function signTexture(text, opts = {}) {
  const { bg = '#0f4735', fg = '#ffd166', sub = '', accent = null } = opts;
  const W = 1024;
  const H = 256;
  return canvasTexture(W, H, (ctx) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    if (accent) {
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, W, 14);
      ctx.fillRect(0, H - 14, W, 14);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, W - 16, H - 16);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = fg;
    ctx.font = sub ? '800 105px "Segoe UI", Arial, sans-serif' : '800 120px "Segoe UI", Arial, sans-serif';
    ctx.fillText(text, W / 2, sub ? H * 0.44 : H * 0.52);
    if (sub) {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = '600 40px "Segoe UI", Arial, sans-serif';
      ctx.fillText(sub, W / 2, H * 0.8);
    }
  });
}

export function flagTexture() {
  return canvasTexture(256, 180, (ctx, w, h) => {
    ctx.fillStyle = '#159447';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffdf00';
    ctx.beginPath();
    ctx.moveTo(w / 2, h * 0.12);
    ctx.lineTo(w * 0.88, h / 2);
    ctx.lineTo(w / 2, h * 0.88);
    ctx.lineTo(w * 0.12, h / 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#002776';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, h * 0.21, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2 + 2, h * 0.17, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
  });
}

export function crosswalkTexture() {
  return canvasTexture(256, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(236,236,228,0.92)';
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(i * 42 + 6, 0, 24, h);
    }
  });
}

export function posterTexture(title, color = '#1d7a57') {
  return canvasTexture(256, 384, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, color);
    g.addColorStop(1, '#0a1f18');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,209,102,0.9)';
    ctx.beginPath();
    ctx.arc(w / 2, h * 0.32, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0a1f18';
    ctx.font = '900 54px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WB', w / 2, h * 0.35);
    ctx.fillStyle = '#fff';
    ctx.font = '800 30px "Segoe UI", Arial, sans-serif';
    ctx.fillText(title.toUpperCase(), w / 2, h * 0.62);
    ctx.font = '500 20px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillText('WORDBRASIL', w / 2, h * 0.78);
  });
}

// Ondulação do mar (usada como bumpMap animado)
export function waterTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) {
      const y = rand(0, h);
      const amp = rand(2, 9);
      const light = rand() < 0.5;
      ctx.strokeStyle = light
        ? `rgba(255,255,255,${rand(0.05, 0.16)})`
        : `rgba(0,0,0,${rand(0.04, 0.14)})`;
      ctx.lineWidth = rand(1, 3.5);
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= w; x += 16) {
        ctx.lineTo(x, y + Math.sin((x / w) * Math.PI * rand(2, 5)) * amp + rand(-2, 2));
      }
      ctx.stroke();
    }
    grain(ctx, w, h, 2500, 0.06);
  }, [1, 1]);
}

// Faixa de espuma da beira do mar
export function foamTexture() {
  return canvasTexture(256, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.75)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(255,255,255,${rand(0.15, 0.5)})`;
      ctx.beginPath();
      ctx.ellipse(rand(0, w), rand(h * 0.35, h * 0.7), rand(6, 26), rand(1, 4), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [1, 1]);
}
