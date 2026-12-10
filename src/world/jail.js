import * as THREE from 'three';
import { makeAABB } from '../utils.js';

// Cadeia: cela montada uma única vez e posicionada sob a delegacia quando o
// jogador é preso por roubo. O jogador fica preso por alguns segundos e depois
// é liberado na porta da delegacia.

const JAIL_Y = -90;
const ROOM_W = 6;
const ROOM_D = 6;
const ROOM_H = 2.9;

export function buildJail(scene) {
  const group = new THREE.Group();
  group.position.set(0, JAIL_Y, 0);
  group.visible = false;
  scene.add(group);

  const blockers = [];
  const localColliders = [];

  const concrete = new THREE.MeshStandardMaterial({ color: 0x565b5f, roughness: 0.96 });
  const concreteDark = new THREE.MeshStandardMaterial({ color: 0x3f4448, roughness: 0.98 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x46494c, roughness: 0.9, metalness: 0.05 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x7d858c, roughness: 0.42, metalness: 0.75 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x2b2f33, roughness: 0.5, metalness: 0.6 });
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x6d6a58, roughness: 1 });
  const mattressMat = new THREE.MeshStandardMaterial({ color: 0x8b8f7c, roughness: 1 });
  const white = new THREE.MeshStandardMaterial({ color: 0xd9d9d1, roughness: 0.6 });

  const add = (mesh, cast = true) => {
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  // ---------- estrutura ----------
  const floor = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 0.14, ROOM_D), floorMat);
  floor.position.set(0, -0.07, 0);
  add(floor, false);

  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 0.14, ROOM_D), concreteDark);
  ceiling.position.set(0, ROOM_H + 0.07, 0);
  add(ceiling, true);

  // paredes dos fundos e laterais
  const wallSpecs = [
    { w: ROOM_W, d: 0.22, x: 0, z: -ROOM_D / 2 },
    { w: 0.22, d: ROOM_D, x: -ROOM_W / 2, z: 0 },
    { w: 0.22, d: ROOM_D, x: ROOM_W / 2, z: 0 },
  ];
  for (const s of wallSpecs) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(s.w, ROOM_H, s.d), concrete);
    wall.position.set(s.x, ROOM_H / 2, s.z);
    add(wall);
    blockers.push(wall);
    localColliders.push({ cx: s.x, cz: s.z, w: s.w, d: s.d, minY: 0, maxY: ROOM_H });
  }

  // frente da cela: parede com vão e grades
  const frontZ = ROOM_D / 2;
  const sideW = 0.9;
  for (const sx of [-1, 1]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(sideW, ROOM_H, 0.22), concrete);
    pier.position.set(sx * (ROOM_W / 2 - sideW / 2), ROOM_H / 2, frontZ);
    add(pier);
    blockers.push(pier);
  }
  const header = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, 0.55, 0.22), concrete);
  header.position.set(0, ROOM_H - 0.275, frontZ);
  add(header);
  blockers.push(header);

  // grades verticais
  const barGap = ROOM_W - sideW * 2 - 0.2;
  const barCount = 9;
  for (let i = 0; i < barCount; i++) {
    const t = barCount === 1 ? 0.5 : i / (barCount - 1);
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, ROOM_H - 0.55, 8), metal);
    bar.position.set(-barGap / 2 + t * barGap, (ROOM_H - 0.55) / 2, frontZ);
    add(bar, false);
    blockers.push(bar);
  }
  for (const y of [0.55, ROOM_H - 0.6]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(barGap + 0.2, 0.07, 0.07), metal);
    rail.position.set(0, y, frontZ);
    add(rail, false);
    blockers.push(rail);
  }

  // colisor único da frente (impede atravessar as grades)
  localColliders.push({ cx: 0, cz: frontZ, w: ROOM_W, d: 0.3, minY: 0, maxY: ROOM_H });

  // corredor escuro atrás das grades, para dar profundidade
  const corridor = new THREE.Mesh(new THREE.BoxGeometry(ROOM_W, ROOM_H, 0.2), concreteDark);
  corridor.position.set(0, ROOM_H / 2, frontZ + 2.2);
  add(corridor, false);
  const corridorSideL = new THREE.Mesh(new THREE.BoxGeometry(0.2, ROOM_H, 2.4), concreteDark);
  corridorSideL.position.set(-ROOM_W / 2, ROOM_H / 2, frontZ + 1.1);
  add(corridorSideL, false);
  const corridorSideR = corridorSideL.clone();
  corridorSideR.position.x = ROOM_W / 2;
  add(corridorSideR, false);

  // ---------- mobília ----------
  // cama/bancada de concreto
  const bench = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.48, 0.85), concreteDark);
  bench.position.set(0, 0.24, -2.35);
  add(bench);
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.14, 0.72), mattressMat);
  mattress.position.set(0, 0.55, -2.35);
  add(mattress, false);
  localColliders.push({ cx: 0, cz: -2.35, w: 3.5, d: 0.95, minY: 0, maxY: 0.62 });

  // vaso sanitário no canto
  const toiletBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.45, 0.55), white);
  toiletBase.position.set(2.35, 0.225, -2.45);
  add(toiletBase);
  const toiletTank = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.5, 0.18), white);
  toiletTank.position.set(2.35, 0.62, -2.72);
  add(toiletTank, false);
  localColliders.push({ cx: 2.35, cz: -2.45, w: 0.5, d: 0.62, minY: 0, maxY: 0.6 });

  // pia pequena na parede
  const basin = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.16, 0.45), white);
  basin.position.set(-2.3, 0.86, -2.7);
  add(basin, false);
  const tap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.28, 8), metal);
  tap.position.set(-2.3, 1.05, -2.6);
  add(tap, false);

  // banco de metal fixo na parede lateral
  const sideBench = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 2.4), darkMetal);
  sideBench.position.set(-2.55, 0.21, 0.6);
  add(sideBench);
  localColliders.push({ cx: -2.55, cz: 0.6, w: 0.62, d: 2.5, minY: 0, maxY: 0.5 });

  // ralo + manchas no chão
  const drain = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.02, 12), darkMetal);
  drain.position.set(0.9, 0.006, 0.9);
  add(drain, false);

  // placa "CADEIA" na parede dos fundos
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 256;
  signCanvas.height = 96;
  const sctx = signCanvas.getContext('2d');
  sctx.fillStyle = '#2a2d30';
  sctx.fillRect(0, 0, 256, 96);
  sctx.strokeStyle = '#c9ced3';
  sctx.lineWidth = 5;
  sctx.strokeRect(6, 6, 244, 84);
  sctx.fillStyle = '#e7ebee';
  sctx.font = 'bold 46px sans-serif';
  sctx.textAlign = 'center';
  sctx.textBaseline = 'middle';
  sctx.fillText('CADEIA', 128, 50);
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 0.68),
    new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false })
  );
  sign.position.set(0, 2.0, -ROOM_D / 2 + 0.12);
  add(sign, false);

  // ---------- iluminação ----------
  const ceilLamp = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.32, 0.08, 12),
    new THREE.MeshStandardMaterial({ color: 0xfff1cf, emissive: 0xffd79a, emissiveIntensity: 1.4, roughness: 0.5 })
  );
  ceilLamp.position.set(0, ROOM_H - 0.1, 0);
  add(ceilLamp, false);

  const cellLight = new THREE.PointLight(0xffd7a0, 9, 12, 2);
  cellLight.position.set(0, ROOM_H - 0.35, 0);
  group.add(cellLight);

  const corridorLight = new THREE.PointLight(0xbcd2ff, 7, 14, 2);
  corridorLight.position.set(0, 2.3, frontZ + 1.4);
  group.add(corridorLight);

  const state = {
    group,
    blockers,
    colliders: [],
    floorY: JAIL_Y + 0.07,
    active: false,
    spawn: { x: 0, y: JAIL_Y + 0.07, z: 0.8 },
    flickerT: 0,
  };

  state.open = (x, z) => {
    state.active = true;
    group.visible = true;
    group.position.set(x, JAIL_Y, z);
    state.spawn.x = x;
    state.spawn.z = z + 0.8;

    state.colliders.length = 0;
    for (const c of localColliders) {
      state.colliders.push(makeAABB(
        x + c.cx,
        z + c.cz,
        c.w, c.d,
        JAIL_Y + c.minY,
        JAIL_Y + c.maxY
      ));
    }
  };

  state.close = () => {
    state.active = false;
    group.visible = false;
  };

  state.update = (dt) => {
    if (!state.active) return;
    state.flickerT += dt;
    const flicker = Math.sin(state.flickerT * 11.3) * 0.7 + Math.sin(state.flickerT * 3.7) * 0.5;
    cellLight.intensity = 9 + flicker;
  };

  return state;
}
