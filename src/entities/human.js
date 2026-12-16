import * as THREE from 'three';

// Constrói um humano low-poly simples, com membros animáveis.
// O visual é parametrizável (pele, cabelo, olhos, roupas, calçados e acessórios)
// e pode ser atualizado depois com human.applyAppearance({...}).
export function createHuman(opts = {}) {
  const {
    shirt = '#2f7a55',
    pants = '#33415c',
    skin = '#b07d55',
    hair = '#2a1d17',
    longHair = false,
    hat = false,
    hatColor = '#1f4d3c',
    scale = 1,
    eyeColor = '#171310',
    shoe = '#24211f',
    hairStyle,
    accessory,
    accessoryColor = '#d8b25c',
  } = opts;

  const group = new THREE.Group();

  const shirtMat = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.85 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pants, roughness: 0.9 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.8 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hair, roughness: 0.95 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: shoe, roughness: 0.8 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: eyeColor, roughness: 0.28 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accessoryColor, roughness: 0.4, metalness: 0.55 });

  // tronco
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.28, 4, 10), shirtMat);
  torso.position.y = 1.18;
  torso.scale.z = 0.82;
  group.add(torso);

  // quadril
  const hips = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.06, 3, 8), pantsMat);
  hips.position.y = 0.9;
  hips.scale.z = 0.8;
  group.add(hips);

  // cinto
  const belt = new THREE.Mesh(
    new THREE.TorusGeometry(0.204, 0.024, 6, 18),
    new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 0.7, metalness: 0.2 })
  );
  belt.position.y = 0.985;
  belt.rotation.x = Math.PI / 2;
  belt.scale.z = 0.82;
  group.add(belt);

  // pescoço + cabeça
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.1, 8), skinMat);
  neck.position.y = 1.56;
  group.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 18, 14), skinMat);
  head.position.y = 1.68;
  head.scale.z = 0.94;
  group.add(head);

  // traços do rosto (filhos da cabeça, acompanham a animação)
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), skinMat);
  nose.position.set(0, 0.0, 0.148);
  nose.scale.set(0.85, 1.25, 1);
  head.add(nose);

  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.012, 0.012), new THREE.MeshStandardMaterial({ color: 0x6b3a30, roughness: 0.7 }));
  mouth.position.set(0, -0.058, 0.142);
  head.add(mouth);

  const browMat = new THREE.MeshStandardMaterial({ color: 0x221610, roughness: 0.95 });
  for (const dx of [-0.058, 0.058]) {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.013, 0.016), browMat);
    brow.position.set(dx, 0.042, 0.14);
    brow.rotation.z = dx < 0 ? 0.08 : -0.08;
    head.add(brow);
  }

  // olhos (filhos da cabeça para acompanhar o olhar)
  for (const dx of [-0.055, 0.055]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 8), eyeMat);
    eye.position.set(dx, 0.017, 0.147);
    head.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), new THREE.MeshStandardMaterial({ color: 0x0b0806, roughness: 0.2 }));
    pupil.position.set(dx, 0.017, 0.161);
    head.add(pupil);
  }

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 6), skinMat);
    ear.position.set(side * 0.15, 0.0, -0.005);
    ear.scale.set(0.55, 0.9, 0.7);
    head.add(ear);
  }

  // acessórios faciais (óculos / brincos)
  const glasses = new THREE.Group();
  for (const side of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.006, 6, 14), new THREE.MeshStandardMaterial({ color: 0x1b1a18, roughness: 0.35, metalness: 0.6 }));
    rim.position.set(side * 0.056, 0.017, 0.146);
    glasses.add(rim);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, 0.13), rim.material);
    arm.position.set(side * 0.098, 0.022, 0.085);
    glasses.add(arm);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.006, 0.006), new THREE.MeshStandardMaterial({ color: 0x1b1a18, metalness: 0.6, roughness: 0.35 }));
  bridge.position.set(0, 0.02, 0.148);
  glasses.add(bridge);
  head.add(glasses);

  const earrings = new THREE.Group();
  for (const side of [-1, 1]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.005, 5, 10), accentMat);
    ring.position.set(side * 0.157, -0.045, 0.0);
    earrings.add(ring);
  }
  head.add(earrings);

  const necklace = new THREE.Group();
  const chain = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.009, 6, 20), accentMat);
  chain.position.y = 1.5;
  chain.rotation.x = Math.PI / 2 + 0.24;
  chain.scale.z = 0.78;
  necklace.add(chain);
  group.add(necklace);

  // cabelo — peças alternativas, mostradas conforme o estilo
  const shortHair = new THREE.Group();
  const hairMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.164, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.42),
    hairMat
  );
  hairMesh.position.y = 1.732;
  shortHair.add(hairMesh);

  const backHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.167, 16, 12, Math.PI * 0.52, Math.PI * 0.96, 0, Math.PI * 0.7),
    hairMat
  );
  backHair.position.y = 1.69;
  shortHair.add(backHair);
  group.add(shortHair);

  const longHairMesh = new THREE.Group();
  const longBack = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.26, 3, 8), hairMat);
  longBack.position.set(0, 1.56, -0.09);
  longBack.scale.z = 0.6;
  longHairMesh.add(longBack);
  const longSideL = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.22, 3, 8), hairMat);
  longSideL.position.set(-0.14, 1.58, 0.02);
  longSideL.scale.z = 0.55;
  longHairMesh.add(longSideL);
  const longSideR = longSideL.clone();
  longSideR.position.x = 0.14;
  longHairMesh.add(longSideR);
  group.add(longHairMesh);

  const bunMesh = new THREE.Group();
  const bun = new THREE.Mesh(new THREE.SphereGeometry(0.098, 12, 10), hairMat);
  bun.position.set(0, 1.78, -0.14);
  bunMesh.add(bun);
  const bunBand = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.012, 5, 12), new THREE.MeshStandardMaterial({ color: 0x6b3f2a, roughness: 0.8 }));
  bunBand.position.set(0, 1.73, -0.13);
  bunBand.rotation.x = 0.5;
  bunMesh.add(bunBand);
  group.add(bunMesh);

  const curlyMesh = new THREE.Group();
  const curls = [
    [0, 1.82, 0.0, 0.085], [-0.1, 1.79, 0.04, 0.075], [0.1, 1.79, 0.04, 0.075],
    [-0.13, 1.78, -0.06, 0.075], [0.13, 1.78, -0.06, 0.075], [0, 1.8, -0.12, 0.08],
  ];
  for (const [x, y, z, r] of curls) {
    const curl = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), hairMat);
    curl.position.set(x, y, z);
    curlyMesh.add(curl);
  }
  group.add(curlyMesh);

  // boné
  const capMesh = new THREE.Group();
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 12), new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.9 }));
  brim.position.y = 1.8;
  capMesh.add(brim);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.12, 12), brim.material);
  cap.position.y = 1.86;
  capMesh.add(cap);
  group.add(capMesh);

  // membros
  const arms = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.3, 1.46, 0);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.42, 3, 8), skinMat);
    arm.position.y = -0.28;
    pivot.add(arm);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.16, 3, 8), shirtMat);
    sleeve.position.y = -0.1;
    pivot.add(sleeve);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), skinMat);
    hand.position.y = -0.55;
    pivot.add(hand);
    group.add(pivot);
    arms.push(pivot);
  }

  const legs = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.115, 0.88, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.52, 3, 8), pantsMat);
    leg.position.y = -0.32;
    pivot.add(leg);
    const shoeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.1, 0.27), shoeMat);
    shoeMesh.position.set(0, -0.63, 0.05);
    pivot.add(shoeMesh);
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), shoeMat);
    toe.position.set(0, -0.66, 0.17);
    toe.scale.set(1.0, 0.62, 1.1);
    pivot.add(toe);
    group.add(pivot);
    legs.push(pivot);
  }

  group.traverse((m) => {
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });

  group.scale.setScalar(scale);

  const hairGroups = {
    curto: shortHair,
    longo: longHairMesh,
    coque: bunMesh,
    crespo: curlyMesh,
    raspado: null,
  };
  const accessoryGroups = {
    none: null,
    glasses,
    cap: capMesh,
    earrings,
    necklace,
  };

  function setHairStyle(style) {
    const key = hairGroups[style] !== undefined ? style : 'curto';
    for (const [name, obj] of Object.entries(hairGroups)) {
      if (obj) obj.visible = name === key;
    }
    if (key === 'curto') {
      shortHair.visible = true;
    }
  }

  function setAccessory(name) {
    const key = accessoryGroups[name] !== undefined ? name : 'none';
    for (const [id, obj] of Object.entries(accessoryGroups)) {
      if (obj) obj.visible = id === key;
    }
  }

  function applyAppearance(cfg = {}) {
    if (cfg.shirt) shirtMat.color.set(cfg.shirt);
    if (cfg.pants) pantsMat.color.set(cfg.pants);
    if (cfg.skin) skinMat.color.set(cfg.skin);
    if (cfg.hair) hairMat.color.set(cfg.hair);
    if (cfg.eyeColor) eyeMat.color.set(cfg.eyeColor);
    if (cfg.shoes) shoeMat.color.set(cfg.shoes);
    if (cfg.shoe) shoeMat.color.set(cfg.shoe);
    if (cfg.hairStyle) setHairStyle(cfg.hairStyle);
    if (cfg.accessory !== undefined) setAccessory(cfg.accessory);
    if (cfg.accessoryColor) accentMat.color.set(cfg.accessoryColor);
  }

  // compatibilidade: longHair / hat antigos continuam valendo
  const initialStyle = hairStyle || (longHair ? 'longo' : 'curto');
  const initialAccessory = accessory || (hat ? 'cap' : 'none');
  setHairStyle(initialStyle);
  setAccessory(initialAccessory);

  return {
    group,
    torso,
    head,
    neck,
    hips,
    hairMesh,
    arms,
    legs,
    shirtMat,
    pantsMat,
    skinMat,
    hairMat,
    shoeMat,
    eyeMat,
    setShirt: (color) => shirtMat.color.set(color),
    setAppearance: applyAppearance,
    applyAppearance,
  };
}
