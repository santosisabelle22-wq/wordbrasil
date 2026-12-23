import * as THREE from 'three';
import { makeAABB } from '../utils.js';
import { tileMaps, woodMaps, signTexture } from './textures.js';

// Escola Municipal: corredor com 10 salas, refeitório (comida grátis) e pátio.
// Interior único, reposicionado abaixo do mapa (como os outros interiores).

const SCHOOL_Y = -160;
const W = 28;   // largura total (x)
const D = 34;   // profundidade total (z)
const H = 3.2;

export function buildSchoolInterior(scene) {
  const group = new THREE.Group();
  group.position.set(0, SCHOOL_Y, 0);
  group.visible = false;
  scene.add(group);

  const blockers = [];
  const localColliders = [];
  const interactables = [];

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf0eadf, roughness: 0.92 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf7f4ec, roughness: 0.6 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x2f6b5e, roughness: 0.7 });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x7a5235, roughness: 0.65 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a4, roughness: 0.35, metalness: 0.75 });
  const boardMat = new THREE.MeshStandardMaterial({ color: 0x1f5a3a, roughness: 0.9 });
  const deskMat = new THREE.MeshStandardMaterial({ color: 0xd8c7a6, roughness: 0.75 });
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x3f6a88, roughness: 0.8 });
  const floorTiles = tileMaps();
  floorTiles.map.repeat.set(8, 10);
  floorTiles.normalMap.repeat.set(8, 10);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTiles.map, normalMap: floorTiles.normalMap,
    normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.35, envMapIntensity: 0.55,
  });
  const patioTiles = tileMaps();
  patioTiles.map.repeat.set(6, 4);
  patioTiles.normalMap.repeat.set(6, 4);
  const patioFloorMat = new THREE.MeshStandardMaterial({
    map: patioTiles.map, normalMap: patioTiles.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35), color: 0xd8d6cf, roughness: 0.5,
  });
  const wood = woodMaps();
  wood.map.repeat.set(2, 2);
  wood.normalMap.repeat.set(2, 2);
  const tableMat = new THREE.MeshStandardMaterial({ map: wood.map, normalMap: wood.normalMap, normalScale: new THREE.Vector2(0.5,0.5), roughness: 0.7 });

  const add = (mesh, cast = true) => { mesh.castShadow = cast; mesh.receiveShadow = true; group.add(mesh); return mesh; };
  const box = (w,h,d,x,y,z,mat,cast=true) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat); m.position.set(x,y,z); return add(m, cast); };
  const collider = (cx,cz,w,d,minY=0,maxY=H) => localColliders.push({ cx,cz,w,d,minY,maxY });

  // chão principal
  box(W, 0.12, D, 0, -0.06, 0, floorMat, false);
  box(W, 0.12, D, 0, H + 0.06, 0, trimMat, true);

  // paredes externas
  const walls = [
    { w: W, d: 0.2, x: 0, z: -D/2 }, // fundo
    { w: W, d: 0.2, x: 0, z: D/2 },  // frente
    { w: 0.2, d: D, x: -W/2, z: 0 }, // esquerda
    { w: 0.2, d: D, x: W/2, z: 0 },  // direita
  ];
  for (const s of walls) {
    box(s.w, H, s.d, s.x, H/2, s.z, wallMat);
    collider(s.x, s.z, s.w, s.d);
  }

  // faixa decorativa
  box(W-0.4, 0.4, 0.05, 0, 2.6, -D/2 + 0.14, accentMat, false);

  // porta de saída (frente)
  const exitDoor = box(1.4, 2.3, 0.1, 0, 1.15, D/2 - 0.14, doorMat, false);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06,10,8), metalMat);
  knob.position.set(0.45, 1.05, D/2 - 0.22); add(knob,false);
  const exitSign = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.35), new THREE.MeshBasicMaterial({ map: signTexture('SAÍDA', { bg:'#2f6b5e', fg:'#fff8e8' }), toneMapped:false }));
  exitSign.position.set(0, 2.55, D/2 - 0.22); exitSign.rotation.y = Math.PI; add(exitSign,false);
  interactables.push({ kind:'schoolExit', label:'Sair da escola', x:0, z:D/2 - 1.8, radius:2.0 });

  // iluminação simples
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff2cf, emissive: 0xffd89a, emissiveIntensity: 1.5, roughness: 0.4 });
  for (const [lx,lz] of [[0,-10],[0,0],[0,10],[-8,-6],[-8,6],[8,-6],[8,6]]) {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.32,0.38,0.08,14), lampMat);
    lamp.position.set(lx, H-0.08, lz); add(lamp,false);
    const pl = new THREE.PointLight(0xffe6b0, 0.45, 14, 2);
    pl.position.set(lx, H-0.5, lz); group.add(pl);
  }

  // --------- corredor central ----------
  // (aberto, sem parede central) - só decoração de linha
  const stripe = box(1.6, 0.02, D-4, 0, 0.01, 0, new THREE.MeshStandardMaterial({ color: 0xded6c4, roughness: 0.9 }), false);

  // --------- salas de aula (10) ----------
  // 5 à esquerda, 5 à direita, cada uma 5.2 largura x 4.6 profundidade
  const roomW = 6.0;
  const roomD = 5.2;
  const roomXs = [-W/2 + roomW/2 + 0.2, W/2 - roomW/2 - 0.2];
  const roomZs = [-12, -6, 0, 6, 12];

  function makeClassroom(index, side, x, z) {
    const label = `Sala ${index}`;
    // divisórias (paredes parcial frente/fundo e lateral) para dar sensação de sala
    const innerX = side === 'left' ? x + roomW/2 : x - roomW/2; // parede voltada ao corredor
    // parede de fundo (contra parede externa) já existe; criar divisórias laterais
    for (const dz of [-roomD/2, roomD/2]) {
      const w = roomW - 0.2;
      const wx = x;
      const wz = z + dz;
      // pequena divisória
      box(w, H, 0.18, wx, H/2, wz, wallMat);
      collider(wx, wz, w, 0.18);
    }
    // parede do corredor com abertura (porta)
    const doorZ = z - 0.8;
    const wallZ = side === 'left' ? z : z; // not used
    const corridorWallX = innerX;
    // dois segmentos deixando abertura
    const segLen = (roomD - 1.4) / 2;
    for (const sIdx of [ -1, 1 ]) {
      const sz = z + sIdx * (0.7 + segLen/2);
      box(0.18, H, segLen, corridorWallX, H/2, sz, wallMat);
      collider(corridorWallX, sz, 0.18, segLen);
    }
    // placa da sala
    const signX = side === 'left' ? innerX + 0.12 : innerX - 0.12;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.35), new THREE.MeshBasicMaterial({ map: signTexture(label, { bg:'#2f6b5e', fg:'#fff8e8' }), toneMapped:false }));
    sign.position.set(signX, 2.35, z - roomD/2 + 0.4);
    sign.rotation.y = side === 'left' ? Math.PI/2 : -Math.PI/2;
    add(sign,false);

    // lousa
    const boardX = side === 'left' ? x - roomW/2 + 0.15 : x + roomW/2 - 0.15;
    const board = box(0.08, 1.1, 2.2, boardX, 1.8, z, boardMat, false);
    const boardFrame = box(0.1, 1.2, 2.35, boardX + (side==='left'? -0.01:0.01), 1.8, z, new THREE.MeshStandardMaterial({ color:'#8a6a45', roughness:0.7 }), false);

    // mesa do professor
    const deskX = side === 'left' ? x - 1.6 : x + 1.6;
    box(1.4, 0.08, 0.7, deskX, 0.78, z - 0.2, tableMat);
    for (const [lx,lz] of [[-0.6,-0.28],[0.6,-0.28],[-0.6,0.28],[0.6,0.28]]) {
      box(0.08,0.78,0.08, deskX+lx, 0.39, z-0.2+lz, tableMat);
    }
    collider(deskX, z-0.2, 1.5, 0.8, 0, 0.9);

    // carteiras dos alunos (3 fileiras x 2)
    const startX = side === 'left' ? x + 0.2 : x - 2.2;
    for (let row=0; row<3; row++) {
      for (let col=0; col<2; col++) {
        const dx = startX + col*1.2;
        const dz = z - 1.2 + row*1.2;
        box(0.9, 0.06, 0.55, dx, 0.72, dz, deskMat);
        for (const [lx,lz] of [[-0.38,-0.22],[0.38,-0.22],[-0.38,0.22],[0.38,0.22]]) box(0.06,0.72,0.06, dx+lx,0.36,dz+lz, deskMat);
        // cadeira
        box(0.45,0.05,0.45, dx, 0.45, dz+0.55, benchMat);
        box(0.05,0.45,0.05, dx-0.18,0.225,dz+0.38, metalMat);
        box(0.05,0.45,0.05, dx+0.18,0.225,dz+0.38, metalMat);
        box(0.05,0.45,0.05, dx-0.18,0.225,dz+0.72, metalMat);
        box(0.05,0.45,0.05, dx+0.18,0.225,dz+0.72, metalMat);
        box(0.45,0.5,0.05, dx, 0.72, dz+0.75, benchMat);
      }
    }
  }

  let idx = 1;
  for (let r=0; r<roomZs.length; r++) {
    makeClassroom(idx++, 'left', roomXs[0], roomZs[r]);
    makeClassroom(idx++, 'right', roomXs[1], roomZs[r]);
  }

  // --------- refeitório (fundo, centro) ----------
  const cafZ = -D/2 + 3.2;
  box(W-1.2, 0.04, 6.0, 0, 0.02, cafZ, new THREE.MeshStandardMaterial({ color: 0xe8dfc8, roughness:0.8 }), false);
  const cafSign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.7), new THREE.MeshBasicMaterial({ map: signTexture('REFEITÓRIO', { bg:'#c65d2e', fg:'#fff8e8' }), toneMapped:false }));
  cafSign.position.set(0, 2.6, -D/2 + 0.14);
  add(cafSign,false);

  // balcão de comida
  box(5.0, 0.9, 1.0, 0, 0.45, cafZ - 1.2, new THREE.MeshStandardMaterial({ color: 0xc9c2b4, roughness:0.6 }));
  box(5.2, 0.08, 1.2, 0, 0.94, cafZ - 1.2, new THREE.MeshStandardMaterial({ color: 0x8a8a8a, roughness:0.3, metalness:0.3 }));
  collider(0, cafZ - 1.2, 5.2, 1.2, 0, 1.1);

  // bandejas/comida visual
  for (const dx of [-1.6, -0.5, 0.6, 1.7]) {
    box(0.5, 0.05, 0.35, dx, 1.0, cafZ - 1.2, new THREE.MeshStandardMaterial({ color: 0xd64545, roughness:0.7 }));
    const food = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), new THREE.MeshStandardMaterial({ color: 0x8cc45a, roughness:0.9 }));
    food.position.set(dx, 1.08, cafZ - 1.2); add(food,false);
  }

  // mesas do refeitório
  for (const tx of [-4.5, 0, 4.5]) {
    box(2.4, 0.08, 0.9, tx, 0.75, cafZ + 1.2, tableMat);
    for (const [lx,lz] of [[-1.0,-0.35],[1.0,-0.35],[-1.0,0.35],[1.0,0.35]]) box(0.08,0.75,0.08, tx+lx,0.375,cafZ+1.2+lz, tableMat);
    collider(tx, cafZ+1.2, 2.5, 1.0, 0, 0.9);
    // bancos
    box(2.2, 0.06, 0.35, tx, 0.45, cafZ + 0.5, benchMat);
    box(2.2, 0.06, 0.35, tx, 0.45, cafZ + 1.9, benchMat);
  }

  interactables.push({ kind:'freeFood', label:'Pegar comida grátis (refeitório)', x:0, z:cafZ - 0.1, radius:1.8 });

  // --------- pátio (frente, aberto) ----------
  const patioZ = D/2 - 4.2;
  box(W-1.2, 0.04, 7.5, 0, 0.015, patioZ, patioFloorMat, false);
  const patioSign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshBasicMaterial({ map: signTexture('PÁTIO', { bg:'#3b7d9a', fg:'#fff8e8' }), toneMapped:false }));
  patioSign.position.set(-W/2 + 1.6, 2.4, patioZ - 2.0);
  patioSign.rotation.y = Math.PI/2;
  add(patioSign,false);

  // sino do recreio na parede
  const bellBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.12, 12), metalMat);
  bellBase.position.set(-W/2 + 0.25, 2.5, patioZ); bellBase.rotation.z = Math.PI/2; add(bellBase,false);
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10, 0, Math.PI*2, 0, Math.PI/2), new THREE.MeshStandardMaterial({ color: 0xd0a84a, roughness:0.35, metalness:0.7 }));
  bell.position.set(-W/2 + 0.35, 2.5, patioZ); bell.rotation.z = Math.PI; add(bell,false);
  interactables.push({ kind:'schoolBell', label:'Sino do recreio (toca 09:00 e 10:00)', x:-W/2 + 2.0, z:patioZ, radius:1.8 });

  // bancos do pátio
  for (const bx of [-6, -2, 2, 6]) {
    box(1.8, 0.08, 0.55, bx, 0.48, patioZ + 1.8, benchMat);
    for (const [lx,lz] of [[-0.75,-0.2],[0.75,-0.2],[-0.75,0.2],[0.75,0.2]]) box(0.07,0.48,0.07, bx+lx,0.24, patioZ+1.8+lz, metalMat);
  }
  // cesta de basquete simples
  const pole = box(0.12, 2.8, 0.12, 8, 1.4, patioZ - 1.5, metalMat);
  collider(8, patioZ-1.5, 0.3, 0.3, 0, 2.8);
  box(1.2, 0.8, 0.08, 8, 2.8, patioZ - 1.1, new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness:0.5, transparent:true, opacity:0.7 }));
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 8, 16), new THREE.MeshStandardMaterial({ color: 0xd45a2a, roughness:0.5 }));
  hoop.position.set(8, 2.55, patioZ - 0.7); hoop.rotation.x = Math.PI/2; add(hoop,false);

  // painel de horários
  const schedule = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.2), new THREE.MeshBasicMaterial({ map: signTexture('AULAS 07:30-11:30  RECREIO 09:00/10:00', { bg:'#f5f0e3', fg:'#2a3a3a', font:'bold 22px Arial' }), toneMapped:false }));
  schedule.position.set(W/2 - 0.14, 1.9, patioZ);
  schedule.rotation.y = -Math.PI/2;
  add(schedule,false);

  interactables.push({ kind:'schoolPatio', label:'Pátio da escola (recreio 09:00 e 10:00)', x:0, z:patioZ+1.0, radius:2.2 });

  // colisores/interativos em coordenadas de mundo (como a delegacia)
  const state = {
    group,
    colliders: [],
    interactables: [],
    floorY: SCHOOL_Y + 0.07,
    active: false,
    spawn: { x: 0, y: SCHOOL_Y + 0.07, z: D/2 - 3.0 },
  };

  function addWorldInteractable(kind, label, localX, localZ, radius) {
    state.interactables.push({
      kind, label,
      x: group.position.x + localX,
      z: group.position.z + localZ,
      radius,
    });
  }

  state.open = (worldX, worldZ) => {
    state.active = true;
    group.visible = true;
    group.position.set(worldX, SCHOOL_Y, worldZ);

    state.colliders.length = 0;
    for (const c of localColliders) {
      state.colliders.push(makeAABB(
        group.position.x + c.cx,
        group.position.z + c.cz,
        c.w, c.d,
        SCHOOL_Y + c.minY,
        SCHOOL_Y + c.maxY
      ));
    }

    state.interactables.length = 0;
    addWorldInteractable('schoolExit', 'Sair da escola', 0, D/2 - 1.8, 2.0);
    addWorldInteractable('freeFood', 'Pegar comida grátis (refeitório)', 0, (-D/2 + 3.2) - 0.1, 1.8);
    addWorldInteractable('schoolBell', 'Sino do recreio (toca 09:00 e 10:00)', -W/2 + 2.0, (D/2 - 4.2), 1.8);
    addWorldInteractable('schoolPatio', 'Pátio da escola (recreio 09:00 e 10:00)', 0, (D/2 - 4.2) + 1.0, 2.2);

    state.spawn.x = group.position.x;
    state.spawn.z = group.position.z + (D/2 - 3.0);
    state.spawn.y = SCHOOL_Y + 0.07;
  };

  state.close = () => {
    state.active = false;
    group.visible = false;
    state.interactables.length = 0;
  };

  return state;
}
