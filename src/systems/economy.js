// WORDBRASIL — itens, lojas, empregos, personalidade e finanças.
// Toda a economia passa por aqui: preços, catálogo e efeitos são dados,
// enquanto a carteira/conta bancária vivem no estado do jogo.

import { CONFIG } from '../config.js';

// ---------- aparência ----------
export const APPEARANCE = {
  skins: ['#f2d3b8', '#e3b791', '#c48b60', '#a86c45', '#8a5233', '#6c4326'],
  hairs: ['#241812', '#3a2418', '#151312', '#5a3b22', '#7a5a3a', '#b8865a', '#8e4a2f', '#c9c4bd'],
  eyes: ['#2a1a12', '#5a3b22', '#2f6a4a', '#2e5a8a', '#8a6a2a', '#3b3b44'],
  shirts: ['#2f7a55', '#c0392b', '#2c5f91', '#d8b25c', '#8e5aa8', '#3b8c88', '#e07a3f', '#b0426f'],
  pants: ['#33415c', '#2b2b30', '#4f5a3f', '#5c4636', '#3d4a63'],
  shoes: ['#f0ede4', '#24211f', '#6b4a32', '#d8c8a8', '#3b6b68'],
  hairStyles: [
    { value: 'curto', label: 'Curto' },
    { value: 'longo', label: 'Longo' },
    { value: 'coque', label: 'Coque' },
    { value: 'crespo', label: 'Crespo' },
    { value: 'raspado', label: 'Raspado' },
  ],
  accessories: [
    { value: 'none', label: 'Sem acessório' },
    { value: 'glasses', label: 'Óculos' },
    { value: 'cap', label: 'Boné' },
    { value: 'earrings', label: 'Brincos' },
    { value: 'necklace', label: 'Colar' },
  ],
};

export const DEFAULT_CHARACTER = {
  name: 'Novo Morador',
  skin: '#c48b60',
  hair: '#241812',
  hairStyle: 'curto',
  eyeColor: '#2a1a12',
  shirt: '#2f7a55',
  pants: '#33415c',
  shoes: '#24211f',
  accessory: 'none',
};

export function defaultCharacter() {
  return { ...DEFAULT_CHARACTER };
}

// ---------- personalidade ----------
export const TRAITS = {
  extrovertido: {
    name: 'Extrovertido',
    icon: '🗣️',
    desc: 'Conversas rendem mais socialização e amizade.',
  },
  timido: {
    name: 'Tímido',
    icon: '🤫',
    desc: 'Socializa mais devagar, mas sente menos falta de gente.',
  },
  organizado: {
    name: 'Organizado',
    icon: '📋',
    desc: 'Administra melhor a casa: contas e aluguel 15% mais baratos.',
  },
  criativo: {
    name: 'Criativo',
    icon: '🎨',
    desc: 'Tem vantagem no trabalho: +10% de salário.',
  },
  atletico: {
    name: 'Atlético',
    icon: '🏃',
    desc: 'A energia cai mais devagar e a corrida é um pouco mais rápida.',
  },
  caseiro: {
    name: 'Caseiro',
    icon: '🏡',
    desc: 'Diversão em casa rende mais (TV, cama, cozinha).',
  },
};

export function traitList(ids) {
  return (Array.isArray(ids) ? ids : []).filter((id) => !!TRAITS[id]);
}

export function hasTrait(state, id) {
  return !!state && Array.isArray(state.traits) && state.traits.includes(id);
}

