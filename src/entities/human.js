import * as THREE from 'three';

// Constrói um humano low-poly simples, com membros animáveis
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
  } = opts;

  const group = new THREE.Group();

  const shirtMat = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.85 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pants, roughness: 0.9 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.8 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hair, roughness: 0.95 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x24211f, roughness: 0.8 });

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

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 6), skinMat);
    ear.position.set(side * 0.15, 0.0, -0.005);
    ear.scale.set(0.55, 0.9, 0.7);
    head.add(ear);
  }

  const hairMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.164, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.42),
    hairMat
  );
  hairMesh.position.y = 1.732;
  group.add(hairMesh);

  // nuca e laterais do cabelo
  const backHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.167, 16, 12, Math.PI * 0.52, Math.PI * 0.96, 0, Math.PI * 0.7),
    hairMat
  );
  backHair.position.y = 1.69;
  group.add(backHair);

  if (longHair) {
    const back = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.26, 3, 8), hairMat);
    back.position.set(0, 1.56, -0.09);
    back.scale.z = 0.6;
    group.add(back);
  }

  // olhos
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x171310, roughness: 0.3 });
  for (const dx of [-0.055, 0.055]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 6), eyeMat);
    eye.position.set(dx, 1.697, 0.147);
    group.add(eye);
  }

  if (hat) {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.03, 12), new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.9 }));
    brim.position.y = 1.8;
    group.add(brim);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.12, 12), new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.9 }));
    cap.position.y = 1.86;
    group.add(cap);
  }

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
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.1, 0.27), shoeMat);
    shoe.position.set(0, -0.63, 0.05);
    pivot.add(shoe);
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

  return {
    group,
    torso,
    head,
    hairMesh,
    arms,
    legs,
    shirtMat,
    setShirt: (color) => shirtMat.color.set(color),
  };
}
