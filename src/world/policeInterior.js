import * as THREE from 'three';
import { makeAABB } from '../utils.js';
import { tileMaps, signTexture } from './textures.js';
import { createHuman } from '../entities/human.js';

// Interior da delegacia: recepção montada uma única vez bem abaixo da cidade
// e reposicionada sob a delegacia quando o jogador entra. Tem balcão de
// atendimento, policial, sala de espera e um corredor de celas atrás das grades.

const POLICE_Y = -120;
const ROOM_W = 12;
const ROOM_D = 9;
const ROOM_H = 3.2;

export function buildPoliceInterior(scene) {
  const group = new THREE.Group();
  group.position.set(0, POLICE_Y, 0);
  group.visible = false;
  scene.add(group);

  const blockers = [];
  const localColliders = [];
  const interactables = [];

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xdfe3e6, roughness: 0.92 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xeef1f2, roughness: 0.6 });
  const bandMat = new THREE.MeshStandardMaterial({ color: 0x1b2f52, roughness: 0.62, metalness: 0.15 });
  const deskMat = new THREE.MeshStandardMaterial({ color: 0x2f4d73, roughness: 0.55, metalness: 0.1 });
  const topMat = new THREE.MeshStandardMaterial({ color: 0x23282c, roughness: 0.28, metalness: 0.45 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x8b9297, roughness: 0.38, metalness: 0.75 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x2b3034, roughness: 0.5, metalness: 0.6 });
  const chairMat = new THREE.MeshStandardMaterial({ color: 0x2a3b52, roughness: 0.85 });
  const tileFloor = tileMaps();
  tileFloor.map.repeat.set(4, 3);
  tileFloor.normalMap.repeat.set(4, 3);
  const floorMat = new THREE.MeshStandardMaterial({
    map: tileFloor.map, normalMap: tileFloor.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.32, envMapIntensity: 0.55,
  });
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x0b1014, roughness: 0.15, metalness: 0.4,
    emissive: 0x123b5a, emissiveIntensity: 0.8,
  });
  const plantMat = new THREE.MeshStandardMaterial({ color: 0x3f7a3a, roughness: 0.95 });

  const add = (mesh, cast = true) => {
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  // ---------- estrutura ----------
  const floor = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 0.12, ROOM_D), floorMat);
  floor.position.set(0, -0.06, 0);
  add(floor, false);

  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 0.12, ROOM_D), trimMat);
  ceiling.position.set(0, ROOM_H + 0.06, 0);
  add(ceiling, true);

  // A parede dos fundos tem um vão central à direita para o corredor de celas.
  const gateX = 2.7;
  const gateW = 2.6;

  const wallSpecs = [
    { w: (ROOM_W / 2 + gateX - gateW / 2), d: 0.18, x: -(ROOM_W / 2 - (ROOM_W / 2 + gateX - gateW / 2) / 2), z: -ROOM_D / 2 },
    { w: (ROOM_W / 2 - gateX - gateW / 2), d: 0.18, x: (ROOM_W / 2 + gateX + gateW / 2) / 2, z: -ROOM_D / 2 },
    { w: ROOM_W, d: 0.18, x: 0, z: ROOM_D / 2 },
    { w: 0.18, d: ROOM_D, x: -ROOM_W / 2, z: 0 },
    { w: 0.18, d: ROOM_D, x: ROOM_W / 2, z: 0 },
  ];
  for (const s of wallSpecs) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(s.w, ROOM_H, s.d), wallMat);
    wall.position.set(s.x, ROOM_H / 2, s.z);
    add(wall, true);
    blockers.push(wall);
    localColliders.push({ cx: s.x, cz: s.z, w: s.w, d: s.d, minY: 0, maxY: ROOM_H });
  }
  // verga acima do vão das celas
  const header = new THREE.Mesh(new THREE.BoxGeometry(gateW, ROOM_H - 2.3, 0.18), wallMat);
  header.position.set(gateX, 2.3 + (ROOM_H - 2.3) / 2, -ROOM_D / 2);
  add(header, true);
  blockers.push(header);
  localColliders.push({ cx: gateX, cz: -ROOM_D / 2, w: gateW, d: 0.18, minY: 2.3, maxY: ROOM_H });

  // faixa azul nas paredes
  const bandY = 2.42;
  for (const s of wallSpecs) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(s.w * 0.995, 0.34, s.d + 0.04), bandMat);
    band.position.set(s.x, bandY, s.z);
    add(band, false);
  }

  // ---------- portas ----------
  // porta de saída (parede da frente)
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.25, 2.35, 0.08), bandMat);
  door.position.set(0, 1.17, ROOM_D / 2 - 0.12);
  add(door, false);
  for (const dx of [-0.72, 0.72]) {
    const fr = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.45, 0.16), trimMat);
    fr.position.set(dx, 1.22, ROOM_D / 2 - 0.12);
    add(fr, false);
  }
  const topFrame = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.16), trimMat);
  topFrame.position.set(0, 2.47, ROOM_D / 2 - 0.12);
  add(topFrame, false);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), metalMat);
  knob.position.set(0.42, 1.1, ROOM_D / 2 - 0.18);
  add(knob, false);
  const exitSign = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9, 0.28),
    new THREE.MeshBasicMaterial({ map: signTexture('SAÍDA', { bg: '#123f31', fg: '#d9ffe9' }), toneMapped: false })
  );
  exitSign.position.set(0, 2.72, ROOM_D / 2 - 0.09);
  add(exitSign, false);

  // grades do corredor de celas
  const gateZ = -ROOM_D / 2 + 0.12;
  const barCount = 9;
  for (let i = 0; i < barCount; i++) {
    const t = i / (barCount - 1);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.3, 8), metalMat);
    bar.position.set(gateX - gateW / 2 + 0.12 + t * (gateW - 0.24), 1.15, gateZ);
    add(bar, false);
    blockers.push(bar);
  }
  for (const y of [0.3, 2.25]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(gateW - 0.12, 0.07, 0.07), metalMat);
    rail.position.set(gateX, y, gateZ);
    add(rail, false);
  }
  // colisor do portão
  localColliders.push({ cx: gateX, cz: gateZ, w: gateW, d: 0.3, minY: 0, maxY: 2.3 });

  // corredor escuro atrás das grades
  const corridorD = 2.8;
  const corridorFloor = new THREE.Mesh(new THREE.BoxGeometry(gateW + 0.4, 0.1, corridorD), new THREE.MeshStandardMaterial({ color: 0x4a4f52, roughness: 0.9 }));
  corridorFloor.position.set(gateX, -0.02, -ROOM_D / 2 - corridorD / 2);
  add(corridorFloor, false);
  const corridorCeil = new THREE.Mesh(new THREE.BoxGeometry(gateW + 0.4, 0.1, corridorD), new THREE.MeshStandardMaterial({ color: 0x3b4043, roughness: 1 }));
  corridorCeil.position.set(gateX, 2.55, -ROOM_D / 2 - corridorD / 2);
  add(corridorCeil, false);
  for (const sx of [gateX - gateW / 2 - 0.2, gateX + gateW / 2 + 0.2]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.7, corridorD), new THREE.MeshStandardMaterial({ color: 0x565b5f, roughness: 0.95 }));
    side.position.set(sx, 1.35, -ROOM_D / 2 - corridorD / 2);
    add(side, false);
  }
  const corridorBack = new THREE.Mesh(new THREE.BoxGeometry(gateW + 0.4, 2.7, 0.1), new THREE.MeshStandardMaterial({ color: 0x3b4043, roughness: 1 }));
  corridorBack.position.set(gateX, 1.35, -ROOM_D / 2 - corridorD);
  add(corridorBack, false);
  // portas das celas no corredor (visual)
  for (const sx of [gateX - gateW / 2 + 0.02, gateX + gateW / 2 - 0.02]) {
    const cellDoor = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.0, 0.9), darkMetal);
    cellDoor.position.set(sx, 1.0, -ROOM_D / 2 - 1.15);
    add(cellDoor, false);
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.7, 6), metalMat);
      b.position.set(sx + (sx < gateX ? 0.06 : -0.06), 1.05, -ROOM_D / 2 - 1.5 + i * 0.22);
      add(b, false);
    }
  }

  // ---------- móveis ----------
  // balcão de atendimento
  const deskW = 5.6;
  const deskX = -2.6;
  const deskZ = -3.45;
  const deskBase = new THREE.Mesh(new THREE.BoxGeometry(deskW, 1.02, 0.7), deskMat);
  deskBase.position.set(deskX, 0.51, deskZ);
  add(deskBase);
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(deskW + 0.16, 0.08, 0.86), topMat);
  deskTop.position.set(deskX, 1.06, deskZ);
  add(deskTop);
  localColliders.push({ cx: deskX, cz: deskZ, w: deskW + 0.2, d: 0.9, minY: 0, maxY: 1.1 });

  // painel frontal do balcão
  const frontPanel = new THREE.Mesh(new THREE.BoxGeometry(deskW - 0.5, 0.5, 0.04), new THREE.MeshStandardMaterial({ color: 0x24405f, roughness: 0.6 }));
  frontPanel.position.set(deskX, 0.45, deskZ + 0.36);
  add(frontPanel, false);

  // computador do balcão
  const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.05), screenMat);
  monitor.position.set(deskX - 1.1, 1.33, deskZ - 0.05);
  monitor.rotation.x = -0.1;
  add(monitor, false);
  const monitorStand = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.2, 8), darkMetal);
  monitorStand.position.set(deskX - 1.1, 1.18, deskZ - 0.02);
  add(monitorStand, false);
  const keyboard = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.03, 0.16), darkMetal);
  keyboard.position.set(deskX - 1.1, 1.12, deskZ + 0.24);
  add(keyboard, false);

  // papéis, carimbo e rádio
  for (let i = 0; i < 3; i++) {
    const paper = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.012, 0.32), new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.9 }));
    paper.position.set(deskX + 0.4 + i * 0.02, 1.11 + i * 0.012, deskZ + 0.05 + i * 0.03);
    paper.rotation.y = (i - 1) * 0.18;
    add(paper, false);
  }
  const radio = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.12), darkMetal);
  radio.position.set(deskX + 1.6, 1.2, deskZ - 0.05);
  add(radio, false);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 6), metalMat);
  antenna.position.set(deskX + 1.6, 1.5, deskZ - 0.08);
  add(antenna, false);

  // policial atrás do balcão
  const officer = createHuman({
    shirt: '#1c3052',
    pants: '#16243c',
    skin: '#b07d55',
    hair: '#2a1d17',
    hat: true,
    hatColor: '#16243c',
  });
  officer.group.position.set(deskX - 0.4, 0, -4.02);
  officer.group.rotation.y = 0;
  officer.group.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  group.add(officer.group);

  // sala de espera: banco encostado na parede direita
  const benchX = 5.05;
  const benchZ = 1.0;
  const benchBase = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.42, 2.7), chairMat);
  benchBase.position.set(benchX, 0.21, benchZ);
  add(benchBase);
  const benchBack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.62, 2.7), chairMat);
  benchBack.position.set(benchX + 0.34, 0.72, benchZ);
  add(benchBack);
  localColliders.push({ cx: benchX, cz: benchZ, w: 1.1, d: 2.9, minY: 0, maxY: 0.55 });

  // bebedouro / galão de água
  const cooler = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.05, 0.42), new THREE.MeshStandardMaterial({ color: 0xdfe3e4, roughness: 0.5, metalness: 0.2 }));
  cooler.position.set(5.0, 0.53, 3.55);
  add(cooler);
  const bottle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.5, 12),
    new THREE.MeshStandardMaterial({ color: 0x8fd4ef, roughness: 0.15, transparent: true, opacity: 0.85 })
  );
  bottle.position.set(5.0, 1.28, 3.55);
  add(bottle, false);
  localColliders.push({ cx: 5.0, cz: 3.55, w: 0.5, d: 0.5, minY: 0, maxY: 1.2 });

  // planta no canto esquerdo
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.42, 12), new THREE.MeshStandardMaterial({ color: 0xa9603f, roughness: 0.85 }));
  pot.position.set(-5.1, 0.21, 3.6);
  add(pot);
  for (let i = 0; i < 4; i++) {
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), plantMat);
    leaf.position.set(-5.1 + (i % 2 ? 0.14 : -0.12), 0.55 + i * 0.13, 3.6 + (i % 3 ? 0.1 : -0.1));
    leaf.scale.set(1, 0.85, 1);
    add(leaf);
  }

  // placa DELEGACIA na parede dos fundos
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 0.92),
    new THREE.MeshBasicMaterial({
      map: signTexture('DELEGACIA', { bg: '#10223f', fg: '#eef3f8', sub: 'ATENDIMENTO AO PÚBLICO' }),
      toneMapped: false,
    })
  );
  sign.position.set(deskX, 2.92, -ROOM_D / 2 + 0.12);
  add(sign, false);

  // cartaz de procurados na parede direita
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.05),
    new THREE.MeshBasicMaterial({
      map: signTexture('PROCURADOS', { bg: '#e8e0cf', fg: '#7a1f18', sub: 'cartaz da semana' }),
      toneMapped: false,
    })
  );
  board.position.set(ROOM_W / 2 - 0.12, 1.75, -1.6);
  board.rotation.y = -Math.PI / 2;
  add(board, false);

  // relógio de parede
  const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.04, 20), darkMetal);
  clock.position.set(2.7, 2.75, -ROOM_D / 2 + 0.14);
  clock.rotation.x = Math.PI / 2;
  add(clock, false);
  const clockFace = new THREE.Mesh(new THREE.CircleGeometry(0.22, 20), new THREE.MeshStandardMaterial({ color: 0xf3f1ea, roughness: 0.5 }));
  clockFace.position.set(2.7, 2.75, -ROOM_D / 2 + 0.17);
  add(clockFace, false);

  // ---------- iluminação ----------
  for (const lx of [-2.6, 2.8]) {
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.06, 0.55),
      new THREE.MeshStandardMaterial({ color: 0xf7f4e8, emissive: 0xfff2d0, emissiveIntensity: 1.6, roughness: 0.35 })
    );
    panel.position.set(lx, ROOM_H - 0.1, 0.4);
    add(panel, false);
    const light = new THREE.PointLight(0xfff0d2, 20, 13, 2);
    light.position.set(lx, ROOM_H - 0.45, 0.4);
    group.add(light);
  }
  const gateLight = new THREE.PointLight(0xbcd2ff, 6, 10, 2);
  gateLight.position.set(gateX, 2.3, -ROOM_D / 2 + 0.6);
  group.add(gateLight);
  const corridorLight = new THREE.PointLight(0x9ab8e6, 4, 9, 2);
  corridorLight.position.set(gateX, 2.1, -ROOM_D / 2 - 1.3);
  group.add(corridorLight);

  // ---------- interativos ----------
  const state = {
    group,
    blockers,
    colliders: [],
    interactables,
    floorY: POLICE_Y + 0.07,
    active: false,
    spawn: { x: 0, y: POLICE_Y + 0.07, z: 2.2, facing: Math.PI },
  };

  function addWorldInteractable(kind, label, localX, localZ, radius, extra = {}) {
    interactables.push({
      kind,
      label,
      x: group.position.x + localX,
      z: group.position.z + localZ,
      radius,
      ...extra,
    });
  }

  state.open = (worldX, worldZ) => {
    state.active = true;
    group.visible = true;
    group.position.set(worldX, POLICE_Y, worldZ);

    state.colliders.length = 0;
    for (const c of localColliders) {
      state.colliders.push(makeAABB(
        group.position.x + c.cx,
        group.position.z + c.cz,
        c.w, c.d,
        POLICE_Y + c.minY,
        POLICE_Y + c.maxY
      ));
    }

    interactables.length = 0;
    addWorldInteractable('policeExit', 'Sair da delegacia', 0, ROOM_D / 2 - 0.55, 1.4);
    addWorldInteractable('policeTalk', 'Falar com o policial', deskX, deskZ + 0.95, 2.0);
    addWorldInteractable('policeCells', 'Olhar as celas', gateX, gateZ + 0.9, 1.8);
    addWorldInteractable('policeBoard', 'Ler cartaz de procurados', ROOM_W / 2 - 0.55, -1.6, 1.6);

    state.spawn.x = group.position.x;
    state.spawn.z = group.position.z + 2.2;
  };

  state.close = () => {
    state.active = false;
    group.visible = false;
    interactables.length = 0;
  };

  return state;
}
