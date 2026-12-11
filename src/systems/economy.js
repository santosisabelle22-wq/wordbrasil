// Loja, refeições, empregos e efeitos
export const SHOP_ITEMS = [
  { id: 'marmita', name: 'Marmita caseira', desc: 'arroz, feijão, bife e salada', price: 18, icon: '🍲', effect: { hunger: 58 } },
  { id: 'agua', name: 'Água mineral', desc: 'garrafa de 1,5 L gelada', price: 5, icon: '💧', effect: { thirst: 48 } },
  { id: 'cafe', name: 'Café com pão', desc: 'pão na chapa e café passado', price: 9, icon: '☕', effect: { hunger: 20, thirst: 14, sleep: 14 } },
  { id: 'kit', name: 'Kit de higiene', desc: 'sabonete, pasta e desodorante', price: 22, icon: '🧴', effect: { hygiene: 55 } },
];

export const RESTAURANT = {
  price: 32,
  hours: 0.8,
  effect: { hunger: 68, thirst: 22 },
  name: 'PF do dia no Sabor da Terra',
};

export const CINEMA = {
  price: 24,
  hours: 2,
  name: 'sessão de cinema',
};

export const CLOTHES = {
  price: 70,
  name: 'camisa nova',
  colors: ['#c0392b', '#2c5f91', '#d8b25c', '#8e5aa8', '#3b8c88', '#e07a3f', '#b0426f', '#2f7a55'],
};

export const MANSION_PRICE = 500;

export const JOBS = {
  market: {
    name: 'Repositor de mercado',
    pay: 110,
    hours: 4,
    cooldown: 14,
    message: 'Turno no mercado concluído',
  },
};

export function applyEffect(needs, effect) {
  for (const [key, value] of Object.entries(effect)) {
    if (typeof needs[key] === 'number') {
      needs[key] = Math.max(0, Math.min(100, needs[key] + value));
    }
  }
}

export function canPay(state, price) {
  return state.money >= price;
}
