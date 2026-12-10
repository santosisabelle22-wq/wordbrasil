import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { clamp, damp, moveWithCollision } from '../utils.js';

function tubeBetween(a, b, radius, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 7), mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  return mesh;
}

export class Bike {
  constructor(scene, spawn) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.lean = new THREE.Group();
    this.group.add(this.lean);
    this.heading = spawn.rot ?? 0;
    this.speed = 0;
    this.radius = CONFIG.bike.radius;
    this.position = this.group.position;
    this.group.position.set(spawn.x, 0.02, spawn.z);
    this.group.rotation.y = this.heading;

    const metal = new THREE.MeshStandardMaterial({ color: 0x1d6b4f, roughness: 0.35, metalness: 0.55 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1b1c1e, roughness: 0.85 });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.95 });

    const rear = new THREE.Vector3(0, 0.33, -0.55);
    const front = new THREE.Vector3(0, 0.33, 0.65);
    const bottom = new THREE.Vector3(0, 0.5, -0.05);
    const seat = new THREE.Vector3(0, 0.98, -0.3);
    const head = new THREE.Vector3(0, 1.04, 0.42);

    this.lean.add(tubeBetween(rear, seat, 0.028, metal));
    this.lean.add(tubeBetween(seat, bottom, 0.03, metal));
    this.lean.add(tubeBetween(bottom, head, 0.034, metal));
    this.lean.add(tubeBetween(seat, head, 0.03, metal));
    this.lean.add(tubeBetween(bottom, rear, 0.024, metal));
    this.lean.add(tubeBetween(head, front, 0.03, metal));

    // guidão
    this.lean.add(tubeBetween(new THREE.Vector3(-0.3, 1.06, 0.42), new THREE.Vector3(0.3, 1.06, 0.42), 0.022, dark));
    for (const dx of [-0.3, 0.3]) {
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 8), rubber);
      grip.rotation.z = Math.PI / 2;
      grip.position.set(dx, 1.06, 0.42);
      this.lean.add(grip);
    }

    // selim
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.38), dark);
    saddle.position.set(0, 1.0, -0.31);
    saddle.castShadow = true;
    this.lean.add(saddle);

    // pedais / coroa
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 14), dark);
    ring.rotation.z = Math.PI / 2;
    ring.position.copy(bottom);
    this.lean.add(ring);
    for (const dx of [-0.18, 0.18]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.05), dark);
      arm.position.set(dx, bottom.y, bottom.z);
      this.lean.add(arm);
    }

    // rodas
    const wheelGeo = new THREE.TorusGeometry(0.34, 0.045, 8, 20);
    wheelGeo.rotateY(Math.PI / 2);
    const rimGeo = new THREE.TorusGeometry(0.3, 0.012, 6, 18);
    rimGeo.rotateY(Math.PI / 2);
    const spokeGeo = new THREE.BoxGeometry(0.008, 0.6, 0.008);
    this.wheels = [];
    for (const z of [-0.55, 0.65]) {
      const wheelGroup = new THREE.Group();
      wheelGroup.position.set(0, 0.34, z);
      const tire = new THREE.Mesh(wheelGeo, rubber);
      tire.castShadow = true;
      wheelGroup.add(tire);
      const rim = new THREE.Mesh(rimGeo, metal);
      wheelGroup.add(rim);
      for (let s = 0; s < 6; s++) {
        const spoke = new THREE.Mesh(spokeGeo, metal);
        spoke.rotation.x = (s / 6) * Math.PI;
        wheelGroup.add(spoke);
      }
      this.lean.add(wheelGroup);
      this.wheels.push(wheelGroup);
    }

    // descanso
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 0.04), dark);
    stand.position.set(0.14, 0.2, -0.2);
    stand.rotation.z = 0.35;
    this.lean.add(stand);

    this.group.traverse((m) => {
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });

    scene.add(this.group);
    this.wheelSpin = 0;
  }

  update(dt, controls, colliders) {
    const cfg = CONFIG.bike;
    if (controls.forward > 0) this.speed += cfg.accel * dt;
    else if (controls.forward < 0) this.speed -= cfg.brake * dt * 0.7;
    else {
      const drag = cfg.drag * dt;
      if (Math.abs(this.speed) <= drag) this.speed = 0;
      else this.speed -= Math.sign(this.speed) * drag;
    }
    this.speed = clamp(this.speed, -2.2, cfg.maxSpeed);

    const steer = -controls.strafe;
    const speedRatio = clamp(Math.abs(this.speed) / 2.5, 0.18, 1);
    this.heading += steer * cfg.steer * dt * speedRatio * (this.speed < 0 ? -1 : 1);
    this.group.rotation.y = this.heading;

    const dirX = Math.sin(this.heading);
    const dirZ = Math.cos(this.heading);
    const prevX = this.position.x;
    const prevZ = this.position.z;
    moveWithCollision(
      this.position,
      dirX * this.speed * dt,
      dirZ * this.speed * dt,
      colliders,
      this.radius,
      1.2
    );
    const moved = Math.hypot(this.position.x - prevX, this.position.z - prevZ);
    const expected = Math.abs(this.speed * dt);
    if (expected > 0.0001 && moved < expected * 0.35) this.speed *= 0.15;

    this.lean.rotation.z = damp(this.lean.rotation.z, -steer * clamp(this.speed / cfg.maxSpeed, -1, 1) * 0.16, 8, dt);
    this.speed = clamp(this.speed, -2.2, cfg.maxSpeed);

    this.wheelSpin += (this.speed * dt) / 0.34;
    for (const w of this.wheels) w.rotation.x = this.wheelSpin;
  }
}
