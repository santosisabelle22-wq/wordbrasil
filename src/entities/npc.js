import * as THREE from 'three';
import { createHuman } from './human.js';
import { rand, pick, angleLerp } from '../utils.js';

const SKINS = ['#c48b60', '#a86c45', '#8a5233', '#d9a87a', '#6c4326', '#c99a74'];
const SHIRTS = ['#2f7a55', '#c0392b', '#2c5f91', '#d8b25c', '#8e5aa8', '#3b8c88', '#e07a3f', '#4a4a63', '#b0426f'];
const PANTS = ['#33415c', '#2b2b30', '#4f5a3f', '#5c4636', '#3d4a63'];
const HAIRS = ['#241812', '#3a2418', '#151312', '#5a3b22', '#7a5a3a', '#2a1d17'];
const HAIR_STYLES = ['curto', 'curto', 'longo', 'coque', 'crespo', 'raspado'];
const ACCESSORIES = ['none', 'none', 'none', 'glasses', 'cap', 'earrings', 'necklace'];
const EYES = ['#2a1a12', '#5a3b22', '#2f6a4a', '#2e5a8a', '#3b3b44'];

const DIALOGUES = [
  ['Bom dia! Tá passeando pela cidade?', 'Essa rua é tranquila, mas o mercado fica cheio de manhã.', 'Se precisar de comida, o Bom Preço é logo ali.'],
  ['E aí, tudo certo?', 'Eu trabalho no mercado, mas hoje é meu dia de folga.', 'Já experimentou a marmita do Sabor da Terra?'],
  ['Oi! Que dia bonito, né?', 'Quando chove, essa cidade fica ainda mais bonita.', 'Eu gosto de caminhar no parque no fim da tarde.'],
  ['Fala! Você é novo por aqui?', 'Mora no Edifício Aurora? Meu primo mora lá também.', 'Se quiser um trampo, tem quadro de vagas no mercado.'],
  ['Boa tarde!', 'O trânsito tá brabo hoje, viu?', 'Melhor andar de bicicleta do que de carro nesse horário.'],
  ['Oi, tudo bem?', 'Eu tô juntando dinheiro pra comprar um apartamento melhor.', 'Um dia eu chego na cobertura!'],
  ['Eita, que calor!', 'Nada melhor que uma água de coco na praia.', 'Você já foi na Praia do Sol? Fica no fim da avenida.'],
  ['Opa!', 'Essa cidade tem de tudo: cinema, academia, parque...', 'Só falta um emprego melhor pra mim, rs.'],
  ['Bom dia!', 'Você viu o preço do tomate? Um absurdo!', 'Por isso eu planto tempero na janela.'],
  ['Oi!', 'Meu sonho é abrir uma lojinha na praça.', 'Por enquanto, eu trabalho no restaurante.'],
];

export class NPC {
  constructor(scene, opts) {
    this.name = opts.name;
    this.lines = opts.lines || pick(DIALOGUES);
    this.speed = opts.speed || rand(1.05, 1.6);
    this.route = opts.route || null;
    this.idle = !!opts.idle;

    const human = createHuman({
      shirt: pick(SHIRTS),
      pants: pick(PANTS),
      skin: pick(SKINS),
      hair: pick(HAIRS),
      hairStyle: pick(HAIR_STYLES),
      eyeColor: pick(EYES),
      accessory: pick(ACCESSORIES),
      shoe: pick(['#f0ede4', '#24211f', '#6b4a32']),
      scale: rand(0.94, 1.06),
    });
    this.human = human;
    // NPCs são mais baratos sem sombra individual em excesso
    human.group.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    scene.add(human.group);
    this.group = human.group;

    this.walkPhase = rand(0, 6);
    this.pauseTimer = rand(0, 2);
    this.segment = 0;
    this.dir = new THREE.Vector3(0, 0, 1);
    this.facing = 0;

    if (this.route) {
      this.group.position.set(this.route[0].x, 0.07, this.route[0].z);
      this.segment = 1 % this.route.length;
    } else {
      this.group.position.set(opts.x || 0, 0.07, opts.z || 0);
      this.facing = opts.ry || 0;
      this.group.rotation.y = this.facing;
      this.pauseTimer = 99999;
    }
  }

  get position() {
    return this.group.position;
  }

  update(dt) {
    const h = this.human;

    if (this.idle || !this.route) {
      // respiração e leve balanço
      const t = performance.now() * 0.001;
      h.torso.position.y = 1.18 + Math.sin(t * 1.3 + this.walkPhase) * 0.008;
      h.arms[0].rotation.z = 0.05;
      h.arms[1].rotation.z = -0.05;
      return;
    }

    if (this.pauseTimer > 0) {
      this.pauseTimer -= dt;
      const k = Math.min(1, dt * 6);
      h.legs[0].rotation.x += -h.legs[0].rotation.x * k;
      h.legs[1].rotation.x += -h.legs[1].rotation.x * k;
      h.arms[0].rotation.x += -h.arms[0].rotation.x * k;
      h.arms[1].rotation.x += -h.arms[1].rotation.x * k;
      return;
    }

    const target = this.route[this.segment];
    const dx = target.x - this.group.position.x;
    const dz = target.z - this.group.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 0.5) {
      this.segment = (this.segment + 1) % this.route.length;
      if (Math.random() < 0.18) this.pauseTimer = rand(1.5, 5);
      return;
    }

    const nx = dx / dist;
    const nz = dz / dist;
    const step = this.speed * dt;
    this.group.position.x += nx * step;
    this.group.position.z += nz * step;

    this.facing = angleLerp(this.facing, Math.atan2(nx, nz), 1 - Math.exp(-8 * dt));
    this.group.rotation.y = this.facing;

    this.walkPhase += dt * (6.5 + this.speed);
    const swing = Math.sin(this.walkPhase) * 0.46;
    h.legs[0].rotation.x = swing;
    h.legs[1].rotation.x = -swing;
    h.arms[0].rotation.x = -swing * 0.7;
    h.arms[1].rotation.x = swing * 0.7;
    h.torso.rotation.x = 0.03;
    h.torso.position.y = 1.18 + Math.abs(Math.sin(this.walkPhase)) * 0.012;
  }
}
