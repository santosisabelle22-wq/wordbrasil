import * as THREE from 'three';
import { angleLerp, rand, pick } from '../utils.js';

const CAR_COLORS = ['#e8e4da', '#c9ccd1', '#8a2f2b', '#2f4f7a', '#26262a', '#b58b4a', '#4d7a5f'];

function makeCar(color) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1b2b33, roughness: 0.15, metalness: 0.6 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.8 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.5, 3.9), bodyMat);
  body.position.y = 0.55;
  g.add(body);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.55, 1.95), bodyMat);
  cabin.position.set(0, 0.98, -0.18);
  g.add(cabin);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.42, 0.06), glassMat);
  windshield.position.set(0, 1.0, 0.83);
  windshield.rotation.x = -0.35;
  g.add(windshield);

  const rearGlass = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.4, 0.06), glassMat);
  rearGlass.position.set(0, 1.0, -1.18);
  rearGlass.rotation.x = 0.35;
  g.add(rearGlass);

  const sideGlassR = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 1.5), glassMat);
  sideGlassR.position.set(0.81, 0.99, -0.15);
  g.add(sideGlassR);
  const sideGlassL = sideGlassR.clone();
  sideGlassL.position.x = -0.81;
  g.add(sideGlassL);

  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheels = [];
  for (const [wx, wz] of [[-0.82, 1.28], [0.82, 1.28], [-0.82, -1.28], [0.82, -1.28]]) {
    const wheel = new THREE.Mesh(wheelGeo, darkMat);
    wheel.position.set(wx, 0.33, wz);
    g.add(wheel);
    wheels.push(wheel);
  }

  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff4cf, emissive: 0xffeec2, emissiveIntensity: 0.2, roughness: 0.3 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x8f1f18, emissive: 0xff3322, emissiveIntensity: 0.35, roughness: 0.4 });
  for (const dx of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.06), headMat);
    hl.position.set(dx, 0.62, 1.96);
    g.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.06), tailMat);
    tl.position.set(dx, 0.62, -1.96);
    g.add(tl);
  }

  // faróis acesos à noite
  return { group: g, wheels, headMat, tailMat };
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
  }

  setNight(f) {
    this.night = f;
    for (const car of this.cars) {
      car.headMat.emissiveIntensity = 0.15 + f * 1.8;
      car.tailMat.emissiveIntensity = 0.3 + f * 0.7;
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

      const spin = (car.speed * dt) / 0.32;
      for (const w of car.wheels) w.rotation.x += spin;
    }
  }
}
