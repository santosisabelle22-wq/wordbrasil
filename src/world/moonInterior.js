import * as THREE from 'three';
import { makeAABB } from '../utils.js';
import { signTexture } from './textures.js';

// Lua: Ã¡rea especial acessada pela nave no dia 10.
const MOON_Y = -220;

export function buildMoon(scene) {
  const group = new THREE.Group();
  group.position.set(0, MOON_Y, 0);
  group.visible = false;
  scene.add(group);

  const colliders = [];
  const interactables = [];
  const alienSpawns = [];

  const groundMat = new THREE.MeshStandardMaterial({ color: 0x9a9a9a, roughness: 0.98, metalness: 0.05 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x6f6f6f, roughness: 1, metalness: 0.02 });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x7e7e7e, roughness: 0.95 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xb8c0c8, roughness: 0.25, metalness: 0.85 });
  const glowMat = new THREE.MeshStandardMaterial({ color: 0x7fd8ff, emissive: 0x7fd8ff, emissiveIntensity: 1.5, roughness: 0.2 });

  const add = (m, cast=true) => { m.castShadow = cast; m.receiveShadow = true; group.add(m); return m; };
  const box = (w,h,d,x,y,z,mat,cast=true) => { const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat); m.position.set(x,y,z); return add(m,cast); };
  const cyl = (rt,rb,h,seg,x,y,z,mat,cast=true) => { const m=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,seg),mat); m.position.set(x,y,z); return add(m,cast); };

  // chÃ£o lunar
  const floor = new THREE.Mesh(new THREE.CircleGeometry(55, 48), groundMat);
  floor.rotation.x = -Math.PI/2;
  floor.position.y = 0;
  floor.receiveShadow = true;
  group.add(floor);

  // crateras
  for (const [x,z,r] of [[-18,-10,4], [15,-18,3], [20,12,5], [-10,20,3.5], [0,-28,2.5], [-28,8,2.8]]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r*0.7, r, 24), new THREE.MeshStandardMaterial({ color: 0x7a7a7a, roughness: 1, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI/2; ring.position.set(x,0.02,z); ring.receiveShadow = true; group.add(ring);
    const pit = new THREE.Mesh(new THREE.CircleGeometry(r*0.7, 24), darkMat);
    pit.rotation.x = -Math.PI/2; pit.position.set(x,0.01,z); pit.receiveShadow = true; group.add(pit);
  }

  // rochas
  for (const [x,z,s] of [[-8,-6,1],[12,6,1.4],[-20,15,1.2],[24,-8,1.1],[-5,28,0.9],[30,0,1.5],[-30,-20,1.3]]) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat);
    rock.position.set(x, s*0.45, z);
    rock.rotation.set(Math.random(), Math.random(), Math.random());
    add(rock);
    colliders.push(makeAABB(x, z, s*1.4, s*1.4, 0, s*1.4));
  }

  // bandeira
  cyl(0.05,0.05,2.2,8, -6,1.1, -4, metalMat);
  colliders.push(makeAABB(-6,-4,0.3,0.3,0,2.2));
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.2,0.7), new THREE.MeshBasicMaterial({ color: 0x2f8a4f, side: THREE.DoubleSide }));
  flag.position.set(-5.4,1.8,-4); add(flag,false);

  // mÃ³dulo de pouso / nave (retorno)
  const ship = new THREE.Group();
  ship.position.set(0,0,0);
  group.add(ship);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.2, 3.2, 10), metalMat);
  body.position.y = 1.8; body.castShadow = true; body.receiveShadow = true; ship.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.45, 2.2, 10), new THREE.MeshStandardMaterial({ color: 0xd65a4a, roughness: 0.5, metalness: 0.3 }));
  nose.position.y = 4.5; nose.castShadow = true; ship.add(nose);
  for (let i=0;i<4;i++){ const a=i/4*Math.PI*2; const leg=new THREE.Mesh(new THREE.CylinderGeometry(0.08,0.12,2.2,6), metalMat); leg.position.set(Math.cos(a)*1.8,0.8,Math.sin(a)*1.8); leg.rotation.z = Math.cos(a)*0.5; leg.rotation.x = -Math.sin(a)*0.5; ship.add(leg); }
  const windowM = new THREE.Mesh(new THREE.CircleGeometry(0.45, 16), glowMat);
  windowM.position.set(0,2.3,1.35); ship.add(windowM);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.7,1.2,10), new THREE.MeshBasicMaterial({ color: 0x7fd8ff, transparent:true, opacity:0.35 }));
  flame.position.y = -0.2; flame.rotation.x = Math.PI; ship.add(flame);

  colliders.push(makeAABB(0,0,3.2,3.2,0,5.5));

  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2,0.8), new THREE.MeshBasicMaterial({ map: signTexture('NAVE ESPACIAL - VOLTAR', { bg:'#123a5a', fg:'#eaf7ff' }), toneMapped:false }));
  sign.position.set(0, 1.0, 3.2); sign.rotation.y = Math.PI; add(sign,false);

  interactables.push({ kind:'moonReturn', label:'Entrar na nave e voltar para a Terra', x:0, z:3.8, radius:2.4 });

  // terra no cÃ©u (decor)
  const earth = new THREE.Mesh(new THREE.SphereGeometry(4, 20, 20), new THREE.MeshStandardMaterial({ color: 0x3a78c8, emissive: 0x1a3a66, emissiveIntensity: 0.5, roughness: 0.8 }));
  earth.position.set(-35, 28, -35); add(earth,false);

  // estrelas (pontos)
  const starGeo = new THREE.BufferGeometry();
  const starCount = 400;
  const pos = new Float32Array(starCount*3);
  for(let i=0;i<starCount;i++){ pos[i*3]=(Math.random()-0.5)*180; pos[i*3+1]=20+Math.random()*60; pos[i*3+2]=(Math.random()-0.5)*180; }
  starGeo.setAttribute('position', new THREE.BufferAttribute(pos,3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.6, sizeAttenuation: true }));
  group.add(stars);

  // spawns de aliens na lua
  for (const [x,z] of [[-15,-15],[18,-12],[-22,10],[20,18],[0,25],[-8,-25],[28,5],[-28,-5]]) {
    alienSpawns.push({ x, z });
  }

  const state = {
    group,
    colliders: [],
    interactables: [],
    alienSpawns,
    floorY: MOON_Y + 0.07,
    active: false,
    spawn: { x: 0, y: MOON_Y + 0.07, z: 6.5 },
  };

  function addWorldInteractable(kind, label, localX, localZ, radius) {
    state.interactables.push({ kind, label, x: group.position.x + localX, z: group.position.z + localZ, radius });
  }

  state.open = (worldX = 0, worldZ = 0) => {
    state.active = true;
    group.visible = true;
    group.position.set(worldX, MOON_Y, worldZ);
    state.colliders.length = 0;
    // colisores locais fixos (rochas + nave)
    const local = [
      {cx:-8,cz:-6,w:1.4,d:1.4,minY:0,maxY:1.4},{cx:12,cz:6,w:2.0,d:2.0,minY:0,maxY:2.0},
      {cx:-20,cz:15,w:1.7,d:1.7,minY:0,maxY:1.7},{cx:24,cz:-8,w:1.5,d:1.5,minY:0,maxY:1.5},
      {cx:-5,cz:28,w:1.3,d:1.3,minY:0,maxY:1.3},{cx:30,cz:0,w:2.1,d:2.1,minY:0,maxY:2.1},
      {cx:-30,cz:-20,w:1.8,d:1.8,minY:0,maxY:1.8},{cx:-6,cz:-4,w:0.3,d:0.3,minY:0,maxY:2.2},
      {cx:0,cz:0,w:3.2,d:3.2,minY:0,maxY:5.5},
    ];
    for (const c of local) {
      state.colliders.push(makeAABB(group.position.x + c.cx, group.position.z + c.cz, c.w, c.d, MOON_Y + c.minY, MOON_Y + c.maxY));
    }
    state.interactables.length = 0;
    addWorldInteractable('moonReturn', 'Entrar na nave e voltar para a Terra', 0, 3.8, 2.4);
    state.spawn.x = group.position.x;
    state.spawn.z = group.position.z + 6.5;
    state.spawn.y = MOON_Y + 0.07;
  };
  state.close = () => {
    state.active = false;
    group.visible = false;
    state.interactables.length = 0;
  };
  return state;
}
