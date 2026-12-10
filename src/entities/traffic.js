import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { angleLerp, rand, pick } from '../utils.js';

const CAR_COLORS = [
  '#e8e4da', '#c9ccd1', '#8a2f2b', '#2f4f7a', '#26262a',
  '#b58b4a', '#4d7a5f', '#d8cfc0', '#6d7480',
];

// materiais compartilhados (economia de draw calls / memória)
const TIRE_MAT = new THREE.MeshStandardMaterial({ color: 0x101113, roughness: 0.95, metalness: 0.02 });
const TRIM_MAT = new THREE.MeshStandardMaterial({ color: 0x191b1d, roughness: 0.55, metalness: 0.35 });
const GLASS_MAT = new THREE.MeshPhysicalMaterial({
  color: 0x0a151b, roughness: 0.04, metalness: 0.4,
  clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.7,
});
const PLATE_MAT = new THREE.MeshStandardMaterial({ color: 0xe8e8e0, roughness: 0.5 });

// geometrias compartilhadas
const BODY_GEO = new RoundedBoxGeometry(1.82, 0.62, 4.05, 3, 0.2);
const HOOD_GEO = new RoundedBoxGeometry(1.7, 0.16, 1.02, 2, 0.07);
const TRUNK_GEO = new RoundedBoxGeometry(1.7, 0.14, 0.82, 2, 0.06);
const CABIN_GEO = new RoundedBoxGeometry(1.6, 0.64, 2.04, 3, 0.18);
const ROOF_GEO = new RoundedBoxGeometry(1.46, 0.1, 1.5, 2, 0.05);
const BUMPER_GEO = new RoundedBoxGeometry(1.86, 0.2, 0.28, 2, 0.07);
const MIRROR_GEO = new RoundedBoxGeometry(0.16, 0.11, 0.2, 2, 0.04);
const LIGHT_GEO = new RoundedBoxGeometry(0.44, 0.14, 0.07, 2, 0.03);
const TAIL_GEO = new RoundedBoxGeometry(0.4, 0.14, 0.07, 2, 0.03);
const PLATE_GEO = new THREE.BoxGeometry(0.44, 0.13, 0.025);
const WHEEL_GEO = new THREE.CylinderGeometry(0.35, 0.35, 0.26, 18);
WHEEL_GEO.rotateZ(Math.PI / 2);

