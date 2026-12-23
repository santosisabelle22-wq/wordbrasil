import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { moveWithCollision, clamp, angleLerp } from '../utils.js';
import { createHuman } from './human.js';

const SWING_TIME = 0.42;
const BLOOD_COLOR = new THREE.Color(0x7a0d10);

// Zona do mar (Praia do Sol). A Ã¡gua visual fica em y ~0.012; a areia sobe atÃ© ~0.035.
const WATER_X_START = 206;   // a partir daqui jÃ¡ Ã© mar
const WATER_X_DEEP = 300;    // alÃ©m do limite do mundo (o clamp do jogo cuida)
const WATER_SURFACE_Y = 0.02;
const SWIM_FLOAT_Y = -0.55;  // posiÃ§Ã£o do personagem relativa Ã  superfÃ­cie (corpo submerso)
// Ãrea do cume do PÃ£o de AÃ§Ãºcar (plataforma alta, nÃ£o nada aqui).
const PAO_SUMMIT_X = 330;
const PAO_SUMMIT_Z = -210;
const PAO_SUMMIT_HALF = 14;

export class Player {
  constructor(scene, spawn, appearance = {}) {
    this.human = createHuman({
      shirt: appearance.shirt || '#2f7a55',
      pants: appearance.pants || '#33415c',
      skin: appearance.skin || '#c48b60',
      hair: appearance.hair || '#241812',
      eyeColor: appearance.eyeColor || '#2a1a12',
      shoes: appearance.shoes || '#24211f',
      hairStyle: appearance.hairStyle || 'curto',
      accessory: appearance.accessory || 'none',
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
    this.swimming = false;
    this.inWater = false;
    this.swimPhase = 0;

    // katana: fica na mÃ£o direita e sÃ³ Ã© usada para pescar (nunca em pessoas)
    this.swordSwing = 0;
    this.swordCooldown = 0;
    this.swordWasSwinging = false;
    this.katana = this.buildKatana();
    this.human.arms[1].add(this.katana);

    // AK-47 (evento alienÃ­gena)
    this.hasAk47 = false;
    this.weaponMode = 'katana'; // 'katana' | 'ak47'
    this.akCooldown = 0;
    this.akMuzzle = 0;
    this.ak47 = this.buildAk47();
    this.ak47.visible = false;
    this.human.arms[1].add(this.ak47);
  }

  buildKatana() {
    const katana = new THREE.Group();

    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0xdfe9f0, metalness: 0.92, roughness: 0.14, envMapIntensity: 1.7,
    });
    const edgeMat = new THREE.MeshStandardMaterial({
      color: 0xf7fbff, metalness: 0.7, roughness: 0.08,
    });
    this.bladeMats = [
      { mat: bladeMat, base: 0xdfe9f0 },
      { mat: edgeMat, base: 0xf7fbff },
    ];
    this.katanaBlood = 0;
    const handleMat = new THREE.MeshStandardMaterial({ color: 0x1d2430, roughness: 0.75 });
    const wrapMat = new THREE.MeshStandardMaterial({ color: 0x8d2f2f, roughness: 0.8 });
    const guardMat = new THREE.MeshStandardMaterial({ color: 0x2f3540, metalness: 0.85, roughness: 0.3 });

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.024, 0.22, 8), handleMat);
    handle.position.y = 0.02;
    katana.add(handle);

    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 5, 8), wrapMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.05 + i * 0.05;
      katana.add(ring);
    }

    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.018, 12), guardMat);
    guard.position.y = -0.1;
    katana.add(guard);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.9, 0.014), bladeMat);
    blade.position.y = -0.57;
    katana.add(blade);

    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.86, 0.017), edgeMat);
    edge.position.set(-0.026, -0.57, 0);
    katana.add(edge);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.12, 4), bladeMat);
    tip.position.y = -1.07;
    tip.rotation.x = Math.PI;
    tip.scale.z = 0.3;
    katana.add(tip);

    katana.position.set(0, -0.56, 0.03);
    katana.rotation.x = 0.12;
    katana.rotation.z = 0.05;

    katana.traverse((m) => {
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });

    return katana;
  }

  buildAk47() {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x7a4a2a, roughness: 0.8 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x2a2f33, roughness: 0.35, metalness: 0.75 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1a1d20, roughness: 0.5, metalness: 0.5 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.42), metal);
    body.position.set(0, -0.08, -0.08);
    g.add(body);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.42, 8), dark);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, -0.06, -0.45);
    g.add(barrel);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.14, 0.26), wood);
    stock.position.set(0, -0.1, 0.2);
    g.add(stock);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.08), wood);
    grip.position.set(0, 0.02, 0.02);
    grip.rotation.x = 0.25;
    g.add(grip);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.1), metal);
    mag.position.set(0, 0.06, -0.12);
    mag.rotation.x = -0.35;
    g.add(mag);
    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.04, 0.02), dark);
    sight.position.set(0, -0.15, -0.28);
    g.add(sight);

    // muzzle flash
    const flash = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), new THREE.MeshBasicMaterial({ color: 0xfff2a0, transparent: true, opacity: 0 }));
    flash.position.set(0, -0.06, -0.7);
    flash.name = 'muzzle';
    g.add(flash);

    g.position.set(0, -0.45, -0.05);
    g.rotation.x = -Math.PI / 2 + 0.2;
    g.rotation.z = 0.1;
    g.traverse(m => { if (m.isMesh) { m.castShadow = true; } });
    return g;
  }

  setWeaponMode(mode) {
    if (mode === 'ak47' && !this.hasAk47) return;
    this.weaponMode = mode;
    if (this.katana) this.katana.visible = !this.riding && this.weaponMode === 'katana';
    if (this.ak47) this.ak47.visible = !this.riding && this.weaponMode === 'ak47';
  }

  shootAk47() {
    if (!this.hasAk47 || this.weaponMode !== 'ak47' || this.akCooldown > 0 || this.riding) return false;
    this.akCooldown = 0.12;
    this.akMuzzle = 0.06;
    const muzzle = this.ak47?.getObjectByName('muzzle');
    if (muzzle) muzzle.material.opacity = 1;
    return true;
  }

  swingKatana() {
    if (this.riding || this.swordCooldown > 0) return false;
    this.swordSwing = SWING_TIME;
    this.swordCooldown = 0.55;
    return true;
  }

  // Deixa a lÃ¢mina manchada de sangue por alguns segundos apÃ³s abater peixe.
  bloodKatana() {
    this.katanaBlood = 3.0;
  }

  applySword(dt) {
    const h = this.human;
    const swinging = this.swordSwing > 0;
    const akMode = this.weaponMode === 'ak47' && this.hasAk47;

    if (akMode) {
      // pose de mira
      h.arms[1].rotation.x = -1.45;
      h.arms[1].rotation.z = -0.1;
      h.arms[0].rotation.x = -1.25;
      h.arms[0].rotation.z = 0.15;
      h.torso.rotation.y += (0 - h.torso.rotation.y) * Math.min(1, dt * 8);
      this.swordWasSwinging = false;
    } else if (swinging) {
      const t = 1 - this.swordSwing / SWING_TIME;
      const arc = Math.sin(Math.min(1, t / 0.8) * Math.PI);
      h.arms[1].rotation.x = -0.35 - arc * 2.15;
      h.arms[1].rotation.z = -0.5 * arc;
      h.torso.rotation.y = -0.32 * arc;
      this.swordWasSwinging = true;
    } else {
      if (this.swordWasSwinging) h.arms[1].rotation.z = 0;
      h.torso.rotation.y += (0 - h.torso.rotation.y) * Math.min(1, dt * 8);
      this.swordWasSwinging = false;
    }

    if (this.katana) this.katana.visible = !this.riding && !akMode;
    if (this.ak47) this.ak47.visible = !this.riding && akMode;

    // muzzle flash
    this.akMuzzle = Math.max(0, (this.akMuzzle || 0) - dt);
    const muzzle = this.ak47?.getObjectByName('muzzle');
    if (muzzle && muzzle.material) muzzle.material.opacity = this.akMuzzle > 0 ? 1 : 0;

    // sangue na lamina
    if (this.bladeMats) {
      if (this.katanaBlood > 0) this.katanaBlood = Math.max(0, this.katanaBlood - dt);
      const k = Math.min(1, this.katanaBlood / 3);
      for (const b of this.bladeMats) {
        b.mat.color.setHex(b.base).lerp(BLOOD_COLOR, k * 0.85);
      }
    }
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

  applyAppearance(character = {}) {
    if (!character) return;
    this.human.applyAppearance({
      shirt: character.shirt,
      pants: character.pants,
      skin: character.skin,
      hair: character.hair,
      eyeColor: character.eyeColor,
      shoes: character.shoes,
      hairStyle: character.hairStyle,
      accessory: character.accessory,
    });
  }

  teleport(x, y, z) {
    this.position.set(x, y, z);
    this.velocity.set(0, 0, 0);
    this.vy = 0;
  }

  update(dt, controls, cameraYaw, colliders) {
    this.swordCooldown = Math.max(0, this.swordCooldown - dt);
    this.swordSwing = Math.max(0, this.swordSwing - dt);
    this.akCooldown = Math.max(0, (this.akCooldown || 0) - dt);

    if (this.riding) {
      this.animate(dt, 0, true);
      this.applySword(dt);
      return;
    }

    // Detecta Ã¡gua: sÃ³ na praia, no nÃ­vel da rua (nÃ£o em interiores nem no cume do PÃ£o de AÃ§Ãºcar).
    const onStreetLevel = this.floorY > -1 && this.floorY < 5;
    const onPaoSummit = Math.abs(this.position.x - PAO_SUMMIT_X) < PAO_SUMMIT_HALF && Math.abs(this.position.z - PAO_SUMMIT_Z) < PAO_SUMMIT_HALF;
    const waterZone = onStreetLevel && !onPaoSummit && this.position.x > WATER_X_START && this.position.x < WATER_X_DEEP;
    this.inWater = waterZone;

    const forward = new THREE.Vector3(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
    const right = new THREE.Vector3(-forward.z, 0, forward.x);
    const wish = new THREE.Vector3()
      .addScaledVector(forward, controls.forward)
      .addScaledVector(right, controls.strafe);

    const moving = wish.lengthSq() > 0.0001;
    if (moving) wish.normalize();

    if (waterZone) {
      // Nadar: movimento mais lento, flutuando na superfÃ­cie.
      const swimSpeed = (controls.run ? 2.6 : 1.7) * this.speedFactor;
      const targetX = wish.x * swimSpeed;
      const targetZ = wish.z * swimSpeed;
      const lambda = moving ? 6 : 4;
      const k = 1 - Math.exp(-lambda * dt);
      this.velocity.x += (targetX - this.velocity.x) * k;
      this.velocity.z += (targetZ - this.velocity.z) * k;
      if (Math.abs(this.velocity.x) < 0.01) this.velocity.x = 0;
      if (Math.abs(this.velocity.z) < 0.01) this.velocity.z = 0;

      moveWithCollision(this.position, this.velocity.x * dt, this.velocity.z * dt, colliders, this.radius, this.height);

      // flutuaÃ§Ã£o suave atÃ© a altura de nado
      const targetY = WATER_SURFACE_Y + SWIM_FLOAT_Y;
      this.position.y += (targetY - this.position.y) * Math.min(1, dt * 3.5);
      this.vy = 0;
      this.onGround = false;
      this.swimming = true;
    } else {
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

      // gravidade / pulo (piso dinÃ¢mico: rua ou interior)
      this.vy -= CONFIG.player.gravity * dt;
      this.position.y += this.vy * dt;
      if (this.position.y <= this.floorY) {
        this.position.y = this.floorY;
        this.vy = 0;
        this.onGround = true;
      }
      this.swimming = false;
    }

    // orientaÃ§Ã£o
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    if (speed > 0.25) {
      const target = Math.atan2(this.velocity.x, this.velocity.z);
      this.facing = angleLerp(this.facing, target, 1 - Math.exp(-11 * dt));
    }
    this.group.rotation.y = this.facing;

    this.animate(dt, speed, false);
    this.applySword(dt);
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

    if (this.swimming) {
      this.swimPhase += dt * (2.2 + speed * 1.8);
      const stroke = Math.sin(this.swimPhase);
      const kick = Math.sin(this.swimPhase * 1.6);
      const moving = clamp(speed / 1.6, 0, 1);
      const idle = 1 - moving;
      // afunda o corpo para ficar parcialmente submerso (pÃ©s abaixo do chÃ£o)
      const sink = 0.78;
      h.torso.rotation.x = 0.55 + moving * 0.25;
      h.torso.position.y = 1.18 - sink;
      h.head.position.y = 1.62 - sink;
      h.head.rotation.x = -0.45 - moving * 0.15;
      if (h.neck) h.neck.position.y = 1.44 - sink;
      if (h.hips) h.hips.position.y = 0.92 - sink;
      h.legs[0].position.y = 0.92 - sink;
      h.legs[1].position.y = 0.92 - sink;
      h.arms[0].position.y = 1.32 - sink;
      h.arms[1].position.y = 1.32 - sink;
      // braÃ§os alternando braÃ§ada
      h.arms[0].rotation.x = -1.1 + stroke * 0.75 * (0.5 + moving * 0.5);
      h.arms[1].rotation.x = -1.1 - stroke * 0.75 * (0.5 + moving * 0.5);
      h.arms[0].rotation.z = 0.25 + idle * 0.15;
      h.arms[1].rotation.z = -0.25 - idle * 0.15;
      // pernas batendo
      h.legs[0].rotation.x = 0.25 + kick * 0.35 * (0.4 + moving * 0.6);
      h.legs[1].rotation.x = 0.25 - kick * 0.35 * (0.4 + moving * 0.6);
      return;
    }

    // restaura posiÃ§Ãµes caso tenha saÃ­do da Ã¡gua
    if (h.head.position.y < 1.5) {
      h.torso.position.y = 1.18;
      h.head.position.y = 1.62;
      if (h.neck) h.neck.position.y = 1.44;
      if (h.hips) h.hips.position.y = 0.92;
      h.legs[0].position.y = 0.92;
      h.legs[1].position.y = 0.92;
      h.arms[0].position.y = 1.32;
      h.arms[1].position.y = 1.32;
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

