import * as THREE from 'three';

// Peixes da Praia do Sol: cardumes que nadam na beira do mar.
// Só eles podem ser atingidos pela katana — NPCs e pessoas nunca são afetados.

const SHORE_X_MAX = 206.6;
const Z_LIMIT = 165;
const FISH_COUNT = 64;

const BODY_COLORS = [0x8fc3dc, 0xb9d4df, 0xd9a25c, 0x7fd0bd, 0xe0c26a, 0x9aa9c9];

function makeFishMesh(color) {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color, roughness: 0.34, metalness: 0.24, envMapIntensity: 1.1,
  });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), bodyMat);
  body.scale.set(0.72, 0.56, 1.85);
  group.add(body);

  const bellyMat = new THREE.MeshStandardMaterial({
    color: 0xe8f3f6, roughness: 0.5, metalness: 0.05,
  });
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), bellyMat);
  belly.scale.set(0.6, 0.34, 1.5);
  belly.position.y = -0.04;
  group.add(belly);

  const finMat = new THREE.MeshStandardMaterial({
    color: 0x5d7f92, roughness: 0.55, metalness: 0.1,
  });

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 4), finMat);
  tail.rotation.x = -Math.PI / 2;
  tail.position.z = -0.33;
  group.add(tail);

  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 3), finMat);
  dorsal.position.set(0, 0.1, 0.02);
  group.add(dorsal);

  for (const side of [-1, 1]) {
    const sideFin = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.12, 3), finMat);
    sideFin.rotation.z = side * 1.15;
    sideFin.position.set(side * 0.08, -0.02, 0.08);
    group.add(sideFin);
  }

  group.traverse((m) => {
    if (m.isMesh) {
      m.castShadow = false;
      m.receiveShadow = false;
    }
  });

  return group;
}

export function buildFish(scene, city) {
  const group = new THREE.Group();
  group.name = 'fish-school';
  scene.add(group);

  const fish = [];
  const splashes = [];

  for (let i = 0; i < FISH_COUNT; i++) {
    const color = BODY_COLORS[i % BODY_COLORS.length];
    const mesh = makeFishMesh(color);
    const z = -Z_LIMIT + (i / FISH_COUNT) * Z_LIMIT * 2 + (Math.random() - 0.5) * 6;
    const baseX = 205.5 + Math.random() * (SHORE_X_MAX - 205.5);
    mesh.position.set(baseX, 0.1, z);
    group.add(mesh);
    fish.push({
      mesh,
      baseX,
      z,
      dir: Math.random() > 0.5 ? 1 : -1,
      speed: 0.35 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2,
      bob: 0.02 + Math.random() * 0.03,
      alive: true,
      respawn: 0,
    });
  }

  function spawnSplash(x, z) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xcfeeff,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.22, 18), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.06, z);
    scene.add(ring);
    splashes.push({ mesh: ring, mat, t: 0 });
  }

  // Retorna quantos peixes foram pescados no golpe. Nunca atinge NPCs.
  function catchNear(px, pz, facing, reach = 4.2) {
    const fx = Math.sin(facing);
    const fz = Math.cos(facing);
    let caught = 0;

    for (const f of fish) {
      if (!f.alive) continue;
      const dx = f.mesh.position.x - px;
      const dz = f.mesh.position.z - pz;
      const dist = Math.hypot(dx, dz);
      if (dist > reach) continue;
      // precisa estar na frente do golpe
      const dot = dist > 0.001 ? (dx * fx + dz * fz) / dist : 1;
      if (dot < 0.2) continue;

      f.alive = false;
      f.mesh.visible = false;
      f.respawn = 16 + Math.random() * 20;
      spawnSplash(f.mesh.position.x, f.mesh.position.z);
      caught += 1;
      if (caught >= 3) break; // um golpe pega no máximo 3 peixes
    }

    return caught;
  }

  function nearby(px, pz, range = 10) {
    let count = 0;
    for (const f of fish) {
      if (!f.alive) continue;
      if (Math.hypot(f.mesh.position.x - px, f.mesh.position.z - pz) <= range) count += 1;
    }
    return count;
  }

  function reset() {
    for (const f of fish) {
      f.alive = true;
      f.mesh.visible = true;
      f.respawn = 0;
      f.z = -Z_LIMIT + Math.random() * Z_LIMIT * 2;
      f.baseX = 205.5 + Math.random() * (SHORE_X_MAX - 205.5);
      f.mesh.position.set(f.baseX, 0.1, f.z);
    }
    for (const s of splashes) {
      scene.remove(s.mesh);
      s.mesh.geometry.dispose();
      s.mat.dispose();
    }
    splashes.length = 0;
  }

  function update(dt) {
    const t = performance.now() * 0.001;

    for (const f of fish) {
      if (!f.alive) {
        f.respawn -= dt;
        if (f.respawn <= 0) {
          f.alive = true;
          f.mesh.visible = true;
          f.z = -Z_LIMIT + Math.random() * Z_LIMIT * 2;
          f.baseX = 205.5 + Math.random() * (SHORE_X_MAX - 205.5);
          f.dir = Math.random() > 0.5 ? 1 : -1;
          f.mesh.position.set(f.baseX, 0.1, f.z);
        }
        continue;
      }

      f.z += f.dir * f.speed * dt;
      if (f.z > Z_LIMIT) { f.z = Z_LIMIT; f.dir = -1; }
      if (f.z < -Z_LIMIT) { f.z = -Z_LIMIT; f.dir = 1; }

      const x = f.baseX + Math.sin(t * 0.8 + f.phase) * 0.55;
      const y = 0.1 + Math.sin(t * 2.2 + f.phase) * f.bob;
      f.mesh.position.set(x, y, f.z);
      f.mesh.rotation.y = f.dir > 0 ? 0 : Math.PI;
      f.mesh.rotation.z = Math.sin(t * 4 + f.phase) * 0.06;
    }

    for (let i = splashes.length - 1; i >= 0; i--) {
      const s = splashes[i];
      s.t += dt;
      const k = s.t / 0.75;
      s.mesh.scale.setScalar(1 + k * 5);
      s.mat.opacity = Math.max(0, 0.9 * (1 - k));
      if (k >= 1) {
        scene.remove(s.mesh);
        s.mesh.geometry.dispose();
        s.mat.dispose();
        splashes.splice(i, 1);
      }
    }
  }

  return { group, fish, update, catchNear, nearby, reset };
}