// ---------- catálogo de itens ----------
// category: food | drink | misc | clothing | accessory | decor
export const ITEMS = {
  // mercado / consumo
  marmita: {
    id: 'marmita', name: 'Marmita caseira', icon: '🍲', category: 'food', price: 18,
    desc: 'Arroz, feijão, bife e salada.', effect: { hunger: 58, fun: 4 }, useHours: 0.3,
  },
  agua: {
    id: 'agua', name: 'Água mineral', icon: '💧', category: 'drink', price: 5,
    desc: 'Garrafa de 1,5 L gelada.', effect: { thirst: 48 }, useHours: 0.05,
  },
  cafe: {
    id: 'cafe', name: 'Café com pão', icon: '☕', category: 'drink', price: 9,
    desc: 'Pão na chapa e café passado.', effect: { hunger: 20, thirst: 14, energy: 20 }, useHours: 0.15,
  },
  kit: {
    id: 'kit', name: 'Kit de higiene', icon: '🧴', category: 'misc', price: 22,
    desc: 'Sabonete, pasta e desodorante.', effect: { hygiene: 55 }, useHours: 0.2,
  },
  suco: {
    id: 'suco', name: 'Suco natural', icon: '🧃', category: 'drink', price: 7,
    desc: 'Laranja espremida na hora.', effect: { thirst: 38, fun: 5, energy: 8 }, useHours: 0.05,
  },
  sanduiche: {
    id: 'sanduiche', name: 'Sanduíche', icon: '🥪', category: 'food', price: 12,
    desc: 'Pão, queijo, presunto e salada.', effect: { hunger: 34, fun: 3 }, useHours: 0.15,
  },
  salgado: {
    id: 'salgado', name: 'Salgado de padaria', icon: '🥟', category: 'food', price: 8,
    desc: 'Coxinha quentinha, recém-saída do forno.', effect: { hunger: 22, fun: 5 }, useHours: 0.1,
  },
  vitamina: {
    id: 'vitamina', name: 'Vitamina de banana', icon: '🥤', category: 'drink', price: 14,
    desc: 'Leite, banana e aveia batidos.', effect: { hunger: 18, thirst: 20, energy: 14 }, useHours: 0.1,
  },
  lanche: {
    id: 'lanche', name: 'Lanche encontrado', icon: '🍫', category: 'food', price: 0,
    desc: 'Um lanche que estava na despensa.', effect: { hunger: 24, fun: 3 }, useHours: 0.1,
  },

  // decoração (vendida no mercado e encontrada em casas)
  planta: {
    id: 'planta', name: 'Planta de interior', icon: '🪴', category: 'decor', price: 45,
    desc: 'Dá vida a qualquer canto da casa.', placeKind: 'planta',
  },
  luminaria: {
    id: 'luminaria', name: 'Luminária de chão', icon: '💡', category: 'decor', price: 70,
    desc: 'Luz quente para as noites em casa.', placeKind: 'luminaria',
  },
  quadro: {
    id: 'quadro', name: 'Quadro decorativo', icon: '🖼️', category: 'decor', price: 60,
    desc: 'Uma paisagem brasileira para a parede.', placeKind: 'quadro',
  },
  vaso: {
    id: 'vaso', name: 'Vaso de cerâmica', icon: '🏺', category: 'decor', price: 35,
    desc: 'Feito à mão no bairro.', placeKind: 'vaso',
  },

  // roupas
  camisa_verde: { id: 'camisa_verde', name: 'Camisa verde', icon: '👕', category: 'clothing', slot: 'shirt', color: '#2f7a55', price: 70, desc: 'Algodão leve, corte reto.' },
  camisa_vermelha: { id: 'camisa_vermelha', name: 'Camisa vermelha', icon: '👕', category: 'clothing', slot: 'shirt', color: '#c0392b', price: 70, desc: 'Para chamar atenção.' },
  camisa_azul: { id: 'camisa_azul', name: 'Camisa azul', icon: '👕', category: 'clothing', slot: 'shirt', color: '#2c5f91', price: 70, desc: 'Clássica e discreta.' },
  camisa_amarela: { id: 'camisa_amarela', name: 'Camisa amarela', icon: '👕', category: 'clothing', slot: 'shirt', color: '#d8b25c', price: 70, desc: 'Alegre como um domingo.' },
  camisa_roxa: { id: 'camisa_roxa', name: 'Camisa roxa', icon: '👕', category: 'clothing', slot: 'shirt', color: '#8e5aa8', price: 75, desc: 'Um toque de personalidade.' },
  camisa_turquesa: { id: 'camisa_turquesa', name: 'Camisa turquesa', icon: '👕', category: 'clothing', slot: 'shirt', color: '#3b8c88', price: 75, desc: 'Cor de mar brasileiro.' },
  camisa_laranja: { id: 'camisa_laranja', name: 'Camisa laranja', icon: '👕', category: 'clothing', slot: 'shirt', color: '#e07a3f', price: 70, desc: 'Energia para o dia inteiro.' },
  camisa_rosa: { id: 'camisa_rosa', name: 'Camisa rosa', icon: '👕', category: 'clothing', slot: 'shirt', color: '#b0426f', price: 75, desc: 'Estilo sem medo.' },
  calca_jeans: { id: 'calca_jeans', name: 'Calça jeans', icon: '👖', category: 'clothing', slot: 'pants', color: '#33415c', price: 95, desc: 'Jeans resistente do dia a dia.' },
  calca_preta: { id: 'calca_preta', name: 'Calça preta', icon: '👖', category: 'clothing', slot: 'pants', color: '#2b2b30', price: 90, desc: 'Serve para qualquer ocasião.' },
  calca_verde: { id: 'calca_verde', name: 'Calça verde', icon: '👖', category: 'clothing', slot: 'pants', color: '#4f5a3f', price: 85, desc: 'Confortável e casual.' },
  calca_marrom: { id: 'calca_marrom', name: 'Calça marrom', icon: '👖', category: 'clothing', slot: 'pants', color: '#5c4636', price: 85, desc: 'Tecido macio.' },
  tenis_branco: { id: 'tenis_branco', name: 'Tênis branco', icon: '👟', category: 'clothing', slot: 'shoes', color: '#f0ede4', price: 80, desc: 'Limpo e versátil.' },
  tenis_preto: { id: 'tenis_preto', name: 'Tênis preto', icon: '👟', category: 'clothing', slot: 'shoes', color: '#24211f', price: 80, desc: 'Agnóstico a qualquer look.' },
  sapato_marrom: { id: 'sapato_marrom', name: 'Sapato de couro', icon: '👞', category: 'clothing', slot: 'shoes', color: '#6b4a32', price: 110, desc: 'Para entrevistas de emprego.' },
  sandalia: { id: 'sandalia', name: 'Sandália', icon: '🩴', category: 'clothing', slot: 'shoes', color: '#d8c8a8', price: 55, desc: 'Leve para o calor.' },

  // acessórios
  oculos_sol: { id: 'oculos_sol', name: 'Óculos escuros', icon: '🕶️', category: 'accessory', slot: 'accessory', accessory: 'glasses', price: 60, desc: 'Estilo e proteção na praia.' },
  bone: { id: 'bone', name: 'Boné verde', icon: '🧢', category: 'accessory', slot: 'accessory', accessory: 'cap', price: 45, desc: 'Bem brasileiro.' },
  brinco: { id: 'brinco', name: 'Brincos dourados', icon: '💛', category: 'accessory', slot: 'accessory', accessory: 'earrings', price: 40, desc: 'Um brilho discreto.' },
  colar: { id: 'colar', name: 'Colar de contas', icon: '📿', category: 'accessory', slot: 'accessory', accessory: 'necklace', price: 50, desc: 'Feito por artesãos da feira.' },
};

