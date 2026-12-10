import * as THREE from 'three';

// Mapa de ambiente procedural (IBL): gera reflexos de céu/sol para vidros,
// carros, metais e asfalto molhado. Regerado quando o horário muda bastante.

const ENV_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ENV_FRAG = /* glsl */ `
  varying vec3 vDir;
  uniform vec3 topColor;
  uniform vec3 bottomColor;
  uniform vec3 sunColor;
  uniform vec3 sunDirection;
  uniform float sunStrength;
  void main() {
    vec3 dir = normalize(vDir);
    float t = pow(max(dir.y, 0.0), 0.65);
    vec3 col = mix(bottomColor, topColor, t);
    float sd = max(dot(dir, sunDirection), 0.0);
    col += sunColor * (pow(sd, 220.0) * 12.0 + pow(sd, 24.0) * 0.8) * sunStrength;
    // brilho do chão (luz refletida pelo asfalto)
    col += vec3(0.12, 0.10, 0.085) * pow(max(-dir.y, 0.0), 2.0);
    gl_FragColor = vec4(col, 1.0);
  }
`;

export class Environment {
  constructor(renderer, scene) {
    this.renderer = renderer;
    this.scene = scene;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();

    this.envScene = new THREE.Scene();

    this.uniforms = {
      topColor: { value: new THREE.Color('#2e6fb2') },
      bottomColor: { value: new THREE.Color('#b9d6ea') },
      sunColor: { value: new THREE.Color('#fff2d8') },
      sunDirection: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
      sunStrength: { value: 1 },
    };

    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(10, 32, 20),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        vertexShader: ENV_VERT,
        fragmentShader: ENV_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
      })
    );
    this.envScene.add(this.dome);

    // chão escuro para dar retorno de luz de baixo
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(10, 24),
      new THREE.MeshBasicMaterial({ color: 0x2a2822 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.6;
    this.envScene.add(floor);
    this.floor = floor;

    // disco do sol (HDR)
    this.sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    this.envScene.add(this.sunMesh);
    this.sunColor = new THREE.Color();

    this.target = null;
    this.lastHour = -99;
    this.lastRain = -1;
    this.lastNight = -1;
    this.enabled = true;
  }

  update(hour, nightFactor, rain, sunDir, sunColor) {
    if (!this.enabled) return;
    const hourDelta = Math.abs(hour - this.lastHour);
    const wrapped = Math.min(hourDelta, 24 - hourDelta);
    const changed =
      wrapped > 0.45 ||
      Math.abs(rain - this.lastRain) > 0.25 ||
      Math.abs(nightFactor - this.lastNight) > 0.12;
    if (!changed) return;

    this.lastHour = hour;
    this.lastRain = rain;
    this.lastNight = nightFactor;

    const top = this.uniforms.topColor.value;
    const bottom = this.uniforms.bottomColor.value;
    const k = Math.pow(1 - nightFactor, 0.8);

    top.setRGB(0.04 + 0.19 * k, 0.06 + 0.32 * k, 0.10 + 0.55 * k);
    bottom.setRGB(0.07 + 0.52 * k, 0.09 + 0.62 * k, 0.13 + 0.70 * k);
    // chuva deixa o ambiente mais cinza
    top.lerp(new THREE.Color(0.18, 0.22, 0.26), rain * 0.6);
    bottom.lerp(new THREE.Color(0.32, 0.38, 0.42), rain * 0.5);

    this.uniforms.sunDirection.value.copy(sunDir).normalize();
    this.sunMesh.position.copy(sunDir).normalize().multiplyScalar(7.5);
    this.sunColor.copy(sunColor || new THREE.Color(1, 0.9, 0.75));
    this.uniforms.sunColor.value.copy(this.sunColor);
    this.uniforms.sunStrength.value = Math.max(0.12, 1 - nightFactor) * (1 - rain * 0.8);
    this.sunMesh.material.color.copy(this.sunColor).multiplyScalar(2.4 * this.uniforms.sunStrength.value + 0.05);

    this.floor.material.color.setRGB(
      0.10 + 0.10 * k,
      0.095 + 0.095 * k,
      0.085 + 0.085 * k
    );

    const rt = this.pmrem.fromScene(this.envScene, 0.035, 0.1, 100);
    const old = this.target;
    this.target = rt;
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = 0.55 * (1 - nightFactor * 0.45) + 0.18;
    if (old) old.dispose();
  }

  dispose() {
    if (this.target) this.target.dispose();
    this.pmrem.dispose();
    this.dome.geometry.dispose();
    this.dome.material.dispose();
  }
}
