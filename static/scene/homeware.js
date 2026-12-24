import * as THREE from '/vendor/three.module.min.js';
import { BOOK_COLORS, GEO, add, blob, canvasTexture, cast, mat, rand, roundedBox } from './kit.js';
import { armchair, pottedPlant } from './furniture.js';
import { CATS } from './characters.js';
import { Pet } from './actors.js';
import { bake } from './bake.js';

export const ROOM = { w: 4.2, d: 3.4, h: 3 };

/*
 * kind: floor (lies under everything), solid (stands and blocks the way), top (may stand on furniture), wall (hangs, `y` is its middle).
 * size: width and depth, or width and height for things on the wall. `high`: where the things on top of it stand.
 */
export const WARES = {
  rug: { kind: 'floor', size: [2.6, 1.8] }, desk: { kind: 'solid', size: [1.4, 0.7], high: 0.77 }, chair: { kind: 'solid', size: [0.5, 0.5] },
  lamp: { kind: 'solid', size: [0.42, 0.42] }, shelf: { kind: 'solid', size: [1.1, 0.36], high: 1.02 }, plant: { kind: 'solid', size: [0.5, 0.5] },
  bed: { kind: 'solid', size: [1.3, 2.1] }, armchair: { kind: 'solid', size: [0.95, 0.9] }, bookcase: { kind: 'solid', size: [1.3, 0.38] },
  globe: { kind: 'solid', size: [0.5, 0.5] }, telescope: { kind: 'solid', size: [0.7, 0.7] }, piano: { kind: 'solid', size: [1.5, 0.66], high: 1.2 },
  fireplace: { kind: 'solid', size: [1.5, 0.42], high: 1.24 }, candles: { kind: 'top', size: [0.24, 0.24] }, cat: { kind: 'solid', size: [0.5, 0.6] },
  aquarium: { kind: 'solid', size: [1, 0.42] }, table: { kind: 'solid', size: [1.1, 1.1], high: 0.76 }, tent: { kind: 'solid', size: [1.6, 1.5] },
  picture: { kind: 'wall', size: [0.86, 0.64], y: 1.7 }, garland: { kind: 'wall', size: [2.4, 0.4], y: 2.62 }, dombra: { kind: 'wall', size: [0.36, 1.1], y: 1.55 },
  clock: { kind: 'wall', size: [0.5, 0.5], y: 2.05 },
};

const oak = () => mat(0xb98a5c, { roughness: 0.55 });
const dark = () => mat(0x5a3b26, { roughness: 0.6 });
const cream = () => mat(0xf2eadc, { roughness: 0.7 });
const brass = () => mat(0xd4a94f, { metalness: 0.9, roughness: 0.3 });
const glow = (color) => new THREE.MeshBasicMaterial({ color });
const spines = BOOK_COLORS.slice(0, 6);

function books(g, { x0, x1, y, z, room, tall }) {
  let x = x0;
  while (room.left > 0) {
    const w = rand(0.035, 0.06), h = tall * rand(0.72, 0.95);
    if (x + w > x1) return;
    add(g, GEO.box, mat(spines[(room.left * 5 + (room.left >> 2)) % spines.length], { roughness: 0.75 }), [x + w / 2, y + h / 2, z], [w, h, 0.2]);
    x += w + 0.004;
    room.left -= 1;
  }
}

function caseOf(g, w, h, d, rows, count) {
  add(g, GEO.box, dark(), [0, h / 2, -d / 2 + 0.015], [w, h, 0.03]);
  for (const s of [-1, 1]) add(g, GEO.box, oak(), [s * (w / 2 - 0.02), h / 2, 0], [0.04, h, d]);
  const step = (h - 0.08) / rows, room = { left: count };
  for (let i = 0; i <= rows; i++) add(g, GEO.box, oak(), [0, 0.04 + i * step, 0], [w - 0.02, 0.035, d]);
  for (let i = rows - 1; i >= 0; i--) books(g, { x0: -w / 2 + 0.06, x1: w / 2 - 0.08, y: 0.06 + i * step, z: 0.01, room, tall: step - 0.06 });
}

