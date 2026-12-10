import * as THREE from 'three';

// Pós-processamento opcional: oclusão ambiente (GTAO), bloom, tone mapping
// e antialiasing (SMAA). Se algum addon não carregar, o jogo continua com o
// renderizador simples.

// Graduação de cor cinematográfica: contraste, saturação, tonalidade
// sombra-fria/luz-quente, vinheta e grão de filme sutil.
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
    resolution: { value: new THREE.Vector2(1, 1) },
    contrast: { value: 1.07 },
    saturation: { value: 1.1 },
    vignette: { value: 0.42 },
    grain: { value: 0.028 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float time;
    uniform vec2 resolution;
    uniform float contrast;
    uniform float saturation;
    uniform float vignette;
    uniform float grain;
    varying vec2 vUv;
    void main() {
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      // saturação
      col = mix(vec3(lum), col, saturation);
      // contraste em torno do médio
      col = (col - 0.5) * contrast + 0.5;
      // sombras frias, altas luzes quentes
      vec3 shadowTint = vec3(0.965, 0.99, 1.04);
      vec3 highTint = vec3(1.045, 1.01, 0.972);
      col *= mix(shadowTint, highTint, smoothstep(0.25, 0.85, lum));
      // vinheta
      vec2 uv = vUv - 0.5;
      float vig = smoothstep(0.82, 0.24, length(uv));
      col *= mix(1.0, vig, vignette);
      // grão animado
      float n = fract(sin(dot(vUv * resolution + time * 0.7, vec2(12.9898, 78.233))) * 43758.5453);
      col += (n - 0.5) * grain;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

class PostFX {
  constructor(renderer, scene, camera, mods) {
    const { EffectComposer, RenderPass, GTAOPass, OutputPass, SMAAPass, UnrealBloomPass, ShaderPass } = mods;
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;

    const size = renderer.getSize(new THREE.Vector2());

    this.composer = new EffectComposer(renderer);
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    this.gtao = new GTAOPass(scene, camera, size.x, size.y);
    this.gtao.output = GTAOPass.OUTPUT.Default;
    this.gtao.blendIntensity = 0.9;
    this.gtao.updateGtaoMaterial({
      radius: 0.42,
      distanceExponent: 1.0,
      thickness: 0.9,
      scale: 1.0,
      samples: 16,
      distanceFallOff: 1.0,
      screenSpaceRadius: false,
    });
    this.composer.addPass(this.gtao);

    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.24, 0.55, 0.9);
    this.composer.addPass(this.bloom);

    this.output = new OutputPass();
    this.composer.addPass(this.output);

    // graduação de cor (sRGB, depois do tone mapping)
    this.grade = new ShaderPass(GradeShader);
    this.grade.uniforms.resolution.value.set(size.x, size.y);
    this.composer.addPass(this.grade);

    this.smaa = new SMAAPass(size.x, size.y);
    this.composer.addPass(this.smaa);

    // Qualidade adaptativa (4 níveis). Começa no máximo de realismo e só
    // desliga efeitos se o FPS continuar baixo. Ordem de sacrifício:
    // 3 = tudo ligado | 2 = sem SMAA | 1 = sem bloom | 0 = sem GTAO + menor resolução
    this.maxLevel = 3;
    this.level = this.maxLevel;
    this.acc = 0;
    this.frames = 0;
    this.warmup = 6.0;      // ignora o aquecimento/compilação de shaders
    this.fps = 60;
    this.history = [];
    this.cooldown = 0;
    this.elapsed = 0;
    this.applyLevel();
  }

  applyLevel() {
    const l = this.level;
    this.smaa.enabled = l >= 2;
    this.bloom.enabled = l >= 1;
    this.gtao.enabled = l >= 1;
    const ratio = l >= 1
      ? Math.min(window.devicePixelRatio || 1, 2)
      : Math.min(window.devicePixelRatio || 1, 1);
    if (this.renderer.getPixelRatio() !== ratio) {
      this.renderer.setPixelRatio(ratio);
      this.composer.setPixelRatio(ratio);
      this.setSize(window.innerWidth, window.innerHeight);
    }
  }

  render(dt) {
    this.elapsed += dt || 0;
    if (this.grade) this.grade.uniforms.time.value = this.elapsed;
    this.composer.render(dt);
  }

  tick(dt) {
    this.acc += dt;
    this.frames += 1;
    if (this.warmup > 0) {
      this.warmup -= dt;
      return;
    }
    if (this.acc < 2.5) return;

    const fps = this.frames / this.acc;
    this.fps = fps;
    this.acc = 0;
    this.frames = 0;

    if (this.cooldown > 0) {
      this.cooldown -= 2.5;
      return;
    }

    // média móvel curta para evitar reagir a um único engasgo
    this.history.push(fps);
    if (this.history.length > 3) this.history.shift();
    const avg = this.history.reduce((a, b) => a + b, 0) / this.history.length;

    if (this.history.length >= 2 && avg < 27 && this.level > 0) {
      this.level -= 1;
      this.applyLevel();
      this.cooldown = 7.5;
      this.history.length = 0;
    } else if (this.history.length >= 3 && avg > 54 && this.level < this.maxLevel) {
      // recupera qualidade quando a máquina dá conta com folga
      this.level += 1;
      this.applyLevel();
      this.cooldown = 12;
      this.history.length = 0;
    }
  }

  setSize(width, height) {
    this.camera.updateProjectionMatrix();
    this.composer.setSize(width, height);
    if (this.grade) this.grade.uniforms.resolution.value.set(width, height);
  }

  dispose() {
    this.composer.dispose?.();
    this.gtao.dispose?.();
    this.bloom.dispose?.();
    this.smaa.dispose?.();
    this.output.dispose?.();
    this.grade.inputBuffer?.dispose?.();
  }
}

export async function createPostFX(renderer, scene, camera) {
  try {
    const [ec, rp, gtao, op, smaa, bloom, sp] = await Promise.all([
      import('three/addons/postprocessing/EffectComposer.js'),
      import('three/addons/postprocessing/RenderPass.js'),
      import('three/addons/postprocessing/GTAOPass.js'),
      import('three/addons/postprocessing/OutputPass.js'),
      import('three/addons/postprocessing/SMAAPass.js'),
      import('three/addons/postprocessing/UnrealBloomPass.js'),
      import('three/addons/postprocessing/ShaderPass.js'),
    ]);
    return new PostFX(renderer, scene, camera, {
      EffectComposer: ec.EffectComposer,
      RenderPass: rp.RenderPass,
      GTAOPass: gtao.GTAOPass,
      OutputPass: op.OutputPass,
      SMAAPass: smaa.SMAAPass,
      UnrealBloomPass: bloom.UnrealBloomPass,
      ShaderPass: sp.ShaderPass,
    });
  } catch (err) {
    console.warn('[WORDBRASIL] pós-processamento indisponível, usando renderizador simples.', err);
    return null;
  }
}
