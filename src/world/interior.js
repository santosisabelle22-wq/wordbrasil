import * as THREE from 'three';
import { makeAABB, rand, randInt, pick } from '../utils.js';
import { woodMaps, tileMaps } from './textures.js';

// Interiores das casas: uma sala mobiliada montada uma vez e reposicionada
// sob a casa visitada (bem abaixo do chão), então o jogador "entra" ao apertar E
// na porta. Sair teleporta de volta para a rua.

const INTERIOR_Y = -60;
const ROOM_W = 9;
const ROOM_D = 8;
const ROOM_H = 3.0;

const WALL_COLORS = ['#e7ddcb', '#dfe6e0', '#e9dccd', '#dde3ea', '#ece2d2', '#e2d9e6'];
const RUG_COLORS = ['#8c3b34', '#2f5d7a', '#5c6b3f', '#7a4a63'];
const SOFA_COLORS = ['#2f5d7a', '#4a6b4a', '#7a4030', '#55506b', '#3b6b68'];
const BED_COLORS = ['#c7d3e6', '#d8c8b0', '#c9d6c2', '#d6c2c8'];

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function buildInterior(scene) {
  const group = new THREE.Group();
  group.position.set(0, INTERIOR_Y, 0);
  group.visible = false;
  scene.add(group);

  const blockers = [];
  const localColliders = [];
  const interactables = [];

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xe7ddcb, roughness: 0.92 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf0ece2, roughness: 0.6 });
  const darkWood = new THREE.MeshStandardMaterial({ color: 0x5a3d28, roughness: 0.68 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8a5e3b, roughness: 0.62 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a4, roughness: 0.35, metalness: 0.8 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf3f1ea, roughness: 0.5 });
  const screenMat = new THREE.MeshStandardMaterial({ color: 0x0b1014, roughness: 0.15, metalness: 0.4, emissive: 0x0a1c26, emissiveIntensity: 0.5 });

  const nScale = (v) => new THREE.Vector2(v, v);
  const woodFloor = woodMaps();
  woodFloor.map.repeat.set(3, 3);
  woodFloor.normalMap.repeat.set(3, 3);
  const tileFloor = tileMaps();
  tileFloor.map.repeat.set(3, 3);
  tileFloor.normalMap.repeat.set(3, 3);
  const floorWoodMat = new THREE.MeshStandardMaterial({
    map: woodFloor.map, normalMap: woodFloor.normalMap, normalScale: nScale(0.6),
    roughness: 0.55, envMapIntensity: 0.5,
  });
  const floorTileMat = new THREE.MeshStandardMaterial({
    map: tileFloor.map, normalMap: tileFloor.normalMap, normalScale: nScale(0.45),
    roughness: 0.35, envMapIntensity: 0.6,
  });
  const rugMat = new THREE.MeshStandardMaterial({ color: 0x8c3b34, roughness: 1 });
  const sofaMat = new THREE.MeshStandardMaterial({ color: 0x2f5d7a, roughness: 0.95 });
  const bedMat = new THREE.MeshStandardMaterial({ color: 0xc7d3e6, roughness: 1 });
  const plantMat = new THREE.MeshStandardMaterial({ color: 0x3f7a3a, roughness: 0.95 });

  const add = (mesh, cast = true) => {
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  // ---------- estrutura ----------
  const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 0.12, ROOM_D), floorWoodMat);
  floorMesh.position.set(0, -0.06, 0);
  add(floorMesh, false);

  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 0.12, ROOM_D), trimMat);
  ceiling.position.set(0, ROOM_H + 0.06, 0);
  add(ceiling, true);

  const wallSpecs = [
    { w: ROOM_W, d: 0.18, x: 0, z: -ROOM_D / 2 },   // fundo
    { w: ROOM_W, d: 0.18, x: 0, z: ROOM_D / 2 },    // frente (porta)
    { w: 0.18, d: ROOM_D, x: -ROOM_W / 2, z: 0 },   // esquerda
    { w: 0.18, d: ROOM_D, x: ROOM_W / 2, z: 0 },    // direita
  ];
  for (const s of wallSpecs) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(s.w, ROOM_H, s.d), wallMat);
    wall.position.set(s.x, ROOM_H / 2, s.z);
    add(wall, true);
    blockers.push(wall);
    localColliders.push({ cx: s.x, cz: s.z, w: s.w, d: s.d, minY: 0, maxY: ROOM_H });
    // rodapé
    const base = new THREE.Mesh(new THREE.BoxGeometry(s.w * 0.98, 0.12, s.d + 0.04), trimMat);
    base.position.set(s.x, 0.06, s.z);
    add(base, false);
  }

  // porta de saída (na parede da frente)
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.2, 0.08), darkWood);
  door.position.set(0, 1.1, ROOM_D / 2 - 0.12);
  add(door, false);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), metalMat);
  knob.position.set(0.38, 1.05, ROOM_D / 2 - 0.17);
  add(knob, false);
  const frame1 = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.1, 0.14), trimMat);
  frame1.position.set(0, 2.25, ROOM_D / 2 - 0.12);
  add(frame1, false);
  for (const dx of [-0.6, 0.6]) {
    const fr = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.3, 0.14), trimMat);
    fr.position.set(dx, 1.15, ROOM_D / 2 - 0.12);
    add(fr, false);
  }

  // ---------- iluminação interna ----------
  const lampDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.4, 0.1, 16),
    new THREE.MeshStandardMaterial({ color: 0xfff2cf, emissive: 0xffd79a, emissiveIntensity: 1.6, roughness: 0.4 })
  );
  lampDisc.position.set(0, ROOM_H - 0.07, 0);
  add(lampDisc, false);

  const ceilLight = new THREE.PointLight(0xffd9a6, 22, 16, 2);
  ceilLight.position.set(0, ROOM_H - 0.4, 0);
  group.add(ceilLight);

  const floorLampLight = new THREE.PointLight(0xffc98a, 7, 8, 2);
  floorLampLight.position.set(3.4, 1.3, 2.6);
  group.add(floorLampLight);

  const fill = new THREE.PointLight(0xbfd4ff, 4, 12, 2);
  fill.position.set(-3.2, 2.2, -2.6);
  group.add(fill);

  // ---------- móveis ----------
  // cama
  const bedBase = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.34, 2.05), darkWood);
  bedBase.position.set(-3.0, 0.17, -1.9);
  add(bedBase);
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.2, 1.95), bedMat);
  mattress.position.set(-3.0, 0.42, -1.9);
  add(mattress);
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.07, 1.15), new THREE.MeshStandardMaterial({ color: 0x8a5fa0, roughness: 1 }));
  blanket.position.set(-3.0, 0.53, -1.45);
  add(blanket);
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.14, 0.34), whiteMat);
  pillow.position.set(-3.0, 0.55, -2.55);
  add(pillow);
  const headboard = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.9, 0.1), darkWood);
  headboard.position.set(-3.0, 0.75, -2.9);
  add(headboard);
  localColliders.push({ cx: -3.0, cz: -1.9, w: 1.7, d: 2.1, minY: 0, maxY: 0.6 });

  // mesa de cabeceira + abajur
  const nightstand = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.5), woodMat);
  nightstand.position.set(-1.75, 0.27, -2.7);
  add(nightstand);
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.28, 8), metalMat);
  lampBase.position.set(-1.75, 0.68, -2.7);
  add(lampBase);
  const lampShade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.2, 0.2, 12, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xfff0cf, emissive: 0xffcf8a, emissiveIntensity: 0.9, roughness: 0.6 })
  );
  lampShade.position.set(-1.75, 0.86, -2.7);
  add(lampShade, false);

  // sofá
  const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.42, 0.95), sofaMat);
  sofaBase.position.set(2.5, 0.21, 1.9);
  add(sofaBase);
  const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.6, 0.24), sofaMat);
  sofaBack.position.set(2.5, 0.62, 2.28);
  add(sofaBack);
  for (const dx of [-1.14, 1.14]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.55, 0.95), sofaMat);
    arm.position.set(2.5 + dx, 0.45, 1.9);
    add(arm);
  }
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.55), new THREE.MeshStandardMaterial({ color: 0xd8c8a8, roughness: 1 }));
  cushion.position.set(1.9, 0.5, 1.85);
  cushion.rotation.y = 0.3;
  add(cushion);
  localColliders.push({ cx: 2.5, cz: 1.9, w: 2.5, d: 1.1, minY: 0, maxY: 0.55 });

  // TV + rack
  const rack = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.45, 0.42), darkWood);
  rack.position.set(2.5, 0.23, -3.5);
  add(rack);
  const tv = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.75, 0.08), screenMat);
  tv.position.set(2.5, 1.0, -3.55);
  add(tv, false);
  localColliders.push({ cx: 2.5, cz: -3.5, w: 1.7, d: 0.5, minY: 0, maxY: 0.5 });

  // tapete + mesa de centro
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.3), rugMat);
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(1.4, 0.012, 0.2);
  add(rug, false);
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.09, 0.72), woodMat);
  tableTop.position.set(1.4, 0.4, 0.2);
  add(tableTop);
  for (const [dx, dz] of [[-0.55, -0.26], [0.55, -0.26], [-0.55, 0.26], [0.55, 0.26]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.4, 8), darkWood);
    leg.position.set(1.4 + dx, 0.2, 0.2 + dz);
    add(leg);
  }
  localColliders.push({ cx: 1.4, cz: 0.2, w: 1.45, d: 0.82, minY: 0, maxY: 0.45 });

  // cozinha (bancada + pia + fogão)
  const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.86, 0.62), trimMat);
  counter.position.set(-2.0, 0.43, -3.55);
  add(counter);
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(3.24, 0.07, 0.66), new THREE.MeshStandardMaterial({ color: 0x3a3f42, roughness: 0.25, metalness: 0.5 }));
  counterTop.position.set(-2.0, 0.88, -3.55);
  add(counterTop);
  const sink = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.42), metalMat);
  sink.position.set(-3.05, 0.92, -3.55);
  add(sink, false);
  const stove = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.04, 0.5), new THREE.MeshStandardMaterial({ color: 0x14181a, roughness: 0.3, metalness: 0.4 }));
  stove.position.set(-1.15, 0.94, -3.55);
  add(stove, false);
  localColliders.push({ cx: -2.0, cz: -3.55, w: 3.3, d: 0.7, minY: 0, maxY: 0.95 });

  // geladeira
  const fridge = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.8, 0.68), new THREE.MeshStandardMaterial({ color: 0xe4e6e4, roughness: 0.35, metalness: 0.25 }));
  fridge.position.set(3.75, 0.9, -3.4);
  add(fridge);
  const fridgeHandle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.05), metalMat);
  fridgeHandle.position.set(3.68, 1.15, -3.05);
  add(fridgeHandle, false);
  localColliders.push({ cx: 3.75, cz: -3.4, w: 0.8, d: 0.78, minY: 0, maxY: 1.8 });

  // prateleira perto da porta (apoio dos itens)
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.42), woodMat);
  shelf.position.set(3.5, 1.28, 3.55);
  add(shelf);
  for (const dx of [-0.5, 0.5]) {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.4, 0.34), darkWood);
    bracket.position.set(3.5 + dx, 1.08, 3.62);
    add(bracket);
  }

  // planta no canto
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.42, 12), new THREE.MeshStandardMaterial({ color: 0xa9603f, roughness: 0.85 }));
  pot.position.set(-3.95, 0.21, 3.4);
  add(pot);
  for (let i = 0; i < 4; i++) {
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), plantMat);
    leaf.position.set(-3.95 + rand(-0.18, 0.18), 0.55 + i * 0.14, 3.4 + rand(-0.15, 0.15));
    leaf.scale.set(1, 0.85, 1);
    add(leaf);
  }

  // quadro na parede do fundo
  const artFrame = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.85, 0.06), darkWood);
  artFrame.position.set(0.3, 1.9, -3.86);
  add(artFrame, false);
  const artCanvas = new THREE.Mesh(
    new THREE.PlaneGeometry(0.98, 0.68),
    new THREE.MeshStandardMaterial({ color: 0x3f7a6a, roughness: 0.9 })
  );
  artCanvas.position.set(0.3, 1.9, -3.82);
  add(artCanvas, false);

  // ---------- itens para pegar ----------
  function makeMoney() {
    const g = new THREE.Group();
    const billMat = new THREE.MeshStandardMaterial({ color: 0x2f8a5c, roughness: 0.6, emissive: 0x14502f, emissiveIntensity: 0.5 });
    for (let i = 0; i < 4; i++) {
      const bill = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.015, 0.12), billMat);
      bill.position.set(rand(-0.02, 0.02), i * 0.017, rand(-0.02, 0.02));
      bill.rotation.y = rand(-0.25, 0.25);
      g.add(bill);
    }
    return g;
  }
  function makeSnack() {
    const g = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.3, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xff8a2b, roughness: 0.7, emissive: 0x5a2a00, emissiveIntensity: 0.4 })
    );
    g.add(box);
    return g;
  }
  function makeWater() {
    const g = new THREE.Group();
    const bottle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.06, 0.32, 10),
      new THREE.MeshStandardMaterial({ color: 0x8fd4ef, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.85, emissive: 0x0d3d4d, emissiveIntensity: 0.4 })
    );
    g.add(bottle);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 8), whiteMat);
    cap.position.y = 0.18;
    g.add(cap);
    return g;
  }

  const lootDefs = [
    { id: 'money', type: 'money', local: [1.4, 0.5, 0.2], mesh: makeMoney },
    { id: 'snack', type: 'hunger', local: [-1.15, 0.99, -3.55], mesh: makeSnack },
    { id: 'water', type: 'thirst', local: [3.5, 1.36, 3.55], mesh: makeWater },
  ];
  const loot = [];
  for (const def of lootDefs) {
    const mesh = def.mesh();
    mesh.position.set(def.local[0], def.local[1], def.local[2]);
    mesh.visible = false;
    mesh.traverse((m) => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = false; } });
    group.add(mesh);
    loot.push({ ...def, mesh, collected: false });
  }

  const state = {
    group,
    blockers,
    colliders: [],
    interactables,
    loot,
    floorY: INTERIOR_Y + 0.07,
    active: false,
    houseId: null,
    spawn: { x: 0, y: INTERIOR_Y + 0.07, z: 2.0, facing: Math.PI },
  };

  function addWorldInteractable(kind, label, localX, localZ, radius, extra = {}) {
    const wx = group.position.x + localX;
    const wz = group.position.z + localZ;
    interactables.push({ kind, label, x: wx, z: wz, radius, ...extra });
  }

  state.open = (houseId, houseX, houseZ, gameState) => {
    state.active = true;
    state.houseId = houseId;
    group.visible = true;
    group.position.set(houseX, INTERIOR_Y, houseZ);

    const seed = hashStr(houseId);
    wallMat.color.set(pick(WALL_COLORS));
    sofaMat.color.set(SOFA_COLORS[seed % SOFA_COLORS.length]);
    bedMat.color.set(BED_COLORS[(seed >> 3) % BED_COLORS.length]);
    rugMat.color.set(RUG_COLORS[(seed >> 5) % RUG_COLORS.length]);
    floorMesh.material = (seed & 1) ? floorWoodMat : floorTileMat;

    // colisores em coordenadas do mundo
    state.colliders.length = 0;
    for (const c of localColliders) {
      state.colliders.push(makeAABB(
        group.position.x + c.cx,
        group.position.z + c.cz,
        c.w, c.d,
        INTERIOR_Y + c.minY,
        INTERIOR_Y + c.maxY
      ));
    }

    interactables.length = 0;
    addWorldInteractable('houseExit', 'Sair da casa', 0, ROOM_D / 2 - 0.55, 1.3);

    // cada casa rende itens uma vez por dia do jogo
    const day = gameState.day;
    const lootedToday = gameState.loot && gameState.loot[houseId] === day;
    if (!lootedToday) {
      if (!gameState.loot) gameState.loot = {};
      gameState.loot[houseId] = day;
      for (const item of loot) {
        item.collected = false;
        item.mesh.visible = true;
        const amount = item.type === 'money' ? Math.round(rand(12, 42)) : (item.type === 'hunger' ? 18 : 22);
        const label = item.type === 'money'
          ? `Pegar dinheiro (R$ ${amount})`
          : item.type === 'hunger'
            ? 'Pegar lanche'
            : 'Pegar água';
        item.amount = amount;
        addWorldInteractable('loot', label, item.local[0], item.local[2], 1.25, { lootItem: item });
      }
    } else {
      for (const item of loot) {
        item.collected = true;
        item.mesh.visible = false;
      }
    }

    state.spawn.x = group.position.x;
    state.spawn.z = group.position.z + 1.8;
  };

  state.close = () => {
    state.active = false;
    state.houseId = null;
    group.visible = false;
    interactables.length = 0;
  };

  state.collect = (item) => {
    item.collected = true;
    item.mesh.visible = false;
    const idx = interactables.findIndex((it) => it.lootItem === item);
    if (idx >= 0) interactables.splice(idx, 1);
  };

  return state;
}