const PICTURES = [
  (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#f6b26b'); sky.addColorStop(0.6, '#f9d9a8'); sky.addColorStop(1, '#7ea172');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff3d6'; g.beginPath(); g.arc(w * 0.68, h * 0.34, 22, 0, 7); g.fill();
    for (const [c, y, a] of [['#6d7fa8', 0.62, 34], ['#4d6a6d', 0.72, 22], ['#3c5a42', 0.84, 12]]) {
      g.fillStyle = c; g.beginPath(); g.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) g.lineTo(x, h * y - Math.abs(Math.sin(x / 41 + a)) * a);
      g.lineTo(w, h); g.fill();
    }
  },
  (g, w, h) => {
    g.fillStyle = '#efe4cf'; g.fillRect(0, 0, w, h);
    BOOK_COLORS.slice(0, 9).forEach((c, i) => { g.fillStyle = c; const k = 60 + (i * 37) % 60; g.fillRect(28 + i * 22, h - 22 - k, 18, k); });
    g.fillStyle = '#5a3b26'; g.fillRect(16, h - 22, w - 32, 8);
  },
  (g, w, h) => {
    g.fillStyle = '#16324f'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f7e9b0'; g.beginPath(); g.arc(w * 0.3, h * 0.36, 26, 0, 7); g.fill();
    g.fillStyle = '#16324f'; g.beginPath(); g.arc(w * 0.35, h * 0.32, 22, 0, 7); g.fill();
    g.fillStyle = '#fff'; for (let i = 0; i < 34; i++) g.fillRect((i * 73) % w, (i * 41) % (h * 0.8), 2, 2);
  },
];
const pictures = [];
const picture = (i) => (pictures[i] ||= new THREE.MeshStandardMaterial({ map: canvasTexture(256, 180, PICTURES[i]), roughness: 0.7 }));

