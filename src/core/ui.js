import { formatClock, money as fmtMoney } from '../utils.js';
import { BUS_FARE } from '../systems/transit.js';

const MAP_ICONS = {
  home: '🏠',
  mansion: '🏰',
  market: '🛒',
  restaurant: '🍽️',
  park: '🌳',
  gym: '💪',
  clothes: '👕',
  cinema: '🎬',
  square: '⛲',
  police: '🚓',
  'bus-icon': '🚌',
};

export class UI {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.$ = (id) => document.getElementById(id);

    this.boot = this.$('boot');
    this.start = this.$('start');
    this.hud = this.$('hud');
    this.clockEl = this.$('clock');
    this.dayEl = this.$('day-label');
    this.moneyEl = this.$('money');
    this.wantedEl = this.$('wanted');
    this.wantedVal = this.$('wanted-val');
    this.jailEl = this.$('jail');
    this.jailTime = this.$('jail-time');
    this.promptEl = this.$('prompt');
    this.promptText = this.$('prompt-text');
    this.promptKey = this.$('prompt-key');
    this.fishCount = this.$('fish-count');
    this.needEls = {};
    document.querySelectorAll('.need').forEach((el) => {
      this.needEls[el.dataset.need] = {
        root: el,
        fill: el.querySelector('.need-track i'),
        label: el.querySelector('.need-top b'),
      };
    });

    this.dialogueEl = this.$('dialogue');
    this.dialogueName = this.$('dialogue-name');
    this.dialogueText = this.$('dialogue-text');

    this.shopEl = this.$('shop');
    this.shopItems = this.$('shop-items');
    this.shopMoney = this.$('shop-money');

    this.busEl = this.$('bus');
    this.busStopsEl = this.$('bus-stops');
    this.busMoney = this.$('bus-money');
    this.busSub = this.$('bus-sub');

    this.pauseEl = this.$('pause');
    this.pauseSub = this.$('pause-sub');
    this.helpEl = this.$('help');

    this.notifications = this.$('notifications');
    this.fadeEl = this.$('fade');
    this.toastEl = this.$('toast');
    this.minimap = this.$('minimap');
    this.mapCtx = this.minimap.getContext('2d');

    this.dialogueLines = [];
    this.dialogueIndex = 0;
    this.dialogueOpen = false;
    this.shopOpen = false;
    this.shopCallback = null;
    this.busOpen = false;
    this.busCallback = null;
    this.busCurrentId = null;
    this.lastMap = 0;

