// Linha Circular do WORDBRASIL.
// Cada parada tem um abrigo na calçada e um ponto seguro de desembarque.

export const BUS_FARE = 4;

export const BUS_STOPS = [
  {
    id: 'home',
    name: 'Rua das Palmeiras',
    sub: 'Ao lado do seu apartamento',
    icon: '🏠',
    x: 10.5,
    z: 17.2,
    arrivalX: 10.5,
    arrivalZ: 18.5,
    facing: Math.PI,
    cameraYaw: 0,
  },
  {
    id: 'market',
    name: 'Mercado Bom Preço',
    sub: 'Compras, comida e quadro de vagas',
    icon: '🛒',
    x: 48,
    z: 17.2,
    arrivalX: 48,
    arrivalZ: 18.5,
    facing: Math.PI,
    cameraYaw: 0,
  },
  {
    id: 'park',
    name: 'Parque da Cidade',
    sub: 'Campo de futebol e árvores',
    icon: '🌳',
    x: -48,
    z: 17.2,
    arrivalX: -48,
    arrivalZ: 18.5,
    facing: Math.PI,
    cameraYaw: 0,
  },
  {
    id: 'square',
    name: 'Praça Central',
    sub: 'Fonte, bancos e sombra',
    icon: '⛲',
    x: -48,
    z: -30.8,
    arrivalX: -48,
    arrivalZ: -29.5,
    facing: Math.PI,
    cameraYaw: 0,
  },
  {
    id: 'police',
    name: 'Delegacia',
    sub: 'Polícia Civil e cela de triagem',
    icon: '🚓',
    x: 96,
    z: 17.2,
    arrivalX: 96,
    arrivalZ: 18.5,
    facing: Math.PI,
    cameraYaw: 0,
  },
  {
    id: 'gym',
    name: 'Academia Corpo & Ação',
    sub: 'Treino e banho depois',
    icon: '💪',
    x: 48,
    z: -30.8,
    arrivalX: 48,
    arrivalZ: -29.5,
    facing: Math.PI,
    cameraYaw: 0,
  },
  {
    id: 'restaurant',
    name: 'Restaurante Sabor da Terra',
    sub: 'Comida caseira e mesas na calçada',
    icon: '🍽️',
    x: 12,
    z: 65.2,
    arrivalX: 12,
    arrivalZ: 66.5,
    facing: Math.PI,
    cameraYaw: 0,
  },
  {
    id: 'cinema',
    name: 'Cine Estrela',
    sub: 'Sessão da tarde',
    icon: '🎬',
    x: 48,
    z: 65.2,
    arrivalX: 48,
    arrivalZ: 66.5,
    facing: Math.PI,
    cameraYaw: 0,
  },
  {
    id: 'beach',
    name: 'Praia do Sol',
    sub: 'Mar, areia e peixes',
    icon: '🏖️',
    x: 179,
    z: 14,
    arrivalX: 177.2,
    arrivalZ: 16.2,
    facing: Math.PI / 2,
    cameraYaw: -Math.PI / 2,
  },
];

export function findBusStop(id) {
  return BUS_STOPS.find((stop) => stop.id === id) || null;
}

// Bondinho (teleférico turístico): liga a praia, o Pão de Açúcar e a mansão.
export const CABLE_FARE = 6;

export const CABLE_STATIONS = [
  {
    id: 'cable-beach',
    name: 'Praia do Sol',
    sub: 'Embarque na orla da praia',
    icon: '🏖️',
    x: 179,
    z: -18,
    arrivalX: 176.5,
    arrivalZ: -16,
    arrivalY: 0.07,
    facing: -Math.PI / 2,
    cameraYaw: Math.PI / 2,
  },
  {
    id: 'cable-pao',
    name: 'Pão de Açúcar',
    sub: 'No topo do Pão de Açúcar',
    icon: '🚡',
    x: 330,
    z: -210,
    arrivalX: 327,
    arrivalZ: -208,
    arrivalY: 30.07,
    facing: -Math.PI / 2,
    cameraYaw: Math.PI / 2,
  },
  {
    id: 'cable-mansion',
    name: 'Mansão Aurora',
    sub: 'Portão da sua mansão',
    icon: '🏡',
    x: 18,
    z: -66,
    arrivalX: 18,
    arrivalZ: -63,
    arrivalY: 0.07,
    facing: 0,
    cameraYaw: Math.PI,
  },
];

export function findCableStation(id) {
  return CABLE_STATIONS.find((s) => s.id === id) || null;
}
