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
import { buildSchoolInterior } from '../world/schoolInterior.js';
import { buildMoon } from '../world/moonInterior.js';
import { buildFish } from '../world/fish.js';
import { spawnAliens } from '../entities/alien.js';
import { BUS_STOPS, BUS_FARE, findBusStop, CABLE_STATIONS, CABLE_FARE, findCableStation } from '../systems/transit.js';
import { Player } from '../entities/player.js';
import { NPC } from '../entities/npc.js';
import { Traffic } from '../entities/traffic.js';
import { Bike } from '../entities/bike.js';
import { PlayerCar } from '../entities/car.js';
import { UI } from './ui.js';
import {
  SHOP_ITEMS, CLOTHES_ITEMS, RESTAURANT, CINEMA, JOBS, MANSION_PRICE,
  applyEffect, canPay, jobPay, itemDef, defaultCharacter, traitList, hasTrait,
  starterInventory,
} from '../systems/economy.js';
import { sanitizeInventory, addItem, removeItem } from '../systems/inventory.js';

const SAVE_KEY = 'wordbrasil.save.v1';
const SAVE_VERSION = 2;
const WEEK_HOURS = CONFIG.finance.weekHours;

function apartmentContains(box, x, z) {
  return !!box && x > box.minX && x < box.maxX && z > box.minZ && z < box.maxZ;
}

function boxContains(box, x, z) {
  return !!box && x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ;
}