export const CATEGORY_LABELS = {
  food: 'Comida',
  drink: 'Bebida',
  misc: 'Higiene',
  clothing: 'Roupa',
  accessory: 'Acessório',
  decor: 'Decoração',
};

export function itemDef(id) {
  return ITEMS[id] || null;
}

export const SHOP_ITEMS = [
  'marmita', 'agua', 'cafe', 'suco', 'salgado', 'sanduiche', 'vitamina', 'kit', 'planta', 'luminaria', 'quadro', 'vaso',
].map((id) => ITEMS[id]);

export const CLOTHES_ITEMS = [
  'camisa_verde', 'camisa_vermelha', 'camisa_azul', 'camisa_amarela', 'camisa_roxa', 'camisa_turquesa',
  'camisa_laranja', 'camisa_rosa', 'calca_jeans', 'calca_preta', 'calca_verde', 'calca_marrom',
  'tenis_branco', 'tenis_preto', 'sapato_marrom', 'sandalia', 'oculos_sol', 'bone', 'brinco', 'colar',
].map((id) => ITEMS[id]);

export function starterInventory() {
  return [
    { id: 'agua', qty: 2 },
    { id: 'marmita', qty: 1 },
    { id: 'kit', qty: 1 },
  ];
}

// ---------- comida fora de casa ----------
export const RESTAURANT = {
  price: 32,
  hours: 0.8,
  effect: { hunger: 68, thirst: 22, fun: 6, social: 5 },
  name: 'PF do dia no Sabor da Terra',
};

export const CINEMA = {
  price: 24,
  hours: 2,
  effect: { fun: 36, social: 8, energy: -4 },
  name: 'sessão de cinema',
};

export const CLOTHES = {
  price: 70,
  name: 'camisa nova',
  colors: APPEARANCE.shirts,
};

export const MANSION_PRICE = 500;

// ---------- empregos ----------
export const JOBS = {
  market: {
    id: 'market',
    name: 'Repositor de mercado',
    place: 'Mercado Bom Preço',
    pay: 110,
    hours: 4,
    cooldown: 14,
    xp: 30,
    message: 'Turno no mercado concluído',
    desc: 'Repor prateleiras, ajudar clientes e organizar o estoque.',
  },
};

export function jobPay(job, state) {
  let pay = job.pay;
  if (hasTrait(state, 'criativo')) pay *= 1.1;
  const level = Math.max(1, Number(state?.profession?.level) || 1);
  pay *= 1 + (level - 1) * 0.05;
  const fun = Number(state?.needs?.fun ?? 100);
  const energy = Number(state?.needs?.energy ?? 100);
  if (fun < 15) pay *= 0.9;
  if (energy < 12) pay *= 0.85;
  return Math.max(1, Math.round(pay));
}

export function applyEffect(needs, effect) {
  if (!needs || !effect) return;
  for (const [key, value] of Object.entries(effect)) {
    if (typeof needs[key] === 'number') {
      needs[key] = Math.max(0, Math.min(100, needs[key] + value));
    }
  }
}

export function canPay(state, price) {
  return state.money >= price;
}

// Mantém a compatibilidade com versões antigas que importavam CONFIG.
export const FINANCE = CONFIG.finance;
