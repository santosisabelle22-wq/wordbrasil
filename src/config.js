// WORDBRASIL — configurações globais do jogo
export const CONFIG = {
  city: {
    blocks: 7,          // 7x7 quadras
    lot: 30,            // lado do lote (m)
    sidewalk: 4,        // largura da calçada (m)
    road: 10,           // largura da rua (m)
    pitch: 48,          // distância entre centros de quadra
    edge: 180,          // limite jogável
  },
  time: {
    start: 7.5,                 // 07:30
    hoursPerSecond: 24 / 2400,  // um dia = 40 minutos reais
    startDay: 1,
  },
  needs: {
    hungerPerHour: 5.2,
    thirstPerHour: 6.4,
    sleepPerHour: 3.4,
    hygienePerHour: 3.0,
    funPerHour: 3.6,
    socialPerHour: 3.0,
    energyPerHour: 4.6,
  },
  start: {
    money: 120,
    needs: {
      hunger: 74,
      thirst: 68,
      sleep: 82,
      hygiene: 88,
      fun: 66,
      social: 60,
      energy: 86,
    },
  },
  finance: {
    weekHours: 24 * 7,
    apartmentRent: 120,
    apartmentBills: 45,
    mansionBills: 90,
    maxDebt: 600,
  },
  player: {
    walk: 2.7,
    run: 5.5,
    jump: 5.2,
    gravity: 16,
    radius: 0.36,
    height: 1.72,
    accel: 22,
    friction: 18,
  },
  camera: {
    distance: 4.6,
    minDistance: 0.85,
    height: 1.55,
    sensitivity: 0.0023,
    minPitch: -0.42,
    maxPitch: 1.15,
  },
  bike: {
    maxSpeed: 8.5,
    accel: 7,
    brake: 12,
    drag: 1.6,
    steer: 1.9,
    radius: 0.45,
  },
  car: {
    maxSpeed: 16.5,
    reverseSpeed: 4.5,
    accel: 8.5,
    brake: 20,
    drag: 3.2,
    steer: 1.55,
    radius: 1.5,
  },
};

// Centro de uma quadra (i, j) no mundo
export function blockCenter(i, j) {
  const half = (CONFIG.city.blocks - 1) / 2;
  return {
    x: (i - half) * CONFIG.city.pitch,
    z: (j - half) * CONFIG.city.pitch,
  };
}

export const BLOCK_TYPES = {
  '3,3': 'home',
  '3,2': 'mansion',
  '4,3': 'market',
  '2,3': 'park',
  '3,4': 'restaurant',
  '2,4': 'clothes',
  '4,4': 'cinema',
  '4,2': 'gym',
  '2,2': 'square',
  '5,3': 'police',
};