let RIM_MAT = null;
function rimMaterial() {
  if (RIM_MAT) return RIM_MAT;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#141517';
  ctx.fillRect(0, 0, 128, 128);
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  g.addColorStop(0, '#cfd4d8');
  g.addColorStop(0.55, '#9aa1a6');
  g.addColorStop(1, '#6c7276');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(64, 64, 56, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#202326';
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(64, 64);
    ctx.arc(64, 64, 56, a, a + 0.42);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#dfe3e6';
  ctx.beginPath();
  ctx.arc(64, 64, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8f9599';
  ctx.beginPath();
  ctx.arc(64, 64, 6, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  RIM_MAT = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.38, metalness: 0.75, envMapIntensity: 1.4 });
  return RIM_MAT;
}

let BEAM_TEX = null;
function beamTexture() {
  if (BEAM_TEX) return BEAM_TEX;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 24, 4, 64, 40, 150);
  g.addColorStop(0, 'rgba(255, 244, 214, 0.9)');
  g.addColorStop(0.35, 'rgba(255, 232, 172, 0.4)');
  g.addColorStop(1, 'rgba(255, 226, 160, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  BEAM_TEX = tex;
  return tex;
}

export function makeCar(color, opts = {}) {
  const g = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.3,
    metalness: 0.5,
    clearcoat: 1,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.15,
  });

  const body = new THREE.Mesh(BODY_GEO, paint);
  body.position.y = 0.64;
  g.add(body);

  const hood = new THREE.Mesh(HOOD_GEO, paint);
  hood.position.set(0, 0.93, 1.42);
  hood.rotation.x = -0.03;
  g.add(hood);

  const trunk = new THREE.Mesh(TRUNK_GEO, paint);
  trunk.position.set(0, 0.92, -1.5);
  trunk.rotation.x = 0.035;
  g.add(trunk);

  const cabin = new THREE.Mesh(CABIN_GEO, GLASS_MAT);
  cabin.position.set(0, 1.08, -0.12);
  g.add(cabin);

  const roof = new THREE.Mesh(ROOF_GEO, paint);
  roof.position.set(0, 1.42, -0.15);
  g.add(roof);

  // colunas A e B
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.09), paint);
    pillar.position.set(side * 0.795, 1.13, -0.16);
    g.add(pillar);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.22), TRIM_MAT);
    handle.position.set(side * 0.916, 0.92, -0.05);
    g.add(handle);
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 2.5), TRIM_MAT);
    skirt.position.set(side * 0.9, 0.42, 0);
    g.add(skirt);
    const mirror = new THREE.Mesh(MIRROR_GEO, paint);
    mirror.position.set(side * 0.95, 1.14, 0.72);
    g.add(mirror);
  }

  // para-choques
  for (const z of [2.02, -2.02]) {
    const bumper = new THREE.Mesh(BUMPER_GEO, TRIM_MAT);
    bumper.position.set(0, 0.52, z);
    g.add(bumper);
    const plate = new THREE.Mesh(PLATE_GEO, PLATE_MAT);
    plate.position.set(0, 0.6, z > 0 ? z + 0.14 : z - 0.14);
    g.add(plate);
  }
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.17, 0.05), TRIM_MAT);
  grille.position.set(0, 0.73, 2.045);
  g.add(grille);

  // faróis e lanternas
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff6d8, emissive: 0xffe9b0, emissiveIntensity: 0.2,
    roughness: 0.22, metalness: 0.05,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0x7a1a13, emissive: 0xff2a18, emissiveIntensity: 0.3, roughness: 0.32,
  });
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(LIGHT_GEO, headMat);
    hl.position.set(side * 0.56, 0.8, 2.03);
    g.add(hl);
    const tl = new THREE.Mesh(TAIL_GEO, tailMat);
    tl.position.set(side * 0.6, 0.82, -2.03);
    g.add(tl);
  }

  // rodas (pneu + aro com textura)
  const wheels = [];
  const wheelMats = [TIRE_MAT, rimMaterial(), rimMaterial()];
  for (const [wx, wz] of [[-0.86, 1.3], [0.86, 1.3], [-0.86, -1.3], [0.86, -1.3]]) {
    const wheel = new THREE.Mesh(WHEEL_GEO, wheelMats);
    wheel.position.set(wx, 0.35, wz);
    wheel.castShadow = true;
    wheel.receiveShadow = true;
    g.add(wheel);
    wheels.push(wheel);
  }

  // poço de luz dos faróis (visível à noite)
  let beamMat = null;
  if (!opts.parked) {
    beamMat = new THREE.MeshBasicMaterial({
      map: beamTexture(), color: 0xffe9bd, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 8), beamMat);
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(0, 0.06, 3.9);
    g.add(beam);
  }

  g.traverse((m) => {
    if (m.isMesh) {
      m.castShadow = m.material !== beamMat;
      m.receiveShadow = true;
    }
  });
  // o plano de luz não projeta sombra
  if (beamMat) g.children[g.children.length - 1].castShadow = false;

  return { group: g, wheels, headMat, tailMat, beamMat };
}

export class Traffic {
  constructor(scene, routes) {
    this.cars = [];
    this.night = 0;
    for (const route of routes) {
      const pts = route.points;
      const segs = [];
      let total = 0;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        segs.push({ a, b, len, start: total });
        total += len;
      }
      for (let c = 0; c < route.cars; c++) {
        const car = makeCar(pick(CAR_COLORS));
        const speed = route.speed * rand(0.82, 1.15);
        car.group.position.set(pts[0].x, 0.02, pts[0].z);
        car.group.scale.setScalar(rand(0.95, 1.08));
        scene.add(car.group);
        this.cars.push({
          ...car,
          segs,
          total,
          s: (c / route.cars) * total + rand(-4, 4),
          speed,
          heading: 0,
        });
      }
    }
    this.setNight(0);
  }

  setNight(f) {
    this.night = f;
    for (const car of this.cars) {
      car.headMat.emissiveIntensity = 0.2 + f * 2.6;
      car.tailMat.emissiveIntensity = 0.3 + f * 1.0;
      if (car.beamMat) car.beamMat.opacity = f * 0.32;
    }
  }

  update(dt) {
    for (const car of this.cars) {
      car.s = (car.s + car.speed * dt) % car.total;
      if (car.s < 0) car.s += car.total;

      let seg = car.segs[0];
      for (const s of car.segs) {
        if (car.s >= s.start && car.s < s.start + s.len) { seg = s; break; }
      }
      const t = (car.s - seg.start) / seg.len;
      const x = seg.a.x + (seg.b.x - seg.a.x) * t;
      const z = seg.a.z + (seg.b.z - seg.a.z) * t;
      car.group.position.set(x, 0.02, z);

      const target = Math.atan2(seg.b.x - seg.a.x, seg.b.z - seg.a.z);
      car.heading = angleLerp(car.heading, target, 1 - Math.exp(-7 * dt));
      car.group.rotation.y = car.heading;

      const spin = (car.speed * dt) / 0.35;
      for (const w of car.wheels) w.rotation.x += spin;
    }
  }
}