const NEED_SHORT = {
  hunger: 'Fome', thirst: 'Sede', sleep: 'Sono', hygiene: 'Higiene',
  fun: 'Diversão', social: 'Social', energy: 'Energia',
};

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
    this.wasSwimming = false;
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
    this.inSchool = false;
    this.jailed = false;
    this.jailRemaining = 0;
    this.arrestTimer = null;
    this.policeT = 0;
    this.katanaHitTimer = null;
    this.busStopId = null;
    this.cableStationId = null;
    this.schoolBells = { day: -1, bell9: false, bell10: false, end1130: false };
    this.creatorFromPause = false;
    this.phoneTab = 'bank';
    this.shopKind = 'market';
    this.shopItems = SHOP_ITEMS;

    // Evento alien (noite 5)
    this.aliens = [];
    this.alienEventNight = 5;
    this.alienEventTriggered = false;
    this.playerHp = 100;
    this.bulletLines = [];

    // Missão da Lua (dia 10)
    this.onMoon = false;
    this.moonAliens = [];
    this.moonMissionStarted = false;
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
    this.schoolInterior = buildSchoolInterior(this.scene);
    this.moon = buildMoon(this.scene);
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
    this.player.applyAppearance(this.state.character);
    this.ui = new UI({
      onPlay: () => this.openCreator(false),
      onContinue: () => this.loadAndStart(),
      onResume: () => this.resume(),
      onSave: () => { this.save(); this.ui.toast('Jogo salvo'); },
      onNew: () => this.openCreator(true),
      onCreatorBack: () => this.cancelCreator(),
      onCreatorStart: (data) => this.startNew(data, this.creatorFromPause),
      onPhoneOpen: (tab) => this.openPhone(tab),
      onPhoneClose: () => this.closePhone(),
      onPhoneAction: (action) => this.handlePhoneAction(action),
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

  defaultState(character = null, traits = []) {
    const char = { ...defaultCharacter(), ...(character || {}) };
    const start = CONFIG.time.start;
    const day = CONFIG.time.startDay;
    return {
      version: 2,
      character: char,
      traits: traitList(traits),
      money: CONFIG.start.money,
      bank: 0,
      debt: 0,
      needs: { ...CONFIG.start.needs },
      time: start,
      day,
      cooldowns: {},
      talks: {},
      loot: {},
      wanted: 0,
      fishCaught: 0,
      mansion: false,
      inventory: starterInventory(),
      equipped: {},
      transactions: [{
        amount: CONFIG.start.money,
        label: 'Dinheiro inicial',
        account: 'wallet',
        day,
        time: start,
      }],
      profession: {
        id: JOBS.market.id,
        name: JOBS.market.name,
        place: JOBS.market.place,
        level: 1,
        xp: 0,
        shifts: 0,
      },
      relationships: {},
      finances: {
        rentDue: 72,
        billsDue: 60,
        lastRent: 0,
        lastBills: 0,
      },
      homeDecor: [],
      shirt: char.shirt,
    };
  }

  // ---------- criação / novo jogo ----------
  openCreator(fromPause = false) {
    this.creatorFromPause = !!fromPause && this.running;
    this.paused = true;
    this.dragging = false;
    this.keys.clear();
    document.exitPointerLock?.();
    if (!this.running) this.ui.showStart(this.hasSave());
    this.ui.hidePause();
    this.ui.openCreator(defaultCharacter(), []);
    this.ui.hideStart();
  }

  cancelCreator() {
    this.ui.closeCreator();
    if (this.creatorFromPause && this.running) {
      this.creatorFromPause = false;
      this.openPause();
      return;
    }
    this.creatorFromPause = false;
    this.paused = true;
    this.ui.showStart(this.hasSave());
  }

  applyCharacter(character) {
    if (!character) return;
    this.state.character = { ...defaultCharacter(), ...character };
    this.state.shirt = this.state.character.shirt;
    if (this.player) this.player.applyAppearance(this.state.character);
  }

  applyHomeDecor() {
    if (!this.city?.clearPlacedDecor) return;
    this.city.clearPlacedDecor();
    for (const entry of this.state.homeDecor || []) {
      if (!entry || !entry.kind) continue;
      this.city.addPlacedDecor(entry.kind, entry.x, entry.z, entry.ry || 0);
    }
  }

  isAtHome() {
    if (!this.state || this.inside || this.inPolice || this.inSchool || this.onMoon || this.jailed) return false;
    const p = this.player?.position;
    if (!p) return false;
    const apt = this.city.apartment;
    if (apartmentContains(apt, p.x, p.z)) return true;
    const mansion = this.city.mansion;
    if (this.state.mansion && mansion?.house && boxContains(mansion.house, p.x, p.z)) return true;
    return false;
  }

  homeName() {
    return this.state?.mansion ? 'Mansão Aurora' : 'Edifício Aurora';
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
      if (e.code === 'Tab' && !e.repeat) {
        if (this.ui.phoneOpen) this.closePhone();
        else if (this.running && !this.cutscene && !this.ui.pauseOpen && !this.ui.creatorOpen) this.openPhone(this.phoneTab || 'bank');
        return;
      }
      this.keys.add(e.code);

      if (e.code === 'KeyE' && !e.repeat) this.onInteract();
      if (e.code === 'KeyF' && !e.repeat) this.swingKatana();
      if (e.code === 'KeyQ' && !e.repeat && this.player?.hasAk47) {
        const next = this.player.weaponMode === 'ak47' ? 'katana' : 'ak47';
        this.player.setWeaponMode(next);
        this.ui?.toast?.(next === 'ak47' ? 'AK-47 equipada' : 'Katana equipada');
      }
      if (e.code === 'F9' && !e.repeat) {
        this.triggerAlienEvent();
        this.ui?.notify('Debug: invasão alien iniciada (F9).', 'warn');
      }
      if (e.code === 'Escape' && !e.repeat) this.onEscape();
      if (e.code === 'Space' && !e.repeat) {
        if (this.canPlay() && !this.riding && !this.driving) this.player.jump();
      }
      if (this.ui.shopOpen && /^Digit[1-9]$/.test(e.code)) {
        const idx = Number(e.code.slice(5)) - 1;
        this.buyItem(idx);
      }
      if (this.ui.busOpen && /^Digit[0-9]$/.test(e.code)) {
        const n = Number(e.code.slice(5));
        this.travelBus(n === 0 ? 9 : n - 1);
      }
      if (this.ui.cableOpen && /^Digit[1-9]$/.test(e.code)) {
        this.travelCable(Number(e.code.slice(5)) - 1);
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
      // clique esquerdo atira com AK-47 (evento alien)
      if (e.button === 0 && this.player?.hasAk47 && this.player.weaponMode === 'ak47') {
        this.shootAk47();
      }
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
    return !!(this.ui && (
      this.ui.dialogueOpen || this.ui.shopOpen || this.ui.busOpen || this.ui.cableOpen || this.ui.pauseOpen
      || this.ui.helpOpen || this.ui.phoneOpen || this.ui.creatorOpen
    ));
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
    if (this.ui.creatorOpen) {
      this.cancelCreator();
      return;
    }
    if (this.ui.helpOpen) {
      this.ui.closeHelp();
      return;
    }
    if (this.ui.phoneOpen) {
      this.closePhone();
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
    if (this.ui.cableOpen) {
      this.closeCable();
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
    this.ui.openBus(BUS_STOPS, this.state.money, stopId, (idx) => this.travelBus(idx), this.state.bank);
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

    this.spendMoney(BUS_FARE, `Passagem de ônibus · ${dest.name}`);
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

  // ---------- bondinho (praia / Pão de Açúcar / mansão) ----------
  openCable(stationId) {
    this.ui.setPrompt(null);
    this.lastPrompt = null;
    this.keys.clear();
    this.cableStationId = stationId;
    this.ui.openCable(CABLE_STATIONS, this.state.money, stationId, (idx) => this.travelCable(idx), this.state.bank);
    document.exitPointerLock?.();
  }

  closeCable() {
    this.ui.closeCable();
    this.cableStationId = null;
    this.lastPrompt = null;
    this.requestLock();
  }

  async travelCable(index) {
    if (!this.ui || !this.ui.cableOpen || this.cutscene) return;
    const dest = CABLE_STATIONS[index];
    if (!dest) return;

    const from = findCableStation(this.cableStationId);
    if (from && from.id === dest.id) {
      this.ui.notify('Você já está nesta estação do bondinho.', 'warn');
      return;
    }
    if (this.state.money < CABLE_FARE) {
      this.ui.notify(`A tarifa é R$ ${CABLE_FARE},00. Dinheiro insuficiente.`, 'warn');
      return;
    }

    const distance = from ? Math.hypot(dest.x - from.x, dest.z - from.z) : 0;
    const hours = 0.18 + Math.min(0.7, distance / 600);

    this.spendMoney(CABLE_FARE, `Passagem de bondinho → ${dest.name}`);
    this.ui.closeCable();
    this.ui.fade(true);
    this.cutscene = true;
    this.keys.clear();
    this.focus = null;
    this.lastPrompt = null;
    this.ui.setPrompt(null);
    this.ui.notify('Você embarcou no bondinho. Aproveite a vista!', '');
    this.syncHud(true);

    await wait(650);

    // desembarque em local seguro (cume do Pão de Açúcar ou chão da cidade)
    const floorY = Number.isFinite(dest.arrivalY) ? dest.arrivalY : 0.07;
    this.player.floorY = floorY;
    this.player.teleport(dest.arrivalX, floorY, dest.arrivalZ);
    this.player.facing = dest.facing;
    this.player.group.rotation.y = dest.facing;
    this.cameraYaw = dest.cameraYaw;
    this.cameraPitch = 0.24;
    this.advance(hours);
    this.cableStationId = null;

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
  startNew(payload = null, fromPause = false) {
    const character = { ...defaultCharacter(), ...(payload?.character || {}) };
    const traits = traitList(payload?.traits || []);
    this.state = this.defaultState(character, traits);
    this.running = true;
    this.creatorFromPause = false;
    this.riding = false;
    this.driving = false;
    this.cutscene = false;
    this.paused = false;
    this.lowWarn = {};
    this.warned = {};
    this.exitHouse(true);
    this.exitPolice(true);
    this.exitSchool(true);
    this.resetJail();
    this.katanaHitTimer = null;
    if (this.fish) this.fish.reset();
    this.clearAliens();
    this.alienEventTriggered = false;
    this.playerHp = 100;
    this.player.hasAk47 = false;
    this.player.setWeaponMode('katana');
    this.onMoon = false;
    this.moonMissionStarted = false;
    this.moonAliens = [];
    if (this.moon) this.moon.close();
    this.player.floorY = 0.07;
    this.player.teleport(this.city.spawn.x, this.city.spawn.y, this.city.spawn.z);
    this.player.facing = 0;
    this.player.group.rotation.y = 0;
    this.applyCharacter(this.state.character);
    this.player.applyAppearance(this.state.character);
    this.applyHomeDecor();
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

    this.ui.closeCreator();
    this.ui.hideStart();
    this.ui.hidePause();
    this.ui.showHud();
    this.syncHud(true);
    this.requestLock();
    this.save();
    // debug rápido
    const params = new URLSearchParams(location.search);
    if (params.get('moon') === '1') { this.state.day = 10; this.state.time = 12; this.syncHud(true); this.ui.notify('Debug: dia 10 ativado para testar a nave.', 'warn'); }

    if (fromPause) this.ui.notify('Novo jogo iniciado. Boa sorte!', 'good');
    else {
      const name = this.state.character.name || 'Morador';
      this.ui.notify(`${name}, seja bem-vindo ao bairro! WASD para andar, Tab abre o celular.`, 'good');
    }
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
    const inside = (this.inside || this.inPolice || this.inSchool || this.onMoon || this.jailed) && this.lastOutdoor;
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
      v: SAVE_VERSION,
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
      car: this.car ? {
        x: this.car.position.x,
        z: this.car.position.z,
        rot: this.car.heading,
      } : null,
      npcs: (this.npcs || []).map((npc) => ({
        x: npc.position.x,
        z: npc.position.z,
        facing: npc.facing,
        segment: npc.segment,
        pauseTimer: npc.pauseTimer,
      })),
      savedAt: Date.now(),
    };
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
      /* armazenamento indisponível */
    }
  }

  sanitizeState(data) {
    const s = data?.state || {};
    const character = { ...defaultCharacter(), ...(s.character || {}) };
    if (!s.character && typeof s.shirt === 'string') character.shirt = s.shirt;
    if (!s.character && typeof s.skin === 'string') character.skin = s.skin;

    const fresh = this.defaultState(character, traitList(s.traits || []));
    const state = fresh;

    if (Number.isFinite(s.money)) state.money = Math.max(0, s.money);
    if (Number.isFinite(s.bank)) state.bank = Math.max(0, s.bank);
    if (Number.isFinite(s.debt)) state.debt = Math.max(0, s.debt);
    if (s.needs && typeof s.needs === 'object') {
      for (const key of Object.keys(state.needs)) {
        if (Number.isFinite(s.needs[key])) state.needs[key] = clamp(s.needs[key], 0, 100);
      }
    }
    if (Number.isFinite(s.time)) state.time = clamp(s.time, 0, 23.999);
    if (Number.isFinite(s.day)) state.day = Math.max(1, Math.floor(s.day));
    if (s.cooldowns && typeof s.cooldowns === 'object') state.cooldowns = { ...s.cooldowns };
    if (s.talks && typeof s.talks === 'object') state.talks = { ...s.talks };
    if (s.loot && typeof s.loot === 'object') state.loot = { ...s.loot };
    if (Number.isFinite(s.wanted)) state.wanted = clamp(s.wanted, 0, 100);
    if (Number.isFinite(s.fishCaught)) state.fishCaught = Math.max(0, Math.floor(s.fishCaught));
    state.mansion = !!s.mansion;

    state.inventory = sanitizeInventory(
      Array.isArray(s.inventory) ? s.inventory : (s.inventory ? [] : starterInventory())
    );
    if (!Array.isArray(s.inventory) && !s.character) state.inventory = starterInventory();

    state.equipped = {};
    if (s.equipped && typeof s.equipped === 'object') {
      for (const [slot, id] of Object.entries(s.equipped)) {
        if (typeof id === 'string' && itemDef(id)) state.equipped[slot] = id;
      }
    }

    state.transactions = [];
    if (Array.isArray(s.transactions)) {
      for (const tx of s.transactions.slice(0, 60)) {
        if (!tx || !Number.isFinite(tx.amount)) continue;
        state.transactions.push({
          amount: tx.amount,
          label: typeof tx.label === 'string' ? tx.label : 'Movimentação',
          account: tx.account === 'bank' || tx.account === 'debt' ? tx.account : 'wallet',
          day: Number.isFinite(tx.day) ? Math.max(1, Math.floor(tx.day)) : state.day,
          time: Number.isFinite(tx.time) ? clamp(tx.time, 0, 23.999) : state.time,
        });
      }
    }
    if (!state.transactions.length) {
      state.transactions.push({
        amount: state.money,
        label: 'Saldo ao carregar o jogo',
        account: 'wallet',
        day: state.day,
        time: state.time,
      });
    }

    if (s.profession && typeof s.profession === 'object') {
      const job = JOBS[s.profession.id] || JOBS.market;
      state.profession = {
        id: job.id,
        name: typeof s.profession.name === 'string' ? s.profession.name : job.name,
        place: typeof s.profession.place === 'string' ? s.profession.place : job.place,
        level: Math.max(1, Math.floor(Number(s.profession.level) || 1)),
        xp: Math.max(0, Math.floor(Number(s.profession.xp) || 0)),
        shifts: Math.max(0, Math.floor(Number(s.profession.shifts) || 0)),
      };
    }
    if (s.relationships && typeof s.relationships === 'object') {
      state.relationships = { ...s.relationships };
    }

    const total = state.day * 24 + state.time;
    const fin = s.finances && typeof s.finances === 'object' ? s.finances : null;
    state.finances = {
      rentDue: fin && Number.isFinite(fin.rentDue) ? fin.rentDue : total + 48,
      billsDue: fin && Number.isFinite(fin.billsDue) ? fin.billsDue : total + 24,
      lastRent: fin && Number.isFinite(fin.lastRent) ? fin.lastRent : 0,
      lastBills: fin && Number.isFinite(fin.lastBills) ? fin.lastBills : 0,
    };

    state.homeDecor = [];
    if (Array.isArray(s.homeDecor)) {
      for (const entry of s.homeDecor.slice(0, 30)) {
        if (!entry || !['planta', 'luminaria', 'quadro', 'vaso'].includes(entry.kind)) continue;
        if (!Number.isFinite(entry.x) || !Number.isFinite(entry.z)) continue;
        state.homeDecor.push({
          kind: entry.kind,
          x: entry.x,
          z: entry.z,
          ry: Number.isFinite(entry.ry) ? entry.ry : 0,
        });
      }
    }

    state.shirt = character.shirt;
    return state;
  }

  load() {
    let data;
    try {
      data = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    } catch {
      return false;
    }
    if (!data || !data.state) return false;
    this.inside = false;
    this.inPolice = false;
    this.inSchool = false;
    this.lastOutdoor = null;
    this.interior.close();
    this.policeInterior.close();
    this.schoolInterior.close();
    this.jail.close();
    this.resetJail();
    this.clearAliens();
    this.alienEventTriggered = false;
    this.playerHp = 100;
    this.onMoon = false;
    this.moonMissionStarted = false;
    this.moonAliens = [];
    if (this.moon) this.moon.close();
    if (this.player) { this.player.hasAk47 = false; this.player.setWeaponMode('katana'); }

    this.state = this.sanitizeState(data);
    this.applyCharacter(this.state.character);
    this.applyHomeDecor();
    if (this.city.setMansionOwned) this.city.setMansionOwned(this.state.mansion);

    const px = data.player && Number.isFinite(data.player.x) ? data.player.x : this.city.spawn.x;
    const pz = data.player && Number.isFinite(data.player.z) ? data.player.z : this.city.spawn.z;
    const onSummit = Math.abs(px - 330) < 10 && Math.abs(pz - (-210)) < 10;
    const floorY = onSummit ? 30.07 : 0.07;
    this.player.floorY = floorY;
    if (data.player && Number.isFinite(data.player.x)) {
      this.player.teleport(data.player.x, floorY, data.player.z);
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
    if (Array.isArray(data.npcs) && this.npcs) {
      data.npcs.forEach((entry, idx) => {
        const npc = this.npcs[idx];
        if (!npc || !entry) return;
        if (Number.isFinite(entry.x) && Number.isFinite(entry.z)) {
          npc.position.x = entry.x;
          npc.position.z = entry.z;
        }
        if (Number.isFinite(entry.facing)) {
          npc.facing = entry.facing;
          npc.group.rotation.y = entry.facing;
        }
        if (Number.isInteger(entry.segment) && npc.route) {
          npc.segment = ((entry.segment % npc.route.length) + npc.route.length) % npc.route.length;
        }
        if (Number.isFinite(entry.pauseTimer)) npc.pauseTimer = entry.pauseTimer;
      });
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

  addTransaction(amount, label, account = 'wallet') {
    if (!this.state) return;
    const st = this.state;
    if (!Array.isArray(st.transactions)) st.transactions = [];
    st.transactions.unshift({
      amount: Math.round(amount),
      label,
      account,
      day: st.day,
      time: st.time,
    });
    if (st.transactions.length > 40) st.transactions.length = 40;
  }

  addMoney(amount, label) {
    if (!this.state || !Number.isFinite(amount) || amount === 0) return;
    this.state.money = Math.max(0, this.state.money + amount);
    this.addTransaction(amount, label, 'wallet');
  }

  spendMoney(amount, label) {
    if (!this.state || !Number.isFinite(amount) || amount < 0) return false;
    if (this.state.money < amount) return false;
    this.state.money -= amount;
    this.addTransaction(-amount, label, 'wallet');
    return true;
  }

  rentAmount() {
    if (!this.state || this.state.mansion) return 0;
    const base = CONFIG.finance.apartmentRent;
    const factor = hasTrait(this.state, 'organizado') ? 0.85 : 1;
    return Math.round(base * factor);
  }

  billsAmount() {
    if (!this.state) return 0;
    const base = this.state.mansion ? CONFIG.finance.mansionBills : CONFIG.finance.apartmentBills;
    const factor = hasTrait(this.state, 'organizado') ? 0.85 : 1;
    return Math.round(base * factor);
  }

  dueLabel(totalHoursValue) {
    const total = Math.max(0, totalHoursValue || 0);
    const day = Math.max(1, Math.floor(total / 24));
    const time = ((total % 24) + 24) % 24;
    return `Vence no dia ${day} às ${formatClock(time)}`;
  }

  // Cobra uma conta: banco primeiro, depois carteira e o restante vira dívida.
  chargeAmount(amount, label) {
    const st = this.state;
    if (!st || amount <= 0) return 0;
    let left = Math.round(amount);
    let paid = 0;

    const fromBank = Math.min(st.bank || 0, left);
    if (fromBank > 0) {
      st.bank -= fromBank;
      left -= fromBank;
      paid += fromBank;
      this.addTransaction(-fromBank, label, 'bank');
    }
    const fromWallet = Math.min(st.money || 0, left);
    if (fromWallet > 0) {
      st.money -= fromWallet;
      left -= fromWallet;
      paid += fromWallet;
      this.addTransaction(-fromWallet, label, 'wallet');
    }
    if (left > 0) {
      st.debt = Math.min(CONFIG.finance.maxDebt, (st.debt || 0) + left);
      this.addTransaction(-left, `${label} (fiado)`, 'debt');
      this.ui?.notify(`${label}: faltaram R$ ${left}. Virou dívida.`, 'bad');
    }
    return paid;
  }

  processFinances() {
    const st = this.state;
    if (!st || !st.finances) return;
    const total = this.totalHours();
    let guard = 0;
    while (total >= st.finances.billsDue && guard++ < 6) {
      const amount = this.billsAmount();
      if (amount > 0) {
        this.chargeAmount(amount, 'Contas da casa');
        this.ui?.notify(`Contas da casa: R$ ${amount} cobrados.`, 'warn');
      }
      st.finances.lastBills = amount;
      st.finances.billsDue += WEEK_HOURS;
    }
    guard = 0;
    while (total >= st.finances.rentDue && guard++ < 6) {
      const amount = this.rentAmount();
      if (amount > 0) {
        this.chargeAmount(amount, 'Aluguel do apartamento');
        this.ui?.notify(`Aluguel: R$ ${amount} cobrados.`, 'warn');
      }
      st.finances.lastRent = amount;
      st.finances.rentDue += WEEK_HOURS;
    }
  }

  advance(hours) {
    const st = this.state;
    const prevTime = st.time;
    const prevDay = st.day;
    st.time += hours;
    while (st.time >= 24) {
      st.time -= 24;
      st.day += 1;
    }

    const atletico = hasTrait(st, 'atletico');
    const timido = hasTrait(st, 'timido');
    for (const key of ['hunger', 'thirst', 'sleep', 'hygiene', 'fun', 'social', 'energy']) {
      let rate = CONFIG.needs[`${key}PerHour`] || 0;
      if (key === 'energy' && atletico) rate *= 0.75;
      if (key === 'social' && timido) rate *= 0.65;
      st.needs[key] = clamp(st.needs[key] - rate * hours, 0, 100);
    }

    // consequências reais de negligenciar fome, sede e sono
    if (st.needs.hunger <= 0.01) {
      st.needs.energy = clamp(st.needs.energy - 1.6 * hours, 0, 100);
    }
    if (st.needs.thirst <= 0.01) {
      st.needs.energy = clamp(st.needs.energy - 2.0 * hours, 0, 100);
    }
    if (st.needs.sleep <= 0.01) {
      st.needs.energy = clamp(st.needs.energy - 1.2 * hours, 0, 100);
      st.needs.fun = clamp(st.needs.fun - 0.8 * hours, 0, 100);
    }

    this.processFinances();
    this.checkSchoolBells(prevTime, prevDay, st.time, st.day);
  }

  checkSchoolBells(prevTime, prevDay, newTime, newDay) {
    if (!this.schoolBells) this.schoolBells = { day: -1, bell9: false, bell10: false, end1130: false };
    if (this.schoolBells.day !== newDay) {
      this.schoolBells.day = newDay;
      this.schoolBells.bell9 = false;
      this.schoolBells.bell10 = false;
      this.schoolBells.end1130 = false;
    }
    // só dispara quando o tempo cruza o horário no mesmo dia
    const crossed = (h) => {
      if (prevDay === newDay) return prevTime < h && newTime >= h;
      // atravessou meia-noite (raro aqui, mas seguro)
      return newTime >= h;
    };
    if (!this.schoolBells.bell9 && crossed(9)) {
      this.schoolBells.bell9 = true;
      this.ringSchoolBell(false);
      this.ui.notify('🔔 Recreio! O sino da Escola Municipal tocou (09:00).', 'good');
    }
    if (!this.schoolBells.bell10 && crossed(10)) {
      this.schoolBells.bell10 = true;
      this.ringSchoolBell(false);
      this.ui.notify('🔔 Recreio! O sino da Escola Municipal tocou (10:00).', 'good');
    }
    if (!this.schoolBells.end1130 && crossed(11.5)) {
      this.schoolBells.end1130 = true;
      this.ringSchoolBell(false);
      this.ui.notify('🔔 Fim das aulas! A Escola Municipal encerrou o turno (11:30).', 'good');
    }
  }

  syncHud(force = false) {
    if (!this.ui || !this.state) return;
    if (!force) return;
    this.ui.setClock(this.state.time, this.state.day);
    this.ui.setMoney(this.state.money, this.state.bank || 0);
    this.ui.setNeeds(this.state.needs);
    this.ui.setWanted(this.state.wanted || 0);
    if (this.ui.setFish) this.ui.setFish(this.state.fishCaught || 0);
    this.updateAlienHud();
  }

  updateAlienHud() {
    if (!this.alienEventTriggered) {
      if (this._alienHud) this._alienHud.style.display = 'none';
      return;
    }
    if (!this._alienHud) {
      const el = document.createElement('div');
      el.style.cssText = 'position:fixed;right:16px;bottom:120px;z-index:60;padding:10px 14px;border-radius:10px;background:rgba(20,10,10,.72);color:#fff;font:700 14px/1.3 Arial;backdrop-filter:blur(4px);border:1px solid rgba(255,120,120,.35);';
      document.body.appendChild(el);
      this._alienHud = el;
    }
    const alive = (this.aliens || []).filter(a => !a.dead).length;
    this._alienHud.style.display = 'block';
    this._alienHud.innerHTML = `👽 Invasão Alien<br>HP: ${Math.max(1, Math.round(this.playerHp || 100))} (você não morre)<br>Aliens vivos: ${alive}<br><span style="font-weight:400;font-size:12px">Clique/F = atirar AK-47</span>`;
  }

  openShop(kind = 'market') {
    this.ui.setPrompt(null);
    this.lastPrompt = null;
    this.keys.clear();
    this.shopKind = kind;
    this.shopItems = kind === 'clothes' ? CLOTHES_ITEMS : SHOP_ITEMS;
    const meta = kind === 'clothes'
      ? { chip: 'LOJA DE ROUPAS', title: 'Estação Moda', bank: this.state.bank || 0 }
      : { chip: 'MERCADO', title: 'Bom Preço', bank: this.state.bank || 0 };
    this.ui.openShop(this.shopItems, this.state.money, (idx) => this.buyItem(idx), meta);
    document.exitPointerLock?.();
  }

  buyItem(idx) {
    const item = this.shopItems?.[idx];
    if (!item) return;
    if (this.state.money < item.price) {
      this.ui.notify('Carteira insuficiente. Deposite/saque no celular ou ganhe mais.', 'warn');
      this.ui.updateShopMoney(this.state.money, this.shopItems, this.state.bank || 0);
      return;
    }
    this.spendMoney(item.price, `Compra: ${item.name}`);
    addItem(this.state.inventory, item.id, 1);
    this.ui.notify(`${item.name} foi para o inventário (Tab).`, 'good');
    this.ui.updateShopMoney(this.state.money, this.shopItems, this.state.bank || 0);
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
    const pay = jobPay(job, this.state);
    this.advance(job.hours);
    this.addMoney(pay, `Salário: ${job.name}`);

    const prof = this.state.profession;
    prof.id = job.id;
    prof.name = job.name;
    prof.place = job.place;
    prof.shifts = (prof.shifts || 0) + 1;
    prof.xp = (prof.xp || 0) + job.xp;
    let leveled = false;
    while (prof.xp >= prof.level * 100) {
      prof.xp -= prof.level * 100;
      prof.level += 1;
      leveled = true;
    }

    this.state.cooldowns.job = now + job.cooldown;
    this.ui.notify(`${job.message}: +R$ ${pay}${leveled ? ` · Nível ${prof.level}!` : ''}`, 'good');
    this.syncHud(true);
    this.save();
  }

  buyMeal() {
    if (!canPay(this.state, RESTAURANT.price)) {
      this.ui.notify('Sem dinheiro para comer aqui hoje.', 'warn');
      return;
    }
    this.spendMoney(RESTAURANT.price, `Restaurante: ${RESTAURANT.name}`);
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
    this.spendMoney(CINEMA.price, 'Cinema: sessão no Cine Estrela');
    this.advance(CINEMA.hours);
    applyEffect(this.state.needs, CINEMA.effect);
    this.ui.notify('Você assistiu a uma sessão no Cine Estrela.', 'good');
    this.syncHud(true);
    this.save();
  }

  buyClothes() {
    this.openShop('clothes');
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
    this.spendMoney(MANSION_PRICE, 'Compra da Mansão Aurora');
    this.state.mansion = true;
    if (this.city.setMansionOwned) this.city.setMansionOwned(true);
    this.ui.notify('Parabéns! A Mansão Aurora é sua. O portão está aberto.', 'good');
    this.focus = null;
    this.lastPrompt = null;
    this.ui.setPrompt(null);
    this.syncHud(true);
    this.save();
  }

  // ---------- celular ----------
  buildPhoneView() {
    this.state.atHome = this.isAtHome();
    return {
      state: this.state,
      homeName: this.homeName(),
      profession: this.state.profession,
      rent: {
        amount: this.rentAmount(),
        dueLabel: this.dueLabel(this.state.finances.rentDue),
      },
      bills: {
        amount: this.billsAmount(),
        dueLabel: this.dueLabel(this.state.finances.billsDue),
      },
    };
  }

  openPhone(tab = 'bank') {
    if (!this.running || this.cutscene) return;
    this.phoneTab = tab;
    this.keys.clear();
    this.dragging = false;
    this.ui.setPrompt(null);
    this.lastPrompt = null;
    this.ui.openPhone(this.buildPhoneView(), tab);
    document.exitPointerLock?.();
  }

  refreshPhone() {
    if (!this.ui.phoneOpen) return;
    this.ui.setPhoneView(this.buildPhoneView());
  }

  closePhone() {
    this.ui.closePhone();
    this.lastPrompt = null;
    this.requestLock();
  }

  handlePhoneAction(action) {
    if (!action || !action.action) return;
    const st = this.state;
    switch (action.action) {
      case 'set-amount':
        this.ui.setBankAmount(action.amount);
        return;
      case 'deposit': {
        const amount = Math.max(0, Math.floor(action.amount || 0));
        if (amount <= 0) return this.ui.notify('Informe um valor maior que zero.', 'warn');
        if (st.money < amount) return this.ui.notify('Carteira insuficiente para esse depósito.', 'warn');
        st.money -= amount;
        st.bank += amount;
        this.addTransaction(-amount, 'Depósito na conta', 'wallet');
        this.addTransaction(amount, 'Depósito recebido', 'bank');
        this.ui.notify(`Depósito de R$ ${amount} concluído.`, 'good');
        break;
      }
      case 'withdraw': {
        const amount = Math.max(0, Math.floor(action.amount || 0));
        if (amount <= 0) return this.ui.notify('Informe um valor maior que zero.', 'warn');
        if (st.bank < amount) return this.ui.notify('Saldo bancário insuficiente.', 'warn');
        st.bank -= amount;
        st.money += amount;
        this.addTransaction(-amount, 'Saque da conta', 'bank');
        this.addTransaction(amount, 'Saque em espécie', 'wallet');
        this.ui.notify(`Saque de R$ ${amount} concluído.`, 'good');
        break;
      }
      case 'use-item':
        return this.useInventoryItem(action.id);
      case 'equip-item':
        return this.equipInventoryItem(action.id);
      case 'place-item':
        return this.placeInventoryItem(action.id);
      case 'pay-rent':
        return this.payRent();
      case 'pay-bills':
        return this.payBills();
      case 'pay-debt':
        return this.payDebt();
      default:
        return;
    }
    this.syncHud(true);
    this.refreshPhone();
    this.save();
  }

  useInventoryItem(id) {
    const def = itemDef(id);
    if (!def) return;
    if (!removeItem(this.state.inventory, id, 1)) return;
    if (def.effect) applyEffect(this.state.needs, def.effect);
    if (def.useHours) this.advance(def.useHours);
    const extras = def.effect
      ? Object.entries(def.effect)
        .filter(([key]) => ['hunger', 'thirst', 'sleep', 'hygiene', 'fun', 'social', 'energy'].includes(key))
        .map(([key, val]) => `${NEED_SHORT[key] || key} ${val > 0 ? '+' : ''}${val}`)
        .join(' · ')
      : '';
    this.ui.notify(`Usou ${def.name}${extras ? ` · ${extras}` : ''}.`, 'good');
    this.syncHud(true);
    this.refreshPhone();
    this.save();
  }

  equipInventoryItem(id) {
    const def = itemDef(id);
    if (!def || !def.slot) return;
    if (!this.state.inventory.some((it) => it.id === id)) return;
    this.state.equipped[def.slot] = id;
    if (def.slot === 'accessory') {
      this.state.character.accessory = def.accessory || 'none';
    } else if (def.color) {
      this.state.character[def.slot] = def.color;
    }
    this.applyCharacter(this.state.character);
    this.ui.notify(`${def.name} equipado.`, 'good');
    this.syncHud(true);
    this.refreshPhone();
    this.save();
  }

  placeInventoryItem(id) {
    const def = itemDef(id);
    if (!def || def.category !== 'decor' || !def.placeKind) return;
    if (!this.isAtHome()) {
      this.ui.notify('Você precisa estar em casa para colocar decoração.', 'warn');
      return;
    }
    if (!removeItem(this.state.inventory, id, 1)) return;
    const p = this.player.position;
    const entry = {
      kind: def.placeKind,
      x: Math.round(p.x * 100) / 100,
      z: Math.round(p.z * 100) / 100,
      ry: Math.round(this.player.facing * 100) / 100,
    };
    this.state.homeDecor.push(entry);
    this.applyHomeDecor();
    this.ui.notify(`${def.name} colocada em ${this.homeName()}.`, 'good');
    this.syncHud(true);
    this.refreshPhone();
    this.save();
  }

  payRent() {
    const amount = this.rentAmount();
    if (amount <= 0) {
      this.ui.notify('A mansão é sua: não há aluguel para pagar.', 'good');
      return;
    }
    this.chargeAmount(amount, 'Aluguel do apartamento');
    this.state.finances.rentDue += WEEK_HOURS;
    this.ui.notify(`Aluguel de R$ ${amount} pago adiantado.`, 'good');
    this.syncHud(true);
    this.refreshPhone();
    this.save();
  }

  payBills() {
    const amount = this.billsAmount();
    if (amount <= 0) {
      this.ui.notify('Sem contas pendentes.', 'good');
      return;
    }
    this.chargeAmount(amount, 'Contas da casa');
    this.state.finances.billsDue += WEEK_HOURS;
    this.ui.notify(`Contas de R$ ${amount} pagas adiantado.`, 'good');
    this.syncHud(true);
    this.refreshPhone();
    this.save();
  }

  payDebt() {
    const st = this.state;
    const debt = Math.max(0, Math.round(st.debt || 0));
    if (debt <= 0) {
      this.ui.notify('Você não tem dívidas.', 'good');
      return;
    }
    let left = debt;
    const fromBank = Math.min(st.bank, left);
    if (fromBank > 0) {
      st.bank -= fromBank;
      left -= fromBank;
      this.addTransaction(-fromBank, 'Pagamento de dívida', 'bank');
    }
    const fromWallet = Math.min(st.money, left);
    if (fromWallet > 0) {
      st.money -= fromWallet;
      left -= fromWallet;
      this.addTransaction(-fromWallet, 'Pagamento de dívida', 'wallet');
    }
    st.debt = left;
    const paid = debt - left;
    if (paid > 0) this.ui.notify(`R$ ${paid} da dívida foram pagos.`, 'good');
    if (left > 0) this.ui.notify(`Ainda faltam R$ ${left}. Deposite ou trabalhe mais.`, 'warn');
    this.syncHud(true);
    this.refreshPhone();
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
    if (hasTrait(this.state, 'caseiro')) {
      this.state.needs.fun = clamp(this.state.needs.fun + 6, 0, 100);
    }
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
    const funGain = hasTrait(this.state, 'caseiro') ? 22 : 13;
    this.advance(0.8);
    this.state.needs.fun = clamp(this.state.needs.fun + funGain, 0, 100);
    this.state.needs.energy = clamp(this.state.needs.energy + 4, 0, 100);
    this.ui.notify(`Você descansou vendo TV. Diversão +${funGain}.`, 'good');
    this.syncHud(true);
    this.save();
  }

  trainAtGym() {
    const funGain = hasTrait(this.state, 'atletico') ? 18 : 12;
    this.advance(1.5);
    this.state.needs.hygiene = clamp(this.state.needs.hygiene - 14, 0, 100);
    this.state.needs.fun = clamp(this.state.needs.fun + funGain, 0, 100);
    this.state.needs.energy = clamp(this.state.needs.energy - (hasTrait(this.state, 'atletico') ? 5 : 10), 0, 100);
    this.ui.notify('Treino concluído! Sua roupa pede um banho.', 'good');
    this.syncHud(true);
    this.save();
  }

  playFootball() {
    this.advance(1);
    this.state.needs.hygiene = clamp(this.state.needs.hygiene - 10, 0, 100);
    this.state.needs.fun = clamp(this.state.needs.fun + 20, 0, 100);
    this.state.needs.social = clamp(this.state.needs.social + 10, 0, 100);
    this.state.needs.energy = clamp(this.state.needs.energy - 8, 0, 100);
    this.ui.notify('Você jogou bola no parque. Que tarde boa!', 'good');
    this.syncHud(true);
    this.save();
  }

  restAtFountain() {
    this.advance(0.5);
    this.state.needs.fun = clamp(this.state.needs.fun + 7, 0, 100);
    this.state.needs.energy = clamp(this.state.needs.energy + 4, 0, 100);
    this.ui.notify('Você descansou ouvindo a água da fonte.', 'good');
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
    this.state.needs.energy = 100;
    this.state.needs.fun = clamp(this.state.needs.fun + (hasTrait(this.state, 'caseiro') ? 14 : 8), 0, 100);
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
      const gain = hasTrait(this.state, 'extrovertido') ? 12 : hasTrait(this.state, 'timido') ? 4 : 7;
      this.state.needs.social = clamp(this.state.needs.social + gain, 0, 100);
      this.state.relationships[npc.name] = (this.state.relationships[npc.name] || 0) + 1;
      const extra = total === 3 ? ' A gente já se conhece bem, hein?' : '';
      this.ui.showDialogue(npc.name, [...npc.lines.slice(0, 3), extra].filter(Boolean));
      this.ui.setPrompt(null);
      this.lastPrompt = null;
      this.syncHud(true);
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
      case 'cable': this.openCable(item.stationId); break;
      case 'schoolEntrance': this.enterSchool(); break;
      case 'schoolExit': this.exitSchool(); break;
      case 'freeFood': this.eatSchoolFood(); break;
      case 'schoolBell': this.ringSchoolBell(true); break;
      case 'schoolPatio': this.ui.notify('Pátio da escola: recreio às 09:00 e 10:00. Aulas terminam às 11:30.', 'good'); break;
      case 'spaceship': this.enterMoonMission(); break;
      case 'moonReturn': this.exitMoon(); break;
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

  // ---------- evento alienígena (noite 5) ----------
  clearAliens() {
    if (this.aliens) {
      for (const a of this.aliens) a.dispose?.();
    }
    this.aliens = [];
    if (this.bulletLines) {
      for (const b of this.bulletLines) { this.scene.remove(b); b.geometry?.dispose?.(); b.material?.dispose?.(); }
    }
    this.bulletLines = [];
  }

  maybeTriggerAlienEvent() {
    if (this.alienEventTriggered || this.onMoon) return;
    const st = this.state;
    if (!st) return;
    const params = new URLSearchParams(location.search);
    const force = params.get('alien') === '1' || params.get('debugAlien') === '1';
    const isNight = st.time >= 20 || st.time < 5;
    if (force || (st.day >= this.alienEventNight && isNight)) {
      this.triggerAlienEvent();
    }
  }

  triggerAlienEvent() {
    if (this.onMoon) return;
    this.alienEventTriggered = true;
    this.playerHp = 100;
    this.player.hasAk47 = true;
    this.player.setWeaponMode('ak47');
    const origin = this.player?.position ? { x: this.player.position.x, z: this.player.position.z } : { x: -10, z: 14 };
    this.aliens = spawnAliens(this.scene, origin, 7);
    this.ui?.notify('👽 Noite 5: alienígenas invadiram o bairro! Você ganhou uma AK-47. Atire neles (clique).', 'bad');
    this.ui?.toast?.('AK-47 equipada! Clique para atirar.');
    this.syncHud(true);
  }

  shootAk47() {
    if (!this.canPlay() || !this.player?.hasAk47 || this.player.weaponMode !== 'ak47') return;
    if (this.driving || this.riding) return;
    if (!this.player.shootAk47()) return;

    const origin = new THREE.Vector3(this.player.position.x, this.player.position.y + 1.25, this.player.position.z);
    const yaw = this.cameraYaw;
    const pitch = this.cameraPitch || 0;
    const dir = new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).normalize();
    const end = origin.clone().addScaledVector(dir, 60);

    const geo = new THREE.BufferGeometry().setFromPoints([origin, end]);
    const mat = new THREE.LineBasicMaterial({ color: 0xfff2a0, transparent: true, opacity: 0.9 });
    const line = new THREE.Line(geo, mat);
    line.userData.life = 0.05;
    this.scene.add(line);
    this.bulletLines.push(line);

    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        const ctx = this._audioCtx || new Ctx();
        this._audioCtx = ctx;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'square'; o.frequency.setValueAtTime(120, ctx.currentTime);
        g.gain.setValueAtTime(0.08, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.08);
        o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.09);
      }
    } catch (_) {}

    let hit = null;
    let hitDist = Infinity;
    for (const a of this.aliens) {
      if (!a || a.dead) continue;
      const ax = a.position.x - origin.x;
      const ay = (a.position.y + 0.9) - origin.y;
      const az = a.position.z - origin.z;
      const t = ax * dir.x + ay * dir.y + az * dir.z;
      if (t < 0 || t > 70) continue;
      const cx = origin.x + dir.x * t;
      const cy = origin.y + dir.y * t;
      const cz = origin.z + dir.z * t;
      const d = Math.hypot(a.position.x - cx, (a.position.y + 0.9) - cy, a.position.z - cz);
      if (d < 1.2 && t < hitDist) { hit = a; hitDist = t; }
    }
    if (hit) {
      const killed = hit.takeDamage(1);
      if (killed) {
        this.ui?.notify('💥 Alien abatido! Sangue no chão.', 'good');
        const alive = this.aliens.filter(a => !a.dead).length;
        if (alive === 0) {
          if (this.onMoon) this.ui?.notify('✅ Missão da Lua concluída! Todos os alienígenas foram eliminados.', 'good');
          else this.ui?.notify('✅ Todos os alienígenas foram eliminados!', 'good');
        } else {
          this.ui?.toast?.(`Aliens restantes: ${alive}`);
        }
      }
    }
  }

  updateAliens(dt) {
    if (!this.aliens || !this.aliens.length) return;
    const p = this.player?.position;
    if (!p) return;
    for (const a of this.aliens) {
      a.update(dt, p);
      if (a.dead) continue;
      const d = Math.hypot(a.position.x - p.x, a.position.z - p.z);
      if (d < 1.3 && a.canAttack()) {
        a.didAttack();
        this.playerHp = Math.max(1, (this.playerHp || 100) - 8); // não morre
        this.ui?.notify('👽 Um alien te atacou! (-8 HP)', 'bad');
        this.syncHud(true);
      }
    }
    // limpa mortos antigos
    this.aliens = this.aliens.filter(a => !(a.dead && a.deathT > 18 && a.bloodParts.length === 0));
  }

  updateBullets(dt) {
    if (!this.bulletLines) return;
    for (let i = this.bulletLines.length - 1; i >= 0; i--) {
      const b = this.bulletLines[i];
      b.userData.life -= dt;
      b.material.opacity = Math.max(0, b.userData.life / 0.05);
      if (b.userData.life <= 0) { this.scene.remove(b); b.geometry.dispose(); b.material.dispose(); this.bulletLines.splice(i,1); }
    }
  }

  swingKatana() {
    if (!this.canPlay() || this.riding || this.driving || this.inside || this.inPolice || this.inSchool || this.onMoon || this.jailed) return;
    // se estiver com AK equipada, clique esquerdo atira; F continua katana só quando katana selecionada
    if (this.player.weaponMode === 'ak47' && this.player.hasAk47) {
      this.shootAk47();
      return;
    }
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

    this.player.bloodKatana();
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
      clamp(this.car.position.x + sideX * 1.9, this.city.bounds.minX, 203),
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

  // ---------- escola ----------
  enterSchool() {
    if (this.inSchool || !this.schoolInterior) return;
    this.lastOutdoor = {
      x: this.player.position.x,
      z: this.player.position.z,
      facing: this.player.facing,
      cameraYaw: this.cameraYaw,
    };
    this.schoolInterior.open(-120, 100);
    this.inSchool = true;
    this.player.floorY = this.schoolInterior.floorY;
    this.player.teleport(this.schoolInterior.spawn.x, this.schoolInterior.floorY, this.schoolInterior.spawn.z);
    this.player.facing = Math.PI;
    this.player.group.rotation.y = Math.PI;
    this.cameraYaw = Math.PI;
    this.focus = null;
    this.lastPrompt = null;
    this.ui.setPrompt(null);
    this.ui.notify('Você entrou na Escola Municipal. Salas 1-10, refeitório e pátio.', 'good');
    this.save();
  }

  exitSchool(silent = false) {
    if (this.schoolInterior) this.schoolInterior.close();
    if (!this.inSchool) {
      return;
    }
    const out = this.lastOutdoor || { x: -120, z: 112, facing: 0, cameraYaw: Math.PI };
    this.inSchool = false;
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
      this.ui.notify('Você saiu da escola.', '');
      this.save();
    }
  }

  eatSchoolFood() {
    const st = this.state;
    st.needs.hunger = clamp(st.needs.hunger + 35, 0, 100);
    st.needs.thirst = clamp(st.needs.thirst + 20, 0, 100);
    st.needs.energy = clamp(st.needs.energy + 5, 0, 100);
    addItem(st.inventory, 'sanduiche', 1);
    this.ui.notify('Você pegou comida grátis no refeitório (+fome/sede).', 'good');
    this.syncHud(true);
  }

  // ---------- missão da lua (dia 10) ----------
  enterMoonMission() {
    if (this.onMoon || !this.moon) return;
    const day = this.state?.day || 1;
    if (day < 10) {
      this.ui?.notify(`A nave só libera no dia 10. Hoje é dia ${day}.`, 'warn');
      return;
    }
    this.lastOutdoor = {
      x: this.player.position.x,
      z: this.player.position.z,
      facing: this.player.facing,
      cameraYaw: this.cameraYaw,
    };
    this.onMoon = true;
    this.moon.open();
    this.player.floorY = this.moon.floorY;
    this.player.teleport(this.moon.spawn.x, this.moon.floorY, this.moon.spawn.z);
    this.player.facing = Math.PI;
    this.player.group.rotation.y = Math.PI;
    this.cameraYaw = Math.PI;
    this.focus = null;
    this.lastPrompt = null;
    this.ui?.setPrompt(null);

    // arma + missão
    this.playerHp = 100;
    this.player.hasAk47 = true;
    this.player.setWeaponMode('ak47');
    this.clearAliens();
    const baseX = this.moon.group.position.x;
    const baseZ = this.moon.group.position.z;
    const baseY = this.moon.floorY;
    this.aliens = spawnAliens(this.scene, { x: baseX, y: baseY, z: baseZ + 10 }, 8);
    this.moonMissionStarted = true;
    this.ui?.notify('🚀 Você chegou na Lua (Dia 10)! Mate os alienígenas com a AK-47.', 'good');
    this.syncHud(true);
    this.save();
  }

  exitMoon() {
    if (!this.onMoon) return;
    if (this.moon) this.moon.close();
    this.onMoon = false;
    this.clearAliens();
    const out = this.lastOutdoor || { x: -30, z: 40, facing: 0, cameraYaw: Math.PI };
    this.lastOutdoor = null;
    this.player.floorY = 0.07;
    this.player.teleport(out.x, 0.07, out.z);
    this.player.facing = Number.isFinite(out.facing) ? out.facing : 0;
    this.player.group.rotation.y = this.player.facing;
    this.cameraYaw = Number.isFinite(out.cameraYaw) ? out.cameraYaw : Math.PI;
    this.focus = null;
    this.lastPrompt = null;
    this.ui?.setPrompt(null);
    this.ui?.notify('Você voltou da Lua para a Terra.', 'good');
    this.syncHud(true);
    this.save();
  }

  ringSchoolBell(manual = false) {
    // toca sino (WebAudio simples) e mostra aviso
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        const ctx = this._audioCtx || new Ctx();
        this._audioCtx = ctx;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        const now = ctx.currentTime;
        for (let i = 0; i < 3; i++) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(880, now + i * 0.35);
          gain.gain.setValueAtTime(0.0001, now + i * 0.35);
          gain.gain.exponentialRampToValueAtTime(0.18, now + i * 0.35 + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.35 + 0.28);
          osc.connect(gain).connect(ctx.destination);
          osc.start(now + i * 0.35);
          osc.stop(now + i * 0.35 + 0.3);
        }
      }
    } catch (_) {}
    if (manual) {
      const t = formatClock(this.state?.time || 0);
      this.ui.notify(`🔔 Sino da escola (${t}). Recreio: 09:00 e 10:00. Aulas terminam 11:30.`, 'good');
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
      this.addMoney(lootItem.amount, 'Dinheiro encontrado em casa');
      this.ui.notify(`Você roubou R$ ${lootItem.amount} (procurado +${heat}%).`, 'warn');
    } else if (lootItem.type === 'hunger') {
      addItem(this.state.inventory, 'lanche', 1);
      this.ui.notify(`Você achou um lanche e guardou no inventário (procurado +${heat}%).`, 'warn');
    } else if (lootItem.type === 'thirst') {
      addItem(this.state.inventory, 'agua', 1);
      this.ui.notify(`Você achou uma água e guardou no inventário (procurado +${heat}%).`, 'warn');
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
    if (fine > 0) {
      this.state.money = Math.max(0, this.state.money - fine);
      this.addTransaction(-fine, 'Multa da delegacia', 'wallet');
    }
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

    // evento alienígena
    this.maybeTriggerAlienEvent();
    this.updateAliens(dt);
    this.updateBullets(dt);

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

    // aviso de nado (uma vez ao entrar na água)
    const swimmingNow = !!this.player.swimming;
    if (swimmingNow && !this.wasSwimming) {
      this.ui.notify('Você entrou no mar. Use WASD para nadar e volte para a areia para sair.', 'good');
    }
    this.wasSwimming = swimmingNow;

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
    if (this.state.needs.energy < 10) factor *= 0.84;
    if (hasTrait(this.state, 'atletico')) factor *= 1.08;
    this.player.speedFactor = factor;

    if (this.driving) {
      this.car.update(dt, controls, this.city.colliders);
      this.car.position.x = clamp(this.car.position.x, this.city.bounds.minX, Math.min(this.city.bounds.maxX, 203));
      this.car.position.z = clamp(this.car.position.z, this.city.bounds.minZ, this.city.bounds.maxZ);
      this.player.position.copy(this.car.position);
      this.player.position.y = 0.12;
      this.player.facing = this.car.heading;
      this.player.group.rotation.y = this.car.heading;
    } else if (this.riding) {
      this.bike.update(dt, controls, this.city.colliders);
      this.bike.position.x = clamp(this.bike.position.x, this.city.bounds.minX, Math.min(this.city.bounds.maxX, 203));
      this.bike.position.z = clamp(this.bike.position.z, this.city.bounds.minZ, this.city.bounds.maxZ);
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
          : this.inSchool
            ? this.schoolInterior.colliders
            : this.onMoon
              ? this.moon.colliders
              : this.inside
                ? this.interior.colliders
                : this.city.colliders;
      this.player.update(dt, controls, this.cameraYaw, colliders);
      if (!this.inside && !this.jailed && !this.inPolice && !this.inSchool && !this.onMoon) {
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

    if (this.inSchool) {
      for (const it of this.schoolInterior.interactables) {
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
      const schoolLabel = best ? best.label : null;
      if (schoolLabel !== this.lastPrompt) {
        this.ui.setPrompt(schoolLabel);
        this.lastPrompt = schoolLabel;
      }
      return;
    }

    if (this.onMoon) {
      for (const it of this.moon.interactables) {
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
      const moonLabel = best ? best.label : null;
      if (moonLabel !== this.lastPrompt) {
        this.ui.setPrompt(moonLabel);
        this.lastPrompt = moonLabel;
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
    const msgs = {
      hunger: 'Você está com muita fome. Coma alguma coisa (inventário).',
      thirst: 'Sua sede está alta. Beba água.',
      sleep: 'Você está morrendo de sono. Vá para a cama.',
      hygiene: 'Você precisa tomar um banho.',
      fun: 'A vida anda sem graça. Faça algo divertido.',
      social: 'Você precisa conversar com alguém.',
      energy: 'Você está exausto. Descanse um pouco.',
    };
    for (const key of ['hunger', 'thirst', 'sleep', 'hygiene', 'fun', 'social', 'energy']) {
      const v = this.state.needs[key];
      if (v < 14 && !this.warned[key]) {
        this.warned[key] = true;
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
