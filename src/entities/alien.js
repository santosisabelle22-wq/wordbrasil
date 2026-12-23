import * as THREE from 'three';
import { clamp, rand } from '../utils.js';
import { createHuman } from './human.js';

const ALIEN_COLOR = '#6bcf6b';
const ALIEN_SKIN = '#7fdc7a';

function makeAlienHuman() {
  const h = createHuman({
    shirt: '#3a7a3a',
    pants: '#274227',
    skin: ALIEN_SKIN,
    hair: '#2a5a2a',
    eyeColor: '#111111',
    shoes: '#1f2a1f',
    hairStyle: 'careca',
    accessory: 'none',
  });
  // olhos maiores/alien
  for (const eye of h.head.userData?.eyes || []) {
    if (eye && eye.scale) eye.scale.set(1.6, 1.6, 1.6);
  }
  return h;
}

export class Alien {
  constructor(scene, pos) {
    this.human = makeAlienHuman();
    this.group = this.human.group;
    this.baseY = Number.isFinite(pos.y) ? pos.y : 0.07;
    this.group.position.set(pos.x, this.baseY, pos.z);
    // leve brilho alien
    this.group.traverse(m => { if (m.isMesh && m.material) { m.material = m.material.clone(); m.material.emissive = new THREE.Color(0x163a16); m.material.emissiveIntensity = 0.25; } });
    scene.add(this.group);

    this.position = this.group.position;
    this.radius = 0.38;
    this.hp = 5;
    this.dead = false;
    this.deathT = 0;
    this.speed = rand(1.2, 1.8);
    this.attackCd = 0;
    this.hitFlash = 0;
    this.phase = Math.random() * Math.PI * 2;
    this.bloodParts = [];
    this._scene = scene;
  }

  takeDamage(amount = 1) {
    if (this.dead) return false;
    this.hp -= amount;
    this.hitFlash = 0.18;
    this._spawnBlood(6, 0.7);
    if (this.hp <= 0) {
      this.hp = 0;
      this.dead = true;
      this.deathT = 0;
      this._spawnBlood(18, 1.4);
      // deita no chão
      this.group.rotation.x = -Math.PI / 2;
      this.group.position.y = this.baseY + 0.11;
      return true;
    }
    return false;
  }

  _spawnBlood(count, spread) {
    const geo = new THREE.SphereGeometry(0.05, 6, 6);
    const mat = new THREE.MeshStandardMaterial({ color: 0x7a1012, roughness: 0.6, metalness: 0.1 });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(this.position);
      m.position.y = this.baseY + 0.8 + Math.random() * 0.6;
      m.userData.vel = new THREE.Vector3((Math.random()-0.5)*spread, 0.8 + Math.random()*1.2, (Math.random()-0.5)*spread);
      m.userData.life = 1.2 + Math.random()*0.8;
      this._scene.add(m);
      this.bloodParts.push(m);
    }
    // mancha no chão
    const decalGeo = new THREE.CircleGeometry(0.18 + Math.random()*0.18, 10);
    const decalMat = new THREE.MeshBasicMaterial({ color: 0x6d0d10, transparent: true, opacity: 0.75, depthWrite: false });
    const decal = new THREE.Mesh(decalGeo, decalMat);
    decal.rotation.x = -Math.PI / 2;
    decal.position.set(this.position.x + (Math.random()-0.5)*0.4, this.baseY - 0.04, this.position.z + (Math.random()-0.5)*0.4);
    decal.userData.life = 20;
    decal.userData.isDecal = true;
    this._scene.add(decal);
    this.bloodParts.push(decal);
  }

  update(dt, playerPos) {
    // atualiza sangue
    for (let i = this.bloodParts.length - 1; i >= 0; i--) {
      const p = this.bloodParts[i];
      p.userData.life -= dt;
      if (p.userData.isDecal) {
        if (p.userData.life < 2) p.material.opacity = Math.max(0, (p.userData.life/2)*0.75);
        if (p.userData.life <= 0) { this._scene.remove(p); p.geometry.dispose(); p.material.dispose(); this.bloodParts.splice(i,1); }
        continue;
      }
      p.userData.vel.y -= 4 * dt;
      p.position.addScaledVector(p.userData.vel, dt);
      const floor = (this.baseY || 0.07) - 0.04;
      if (p.position.y < floor) { p.position.y = floor; p.userData.vel.set(0,0,0); }
      if (p.userData.life <= 0) { this._scene.remove(p); p.geometry.dispose(); p.material.dispose(); this.bloodParts.splice(i,1); }
    }

    if (this.dead) {
      this.deathT += dt;
      // fade out depois de um tempo
      if (this.deathT > 18) {
        this.group.visible = false;
      }
      return;
    }

    const dx = playerPos.x - this.position.x;
    const dz = playerPos.z - this.position.z;
    const dist = Math.hypot(dx, dz) || 1;
    const nx = dx / dist;
    const nz = dz / dist;

    if (dist > 1.2) {
      this.position.x += nx * this.speed * dt;
      this.position.z += nz * this.speed * dt;
      this.group.rotation.y = Math.atan2(nx, nz);
      // animação simples
      this.phase += dt * 8;
      const swing = Math.sin(this.phase) * 0.6;
      if (this.human.legs?.[0]) this.human.legs[0].rotation.x = swing;
      if (this.human.legs?.[1]) this.human.legs[1].rotation.x = -swing;
      if (this.human.arms?.[0]) this.human.arms[0].rotation.x = -swing * 0.8;
      if (this.human.arms?.[1]) this.human.arms[1].rotation.x = swing * 0.8;
    } else {
      // ataque corpo a corpo
      this.attackCd -= dt;
      this.phase += dt * 10;
      const punch = Math.max(0, Math.sin(this.phase)) * 0.8;
      if (this.human.arms?.[0]) this.human.arms[0].rotation.x = -1.2 - punch;
      if (this.human.arms?.[1]) this.human.arms[1].rotation.x = -1.2 - punch;
    }

    // flash de dano
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    const k = this.hitFlash > 0 ? 1 : 0;
    this.group.traverse(m => { if (m.isMesh && m.material && m.material.emissive) { m.material.emissive.setHex(k ? 0x661111 : 0x163a16); m.material.emissiveIntensity = k ? 0.9 : 0.25; } });
  }

  canAttack() {
    return !this.dead && this.attackCd <= 0;
  }
  didAttack() { this.attackCd = 1.0; }

  dispose() {
    this._scene.remove(this.group);
    for (const p of this.bloodParts) { this._scene.remove(p); p.geometry?.dispose?.(); p.material?.dispose?.(); }
    this.bloodParts.length = 0;
  }
}

export function spawnAliens(scene, around, count = 6) {
  const aliens = [];
  const baseY = Number.isFinite(around.y) ? around.y : 0.07;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const r = 10 + Math.random() * 10;
    aliens.push(new Alien(scene, { x: around.x + Math.cos(a) * r, y: baseY, z: around.z + Math.sin(a) * r }));
  }
  return aliens;
}
