import * as THREE from 'three';
import { formatClock, money as fmtMoney } from '../utils.js';
import { BUS_FARE, CABLE_FARE } from '../systems/transit.js';
import { createHuman } from '../entities/human.js';
import {
  APPEARANCE, TRAITS, CATEGORY_LABELS, itemDef,
} from '../systems/economy.js';
import { inventoryEntries } from '../systems/inventory.js';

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
  'cable-icon': '🚡',
  'school': '🏫',
};

const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

export class UI {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.$ = (id) => document.getElementById(id);

    this.boot = this.$('boot');
    this.start = this.$('start');
    this.creator = this.$('creator');
    this.hud = this.$('hud');
    this.clockEl = this.$('clock');
    this.dayEl = this.$('day-label');
    this.moneyEl = this.$('money');
    this.bankEl = this.$('bank');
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
    this.shopBank = this.$('shop-bank');
    this.shopChip = this.$('shop-chip');
    this.shopTitle = this.$('shop-title');

    this.busEl = this.$('bus');
    this.busStopsEl = this.$('bus-stops');
    this.busMoney = this.$('bus-money');
    this.busBank = this.$('bus-bank');
    this.busSub = this.$('bus-sub');

    this.cableEl = this.$('cable');
    this.cableStopsEl = this.$('cable-stops');
    this.cableMoney = this.$('cable-money');
    this.cableBank = this.$('cable-bank');
    this.cableSub = this.$('cable-sub');

    this.pauseEl = this.$('pause');
    this.pauseSub = this.$('pause-sub');
    this.helpEl = this.$('help');

    this.phoneEl = this.$('phone');
    this.phoneBody = this.$('phone-body');
    this.phoneName = this.$('phone-name');
    this.phoneTabs = [...document.querySelectorAll('[data-phone-tab]')];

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
    this.cableOpen = false;
    this.cableCallback = null;
    this.cableCurrentId = null;
    this.lastMap = 0;

    this.phoneOpen = false;
    this.phoneTab = 'bank';
    this.phoneView = null;
    this.inventoryFilter = 'all';

    this.creatorOpen = false;
    this.creatorCharacter = null;
    this.creatorTraits = [];
    this.previewRenderer = null;
    this.previewScene = null;
    this.previewCamera = null;
    this.previewModel = null;
    this.previewLoopStarted = false;

    this.$('btn-play').addEventListener('click', () => this.handlers.onPlay?.());
    this.$('btn-continue').addEventListener('click', () => this.handlers.onContinue?.());
    this.$('btn-resume').addEventListener('click', () => this.handlers.onResume?.());
    this.$('btn-save').addEventListener('click', () => this.handlers.onSave?.());
    this.$('btn-help').addEventListener('click', () => this.showHelp());
    this.$('btn-help-close').addEventListener('click', () => this.closeHelp());
    this.$('btn-new').addEventListener('click', () => {
      if (confirm('Começar um novo jogo? O progresso salvo será apagado.')) this.handlers.onNew?.();
    });

    this.$('btn-creator-back')?.addEventListener('click', () => this.handlers.onCreatorBack?.());
    this.$('btn-creator-start')?.addEventListener('click', () => this.submitCreator());
    this.$('creator-name')?.addEventListener('input', (e) => {
      if (!this.creatorCharacter) return;
      this.creatorCharacter.name = e.target.value.slice(0, 24);
      this.$('creator-name-preview').textContent = this.creatorCharacter.name || 'Sem nome';
    });
    this.$('creator-options')?.addEventListener('click', (e) => this.onCreatorOption(e));

