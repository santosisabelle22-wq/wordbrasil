import * as THREE from 'three';
import { rand, randInt } from '../utils.js';

export function canvasTexture(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  if (repeat) tex.repeat.set(repeat[0], repeat[1]);
  return tex;
}

// Mapa de relevo (bump) em tons de cinza, usado para dar textura à superfície
// de asfalto, concreto, calçada e areia. Fica em espaço linear (não é cor).
export function surfaceBumpTexture(seed = 0) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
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
  // pequenas fissuras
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
  tex.anisotropy = 8;
  return tex;
}

function noise(ctx, w, h, count, alpha, light = true) {
  for (let i = 0; i < count; i++) {
    const v = randInt(0, 255);
    ctx.fillStyle = light
      ? `rgba(${v},${v},${v},${alpha * rand(0.3, 1)})`
      : `rgba(0,0,0,${alpha * rand(0.2, 1)})`;
    ctx.fillRect(rand(0, w), rand(0, h), rand(1, 3), rand(1, 3));
  }
}

// Fachada com janelas + mapa emissivo (janelas acesas à noite)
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

    // variação vertical de tom
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(255,255,255,0.08)');
    g.addColorStop(0.45, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    noise(ctx, W, H, 1400, 0.08);

    // faixas de andar
    const rowH = H / rows;
    ctx.strokeStyle = trim;
    ctx.lineWidth = 2;
    for (let r = 0; r <= rows; r++) {
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.moveTo(0, r * rowH);
      ctx.lineTo(W, r * rowH);
      ctx.stroke();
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

        // moldura
        ctx.fillStyle = '#3c3a36';
        ctx.fillRect(x - 3, y - 3, winW + 6, winH + 6);

        // vidro
        const glass = ctx.createLinearGradient(x, y, x + winW, y + winH);
        glass.addColorStop(0, '#7d9aa6');
        glass.addColorStop(0.5, '#57737f');
        glass.addColorStop(1, '#2f4750');
        ctx.fillStyle = glass;
        ctx.fillRect(x, y, winW, winH);

        // reflexo
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.beginPath();
        ctx.moveTo(x + winW * 0.1, y);
        ctx.lineTo(x + winW * 0.5, y);
        ctx.lineTo(x + winW * 0.2, y + winH);
        ctx.lineTo(x, y + winH);
        ctx.closePath();
        ctx.fill();

        // divisória
        ctx.strokeStyle = 'rgba(20,30,34,0.7)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + winW / 2, y);
        ctx.lineTo(x + winW / 2, y + winH);
        ctx.stroke();

        // cortina / persiana
        if (rand() < 0.3) {
          ctx.fillStyle = rand() < 0.5 ? 'rgba(244,234,216,0.55)' : 'rgba(190,160,120,0.5)';
          const ch = winH * rand(0.25, 0.7);
          ctx.fillRect(x, y, winW, ch);
        }

        // jardim de inverno / sacada
        if (balcony && r > 0 && r % 2 === 0) {
          ctx.fillStyle = 'rgba(40,40,40,0.55)';
          ctx.fillRect(x - 6, y + winH + 4, winW + 12, 5);
          ctx.strokeStyle = 'rgba(230,230,230,0.5)';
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

    // manchas de umidade
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = `rgba(60,70,55,${rand(0.04, 0.1)})`;
      ctx.beginPath();
      ctx.ellipse(rand(0, W), rand(H * 0.5, H), rand(10, 40), rand(20, 70), rand(0, 3), 0, Math.PI * 2);
      ctx.fill();
    }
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

export function asphaltTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#33373a';
    ctx.fillRect(0, 0, w, h);
    noise(ctx, w, h, 9000, 0.16);
    noise(ctx, w, h, 2600, 0.2, false);
    for (let i = 0; i < 8; i++) {
      ctx.strokeStyle = `rgba(15,18,20,${rand(0.15, 0.35)})`;
      ctx.lineWidth = rand(1, 2.5);
      ctx.beginPath();
      ctx.moveTo(rand(0, w), rand(0, h));
      ctx.bezierCurveTo(rand(0, w), rand(0, h), rand(0, w), rand(0, h), rand(0, w), rand(0, h));
      ctx.stroke();
    }
  }, [1, 1]);
}

