import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { moveWithCollision, clamp, angleLerp } from '../utils.js';
import { createHuman } from './human.js';

export class Player {
  constructor(scene, spawn) {
    this.human = createHuman({
      shirt: '#2f7a55',
      pants: '#33415c',
      skin: '#c48b60',
      hair: '#241812',
    });
    this.group = this.human.group;
    this.group.position.copy(spawn);
    scene.add(this.group);

    this.position = this.group.position;
    this.velocity = new THREE.Vector3();
    this.radius = CONFIG.player.radius;
    this.height = CONFIG.player.height;
    this.vy = 0;
    this.onGround = true;
    this.floorY = 0.07;
    this.riding = false;
    this.walkPhase = 0;
    this.speedFactor = 1;
    this.facing = 0;
    this.idleTime = 0;
  }

  jump() {
    if (this.onGround && !this.riding) {
      this.vy = CONFIG.player.jump;
      this.onGround = false;
    }
  }

  setShirt(color) {
    this.human.setShirt(color);
  }

  teleport(x, y, z) {
    this.position.set(x, y, z);
    this.velocity.set(0, 0, 0);
    this.vy = 0;
  }

  update(dt, controls, cameraYaw, colliders) {
    if (this.riding) {
      this.animate(dt, 0, true);
      return;
    }

    const forward = new THREE.Vector3(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
    const right = new THREE.Vector3(-forward.z, 0, forward.x);
    const wish = new THREE.Vector3()
      .addScaledVector(forward, controls.forward)
      .addScaledVector(right, controls.strafe);

    const moving = wish.lengthSq() > 0.0001;
    if (moving) wish.normalize();

    const baseSpeed = (controls.run ? CONFIG.player.run : CONFIG.player.walk) * this.speedFactor;
    const targetX = wish.x * baseSpeed;
    const targetZ = wish.z * baseSpeed;
    const lambda = moving ? CONFIG.player.accel : CONFIG.player.friction;
    const k = 1 - Math.exp(-lambda * dt);
    this.velocity.x += (targetX - this.velocity.x) * k;
    this.velocity.z += (targetZ - this.velocity.z) * k;

    if (Math.abs(this.velocity.x) < 0.01) this.velocity.x = 0;
    if (Math.abs(this.velocity.z) < 0.01) this.velocity.z = 0;

    moveWithCollision(this.position, this.velocity.x * dt, this.velocity.z * dt, colliders, this.radius, this.height);

    // gravidade / pulo (piso dinâmico: rua ou interior)
    this.vy -= CONFIG.player.gravity * dt;
    this.position.y += this.vy * dt;
    if (this.position.y <= this.floorY) {
      this.position.y = this.floorY;
      this.vy = 0;
      this.onGround = true;
    }

    // orientação
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    if (speed > 0.25) {
      const target = Math.atan2(this.velocity.x, this.velocity.z);
      this.facing = angleLerp(this.facing, target, 1 - Math.exp(-11 * dt));
    }
    this.group.rotation.y = this.facing;

    this.animate(dt, speed, false);
    this.speed = speed;
  }

  animate(dt, speed, riding) {
    const h = this.human;
    const moveT = clamp(speed / 4.2, 0, 1.2);
    this.idleTime += dt;

    if (riding) {
      h.legs[0].rotation.x = -1.15;
      h.legs[1].rotation.x = -1.0;
      h.arms[0].rotation.x = -0.55;
      h.arms[1].rotation.x = -0.55;
      h.torso.rotation.x = 0.16;
      h.head.rotation.x = -0.05;
      return;
    }

    if (!this.onGround) {
      h.legs[0].rotation.x += (-0.55 - h.legs[0].rotation.x) * Math.min(1, dt * 12);
      h.legs[1].rotation.x += (0.35 - h.legs[1].rotation.x) * Math.min(1, dt * 12);
      h.arms[0].rotation.x += (-1.15 - h.arms[0].rotation.x) * Math.min(1, dt * 10);
      h.arms[1].rotation.x += (-1.15 - h.arms[1].rotation.x) * Math.min(1, dt * 10);
      h.torso.rotation.x = 0.08;
      h.torso.position.y = 1.18;
      return;
    }

    if (moveT > 0.04) {
      this.walkPhase += dt * (5.2 + speed * 1.5);
      const swing = Math.sin(this.walkPhase) * 0.62 * moveT;
      h.legs[0].rotation.x = swing;
      h.legs[1].rotation.x = -swing;
      h.arms[0].rotation.x = -swing * 0.75;
      h.arms[1].rotation.x = swing * 0.75;
      h.torso.rotation.x = moveT * 0.07;
      h.torso.position.y = 1.18 + Math.abs(Math.sin(this.walkPhase)) * 0.02 * moveT;
      h.head.rotation.x = -moveT * 0.04;
    } else {
      const k = Math.min(1, dt * 10);
      h.legs[0].rotation.x += (0 - h.legs[0].rotation.x) * k;
      h.legs[1].rotation.x += (0 - h.legs[1].rotation.x) * k;
      h.arms[0].rotation.x += (0 - h.arms[0].rotation.x) * k;
      h.arms[1].rotation.x += (0 - h.arms[1].rotation.x) * k;
      h.torso.rotation.x += (0 - h.torso.rotation.x) * k;
      h.head.rotation.x += (0 - h.head.rotation.x) * k;
      const breathe = Math.sin(this.idleTime * 1.7) * 0.008;
      h.torso.position.y = 1.18 + breathe;
      h.arms[0].rotation.z = 0.04 + breathe;
      h.arms[1].rotation.z = -0.04 - breathe;
    }
  }
}
