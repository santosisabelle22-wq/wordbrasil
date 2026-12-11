import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { clamp, damp, formatClock, money as fmtMoney, wait } from '../utils.js';
import { WorldSky } from '../world/sky.js';
import { Weather } from '../world/weather.js';
import { Environment } from '../world/environment.js';
import { createPostFX } from '../world/postfx.js';
import { buildCity } from '../world/city.js';
import { buildInterior } from '../world/interior.js';
import { buildJail } from '../world/jail.js';
import { buildPoliceInterior } from '../world/policeInterior.js';
import { buildFish } from '../world/fish.js';
import { BUS_STOPS, BUS_FARE, findBusStop } from '../systems/transit.js';
import { Player } from '../entities/player.js';
import { NPC } from '../entities/npc.js';
import { Traffic } from '../entities/traffic.js';
import { Bike } from '../entities/bike.js';
import { PlayerCar } from '../entities/car.js';
import { UI } from './ui.js';
import {
  SHOP_ITEMS, RESTAURANT, CINEMA, CLOTHES, JOBS, MANSION_PRICE, applyEffect, canPay,
} from '../systems/economy.js';

const SAVE_KEY = 'wordbrasil.save.v1';

const NPC_NAMES = [
  'Ana', 'Bruno', 'Carla', 'Diego', 'Eduarda', 'Felipe', 'Gabriela', 'Hugo',
  'Isabela', 'João', 'Karina', 'Lucas', 'Marina', 'Nelson', 'Otávio', 'Paula',
  'Rafael', 'Sofia', 'Tiago', 'Vitória', 'Wesley', 'Yasmin',
];

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.state = null;
    this.running = false;
    this.paused = true;
    this.cutscene = false;
    this.riding = false;
    this.driving = false;
    this.focus = null;
    this.lastPrompt = null;
    this.lastNight = -1;
    this.hudTimer = 0;
    this.autosave = 0;
    this.lowWarn = {};
    this.keys = new Set();
    this.cameraYaw = Math.PI;
    this.cameraPitch = 0.26;
    this.cameraDist = CONFIG.camera.distance;
    this.currentDist = CONFIG.camera.distance;
    this.warned = {};
    this.dragging = false;
    this.lastMouseX = 0;
    this.lastMouseY = 0;
    this.lastFrame = performance.now();
    this.fx = null;
    this.env = null;
    this.lastWet = -1;
    this.inside = false;
    this.lastOutdoor = null;
    this.inPolice = false;
    this.jailed = false;
    this.jailRemaining = 0;
    this.arrestTimer = null;
    this.policeT = 0;
    this.katanaHitTimer = null;
    this.busStopId = null;
  }

  async init() {
    // ---------- renderer ----------
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.08, 1200);

    this.sky = new WorldSky(this.scene);
    this.weather = new Weather(this.scene);
    this.env = new Environment(this.renderer, this.scene);

    await new Promise((r) => requestAnimationFrame(r));
    this.city = buildCity(this.scene);
    await new Promise((r) => requestAnimationFrame(r));

    this.interior = buildInterior(this.scene);
    this.jail = buildJail(this.scene);
    this.policeInterior = buildPoliceInterior(this.scene);
    this.fish = buildFish(this.scene, this.city);

    this.player = new Player(this.scene, this.city.spawn);
    this.player.facing = 0;
    this.player.group.rotation.y = 0;

    this.bike = new Bike(this.scene, this.city.bikeSpawn);
    this.car = new PlayerCar(this.scene, this.city.carSpawn);

    // moradores
    this.npcs = [];
    let nameIdx = 0;
    this.city.npcRoutes.forEach((route, idx) => {
      const count = idx % 3 === 0 ? 2 : 1;
      for (let k = 0; k < count; k++) {
        const npc = new NPC(this.scene, {
          name: NPC_NAMES[nameIdx++ % NPC_NAMES.length],
          route: route.points,
          speed: route.speed * (0.85 + Math.random() * 0.3),
        });
        // espalha os moradores pelo percurso
        const start = Math.floor((k / count) * route.points.length);
        npc.segment = (start + 1) % route.points.length;
        npc.group.position.set(route.points[start].x, 0.07, route.points[start].z);
        this.npcs.push(npc);
      }
    });
    for (const idle of this.city.npcIdle) {
      this.npcs.push(new NPC(this.scene, {
        name: idle.name,
        lines: idle.lines,
        idle: true,
        x: idle.x,
        z: idle.z,
        ry: idle.ry,
      }));
    }

    this.traffic = new Traffic(this.scene, this.city.trafficRoutes);

    this.state = this.defaultState();
    this.ui = new UI({
      onPlay: () => this.startNew(),
      onContinue: () => this.loadAndStart(),
      onResume: () => this.resume(),
      onSave: () => { this.save(); this.ui.toast('Jogo salvo'); },
      onNew: () => this.startNew(true),
    });

    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 20;
    this.fx = await createPostFX(this.renderer, this.scene, this.camera);

    // posição inicial da câmera
    this.snapCamera();
    this.sky.update(0.016, this.state.time, this.player.position, this.camera);
    this.env.update(this.state.time, this.sky.nightFactor, 0, this.sky.sunDir, this.sky.sun.color);
    this.renderFrame(0.016);

    this.bindEvents();
    this.ui.showStart(this.hasSave());
    this.lastFrame = performance.now();
    this.loop();
  }

  defaultState() {
    return {
      money: CONFIG.start.money,
      needs: { ...CONFIG.start.needs },
      time: CONFIG.time.start,
      day: CONFIG.time.startDay,
      cooldowns: {},
      shirt: '#2f7a55',
      talks: {},
      loot: {},
      wanted: 0,
      fishCaught: 0,
      mansion: false,
    };
  }

  hasSave() {
    try {
      return !!localStorage.getItem(SAVE_KEY);
    } catch {
      return false;
    }
  }

  // ---------- entrada ----------
  bindEvents() {
    window.addEventListener('resize', () => this.onResize());

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (!this.locked && this.running && !this.paused && !this.blockingUI && !this.cutscene) {
        this.openPause();
      }
    });

    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
      this.keys.add(e.code);

      if (e.code === 'KeyE' && !e.repeat) this.onInteract();
      if (e.code === 'KeyF' && !e.repeat) this.swingKatana();
      if (e.code === 'Escape' && !e.repeat) this.onEscape();
      if (e.code === 'Space' && !e.repeat) {
        if (this.canPlay() && !this.riding && !this.driving) this.player.jump();
      }
      if (this.ui.shopOpen && /^Digit[1-4]$/.test(e.code)) {
        const idx = Number(e.code.slice(5)) - 1;
        this.buyItem(idx);
      }
      if (this.ui.busOpen && /^Digit[1-9]$/.test(e.code)) {
        this.travelBus(Number(e.code.slice(5)) - 1);
      }
      if (e.code === 'KeyH' && !e.repeat && !this.running) this.ui.showHelp();
    });

    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    // Câmera: pointer lock quando disponível; arrastar o mouse como alternativa
    document.addEventListener('mousemove', (e) => {
      const locked = document.pointerLockElement === this.canvas;
      if (!locked && !this.dragging) return;
      if (!this.canPlay()) return;

      let dx;
      let dy;
      if (locked) {
        dx = e.movementX || 0;
        dy = e.movementY || 0;
      } else {
        dx = e.clientX - this.lastMouseX;
        dy = e.clientY - this.lastMouseY;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        // arrasto precisa de um pouco mais de sensibilidade que o pointer lock
        dx *= 2.1;
        dy *= 2.1;
      }

      this.cameraYaw -= dx * CONFIG.camera.sensitivity;
      this.cameraPitch = clamp(
        this.cameraPitch + dy * CONFIG.camera.sensitivity,
        CONFIG.camera.minPitch,
        CONFIG.camera.maxPitch
      );
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.canPlay()) return;
      this.dragging = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      if (document.pointerLockElement !== this.canvas) this.requestLock();
    });

    window.addEventListener('mouseup', () => { this.dragging = false; });
    window.addEventListener('blur', () => { this.dragging = false; });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('wheel', (e) => {
      if (!this.running || this.blockingUI) return;
      this.cameraDist = clamp(this.cameraDist + Math.sign(e.deltaY) * 0.4, 2.6, 7.5);
    }, { passive: true });

    window.addEventListener('beforeunload', () => {
      if (this.running && this.state) this.save();
    });
  }

  get blockingUI() {
    return !!(this.ui && (this.ui.dialogueOpen || this.ui.shopOpen || this.ui.busOpen || this.ui.pauseOpen || this.ui.helpOpen));
  }

  canPlay() {
    return this.running && !this.paused && !this.cutscene && !this.blockingUI;
  }

  requestLock() {
    try {
      const p = this.canvas.requestPointerLock?.();
      if (p && p.catch) p.catch(() => {});
    } catch {
      /* alguns navegadores exigem clique — o jogador pode clicar na tela */
    }
  }

  onEscape() {
    if (!this.ui) return;
    if (this.ui.helpOpen) {
      this.ui.closeHelp();
      return;
    }
    if (this.ui.shopOpen) {
      this.closeShop();
      return;
    }
    if (this.ui.busOpen) {
      this.closeBus();
      return;
    }
    if (this.ui.dialogueOpen) {
      this.ui.hideDialogue();
      this.lastPrompt = null;
      return;
    }
    if (this.ui.pauseOpen) {
      this.resume();
      return;
    }
    if (this.running) this.openPause();
  }

  openPause() {
    if (!this.running || this.cutscene) return;
    this.paused = true;
    this.dragging = false;
    this.keys.clear();
    this.ui.setPrompt(null);
    this.lastPrompt = null;
    this.ui.showPause(this.state);
    document.exitPointerLock?.();
  }

  resume() {
    if (!this.running) return;
    this.ui.hidePause();
    this.paused = false;
    this.lastPrompt = null;
    this.requestLock();
  }

  closeShop() {
    this.ui.closeShop();
    this.lastPrompt = null;
    this.requestLock();
  }

  // ---------- ônibus (linha circular) ----------
  openBus(stopId) {
    this.ui.setPrompt(null);
    this.lastPrompt = null;
    this.keys.clear();
    this.busStopId = stopId;
    this.ui.openBus(BUS_STOPS, this.state.money, stopId, (idx) => this.travelBus(idx));
    document.exitPointerLock?.();
  }

  closeBus() {
    this.ui.closeBus();
    this.busStopId = null;
    this.lastPrompt = null;
    this.requestLock();
  }

  async travelBus(index) {
    if (!this.ui || !this.ui.busOpen || this.cutscene) return;
    const dest = BUS_STOPS[index];
    if (!dest) return;

    const from = findBusStop(this.busStopId);
    if (from && from.id === dest.id) {
      this.ui.notify('Você já está neste ponto de ônibus.', 'warn');
      return;
    }
    if (this.state.money < BUS_FARE) {
      this.ui.notify(`A tarifa é R$ ${BUS_FARE},00. Dinheiro insuficiente.`, 'warn');
      return;
    }

    const distance = from ? Math.hypot(dest.x - from.x, dest.z - from.z) : 0;
    const hours = 0.25 + Math.min(1.1, distance / 500);

    this.state.money -= BUS_FARE;
    this.ui.closeBus();
    this.ui.fade(true);
    this.cutscene = true;
    this.keys.clear();
    this.focus = null;
    this.lastPrompt = null;
    this.ui.setPrompt(null);
    this.ui.notify('Você embarcou no Circular. Boa viagem!', '');
    this.syncHud(true);

    await wait(650);

    this.player.floorY = 0.07;
    this.player.teleport(dest.arrivalX, 0.07, dest.arrivalZ);
    this.player.facing = dest.facing;
    this.player.group.rotation.y = dest.facing;
    this.cameraYaw = dest.cameraYaw;
    this.cameraPitch = 0.24;
    this.advance(hours);
    this.busStopId = null;

    this.syncHud(true);
    this.save();
    this.ui.notify(`Você chegou em ${dest.name} (${hours.toFixed(1)}h de viagem).`, 'good');
    await wait(250);
    this.ui.fade(false);
    this.cutscene = false;
    this.lastPrompt = null;
    this.requestLock();
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    if (this.fx) this.fx.setSize(window.innerWidth, window.innerHeight);
  }

  // ---------- fluxo de jogo ----------
  startNew(fromPause = false) {
    this.state = this.defaultState();
    this.riding = false;
    this.driving = false;
    this.cutscene = false;
    this.paused = false;
    this.running = true;
    this.lowWarn = {};
    this.exitHouse(true);
    this.exitPolice(true);
    this.resetJail();
    this.katanaHitTimer = null;
    if (this.fish) this.fish.reset();
    this.player.floorY = 0.07;
    this.player.teleport(this.city.spawn.x, this.city.spawn.y, this.city.spawn.z);
    this.player.facing = 0;
    this.player.group.rotation.y = 0;
    this.player.setShirt(this.state.shirt);
    if (this.city.setMansionOwned) this.city.setMansionOwned(false);
    this.bike.position.set(this.city.bikeSpawn.x, 0.02, this.city.bikeSpawn.z);
    this.bike.heading = this.city.bikeSpawn.rot;
    this.bike.group.rotation.y = this.bike.heading;
    this.bike.speed = 0;
    if (this.car) this.car.reset(this.city.carSpawn);
    this.player.group.visible = true;
    this.cameraYaw = this.city.spawnYaw;
    this.cameraPitch = 0.26;
    this.cameraDist = CONFIG.camera.distance;
    this.currentDist = CONFIG.camera.distance;

    this.ui.hideStart();
    this.ui.hidePause();
    this.ui.showHud();
    this.syncHud(true);
    this.requestLock();
    this.save();

    if (fromPause) this.ui.notify('Novo jogo iniciado. Boa sorte!', 'good');
    else this.ui.notify('Bem-vindo! WASD para andar e arraste o mouse para olhar.', 'good');
  }

  loadAndStart() {
    if (!this.load()) {
      this.startNew();
      return;
    }
    this.running = true;
    this.paused = false;
    this.cutscene = false;
    this.ui.hideStart();
    this.ui.showHud();
    this.syncHud(true);
    this.requestLock();
    this.ui.notify('Bem-vindo de volta! Arraste o mouse para girar a câmera.', 'good');
  }

  save() {
    if (!this.state) return;
    const inside = (this.inside || this.inPolice || this.jailed) && this.lastOutdoor;
    let pos = inside ? this.lastOutdoor : this.player.position;
    let facing = inside ? this.lastOutdoor.facing : this.player.facing;
    if (!inside && this.driving && this.car) {
      // salva ao lado do carro para não reaparecer dentro da lataria
      const h = this.car.heading;
      pos = {
        x: this.car.position.x + Math.cos(h) * 1.75,
        z: this.car.position.z - Math.sin(h) * 1.75,
      };
      facing = h;
    }
    const data = {
      v: 1,
      state: this.state,
      player: {
        x: pos.x,
        z: pos.z,
        facing,
      },
      bike: {
        x: this.bike.position.x,
        z: this.bike.position.z,
        rot: this.bike.heading,
      },
      car: {
        x: this.car.position.x,
        z: this.car.position.z,
        rot: this.car.heading,
      },
      savedAt: Date.now(),
    };
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
      /* armazenamento indisponível */
    }
  }

  load() {
    let data;
    try {
      data = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    } catch {
      return false;
    }
    if (!data || !data.state) return false;
    const s = data.state;
    this.inside = false;
    this.inPolice = false;
    this.lastOutdoor = null;
    this.interior.close();
    this.policeInterior.close();
    this.jail.close();
    this.resetJail();
    this.player.floorY = 0.07;
    this.state = this.defaultState();
    this.state.money = Number.isFinite(s.money) ? s.money : CONFIG.start.money;
    if (s.needs) {
      for (const k of Object.keys(this.state.needs)) {
        if (Number.isFinite(s.needs[k])) this.state.needs[k] = clamp(s.needs[k], 0, 100);
      }
    }
    if (Number.isFinite(s.time)) this.state.time = clamp(s.time, 0, 23.999);
    if (Number.isFinite(s.day)) this.state.day = Math.max(1, Math.floor(s.day));
    if (s.cooldowns && typeof s.cooldowns === 'object') this.state.cooldowns = s.cooldowns;
    if (s.talks) this.state.talks = s.talks;
    if (s.loot && typeof s.loot === 'object') this.state.loot = s.loot;
    if (Number.isFinite(s.wanted)) this.state.wanted = clamp(s.wanted, 0, 100);
    if (Number.isFinite(s.fishCaught)) this.state.fishCaught = Math.max(0, Math.floor(s.fishCaught));
    this.state.mansion = !!s.mansion;
    if (this.city.setMansionOwned) this.city.setMansionOwned(this.state.mansion);
    if (s.shirt) {
      this.state.shirt = s.shirt;
      this.player.setShirt(s.shirt);
    }
    if (data.player && Number.isFinite(data.player.x)) {
      this.player.teleport(data.player.x, 0.07, data.player.z);
      this.player.facing = Number.isFinite(data.player.facing) ? data.player.facing : 0;
      this.player.group.rotation.y = this.player.facing;
    } else {
      this.player.teleport(this.city.spawn.x, this.city.spawn.y, this.city.spawn.z);
    }
    if (data.bike) {
      this.bike.position.set(data.bike.x, 0.02, data.bike.z);
      this.bike.heading = data.bike.rot || 0;
      this.bike.group.rotation.y = this.bike.heading;
      this.bike.speed = 0;
    }
    if (this.car) {
      if (data.car) {
        this.car.position.set(data.car.x, 0.02, data.car.z);
        this.car.heading = data.car.rot || 0;
        this.car.group.rotation.y = this.car.heading;
        this.car.speed = 0;
      } else {
        this.car.reset(this.city.carSpawn);
      }
    }
    this.riding = false;
    this.driving = false;
    this.player.group.visible = true;
    this.cameraYaw = this.city.spawnYaw;
    this.cameraPitch = 0.26;
    this.snapCamera();
    this.save();
    return true;
  }

  // ---------- ações ----------
  totalHours() {
    return this.state.day * 24 + this.state.time;
  }

  advance(hours) {
    const st = this.state;
    st.time += hours;
    while (st.time >= 24) {
      st.time -= 24;
      st.day += 1;
    }
    for (const key of ['hunger', 'thirst', 'sleep', 'hygiene']) {
      const rate = CONFIG.needs[`${key}PerHour`] || 0;
      st.needs[key] = clamp(st.needs[key] - rate * hours, 0, 100);
    }
  }

  syncHud(force = false) {
    if (!this.ui || !this.state) return;
    if (!force) return;
    this.ui.setClock(this.state.time, this.state.day);
    this.ui.setMoney(this.state.money);
    this.ui.setNeeds(this.state.needs);
    this.ui.setWanted(this.state.wanted || 0);
    if (this.ui.setFish) this.ui.setFish(this.state.fishCaught || 0);
  }

  openShop() {
    this.ui.setPrompt(null);
    this.lastPrompt = null;
    this.keys.clear();
    this.ui.openShop(SHOP_ITEMS, this.state.money, (idx) => this.buyItem(idx));
    document.exitPointerLock?.();
  }

  buyItem(idx) {
    const item = SHOP_ITEMS[idx];
    if (!item) return;
    if (this.state.money < item.price) {
      this.ui.notify('Dinheiro insuficiente para essa compra.', 'warn');
      return;
    }
    this.state.money -= item.price;
    applyEffect(this.state.needs, item.effect);
    this.ui.notify(`${item.name} — R$ ${item.price}`, 'good');
    this.ui.updateShopMoney(this.state.money, SHOP_ITEMS);
    this.syncHud(true);
    this.save();
  }

  startJob(jobId) {
    const job = JOBS[jobId] || JOBS.market;
    const now = this.totalHours();
    if ((this.state.cooldowns.job || 0) > now) {
      this.ui.notify('Sem turno disponível agora. Volte mais tarde.', 'warn');
      return;
    }
    this.advance(job.hours);
    this.state.money += job.pay;
    this.state.cooldowns.job = now + job.cooldown;
    this.ui.notify(`${job.message}: +R$ ${job.pay}`, 'good');
    this.syncHud(true);
    this.save();
  }

  buyMeal() {
    if (!canPay(this.state, RESTAURANT.price)) {
      this.ui.notify('Sem dinheiro para comer aqui hoje.', 'warn');
      return;
    }
    this.state.money -= RESTAURANT.price;
    this.advance(RESTAURANT.hours);
    applyEffect(this.state.needs, RESTAURANT.effect);
    this.ui.notify(`${RESTAURANT.name} — R$ ${RESTAURANT.price}`, 'good');
    this.syncHud(true);
    this.save();
  }

  watchMovie() {
    if (!canPay(this.state, CINEMA.price)) {
      this.ui.notify('Ingresso custa R$ 24. Falta dinheiro.', 'warn');
      return;
    }
    this.state.money -= CINEMA.price;
    this.advance(CINEMA.hours);
    this.ui.notify('Você assistiu a uma sessão no Cine Estrela.', 'good');
    this.syncHud(true);
    this.save();
  }

  buyClothes() {
    if (!canPay(this.state, CLOTHES.price)) {
      this.ui.notify('A camisa custa R$ 70. Volte quando puder.', 'warn');
      return;
    }
    this.state.money -= CLOTHES.price;
    let color = CLOTHES.colors[Math.floor(Math.random() * CLOTHES.colors.length)];
    if (color === this.state.shirt) color = CLOTHES.colors[0];
    this.state.shirt = color;
    this.player.setShirt(color);
    this.ui.notify('Camisa nova! Você está estiloso.', 'good');
    this.syncHud(true);
    this.save();
  }

  buyMansion() {
    if (this.state.mansion) {
      this.ui.notify('A Mansão Aurora já é sua. O portão está aberto.', 'good');
      return;
    }
    if (!canPay(this.state, MANSION_PRICE)) {
      const missing = Math.ceil(MANSION_PRICE - this.state.money);
      this.ui.notify(`A Mansão Aurora custa R$ ${MANSION_PRICE}. Faltam R$ ${missing}.`, 'warn');
      return;
    }
    this.state.money -= MANSION_PRICE;
    this.state.mansion = true;
    if (this.city.setMansionOwned) this.city.setMansionOwned(true);
    this.ui.notify('Parabéns! A Mansão Aurora é sua. O portão está aberto.', 'good');
    this.focus = null;
    this.lastPrompt = null;
    this.ui.setPrompt(null);
    this.syncHud(true);
    this.save();
  }

  useFridge() {
    const now = this.totalHours();
    if ((this.state.cooldowns.fridge || 0) > now) {
      this.ui.notify('A geladeira está vazia. Faça compras no mercado.', 'warn');
      return;
    }
    this.state.cooldowns.fridge = now + 3;
    this.state.needs.hunger = clamp(this.state.needs.hunger + 26, 0, 100);
    this.state.needs.thirst = clamp(this.state.needs.thirst + 14, 0, 100);
    this.ui.notify('Você comeu as sobras e bebeu água gelada.', 'good');
    this.syncHud(true);
    this.save();
  }

  useSink() {
    const now = this.totalHours();
    if ((this.state.cooldowns.sink || 0) > now) return;
    this.state.cooldowns.sink = now + 0.5;
    this.state.needs.thirst = clamp(this.state.needs.thirst + 34, 0, 100);
    this.state.needs.hygiene = clamp(this.state.needs.hygiene + 6, 0, 100);
    this.ui.notify('Água fresca da pia. Que alívio.', 'good');
    this.syncHud(true);
    this.save();
  }

  useShower() {
    this.advance(0.35);
    this.state.needs.hygiene = 100;
    this.ui.notify('Banho tomado. Cheiroso para o resto do dia.', 'good');
    this.syncHud(true);
    this.save();
  }

  watchTv() {
    const now = this.totalHours();
    if ((this.state.cooldowns.tv || 0) > now) return;
    this.state.cooldowns.tv = now + 0.8;
    this.advance(0.8);
    this.ui.notify('Você descansou vendo TV.', '');
    this.syncHud(true);
    this.save();
  }

  trainAtGym() {
    this.advance(1.5);
    this.state.needs.hygiene = clamp(this.state.needs.hygiene - 14, 0, 100);
    this.ui.notify('Treino concluído! Sua roupa pede um banho.', 'good');
    this.syncHud(true);
    this.save();
  }

  playFootball() {
    this.advance(1);
    this.state.needs.hygiene = clamp(this.state.needs.hygiene - 10, 0, 100);
    this.ui.notify('Você jogou bola no parque. Que tarde boa!', 'good');
    this.syncHud(true);
    this.save();
  }

  restAtFountain() {
    this.advance(0.5);
    this.ui.notify('Você descansou ouvindo a água da fonte.', '');
    this.syncHud(true);
    this.save();
  }

  visitPolice() {
    const wanted = Math.round(this.state.wanted || 0);
    this.ui.showDialogue('Delegacia', [
      'Policial: Boa tarde. Precisa de ajuda?',
      'Policial: Roubar dentro das casas aumenta o seu nível de procurado.',
      `Policial: No momento você está com ${wanted}% de procurado.`,
      'Policial: Se chegar a 100%, a viatura vem te buscar e você dorme na cadeia.',
    ]);
    this.ui.setPrompt(null);
    this.lastPrompt = null;
    this.save();
  }

  async sleep() {
    if (this.cutscene) return;
    this.cutscene = true;
    this.ui.setPrompt(null);
    this.lastPrompt = null;
    this.ui.fade(true);
    await wait(650);
    // acorda às 7h se dormir à noite; de dia, cochila no máximo até as 20h
    const t = this.state.time;
    let hours;
    if (t >= 20) hours = (24 - t) + 7;
    else if (t < 5) hours = 7 - t;
    else hours = Math.min(8, 20 - t);
    this.advance(hours);
    this.state.needs.sleep = 100;
    this.ui.notify(`Você dormiu ${hours.toFixed(1)}h e acordou renovado.`, 'good');
    this.syncHud(true);
    this.save();
    await wait(250);
    this.ui.fade(false);
    this.cutscene = false;
  }

  onInteract() {
    if (!this.ui) return;
    if (this.ui.dialogueOpen) {
      this.ui.advanceDialogue();
      return;
    }
    if (!this.canPlay()) return;

    if (this.riding) {
      this.dismount();
      return;
    }
    if (this.driving) {
      this.dismountCar();
      return;
    }
    if (!this.focus) return;

    if (this.focus.type === 'npc') {
      const npc = this.focus.npc;
      const total = (this.state.talks[npc.name] || 0) + 1;
      this.state.talks[npc.name] = total;
      const extra = total === 3 ? ' A gente já se conhece bem, hein?' : '';
      this.ui.showDialogue(npc.name, [...npc.lines.slice(0, 3), extra].filter(Boolean));
      this.ui.setPrompt(null);
      this.lastPrompt = null;
      this.save();
      return;
    }

    if (this.focus.type === 'bike') {
      this.mountBike();
      return;
    }

    if (this.focus.type === 'car') {
      this.mountCar();
      return;
    }

    const item = this.focus.item;
    if (!item) return;

    switch (item.kind) {
      case 'sleep': this.sleep(); break;
      case 'fridge': this.useFridge(); break;
      case 'sink': this.useSink(); break;
      case 'shower': this.useShower(); break;
      case 'tv': this.watchTv(); break;
      case 'shop': this.openShop(); break;
      case 'bus': this.openBus(item.stopId); break;
      case 'job': this.startJob(item.jobId); break;
      case 'restaurant': this.buyMeal(); break;
      case 'cinema': this.watchMovie(); break;
      case 'clothes': this.buyClothes(); break;
      case 'gym': this.trainAtGym(); break;
      case 'football': this.playFootball(); break;
      case 'fountain': this.restAtFountain(); break;
      case 'mansion': this.buyMansion(); break;
      case 'house': this.enterHouse(item); break;
      case 'houseExit': this.exitHouse(); break;
      case 'loot': this.collectLoot(item.lootItem); break;
      case 'policeEntrance': this.enterPolice(); break;
      case 'policeExit': this.exitPolice(); break;
      case 'policeTalk': this.visitPolice(); break;
      case 'policeCells': this.policeCells(); break;
      case 'policeBoard': this.policeBoard(); break;
      default: break;
    }
  }

  swingKatana() {
    if (!this.canPlay() || this.riding || this.driving || this.inside || this.inPolice || this.jailed) return;
    if (!this.player.swingKatana()) return;
    this.katanaHitTimer = 0.16;
  }

  resolveKatanaHit() {
    if (!this.fish) return;
    const caught = this.fish.catchNear(
      this.player.position.x,
      this.player.position.z,
      this.player.facing,
      4.2
    );
    if (caught <= 0) return;

    this.state.fishCaught = (this.state.fishCaught || 0) + caught;
    const gain = caught * 8;
    this.state.needs.hunger = clamp(this.state.needs.hunger + gain, 0, 100);
    const label = caught === 1 ? '1 peixe' : `${caught} peixes`;
    this.ui.notify(`Katana: você pegou ${label}! Fome +${gain}%.`, 'good');
    this.syncHud(true);
  }

  mountBike() {
    this.riding = true;
    this.bike.speed = 0;
    this.player.facing = this.bike.heading;
    this.player.group.rotation.y = this.bike.heading;
    this.cameraYaw = this.bike.heading + Math.PI;
    this.lastPrompt = null;
    this.ui.notify('Bicicleta: W acelera, S freia, A/D curva. E para descer.', '');
  }

  dismount() {
    this.riding = false;
    const h = this.bike.heading;
    const rx = -Math.cos(h);
    const rz = Math.sin(h);
    this.player.teleport(this.bike.position.x + rx * 0.95, 0.07, this.bike.position.z + rz * 0.95);
    this.player.facing = h;
    this.player.group.rotation.y = h;
    this.player.velocity.set(0, 0, 0);
    this.bike.speed = 0;
    this.lastPrompt = null;
  }

  // ---------- carro ----------
  mountCar() {
    this.driving = true;
    this.riding = false;
    this.car.speed = 0;
    this.player.group.visible = false;
    this.player.facing = this.car.heading;
    this.player.group.rotation.y = this.car.heading;
    this.cameraYaw = this.car.heading + Math.PI;
    this.cameraPitch = 0.24;
    this.lastPrompt = null;
    this.ui.notify('Carro: W acelera, S freia/ré, A/D curva. E para descer.', '');
  }

  dismountCar() {
    this.driving = false;
    const h = this.car.heading;
    const sideX = -Math.cos(h);
    const sideZ = Math.sin(h);
    this.player.teleport(
      clamp(this.car.position.x + sideX * 1.9, this.city.bounds.minX, this.city.bounds.maxX),
      0.07,
      clamp(this.car.position.z + sideZ * 1.9, this.city.bounds.minZ, this.city.bounds.maxZ)
    );
    this.player.facing = h;
    this.player.group.rotation.y = h;
    this.player.velocity.set(0, 0, 0);
    this.player.group.visible = true;
    this.car.speed = 0;
    this.lastPrompt = null;
  }

  // ---------- casas ----------
  enterHouse(item) {
    if (!item || this.inside) return;
    this.lastOutdoor = {
      x: this.player.position.x,
      z: this.player.position.z,
      facing: this.player.facing,
      cameraYaw: this.cameraYaw,
    };
    this.interior.open(item.houseId, item.houseX, item.houseZ, this.state);
    this.inside = true;
    this.player.floorY = this.interior.floorY;
    this.player.teleport(this.interior.spawn.x, this.interior.floorY, this.interior.spawn.z);
    this.player.facing = Math.PI;
    this.player.group.rotation.y = Math.PI;
    this.cameraYaw = Math.PI;
    this.focus = null;
    this.lastPrompt = null;
    this.ui.setPrompt(null);
    this.ui.notify('Você entrou na casa. Pegue o que encontrar e saia pela porta.', '');
    this.save();
  }

  exitHouse(silent = false) {
    this.interior.close();
    if (!this.inside) {
      this.player.floorY = 0.07;
      return;
    }
    const out = this.lastOutdoor || { x: this.city.spawn.x, z: this.city.spawn.z, facing: 0, cameraYaw: this.city.spawnYaw };
    this.inside = false;
    this.lastOutdoor = null;
    this.player.floorY = 0.07;
    this.player.teleport(out.x, 0.07, out.z);
    this.player.facing = Number.isFinite(out.facing) ? out.facing : 0;
    this.player.group.rotation.y = this.player.facing;
    this.cameraYaw = Number.isFinite(out.cameraYaw) ? out.cameraYaw : Math.PI;
    this.focus = null;
    this.lastPrompt = null;
    this.ui.setPrompt(null);
    if (!silent) {
      this.ui.notify('Você saiu da casa.', '');
      this.save();
    }
  }

  // ---------- delegacia ----------
  enterPolice() {
    if (this.inPolice) return;
    this.lastOutdoor = {
      x: this.player.position.x,
      z: this.player.position.z,
      facing: this.player.facing,
      cameraYaw: this.cameraYaw,
    };
    this.policeInterior.open(this.city.police.x, this.city.police.z);
    this.inPolice = true;
    this.player.floorY = this.policeInterior.floorY;
    this.player.teleport(this.policeInterior.spawn.x, this.policeInterior.floorY, this.policeInterior.spawn.z);
    this.player.facing = Math.PI;
    this.player.group.rotation.y = Math.PI;
    this.cameraYaw = Math.PI;
    this.focus = null;
    this.lastPrompt = null;
    this.ui.setPrompt(null);
    this.ui.notify('Você entrou na delegacia. Fale com o policial no balcão.', '');
    this.save();
  }

  exitPolice(silent = false) {
    if (this.policeInterior) this.policeInterior.close();
    if (!this.inPolice) {
      this.player.floorY = 0.07;
      return;
    }
    const out = this.lastOutdoor || {
      x: this.city.spawn.x, z: this.city.spawn.z, facing: 0, cameraYaw: this.city.spawnYaw,
    };
    this.inPolice = false;
    this.lastOutdoor = null;
    this.player.floorY = 0.07;
    this.player.teleport(out.x, 0.07, out.z);
    this.player.facing = Number.isFinite(out.facing) ? out.facing : 0;
    this.player.group.rotation.y = this.player.facing;
    this.cameraYaw = Number.isFinite(out.cameraYaw) ? out.cameraYaw : Math.PI;
    this.focus = null;
    this.lastPrompt = null;
    this.ui.setPrompt(null);
    if (!silent) {
      this.ui.notify('Você saiu da delegacia.', '');
      this.save();
    }
  }

  policeCells() {
    this.ui.showDialogue('Celas', [
      'Policial: Ali atrás ficam as celas de triagem.',
      'Policial: Quem é pego roubando casas passa alguns minutos por aqui.',
      'Policial: Depois paga a multa e volta para a rua.',
    ]);
    this.ui.setPrompt(null);
    this.lastPrompt = null;
  }

  policeBoard() {
    const wanted = Math.round(this.state.wanted || 0);
    this.ui.showDialogue('Cartaz de procurados', [
      'O cartaz lista os crimes mais comuns da semana: furto em residências.',
      wanted > 0
        ? `Seu nível de procurado agora é ${wanted}%. Melhor ficar esperto.`
        : 'Você não aparece no cartaz. Continue assim.',
      'Dica: o nível de procurado diminui sozinho com o tempo.',
    ]);
    this.ui.setPrompt(null);
    this.lastPrompt = null;
  }

  collectLoot(lootItem) {
    if (!lootItem || lootItem.collected) return;
    this.interior.collect(lootItem);
    const heat = lootItem.type === 'money' ? 45 : 22;
    if (lootItem.type === 'money') {
      this.state.money += lootItem.amount;
      this.ui.notify(`Você roubou R$ ${lootItem.amount} (procurado +${heat}%).`, 'warn');
    } else if (lootItem.type === 'hunger') {
      this.state.needs.hunger = clamp(this.state.needs.hunger + lootItem.amount, 0, 100);
      this.ui.notify(`Você roubou um lanche (procurado +${heat}%).`, 'warn');
    } else if (lootItem.type === 'thirst') {
      this.state.needs.thirst = clamp(this.state.needs.thirst + lootItem.amount, 0, 100);
      this.ui.notify(`Você roubou uma garrafa de água (procurado +${heat}%).`, 'warn');
    }
    this.raiseWanted(heat);
    this.focus = null;
    this.lastPrompt = null;
    this.ui.setPrompt(null);
    this.syncHud(true);
    this.save();
  }

  raiseWanted(amount) {
    if (this.jailed) return;
    this.state.wanted = clamp((this.state.wanted || 0) + amount, 0, 100);
    if (this.state.wanted >= 100 && this.arrestTimer === null) {
      this.ui.notify('A polícia foi acionada! Você vai ser preso por roubo.', 'bad');
      this.arrestTimer = 1.6;
    }
    this.syncHud(true);
  }

  resetJail() {
    this.jailed = false;
    this.jailRemaining = 0;
    this.arrestTimer = null;
    if (this.ui) this.ui.hideJail();
    if (this.jail) this.jail.close();
  }

  async arrest() {
    if (this.jailed) return;
    this.jailed = true;
    this.cutscene = true;
    this.keys.clear();
    this.ui.setPrompt(null);
    this.lastPrompt = null;
    this.focus = null;
    this.ui.fade(true);
    await wait(700);

    this.interior.close();
    this.policeInterior.close();
    this.inside = false;
    this.inPolice = false;
    this.riding = false;
    this.driving = false;
    this.player.group.visible = true;

    const fine = Math.min(Math.round(this.state.money), 30);
    this.state.money = Math.max(0, this.state.money - fine);
    this.state.wanted = 0;

    const police = this.city.police;
    const px = police ? police.x : this.city.spawn.x;
    const pz = police ? police.z : this.city.spawn.z;
    const outX = police ? police.releaseX : this.city.spawn.x;
    const outZ = police ? police.releaseZ : this.city.spawn.z;
    this.lastOutdoor = { x: outX, z: outZ, facing: 0, cameraYaw: this.cameraYaw };

    this.jail.open(px, pz);
    this.player.floorY = this.jail.floorY;
    this.player.teleport(this.jail.spawn.x, this.jail.floorY, this.jail.spawn.z);
    this.player.facing = 0;
    this.player.group.rotation.y = 0;
    this.cameraYaw = Math.PI;
    this.cameraPitch = 0.18;

    this.jailRemaining = 15;
    this.ui.showJail(this.jailRemaining);
    this.ui.notify('Você foi preso por roubo e passou pela delegacia.', 'bad');
    if (fine > 0) this.ui.notify(`Multa aplicada: R$ ${fine}.`, 'warn');
    this.syncHud(true);
    this.save();

    await wait(400);
    this.ui.fade(false);
    this.cutscene = false;
  }

  releaseFromJail() {
    if (!this.jailed) return;
    const out = this.lastOutdoor || { x: this.city.spawn.x, z: this.city.spawn.z, facing: 0, cameraYaw: Math.PI };
    this.jailed = false;
    this.jailRemaining = 0;
    this.jail.close();
    this.ui.hideJail();
    this.player.floorY = 0.07;
    this.player.teleport(out.x, 0.07, out.z);
    this.player.facing = Number.isFinite(out.facing) ? out.facing : 0;
    this.player.group.rotation.y = this.player.facing;
    this.cameraYaw = Number.isFinite(out.cameraYaw) ? out.cameraYaw : Math.PI;
    this.lastOutdoor = null;
    this.focus = null;
    this.lastPrompt = null;
    this.ui.setPrompt(null);
    this.advance(5);
    this.ui.notify('Você cumpriu a pena e foi liberado. Não roube mais!', 'good');
    this.syncHud(true);
    this.save();
  }

  // ---------- loop ----------
  loop = () => {
    requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    this.update(dt);
    this.renderFrame(dt);
  };

  renderFrame(dt) {
    if (this.fx) this.fx.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }

  update(dt) {
    if (!this.state) return;

    const blocked = !this.running || this.paused || this.cutscene || this.blockingUI;

    if (blocked && !this.running) {
      // tela inicial: câmera passeia devagar
      this.cameraYaw += dt * 0.06;
    }

    if (!blocked) {
      this.updateGameplay(dt);
    }

    this.updateCamera(dt);
    this.sky.update(dt, this.state.time, this.player.position, this.camera);
    this.env.update(this.state.time, this.sky.nightFactor, this.weather.intensity, this.sky.sunDir, this.sky.sun.color);
    this.updateWeatherLook(dt);
    if (this.fx) this.fx.tick(dt);

    const night = this.sky.nightFactor;
    if (Math.abs(night - this.lastNight) > 0.01) {
      this.lastNight = night;
      this.traffic.setNight(night);
      if (this.car) this.car.setNight(night);
    }
    for (const mat of this.city.windowMats) mat.emissiveIntensity = night * 1.35;
    if (this.city.lampMat) this.city.lampMat.emissiveIntensity = 0.1 + night * 2.2;
    for (const light of this.city.lampLights) light.intensity = night * 42;

    // giroflex da delegacia piscando
    if (this.city.policeLights) {
      this.policeT += dt;
      const flash = Math.sin(this.policeT * 7) > 0;
      const [red, blue] = this.city.policeLights;
      if (red) red.material.emissiveIntensity = flash ? 3.6 : 0.35;
      if (blue) blue.material.emissiveIntensity = flash ? 0.35 : 3.6;
    }

    this.sky.setRain(this.weather.active ? 1 : 0);

    this.ui.drawMinimap(this.city, this.player, this.npcs, this.bike, this.car);
    this.hudTimer += dt;
    if (this.hudTimer > 0.2) {
      this.hudTimer = 0;
      this.syncHud(true);
    }
  }

  updateWeatherLook(dt) {
    const wet = this.weather.intensity;
    if (Math.abs(wet - this.lastWet) > 0.004) {
      this.lastWet = wet;
      if (this.city.roadMats) {
        for (const mat of this.city.roadMats) {
          mat.roughness = 0.96 - 0.72 * wet;
          mat.envMapIntensity = 0.35 + 1.45 * wet;
          mat.color.setScalar(1 - 0.4 * wet);
        }
      }
      if (this.city.puddleMat) {
        this.city.puddleMat.opacity = 0.92 * wet;
        if (this.city.puddles) this.city.puddles.visible = wet > 0.015;
      }
      if (this.city.curbMat) this.city.curbMat.roughness = 0.9 - 0.45 * wet;
      if (this.city.sidewalkMat) this.city.sidewalkMat.roughness = 0.95 - 0.5 * wet;
    }

    // ondas do mar
    if (this.city.waterBump) {
      this.city.waterBump.offset.x += dt * 0.013;
      this.city.waterBump.offset.y += dt * 0.008;
    }
    // ondulação das poças na chuva
    if (this.city.puddleBump) {
      this.city.puddleBump.offset.x += dt * 0.05;
      this.city.puddleBump.offset.y += dt * 0.032;
    }
    if (this.city.foamTex) {
      this.city.foamTex.offset.y -= dt * 0.02;
      if (this.city.foamMat) this.city.foamMat.opacity = 0.6 + Math.sin(performance.now() * 0.0012) * 0.12;
    }
  }

  updateGameplay(dt) {
    // tempo e necessidades
    this.advance(dt * CONFIG.time.hoursPerSecond);

    // procurado: a polícia é acionada ao chegar em 100%
    if (this.arrestTimer !== null) {
      this.arrestTimer -= dt;
      if (this.arrestTimer <= 0) {
        this.arrestTimer = null;
        this.arrest();
      }
    } else if (!this.jailed && (this.state.wanted || 0) > 0) {
      this.state.wanted = Math.max(0, this.state.wanted - dt * 0.8);
    }

    // cumprimento da pena dentro da cela
    if (this.jailed && !this.cutscene) {
      this.jailRemaining = Math.max(0, this.jailRemaining - dt);
      this.ui.setJailTime(this.jailRemaining);
      if (this.jailRemaining <= 0) this.releaseFromJail();
    }
    if (this.jail) this.jail.update(dt);

    // clima
    if (this.weather.update(dt, this.player.position)) {
      this.ui.notify(this.weather.active ? 'Nuvens carregadas: vai chover na cidade.' : 'O sol voltou a aparecer.', this.weather.active ? 'warn' : 'good');
    }

    // controles
    const controls = {
      forward: (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0),
      strafe: (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0),
      run: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
    };

    const low = Math.min(this.state.needs.hunger, this.state.needs.thirst);
    let factor = 1;
    if (low < 15) factor = 0.82;
    if (this.state.needs.sleep < 10) factor *= 0.88;
    this.player.speedFactor = factor;

    if (this.driving) {
      this.car.update(dt, controls, this.city.colliders);
      this.car.position.x = clamp(this.car.position.x, this.city.bounds.minX, this.city.bounds.maxX);
      this.car.position.z = clamp(this.car.position.z, this.city.bounds.minZ, this.city.bounds.maxZ);
      this.player.position.copy(this.car.position);
      this.player.position.y = 0.12;
      this.player.facing = this.car.heading;
      this.player.group.rotation.y = this.car.heading;
    } else if (this.riding) {
      this.bike.update(dt, controls, this.city.colliders);
      this.player.position.copy(this.bike.position);
      this.player.position.y = 0.12;
      this.player.group.rotation.y = this.bike.heading;
      this.player.facing = this.bike.heading;
      this.player.update(dt, controls, this.cameraYaw, this.city.colliders);
    } else {
      const colliders = this.jailed
        ? this.jail.colliders
        : this.inPolice
          ? this.policeInterior.colliders
          : this.inside
            ? this.interior.colliders
            : this.city.colliders;
      this.player.update(dt, controls, this.cameraYaw, colliders);
      if (!this.inside && !this.jailed && !this.inPolice) {
        // limites do mundo
        this.player.position.x = clamp(this.player.position.x, this.city.bounds.minX, this.city.bounds.maxX);
        this.player.position.z = clamp(this.player.position.z, this.city.bounds.minZ, this.city.bounds.maxZ);
      }
    }

    for (const npc of this.npcs) npc.update(dt);
    this.traffic.update(dt);
    if (this.fish) this.fish.update(dt);
    if (this.katanaHitTimer !== null) {
      this.katanaHitTimer -= dt;
      if (this.katanaHitTimer <= 0) {
        this.katanaHitTimer = null;
        this.resolveKatanaHit();
      }
    }
    this.updateFocus();
    this.checkNeeds();

    // salvamento automático
    this.autosave += dt;
    if (this.autosave > 20) {
      this.autosave = 0;
      this.save();
    }
  }

  updateFocus() {
    if (!this.running || this.paused || this.blockingUI || this.cutscene || this.jailed) {
      this.focus = null;
      if (this.lastPrompt !== null) {
        this.ui.setPrompt(null);
        this.lastPrompt = null;
      }
      return;
    }

    if (this.riding) {
      this.focus = { type: 'dismount' };
      if (this.lastPrompt !== 'Descer da bicicleta') {
        this.ui.setPrompt('Descer da bicicleta');
        this.lastPrompt = 'Descer da bicicleta';
      }
      return;
    }

    if (this.driving) {
      this.focus = { type: 'dismountCar' };
      if (this.lastPrompt !== 'Descer do carro') {
        this.ui.setPrompt('Descer do carro');
        this.lastPrompt = 'Descer do carro';
      }
      return;
    }

    let best = null;
    let bestScore = Infinity;

    if (this.inside) {
      for (const it of this.interior.interactables) {
        const d = Math.hypot(it.x - this.player.position.x, it.z - this.player.position.z);
        if (d < it.radius) {
          const score = d / it.radius - 0.18;
          if (score < bestScore) {
            bestScore = score;
            best = { type: 'item', item: it, label: it.label };
          }
        }
      }
      this.focus = best;
      const insideLabel = best ? best.label : null;
      if (insideLabel !== this.lastPrompt) {
        this.ui.setPrompt(insideLabel);
        this.lastPrompt = insideLabel;
      }
      return;
    }

    if (this.inPolice) {
      for (const it of this.policeInterior.interactables) {
        const d = Math.hypot(it.x - this.player.position.x, it.z - this.player.position.z);
        if (d < it.radius) {
          const score = d / it.radius - 0.18;
          if (score < bestScore) {
            bestScore = score;
            best = { type: 'item', item: it, label: it.label };
          }
        }
      }
      this.focus = best;
      const policeLabel = best ? best.label : null;
      if (policeLabel !== this.lastPrompt) {
        this.ui.setPrompt(policeLabel);
        this.lastPrompt = policeLabel;
      }
      return;
    }

    for (const npc of this.npcs) {
      const d = Math.hypot(npc.position.x - this.player.position.x, npc.position.z - this.player.position.z);
      if (d < 2.7) {
        const score = d / 2.7;
        if (score < bestScore) {
          bestScore = score;
          best = { type: 'npc', npc, label: `Conversar com ${npc.name}` };
        }
      }
    }

    for (const it of this.city.interactables) {
      const d = Math.hypot(it.x - this.player.position.x, it.z - this.player.position.z);
      if (d < it.radius) {
        const score = d / it.radius - 0.18;
        if (score < bestScore) {
          bestScore = score;
          best = { type: 'item', item: it, label: it.label };
        }
      }
    }

    const db = Math.hypot(this.bike.position.x - this.player.position.x, this.bike.position.z - this.player.position.z);
    if (db < 2.5) {
      const score = db / 2.5 - 0.05;
      if (score < bestScore) {
        bestScore = score;
        best = { type: 'bike', label: 'Andar de bicicleta' };
      }
    }

    const dc = Math.hypot(this.car.position.x - this.player.position.x, this.car.position.z - this.player.position.z);
    if (dc < 3.6) {
      const score = dc / 3.6 - 0.04;
      if (score < bestScore) {
        bestScore = score;
        best = { type: 'car', label: 'Entrar no carro' };
      }
    }

    this.focus = best;
    let label = best ? best.label : null;
    let promptKey = 'E';

    // perto da praia, avisa que a katana pode golpear os peixes
    if (!best && this.fish && this.player.position.x > 194) {
      const nearFish = this.fish.nearby(this.player.position.x, this.player.position.z, 11);
      if (nearFish > 0) {
        label = 'Golpear os peixes';
        promptKey = 'F';
      }
    }

    if (label !== this.lastPrompt) {
      this.ui.setPrompt(label, promptKey);
      this.lastPrompt = label;
    }

    if (best && best.type === 'bike' && this.keys.has('KeyE')) {
      // tratado no keydown; evita repetição
    }
  }

  checkNeeds() {
    for (const key of ['hunger', 'thirst', 'sleep', 'hygiene']) {
      const v = this.state.needs[key];
      if (v < 14 && !this.warned[key]) {
        this.warned[key] = true;
        const msgs = {
          hunger: 'Você está com muita fome. Coma alguma coisa.',
          thirst: 'Sua sede está alta. Beba água.',
          sleep: 'Você está morrendo de sono. Vá para a cama.',
          hygiene: 'Você precisa tomar um banho.',
        };
        this.ui.notify(msgs[key], 'bad');
      } else if (v > 32) {
        this.warned[key] = false;
      }
    }
  }

  // ---------- câmera ----------
  snapCamera() {
    this.updateCamera(1);
    this.currentDist = this.cameraDist;
  }

  updateCamera(dt) {
    const target = this.player.position.clone();
    target.y += this.driving ? 2.0 : this.riding ? 1.55 : 1.48;

    const cp = Math.cos(this.cameraPitch);
    const dir = new THREE.Vector3(
      Math.sin(this.cameraYaw) * cp,
      Math.sin(this.cameraPitch),
      Math.cos(this.cameraYaw) * cp
    );

    const desiredDist = this.driving
      ? this.cameraDist + 2.1
      : this.riding
        ? this.cameraDist + 0.6
        : this.cameraDist;
    const desired = target.clone().addScaledVector(dir, desiredDist);

    this.raycaster.set(target, dir);
    this.raycaster.far = desiredDist + 0.2;
    const blockers = this.jailed
      ? this.jail.blockers
      : this.inPolice
        ? this.policeInterior.blockers
        : this.inside
          ? this.interior.blockers
          : this.city.blockers;
    const hits = this.raycaster.intersectObjects(blockers, false);
    let dist = desiredDist;
    if (hits.length > 0) {
      dist = Math.max(0.55, hits[0].distance - 0.28);
    }

    const lambda = hits.length > 0 ? 30 : 12;
    this.currentDist = damp(this.currentDist, dist, lambda, dt);
    this.camera.position.copy(target).addScaledVector(dir, this.currentDist);
    this.camera.lookAt(target);

    const targetFov = this.driving
      ? (Math.abs(this.car.speed) > 6 ? 70 : 64)
      : this.riding && Math.abs(this.bike.speed) > 2
        ? 68
        : 62;
    this.camera.fov = damp(this.camera.fov, targetFov, 4, dt);
    this.camera.updateProjectionMatrix();
  }
}