    this.$('btn-play').addEventListener('click', () => this.handlers.onPlay?.());
    this.$('btn-continue').addEventListener('click', () => this.handlers.onContinue?.());
    this.$('btn-resume').addEventListener('click', () => this.handlers.onResume?.());
    this.$('btn-save').addEventListener('click', () => this.handlers.onSave?.());
    this.$('btn-help').addEventListener('click', () => this.showHelp());
    this.$('btn-help-close').addEventListener('click', () => this.closeHelp());
    this.$('btn-new').addEventListener('click', () => {
      if (confirm('Começar um novo jogo? O progresso salvo será apagado.')) this.handlers.onNew?.();
    });
  }

  hideBoot() {
    this.boot.classList.add('hidden');
  }

  showStart(hasSave) {
    this.boot.classList.add('hidden');
    this.start.classList.remove('hidden');
    this.$('btn-continue').classList.toggle('hidden', !hasSave);
  }

  hideStart() {
    this.start.classList.add('hidden');
  }

  showHud() {
    this.hud.classList.remove('hidden');
  }

  setClock(hours, day) {
    this.clockEl.textContent = formatClock(hours);
    this.dayEl.textContent = `Dia ${day}`;
  }

  setMoney(v) {
    this.moneyEl.textContent = fmtMoney(v);
  }

  setNeeds(needs) {
    for (const key of Object.keys(this.needEls)) {
      const el = this.needEls[key];
      const v = Math.max(0, Math.min(100, needs[key]));
      el.root.classList.toggle('low', v <= 35);
      el.root.classList.toggle('critical', v <= 15);
      el.fill.style.width = `${v.toFixed(0)}%`;
      el.label.textContent = `${v.toFixed(0)}%`;
    }
  }

  setWanted(v) {
    const val = Math.max(0, Math.min(100, v || 0));
    if (val < 1) {
      this.wantedEl.classList.add('hidden');
      return;
    }
    this.wantedEl.classList.remove('hidden');
    this.wantedEl.classList.toggle('critical', val >= 80);
    this.wantedVal.textContent = `${Math.round(val)}%`;
  }

  showJail(seconds) {
    this.jailEl.classList.remove('hidden');
    this.setJailTime(seconds);
  }

  setJailTime(seconds) {
    const s = Math.max(0, Math.ceil(seconds));
    this.jailTime.textContent = `${s}s`;
  }

  hideJail() {
    this.jailEl.classList.add('hidden');
  }

  setPrompt(text, key = 'E') {
    if (!text) {
      this.promptEl.classList.add('hidden');
    } else {
      this.promptEl.classList.remove('hidden');
      this.promptText.textContent = text;
      if (this.promptKey) this.promptKey.textContent = key;
    }
  }

  setFish(count) {
    if (this.fishCount) this.fishCount.textContent = String(Math.max(0, count || 0));
  }

  notify(text, type = '') {
    const div = document.createElement('div');
    div.className = `toast-item ${type}`;
    div.textContent = text;
    this.notifications.appendChild(div);
    while (this.notifications.children.length > 4) this.notifications.firstChild.remove();
    setTimeout(() => div.remove(), 4000);
  }

  toast(text) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('on');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => this.toastEl.classList.remove('on'), 2200);
  }

  // ---------- diálogo ----------
  showDialogue(name, lines) {
    this.dialogueLines = lines.slice();
    this.dialogueIndex = 0;
    this.dialogueOpen = true;
    this.dialogueName.textContent = name;
    this.dialogueText.textContent = this.dialogueLines[0] || '...';
    this.dialogueEl.classList.remove('hidden');
  }

  advanceDialogue() {
    if (!this.dialogueOpen) return false;
    this.dialogueIndex++;
    if (this.dialogueIndex >= this.dialogueLines.length) {
      this.hideDialogue();
      return false;
    }
    this.dialogueText.textContent = this.dialogueLines[this.dialogueIndex];
    return true;
  }

  hideDialogue() {
    this.dialogueOpen = false;
    this.dialogueEl.classList.add('hidden');
  }

  // ---------- mercado ----------
  openShop(items, wallet, onBuy) {
    this.shopOpen = true;
    this.shopCallback = onBuy;
    this.shopItems.innerHTML = '';
    items.forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'shop-item';
      btn.dataset.index = idx;
      btn.innerHTML = `
        <span class="si-ico">${item.icon}</span>
        <span class="si-info"><b>${item.name}</b><span>${item.desc}</span></span>
        <span class="si-price">R$ ${item.price}</span>
        <kbd>${idx + 1}</kbd>
      `;
      btn.addEventListener('click', () => this.shopCallback?.(idx));
      this.shopItems.appendChild(btn);
    });
    this.updateShopMoney(wallet, items);
    this.shopEl.classList.remove('hidden');
  }

  updateShopMoney(wallet, items) {
    this.shopMoney.textContent = `R$ ${fmtMoney(wallet)}`;
    [...this.shopItems.children].forEach((btn, idx) => {
      const item = items?.[idx];
      if (item) btn.classList.toggle('disabled', wallet < item.price);
    });
  }

  closeShop() {
    this.shopOpen = false;
    this.shopCallback = null;
    this.shopEl.classList.add('hidden');
  }

  // ---------- ponto de ônibus ----------
  openBus(stops, wallet, currentId, onTravel) {
    this.busOpen = true;
    this.busCallback = onTravel;
    this.busCurrentId = currentId;
    this.busStopsEl.innerHTML = '';

    stops.forEach((stop, idx) => {
      const here = stop.id === currentId;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'shop-item bus-item';
      btn.dataset.index = idx;
      btn.innerHTML = `
        <span class="si-ico">${stop.icon}</span>
        <span class="si-info"><b>${stop.name}</b><span>${here ? 'Você está aqui' : stop.sub}</span></span>
        <span class="si-price">${here ? '—' : `R$ ${BUS_FARE}`}</span>
        <kbd>${idx + 1}</kbd>
      `;
      btn.addEventListener('click', () => this.busCallback?.(idx));
      this.busStopsEl.appendChild(btn);
    });

    this.busSub.textContent = `Tarifa única de R$ ${BUS_FARE},00. O ônibus faz a rota e o tempo passa.`;
    this.updateBusMoney(wallet, stops);
    this.busEl.classList.remove('hidden');
  }

  updateBusMoney(wallet, stops) {
    this.busMoney.textContent = `R$ ${fmtMoney(wallet)}`;
    [...this.busStopsEl.children].forEach((btn, idx) => {
      const stop = stops?.[idx];
      if (!stop) return;
      const here = stop.id === this.busCurrentId;
      btn.classList.toggle('here', here);
      btn.classList.toggle('disabled', here || wallet < BUS_FARE);
    });
  }

  closeBus() {
    this.busOpen = false;
    this.busCallback = null;
    this.busCurrentId = null;
    this.busEl.classList.add('hidden');
  }

  // ---------- pausa / ajuda ----------
  showPause(state) {
    this.pauseSub.textContent = `Dia ${state.day} · ${formatClock(state.time)} · R$ ${fmtMoney(state.money)}`;
    this.pauseEl.classList.remove('hidden');
  }

  hidePause() {
    this.pauseEl.classList.add('hidden');
  }

  showHelp() {
    this.helpEl.classList.remove('hidden');
  }

  closeHelp() {
    this.helpEl.classList.add('hidden');
  }

  get helpOpen() {
    return !this.helpEl.classList.contains('hidden');
  }

  get pauseOpen() {
    return !this.pauseEl.classList.contains('hidden');
  }

  fade(on) {
    this.fadeEl.classList.toggle('on', on);
  }

  // ---------- minimapa ----------
  drawMinimap(city, player, npcs, bike, car, force = false) {
    const now = performance.now();
    if (!force && now - this.lastMap < 90) return;
    this.lastMap = now;

    const ctx = this.mapCtx;
    const W = this.minimap.width;
    const H = this.minimap.height;
    const half = W / 2;
    const scale = 1.08;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0d2a21';
    ctx.fillRect(0, 0, W, H);

    const px = player.position.x;
    const pz = player.position.z;
    const toX = (x) => half + (x - px) * scale;
    const toY = (z) => half + (z - pz) * scale;

    // mar
    if (px > 80) {
      ctx.fillStyle = '#1f5568';
      ctx.fillRect(toX(176), 0, W, H);
      ctx.fillStyle = '#c8ad7e';
      ctx.fillRect(toX(174), 0, 2 * scale, H);
    }

    // ruas
    ctx.strokeStyle = '#2e3437';
    ctx.lineWidth = 10 * scale;
    ctx.lineCap = 'butt';
    for (const r of city.mapRoads) {
      ctx.beginPath();
      ctx.moveTo(toX(r.x1), toY(r.z1));
      ctx.lineTo(toX(r.x2), toY(r.z2));
      ctx.stroke();
    }

    // quadras
    for (const b of city.mapBlocks) {
      if (b.type.endsWith('-icon')) continue;
      let fill = '#17493a';
      if (b.type === 'park' || b.type === 'square') fill = '#2a6b3a';
      else if (b.type === 'home') fill = '#245846';
      else if (b.type === 'mansion') fill = '#4a3a24';
      else if (b.type === 'police') fill = '#24395c';
      else if (b.type !== 'residential') fill = '#2a5847';
      ctx.fillStyle = fill;
      const s = 30 * scale;
      ctx.fillRect(toX(b.x) - s / 2, toY(b.z) - s / 2, s, s);
    }

    // ícones
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const b of city.mapBlocks) {
      const icon = MAP_ICONS[b.type];
      if (!icon) continue;
      const age = Math.hypot(b.x - px, b.z - pz);
      const size = age < 40 ? 15 : 11;
      ctx.font = `${size}px serif`;
      ctx.fillText(icon, toX(b.x), toY(b.z));
    }

    // NPCs
    for (const npc of npcs) {
      const d = Math.hypot(npc.position.x - px, npc.position.z - pz);
      if (d > 88) continue;
      ctx.fillStyle = 'rgba(255, 209, 102, 0.85)';
      ctx.beginPath();
      ctx.arc(toX(npc.position.x), toY(npc.position.z), 1.7, 0, Math.PI * 2);
      ctx.fill();
    }

    // bicicleta
    if (bike) {
      ctx.fillStyle = '#ff9f5a';
      ctx.beginPath();
      ctx.arc(toX(bike.position.x), toY(bike.position.z), 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // carro do jogador
    if (car) {
      ctx.fillStyle = '#d8433a';
      ctx.strokeStyle = 'rgba(6,24,18,0.85)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(toX(car.position.x), toY(car.position.z), 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // jogador
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(Math.atan2(Math.sin(player.facing), -Math.cos(player.facing)));
    ctx.fillStyle = '#ffd166';
    ctx.strokeStyle = 'rgba(6,24,18,0.9)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.2, 5);
    ctx.lineTo(0, 2.6);
    ctx.lineTo(-4.2, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // anel interno
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.stroke();
  }
}
