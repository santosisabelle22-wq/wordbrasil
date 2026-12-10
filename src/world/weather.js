import * as THREE from 'three';
import { rand } from '../utils.js';

// Chuva dinâmica: partículas em volta do jogador + ciclo de clima
export class Weather {
  constructor(scene) {
    this.scene = scene;
    this.active = false;
    this.intensity = 0;
    this.timer = rand(25, 70);
    this.countdown = rand(45, 120);

    const count = 2400;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = rand(-34, 34);
      positions[i * 3 + 1] = rand(0, 26);
      positions[i * 3 + 2] = rand(-34, 34);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    this.material = new THREE.PointsMaterial({
      color: 0xbcd4e3,
      size: 0.055,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.visible = false;
    scene.add(this.points);
  }

  // retorna true quando o estado do clima muda
  update(dt, playerPos) {
    this.countdown -= dt;
    let changed = false;
    if (this.countdown <= 0) {
      this.active = !this.active;
      this.countdown = this.active ? rand(50, 110) : rand(90, 240);
      changed = true;
    }

    this.intensity += ((this.active ? 1 : 0) - this.intensity) * Math.min(1, dt * 0.6);
    this.points.visible = this.intensity > 0.02;
    this.material.opacity = this.intensity * 0.65;

    if (this.points.visible) {
      this.points.position.set(playerPos.x, 0, playerPos.z);
      const pos = this.points.geometry.attributes.position;
      const arr = pos.array;
      const fall = (18 + this.intensity * 8) * dt;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= fall;
        arr[i] += dt * 1.6;
        if (arr[i + 1] < -0.5) {
          arr[i + 1] = rand(20, 26);
          arr[i] = rand(-34, 34);
          arr[i + 2] = rand(-34, 34);
        }
        if (arr[i] > 34) arr[i] = -34;
      }
      pos.needsUpdate = true;
    }
    return changed;
  }
}