const BUILD = {
  rug(g, o) {
    const tex = canvasTexture(384, 264, (c, w, h) => {
      const [base, line] = [['#8c3b3b', '#e6b45c'], ['#2f5d62', '#f0dcb0']][o.n % 2];
      c.fillStyle = base; c.fillRect(0, 0, w, h);
      c.strokeStyle = line; c.lineWidth = 8; c.strokeRect(14, 14, w - 28, h - 28);
      c.lineWidth = 3; c.strokeRect(28, 28, w - 56, h - 56);
      c.fillStyle = line;
      for (let x = 64; x < w - 40; x += 64) for (let y = 66; y < h - 40; y += 66) {
        c.beginPath(); c.moveTo(x, y - 20); c.quadraticCurveTo(x + 5, y - 5, x + 20, y); c.quadraticCurveTo(x + 5, y + 5, x, y + 20);
        c.quadraticCurveTo(x - 5, y + 5, x - 20, y); c.quadraticCurveTo(x - 5, y - 5, x, y - 20); c.fill();
      }
    });
    add(g, GEO.box, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }), [0, 0.009, 0], [2.6, 0.018, 1.8]);
  },
  desk(g) {
    add(g, roundedBox(1.4, 0.05, 0.7, 0.04), oak(), [0, 0.745, 0]);
    for (const x of [-0.62, 0.62]) for (const z of [-0.27, 0.27]) add(g, GEO.cyl, dark(), [x, 0.36, z], [0.028, 0.72, 0.028]);
    add(g, GEO.box, oak(), [0.36, 0.63, 0], [0.5, 0.16, 0.6]);
    add(g, GEO.low, brass(), [0.36, 0.63, 0.31], 0.018);
    add(g, GEO.box, cream(), [-0.25, 0.782, 0.06], [0.3, 0.02, 0.21], [0, 0.15, 0]);
    add(g, GEO.box, mat(0x2f5d62), [-0.25, 0.772, 0.06], [0.33, 0.012, 0.23], [0, 0.15, 0]);
  },
  chair(g) {
    add(g, roundedBox(0.44, 0.05, 0.42, 0.04), oak(), [0, 0.45, 0]);
    add(g, roundedBox(0.4, 0.04, 0.38, 0.04), mat(0xc98f2e, { roughness: 0.9 }), [0, 0.485, 0]);
    for (const x of [-0.18, 0.18]) {
      for (const z of [-0.17, 0.17]) add(g, GEO.cyl, dark(), [x, 0.21, z], [0.02, 0.42, 0.02]);
      add(g, GEO.cyl, dark(), [x, 0.7, -0.18], [0.02, 0.5, 0.02]);
    }
    add(g, roundedBox(0.42, 0.14, 0.03, 0.012), oak(), [0, 0.88, -0.18]);
  },
  lamp(g) {
    add(g, GEO.cyl, brass(), [0, 0.02, 0], [0.17, 0.04, 0.17]);
    add(g, GEO.cyl, brass(), [0, 0.8, 0], [0.016, 1.55, 0.016]);
    add(g, new THREE.CylinderGeometry(0.15, 0.24, 0.3, 24, 1, true), mat(0xf3dfb8, { emissive: 0xffc27a, emissiveIntensity: 0.7, side: THREE.DoubleSide }), [0, 1.6, 0]);
    return { light: { y: 1.55, color: 0xffc27a, k: 1 } };
  },
  shelf(g, o) { caseOf(g, 1.1, 1, 0.34, 2, 10 + Math.min(20, o.books)); },
  bookcase(g, o) { caseOf(g, 1.3, 2.1, 0.36, 5, Math.max(6, Math.min(100, o.books * 4))); },
  plant(g) { pottedPlant(g, 0, 0, 0, 1.55, 0xb5653a); },
  bed(g) {
    add(g, roundedBox(1.3, 0.24, 2.05, 0.05), oak(), [0, 0.2, 0]);
    add(g, roundedBox(1.2, 0.18, 1.95, 0.07), cream(), [0, 0.38, 0]);
    add(g, roundedBox(1.26, 0.1, 1.3, 0.04), mat(0x5e7f8c, { roughness: 0.95 }), [0, 0.47, 0.34]);
    add(g, roundedBox(1.26, 0.04, 0.26, 0.02), mat(0xe9d9bd, { roughness: 0.95 }), [0, 0.53, -0.24]);
    for (const x of [-0.29, 0.29]) add(g, roundedBox(0.5, 0.13, 0.32, 0.06), mat(0xffffff, { roughness: 0.95 }), [x, 0.52, -0.72], 1, [0.18, 0, 0]);
    add(g, roundedBox(1.3, 0.7, 0.07, 0.03), oak(), [0, 0.55, -1.0]);
  },
  armchair(g, o) {
    armchair(g, 0, 0, 0, { cloth: mat([0x8a3a2e, 0x3d5c45][o.n % 2], { roughness: 0.8 }), cushion: mat([0xa8503f, 0x54785d][o.n % 2], { roughness: 0.85 }), darkWood: dark() });
  },
  globe(g) {
    const map = canvasTexture(256, 128, (c, w, h) => {
      c.fillStyle = '#3f7fa8'; c.fillRect(0, 0, w, h); c.fillStyle = '#8fae6a';
      for (const [x, y, a, b] of [[58, 42, 24, 20], [74, 86, 14, 24], [138, 50, 18, 16], [142, 78, 16, 24], [186, 44, 38, 20], [214, 92, 16, 9]]) { c.beginPath(); c.ellipse(x, y, a, b, 0.3, 0, 7); c.fill(); }
    });
    for (const a of [0, 2.1, 4.2]) add(g, GEO.cyl, dark(), [Math.cos(a) * 0.12, 0.24, Math.sin(a) * 0.12], [0.018, 0.5, 0.018], [Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3]);
    add(g, new THREE.TorusGeometry(0.255, 0.012, 8, 40), brass(), [0, 0.76, 0], 1, [0, 0, 0.4]);
    const ball = add(g, GEO.sphere, new THREE.MeshStandardMaterial({ map, roughness: 0.5 }), [0, 0.76, 0], 0.235);
    return { live: [ball], tick: (t) => { ball.rotation.y = t * 0.15; } };
  },
  telescope(g) {
    for (const a of [0.5, 2.6, 4.7]) add(g, GEO.cyl, dark(), [Math.cos(a) * 0.16, 0.5, Math.sin(a) * 0.16], [0.016, 1.04, 0.016], [Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3]);
    add(g, GEO.low, brass(), [0, 1.0, 0], 0.045);
    add(g, GEO.cyl, mat(0x27384f, { roughness: 0.35, metalness: 0.4 }), [0, 1.12, 0], [0.062, 0.8, 0.062], [1.05, 0, 0]);
    add(g, GEO.cyl, brass(), [0, 1.305, 0.325], [0.075, 0.07, 0.075], [1.05, 0, 0]);
    add(g, GEO.cyl, brass(), [0, 0.915, -0.36], [0.03, 0.12, 0.03], [1.05, 0, 0]);
  },
  piano(g) {
    const black = mat(0x1d1b1e, { roughness: 0.18, metalness: 0.1 });
    add(g, roundedBox(1.5, 1.15, 0.36, 0.03), black, [0, 0.6, -0.14]);
    add(g, GEO.box, black, [0, 0.66, 0.16], [1.5, 0.1, 0.34]);
    add(g, GEO.box, cream(), [0, 0.722, 0.19], [1.36, 0.02, 0.2]);
    for (let i = 0; i < 35; i++) if (![2, 6].includes(i % 7)) add(g, GEO.box, black, [-0.64 + i * 0.0385, 0.742, 0.15], [0.02, 0.02, 0.12]);
    for (const x of [-0.68, 0.68]) add(g, GEO.box, black, [x, 0.3, 0.28], [0.07, 0.62, 0.07]);
    add(g, GEO.box, cream(), [0, 0.92, 0.07], [0.42, 0.28, 0.01], [-0.18, 0, 0]);
    add(g, GEO.box, brass(), [0, 0.12, 0.06], [0.2, 0.02, 0.12]);
  },
  fireplace(g) {
    const stone = mat(0xd9d2c5, { roughness: 0.8 }), soot = mat(0x2a2320, { roughness: 1 });
    for (const x of [-0.6, 0.6]) add(g, GEO.box, stone, [x, 0.55, 0], [0.3, 1.1, 0.4]);
    add(g, GEO.box, stone, [0, 0.98, 0], [1.5, 0.26, 0.4]);
    add(g, GEO.box, mat(0x6e4127, { roughness: 0.5 }), [0, 1.2, 0.01], [1.62, 0.07, 0.42]);
    add(g, GEO.box, soot, [0, 0.45, -0.17], [0.95, 0.9, 0.04]);
    add(g, GEO.box, soot, [0, 0.03, 0.02], [0.95, 0.06, 0.38]);
    for (const [y, a] of [[0.12, 0.25], [0.2, -0.3]]) add(g, GEO.cyl, dark(), [0, y, 0], [0.05, 0.6, 0.05], [Math.PI / 2 * 0.95, a, Math.PI / 2]);
    const fire = [[0, 0.5, 0xff8a2a], [-0.14, 0.34, 0xffb347], [0.15, 0.38, 0xffa53a], [0.02, 0.26, 0xffe28a]].map(([x, h, c], i) => {
      const f = add(g, GEO.cone, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9 }), [x, 0.18 + h / 2, 0.02 + i * 0.012], [0.12, h, 0.1]);
      return { f, h, i };
    });
    return { live: fire.map(({ f }) => f), light: { y: 0.6, z: 0.5, color: 0xff9a4a, k: 1.5, flicker: true },
      tick: (t) => fire.forEach(({ f, h, i }) => { f.scale.y = h * (0.85 + Math.sin(t * (8 + i * 2.1) + i) * 0.16); }) };
  },
  candles(g) {
    add(g, GEO.cyl, brass(), [0, 0.01, 0], [0.12, 0.02, 0.12]);
    const flames = [[-0.045, 0.18, 0.02], [0.05, 0.13, 0.03], [0, 0.09, -0.055]].map(([x, h, z]) => {
      add(g, GEO.cyl, cream(), [x, h / 2 + 0.02, z], [0.026, h, 0.026]);
      return add(g, GEO.low, glow(0xffc04a), [x, h + 0.05, z], [0.012, 0.03, 0.012]);
    });
    return { live: flames, tick: (t) => flames.forEach((f, i) => { f.scale.y = 0.03 * (0.9 + Math.sin(t * 9 + i * 2) * 0.18); }) };
  },
  cat(g) {
    const cat = new Pet([{ p: [0, 0], face: 0, act: 'sleep' }], CATS[0]);
    cat.go = () => {};
    cat.restTarget = cat.sleepTarget = 1;
    g.add(cat.root);
    return { live: [cat.root], tick: (t, dt) => cat.update(dt, t), poke: () => cat.poke() };
  },
  aquarium(g) {
    add(g, GEO.box, dark(), [0, 0.3, 0], [1, 0.6, 0.42]);
    add(g, GEO.box, mat(0xe7d5a8, { roughness: 1 }), [0, 0.63, 0], [0.92, 0.05, 0.36]);
    for (const [x, h, c] of [[-0.33, 0.24, 0x3f8f4e], [-0.25, 0.16, 0x4faf62], [0.3, 0.2, 0x3f8f4e]]) add(g, GEO.cone, mat(c), [x, 0.65 + h / 2, -0.05], [0.03, h, 0.03]);
    const fish = [0xff8a3d, 0xffd23f, 0xff5c8a].map((c, i) => {
      const f = new THREE.Group();
      add(f, GEO.low, mat(c, { roughness: 0.4 }), [0, 0, 0], [0.05, 0.03, 0.018]);
      add(f, GEO.cone, mat(c, { roughness: 0.4 }), [-0.06, 0, 0], [0.026, 0.04, 0.01], [0, 0, -Math.PI / 2]);
      g.add(f);
      return { f, i };
    });
    const water = add(g, GEO.box, new THREE.MeshStandardMaterial({ color: 0x7cc7e8, transparent: true, opacity: 0.28, roughness: 0.05, depthWrite: false }), [0, 0.84, 0], [0.96, 0.46, 0.39]);
    add(g, GEO.box, dark(), [0, 1.08, 0], [1, 0.04, 0.42]);
    return { live: [water, ...fish.map(({ f }) => f)], tick: (t) => fish.forEach(({ f, i }) => {
      const a = t * (0.5 + i * 0.13) + i * 2;
      f.position.set(Math.sin(a) * 0.34, 0.8 + i * 0.07 + Math.sin(t + i) * 0.015, Math.cos(a) * 0.09);
      f.rotation.y = Math.cos(a) > 0 ? 0 : Math.PI;
    }) };
  },
  table(g) {
    add(g, new THREE.CylinderGeometry(0.55, 0.53, 0.05, 40), oak(), [0, 0.73, 0]);
    add(g, GEO.cyl, dark(), [0, 0.36, 0], [0.05, 0.7, 0.05]);
    add(g, GEO.cyl, dark(), [0, 0.02, 0], [0.3, 0.04, 0.3]);
    add(g, GEO.cyl, mat(0xffffff, { roughness: 0.25 }), [0.18, 0.83, 0.1], [0.09, 0.13, 0.09]);
    add(g, GEO.low, mat(0xffffff, { roughness: 0.25 }), [0.18, 0.905, 0.1], [0.085, 0.03, 0.085]);
    for (const [x, z] of [[-0.12, 0.22], [-0.2, -0.12]]) add(g, new THREE.CylinderGeometry(0.06, 0.035, 0.055, 20), mat(0x2f6f73, { roughness: 0.3 }), [x, 0.785, z]);
  },
  tent(g) {
    const cloth = mat(0xf3ead6, { roughness: 1, side: THREE.DoubleSide }), stripe = mat(0xd98a5b, { roughness: 1, side: THREE.DoubleSide });
    const tip = [0, 1.75, 0], base = [[-0.75, 0, 0.7], [-0.75, 0, -0.7], [0.75, 0, -0.7], [0.75, 0, 0.7]];
    const face = (a, b, m) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...tip], 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
      geo.computeVertexNormals();
      add(g, geo, m);
    };
    face(base[1], base[0], cloth); face(base[2], base[1], stripe); face(base[3], base[2], cloth);
    face(base[0], [-0.32, 0, 0.74], stripe); face([0.32, 0, 0.74], base[3], stripe);
    for (const [x, , z] of base) add(g, GEO.cyl, oak(), [x * 0.485, 0.93, z * 0.485], [0.016, 2.02, 0.016], [-z * 0.52, 0, x * 0.52 * 0.93]);
    add(g, roundedBox(1.2, 0.09, 1.1, 0.04), mat(0x5e7f8c, { roughness: 1 }), [0, 0.06, -0.02]);
    add(g, roundedBox(0.4, 0.14, 0.26, 0.06), mat(0xe0a458, { roughness: 1 }), [-0.2, 0.17, -0.34], 1, [-0.3, 0.2, 0]);
    const lantern = add(g, GEO.low, glow(0xffd58a), [0, 1.2, 0], 0.05);
    return { live: [lantern], tick: (t) => { lantern.position.x = Math.sin(t * 0.8) * 0.02; } };
  },
  picture(g, o) {
    add(g, GEO.box, dark(), [0, 0, 0.02], [0.86, 0.64, 0.04]);
    add(g, GEO.plane, cream(), [0, 0, 0.042], [0.8, 0.58, 1]);
    add(g, GEO.plane, picture(o.n % 3), [0, 0, 0.044], [0.7, 0.48, 1]);
  },
  garland(g) {
    const colors = [0xffd23f, 0xff6b6b, 0x6bc8ff, 0xb98bff].map(glow);
    const y = (x) => (x / 1.2) ** 2 * 0.2 - 0.14;
    for (let i = 0; i < 12; i++) {
      const x = -1.2 + (i + 0.5) * 0.2, a = Math.atan((y(x + 0.1) - y(x - 0.1)) / 0.2);
      add(g, GEO.cyl, mat(0x2b2f35), [x, y(x), 0.03], [0.005, 0.205, 0.005], [0, 0, Math.PI / 2 + a]);
    }
    const bulbs = Array.from({ length: 11 }, (_, i) => add(g, GEO.low, colors[i % 4], [-1 + i * 0.2, y(-1 + i * 0.2) - 0.035, 0.035], [0.026, 0.036, 0.026]));
    return { live: bulbs, tick: (t) => bulbs.forEach((b, i) => b.scale.setScalar(Math.sin(t * 2 + i * 1.7) > -0.4 ? 0.032 : 0.02)) };
  },
  dombra(g) {
    const body = mat(0xc07a3a, { roughness: 0.35 });
    add(g, GEO.sphere, body, [0, -0.33, 0.06], [0.16, 0.24, 0.07]);
    add(g, GEO.sphere, mat(0xe3b574, { roughness: 0.4 }), [0, -0.33, 0.075], [0.14, 0.215, 0.06]);
    add(g, GEO.cyl, dark(), [0, -0.27, 0.137], [0.02, 0.004, 0.02], [Math.PI / 2, 0, 0]);
    add(g, GEO.box, body, [0, 0.17, 0.08], [0.035, 0.62, 0.03]);
    add(g, GEO.box, dark(), [0, 0.5, 0.08], [0.055, 0.1, 0.035]);
    for (const x of [-0.008, 0.008]) add(g, GEO.box, cream(), [x, 0.02, 0.142 - 0.03], [0.002, 0.92, 0.002], [0.05, 0, 0]);
    for (let i = 0; i < 8; i++) add(g, GEO.box, brass(), [0, -0.05 + i * 0.065, 0.097], [0.036, 0.004, 0.002]);
  },
  clock(g) {
    add(g, GEO.cyl, dark(), [0, 0, 0.025], [0.25, 0.05, 0.25], [Math.PI / 2, 0, 0]);
    add(g, GEO.cyl, cream(), [0, 0, 0.03], [0.215, 0.05, 0.215], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 12; i++) add(g, GEO.box, dark(), [Math.sin(i * Math.PI / 6) * 0.18, Math.cos(i * Math.PI / 6) * 0.18, 0.056], [0.01, 0.03, 0.004], [0, 0, -i * Math.PI / 6]);
    const hand = (len, w, z) => {
      const h = new THREE.Group();
      h.position.z = z;
      g.add(h);
      add(h, GEO.box, dark(), [0, len / 2 - 0.02, 0], [w, len, 0.004]);
      return h;
    };
    const hour = hand(0.12, 0.016, 0.06), minute = hand(0.17, 0.01, 0.065);
    let next = 0;
    return { live: [hour, minute], tick: (t) => {
      if (t < next) return;
      next = t + 5;
      const d = new Date(), m = d.getMinutes() + d.getSeconds() / 60;
      minute.rotation.z = -m * Math.PI / 30;
      hour.rotation.z = -((d.getHours() % 12) + m / 60) * Math.PI / 6;
    } };
  },
};

// A placed thing: { group, tick?, light?, poke? }. `n` tells copies of the same thing apart, `books` is how many the owner has read.
export function buildWare(id, options) {
  const group = new THREE.Group();
  const extra = BUILD[id](group, options) || {};
  if (WARES[id].kind === 'solid' && id !== 'cat') blob(group, WARES[id].size[0] + 0.35, WARES[id].size[1] + 0.35, 0.02);
  if (id !== 'rug') cast(group);
  group.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = Boolean(o.userData.cast) && !o.material.transparent && !o.material.isMeshBasicMaterial;
    o.receiveShadow = !o.material.transparent;
  });
  bake(group, { live: extra.live });
  return { group, ...extra };
}
