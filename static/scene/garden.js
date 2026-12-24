import * as THREE from '/vendor/three.module.min.js';
import { ARCADE_Z, FOUNTAIN, FRONT_Z, HALF_W } from './layout.js';
import { BOOK_COLORS, GEO, THEMES, add, blob, canvasTexture, cast, glowTexture, hash, mat, pick, rand, roundedBox } from './kit.js';
import { floorLamp, pottedPlant, sofa } from './furniture.js';

export function buildGarden(room, refs, m, bookcase) {
  const depth = FRONT_Z - ARCADE_Z - 0.25;
  const midZ = (FRONT_Z + ARCADE_Z + 0.25) / 2;
  const tileTex = canvasTexture(512, 512, (g, w, h) => {
    const n = 8, size = w / n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const l = rand(70, 82);
        g.fillStyle = (i + j) % 2 ? `hsl(34, 22%, ${l}%)` : `hsl(30, 18%, ${l - 9}%)`;
        g.fillRect(i * size, j * size, size, size);
        for (let k = 0; k < 6; k++) {
          g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},0.05)`;
          g.beginPath();
          g.arc(i * size + rand(0, size), j * size + rand(0, size), rand(3, 12), 0, Math.PI * 2);
          g.fill();
        }
      }
    }
    g.strokeStyle = 'rgba(60,45,35,0.45)';
    g.lineWidth = 3;
    for (let k = 0; k <= n; k++) {
      g.beginPath(); g.moveTo(k * size, 0); g.lineTo(k * size, h); g.stroke();
      g.beginPath(); g.moveTo(0, k * size); g.lineTo(w, k * size); g.stroke();
    }
  }, [HALF_W / 2, depth / 4]);
  add(room, GEO.plane, mat(0xffffff, { map: tileTex, roughness: 0.62 }), [0, 0.004, midZ], [HALF_W * 2, depth, 1], [-Math.PI / 2, 0, 0]);
  const border = mat(0x6b5a4c, { roughness: 0.8 });
  add(room, GEO.box, border, [0, 0.008, ARCADE_Z + 0.3], [HALF_W * 2, 0.012, 0.12]);
  const ringTex = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#8f7e6c';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d8c7ad';
    for (let r = 20; r < 128; r += 16) {
      g.lineWidth = r % 32 ? 3 : 7;
      g.beginPath();
      g.arc(w / 2, h / 2, r, 0, Math.PI * 2);
      g.stroke();
    }
  });
  add(room, new THREE.CircleGeometry(1, 48), mat(0xffffff, { map: ringTex, roughness: 0.7 }), [FOUNTAIN.x, 0.006, FOUNTAIN.z], 2.6, [-Math.PI / 2, 0, 0]);

  const frame = m.darkWood;
  const sky = new THREE.Group();
  sky.position.set(0, 8.96, midZ);
  room.add(sky);
  add(sky, GEO.plane, refs.glass, [0, 0, 0], [12, depth - 2, 1], [Math.PI / 2, 0, 0]);
  for (let x = -6; x <= 6; x += 2) add(sky, GEO.box, frame, [x, -0.04, 0], [0.12, 0.1, depth - 2]);
  for (const z of [-(depth - 2) / 2, 0, (depth - 2) / 2]) add(sky, GEO.box, frame, [0, -0.04, z], [12.2, 0.1, 0.12]);
  const skyLight = new THREE.PointLight(0xffe2b8, THEMES.dark.lamp, 16, 1.3);
  skyLight.position.set(0, 5.6, FOUNTAIN.z);
  room.add(skyLight);
  refs.lamps.push(skyLight);

  buildFountain(room, refs, m);

  const bark = mat(0x5b3a26, { roughness: 0.9 });
  const greens = [0x4f8f3e, 0x3f7a35, 0x5aa846, 0x467f39].map((c) => mat(c, { roughness: 0.8, flatShading: true }));
  const stone = mat(0x9c8b78, { roughness: 0.85 });
  for (const s of [-1, 1]) {
    for (const z of [13.6, 16.6]) {
      const tree = new THREE.Group();
      tree.position.set(s * 6.8, 0, z);
      room.add(tree);
      add(tree, roundedBox(1.05, 0.55, 1.05, 0.08), stone, [0, 0.275, 0]);
      add(tree, GEO.box, mat(0x3a2718), [0, 0.56, 0], [0.92, 0.02, 0.92]);
      add(tree, new THREE.CylinderGeometry(0.07, 0.13, 2.1, 10), bark, [0, 1.6, 0]);
      for (const [rx, rz] of [[0.6, 0.3], [-0.5, -0.4]]) add(tree, new THREE.CylinderGeometry(0.03, 0.05, 0.8, 8), bark, [rz * 0.4, 2.2, rx * 0.3], 1, [rx, 0, rz]);
      const crown = new THREE.Group();
      crown.position.set(0, 2.6, 0);
      tree.add(crown);
      const seed = hash(`${s}${z}`);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + seed;
        const r = i === 0 ? 0 : 0.42 + (i % 3) * 0.12;
        add(crown, GEO.low, greens[(seed + i) % greens.length], [Math.cos(a) * r, (i % 3) * 0.22 - 0.1 + (i === 0 ? 0.35 : 0), Math.sin(a) * r], 0.42 + ((seed >> i) % 3) * 0.08);
      }
      crown.userData.seed = (seed % 100) / 10;
      refs.sway.push(crown);
      refs.live.push(crown);
      refs.trees.push({ tree, crown });
      blob(tree, 1.7, 1.7);
      cast(tree);
    }
    const isle = s * 11.4;
    bookcase(room, 'room', isle + s * 0.23, 15, s * Math.PI / 2, 3.4, 1.7);
    bookcase(room, 'room', isle - s * 0.23, 15, -s * Math.PI / 2, 3.4, 1.7);
    for (const z of [13.7, 16.3]) pottedPlant(room, isle, 1.75, z, 0.8, 0x7a5a8a);
    const teal = mat(0x2f6b6a, { roughness: 0.55 });
    sofa(room, s * 2.9, 15, -s * Math.PI / 2, 0.95, { leather: teal, cushion: mat(0x3d8584, { roughness: 0.6 }), darkWood: m.darkWood });
    const side = new THREE.Group();
    side.position.set(s * 2.9, 0, 13.9);
    room.add(side);
    add(side, GEO.cyl, m.walnut, [0, 0.5, 0], [0.28, 0.04, 0.28]);
    add(side, GEO.cyl, m.darkWood, [0, 0.25, 0], [0.035, 0.5, 0.035]);
    add(side, GEO.cyl, mat(0xf3ede2, { roughness: 0.3 }), [0.06, 0.56, 0], [0.05, 0.08, 0.05]);
    add(side, GEO.box, mat(pick(BOOK_COLORS.map((c) => new THREE.Color(c).getHex()))), [-0.08, 0.54, 0.02], [0.2, 0.04, 0.15], [0, 0.5, 0]);
    cast(side);
    floorLamp(room, s * 4.0, 16.8, refs, { brass: m.brass, shade: mat(0xe9d2a6, { emissive: 0xffc27a, emissiveIntensity: 0.55, roughness: 0.6, side: THREE.DoubleSide }) }, glowTexture('rgba(255,190,110,0.7)', 'rgba(255,190,110,0)'));
  }
  const bed = new THREE.Group();
  bed.position.set(-8.4, 0, 18.15);
  room.add(bed);
  add(bed, new THREE.TorusGeometry(0.3, 0.1, 10, 28), mat(0x8e5572, { roughness: 0.9 }), [0, 0.09, 0], 1, [Math.PI / 2, 0, 0]);
  add(bed, new THREE.CircleGeometry(0.3, 24), mat(0xe9c46a, { roughness: 0.95 }), [0, 0.05, 0], 1, [-Math.PI / 2, 0, 0]);
  blob(bed, 0.9, 0.9);
}

export function buildFountain(room, refs, m) {
  const f = new THREE.Group();
  f.position.set(FOUNTAIN.x, 0, FOUNTAIN.z);
  room.add(f);
  const stone = mat(0xcbbca6, { roughness: 0.55 });
  const darkStone = mat(0x6d6257, { roughness: 0.9 });
  const R = FOUNTAIN.r;
  add(f, new THREE.CylinderGeometry(R + 0.05, R + 0.12, 0.52, 48, 1, true), stone, [0, 0.26, 0]);
  add(f, new THREE.CylinderGeometry(R - 0.12, R - 0.12, 0.5, 48, 1, true), mat(0xcbbca6, { roughness: 0.55, side: THREE.DoubleSide }), [0, 0.27, 0]);
  add(f, new THREE.RingGeometry(R - 0.13, R + 0.08, 48), stone, [0, 0.52, 0], 1, [-Math.PI / 2, 0, 0]);
  add(f, new THREE.TorusGeometry(R - 0.02, 0.07, 8, 48), stone, [0, 0.53, 0], 1, [Math.PI / 2, 0, 0]);
  add(f, new THREE.CircleGeometry(R - 0.12, 40), darkStone, [0, 0.06, 0], 1, [-Math.PI / 2, 0, 0]);
  const waterTex = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#3f86ad';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      g.strokeStyle = `rgba(210,240,255,${rand(0.08, 0.28)})`;
      g.lineWidth = rand(1, 3);
      g.beginPath();
      const x = rand(0, w), y = rand(0, h), r = rand(8, 30);
      g.ellipse(x, y, r, r * rand(0.3, 0.7), rand(0, 3), 0, Math.PI * rand(0.8, 1.6));
      g.stroke();
    }
  }, [3, 3]);
  const water = new THREE.MeshStandardMaterial({ map: waterTex, color: 0xffffff, roughness: 0.06, metalness: 0.15, transparent: true, opacity: 0.86, envMapIntensity: 1.6, emissive: 0x0d3a55, emissiveIntensity: 0.35 });
  const surface = add(f, new THREE.CircleGeometry(R - 0.12, 48), water, [0, 0.4, 0], 1, [-Math.PI / 2, 0, 0]);
  surface.userData.receive = false;
  add(f, new THREE.CylinderGeometry(0.16, 0.24, 1.0, 20), stone, [0, 0.55, 0]);
  add(f, GEO.sphere, stone, [0, 0.9, 0], [0.22, 0.12, 0.22]);
  add(f, new THREE.CylinderGeometry(0.64, 0.3, 0.2, 36), stone, [0, 1.12, 0]);
  add(f, new THREE.TorusGeometry(0.63, 0.04, 6, 36), stone, [0, 1.22, 0], 1, [Math.PI / 2, 0, 0]);
  add(f, new THREE.CircleGeometry(0.6, 32), water, [0, 1.2, 0], 1, [-Math.PI / 2, 0, 0]);
  add(f, new THREE.CylinderGeometry(0.06, 0.1, 0.32, 12), stone, [0, 1.36, 0]);
  add(f, GEO.sphere, stone, [0, 1.55, 0], [0.12, 0.1, 0.12]);
  const fallTex = canvasTexture(64, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      g.fillStyle = `rgba(220,245,255,${rand(0.15, 0.55)})`;
      g.fillRect(rand(0, w), rand(0, h), rand(1, 3), rand(12, 40));
    }
  }, [6, 1]);
  const fall = new THREE.MeshBasicMaterial({ map: fallTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.7 });
  const sheet = add(f, new THREE.CylinderGeometry(0.64, 0.98, 0.8, 36, 1, true), fall, [0, 0.8, 0]);
  sheet.userData.receive = false;
  const jet = add(f, new THREE.ConeGeometry(0.05, 0.5, 10, 1, true), fall, [0, 1.85, 0]);
  const ripples = [0, 1, 2].map((i) => {
    const r = add(f, new THREE.TorusGeometry(1, 0.012, 4, 48), new THREE.MeshBasicMaterial({ color: 0xe6f6ff, transparent: true, opacity: 0.5, depthWrite: false }), [0, 0.41, 0], 1, [Math.PI / 2, 0, 0]);
    r.userData.phase = i / 3;
    return r;
  });
  for (const [x, z, k] of [[0.7, 0.5, 1], [-0.8, 0.3, 0.8], [0.2, -0.9, 0.9]]) {
    add(f, new THREE.CircleGeometry(0.14 * k, 16, 0.4, Math.PI * 1.8), mat(0x4c9a46, { roughness: 0.6 }), [x, 0.41, z], 1, [-Math.PI / 2, 0, x * 3]);
  }
  for (let i = 0; i < 5; i++) add(f, new THREE.CircleGeometry(0.06, 12), m.brass, [rand(-0.9, 0.9), 0.4 - 0.33, rand(-0.9, 0.9)], 1, [-Math.PI / 2, 0, 0]);
  add(f, GEO.low, mat(0xf3a7c0, { roughness: 0.5 }), [0.7, 0.44, 0.5], [0.06, 0.04, 0.06]);
  const count = 70;
  const pos = new Float32Array(count * 3);
  const vel = new Float32Array(count * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const splash = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xe8f7ff, size: 0.07, transparent: true, opacity: 0, depthWrite: false }));
  splash.frustumCulled = false;
  f.add(splash);
  cast(f);
  sheet.castShadow = jet.castShadow = surface.castShadow = false;
  refs.fountain = { group: f, hit: f, waterTex, fallTex, ripples, jet, splash, pos, vel, count, burst: 0 };
  refs.live.push(sheet, jet, splash, ...ripples);
}
