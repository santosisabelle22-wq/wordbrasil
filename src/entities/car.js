import { CONFIG } from '../config.js';
import { clamp, damp, moveWithCollision } from '../utils.js';
import { makeCar } from './traffic.js';

// Carro pessoal do jogador: dirigível, com faróis que acendem à noite.
export class PlayerCar {
  constructor(scene, spawn) {
    const spec = makeCar('#b4382c', { parked: false });
    this.group = spec.group;
    this.wheels = spec.wheels;
    this.headMat = spec.headMat;
    this.tailMat = spec.tailMat;
    this.beamMat = spec.beamMat;
    this.position = this.group.position;
    this.radius = CONFIG.car.radius;
    this.night = 0;
    this.reset(spawn);
    scene.add(this.group);
  }

  reset(spawn) {
    this.position.set(spawn.x, 0.02, spawn.z);
    this.heading = spawn.rot ?? 0;
    this.group.rotation.set(0, this.heading, 0);
    this.speed = 0;
    this.steerVisual = 0;
    this.wheelSpin = 0;
  }

  setNight(f) {
    this.night = f;
    if (this.headMat) this.headMat.emissiveIntensity = 0.2 + f * 2.6;
    if (this.tailMat) this.tailMat.emissiveIntensity = 0.3 + f * 1.0;
    if (this.beamMat) this.beamMat.opacity = f * 0.32;
  }

  update(dt, controls, colliders) {
    const cfg = CONFIG.car;
    const throttle = controls.forward;

    if (throttle > 0) {
      this.speed += cfg.accel * dt;
    } else if (throttle < 0) {
      // freia primeiro; se já parou, engata a ré
      if (this.speed > 0.2) this.speed -= cfg.brake * dt;
      else this.speed -= cfg.accel * 0.7 * dt;
    } else {
      const drag = cfg.drag * dt;
      if (Math.abs(this.speed) <= drag) this.speed = 0;
      else this.speed -= Math.sign(this.speed) * drag;
    }
    this.speed = clamp(this.speed, -cfg.reverseSpeed, cfg.maxSpeed);

    const steer = -controls.strafe;
    const speedRatio = clamp(Math.abs(this.speed) / 4.5, 0, 1);
    this.heading += steer * cfg.steer * dt * (0.28 + speedRatio * 0.72) * (this.speed < -0.1 ? -1 : 1);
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
      1.6
    );

    const moved = Math.hypot(this.position.x - prevX, this.position.z - prevZ);
    const expected = Math.abs(this.speed * dt);
    if (expected > 0.0001 && moved < expected * 0.35) this.speed *= 0.12;

    this.steerVisual = damp(this.steerVisual, steer * 0.42, 8, dt);
    this.wheelSpin += (this.speed * dt) / 0.35;
    for (let i = 0; i < this.wheels.length; i++) {
      const wheel = this.wheels[i];
      wheel.rotation.x = this.wheelSpin;
      wheel.rotation.y = i < 2 ? this.steerVisual : 0;
    }

    if (this.tailMat) {
      this.tailMat.emissiveIntensity = 0.3 + this.night * 1.0 + (throttle < 0 ? 2.6 : 0);
    }
  }

  get kmh() {
    return Math.round(Math.abs(this.speed) * 3.6);
  }
}
