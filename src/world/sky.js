import * as THREE from 'three';
import { clamp, lerp, rand } from '../utils.js';

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAG = /* glsl */ `
  varying vec3 vDir;
  uniform vec3 topColor;
  uniform vec3 bottomColor;
  uniform vec3 sunColor;
  uniform vec3 hazeColor;
  uniform vec3 sunDirection;
  uniform float exponent;
  uniform float glowStrength;
  uniform float hazeStrength;
  void main() {
    vec3 dir = normalize(vDir);
    float t = pow(max(dir.y, 0.0), exponent);
    vec3 col = mix(bottomColor, topColor, t);

    // brilho do sol: núcleo forte + halo largo
    float sd = max(dot(dir, sunDirection), 0.0);
    float core = pow(sd, 1500.0);
    float halo = pow(sd, 90.0);
    float wide = pow(sd, 7.0);
    col += sunColor * (core * 2.4 + halo * 0.55 + wide * 0.18) * glowStrength;

    // névoa quente no horizonte
    float haze = exp(-max(dir.y, 0.0) * 6.0);
    col = mix(col, hazeColor, haze * hazeStrength);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const DAY_TOP = new THREE.Color('#2e6fb2');
const DAY_BOTTOM = new THREE.Color('#b9d6ea');
const DUSK_TOP = new THREE.Color('#33406f');
const DUSK_BOTTOM = new THREE.Color('#ff9a5c');
const NIGHT_TOP = new THREE.Color('#050b1a');
const NIGHT_BOTTOM = new THREE.Color('#0e1d34');
const RAIN_TOP = new THREE.Color('#49565f');
const RAIN_BOTTOM = new THREE.Color('#8d9aa1');

export class WorldSky {
  constructor(scene) {
    this.scene = scene;
    this.nightFactor = 0;
    this.rain = 0;
    this.rainTarget = 0;
    this.time = 7.5;

    // Domo de céu
    this.sunDir = new THREE.Vector3(0.4, 0.7, 0.3).normalize();
    this.skyUniforms = {
      topColor: { value: DAY_TOP.clone() },
      bottomColor: { value: DAY_BOTTOM.clone() },
      exponent: { value: 0.72 },
      sunColor: { value: new THREE.Color('#fff0c4') },
      hazeColor: { value: new THREE.Color('#ffbe7d') },
      sunDirection: { value: this.sunDir.clone() },
      glowStrength: { value: 1 },
      hazeStrength: { value: 0.32 },
    };
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(560, 32, 18),
      new THREE.ShaderMaterial({
        uniforms: this.skyUniforms,
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
      })
    );
    this.dome.renderOrder = -10;
    scene.add(this.dome);

    // Estrelas
    const starGeo = new THREE.BufferGeometry();
    const stars = [];
    for (let i = 0; i < 900; i++) {
      const theta = rand(0, Math.PI * 2);
      const phi = Math.acos(rand(0.02, 1));
      const r = 520;
      stars.push(
        Math.sin(phi) * Math.cos(theta) * r,
        Math.cos(phi) * r,
        Math.sin(phi) * Math.sin(theta) * r
      );
    }
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(stars, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xdfe8ff,
      size: 1.7,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.dome.add(this.stars);

    // Sol (disco)
    this.sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(22, 24),
      new THREE.MeshBasicMaterial({ color: 0xfff1c9, transparent: true, opacity: 0.9, depthWrite: false })
    );
    this.dome.add(this.sunDisc);

    // Lua
    this.moonDisc = new THREE.Mesh(
      new THREE.CircleGeometry(14, 24),
      new THREE.MeshBasicMaterial({ color: 0xe8efff, transparent: true, opacity: 0, depthWrite: false })
    );
    this.dome.add(this.moonDisc);

    // Luzes
    this.sun = new THREE.DirectionalLight(0xfff4e2, 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.left = -55;
    this.sun.shadow.camera.right = 55;
    this.sun.shadow.camera.top = 55;
    this.sun.shadow.camera.bottom = -55;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 320;
    this.sun.shadow.bias = -0.00035;
    this.sun.shadow.normalBias = 0.03;
    scene.add(this.sun);
    scene.add(this.sun.target);

    this.moon = new THREE.DirectionalLight(0x9fb7e8, 0.25);
    scene.add(this.moon);
    scene.add(this.moon.target);

    this.hemi = new THREE.HemisphereLight(0xcfe6ff, 0x4a4436, 0.9);
    scene.add(this.hemi);

    this.ambient = new THREE.AmbientLight(0xffffff, 0.16);
    scene.add(this.ambient);

    // Nuvens low-poly
    this.clouds = [];
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xf4f7fb,
      roughness: 1,
      metalness: 0,
      transparent: true,
      opacity: 0.75,
      fog: false,
    });
    this.cloudMat = cloudMat;
    for (let i = 0; i < 9; i++) {
      const cloud = new THREE.Group();
      const puffs = Math.floor(rand(3, 6));
      for (let p = 0; p < puffs; p++) {
        const s = rand(9, 17);
        const puff = new THREE.Mesh(new THREE.SphereGeometry(s, 8, 6), cloudMat);
        puff.position.set(rand(-22, 22), rand(-3, 3), rand(-10, 10));
        puff.scale.y = rand(0.35, 0.55);
        cloud.add(puff);
      }
      cloud.position.set(rand(-260, 260), rand(78, 120), rand(-260, 260));
      cloud.userData.drift = rand(0.5, 1.4);
      this.clouds.push(cloud);
      scene.add(cloud);
    }

    this.fogColor = new THREE.Color('#b9d6ea');
    scene.fog = new THREE.FogExp2(this.fogColor.clone(), 0.0022);
  }

  setRain(v) {
    this.rainTarget = v;
  }

  update(dt, hour, playerPos, camera) {
    this.time = hour;
    this.rain = lerp(this.rain, this.rainTarget, 1 - Math.exp(-1.5 * dt));

    const az = ((hour - 6) / 12) * Math.PI;
    const elev = Math.sin(az);
    const sunDir = new THREE.Vector3(Math.cos(az), Math.max(elev, -0.35), 0.38).normalize();
    this.sunDir.copy(sunDir);

    const dayW = clamp((elev + 0.12) / 0.5, 0, 1);
    const sunsetW = 1 - clamp(Math.abs(elev) / 0.32, 0, 1);
    this.nightFactor = 1 - clamp((elev + 0.06) / 0.26, 0, 1);

    // Cores do céu
    const top = NIGHT_TOP.clone().lerp(DAY_TOP, dayW);
    const bottom = NIGHT_BOTTOM.clone().lerp(DAY_BOTTOM, dayW);
    top.lerp(DUSK_TOP, sunsetW * 0.55);
    bottom.lerp(DUSK_BOTTOM, sunsetW * 0.8);
    top.lerp(RAIN_TOP, this.rain * 0.7);
    bottom.lerp(RAIN_BOTTOM, this.rain * 0.6);

    this.skyUniforms.topColor.value.copy(top);
    this.skyUniforms.bottomColor.value.copy(bottom);
    this.fogColor.copy(bottom).lerp(top, 0.25);
    this.scene.fog.color.copy(this.fogColor);
    this.scene.fog.density = 0.0022 + this.rain * 0.0035;

    // Posiciona o domo e astros
    this.dome.position.copy(playerPos);
    this.sunDisc.position.copy(sunDir).multiplyScalar(500);
    this.sunDisc.lookAt(camera.position);
    this.sunDisc.material.opacity = clamp(dayW * 0.95, 0, 1) * (1 - this.rain * 0.8);
    this.sunDisc.material.color.setRGB(1, lerp(0.72, 0.96, dayW), lerp(0.45, 0.85, dayW));

    const moonDir = sunDir.clone().negate();
    this.moonDisc.position.copy(moonDir).multiplyScalar(500);
    this.moonDisc.lookAt(camera.position);
    this.moonDisc.material.opacity = clamp(this.nightFactor * 0.9, 0, 1) * (1 - this.rain * 0.85);
    this.starMat.opacity = clamp(this.nightFactor * 0.95, 0, 1) * (1 - this.rain * 0.9);
    this.stars.rotation.y += dt * 0.004;

    // Luz do sol / lua
    this.sun.position.copy(playerPos).addScaledVector(sunDir, 130);
    this.sun.target.position.copy(playerPos);
    this.sun.target.updateMatrixWorld();
    const sunColor = new THREE.Color().setRGB(1, lerp(0.62, 0.95, clamp(elev * 2, 0, 1)), lerp(0.38, 0.88, clamp(elev * 2, 0, 1)));
    this.sun.color.copy(sunColor);
    this.sun.intensity = clamp(elev * 3.2, 0, 2.8) * (1 - this.rain * 0.55);
    this.sun.castShadow = elev > 0.02;

    // brilho atmosférico no domo (sol de dia, lua à noite)
    const nightGlow = elev < -0.05;
    this.skyUniforms.sunDirection.value.copy(nightGlow ? moonDir : sunDir);
    if (nightGlow) {
      this.skyUniforms.sunColor.value.setRGB(0.62, 0.72, 0.95);
      this.skyUniforms.glowStrength.value = 0.22 * (1 - this.rain * 0.9);
    } else {
      this.skyUniforms.sunColor.value.copy(sunColor).lerp(new THREE.Color(0xffd39a), sunsetW * 0.65);
      this.skyUniforms.glowStrength.value = clamp(elev * 4.2 + 0.4, 0.1, 1.7) * (1 - this.rain * 0.82);
    }
    this.skyUniforms.hazeColor.value.copy(bottom).lerp(new THREE.Color(0xffb877), 0.45 + sunsetW * 0.4);
    this.skyUniforms.hazeStrength.value = 0.26 + sunsetW * 0.5 + this.rain * 0.4;

    this.moon.position.copy(playerPos).addScaledVector(moonDir, 120);
    this.moon.target.position.copy(playerPos);
    this.moon.target.updateMatrixWorld();
    this.moon.intensity = this.nightFactor * 0.42 * (1 - this.rain * 0.5);

    this.hemi.intensity = lerp(0.32, 0.95, clamp(elev * 2.5, 0, 1)) * (1 - this.rain * 0.25);
    this.hemi.color.copy(bottom).lerp(new THREE.Color(0xffffff), 0.45);
    this.hemi.groundColor.setRGB(0.26, 0.24, 0.19);
    this.ambient.intensity = lerp(0.1, 0.2, dayW);

    // Nuvens
    this.cloudMat.color.copy(new THREE.Color(0xffffff)).lerp(new THREE.Color(0x6c7b84), this.rain * 0.85);
    this.cloudMat.opacity = lerp(0.7, 0.95, this.rain);
    for (const c of this.clouds) {
      c.position.x += c.userData.drift * dt * 0.5;
      if (c.position.x > 300) c.position.x = -300;
      c.position.y = lerp(c.position.y, this.rain > 0.5 ? 62 : 90, dt * 0.2);
    }
  }
}