export function sidewalkTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#a8a195';
    ctx.fillRect(0, 0, w, h);
    const tiles = 4;
    const s = w / tiles;
    for (let i = 0; i < tiles; i++) {
      for (let j = 0; j < tiles; j++) {
        ctx.fillStyle = `rgba(${randInt(150, 185)},${randInt(145, 178)},${randInt(135, 165)},1)`;
        ctx.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.fillRect(i * s + 2, j * s + 2, s - 4, 2);
      }
    }
    noise(ctx, w, h, 7000, 0.09);
    noise(ctx, w, h, 1200, 0.12, false);
    // rachaduras
    for (let i = 0; i < 4; i++) {
      ctx.strokeStyle = 'rgba(70,66,58,0.35)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      let x = rand(0, w);
      let y = rand(0, h);
      ctx.moveTo(x, y);
      for (let k = 0; k < 6; k++) {
        x += rand(-30, 30);
        y += rand(-30, 30);
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }, [1, 1]);
}

export function grassTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#4d7a3a';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 12000; i++) {
      const g = randInt(70, 150);
      ctx.fillStyle = `rgba(${randInt(35, 90)},${g},${randInt(35, 70)},${rand(0.15, 0.55)})`;
      ctx.fillRect(rand(0, w), rand(0, h), rand(1, 2.5), rand(1, 4));
    }
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = `rgba(120,100,60,${rand(0.04, 0.12)})`;
      ctx.beginPath();
      ctx.ellipse(rand(0, w), rand(0, h), rand(20, 80), rand(15, 50), rand(0, 3), 0, Math.PI * 2);
      ctx.fill();
    }
  }, [1, 1]);
}

export function sandTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#d8bd8c';
    ctx.fillRect(0, 0, w, h);
    noise(ctx, w, h, 5000, 0.14);
    for (let i = 0; i < 20; i++) {
      ctx.strokeStyle = `rgba(180,150,105,${rand(0.08, 0.2)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, rand(0, h));
      ctx.bezierCurveTo(w * 0.3, rand(0, h), w * 0.6, rand(0, h), w, rand(0, h));
      ctx.stroke();
    }
  }, [1, 1]);
}

export function concreteTexture(color = '#8f8b83') {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    noise(ctx, w, h, 4000, 0.12);
    noise(ctx, w, h, 900, 0.14, false);
  }, [1, 1]);
}

export function woodTexture() {
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#8d5f3a';
    ctx.fillRect(0, 0, w, h);
    const planks = 6;
    const ph = h / planks;
    for (let i = 0; i < planks; i++) {
      ctx.fillStyle = `rgba(${randInt(120, 155)},${randInt(78, 105)},${randInt(45, 65)},1)`;
      ctx.fillRect(0, i * ph + 1, w, ph - 2);
      for (let k = 0; k < 30; k++) {
        ctx.strokeStyle = `rgba(80,50,28,${rand(0.05, 0.18)})`;
        ctx.lineWidth = rand(0.5, 1.6);
        ctx.beginPath();
        const y = i * ph + rand(3, ph - 3);
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(w * 0.3, y + rand(-3, 3), w * 0.6, y + rand(-3, 3), w, y + rand(-3, 3));
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(0, i * ph, w, 1.5);
    }
  }, [1, 1]);
}

export function tileTexture() {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#d9d4c8';
    ctx.fillRect(0, 0, w, h);
    const n = 8;
    const s = w / n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        ctx.fillStyle = `rgba(${randInt(205, 235)},${randInt(200, 228)},${randInt(188, 215)},1)`;
        ctx.fillRect(i * s + 1, j * s + 1, s - 2, s - 2);
      }
    }
    noise(ctx, w, h, 1200, 0.05);
  }, [1, 1]);
}

export function awningTexture(a = '#1d7a57', b = '#f4ead8') {
  return canvasTexture(256, 64, (ctx, w, h) => {
    const stripes = 8;
    const sw = w / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? a : b;
      ctx.fillRect(i * sw, 0, sw, h);
    }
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
    for (let i = 0; i < 90; i++) {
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
    noise(ctx, w, h, 2500, 0.06);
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
