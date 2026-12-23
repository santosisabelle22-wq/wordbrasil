import * as THREE from 'three';
import { CONFIG, blockCenter, BLOCK_TYPES } from '../config.js';
import { makeAABB, rand, randInt, pick } from '../utils.js';
import {
  facadePair, asphaltMaps, sidewalkMaps, grassMaps, sandMaps,
  concreteMaps, woodMaps, tileMaps, awningTexture, signTexture,
  flagTexture, posterTexture, waterTexture, foamTexture, surfaceBumpTexture,
} from './textures.js';
import { makeCar } from '../entities/traffic.js';
import { BUS_STOPS, CABLE_STATIONS } from '../systems/transit.js';

const PALETTE = ['#d9c7ad', '#cdbaa2', '#e2d3bd', '#bda88f', '#d6c2a8', '#c8b49b', '#e6dac6', '#c3ae95'];
const HOUSE_COLORS = ['#efdcb9', '#e6c8a8', '#d9c8a4', '#e8d2c0', '#cbd6bb', '#e4cfae', '#dcc3a9'];

export function buildCity(scene) {
  const city = {
    colliders: [],
    blockers: [],
    interactables: [],
    mapBlocks: [],
    mapRoads: [],
    npcRoutes: [],
    npcIdle: [],
    trafficRoutes: [],
    windowMats: [],
    lampMat: null,
    lampLights: [],
    roadMats: [],
    sidewalkMat: null,
    curbMat: null,
    puddleMat: null,
    puddles: null,
    waterBump: null,
    waterMesh: null,
    mansion: null,
    parkedCars: [],
    spawn: new THREE.Vector3(0, 0.07, 12.2),
    spawnYaw: Math.PI,
    bikeSpawn: { x: 3.4, z: 16.9, rot: 1.35 },
    carSpawn: { x: 18, z: 27.1, rot: Math.PI / 2 },
    apartment: { minX: -6, maxX: 6, minZ: 6, maxZ: 14, doorX: 0, doorZ: 14 },
    bounds: { minX: -178, maxX: 345, minZ: -230, maxZ: 178 },
  };

  // ---------- materiais compartilhados ----------
  // Cada superfície recebe seu próprio mapa de cor + normal map, para que o
  // relevo (asfalto, juntas, veios, folhas) fique coerente com o desenho.
  const asphalt = asphaltMaps();
  const sidewalk = sidewalkMaps();
  const grass = grassMaps();
  const sand = sandMaps();
  const concrete = concreteMaps('#a7a196');
  const wood = woodMaps();
  const tile = tileMaps();
  const texBump = surfaceBumpTexture();

  const nScale = (v) => new THREE.Vector2(v, v);

  const matSidewalk = new THREE.MeshStandardMaterial({
    map: clone(sidewalk.map, 14, 14),
    normalMap: clone(sidewalk.normalMap, 14, 14), normalScale: nScale(0.8),
    roughness: 0.95,
  });
  const matLot = new THREE.MeshStandardMaterial({
    map: clone(grass.map, 10, 10),
    normalMap: clone(grass.normalMap, 10, 10), normalScale: nScale(0.55),
    roughness: 1,
  });
  // piso base bem grande: usa repetição alta para não ficar borrado
  const matGround = new THREE.MeshStandardMaterial({
    map: clone(grass.map, 70, 70),
    normalMap: clone(grass.normalMap, 70, 70), normalScale: nScale(0.55),
    roughness: 1,
  });
  const matConcrete = new THREE.MeshStandardMaterial({
    map: clone(concrete.map, 3, 3),
    normalMap: clone(concrete.normalMap, 3, 3), normalScale: nScale(0.7),
    roughness: 0.92,
  });
  const matWood = new THREE.MeshStandardMaterial({
    map: clone(wood.map, 3, 3),
    normalMap: clone(wood.normalMap, 3, 3), normalScale: nScale(0.65),
    roughness: 0.7,
  });
  const matTile = new THREE.MeshStandardMaterial({
    map: clone(tile.map, 5, 5),
    normalMap: clone(tile.normalMap, 5, 5), normalScale: nScale(0.5),
    roughness: 0.55,
  });
  const matGlass = new THREE.MeshStandardMaterial({
    color: 0x24444f, roughness: 0.12, metalness: 0.55,
    emissive: 0x0b1a20, emissiveIntensity: 0.4,
  });
  const matDarkMetal = new THREE.MeshStandardMaterial({ color: 0x2c3134, roughness: 0.5, metalness: 0.6 });
  const matWhite = new THREE.MeshStandardMaterial({ color: 0xf2eee6, roughness: 0.6 });
  const matSkin = new THREE.MeshStandardMaterial({ color: 0xb07d55, roughness: 0.8 });
  const matCurb = new THREE.MeshStandardMaterial({
    map: clone(concrete.map, 10, 1), color: 0xd9d4c8,
    normalMap: clone(concrete.normalMap, 10, 1), normalScale: nScale(0.7),
    roughness: 0.9,
  });
  const matAC = new THREE.MeshStandardMaterial({ color: 0xdedbd2, roughness: 0.5, metalness: 0.2 });
  const matACGrille = new THREE.MeshStandardMaterial({ color: 0x43494b, roughness: 0.65, metalness: 0.35 });
  city.sidewalkMat = matSidewalk;
  city.curbMat = matCurb;

  function clone(tex, rx, ry) {
    const t = tex.clone();
    t.needsUpdate = true;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
    return t;
  }

  function ground(w, d, x, z, mat, y = 0.02) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }

  function box(w, h, d, x, y, z, mat, opts = {}) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    if (opts.ry) mesh.rotation.y = opts.ry;
    mesh.castShadow = opts.castShadow !== false;
    mesh.receiveShadow = opts.receiveShadow !== false;
    scene.add(mesh);
    if (opts.collide) addCollider(x, z, w, d, y - h / 2, y + h / 2);
    return mesh;
  }

  function addCollider(cx, cz, w, d, minY, maxY) {
    city.colliders.push(makeAABB(cx, cz, w, d, minY, maxY));
  }

  function addInteractable(kind, label, x, z, radius = 2.4, extra = {}) {
    city.interactables.push({ kind, label, x, z, radius, ...extra });
  }

  // ---------- decoração comprada e posicionada pelo jogador ----------
  let decorRoot = null;
  city.placedDecor = [];
  city.addPlacedDecor = (kind, x, z, ry = 0) => {
    if (!decorRoot) {
      decorRoot = new THREE.Group();
      decorRoot.name = 'placed-decor';
      scene.add(decorRoot);
    }
    const g = new THREE.Group();
    g.position.set(x, 0.07, z);
    g.rotation.y = ry;

    if (kind === 'planta') {
      const potMat = new THREE.MeshStandardMaterial({ color: 0xa9603f, roughness: 0.85 });
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f7a3a, roughness: 0.95 });
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.36, 12), potMat);
      pot.position.y = 0.18;
      g.add(pot);
      for (let i = 0; i < 5; i++) {
        const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 1), leafMat);
        leaf.position.set(Math.cos(i * 1.3) * 0.08, 0.55 + i * 0.1, Math.sin(i * 1.3) * 0.08);
        leaf.scale.set(1, 0.8, 1);
        g.add(leaf);
      }
    } else if (kind === 'luminaria') {
      const metal = new THREE.MeshStandardMaterial({ color: 0x2c3134, roughness: 0.45, metalness: 0.6 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.06, 14), metal);
      base.position.y = 0.03;
      g.add(base);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.55, 8), metal);
      pole.position.y = 0.8;
      g.add(pole);
      const shade = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.28, 0.3, 14, 1, true),
        new THREE.MeshStandardMaterial({ color: 0xfff0cf, emissive: 0xffcf8a, emissiveIntensity: 1.1, roughness: 0.6, side: THREE.DoubleSide })
      );
      shade.position.y = 1.62;
      g.add(shade);
    } else if (kind === 'quadro') {
      const wood = new THREE.MeshStandardMaterial({ color: 0x8b5c38, roughness: 0.7 });
      const canvas = new THREE.Mesh(
        new THREE.PlaneGeometry(0.62, 0.46),
        new THREE.MeshBasicMaterial({ color: 0x3f7a6a, side: THREE.DoubleSide })
      );
      canvas.position.set(0, 1.08, 0.02);
      g.add(canvas);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.54, 0.05), wood);
      frame.position.set(0, 1.08, 0);
      g.add(frame);
      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.4, 0.05), wood);
        leg.position.set(side * 0.24, 0.7, side * 0.12);
        leg.rotation.x = side * 0.16;
        g.add(leg);
      }
    } else {
      const clay = new THREE.MeshStandardMaterial({ color: 0xb86a45, roughness: 0.85 });
      const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.48, 14), clay);
      vase.position.y = 0.24;
      g.add(vase);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.12, 12), clay);
      neck.position.y = 0.52;
      g.add(neck);
    }

    g.traverse((m) => {
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
    decorRoot.add(g);
    city.placedDecor.push(g);
    return g;
  };
  city.clearPlacedDecor = () => {
    if (!decorRoot) return;
    for (const g of city.placedDecor) {
      decorRoot.remove(g);
      g.traverse((m) => {
        if (m.isMesh && m.geometry) m.geometry.dispose();
      });
    }
    city.placedDecor.length = 0;
  };


  // ---------- fachadas em cache ----------
  const facadeCache = new Map();
  function getFacade(color, cols, rows, balcony, lit) {
    const key = `${color}|${cols}|${rows}|${balcony ? 1 : 0}|${lit}`;
    if (facadeCache.has(key)) return facadeCache.get(key);
    const pair = facadePair({ base: color, cols, rows, balcony, litChance: lit });
    const mkZ = new THREE.MeshStandardMaterial({
      map: pair.map, emissiveMap: pair.emissive, emissive: new THREE.Color(0xffc98a),
      emissiveIntensity: 0, roughness: 0.86,
    });
    const pairSide = facadePair({ base: color, cols: cols, rows, balcony, litChance: lit });
    const mkX = new THREE.MeshStandardMaterial({
      map: pairSide.map, emissiveMap: pairSide.emissive, emissive: new THREE.Color(0xffc98a),
      emissiveIntensity: 0, roughness: 0.86,
    });
    const entry = { mkX, mkZ };
    facadeCache.set(key, entry);
    city.windowMats.push(mkX, mkZ);
    return entry;
  }

  const roofMatCache = new Map();
  function getRoof(color) {
    if (roofMatCache.has(color)) return roofMatCache.get(color);
    const mat = new THREE.MeshStandardMaterial({
      map: clone(concrete.map, 2, 2), normalMap: clone(concrete.normalMap, 2, 2),
      normalScale: nScale(0.6), color, roughness: 0.95,
    });
    roofMatCache.set(color, mat);
    return mat;
  }

  // ---------- detalhes de fachada ----------
  function addACUnit(x, y, z, ry = 0, scale = 1) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.62 * scale, 0.44 * scale, 0.34 * scale), matAC);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    const grille = new THREE.Mesh(new THREE.PlaneGeometry(0.48 * scale, 0.3 * scale), matACGrille);
    grille.position.z = 0.176 * scale;
    g.add(grille);
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.72 * scale, 0.05, 0.42 * scale), matDarkMetal);
    bracket.position.y = -0.26 * scale;
    bracket.castShadow = true;
    g.add(bracket);
    g.position.set(x, y, z);
    g.rotation.y = ry;
    scene.add(g);
  }

  const roofTankMat = new THREE.MeshStandardMaterial({ color: 0xbfc6c7, roughness: 0.55, metalness: 0.25 });
  function addRoofTank(x, y, z, s = 1) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.6 * s, 0.14, 1.6 * s), matCurb);
    base.position.set(x, y + 0.07, z);
    scene.add(base);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.72 * s, 0.72 * s, 1.5 * s, 12), roofTankMat);
    tank.position.set(x, y + 0.9 * s, z);
    tank.castShadow = true;
    scene.add(tank);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.76 * s, 0.76 * s, 0.1, 12), matDarkMetal);
    lid.position.set(x, y + 1.68 * s, z);
    scene.add(lid);
  }

  // ---------- prédio genérico ----------
  function building(x, z, w, d, h, color, opts = {}) {
    const rows = Math.max(1, Math.round(h / 2.9));
    const colsZ = Math.max(2, Math.round(w / 3.4));
    const colsX = Math.max(2, Math.round(d / 3.4));
    const lit = opts.lit ?? (0.32 + rand() * 0.25);
    const baseY = opts.baseY ?? 0.05;
    const facZ = getFacade(color, colsZ, rows, opts.balcony ?? h > 8, lit);
    const facX = getFacade(color, colsX, rows, opts.balcony ?? h > 8, lit);
    const roof = getRoof(opts.roof ?? '#5b544a');
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      [facX.mkX, facX.mkX, roof, roof, facZ.mkZ, facZ.mkZ]
    );
    mesh.position.set(x, baseY + h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    city.blockers.push(mesh);
    addCollider(x, z, w, d, baseY, baseY + h);

    // platibanda
    if (opts.parapet !== false) {
      const t = 0.22;
      const pm = getRoof(opts.parapetColor ?? opts.roof ?? '#6b6358');
      for (const [dx, dz, ww, dd] of [[0, -d / 2, w, t], [0, d / 2, w, t], [-w / 2, 0, t, d], [w / 2, 0, t, d]]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(ww, 0.7, dd), pm);
        b.position.set(x + dx, baseY + h + 0.4, z + dz);
        b.castShadow = true;
        b.receiveShadow = true;
        scene.add(b);
      }
    }

    // ar-condicionado nas fachadas
    if (opts.ac !== false) {
      const units = h > 6 ? randInt(1, 3) : 1;
      const floorH = h / rows;
      for (let i = 0; i < units; i++) {
        const floor = randInt(0, Math.max(0, rows - 1));
        addACUnit(
          x + rand(-w / 2 + 1, w / 2 - 1),
          baseY + floor * floorH + floorH * 0.55,
          z + d / 2 + 0.02,
          0,
          clampScale(w / 14)
        );
      }
    }
    // caixa d'água na laje
    if (h > 7 && rand() < 0.6) {
      addRoofTank(
        x + rand(-w * 0.24, w * 0.24),
        baseY + h + 0.72,
        z + rand(-d * 0.24, d * 0.24),
        rand(0.9, 1.25)
      );
    }
    return mesh;
  }

  function clampScale(v) {
    return Math.max(0.75, Math.min(1.15, v));
  }

  function house(x, z, w, d, h, color, opts = {}) {
    const rows = Math.max(1, Math.round(h / 2.6));
    const fac = getFacade(color, Math.max(2, Math.round(w / 2.8)), rows, false, 0.4);
    const facSide = getFacade(color, Math.max(2, Math.round(d / 2.8)), rows, false, 0.4);
    const roof = getRoof(opts.roof ?? '#7d4a36');
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      [facSide.mkX, facSide.mkX, roof, roof, fac.mkZ, fac.mkZ]
    );
    mesh.position.set(x, h / 2 + 0.05, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    city.blockers.push(mesh);
    addCollider(x, z, w, d, 0, h);

    // laje + caixa d'água
    box(w + 0.3, 0.3, d + 0.3, x, h + 0.2, z, roof);
    const tankX = x + rand(-w * 0.28, w * 0.28);
    const tankZ = z + rand(-d * 0.28, d * 0.28);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.25, 10), new THREE.MeshStandardMaterial({ color: 0xb9c2c4, roughness: 0.7 }));
    tank.position.set(tankX, h + 1.0, tankZ);
    tank.castShadow = true;
    scene.add(tank);

    // ar-condicionado
    if (h > 3 && rand() < 0.65) {
      addACUnit(x - w * 0.3, 2.6, z + d / 2 + 0.02, 0, 0.92);
    }

    // porta na frente (+z)
    const doorMat = new THREE.MeshStandardMaterial({ color: pick(['#6b4a2f', '#3f5c4c', '#7a3b32', '#4a4f63']), roughness: 0.75 });
    box(1.05, 2.15, 0.12, x + w * 0.22, 1.12, z + d / 2 + 0.06, doorMat, { castShadow: false });

    // casas de moradores ficam fechadas: apenas o apartamento do jogador é acessível
    // (o apartamento do jogador tem interior próprio, construído em buildApartment)

    // varanda / toldo
    if (opts.porch !== false) {
      box(3.0, 0.14, 1.4, x + w * 0.22, 2.6, z + d / 2 + 0.7, matWhite);
      box(0.12, 2.6, 0.12, x + w * 0.22 - 1.35, 1.3, z + d / 2 + 1.25, matWhite);
      box(0.12, 2.6, 0.12, x + w * 0.22 + 1.35, 1.3, z + d / 2 + 1.25, matWhite);
    }
    return mesh;
  }

  // ---------- árvores, postes, mobiliário urbano ----------
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.95 });
  const leafMats = [
    new THREE.MeshStandardMaterial({ color: 0x3e7a35, roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ color: 0x4c8f3f, roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ color: 0x356b2e, roughness: 0.9 }),
  ];
  const leafGeo = new THREE.IcosahedronGeometry(1, 1);

  function tree(x, z, scale = 1, collide = true) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * scale, 0.24 * scale, 2.4 * scale, 7), trunkMat);
    trunk.position.set(x, 1.2 * scale, z);
    trunk.castShadow = true;
    scene.add(trunk);
    for (let i = 0; i < 3; i++) {
      const leaf = new THREE.Mesh(leafGeo, pick(leafMats));
      const s = (1.1 - i * 0.18) * scale;
      leaf.scale.set(s, s * 0.9, s);
      leaf.position.set(x + rand(-0.5, 0.5) * scale, (2.4 + i * 0.7) * scale, z + rand(-0.5, 0.5) * scale);
      leaf.castShadow = true;
      scene.add(leaf);
    }
    if (collide) addCollider(x, z, 0.5 * scale, 0.5 * scale, 0, 2.5 * scale);
  }

  function palm(x, z, scale = 1) {
    const g = new THREE.Group();
    let px = 0;
    let pz = 0;
    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.5, 7), trunkMat);
      seg.position.set(px, 0.7 + i * 1.35, pz);
      px += 0.22;
      pz += 0.05;
      seg.rotation.z = -0.16;
      seg.castShadow = true;
      g.add(seg);
    }
    const crown = new THREE.Group();
    for (let i = 0; i < 7; i++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.32, 2.6, 4, 1, true), leafMats[i % 3]);
      leaf.rotation.z = Math.PI / 2.4;
      leaf.rotation.y = (i / 7) * Math.PI * 2;
      leaf.position.set(px + Math.cos((i / 7) * Math.PI * 2) * 0.85, 5.6, pz + Math.sin((i / 7) * Math.PI * 2) * 0.85);
      leaf.scale.set(1, 1.4, 0.35);
      leaf.castShadow = true;
      crown.add(leaf);
    }
    crown.position.set(px, 0, pz);
    g.add(crown);
    g.position.set(x, 0, z);
    g.scale.setScalar(scale);
    scene.add(g);
    addCollider(x, z, 0.6, 0.6, 0, 3);
  }

  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfff2c4, emissive: 0xffcf7a, emissiveIntensity: 0, roughness: 0.4,
  });
  city.lampMat = lampMat;

  function streetlight(x, z, ry = 0) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 5.6, 8), matDarkMetal);
    pole.position.set(x, 2.8, z);
    pole.castShadow = true;
    scene.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.7), matDarkMetal);
    arm.position.set(x, 5.5, z + 0.8);
    arm.rotation.y = ry;
    scene.add(arm);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 0.3), lampMat);
    head.position.set(x, 5.42, z + 1.6);
    scene.add(head);
    addCollider(x, z, 0.28, 0.28, 0, 5.6);
  }

  function bench(x, z, ry = 0) {
    const g = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({
      map: clone(wood.map, 1, 1), normalMap: clone(wood.normalMap, 1, 1),
      normalScale: nScale(0.5), roughness: 0.8,
    });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.1, 0.5), woodMat);
    seat.position.y = 0.48;
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.45, 0.08), woodMat);
    back.position.set(0, 0.78, -0.24);
    g.add(seat, back);
    for (const dx of [-0.8, 0.8]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.48, 0.42), matDarkMetal);
      leg.position.set(dx, 0.24, 0);
      g.add(leg);
    }
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    scene.add(g);
    addCollider(x, z, 2.0, 0.6, 0, 0.9);
  }

  function trashCan(x, z) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.9, 10), new THREE.MeshStandardMaterial({ color: 0x2f6b4a, roughness: 0.7 }));
    m.position.set(x, 0.45, z);
    m.castShadow = true;
    scene.add(m);
    addCollider(x, z, 0.7, 0.7, 0, 0.9);
  }

  function hydrant(x, z) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.8, 8), new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.6 }));
    m.position.set(x, 0.4, z);
    m.castShadow = true;
    scene.add(m);
    addCollider(x, z, 0.4, 0.4, 0, 0.8);
  }

  function busStop(stop) {
    const { x, z } = stop;
    const g = new THREE.Group();
    for (const dx of [-1.8, 1.8]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.6, 0.1), matDarkMetal);
      post.position.set(dx, 1.3, 0);
      g.add(post);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.12, 1.8), new THREE.MeshStandardMaterial({ color: 0x1d7a57, roughness: 0.6 }));
    roof.position.set(0, 2.62, 0);
    g.add(roof);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.5), matGlass);
    panel.position.set(0, 1.5, -0.75);
    g.add(panel);
    const bench2 = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.1, 0.42), matDarkMetal);
    bench2.position.set(0, 0.5, -0.5);
    g.add(bench2);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), new THREE.MeshBasicMaterial({ map: signTexture('ÔNIBUS', { bg: '#0f4735', fg: '#ffd166' }) }));
    sign.position.set(0, 2.9, 0);
    g.add(sign);
    g.position.set(x, 0, z);
    g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    scene.add(g);
    addCollider(x - 1.8, z, 0.3, 0.3, 0, 2.6);
    addCollider(x + 1.8, z, 0.3, 0.3, 0, 2.6);

    // ponto funcional: abre o painel de destinos da linha circular
    addInteractable('bus', `Ponto de ônibus · ${stop.name}`, x, z + 1.4, 3.0, { stopId: stop.id });
    city.mapBlocks.push({ x, z, type: 'bus-icon' });
  }

  function cableStation(stop, baseY = 0) {
    const { x, z } = stop;
    const g = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: 0x5a646a, roughness: 0.45, metalness: 0.6 });
    const accent = new THREE.MeshStandardMaterial({ color: 0xc44b3d, roughness: 0.6 });

    for (const dx of [-1.6, 1.6]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.2, 0.14), metal);
      post.position.set(dx, 1.6, 0);
      g.add(post);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.16, 2.2), accent);
    roof.position.set(0, 3.2, 0);
    g.add(roof);
    const base = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.18, 2.4), new THREE.MeshStandardMaterial({ color: 0xbdb6a8, roughness: 0.85 }));
    base.position.set(0, 0.09, 0);
    g.add(base);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.6), matGlass);
    panel.position.set(0, 1.6, -0.9);
    g.add(panel);
    // cabine decorativa parada na estação
    const cabin = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 1.1), new THREE.MeshStandardMaterial({ color: 0xf0f3f5, roughness: 0.35, metalness: 0.15 }));
    body.position.y = 2.0;
    cabin.add(body);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.7, 1.15), new THREE.MeshStandardMaterial({ color: 0x8fc7df, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.7 }));
    glass.position.y = 2.05;
    cabin.add(glass);
    const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.8, 6), metal);
    hook.position.y = 2.9;
    cabin.add(hook);
    g.add(cabin);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 0.6),
      new THREE.MeshBasicMaterial({ map: signTexture('BONDINHO', { bg: '#8a2e25', fg: '#fff3d6' }), toneMapped: false })
    );
    sign.position.set(0, 3.55, 0);
    g.add(sign);

    g.position.set(x, baseY, z);
    g.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    scene.add(g);

    addCollider(x - 1.6, z, 0.25, 0.25, baseY, baseY + 3.2);
    addCollider(x + 1.6, z, 0.25, 0.25, baseY, baseY + 3.2);

    addInteractable('cable', `Bondinho · ${stop.name}`, x, z + 1.6, 3.2, { stationId: stop.id });
    city.mapBlocks.push({ x, z, type: 'cable-icon' });
  }

  function streetSign(x, z, text, ry = 0) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.8, 6), matDarkMetal);
    pole.position.set(x, 1.4, z);
    scene.add(pole);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.42), new THREE.MeshBasicMaterial({ map: signTexture(text, { bg: '#12603f', fg: '#ffffff' }), side: THREE.DoubleSide }));
    sign.position.set(x, 2.55, z);
    sign.rotation.y = ry;
    scene.add(sign);
    addCollider(x, z, 0.2, 0.2, 0, 2.8);
  }

  // =========================================================
  // CHÃO / RUAS / CALÇADAS
  // =========================================================
  // Chão da terra firme vai até a beira da praia; o mar tem um leito próprio
  // mais baixo para permitir nadar (o personagem afunda visualmente na água).
  ground(555, 700, -72.5, 0, matGround, 0);
  // leito do mar (embaixo da água)
  ground(340, 500, 375, 0, new THREE.MeshStandardMaterial({
    map: clone(sand.map, 18, 40),
    normalMap: clone(sand.normalMap, 18, 40), normalScale: nScale(0.4),
    color: 0x7a8a72, roughness: 1,
  }), -3.5);

  const roadLines = [];
  for (let k = 0; k <= CONFIG.city.blocks; k++) {
    roadLines.push(-CONFIG.city.edge + 12 + k * CONFIG.city.pitch);
  }

  // ruas
  const roadMatH = new THREE.MeshStandardMaterial({
    map: clone(asphalt.map, 40, 1.8),
    normalMap: clone(asphalt.normalMap, 40, 1.8), normalScale: nScale(0.9),
    roughness: 0.96, metalness: 0.04, envMapIntensity: 0.4,
  });
  const roadMatV = new THREE.MeshStandardMaterial({
    map: clone(asphalt.map, 1.8, 40),
    normalMap: clone(asphalt.normalMap, 1.8, 40), normalScale: nScale(0.9),
    roughness: 0.96, metalness: 0.04, envMapIntensity: 0.4,
  });
  city.roadMats.push(roadMatH, roadMatV);
  for (const line of roadLines) {
    ground(360, 10, 0, line, roadMatH, 0.02);
    ground(10, 360, line, 0, roadMatV, 0.025);
    city.mapRoads.push({ x1: -180, z1: line, x2: 180, z2: line });
    city.mapRoads.push({ x1: line, z1: -180, x2: line, z2: 180 });
  }

  // poças d'água (ficam visíveis durante a chuva)
  const puddleGeo = new THREE.CircleGeometry(1, 20);
  puddleGeo.rotateX(-Math.PI / 2);
  const puddleBump = clone(texBump, 3, 3);
  const puddleMat = new THREE.MeshStandardMaterial({
    color: 0x0a1013, roughness: 0.035, metalness: 0.35,
    bumpMap: puddleBump, bumpScale: 0.05,
    transparent: true, opacity: 0, depthWrite: false, envMapIntensity: 1.8,
  });
  city.puddleMat = puddleMat;
  city.puddleBump = puddleBump;
  const puddleCount = 90;
  const puddles = new THREE.InstancedMesh(puddleGeo, puddleMat, puddleCount);
  puddles.visible = false;
  puddles.renderOrder = 2;
  {
    const pM = new THREE.Matrix4();
    const pQ = new THREE.Quaternion();
    const pE = new THREE.Euler();
    for (let i = 0; i < puddleCount; i++) {
      const line = pick(roadLines);
      const alongX = rand() < 0.5;
      const px = alongX ? rand(-170, 170) : line + rand(-3.8, 3.8);
      const pz = alongX ? line + rand(-3.8, 3.8) : rand(-170, 170);
      pE.set(0, rand(0, Math.PI), 0);
      pQ.setFromEuler(pE);
      pM.compose(
        new THREE.Vector3(px, 0.046, pz),
        pQ,
        new THREE.Vector3(rand(0.6, 2.6), 1, rand(0.45, 1.6))
      );
      puddles.setMatrixAt(i, pM);
    }
    puddles.instanceMatrix.needsUpdate = true;
  }
  scene.add(puddles);
  city.puddles = puddles;

  // tampas de bueiro
  const manholeGeo = new THREE.CircleGeometry(0.42, 16);
  manholeGeo.rotateX(-Math.PI / 2);
  const manholeMat = new THREE.MeshStandardMaterial({ color: 0x2a2d2e, roughness: 0.5, metalness: 0.65 });
  const manholes = new THREE.InstancedMesh(manholeGeo, manholeMat, 30);
  {
    const hM = new THREE.Matrix4();
    for (let i = 0; i < 30; i++) {
      const line = pick(roadLines);
      const alongX = rand() < 0.5;
      const hx = alongX ? rand(-170, 170) : line + rand(-3.4, 3.4);
      const hz = alongX ? line + rand(-3.4, 3.4) : rand(-170, 170);
      hM.makeTranslation(hx, 0.043, hz);
      manholes.setMatrixAt(i, hM);
    }
    manholes.instanceMatrix.needsUpdate = true;
  }
  scene.add(manholes);

  // guias / meio-fio (instanciadas)
  const curbGeo = new THREE.BoxGeometry(37.5, 0.11, 0.32);
  const curbCount = CONFIG.city.blocks * CONFIG.city.blocks * 4;
  const curbs = new THREE.InstancedMesh(curbGeo, matCurb, curbCount);
  curbs.receiveShadow = true;
  curbs.castShadow = false;
  let curbIdx = 0;
  const cbM = new THREE.Matrix4();
  const cbQ = new THREE.Quaternion();
  const cbE = new THREE.Euler();
  const cbOne = new THREE.Vector3(1, 1, 1);
  function addCurb(cx, cz, ry) {
    cbE.set(0, ry, 0);
    cbQ.setFromEuler(cbE);
    cbM.compose(new THREE.Vector3(cx, 0.055, cz), cbQ, cbOne);
    curbs.setMatrixAt(curbIdx++, cbM);
  }

  // faixas centrais tracejadas (instanciadas)
  const dashGeo = new THREE.PlaneGeometry(0.16, 2.0);
  dashGeo.rotateX(-Math.PI / 2);
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xd8c06a, transparent: true, opacity: 0.6 });
  const dashPositions = [];
  for (const line of roadLines) {
    for (let p = -174; p <= 174; p += 6) {
      dashPositions.push({ x: p, z: line, ry: 0 });
      dashPositions.push({ x: line, z: p, ry: Math.PI / 2 });
    }
  }
  const dashes = new THREE.InstancedMesh(dashGeo, dashMat, dashPositions.length);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  dashPositions.forEach((d, idx) => {
    e.set(0, d.ry, 0);
    q.setFromEuler(e);
    m4.compose(new THREE.Vector3(d.x, 0.04, d.z), q, new THREE.Vector3(1, 1, 1));
    dashes.setMatrixAt(idx, m4);
  });
  dashes.instanceMatrix.needsUpdate = true;
  scene.add(dashes);

  // faixas de pedestre
  const stripeGeo = new THREE.PlaneGeometry(3.4, 0.62);
  stripeGeo.rotateX(-Math.PI / 2);
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xe8e4d8, roughness: 0.85, transparent: true, opacity: 0.92 });
  const crosswalkCenters = [
    { x: 0, z: 24, alongZ: true },
    { x: 24, z: 0, alongZ: false },
    { x: 0, z: -24, alongZ: true },
    { x: 0, z: 72, alongZ: true },
    { x: 48, z: 24, alongZ: false },
  ];
  for (const cw of crosswalkCenters) {
    for (let s = -4; s <= 4; s++) {
      const stripe = new THREE.Mesh(stripeGeo, stripeMat);
      if (cw.alongZ) stripe.position.set(cw.x, 0.045, cw.z + s * 1.1);
      else {
        stripe.position.set(cw.x + s * 1.1, 0.045, cw.z);
        stripe.rotation.y = Math.PI / 2;
      }
      scene.add(stripe);
    }
  }

  // ---------- calçadas e lotes ----------
  for (let i = 0; i < CONFIG.city.blocks; i++) {
    for (let j = 0; j < CONFIG.city.blocks; j++) {
      const { x, z } = blockCenter(i, j);
      const key = `${i},${j}`;
      const type = BLOCK_TYPES[key] || 'residential';
      city.mapBlocks.push({ x, z, type });

      const sw = new THREE.Mesh(new THREE.PlaneGeometry(38, 38), matSidewalk);
      sw.rotation.x = -Math.PI / 2;
      sw.position.set(x, 0.06, z);
      sw.receiveShadow = true;
      scene.add(sw);

      ground(30, 30, x, z, matLot, 0.07);
      addCurb(x, z - 18.9, 0);
      addCurb(x, z + 18.9, 0);
      addCurb(x - 18.9, z, Math.PI / 2);
      addCurb(x + 18.9, z, Math.PI / 2);

      if (type === 'home') buildApartment();
      else if (type === 'mansion') buildMansion(x, z);
      else if (type === 'market') buildMarket(x, z);
      else if (type === 'park') buildPark(x, z);
      else if (type === 'square') buildSquare(x, z);
      else if (type === 'restaurant') buildRestaurant(x, z);
      else if (type === 'clothes') buildClothes(x, z);
      else if (type === 'cinema') buildCinema(x, z);
      else if (type === 'gym') buildGym(x, z);
      else if (type === 'police') buildPolice(x, z);
      else buildResidential(x, z, i, j);

      // postes de luz e árvores de calçada
      if (rand() < 0.72) streetlight(x + 20.5, z + 20.5);
      if (rand() < 0.6) tree(x - 22, z + rand(-12, 12), rand(0.8, 1.15));
      if (rand() < 0.5) tree(x + 22, z + rand(-12, 12), rand(0.8, 1.2));
      if (rand() < 0.45) trashCan(x + rand(-18, 18), z + 20.5);
    }
  }

  curbs.instanceMatrix.needsUpdate = true;
  scene.add(curbs);

  // ---------- DELEGACIA / CADEIA ----------
  function buildPolice(x, z) {
    const bx = x;
    const bz = z - 2;
    const W = 18;
    const D = 11;
    const H = 6.2;

    const matPoliceWall = new THREE.MeshStandardMaterial({ color: 0xc7ccd0, roughness: 0.86 });
    const matPoliceBand = new THREE.MeshStandardMaterial({ color: 0x1b2f52, roughness: 0.62, metalness: 0.15 });
    const matBars = new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.42, metalness: 0.7 });
    const matDoor = new THREE.MeshStandardMaterial({ color: 0x223a5e, roughness: 0.45, metalness: 0.25 });

    const main = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), matPoliceWall);
    main.position.set(bx, H / 2 + 0.05, bz);
    main.castShadow = true;
    main.receiveShadow = true;
    scene.add(main);
    city.blockers.push(main);
    addCollider(bx, bz, W, D, 0, H);

    const frontZ = bz + D / 2;

    // faixa azul e platibanda
    box(W + 0.2, 1.0, 0.16, bx, H - 0.9, frontZ + 0.09, matPoliceBand);
    box(W + 0.3, 0.35, D + 0.3, bx, H + 0.18, bz, matPoliceBand, { castShadow: false });

    // placa da delegacia
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(6.2, 1.25),
      new THREE.MeshBasicMaterial({
        map: signTexture('POLÍCIA CIVIL', { bg: '#10223f', fg: '#eef3f8', sub: 'DELEGACIA · CADEIA' }),
        toneMapped: false,
      })
    );
    sign.position.set(bx, 4.9, frontZ + 0.17);
    scene.add(sign);

    // janelas com grades
    const winY = 2.5;
    for (const dx of [-6.2, -3.6, 3.6, 6.2]) {
      const glass = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.25, 0.12), matGlass);
      glass.position.set(bx + dx, winY, frontZ + 0.07);
      scene.add(glass);
      for (let i = 0; i < 5; i++) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.3, 6), matBars);
        bar.position.set(bx + dx - 0.68 + i * 0.34, winY, frontZ + 0.17);
        scene.add(bar);
      }
    }

    // entrada principal com porta dupla e toldo
    box(3.4, 0.18, 2.0, bx, 3.35, frontZ + 1.0, matPoliceBand);
    box(0.18, 3.3, 0.18, bx - 2.4, 1.7, frontZ + 1.9, matPoliceWall);
    box(0.18, 3.3, 0.18, bx + 2.4, 1.7, frontZ + 1.9, matPoliceWall);
    const doorL = box(0.95, 2.4, 0.1, bx - 0.52, 1.25, frontZ + 0.09, matDoor, { castShadow: false });
    const doorR = box(0.95, 2.4, 0.1, bx + 0.52, 1.25, frontZ + 0.09, matDoor, { castShadow: false });
    doorL.receiveShadow = false;
    doorR.receiveShadow = false;
    // maçanetas
    box(0.05, 0.28, 0.05, bx - 0.08, 1.15, frontZ + 0.16, matDarkMetal, { castShadow: false });
    box(0.05, 0.28, 0.05, bx + 0.08, 1.15, frontZ + 0.16, matDarkMetal, { castShadow: false });

    // giroflex (luzes vermelha e azul) no toldo
    const redLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xff3b30, emissive: 0xff1a10, emissiveIntensity: 2.2, roughness: 0.35 })
    );
    redLight.position.set(bx - 0.45, 3.55, frontZ + 1.05);
    scene.add(redLight);
    const blueLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0x2f7bff, emissive: 0x1050ff, emissiveIntensity: 2.2, roughness: 0.35 })
    );
    blueLight.position.set(bx + 0.45, 3.55, frontZ + 1.05);
    scene.add(blueLight);
    city.policeLights = [redLight, blueLight];

    // caminho até a calçada
    ground(3.4, 2.2, bx, frontZ + 1.4, matConcrete, 0.075);

    // viatura estacionada
    const car = makeCar('#1c3052', { parked: true });
    car.group.position.set(bx + 6.0, 0.02, frontZ + 2.6);
    car.group.rotation.y = Math.PI / 2;
    scene.add(car.group);
    addCollider(bx + 6.0, frontZ + 2.6, 4.1, 2.0, 0, 1.4);

    // local de liberação ao sair da cadeia
    city.police = {
      x: bx,
      z: bz,
      releaseX: bx,
      releaseZ: frontZ + 2.2,
    };

    addInteractable('policeEntrance', 'Entrar na delegacia', bx, frontZ + 1.2, 3.2);
  }

  // ---------- APARTAMENTO ----------
  function buildApartment() {
    const bx = 0;
    const bz = 10;
    const W = 12;
    const D = 8;
    const wallH = 3.0;
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xe3d7c4, roughness: 0.9 });
    const innerMat = new THREE.MeshStandardMaterial({ color: 0xd9cbb5, roughness: 0.92 });

    // piso interno
    ground(11.6, 7.6, bx, bz, matWood, 0.08);

    // paredes externas
    const wall = (w, d, x, z, mat = wallMat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), mat);
      m.position.set(x, wallH / 2 + 0.07, z);
      m.castShadow = true;
      m.receiveShadow = true;
      scene.add(m);
      city.blockers.push(m);
      addCollider(x, z, w, d, 0, wallH);
      return m;
    };
    wall(W, 0.25, bx, bz - D / 2); // fundos

    const frontZ = bz + D / 2;
    const doorHalf = 0.72;
    const leftW = (W / 2) - doorHalf;
    wall(leftW, 0.25, -W / 2 + leftW / 2, frontZ - 0.1);
    wall(leftW, 0.25, W / 2 - leftW / 2, frontZ - 0.1);
    wall(0.25, D, -W / 2 + 0.1, bz);
    wall(0.25, D, W / 2 - 0.1, bz);

    // verga acima da porta
    box(doorHalf * 2, 1.0, 0.25, bx, wallH - 0.5 + 0.07, frontZ - 0.1, wallMat, { castShadow: false });

    // laje / andares superiores
    building(bx, bz, W, D, 6, '#dccdb7', { balcony: true, roof: '#6a6154', parapet: true, baseY: 3.07 });

    // teto interno
    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(11.7, 7.7),
      new THREE.MeshStandardMaterial({ color: 0xefe7d8, roughness: 0.95 })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(bx, 2.99, bz);
    scene.add(ceiling);

    // luminária de teto
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.28, 0.12, 12), matWhite);
    lamp.position.set(bx, 2.9, bz);
    scene.add(lamp);
    const roomLight = new THREE.PointLight(0xffd9a6, 22, 14, 2);
    roomLight.position.set(bx, 2.55, bz);
    scene.add(roomLight);

    // porta de entrada (batente + folha aberta)
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x5a3f2a, roughness: 0.8 });
    box(0.12, 2.2, 0.3, -doorHalf, 1.15, frontZ - 0.1, frameMat);
    box(0.12, 2.2, 0.3, doorHalf, 1.15, frontZ - 0.1, frameMat);
    box(doorHalf * 2 + 0.24, 0.12, 0.3, 0, 2.3, frontZ - 0.1, frameMat);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.28, 2.12, 0.09), frameMat);
    door.position.set(-1.35, 1.13, frontZ + 0.35);
    door.rotation.y = 1.2;
    door.castShadow = true;
    scene.add(door);

    // tapete
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.8), new THREE.MeshStandardMaterial({ color: 0x8a3b2f, roughness: 1 }));
    mat.rotation.x = -Math.PI / 2;
    mat.position.set(0, 0.1, frontZ + 0.5);
    scene.add(mat);

    // caminho até a calçada
    ground(2.2, 3.6, 0, 15.6, matConcrete, 0.075);

    // identificação do prédio
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 0.75),
      new THREE.MeshBasicMaterial({ map: signTexture('EDIFÍCIO AURORA', { bg: '#123f31', fg: '#ffd166', sub: 'desde 1998' }), toneMapped: false })
    );
    sign.position.set(0, 3.45, frontZ + 0.03);
    scene.add(sign);

    // toldo da entrada
    const awn = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.3), new THREE.MeshStandardMaterial({ map: awningTexture('#1d7a57', '#f4ead8'), roughness: 0.8, side: THREE.DoubleSide }));
    awn.rotation.x = -Math.PI / 2 + 0.18;
    awn.position.set(0, 3.05, frontZ + 0.7);
    awn.castShadow = true;
    scene.add(awn);

    // plantas na porta
    for (const dx of [-1.5, 1.5]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.42, 8), new THREE.MeshStandardMaterial({ color: 0x9b5a3c, roughness: 0.9 }));
      pot.position.set(dx, 0.28, frontZ + 0.35);
      pot.castShadow = true;
      scene.add(pot);
      const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.38, 1), leafMats[1]);
      bush.position.set(dx, 0.75, frontZ + 0.35);
      bush.castShadow = true;
      scene.add(bush);
    }

    // ---- mobília ----
    // cama
    const bedFrame = box(2.05, 0.36, 1.55, -4.9, 0.25, 10.3, new THREE.MeshStandardMaterial({ color: 0x6a4326, roughness: 0.8 }), { collide: true });
    box(1.95, 0.24, 1.45, -4.9, 0.5, 10.3, new THREE.MeshStandardMaterial({ color: 0xd9d2c4, roughness: 0.9 }));
    box(1.95, 0.12, 1.45, -4.9, 0.64, 10.3, new THREE.MeshStandardMaterial({ color: 0x2b5d4b, roughness: 0.95 }), { castShadow: false });
    box(1.95, 0.22, 0.5, -4.95, 0.72, 9.72, new THREE.MeshStandardMaterial({ color: 0xece7dc, roughness: 0.9 }), { castShadow: false });
    addInteractable('sleep', 'Dormir', -4.4, 10.3, 2.3);

    // geladeira
    const fridgeMat = new THREE.MeshStandardMaterial({ color: 0xe9e6df, roughness: 0.35, metalness: 0.15 });
    box(0.9, 1.9, 0.78, -4.95, 1.02, 6.9, fridgeMat, { collide: true });
    box(0.02, 1.9, 0.05, -4.5, 1.02, 6.9, matDarkMetal, { castShadow: false });
    box(0.06, 0.45, 0.06, -4.5, 1.3, 6.75, matDarkMetal, { castShadow: false });
    addInteractable('fridge', 'Abrir a geladeira', -4.3, 7.2, 2.1);

    // bancada + pia + fogão
    box(4.3, 0.92, 0.66, -1.9, 0.53, 6.7, new THREE.MeshStandardMaterial({ color: 0xb9a78e, roughness: 0.8 }), { collide: true });
    box(4.36, 0.06, 0.7, -1.9, 1.02, 6.7, new THREE.MeshStandardMaterial({ color: 0x3a3d3f, roughness: 0.45, metalness: 0.4 }), { castShadow: false });
    const sink = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.44), new THREE.MeshStandardMaterial({ color: 0x9aa3a6, roughness: 0.25, metalness: 0.7 }));
    sink.position.set(-2.9, 1.02, 6.62);
    scene.add(sink);
    const tap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.34, 6), new THREE.MeshStandardMaterial({ color: 0xbfc7c9, metalness: 0.8, roughness: 0.3 }));
    tap.position.set(-2.9, 1.24, 6.8);
    scene.add(tap);
    for (let i = 0; i < 4; i++) {
      const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 10), matDarkMetal);
      burner.position.set(-1.45 + (i % 2) * 0.45, 1.06, 6.58 + Math.floor(i / 2) * 0.28);
      scene.add(burner);
    }
    addInteractable('sink', 'Beber água na pia', -2.2, 7.2, 2.1);

    // banheiro
    box(0.16, 2.3, 2.4, 2.5, 1.22, 7.6, innerMat, { collide: true });
    // chuveiro
    box(1.15, 0.12, 1.15, 5.0, 0.13, 7.35, matTile, { castShadow: false });
    for (const [dx, dz, w, d] of [[0, -0.55, 1.15, 0.05], [0, 0.55, 1.15, 0.05], [-0.55, 0, 0.05, 1.15]]) {
      const glass = new THREE.Mesh(new THREE.BoxGeometry(w, 1.9, d), new THREE.MeshStandardMaterial({ color: 0xaad4dd, transparent: true, opacity: 0.28, roughness: 0.1, metalness: 0.2 }));
      glass.position.set(5.0 + dx, 1.08, 7.35 + dz);
      scene.add(glass);
    }
    const showerHead = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.05, 0.1, 8), matDarkMetal);
    showerHead.position.set(5.0, 2.2, 6.95);
    scene.add(showerHead);
    addInteractable('shower', 'Tomar banho', 4.6, 8.4, 2.2);
    // pia do banheiro
    box(0.9, 0.8, 0.5, 4.9, 0.47, 9.2, matWhite, { collide: true });
    const bSink = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.05, 0.36), matTile);
    bSink.position.set(4.9, 0.9, 9.2);
    scene.add(bSink);
    // vaso
    box(0.42, 0.4, 0.55, 3.35, 0.27, 6.75, matWhite, { collide: true });
    box(0.48, 0.55, 0.18, 3.35, 0.6, 6.55, matWhite);

    // sofá + TV
    const sofaMat = new THREE.MeshStandardMaterial({ color: 0x3d6b58, roughness: 0.95 });
    box(0.85, 0.5, 2.5, 4.75, 0.32, 11.5, sofaMat, { collide: true });
    box(0.25, 0.75, 2.5, 5.15, 0.71, 11.5, sofaMat);
    box(0.85, 0.2, 0.3, 4.75, 0.68, 10.3, sofaMat, { castShadow: false });
    box(0.85, 0.2, 0.3, 4.75, 0.68, 12.7, sofaMat, { castShadow: false });
    // TV na parede leste
    const tvConsole = box(0.5, 0.5, 2.0, 5.6, 0.32, 11.5, new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 0.8 }), { collide: true });
    const tv = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.0, 1.7), new THREE.MeshStandardMaterial({ color: 0x0b0f11, roughness: 0.3, metalness: 0.4, emissive: 0x0f2f3a, emissiveIntensity: 0.7 }));
    tv.position.set(5.75, 1.55, 11.5);
    scene.add(tv);
    addInteractable('tv', 'Assistir TV', 4.4, 11.5, 2.3);

    // mesa e cadeiras
    box(1.5, 0.08, 0.9, 0.4, 0.78, 10.4, matWood);
    for (const [dx, dz] of [[-0.6, -0.3], [0.6, -0.3], [-0.6, 0.3], [0.6, 0.3]]) {
      box(0.07, 0.75, 0.07, 0.4 + dx, 0.42, 10.4 + dz, matDarkMetal, { castShadow: false });
    }
    for (const dz of [-0.95, 0.95]) {
      box(0.5, 0.06, 0.5, 0.4, 0.48, 10.4 + dz, matWood);
      box(0.5, 0.55, 0.06, 0.4, 0.75, 10.4 + dz + (dz > 0 ? 0.22 : -0.22), matWood);
    }
    addCollider(0.4, 10.4, 1.6, 2.4, 0, 0.8);

    // detalhes
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 3.0), new THREE.MeshStandardMaterial({ color: 0x8c4a3c, roughness: 1 }));
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0.4, 0.09, 10.6);
    scene.add(rug);
    // prateleira
    box(1.6, 0.08, 0.28, -4.95, 1.9, 13.5, matWood);
    // planta
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.45, 8), new THREE.MeshStandardMaterial({ color: 0x9b5a3c }));
    pot.position.set(-0.4, 0.3, 13.3);
    scene.add(pot);
    const plant = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 1), leafMats[1]);
    plant.position.set(-0.4, 0.85, 13.3);
    plant.castShadow = true;
    scene.add(plant);
    addCollider(-0.4, 13.3, 0.5, 0.5, 0, 1);
    // quadro
    const art = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.9), new THREE.MeshBasicMaterial({ map: posterTexture('Vila Nova', '#1d7a57'), toneMapped: false }));
    art.position.set(-3.7, 1.8, 6.16);
    scene.add(art);
    // janelas
    const addWindow = (w, h, x, y, z, ry) => {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ color: 0x89b3c4, roughness: 0.1, metalness: 0.3, emissive: 0xffd9a0, emissiveIntensity: 0 }));
      win.position.set(x, y, z);
      win.rotation.y = ry;
      scene.add(win);
      city.windowMats.push(win.material);
      return win;
    };
    addWindow(2.0, 1.2, -3.2, 1.85, 6.18, 0);
    addWindow(1.5, 1.1, -5.82, 1.8, 11.4, Math.PI / 2);
    addWindow(1.3, 1.0, 5.82, 1.8, 9.8, -Math.PI / 2);

    // cômoda
    box(1.8, 0.85, 0.5, 1.0, 0.5, 6.55, new THREE.MeshStandardMaterial({ color: 0x7d5a3c, roughness: 0.85 }), { collide: true });
  }

  // ---------- MANSÃO AURORA ----------
  function buildMansion(x, z) {
    const frontZ = z + 15;              // portão no limite da quadra
    const houseFront = z + 2.5;
    const houseBack = z - 9.5;
    const houseZ = (houseFront + houseBack) / 2;
    const W = 21;
    const D = 12;
    const H = 6.4;

    const stoneMat = new THREE.MeshStandardMaterial({
      map: clone(concrete.map, 4, 2), normalMap: clone(concrete.normalMap, 4, 2),
      normalScale: nScale(0.6), color: 0xefe6d8, roughness: 0.84,
    });
    const stoneDark = new THREE.MeshStandardMaterial({ color: 0x8b7e6c, roughness: 0.82 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x2b2a26, roughness: 0.48, metalness: 0.5 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xf3eee4, roughness: 0.82 });
    const warmWood = new THREE.MeshStandardMaterial({ color: 0x8b5c38, roughness: 0.55 });
    const floorMat = new THREE.MeshStandardMaterial({
      map: clone(wood.map, 7, 4), normalMap: clone(wood.normalMap, 7, 4),
      normalScale: nScale(0.55), roughness: 0.45,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x9ec3cf, roughness: 0.06, metalness: 0.28,
      transparent: true, opacity: 0.42, emissive: 0xffd39a, emissiveIntensity: 0,
    });
    const poolMat = new THREE.MeshStandardMaterial({
      color: 0x2b9ab3, roughness: 0.08, metalness: 0.25,
      transparent: true, opacity: 0.86, emissive: 0x0d4e5e, emissiveIntensity: 0.25,
    });
    city.windowMats.push(glassMat);

    // ---------- muro, portão e venda ----------
    const fenceRun = (cx, cz, w, d) => {
      box(w, 1.05, d, cx, 0.55, cz, stoneMat);
      box(w + 0.12, 0.12, d + 0.12, cx, 1.12, cz, stoneDark, { castShadow: false });
      addCollider(cx, cz, w, d, 0, 1.18);
    };
    const gateGap = 2.38;
    const sideLen = 29;
    const frontLen = (29 - gateGap * 2) / 2;
    fenceRun(x - (gateGap + frontLen / 2), frontZ, frontLen, 0.34);
    fenceRun(x + (gateGap + frontLen / 2), frontZ, frontLen, 0.34);
    fenceRun(x - 14.5, z, 0.34, sideLen);
    fenceRun(x + 14.5, z, 0.34, sideLen);
    fenceRun(x, z - 15, 29.2, 0.34);

    for (const [px, pz] of [[-14.5, frontZ], [-gateGap, frontZ], [gateGap, frontZ], [14.5, frontZ], [-14.5, z - 15], [14.5, z - 15]]) {
      box(0.62, 1.55, 0.62, x + px, 0.78, pz, stoneDark);
      box(0.78, 0.14, 0.78, x + px, 1.62, pz, trimMat, { castShadow: false });
      addCollider(x + px, pz, 0.7, 0.7, 0, 1.7);
    }

    const saleTex = signTexture('MANSÃO AURORA', { bg: '#3b2418', fg: '#ffd166', sub: 'À VENDA · R$ 500' });
    const ownedTex = signTexture('MANSÃO AURORA', { bg: '#173d30', fg: '#ffd166', sub: 'VENDIDA · SUA CASA' });
    const saleSignMat = new THREE.MeshBasicMaterial({ map: saleTex, toneMapped: false });
    const saleSign = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.15), saleSignMat);
    saleSign.position.set(x - 5.7, 2.55, frontZ + 0.55);
    scene.add(saleSign);
    box(0.09, 3.1, 0.09, x - 7.6, 1.55, frontZ + 0.55, trimMat);
    box(0.09, 3.1, 0.09, x - 3.8, 1.55, frontZ + 0.55, trimMat);

    const gateCollider = makeAABB(x, frontZ, 4.8, 0.5, 0, 2.1);
    city.colliders.push(gateCollider);
    const gateLeaves = [];
    for (const side of [-1, 1]) {
      const leaf = new THREE.Group();
      leaf.position.set(x + side * gateGap, 0, frontZ);
      const leafW = 2.35;
      for (let k = 0; k < 6; k++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.075, 1.85, 0.075), trimMat);
        bar.position.set(-side * (0.12 + k * ((leafW - 0.24) / 5)), 1.0, 0);
        bar.castShadow = true;
        leaf.add(bar);
      }
      for (const yy of [0.16, 1.82]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.1, 0.09), trimMat);
        rail.position.set(-side * leafW / 2, yy, 0);
        rail.castShadow = true;
        leaf.add(rail);
      }
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), trimMat);
      finial.position.set(-side * leafW / 2, 1.95, 0);
      leaf.add(finial);
      leaf.userData.side = side;
      scene.add(leaf);
      gateLeaves.push(leaf);
    }
    addInteractable('mansion', 'Comprar Mansão Aurora · R$ 500', x, frontZ + 1.2, 5.0);

    // ---------- jardim da frente ----------
    ground(3.4, 12.6, x, z + 8.55, matConcrete, 0.085);
    for (const dx of [-11.8, 11.8]) {
      box(1.0, 0.55, 9.0, x + dx, 0.32, z + 8.0, leafMats[1], { castShadow: false });
    }
    for (const dz of [-44, -40, -36]) {
      box(2.2, 0.5, 0.9, x - 2.95, 0.3, dz, leafMats[2], { castShadow: false });
    }
    palm(x - 11.8, z + 13.2, 1.08);
    palm(x + 11.8, z + 13.2, 1.12);

    const fountainX = x - 6.4;
    const fountainZ = z + 8.5;
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.35, 0.45, 20), stoneDark);
    basin.position.set(fountainX, 0.28, fountainZ);
    basin.castShadow = true;
    basin.receiveShadow = true;
    scene.add(basin);
    const fountainWater = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.85, 0.06, 20), poolMat);
    fountainWater.position.set(fountainX, 0.52, fountainZ);
    scene.add(fountainWater);
    box(0.62, 0.75, 0.62, fountainX, 0.78, fountainZ, stoneMat);
    box(0.9, 0.12, 0.9, fountainX, 1.18, fountainZ, stoneDark, { castShadow: false });
    addCollider(fountainX, fountainZ, 4.5, 4.5, 0, 1.25);

    // ---------- piscina nos fundos ----------
    ground(13, 5.6, x + 5.5, z - 12.0, stoneMat, 0.09);
    const poolX = x + 5.2;
    const poolZ = z - 12.4;
    ground(9.2, 3.5, poolX, poolZ, poolMat, 0.14);
    for (const [ox, oz, w, d] of [[0, -1.95, 9.6, 0.35], [0, 1.95, 9.6, 0.35], [-4.6, 0, 0.35, 4.25], [4.6, 0, 0.35, 4.25]]) {
      box(w, 0.24, d, poolX + ox, 0.2, poolZ + oz, stoneMat, { castShadow: false });
    }
    addCollider(poolX, poolZ, 9.1, 3.4, 0, 1.25);
    for (const [lx, lz] of [[x + 1.2, z - 13.8], [x + 9.2, z - 13.8]]) {
      const lounger = box(0.7, 0.18, 2.0, lx, 0.28, lz, matWhite);
      lounger.rotation.y = Math.PI / 2;
    }

    // ---------- casa ----------
    ground(W - 0.3, D - 0.3, x, houseZ, floorMat, 0.1);
    box(W + 0.8, 0.22, D + 0.8, x, -0.08, houseZ, stoneDark, { castShadow: false });

    const wall = (w, d, h, wx, wz, mat = wallMat) => {
      const m = box(w, h, d, wx, h / 2 + 0.07, wz, mat, { collide: false });
      city.blockers.push(m);
      addCollider(wx, wz, w, d, 0, h);
      return m;
    };
    wall(W, 0.45, H, x, houseBack);
    wall(0.45, D, H, x - W / 2, houseZ);
    wall(0.45, D, H, x + W / 2, houseZ);
    const doorHalf = 1.6;
    wall((W / 2) - doorHalf, 0.45, H, x - (doorHalf + (W / 2 - doorHalf) / 2), houseFront);
    wall((W / 2) - doorHalf, 0.45, H, x + (doorHalf + (W / 2 - doorHalf) / 2), houseFront);
    const lintel = box(doorHalf * 2, H - 3.0, 0.45, x, 3.0 + (H - 3.0) / 2 + 0.07, houseFront, wallMat);
    city.blockers.push(lintel);
    addCollider(x, houseFront, doorHalf * 2, 0.45, 3.0, H);

    // revestimento e janelas amplas
    box(W + 0.15, 0.55, 0.14, x, 0.35, houseFront + 0.26, stoneDark, { castShadow: false });
    for (const wx of [-6.6, 6.6]) {
      const pane = box(5.9, 2.55, 0.06, x + wx, 2.05, houseFront + 0.24, glassMat, { castShadow: false });
      pane.receiveShadow = false;
      box(6.25, 0.14, 0.15, x + wx, 3.38, houseFront + 0.2, trimMat, { castShadow: false });
      box(6.25, 0.14, 0.15, x + wx, 0.72, houseFront + 0.2, trimMat, { castShadow: false });
      for (const dx of [-2.95, 0, 2.95]) {
        box(0.12, 2.7, 0.18, x + wx + dx, 2.05, houseFront + 0.2, trimMat, { castShadow: false });
      }
    }
    for (const sx of [-1, 1]) {
      const pane = box(0.06, 2.2, 6.4, x + sx * (W / 2 + 0.24), 2.0, houseZ, glassMat, { castShadow: false });
      pane.receiveShadow = false;
      for (const dz of [-3.2, 0, 3.2]) {
        box(0.18, 2.35, 0.12, x + sx * (W / 2 + 0.2), 2.0, houseZ + dz, trimMat, { castShadow: false });
      }
    }

    // porta dupla de vidro, aberta para receber o jogador
    for (const side of [-1, 1]) {
      const leaf = new THREE.Group();
      leaf.position.set(x + side * 0.08, 0.07, houseFront + 0.2);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.65, 0.06), glassMat);
      panel.position.set(side * 0.8, 1.4, 0);
      panel.receiveShadow = false;
      leaf.add(panel);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.75, 0.09), trimMat);
      edge.position.set(side * 1.58, 1.4, 0);
      leaf.add(edge);
      leaf.rotation.y = side * 0.55;
      scene.add(leaf);
    }
    box(doorHalf * 2 + 0.3, 0.18, 0.45, x, 0.35, houseFront + 0.28, stoneDark, { castShadow: false });
    ground(2.5, 1.4, x, houseFront + 1.0, matConcrete, 0.085);

    const nameSign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 0.8),
      new THREE.MeshBasicMaterial({ map: signTexture('MANSÃO AURORA', { bg: '#1c352d', fg: '#ffd166', sub: 'residência particular' }), toneMapped: false })
    );
    nameSign.position.set(x, 3.85, houseFront + 0.31);
    scene.add(nameSign);

    // telhado, pavimento superior e detalhes de fachada
    box(W + 0.9, 0.38, D + 0.9, x, H + 0.23, houseZ, stoneDark);
    const upper = box(14, 3.0, 4.6, x, H + 1.75, z - 7.2, wallMat);
    city.blockers.push(upper);
    box(14.4, 0.28, 4.9, x, H + 3.35, z - 7.2, stoneDark);
    for (const wx of [-4.7, 0, 4.7]) {
      const strip = box(2.9, 1.25, 0.08, x + wx, H + 1.9, z - 4.86, glassMat, { castShadow: false });
      strip.receiveShadow = false;
      box(3.1, 0.1, 0.12, x + wx, H + 2.58, z - 4.82, trimMat, { castShadow: false });
    }
    for (const dx of [-7.1, -2.4, 2.4, 7.1]) {
      box(0.14, 3.05, 0.3, x + dx, H + 1.75, z - 4.9, warmWood, { castShadow: false });
    }
    for (const [dx, dz] of [[-10.2, houseFront + 0.1], [10.2, houseFront + 0.1]]) {
      box(0.55, 4.4, 0.55, x + dx, 2.27, dz, stoneDark);
    }
    box(18, 0.22, 2.1, x, 4.65, houseFront + 1.15, stoneDark);
    for (const dx of [-8.2, 8.2]) {
      box(0.32, 4.6, 0.32, x + dx, 2.38, houseFront + 2.0, stoneMat);
    }

    // luzes de fachada que acendem à noite
    for (const dx of [-2.3, 2.3]) {
      const sconce = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), lampMat);
      sconce.position.set(x + dx, 3.05, houseFront + 0.32);
      scene.add(sconce);
    }

    // ---------- interiores da mansão ----------
    const roomLight = new THREE.PointLight(0xffd9a6, 32, 22, 2);
    roomLight.position.set(x, 4.3, z - 1.5);
    scene.add(roomLight);
    const kitchenLight = new THREE.PointLight(0xffe0b0, 12, 13, 2);
    kitchenLight.position.set(x - 5.5, 3.2, z - 7.5);
    scene.add(kitchenLight);
    for (const [lx, lz] of [[x, z - 1.5], [x - 5.5, z - 7.5]]) {
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.46, 0.1, 16),
        new THREE.MeshStandardMaterial({ color: 0xfff2cf, emissive: 0xffd79a, emissiveIntensity: 1.6, roughness: 0.4 })
      );
      disc.position.set(lx, 5.65, lz);
      scene.add(disc);
    }

    // sala de estar
    const sofaMat = new THREE.MeshStandardMaterial({ color: 0x355a52, roughness: 0.95 });
    box(1.15, 0.5, 3.2, x + 4.9, 0.33, z - 1.2, sofaMat, { collide: true });
    box(0.28, 0.85, 3.2, x + 4.45, 0.72, z - 1.2, sofaMat);
    box(1.15, 0.22, 0.34, x + 4.9, 0.7, z - 2.7, sofaMat, { castShadow: false });
    box(1.15, 0.22, 0.34, x + 4.9, 0.7, z + 0.3, sofaMat, { castShadow: false });
    const livingRug = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 3.4), new THREE.MeshStandardMaterial({ color: 0xc6b79d, roughness: 1 }));
    livingRug.rotation.x = -Math.PI / 2;
    livingRug.position.set(x + 6.8, 0.115, z - 1.2);
    scene.add(livingRug);
    box(1.0, 0.35, 1.9, x + 7.4, 0.28, z - 1.2, warmWood, { collide: true });
    box(0.22, 1.15, 2.2, x + 10.35, 2.05, z - 1.2, new THREE.MeshStandardMaterial({ color: 0x090d0f, roughness: 0.25, metalness: 0.35, emissive: 0x0d2b34, emissiveIntensity: 0.75 }), { castShadow: false });
    box(0.55, 0.55, 2.7, x + 10.1, 0.32, z - 1.2, warmWood, { collide: true });
    addInteractable('tv', 'Assistir TV na mansão', x + 8.3, z - 1.2, 2.4);

    // mesa de jantar
    box(2.9, 0.1, 1.5, x + 0.1, 0.82, z - 4.1, warmWood);
    for (const [dx, dz] of [[-1.25, -0.55], [1.25, -0.55], [-1.25, 0.55], [1.25, 0.55]]) {
      box(0.09, 0.78, 0.09, x + 0.1 + dx, 0.42, z - 4.1 + dz, trimMat, { castShadow: false });
    }
    addCollider(x + 0.1, z - 4.1, 3.0, 1.6, 0, 0.86);
    for (const [dx, dz] of [[-2.0, 0], [2.2, 0], [0, -1.3], [0, 1.3]]) {
      box(0.55, 0.07, 0.55, x + 0.1 + dx, 0.5, z - 4.1 + dz, warmWood, { castShadow: false });
      box(0.55, 0.62, 0.07, x + 0.1 + dx, 0.8, z - 4.1 + dz + (dz > 0 ? 0.25 : dz < 0 ? -0.25 : 0), warmWood, { castShadow: false });
    }

    // cozinha
    box(7.0, 0.92, 0.72, x - 5.5, 0.53, z - 8.65, new THREE.MeshStandardMaterial({ color: 0xded6c8, roughness: 0.7 }), { collide: true });
    box(7.08, 0.08, 0.78, x - 5.5, 1.02, z - 8.65, new THREE.MeshStandardMaterial({ color: 0x3b3e40, roughness: 0.28, metalness: 0.5 }), { castShadow: false });
    box(0.64, 0.06, 0.46, x - 7.0, 1.04, z - 8.6, new THREE.MeshStandardMaterial({ color: 0x9aa3a6, roughness: 0.25, metalness: 0.7 }), { castShadow: false });
    const tap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.38, 6), matDarkMetal);
    tap.position.set(x - 7.0, 1.25, z - 8.42);
    scene.add(tap);
    for (let i = 0; i < 4; i++) {
      const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 10), matDarkMetal);
      burner.position.set(x - 4.1 + (i % 2) * 0.45, 1.07, z - 8.75 + Math.floor(i / 2) * 0.28);
      scene.add(burner);
    }
    addInteractable('sink', 'Beber água na cozinha', x - 7.0, z - 7.8, 2.1);
    box(0.95, 1.9, 0.85, x - 9.75, 1.02, z - 7.2, new THREE.MeshStandardMaterial({ color: 0xe7e5df, roughness: 0.32, metalness: 0.25 }), { collide: true });
    box(0.05, 0.55, 0.06, x - 9.27, 1.3, z - 7.2, matDarkMetal, { castShadow: false });
    addInteractable('fridge', 'Abrir a geladeira da mansão', x - 9.1, z - 7.2, 2.1);
    box(2.4, 0.95, 1.0, x - 5.4, 0.55, z - 5.9, new THREE.MeshStandardMaterial({ color: 0x6f5844, roughness: 0.65 }), { collide: true });
    for (const dz of [-0.9, 0.9]) {
      box(0.55, 0.9, 0.55, x - 7.0, 0.47, z - 5.9 + dz, matDarkMetal, { collide: true });
    }

    // suíte
    box(2.5, 0.38, 2.25, x + 4.8, 0.28, z - 7.6, warmWood, { collide: true });
    box(2.4, 0.26, 2.15, x + 4.8, 0.58, z - 7.6, new THREE.MeshStandardMaterial({ color: 0xe7e0d2, roughness: 0.9 }), { castShadow: false });
    box(2.4, 0.12, 1.4, x + 4.8, 0.73, z - 7.35, new THREE.MeshStandardMaterial({ color: 0x8a5fa0, roughness: 1 }), { castShadow: false });
    box(2.5, 1.0, 0.14, x + 4.8, 0.9, z - 8.75, warmWood);
    for (const dx of [-1.55, 1.55]) {
      box(0.55, 0.55, 0.5, x + 4.8 + dx, 0.3, z - 8.35, warmWood, { collide: true });
    }
    addInteractable('sleep', 'Dormir na suíte da mansão', x + 4.8, z - 6.1, 2.4);
    const bedroomRug = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.0), new THREE.MeshStandardMaterial({ color: 0x6a4b45, roughness: 1 }));
    bedroomRug.rotation.x = -Math.PI / 2;
    bedroomRug.position.set(x + 4.8, 0.115, z - 6.3);
    scene.add(bedroomRug);

    // banheiro da suíte
    box(0.26, 4.2, 2.8, x + 7.75, 2.1, z - 8.1, wallMat, { collide: true });
    box(2.8, 4.2, 0.26, x + 9.05, 2.1, z - 5.35, wallMat, { collide: true });
    box(1.15, 0.12, 1.15, x + 9.0, 0.15, z - 7.5, matTile, { castShadow: false });
    for (const [dx, dz, w, d] of [[0, -0.6, 1.18, 0.05], [0, 0.6, 1.18, 0.05], [-0.6, 0, 0.05, 1.18]]) {
      const pane = new THREE.Mesh(new THREE.BoxGeometry(w, 1.9, d), new THREE.MeshStandardMaterial({ color: 0xaad4dd, transparent: true, opacity: 0.3, roughness: 0.1, metalness: 0.2 }));
      pane.position.set(x + 9.0 + dx, 1.12, z - 7.5 + dz);
      scene.add(pane);
    }
    const showerHead = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.05, 0.1, 8), matDarkMetal);
    showerHead.position.set(x + 9.0, 2.3, z - 7.8);
    scene.add(showerHead);
    addInteractable('shower', 'Tomar banho na mansão', x + 8.4, z - 6.5, 2.1);
    box(1.2, 0.8, 0.55, x + 8.0, 0.48, z - 5.6, matWhite, { collide: true });
    const bSink = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.4), matTile);
    bSink.position.set(x + 8.0, 0.92, z - 5.6);
    scene.add(bSink);

    // detalhes de luxo
    for (const [dx, dz] of [[-8.4, z - 1.2], [1.0, z - 8.2]]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.22, 0.55, 10), new THREE.MeshStandardMaterial({ color: 0x9b5a3c, roughness: 0.9 }));
      pot.position.set(x + dx, 0.35, dz);
      pot.castShadow = true;
      scene.add(pot);
      const plant = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), leafMats[1]);
      plant.position.set(x + dx, 1.05, dz);
      plant.castShadow = true;
      scene.add(plant);
    }
    const art = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 1.3),
      new THREE.MeshBasicMaterial({ map: posterTexture('Aurora', '#234e42'), toneMapped: false })
    );
    art.position.set(x - 4.6, 2.8, z - 9.24);
    scene.add(art);
    const art2 = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 2.2),
      new THREE.MeshBasicMaterial({ map: posterTexture('Maré Alta', '#3f4f7a'), toneMapped: false })
    );
    art2.position.set(x + 10.24, 2.6, z - 6.8);
    art2.rotation.y = -Math.PI / 2;
    scene.add(art2);

    city.mansion = {
      x,
      z,
      center: { x, z: houseZ },
      frontZ,
      gateCollider,
      gateLeaves,
      saleSign,
      saleSignMat,
      saleTex,
      ownedTex,
      owned: false,
      house: {
        minX: x - 10.2,
        maxX: x + 10.2,
        minZ: houseZ - 5.6,
        maxZ: houseZ + 5.6,
      },
    };

    city.setMansionOwned = (owned) => {
      const m = city.mansion;
      if (!m) return;
      m.owned = !!owned;
      const idx = city.colliders.indexOf(m.gateCollider);
      if (m.owned && idx >= 0) city.colliders.splice(idx, 1);
      else if (!m.owned && idx < 0) city.colliders.push(m.gateCollider);

      for (const leaf of m.gateLeaves) {
        leaf.rotation.y = m.owned ? leaf.userData.side * 1.25 : 0;
      }
      m.saleSignMat.map = m.owned ? m.ownedTex : m.saleTex;
      m.saleSignMat.needsUpdate = true;
      m.saleSign.visible = true;

      const spot = city.interactables.find((it) => it.kind === 'mansion');
      if (spot) {
        spot.label = m.owned ? 'Mansão Aurora · sua casa' : 'Comprar Mansão Aurora · R$ 500';
        spot.radius = m.owned ? 0 : 5;
      }
    };
  }

  // ---------- MERCADO ----------
  function buildMarket(x, z) {
    const bz = z - 2;
    const w = 20;
    const d = 12;
    const h = 6;
    building(x, bz, w, d, h, '#d8c9b0', { balcony: false, roof: '#4f594f', lit: 0.4 });

    // fachada de vidro
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w - 1.4, 2.6), matGlass);
    glass.position.set(x, 1.7, bz + d / 2 + 0.02);
    scene.add(glass);
    for (let i = 0; i < 5; i++) {
      box(0.08, 2.6, 0.08, x - w / 2 + 1 + i * ((w - 2) / 4), 1.7, bz + d / 2 + 0.04, matWhite, { castShadow: false });
    }
    // porta
    box(2.4, 2.4, 0.12, x, 1.25, bz + d / 2 + 0.05, new THREE.MeshStandardMaterial({ color: 0x24534a, roughness: 0.6 }), { castShadow: false });

    // toldo
    const awn = new THREE.Mesh(new THREE.PlaneGeometry(w - 2, 2.6), new THREE.MeshStandardMaterial({ map: awningTexture('#1d7a57', '#f4ead8'), side: THREE.DoubleSide, roughness: 0.8 }));
    awn.rotation.x = -Math.PI / 2 + 0.22;
    awn.position.set(x, 3.35, bz + d / 2 + 1.3);
    awn.castShadow = true;
    scene.add(awn);

    // letreiro
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(13, 2.2),
      new THREE.MeshBasicMaterial({ map: signTexture('MERCADO BOM PREÇO', { bg: '#0f4735', fg: '#ffd166', sub: 'frutas · carnes · bebidas' }), toneMapped: false })
    );
    sign.position.set(x, 4.85, bz + d / 2 + 0.06);
    scene.add(sign);

    // bandeira
    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 7, 6), matDarkMetal);
    flagPole.position.set(x - w / 2 + 0.8, 3.5, bz + d / 2 + 1.4);
    scene.add(flagPole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.3), new THREE.MeshBasicMaterial({ map: flagTexture(), side: THREE.DoubleSide }));
    flag.position.set(x - w / 2 + 0.8 + 1.0, 6.1, bz + d / 2 + 1.4);
    scene.add(flag);

    // caixotes de frutas
    const crate = (cx, cz, color) => {
      box(1.1, 0.55, 0.8, cx, 0.35, cz, new THREE.MeshStandardMaterial({ color: 0x9a7448, roughness: 0.9 }));
      for (let i = 0; i < 6; i++) {
        const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshStandardMaterial({ color, roughness: 0.65 }));
        fruit.position.set(cx - 0.38 + (i % 3) * 0.38, 0.68, cz - 0.18 + Math.floor(i / 3) * 0.32);
        fruit.castShadow = true;
        scene.add(fruit);
      }
    };
    crate(x - 7, bz + d / 2 + 2.1, 0xf08c2e);
    crate(x - 5, bz + d / 2 + 2.1, 0x9fce3a);
    crate(x + 6.4, bz + d / 2 + 2.1, 0xd8412f);

    // quadro de vagas
    const boardX = x + w / 2 + 1.6;
    const boardZ = bz + d / 2 + 1.6;
    box(1.4, 2.1, 0.1, boardX, 1.1, boardZ, new THREE.MeshStandardMaterial({ color: 0x173d33, roughness: 0.8 }), { castShadow: false });
    const boardSign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.3, 0.45),
      new THREE.MeshBasicMaterial({ map: signTexture('VAGAS', { bg: '#ffd166', fg: '#07231b' }), toneMapped: false })
    );
    boardSign.position.set(boardX, 1.95, boardZ + 0.06);
    scene.add(boardSign);
    addInteractable('job', 'Ver quadro de vagas', boardX, boardZ, 2.3, { jobId: 'market' });

    addInteractable('shop', 'Entrar no mercado', x, bz + d / 2 + 1.8, 3.2);
    city.mapBlocks.push({ x: x, z: bz, type: 'market-icon' });
  }

  // ---------- RESTAURANTE ----------
  function buildRestaurant(x, z) {
    const bz = z + 4;
    const w = 16;
    const d = 10;
    const h = 5;
    building(x, bz, w, d, h, '#e0c9a4', { balcony: false, roof: '#6a4d3a', lit: 0.5 });

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(11, 1.9),
      new THREE.MeshBasicMaterial({ map: signTexture('RESTAURANTE SABOR DA TERRA', { bg: '#5c2418', fg: '#ffe1a8', sub: 'comida caseira' }), toneMapped: false })
    );
    sign.position.set(x, 4.0, bz + d / 2 + 0.06);
    scene.add(sign);

    const awn = new THREE.Mesh(new THREE.PlaneGeometry(w - 1.6, 2.2), new THREE.MeshStandardMaterial({ map: awningTexture('#a3542c', '#f4ead8'), side: THREE.DoubleSide, roughness: 0.85 }));
    awn.rotation.x = -Math.PI / 2 + 0.2;
    awn.position.set(x, 3.0, bz + d / 2 + 1.1);
    awn.castShadow = true;
    scene.add(awn);

    box(2.2, 2.3, 0.12, x, 1.2, bz + d / 2 + 0.05, new THREE.MeshStandardMaterial({ color: 0x3d2a1c, roughness: 0.7 }), { castShadow: false });

    // mesas externas
    for (let i = 0; i < 4; i++) {
      const tx = x - 6 + i * 4;
      const tz = z + 12.4;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.06, 12), matWhite);
      top.position.set(tx, 0.76, tz);
      top.castShadow = true;
      scene.add(top);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.75, 8), matDarkMetal);
      leg.position.set(tx, 0.38, tz);
      scene.add(leg);
      for (const [dx, dz] of [[-0.85, 0], [0.85, 0]]) {
        box(0.42, 0.06, 0.42, tx + dx, 0.46, tz + dz * 0.4, matWood, { castShadow: false });
        box(0.05, 0.46, 0.05, tx + dx, 0.23, tz + dz * 0.4, matDarkMetal, { castShadow: false });
      }
      const umb = new THREE.Mesh(new THREE.ConeGeometry(1.5, 0.55, 10, 1, true), new THREE.MeshStandardMaterial({ color: i % 2 ? 0x2f7a55 : 0xd8b25c, side: THREE.DoubleSide, roughness: 0.9 }));
      umb.position.set(tx, 2.15, tz);
      umb.castShadow = true;
      scene.add(umb);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.1, 6), matWhite);
      pole.position.set(tx, 1.05, tz);
      scene.add(pole);
      addCollider(tx, tz, 1.1, 1.1, 0, 2.2);
    }

    addInteractable('restaurant', 'Comer no restaurante', x, bz + d / 2 + 1.6, 3.0);
  }

  // ---------- LOJA DE ROUPAS ----------
  function buildClothes(x, z) {
    const bz = z + 4;
    building(x, bz, 14, 10, 5.5, '#d6c3c0', { balcony: false, roof: '#5c4a52', lit: 0.55 });
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 1.7),
      new THREE.MeshBasicMaterial({ map: signTexture('MODA BRASIL', { bg: '#402733', fg: '#ffd166', sub: 'vestuário e estilo' }), toneMapped: false })
    );
    sign.position.set(x, 4.2, bz + 5.06);
    scene.add(sign);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(11, 2.4), matGlass);
    glass.position.set(x, 1.5, bz + 5.02);
    scene.add(glass);
    // manequins
    for (const dx of [-3.2, 3.2]) {
      box(0.5, 1.0, 0.3, x + dx, 0.9, bz + 5.6, new THREE.MeshStandardMaterial({ color: 0xe7e0d2, roughness: 0.8 }));
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshStandardMaterial({ color: 0xe7e0d2, roughness: 0.8 }));
      head.position.set(x + dx, 1.55, bz + 5.6);
      scene.add(head);
    }
    addInteractable('clothes', 'Comprar roupa', x, bz + 5.8, 2.8);
  }

  // ---------- CINEMA ----------
  function buildCinema(x, z) {
    const bz = z + 4;
    building(x, bz, 22, 14, 9, '#c9b8a2', { balcony: false, roof: '#3f3a36', lit: 0.6 });
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 2.4),
      new THREE.MeshBasicMaterial({ map: signTexture('CINE ESTRELA', { bg: '#221a33', fg: '#ffd166', sub: '2 salas · sessão da tarde' }), toneMapped: false })
    );
    sign.position.set(x, 6.8, bz + 7.06);
    scene.add(sign);
    // marquise
    box(14, 0.25, 3, x, 4.6, bz + 8.4, new THREE.MeshStandardMaterial({ color: 0x2c2630, roughness: 0.7 }));
    for (let i = 0; i < 8; i++) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), lampMat);
      bulb.position.set(x - 5.6 + i * 1.6, 4.85, bz + 9.9);
      scene.add(bulb);
    }
    // pôsteres
    for (let i = 0; i < 3; i++) {
      const poster = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.4), new THREE.MeshBasicMaterial({ map: posterTexture(pick(['Aurora', 'Maré Alta', 'Sertão']), pick(['#1d7a57', '#7a3b52', '#2c4a7a'])), toneMapped: false }));
      poster.position.set(x - 7.2 + i * 2.0, 1.7, bz + 7.08);
      scene.add(poster);
    }
    addInteractable('cinema', 'Ver sessão de cinema', x, bz + 8.6, 3.0);
  }

  // ---------- ACADEMIA ----------
  function buildGym(x, z) {
    const bz = z - 4;
    building(x, bz, 18, 12, 7, '#c7c7bd', { balcony: false, roof: '#4a4a44', lit: 0.4 });
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 1.8),
      new THREE.MeshBasicMaterial({ map: signTexture('ACADEMIA CORPO & AÇÃO', { bg: '#142f2a', fg: '#ffe066', sub: 'musculação · aeróbico' }), toneMapped: false })
    );
    sign.position.set(x, 5.2, bz + 6.06);
    scene.add(sign);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(13, 2.8), matGlass);
    glass.position.set(x, 1.7, bz + 6.02);
    scene.add(glass);
    addInteractable('gym', 'Treinar na academia', x, bz + 6.8, 2.8);
  }

  // ---------- PRAÇA ----------
  function buildSquare(x, z) {
    ground(26, 26, x, z, matConcrete, 0.08);
    const fountain = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.6, 0.7, 20), new THREE.MeshStandardMaterial({ color: 0x9d968a, roughness: 0.9 }));
    base.position.y = 0.35;
    base.castShadow = true;
    base.receiveShadow = true;
    fountain.add(base);
    const water = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.1, 20), new THREE.MeshStandardMaterial({ color: 0x3f8fa3, roughness: 0.15, metalness: 0.4, transparent: true, opacity: 0.85 }));
    water.position.y = 0.72;
    fountain.add(water);
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 1.6, 10), new THREE.MeshStandardMaterial({ color: 0x8b857a, roughness: 0.8 }));
    column.position.y = 1.2;
    fountain.add(column);
    fountain.position.set(x, 0, z);
    scene.add(fountain);
    addCollider(x, z, 4.8, 4.8, 0, 2);

    for (const [dx, dz, ry] of [[-5, 5, Math.PI * 0.75], [5, 5, -Math.PI * 0.75], [-5, -5, Math.PI * 0.25], [5, -5, -Math.PI * 0.25]]) {
      bench(x + dx, z + dz, ry);
    }
    for (const [dx, dz] of [[-9, 9], [9, 9], [-9, -9], [9, -9]]) tree(x + dx, z + dz, rand(0.9, 1.2));

    addInteractable('fountain', 'Descansar na fonte', x + 3, z + 2.5, 3.0);
  }

  // ---------- PARQUE ----------
  function buildPark(x, z) {
    ground(30, 30, x, z, matLot, 0.075);
    for (const [dx, dz] of [[-10, 0], [10, 0], [-6, 8], [6, 8], [-8, -9], [8, -9]]) {
      tree(x + dx, z + dz, rand(1.0, 1.5));
    }
    // caminho
    ground(24, 4, x, z + 2, matConcrete, 0.085);
    ground(4, 20, x, z, matConcrete, 0.086);
    // campo de futebol
    const field = new THREE.Mesh(new THREE.PlaneGeometry(18, 9), new THREE.MeshStandardMaterial({ color: 0x4f8a3d, roughness: 1 }));
    field.rotation.x = -Math.PI / 2;
    field.position.set(x, 0.09, z - 8.5);
    field.receiveShadow = true;
    scene.add(field);
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xeee9da });
    const line = (w, d, lx, lz) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), lineMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(lx, 0.095, lz);
      scene.add(m);
    };
    line(18, 0.12, x, z - 13);
    line(18, 0.12, x, z - 4);
    line(0.12, 9, x - 9, z - 8.5);
    line(0.12, 9, x + 9, z - 8.5);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.8, 6), matWhite);
      post.position.set(x + side * 7.2, 0.95, z - 13);
      scene.add(post);
      const post2 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.8, 6), matWhite);
      post2.position.set(x + side * 7.2, 0.95, z - 4);
      scene.add(post2);
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 9, 6), matWhite);
      bar.rotation.z = Math.PI / 2;
      bar.position.set(x + side * 7.2, 1.85, z - 8.5);
      scene.add(bar);
    }
    // quadra / alambrado simplificado
    addInteractable('football', 'Jogar bola no parque', x, z - 8.5, 4.0);

    addInteractable('fountain', 'Descansar no parque', x, z + 6.5, 3.5);
  }

  // ---------- QUADRAS RESIDENCIAIS ----------
  function buildResidential(x, z, i, j) {
    const variant = (i * 7 + j * 3) % 4;

    if (variant === 0) {
      house(x - 7.2, z + 7, 10, 8, 3.3, HOUSE_COLORS[(i + j) % HOUSE_COLORS.length]);
      house(x + 7.2, z + 7, 10, 8, 3.5, HOUSE_COLORS[(i + j + 3) % HOUSE_COLORS.length]);
      tree(x - 12, z - 8, 1.15);
      tree(x + 12, z - 9, 0.95);
      addCollider(x, z - 11, 6, 1.0, 0, 1.0);
    } else if (variant === 1) {
      building(x, z - 1, 16, 13, randInt(10, 17), pick(PALETTE), { balcony: true });
      tree(x - 13, z + 11, 1.0);
      tree(x + 13, z + 11, 0.9);
    } else if (variant === 2) {
      house(x - 7.5, z + 6.5, 11, 8, 3.6, HOUSE_COLORS[(i * 2 + j) % HOUSE_COLORS.length]);
      building(x + 7.5, z - 3, 10, 12, randInt(6, 10), pick(PALETTE), { balcony: false, parapet: false });
      tree(x - 12, z - 8, 1.2);
    } else {
      house(x, z + 7.5, 14, 8, 3.8, HOUSE_COLORS[(i + j * 2) % HOUSE_COLORS.length]);
      tree(x - 12, z - 7, 1.3);
      tree(x + 11, z - 8, 1.0);
      bench(x + 4, z - 6, Math.PI);
    }
  }

  // =========================================================
  // PRAIA (leste da cidade)
  // =========================================================
  ground(31, 400, 190, 0, new THREE.MeshStandardMaterial({
    map: clone(sand.map, 12, 48),
    normalMap: clone(sand.normalMap, 12, 48), normalScale: nScale(0.6),
    roughness: 0.95,
  }), 0.035);
  const texWater = waterTexture();
  const waterBump = clone(texWater, 26, 40);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x1f6a86, roughness: 0.06, metalness: 0.1,
    bumpMap: waterBump, bumpScale: 0.5, envMapIntensity: 1.6,
    transparent: true, opacity: 0.82,
  });
  const ocean = ground(330, 500, 370, 0, waterMat, 0.012);
  city.waterMesh = ocean;
  city.waterBump = waterBump;

  // espuma na beira do mar
  const foamTex = clone(foamTexture(), 1, 40);
  const foamMat = new THREE.MeshBasicMaterial({
    map: foamTex, transparent: true, opacity: 0.7, depthWrite: false,
  });
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 400), foamMat);
  foam.rotation.x = -Math.PI / 2;
  foam.position.set(205.2, 0.05, 0);
  scene.add(foam);
  city.foamTex = foamTex;
  city.foamMat = foamMat;

  ground(4, 360, 175.5, 0, matWood, 0.06);

  for (let zz = -160; zz <= 160; zz += 26) {
    palm(182 + rand(-2, 2), zz + rand(-4, 4), rand(0.9, 1.25));
  }
  for (let zz = -140; zz <= 140; zz += 34) {
    const ux = 194 + rand(-3, 3);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 6), matWhite);
    pole.position.set(ux, 1.1, zz);
    scene.add(pole);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(1.4, 0.5, 10, 1, true), new THREE.MeshStandardMaterial({ color: pick([0xf2b23e, 0x2f7a55, 0xd8563c]), side: THREE.DoubleSide, roughness: 0.9 }));
    shade.position.set(ux, 2.3, zz);
    scene.add(shade);
    const chair = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 1.5), matWood);
    chair.position.set(ux + 1.3, 0.3, zz);
    scene.add(chair);
  }

  const beachSign = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 1.2),
    new THREE.MeshBasicMaterial({ map: signTexture('PRAIA DO SOL', { bg: '#1d7a57', fg: '#ffd166' }), toneMapped: false })
  );
  beachSign.position.set(177.5, 2.6, 2);
  beachSign.rotation.y = -Math.PI / 2;
  scene.add(beachSign);
  box(0.1, 2.7, 0.1, 177.5, 1.35, -0.2, matDarkMetal);
  box(0.1, 2.7, 0.1, 177.5, 1.35, 4.2, matDarkMetal);

  // morros ao fundo
  const hillMat = new THREE.MeshStandardMaterial({ color: 0x3d5e56, roughness: 1 });
  const hillMat2 = new THREE.MeshStandardMaterial({ color: 0x2e4a45, roughness: 1 });
  for (const [hx, hz, hh, rr, mat] of [[430, -120, 95, 60, hillMat], [400, 30, 70, 55, hillMat2], [450, 150, 120, 70, hillMat]]) {
    const hill = new THREE.Mesh(new THREE.ConeGeometry(rr, hh, 9), mat);
    hill.position.set(hx, hh / 2 - 4, hz);
    scene.add(hill);
  }
  // Cristo simplificado no morro
  const cristo = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 12, 2.2), matWhite);
  body.position.y = 6;
  const arms = new THREE.Mesh(new THREE.BoxGeometry(11, 1.6, 1.6), matWhite);
  arms.position.y = 10;
  const head = new THREE.Mesh(new THREE.SphereGeometry(1.3, 10, 8), matWhite);
  head.position.y = 13;
  cristo.add(body, arms, head);
  cristo.position.set(425, 92, 30);
  scene.add(cristo);

  // =========================================================
  // PÃO DE AÇÚCAR (ponto turístico ao fundo, na orla)
  // =========================================================
  {
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x6f7a72, roughness: 0.98, metalness: 0.02 });
    const rockDark = new THREE.MeshStandardMaterial({ color: 0x55615a, roughness: 1, metalness: 0.01 });
    const rockLight = new THREE.MeshStandardMaterial({ color: 0x8a948b, roughness: 0.96, metalness: 0.02 });
    const cableMat = new THREE.MeshStandardMaterial({ color: 0x2f3438, roughness: 0.45, metalness: 0.6 });
    const cabinMat = new THREE.MeshStandardMaterial({ color: 0xdfe6ea, roughness: 0.35, metalness: 0.2 });
    const cabinGlass = new THREE.MeshStandardMaterial({ color: 0x7fb6d4, roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.75 });

    // Morro da Urca (menor, à frente)
    const urca = new THREE.Group();
    const urcaBase = new THREE.Mesh(new THREE.SphereGeometry(42, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), rockDark);
    urcaBase.scale.set(1, 0.9, 1);
    urca.add(urcaBase);
    const urcaTop = new THREE.Mesh(new THREE.SphereGeometry(28, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), rockMat);
    urcaTop.position.y = 10;
    urcaTop.scale.set(1, 0.75, 1);
    urca.add(urcaTop);
    // topo achatado com vegetação
    const urcaFlat = new THREE.Mesh(new THREE.CylinderGeometry(18, 24, 4, 10), new THREE.MeshStandardMaterial({ color: 0x556a4d, roughness: 1 }));
    urcaFlat.position.y = 24;
    urca.add(urcaFlat);
    urca.position.set(285, -2, -168);
    scene.add(urca);

    // Pão de Açúcar (maior, clássico formato de pão) com topo plano para o bondinho
    const pao = new THREE.Group();
    const base = new THREE.Mesh(new THREE.SphereGeometry(55, 12, 9, 0, Math.PI * 2, 0, Math.PI / 2), rockDark);
    base.scale.set(1.05, 0.7, 1);
    pao.add(base);
    const mid = new THREE.Mesh(new THREE.SphereGeometry(44, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2), rockMat);
    mid.position.y = 12;
    mid.scale.set(1, 0.95, 1);
    pao.add(mid);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(34, 12, 10, 0, Math.PI * 2, 0, Math.PI / 2), rockLight);
    dome.position.y = 24;
    dome.scale.set(0.95, 0.85, 0.95);
    pao.add(dome);
    // topo achatado (onde fica a estação) - alinhado à plataforma (topo em y=30 mundo)
    const summitCap = new THREE.Mesh(new THREE.CylinderGeometry(16, 22, 4, 12), new THREE.MeshStandardMaterial({ color: 0x7e8a80, roughness: 0.98 }));
    summitCap.position.y = 30;
    pao.add(summitCap);
    // face rochosa mais clara
    const face = new THREE.Mesh(new THREE.SphereGeometry(28, 10, 8, Math.PI * 0.1, Math.PI * 0.8, 0.2, Math.PI * 0.7), new THREE.MeshStandardMaterial({ color: 0x98a39a, roughness: 1 }));
    face.position.set(-10, 20, 12);
    face.scale.set(1, 1.2, 0.8);
    pao.add(face);
    // vegetação na base
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const r = 38 + Math.random() * 8;
      const bush = new THREE.Mesh(new THREE.SphereGeometry(4.5 + Math.random() * 2.5, 7, 6), new THREE.MeshStandardMaterial({ color: i % 2 ? 0x3f6a45 : 0x2f5a3a, roughness: 1 }));
      bush.position.set(Math.cos(a) * r, 2 + Math.random() * 2, Math.sin(a) * r);
      bush.scale.y = 0.7;
      pao.add(bush);
    }
    pao.position.set(330, -2, -210);
    scene.add(pao);

    // Estação no Morro da Urca (decorativa) + bondinho (teleférico)
    const station = new THREE.Mesh(new THREE.BoxGeometry(10, 4, 8), new THREE.MeshStandardMaterial({ color: 0xe8dcc8, roughness: 0.8 }));
    station.position.set(285, 25, -168);
    scene.add(station);
    const stationRoof = new THREE.Mesh(new THREE.BoxGeometry(11, 0.6, 9), new THREE.MeshStandardMaterial({ color: 0xb44a3c, roughness: 0.7 }));
    stationRoof.position.set(285, 27.3, -168);
    scene.add(stationRoof);

    // Cabos do bondinho (Urca -> topo do Pão de Açúcar)
    const cableA = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 76, 6), cableMat);
    cableA.position.set(307.5, 29, -189);
    cableA.rotation.z = -0.2;
    cableA.rotation.y = 0.84;
    scene.add(cableA);
    const cableB = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 76, 6), cableMat);
    cableB.position.set(307.5, 27.8, -189);
    cableB.rotation.z = -0.2;
    cableB.rotation.y = 0.84;
    scene.add(cableB);

    // Cabine do bondinho (a meio caminho)
    const cabin = new THREE.Group();
    const cabinBody = new THREE.Mesh(new THREE.BoxGeometry(5, 2.6, 3.2), cabinMat);
    cabinBody.position.y = 0;
    cabin.add(cabinBody);
    const cabinWindow = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.4, 3.3), cabinGlass);
    cabinWindow.position.y = 0.1;
    cabin.add(cabinWindow);
    const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.35, 3.6), cableMat);
    cabinRoof.position.y = 1.45;
    cabin.add(cabinRoof);
    const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.2, 6), cableMat);
    hanger.position.y = 2.5;
    cabin.add(hanger);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.25, 0.8), cableMat);
    arm.position.y = 3.6;
    cabin.add(arm);
    cabin.position.set(304, 28, -186);
    cabin.rotation.y = 0.84;
    scene.add(cabin);

    // Placa discreta
    const paoSign = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 1.4),
      new THREE.MeshBasicMaterial({ map: signTexture('PÃO DE AÇÚCAR', { bg: '#355a63', fg: '#f4f0e6' }), toneMapped: false })
    );
    paoSign.position.set(332, 3.2, -150);
    paoSign.rotation.y = -Math.PI / 2.6;
    scene.add(paoSign);
    const sPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 6), matDarkMetal);
    sPost.position.set(332, 1.6, -150);
    scene.add(sPost);
  }

  // =========================================================
  // MOBILIÁRIO PERTO DE CASA
  // =========================================================
  for (const stop of BUS_STOPS) busStop(stop);

  // ---------- bondinho (estações + cume do Pão de Açúcar) ----------
  const SUMMIT_Y = 30.0; // topo da plataforma no Pão de Açúcar
  const summitMat = new THREE.MeshStandardMaterial({
    map: clone(concrete.map, 3, 3),
    normalMap: clone(concrete.normalMap, 3, 3), normalScale: nScale(0.5),
    color: 0xd8d1c2, roughness: 0.92,
  });
  const summit = new THREE.Mesh(new THREE.BoxGeometry(18, 1.2, 18), summitMat);
  summit.position.set(330, SUMMIT_Y - 0.6, -210); // topo em 30.0
  summit.receiveShadow = true;
  summit.castShadow = true;
  scene.add(summit);

  // corrimãos no cume (fechado para o jogador não cair)
  const railMat = new THREE.MeshStandardMaterial({ color: 0x7a4a2e, roughness: 0.75 });
  for (const [rx, rz, rw, rd] of [
    [330, -201.2, 18, 0.35],  // norte
    [330, -218.8, 18, 0.35],  // sul
    [321.2, -210, 0.35, 18],  // oeste
    [338.8, -210, 0.35, 18],  // leste
  ]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(rw, 1.1, rd), railMat);
    rail.position.set(rx, SUMMIT_Y + 0.55, rz);
    rail.castShadow = true;
    rail.receiveShadow = true;
    scene.add(rail);
    addCollider(rx, rz, rw, rd, SUMMIT_Y, SUMMIT_Y + 1.6);
  }

  // bandeira no cume
  const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.5, 8), matDarkMetal);
  flagPole.position.set(334, SUMMIT_Y + 2.25, -206);
  scene.add(flagPole);
  const flagCloth = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.1), new THREE.MeshBasicMaterial({ map: flagTexture(), side: THREE.DoubleSide }));
  flagCloth.position.set(334.9, SUMMIT_Y + 3.85, -206);
  scene.add(flagCloth);

  // plaquinha no cume
  const summitSign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.2, 1.1),
    new THREE.MeshBasicMaterial({ map: signTexture('PÃO DE AÇÚCAR', { bg: '#355a63', fg: '#f4f0e6' }), toneMapped: false })
  );
  summitSign.position.set(330, SUMMIT_Y + 2.2, -201.4);
  scene.add(summitSign);
  const summitPost = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.2, 6), matDarkMetal);
  summitPost.position.set(330, SUMMIT_Y + 1.1, -201.4);
  scene.add(summitPost);

  // estações (praia e mansão no chão, Pão de Açúcar no cume)
  for (const stop of CABLE_STATIONS) {
    const baseY = stop.id === 'cable-pao' ? SUMMIT_Y : 0;
    cableStation(stop, baseY);
  }

  // cabos visuais entre estações (decorativos)
  const cableLineMat = new THREE.MeshStandardMaterial({ color: 0x3a3f44, roughness: 0.4, metalness: 0.7 });
  function cableLine(a, b, yA = 4, yB = 4) {
    const dx = b.x - a.x;
    const dy = yB - yA;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dy, dz);
    const midX = (a.x + b.x) / 2;
    const midY = (yA + yB) / 2;
    const midZ = (a.z + b.z) / 2;
    const yaw = Math.atan2(dz, dx);
    const pitch = Math.atan2(dy, Math.hypot(dx, dz));
    for (const off of [-0.18, 0.18]) {
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, len, 6), cableLineMat);
      cable.position.set(midX, midY, midZ + off);
      cable.rotation.z = -Math.PI / 2 + pitch;
      cable.rotation.y = -yaw;
      scene.add(cable);
    }
  }
  const beachStation = CABLE_STATIONS.find(s => s.id === 'cable-beach');
  const paoStation = CABLE_STATIONS.find(s => s.id === 'cable-pao');
  const mansionStation = CABLE_STATIONS.find(s => s.id === 'cable-mansion');
  if (beachStation && paoStation) cableLine(beachStation, paoStation, 4.2, SUMMIT_Y + 3.2);
  if (paoStation && mansionStation) cableLine(paoStation, mansionStation, SUMMIT_Y + 3.2, 4.2);
  trashCan(6.6, 16.8);
  hydrant(-3.2, 16.7);
  tree(-13, 16.5, 1.0);
  tree(16, 16.6, 0.95);
  streetSign(20.8, 20.8, 'RUA DAS PALMEIRAS', Math.PI * 0.75);
  streetSign(-20.8, 20.8, 'AV. BRASIL', -Math.PI * 0.75);
  bench(13.6, 16.9, Math.PI);

  // =========================================================
  // ESCOLA MUNICIPAL (entrada + prédio)
  // =========================================================
  {
    const sx = -120, sz = 100;
    // prédio principal
    box(26, 4.2, 16, sx, 2.1, sz, new THREE.MeshStandardMaterial({ color: 0xe7dcc8, roughness: 0.86 }), { collide: true });
    // telhado
    box(27, 0.5, 17, sx, 4.45, sz, new THREE.MeshStandardMaterial({ color: 0xb4553f, roughness: 0.75 }));
    // faixa
    box(26.2, 0.5, 0.2, sx, 3.2, sz + 8.1, new THREE.MeshStandardMaterial({ color: 0x2f6b5e, roughness: 0.7 }), { castShadow: false });
    // porta
    box(2.2, 2.6, 0.2, sx, 1.3, sz + 8.05, matWood, { collide: false });
    // janelas
    for (const dx of [-9, -5, -1, 3, 7, 11]) {
      box(1.6, 1.2, 0.12, sx + dx - 1, 2.4, sz + 8.06, matGlass, { castShadow: false });
      box(1.7, 0.08, 0.16, sx + dx - 1, 1.76, sz + 8.08, new THREE.MeshStandardMaterial({ color: 0xd8d2c6, roughness: 0.8 }), { castShadow: false });
    }
    // placa
    const schoolSign = new THREE.Mesh(
      new THREE.PlaneGeometry(6.5, 1.2),
      new THREE.MeshBasicMaterial({ map: signTexture('ESCOLA MUNICIPAL WORDBRASIL', { bg: '#2f6b5e', fg: '#fff7df', font: 'bold 30px Arial' }), toneMapped: false })
    );
    schoolSign.position.set(sx, 5.2, sz + 8.6);
    scene.add(schoolSign);
    // pátio externo (frente)
    ground(20, 10, sx, sz + 13.5, matConcrete, 0.085);
    // mastro/bandeira
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 5.5, 8), matDarkMetal);
    pole.position.set(sx + 10.5, 2.75, sz + 10);
    scene.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.1), new THREE.MeshBasicMaterial({ map: flagTexture(), side: THREE.DoubleSide }));
    flag.position.set(sx + 11.4, 4.8, sz + 10);
    scene.add(flag);
    // caminho
    ground(2.6, 6, sx, sz + 10.5, matConcrete, 0.086);
    // árvores e bancos
    tree(sx - 10, sz + 12.5, 0.9);
    tree(sx + 12, sz + 14.5, 0.85);
    bench(sx - 6, sz + 14.5, 0);
    bench(sx + 6, sz + 14.5, 0);
    trashCan(sx + 2.5, sz + 12.5);

    addInteractable('schoolEntrance', 'Entrar na Escola Municipal', sx, sz + 9.2, 2.4);
    city.mapBlocks.push({ x: sx, z: sz, type: 'school' });
  }

  // =========================================================
  // NAVE ESPACIAL (missão da lua - dia 10)
  // =========================================================
  {
    const nx = -30, nz = 35;
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.18, 20), new THREE.MeshStandardMaterial({ color: 0x6b7075, roughness: 0.8, metalness: 0.2 }));
    pad.position.set(nx, 0.09, nz);
    pad.receiveShadow = true; pad.castShadow = true;
    scene.add(pad);
    const ship = new THREE.Group();
    ship.position.set(nx, 0.18, nz);
    scene.add(ship);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.9, 3.4, 10), new THREE.MeshStandardMaterial({ color: 0xc8d2da, roughness: 0.28, metalness: 0.75 }));
    body.position.y = 1.9; body.castShadow = true; body.receiveShadow = true; ship.add(body);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(1.25, 2.0, 10), new THREE.MeshStandardMaterial({ color: 0xd45a45, roughness: 0.45, metalness: 0.25 }));
    nose.position.y = 4.5; nose.castShadow = true; ship.add(nose);
    for (let i=0;i<4;i++){ const a=i/4*Math.PI*2; const leg=new THREE.Mesh(new THREE.CylinderGeometry(0.08,0.12,2.0,6), new THREE.MeshStandardMaterial({ color: 0x8a9095, roughness:0.35, metalness:0.8 })); leg.position.set(Math.cos(a)*1.7,0.9,Math.sin(a)*1.7); leg.rotation.z=Math.cos(a)*0.45; leg.rotation.x=-Math.sin(a)*0.45; leg.castShadow=true; ship.add(leg); }
    const win = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), new THREE.MeshStandardMaterial({ color: 0x8fd8ff, emissive: 0x7fd8ff, emissiveIntensity: 1.6, roughness: 0.15 }));
    win.position.set(0,2.5,1.2); ship.add(win);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.6,1.0,10), new THREE.MeshBasicMaterial({ color: 0x7fd8ff, transparent:true, opacity:0.25 }));
    flame.position.y = -0.1; flame.rotation.x = Math.PI; ship.add(flame);
    addCollider(nx, nz, 2.4, 2.4, 0, 5.5);
    addInteractable('spaceship', 'Entrar na nave espacial (missão da Lua - Dia 10)', nx, nz + 2.8, 2.6);
    const sSign = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.7), new THREE.MeshBasicMaterial({ map: signTexture('NAVE ESPACIAL', { bg:'#123a5a', fg:'#eaf7ff' }), toneMapped:false }));
    sSign.position.set(nx, 0.9, nz + 3.6);
    scene.add(sSign);
    city.mapBlocks.push({ x: nx, z: nz, type: 'mansion' }); // reuse icon style on minimap
  }

  // luzes de rua (poucas, com iluminação real)
  const lampSpots = [
    [20.5, 20.5], [-20.5, 20.5], [48, 20.5], [48, -20.5],
    [-48, 20.5], [-48, -20.5], [20.5, 48], [-20.5, 48],
  ];
  for (const [lx, lz] of lampSpots) {
    const pl = new THREE.PointLight(0xffc978, 0, 26, 2);
    pl.position.set(lx, 5.2, lz);
    scene.add(pl);
    city.lampLights.push(pl);
  }

  // =========================================================
  // REDE ELÉTRICA (postes + fios)
  // =========================================================
  const poles = [];
  for (let px = -156; px <= 156; px += 24) poles.push({ x: px, z: 18.6, axis: 'x' });
  for (let pz = -156; pz <= 156; pz += 24) poles.push({ x: 18.6, z: pz, axis: 'z' });

  const poleGeo = new THREE.CylinderGeometry(0.09, 0.14, 7.6, 8);
  const poleMesh = new THREE.InstancedMesh(poleGeo, matDarkMetal, poles.length);
  const armGeo = new THREE.BoxGeometry(1.9, 0.1, 0.1);
  const armMesh = new THREE.InstancedMesh(armGeo, matDarkMetal, poles.length);
  const pM2 = new THREE.Matrix4();
  const pQ2 = new THREE.Quaternion();
  const pE2 = new THREE.Euler();
  const pOne = new THREE.Vector3(1, 1, 1);
  poles.forEach((p, i) => {
    pM2.compose(new THREE.Vector3(p.x, 3.8, p.z), new THREE.Quaternion(), pOne);
    poleMesh.setMatrixAt(i, pM2);
    pE2.set(0, p.axis === 'x' ? 0 : Math.PI / 2, 0);
    pQ2.setFromEuler(pE2);
    pM2.compose(new THREE.Vector3(p.x, 7.1, p.z), pQ2, pOne);
    armMesh.setMatrixAt(i, pM2);
  });
  poleMesh.instanceMatrix.needsUpdate = true;
  armMesh.instanceMatrix.needsUpdate = true;
  poleMesh.castShadow = true;
  armMesh.castShadow = true;
  scene.add(poleMesh, armMesh);

  // fios com leve caimento entre postes
  const wireVerts = [];
  const wireHeights = [7.22, 6.95, 6.72];
  const wireSpan = (a, b, h) => {
    const segs = 12;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const sag = Math.min(1.1, len * 0.035);
    const pt = (t) => ({
      x: a.x + (b.x - a.x) * t,
      y: h - Math.sin(Math.PI * t) * sag,
      z: a.z + (b.z - a.z) * t,
    });
    for (let s = 0; s < segs; s++) {
      const p0 = pt(s / segs);
      const p1 = pt((s + 1) / segs);
      wireVerts.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
    }
  };
  const lines = [
    poles.filter((p) => p.axis === 'x').sort((a, b) => a.x - b.x),
    poles.filter((p) => p.axis === 'z').sort((a, b) => a.z - b.z),
  ];
  for (const line of lines) {
    for (let i = 0; i < line.length - 1; i++) {
      for (const h of wireHeights) wireSpan(line[i], line[i + 1], h);
    }
  }
  const wireGeo = new THREE.BufferGeometry();
  wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wireVerts, 3));
  const wireMat = new THREE.LineBasicMaterial({ color: 0x141618, transparent: true, opacity: 0.9 });
  scene.add(new THREE.LineSegments(wireGeo, wireMat));

  // =========================================================
  // CARROS ESTACIONADOS
  // =========================================================
  const PARKED = [
    { x: -44, z: 27.1, ry: Math.PI / 2 },
    { x: -14, z: 27.1, ry: Math.PI / 2 },
    { x: 8, z: 27.1, ry: Math.PI / 2 },
    { x: 38, z: 27.1, ry: Math.PI / 2 },
    { x: -8, z: -27.1, ry: Math.PI / 2 },
    { x: 32, z: -27.1, ry: Math.PI / 2 },
    { x: 27.1, z: -38, ry: 0 },
  ];
  const PARKED_COLORS = ['#d9d6cf', '#8a2f2b', '#2f4f7a', '#3f6b52', '#b58b4a', '#26262a', '#c9ccd1'];
  for (const spot of PARKED) {
    const car = makeCar(pick(PARKED_COLORS), { parked: true });
    car.group.position.set(spot.x, 0.02, spot.z);
    car.group.rotation.y = spot.ry;
    scene.add(car.group);
    city.parkedCars.push(car);
    const turned = Math.abs(Math.sin(spot.ry)) > 0.5;
    addCollider(spot.x, spot.z, turned ? 4.4 : 2.3, turned ? 2.3 : 4.4, 0, 1.4);
  }

  // =========================================================
  // ROTAS DE NPCs
  // =========================================================
  const routeBlocks = [
    [3, 3], [4, 3], [2, 3], [3, 4], [2, 4], [4, 4], [4, 2], [2, 2],
    [3, 2], [3, 5], [5, 3], [1, 3], [5, 4], [1, 4],
  ];
  for (const [i, j] of routeBlocks) {
    const { x, z } = blockCenter(i, j);
    const off = 16.6;
    const pts = [
      { x: x - off, z: z - off }, { x: x + off, z: z - off },
      { x: x + off, z: z + off }, { x: x - off, z: z + off },
    ];
    city.npcRoutes.push({ points: pts, speed: rand(1.05, 1.55) });
  }

  city.npcIdle.push(
    { name: 'Dona Cida', x: 8.5, z: 20.5, ry: Math.PI * 0.5, lines: ['Essa rua já foi mais calma, viu?', 'O mercado tem promoção de banana hoje.', 'Se cuida, meu filho. Bebe água!'] },
    { name: 'Seu Zé', x: -46, z: 7, ry: Math.PI, lines: ['Bom dia! Tá passeando?', 'O parque é o melhor lugar da cidade.', 'Trabalhei a vida toda no mercado.'] },
    { name: 'Igor', x: 46, z: 19, ry: -Math.PI * 0.4, lines: ['Fala, mano!', 'Tô indo treinar na academia.', 'A bicicleta tá ali, ó.'] },
    { name: 'Lúcia', x: -47, z: 55, ry: 0, lines: ['Adoro a vitrine da loja nova.', 'Você viu o filme do cinema?', 'Essa cidade é boa demais.'] }
  );

  // =========================================================
  // ROTAS DE TRÂNSITO
  // =========================================================
  const rings = [
    { off: 21.5, cars: 3, speed: 6.2 },
    { off: 69.5, cars: 4, speed: 7.5 },
    { off: 117.5, cars: 3, speed: 8.5 },
  ];
  for (const ring of rings) {
    const o = ring.off;
    const pts = [
      { x: -o, z: -o }, { x: o, z: -o }, { x: o, z: o }, { x: -o, z: o },
    ];
    city.trafficRoutes.push({ points: pts, speed: ring.speed, cars: ring.cars });
  }

  return city;
}