    this.$('btn-phone-close')?.addEventListener('click', () => this.handlers.onPhoneClose?.());
    this.$('btn-phone-save')?.addEventListener('click', () => this.handlers.onSave?.());
    this.$('hud-phone')?.addEventListener('click', () => this.handlers.onPhoneOpen?.('bank'));
    for (const tab of this.phoneTabs) {
      tab.addEventListener('click', () => {
        this.phoneTab = tab.dataset.phoneTab;
        this.renderPhone();
      });
    }
    this.phoneBody?.addEventListener('click', (e) => this.onPhoneAction(e));
  }

  hideBoot() {
    this.boot.classList.add('hidden');
  }

  showStart(hasSave) {
    this.boot.classList.add('hidden');
    this.start.classList.remove('hidden');
    this.creator.classList.add('hidden');
    this.creatorOpen = false;
    this.$('btn-continue').classList.toggle('hidden', !hasSave);
  }

  hideStart() {
    this.start.classList.add('hidden');
  }

  showHud() {
    this.hud.classList.remove('hidden');
  }

  setClock(hours, day) {
    const weekday = WEEKDAYS[((Math.max(1, day) - 1) % 7 + 7) % 7];
    this.clockEl.textContent = formatClock(hours);
    this.dayEl.textContent = `Dia ${day} · ${weekday}`;
  }

  setMoney(wallet, bank = 0) {
    this.moneyEl.textContent = fmtMoney(wallet);
    if (this.bankEl) this.bankEl.textContent = fmtMoney(bank);
  }

  setNeeds(needs) {
    for (const key of Object.keys(this.needEls)) {
      const el = this.needEls[key];
      const v = Math.max(0, Math.min(100, Number(needs?.[key]) || 0));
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

  // ---------- mercado / lojas ----------
  openShop(items, wallet, onBuy, meta = {}) {
    this.shopOpen = true;
    this.shopCallback = onBuy;
    this.shopItems.innerHTML = '';
    this.shopChip.textContent = meta.chip || 'MERCADO';
    this.shopTitle.textContent = meta.title || 'Bom Preço';
    items.forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'shop-item';
      btn.dataset.index = idx;
      btn.innerHTML = `
        <span class="si-ico">${item.icon}</span>
        <span class="si-info"><b>${esc(item.name)}</b><span>${esc(item.desc)}</span></span>
        <span class="si-price">R$ ${fmtMoney(item.price)}</span>
        <kbd>${idx + 1}</kbd>
      `;
      btn.addEventListener('click', () => this.shopCallback?.(idx));
      this.shopItems.appendChild(btn);
    });
    this.updateShopMoney(wallet, items, meta.bank || 0);
    this.shopEl.classList.remove('hidden');
  }

  updateShopMoney(wallet, items, bank = 0) {
    this.shopMoney.textContent = `R$ ${fmtMoney(wallet)}`;
    if (this.shopBank) this.shopBank.textContent = `Banco: R$ ${fmtMoney(bank)}`;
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
  openBus(stops, wallet, currentId, onTravel, bank = 0) {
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
      const keyLabel = idx < 9 ? String(idx + 1) : '0';
      btn.innerHTML = `
        <span class="si-ico">${stop.icon}</span>
        <span class="si-info"><b>${esc(stop.name)}</b><span>${here ? 'Você está aqui' : esc(stop.sub)}</span></span>
        <span class="si-price">${here ? '—' : `R$ ${BUS_FARE}`}</span>
        <kbd>${keyLabel}</kbd>
      `;
      btn.addEventListener('click', () => this.busCallback?.(idx));
      this.busStopsEl.appendChild(btn);
    });

    this.busSub.textContent = `Tarifa única de R$ ${BUS_FARE},00. O ônibus faz a rota e o tempo passa.`;
    this.updateBusMoney(wallet, stops, bank);
    this.busEl.classList.remove('hidden');
  }

  updateBusMoney(wallet, stops, bank = 0) {
    this.busMoney.textContent = `R$ ${fmtMoney(wallet)}`;
    if (this.busBank) this.busBank.textContent = `Banco: R$ ${fmtMoney(bank)}`;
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

  // ---------- bondinho ----------
  openCable(stops, wallet, currentId, onTravel, bank = 0) {
    this.cableOpen = true;
    this.cableCallback = onTravel;
    this.cableCurrentId = currentId;
    this.cableStopsEl.innerHTML = '';

    stops.forEach((stop, idx) => {
      const here = stop.id === currentId;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'shop-item bus-item';
      btn.dataset.index = idx;
      btn.innerHTML = `
        <span class="si-ico">${stop.icon}</span>
        <span class="si-info"><b>${esc(stop.name)}</b><span>${here ? 'Você está aqui' : esc(stop.sub)}</span></span>
        <span class="si-price">${here ? '—' : `R$ ${CABLE_FARE}`}</span>
        <kbd>${idx + 1}</kbd>
      `;
      btn.addEventListener('click', () => this.cableCallback?.(idx));
      this.cableStopsEl.appendChild(btn);
    });

    this.cableSub.textContent = `Tarifa única de R$ ${CABLE_FARE},00. O bondinho leva você até o destino e o tempo passa.`;
    this.updateCableMoney(wallet, stops, bank);
    this.cableEl.classList.remove('hidden');
  }

  updateCableMoney(wallet, stops, bank = 0) {
    this.cableMoney.textContent = `R$ ${fmtMoney(wallet)}`;
    if (this.cableBank) this.cableBank.textContent = `Banco: R$ ${fmtMoney(bank)}`;
    [...this.cableStopsEl.children].forEach((btn, idx) => {
      const stop = stops?.[idx];
      if (!stop) return;
      const here = stop.id === this.cableCurrentId;
      btn.classList.toggle('here', here);
      btn.classList.toggle('disabled', here || wallet < CABLE_FARE);
    });
  }

  closeCable() {
    this.cableOpen = false;
    this.cableCallback = null;
    this.cableCurrentId = null;
    this.cableEl.classList.add('hidden');
  }

  // ---------- criação de personagem ----------
  openCreator(character, traits = []) {
    this.creatorOpen = true;
    this.creatorCharacter = { ...character };
    this.creatorTraits = traits.slice(0, 2);
    this.start.classList.add('hidden');
    this.creator.classList.remove('hidden');
    this.$('creator-name').value = this.creatorCharacter.name || '';
    this.$('creator-name-preview').textContent = this.creatorCharacter.name || 'Sem nome';
    this.buildCreatorOptions();
    this.initCreatorPreview();
    this.renderPreviewModel();
    this.updateTraitSummary();
  }

  closeCreator() {
    this.creatorOpen = false;
    this.creator.classList.add('hidden');
  }

  buildCreatorOptions() {
    const root = this.$('creator-options');
    if (!root) return;
    const swatchGroup = (field, label, colors) => `
      <section class="creator-group">
        <h4>${label}</h4>
        <div class="swatches">
          ${colors.map((color) => `
            <button type="button" class="swatch ${this.creatorCharacter[field] === color ? 'on' : ''}"
              style="--c:${color}" data-field="${field}" data-value="${color}"
              aria-label="${label}: ${color}"></button>
          `).join('')}
        </div>
      </section>
    `;
    const pillGroup = (field, label, options) => `
      <section class="creator-group">
        <h4>${label}</h4>
        <div class="pills">
          ${options.map((opt) => `
            <button type="button" class="pill ${this.creatorCharacter[field] === opt.value ? 'on' : ''}"
              data-field="${field}" data-value="${opt.value}">${esc(opt.label)}</button>
          `).join('')}
        </div>
      </section>
    `;

    root.innerHTML = `
      ${swatchGroup('skin', 'Tom de pele', APPEARANCE.skins)}
      ${swatchGroup('hair', 'Cor do cabelo', APPEARANCE.hairs)}
      ${pillGroup('hairStyle', 'Penteado', APPEARANCE.hairStyles)}
      ${swatchGroup('eyeColor', 'Olhos', APPEARANCE.eyes)}
      ${swatchGroup('shirt', 'Camisa', APPEARANCE.shirts)}
      ${swatchGroup('pants', 'Calça', APPEARANCE.pants)}
      ${swatchGroup('shoes', 'Calçado', APPEARANCE.shoes)}
      ${pillGroup('accessory', 'Acessório', APPEARANCE.accessories)}
      <section class="creator-group creator-traits">
        <h4>Personalidade <small>escolha até 2</small></h4>
        <div class="trait-grid" id="creator-traits">
          ${Object.entries(TRAITS).map(([id, trait]) => `
            <button type="button" class="trait-card ${this.creatorTraits.includes(id) ? 'on' : ''}"
              data-trait="${id}">
              <span>${trait.icon}</span>
              <b>${esc(trait.name)}</b>
              <small>${esc(trait.desc)}</small>
            </button>
          `).join('')}
        </div>
      </section>
    `;
  }

  onCreatorOption(event) {
    const traitBtn = event.target.closest('[data-trait]');
    if (traitBtn) {
      const id = traitBtn.dataset.trait;
      if (this.creatorTraits.includes(id)) {
        this.creatorTraits = this.creatorTraits.filter((t) => t !== id);
      } else if (this.creatorTraits.length < 2) {
        this.creatorTraits.push(id);
      } else {
        this.notify('Escolha no máximo 2 características.', 'warn');
        return;
      }
      for (const btn of this.creator.querySelectorAll('[data-trait]')) {
        btn.classList.toggle('on', this.creatorTraits.includes(btn.dataset.trait));
      }
      this.updateTraitSummary();
      return;
    }

    const btn = event.target.closest('[data-field]');
    if (!btn) return;
    const { field, value } = btn.dataset;
    if (!this.creatorCharacter) return;
    this.creatorCharacter[field] = value;
    for (const sibling of btn.parentElement.querySelectorAll('[data-field]')) {
      sibling.classList.toggle('on', sibling === btn);
    }
    this.renderPreviewModel();
  }

  updateTraitSummary() {
    const el = this.$('creator-trait-preview');
    if (!el) return;
    el.innerHTML = this.creatorTraits.length
      ? this.creatorTraits.map((id) => {
        const t = TRAITS[id];
        return `<span class="mini-trait">${t.icon} ${esc(t.name)}</span>`;
      }).join('')
      : '<span class="mini-trait muted">Sem características escolhidas</span>';
  }

  submitCreator() {
    if (!this.creatorCharacter) return;
    const name = this.creatorCharacter.name.trim() || 'Morador';
    this.creatorCharacter.name = name.slice(0, 24);
    this.handlers.onCreatorStart?.({
      character: { ...this.creatorCharacter },
      traits: this.creatorTraits.slice(),
    });
  }

  initCreatorPreview() {
    if (this.previewRenderer) return;
    const canvas = this.$('creator-canvas');
    if (!canvas) return;
    this.previewRenderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.previewRenderer.setSize(320, 400, false);
    this.previewRenderer.outputColorSpace = THREE.SRGBColorSpace;
    this.previewScene = new THREE.Scene();
    this.previewCamera = new THREE.PerspectiveCamera(32, 320 / 400, 0.1, 20);
    this.previewCamera.position.set(0, 1.35, 3.15);
    this.previewCamera.lookAt(0, 1.05, 0);

    const hemi = new THREE.HemisphereLight(0xdff5e8, 0x2b241f, 1.5);
    this.previewScene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff0d0, 2.4);
    key.position.set(2.4, 3.4, 3.0);
    this.previewScene.add(key);
    const rim = new THREE.PointLight(0xffd166, 12, 8, 2);
    rim.position.set(-2.2, 2.2, 1.4);
    this.previewScene.add(rim);
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(0.85, 40),
      new THREE.MeshStandardMaterial({ color: 0x123f31, roughness: 0.7, metalness: 0.05 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.01;
    this.previewScene.add(floor);

    if (!this.previewLoopStarted) {
      this.previewLoopStarted = true;
      const loop = (t) => {
        requestAnimationFrame(loop);
        if (!this.creatorOpen || !this.previewRenderer || !this.previewModel) return;
        this.previewModel.group.rotation.y = Math.sin(t * 0.00045) * 0.32;
        this.previewRenderer.render(this.previewScene, this.previewCamera);
      };
      requestAnimationFrame(loop);
    }
  }

  renderPreviewModel() {
    if (!this.previewScene || !this.creatorCharacter) return;
    if (this.previewModel) {
      this.previewScene.remove(this.previewModel.group);
      this.previewModel.group.traverse((m) => {
        if (m.isMesh) {
          m.geometry?.dispose?.();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose?.());
          else m.material?.dispose?.();
        }
      });
      this.previewModel = null;
    }
    const model = createHuman({
      shirt: this.creatorCharacter.shirt,
      pants: this.creatorCharacter.pants,
      skin: this.creatorCharacter.skin,
      hair: this.creatorCharacter.hair,
      hairStyle: this.creatorCharacter.hairStyle,
      eyeColor: this.creatorCharacter.eyeColor,
      shoes: this.creatorCharacter.shoes,
      accessory: this.creatorCharacter.accessory,
    });
    model.group.position.y = 0.05;
    this.previewScene.add(model.group);
    this.previewModel = model;
    if (this.previewRenderer) this.previewRenderer.render(this.previewScene, this.previewCamera);
  }

  // ---------- celular ----------
  openPhone(view, tab = 'bank') {
    this.phoneOpen = true;
    this.phoneView = view;
    this.phoneTab = tab;
    this.phoneEl.classList.remove('hidden');
    this.renderPhone();
  }

  setPhoneView(view) {
    this.phoneView = view;
    if (this.phoneOpen) this.renderPhone();
  }

  setBankAmount(amount) {
    const input = this.$('phone-amount');
    if (input) input.value = String(Math.max(1, Math.floor(Number(amount) || 0)));
  }

  closePhone() {
    this.phoneOpen = false;
    this.phoneEl.classList.add('hidden');
    this.phoneView = null;
  }

  renderPhone() {
    if (!this.phoneBody || !this.phoneView) return;
    const view = this.phoneView;
    const state = view.state;
    this.phoneName.textContent = `${state.character?.name || 'Morador'} · ${view.homeName}`;
    for (const tab of this.phoneTabs) {
      tab.classList.toggle('on', tab.dataset.phoneTab === this.phoneTab);
    }

    if (this.phoneTab === 'inventory') {
      this.renderInventory(state);
      return;
    }
    if (this.phoneTab === 'profile') {
      this.renderProfile(view);
      return;
    }
    if (this.phoneTab === 'bills') {
      this.renderBills(view);
      return;
    }
    this.renderBank(view);
  }

  renderBank(view) {
    const state = view.state;
    const txs = Array.isArray(state.transactions) ? state.transactions.slice(0, 24) : [];
    this.phoneBody.innerHTML = `
      <div class="phone-balances">
        <div class="balance-card">
          <span>👛 Carteira</span>
          <b>R$ ${fmtMoney(state.money)}</b>
        </div>
        <div class="balance-card bank">
          <span>🏦 Conta bancária</span>
          <b>R$ ${fmtMoney(state.bank)}</b>
        </div>
      </div>
      <div class="bank-controls">
        <label class="bank-amount">Valor (R$)
          <input id="phone-amount" type="number" min="1" step="1" value="50" inputmode="numeric" />
        </label>
        <div class="bank-buttons">
          <button class="btn btn-primary btn-sm" data-phone-action="deposit">Depositar</button>
          <button class="btn btn-ghost btn-sm" data-phone-action="withdraw">Sacar</button>
        </div>
        <div class="quick-row">
          ${[20, 50, 100, 200].map((v) => `<button class="quick" data-phone-action="quick" data-amount="${v}">R$ ${v}</button>`).join('')}
        </div>
      </div>
      <h3 class="phone-sec">Histórico de transações</h3>
      <div class="tx-list">
        ${txs.length ? txs.map((tx) => {
          const positive = tx.amount >= 0;
          const when = `Dia ${tx.day} · ${formatClock(tx.time)}`;
          return `
            <div class="tx-item">
              <span class="tx-ico">${positive ? '⬆️' : '⬇️'}</span>
              <div class="tx-info"><b>${esc(tx.label)}</b><span>${when} · ${tx.account === 'bank' ? 'Banco' : tx.account === 'debt' ? 'Dívida' : 'Carteira'}</span></div>
              <strong class="${positive ? 'pos' : 'neg'}">${positive ? '+' : '−'} R$ ${fmtMoney(Math.abs(tx.amount))}</strong>
            </div>
          `;
        }).join('') : '<p class="empty">Nenhuma transação ainda. Trabalhe, compre e movimente sua conta.</p>'}
      </div>
    `;
  }

  renderInventory(state) {
    const all = inventoryEntries(state.inventory || []);
    const filters = [
      ['all', 'Tudo'], ['food', 'Comida'], ['drink', 'Bebida'], ['clothing', 'Roupas'],
      ['accessory', 'Acessórios'], ['decor', 'Decoração'], ['misc', 'Outros'],
    ];
    const filtered = this.inventoryFilter === 'all'
      ? all
      : all.filter((entry) => entry.def.category === this.inventoryFilter);
    const equipped = state.equipped || {};

    this.phoneBody.innerHTML = `
      <div class="inv-filters">
        ${filters.map(([id, label]) => `<button class="quick ${this.inventoryFilter === id ? 'on' : ''}" data-inv-filter="${id}">${label}</button>`).join('')}
      </div>
      <div class="inv-list">
        ${filtered.length ? filtered.map(({ id, qty, def }) => {
          const action = def.category === 'food' || def.category === 'drink' || def.category === 'misc'
            ? 'use-item'
            : def.category === 'clothing' || def.category === 'accessory'
              ? 'equip-item'
              : 'place-item';
          const label = action === 'use-item' ? 'Usar' : action === 'equip-item' ? 'Equipar' : 'Colocar';
          const isEquipped = (def.slot && equipped[def.slot] === id);
          const atHome = !!viewIsHome(state);
          const disabled = action === 'place-item' && !atHome;
          return `
            <div class="inv-item">
              <span class="si-ico">${def.icon}</span>
              <div class="inv-info">
                <b>${esc(def.name)} <em>x${qty}</em></b>
                <span>${esc(def.desc)}</span>
                <small>${CATEGORY_LABELS[def.category] || def.category}${def.effect ? ` · ${Object.entries(def.effect).map(([k, v]) => `${needLabel(k)} ${v > 0 ? '+' : ''}${v}`).join(', ')}` : ''}</small>
              </div>
              <button class="btn btn-ghost btn-sm inv-action" data-phone-action="${action}" data-id="${id}"
                ${isEquipped || disabled ? 'disabled' : ''}>
                ${isEquipped ? 'Equipado' : disabled ? 'Em casa' : label}
              </button>
            </div>
          `;
        }).join('') : '<p class="empty">Seu inventário está vazio. Compre comida, roupas e decoração pela cidade.</p>'}
      </div>
      <p class="phone-help">Coloque decoração enquanto estiver em casa. Roupas e acessórios podem ser equipados a qualquer momento.</p>
    `;
  }

  renderProfile(view) {
    const state = view.state;
    const traitIds = Array.isArray(state.traits) ? state.traits : [];
    const job = view.profession;
    const xpNext = Math.max(1, job.level * 100);
    const pct = Math.min(100, (job.xp / xpNext) * 100);
    const char = state.character || {};
    this.phoneBody.innerHTML = `
      <div class="profile-head">
        <div class="profile-avatar">${char.name?.trim()?.[0]?.toUpperCase() || 'W'}</div>
        <div>
          <h3>${esc(char.name || 'Morador')}</h3>
          <span>${view.homeName} · ${job.shifts} turno(s) de trabalho</span>
        </div>
      </div>
      <div class="trait-row">
        ${traitIds.length ? traitIds.map((id) => {
          const t = TRAITS[id];
          return `<span class="mini-trait" title="${esc(t.desc)}">${t.icon} ${esc(t.name)}</span>`;
        }).join('') : '<span class="mini-trait muted">Sem características</span>'}
      </div>
      <h3 class="phone-sec">Carreira</h3>
      <div class="career-card">
        <div><b>${esc(job.name)}</b><span>${esc(job.place)}</span></div>
        <div class="career-level">Nível ${job.level}</div>
        <div class="xp-track"><i style="width:${pct.toFixed(0)}%"></i></div>
        <small>${job.xp} / ${xpNext} XP para o próximo nível</small>
      </div>
      <h3 class="phone-sec">Aparência</h3>
      <div class="appearance-chips">
        <span class="mini-trait">👕 Camisa ${swatch(char.shirt)}</span>
        <span class="mini-trait">👖 Calça ${swatch(char.pants)}</span>
        <span class="mini-trait">👟 Calçado ${swatch(char.shoes)}</span>
        <span class="mini-trait">💇 ${hairLabel(char.hairStyle)}</span>
        <span class="mini-trait">🕶️ ${accessoryLabel(char.accessory)}</span>
      </div>
      <h3 class="phone-sec">Bem-estar</h3>
      <div class="profile-needs">
        ${Object.keys(this.needEls).map((key) => {
          const v = Math.max(0, Math.min(100, Number(state.needs?.[key]) || 0));
          return `<div class="profile-need"><span>${needLabel(key)}</span><div class="xp-track"><i style="width:${v}%;background:${v <= 15 ? '#ff5f56' : v <= 35 ? '#ffb347' : '#37c989'}"></i></div><b>${v.toFixed(0)}%</b></div>`;
        }).join('')}
      </div>
    `;
  }

  renderBills(view) {
    const state = view.state;
    const rent = view.rent;
    const bills = view.bills;
    const debt = Math.max(0, Math.round(state.debt || 0));
    this.phoneBody.innerHTML = `
      <div class="home-card">
        <span class="home-icon">${state.mansion ? '🏰' : '🏠'}</span>
        <div><b>${esc(view.homeName)}</b><span>${state.mansion ? 'Casa comprada · sem aluguel' : 'Apartamento alugado'}</span></div>
      </div>
      <div class="bill-list">
        <div class="bill-item">
          <div><b>Aluguel</b><span>${rent.dueLabel}</span></div>
          <strong>${rent.amount > 0 ? `R$ ${fmtMoney(rent.amount)}` : '—'}</strong>
          ${rent.amount > 0 ? '<button class="btn btn-ghost btn-sm" data-phone-action="pay-rent">Pagar</button>' : ''}
        </div>
        <div class="bill-item">
          <div><b>Contas da casa</b><span>${bills.dueLabel}</span></div>
          <strong>R$ ${fmtMoney(bills.amount)}</strong>
          <button class="btn btn-ghost btn-sm" data-phone-action="pay-bills">Pagar</button>
        </div>
        ${debt > 0 ? `
          <div class="bill-item debt">
            <div><b>Dívida acumulada</b><span>Pague para evitar cobranças</span></div>
            <strong>R$ ${fmtMoney(debt)}</strong>
            <button class="btn btn-primary btn-sm" data-phone-action="pay-debt">Pagar</button>
          </div>
        ` : ''}
      </div>
      <p class="phone-help">O aluguel e as contas são cobrados automaticamente na data. A conta bancária é usada primeiro; se faltar, a carteira, e o restante vira dívida. Compras e transporte usam a carteira.</p>
    `;
  }

  onPhoneAction(event) {
    const filterBtn = event.target.closest('[data-inv-filter]');
    if (filterBtn) {
      this.inventoryFilter = filterBtn.dataset.invFilter;
      this.renderPhone();
      return;
    }
    const btn = event.target.closest('[data-phone-action]');
    if (!btn || btn.disabled) return;
    const action = btn.dataset.phoneAction;
    if (action === 'quick') {
      const amount = Number(btn.dataset.amount) || 0;
      this.handlers.onPhoneAction?.({ action: 'set-amount', amount });
      return;
    }
    if (action === 'deposit' || action === 'withdraw') {
      const amount = Math.max(0, Math.floor(Number(this.$('phone-amount')?.value) || 0));
      this.handlers.onPhoneAction?.({ action, amount });
      return;
    }
    if (action === 'use-item' || action === 'equip-item' || action === 'place-item') {
      this.handlers.onPhoneAction?.({ action, id: btn.dataset.id });
      return;
    }
    this.handlers.onPhoneAction?.({ action });
  }

  // ---------- pausa / ajuda ----------
  showPause(state) {
    this.pauseSub.textContent = `Dia ${state.day} · ${formatClock(state.time)} · Carteira R$ ${fmtMoney(state.money)} · Banco R$ ${fmtMoney(state.bank)}`;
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

function needLabel(key) {
  return ({
    hunger: 'Fome', thirst: 'Sede', sleep: 'Sono', hygiene: 'Higiene',
    fun: 'Diversão', social: 'Social', energy: 'Energia',
  }[key] || key);
}

function hairLabel(style) {
  return APPEARANCE.hairStyles.find((s) => s.value === style)?.label || 'Curto';
}

function accessoryLabel(value) {
  return APPEARANCE.accessories.find((a) => a.value === value)?.label || 'Sem acessório';
}

function swatch(color) {
  return `<i class="color-dot" style="background:${esc(color || '#888')}"></i>`;
}

// pequena ponte: o UI não conhece as coordenadas da casa, então o Game
// envia `atHome` no view model.
function viewIsHome(state) {
  return !!state?.atHome;
}
