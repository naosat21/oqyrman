import * as THREE from '/vendor/three.module.min.js';

const HALF_W = 15;
const BACK_Z = -7;
const FRONT_Z = 11;
const FRONT_LANE = 3.4;
const MID_LANE = -0.45;
const REAR_LANE = -3.15;
const BACK_LANE = -4.6;
const SOUTH_LANE = 9.2;
const SIDE_LANE = 9.4;
const WING_LANE = 13.4;
const AISLE = 5.0;
const H_LANES = [
  { z: SOUTH_LANE, span: WING_LANE },
  { z: FRONT_LANE, span: WING_LANE },
  { z: MID_LANE, span: SIDE_LANE },
  { z: REAR_LANE, span: SIDE_LANE },
  { z: BACK_LANE, span: WING_LANE },
];
const V_LANES = [-WING_LANE, -SIDE_LANE, -AISLE, AISLE, SIDE_LANE, WING_LANE];
const DOOR = { x: -HALF_W, z: FRONT_LANE };
const OUTSIDE = [-HALF_W - 0.9, FRONT_LANE];
const INSIDE = [-HALF_W + 0.8, FRONT_LANE];
const DESK = { x: -8.2, z: 5.7 };
const STAND_Y = 0.29;
const SIT_Y = 0.54;
const READER_SPEED = 1.6;
const TABLES = [{ z: 1.0, lane: MID_LANE }, { z: -1.75, lane: REAR_LANE }];
const SEATS = TABLES.flatMap((t) => [-0.6, 0.6, -1.8, 1.8, -3, 3].map((x) => ({
  x, z: t.z - 0.74, yaw: 0, lane: t.lane, aisle: x < 0 ? -AISLE : AISLE,
})));
const BOOK_COLORS = ['#8c2f39', '#2f5d62', '#d4a373', '#3d405b', '#6b705c', '#b56576', '#e0a458', '#355070', '#a44a3f', '#588157', '#c9b79c', '#264653'];
const THEMES = {
  dark: {
    bg: 0x0b0d11, outside: 0x0d0f13, wall: 0x31443d, wainscot: 0x4a2f1d, sky: 0x9c8a78, ground: 0x2e2016, hemi: 0.95,
    sun: 0xffc890, sunI: 0.7, fire: 34, lamp: 11, glass: 0x1a2c52, glassI: 0.8, floor: 0xd8c6b2,
    env: 0.45, beam: 0.05, pool: 0.38, exposure: 1.15, fog: [14, 46],
  },
  light: {
    bg: 0xcfc4b1, outside: 0xbfb29b, wall: 0xa7b59e, wainscot: 0x7c5434, sky: 0xfbf8f0, ground: 0x8f7a66, hemi: 1.25,
    sun: 0xfff1d6, sunI: 2.6, fire: 8, lamp: 1.2, glass: 0x9cc8e6, glassI: 0.55, floor: 0xffffff,
    env: 0.7, beam: 0.2, pool: 0.12, exposure: 1.0, fog: [18, 60],
  },
};
const SPECIES = {
  flame: { fur: 0xff7a35, belly: 0xffcf72, limb: 0xe75d24, glow: 0x8a2c00, eye: 0x9a3b12 },
  owl: { fur: 0x8d6449, belly: 0xedd9b6, limb: 0xe0a043, eye: 0xf2a51a, mark: 0x6a4630 },
  cat: { fur: 0x9ba4b0, belly: 0xf3efe8, limb: 0x7f8894, eye: 0x63a85a, mark: 0x6f7885 },
  fox: { fur: 0xe8772f, belly: 0xfbf2e6, limb: 0x3a2a22, eye: 0xc0702a },
  leopard: { fur: 0xd8d9d6, belly: 0xfbf8f1, limb: 0xc6c7c3, eye: 0x6fb3a4, mark: 0x3d3f48 },
  leaf: { fur: 0x72b85c, belly: 0xdcf0bb, limb: 0x4e8c3e, eye: 0x3f6b2f },
  bear: { fur: 0x8a5a3c, belly: 0xdcb88f, limb: 0x6e4630, eye: 0x5a3a28 },
};
const LIBRARIAN_SPOTS = [
  { p: [DESK.x, 5.0], via: [DESK.x, FRONT_LANE], face: 0, act: 'desk' },
  { p: [-WING_LANE, -2.5], face: -Math.PI / 2, act: 'shelf' },
  { p: [-WING_LANE, 0.4], face: -Math.PI / 2, act: 'shelf' },
  { p: [-7.0, SOUTH_LANE + 0.9], via: [-7.0, SOUTH_LANE], face: 0, act: 'shelf' },
  { p: [9.8, SOUTH_LANE + 0.9], via: [9.8, SOUTH_LANE], face: 0, act: 'shelf' },
  { p: [-6.4, BACK_LANE], face: Math.PI, act: 'shelf' },
  { p: [6.4, BACK_LANE], face: Math.PI, act: 'shelf' },
  { p: [WING_LANE, -2.5], face: Math.PI / 2, act: 'shelf' },
  { p: [WING_LANE, 6.2], face: Math.PI / 2, act: 'shelf' },
  { p: [-2.4, BACK_LANE], face: Math.PI, act: 'shelf' },
  { p: [2.4, BACK_LANE], face: Math.PI, act: 'shelf' },
];
const CAT_SPOTS = [
  { p: [1.2, -5.0], via: [1.2, BACK_LANE], face: Math.PI, act: 'sleep' },
  { p: [-1.2, -5.0], via: [-1.2, BACK_LANE], face: Math.PI, act: 'sleep' },
  { p: [-2.4, MID_LANE], face: 0, act: 'sit' },
  { p: [2.4, REAR_LANE], face: 0, act: 'sit' },
  { p: [0, MID_LANE], face: 0, act: 'sit' },
  { p: [7.2, 5.2], via: [7.2, FRONT_LANE], face: 0, act: 'sleep' },
  { p: [-2, FRONT_LANE], face: 0, act: 'sit' },
  { p: [4.5, FRONT_LANE], face: 0, act: 'sit' },
  { p: [SIDE_LANE, -1.2], face: Math.PI / 2, act: 'sit' },
  { p: [2.2, 6.3], via: [AISLE, 6.3], face: -Math.PI / 2, act: 'sleep' },
];
const sitSpot = (x, z, face, via) => ({ p: [x + Math.sin(face) * 0.62, z + Math.cos(face) * 0.62], via, face, act: 'sit', seat: [x, z] });
const VISITOR_SPOTS = [
  { p: [-11.6, -5.5], via: [-11.6, BACK_LANE], face: Math.PI, act: 'shelf' },
  { p: [11.6, -5.5], via: [11.6, BACK_LANE], face: Math.PI, act: 'shelf' },
  { p: [-6.0, -5.5], via: [-6.0, BACK_LANE], face: Math.PI, act: 'shelf' },
  { p: [-WING_LANE, 6.0], face: -Math.PI / 2, act: 'shelf' },
  { p: [-WING_LANE, 8.9], face: -Math.PI / 2, act: 'shelf' },
  { p: [WING_LANE, 0.4], face: Math.PI / 2, act: 'shelf' },
  { p: [WING_LANE, 9.0], face: Math.PI / 2, act: 'shelf' },
  { p: [-4.2, SOUTH_LANE + 0.9], via: [-4.2, SOUTH_LANE], face: 0, act: 'shelf' },
  { p: [4.2, SOUTH_LANE + 0.9], via: [4.2, SOUTH_LANE], face: 0, act: 'shelf' },
  { p: [12.6, SOUTH_LANE + 0.9], via: [12.6, SOUTH_LANE], face: 0, act: 'shelf' },
  { p: [-2.3, -5.0], via: [-2.3, BACK_LANE], face: Math.PI, act: 'look' },
  { p: [8.3, 4.6], via: [8.3, FRONT_LANE], face: 0, act: 'look' },
  sitSpot(-0.6, 4.95, 0, [-AISLE, 5.57]),
  sitSpot(0.6, 4.95, 0, [AISLE, 5.57]),
  sitSpot(-0.6, 7.65, Math.PI, [-AISLE, 7.03]),
  sitSpot(0.6, 7.65, Math.PI, [AISLE, 7.03]),
  sitSpot(11.35, -1.6, -Math.PI / 2, [SIDE_LANE, -1.6]),
  sitSpot(11.35, 1.4, -Math.PI / 2, [SIDE_LANE, 1.4]),
  sitSpot(-11.35, -1.6, Math.PI / 2, [-SIDE_LANE, -1.6]),
  sitSpot(-11.35, 1.4, Math.PI / 2, [-SIDE_LANE, 1.4]),
];
const VISITORS = ['owl', 'fox', 'leaf', 'cat'];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => k * k * (3 - 2 * k);
const approach = (v, target, step) => v + clamp(target - v, -step, step);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

function turn(a, b, k) {
  const d = ((((b - a + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
  return a + d * k;
}

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

const GEO = {
  sphere: new THREE.SphereGeometry(1, 24, 16),
  low: new THREE.SphereGeometry(1, 12, 8),
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 16),
  cone: new THREE.ConeGeometry(1, 1, 14),
  leg: new THREE.CapsuleGeometry(0.065, 0.18, 4, 10),
  arm: new THREE.CapsuleGeometry(0.055, 0.15, 4, 10),
  catLeg: new THREE.CapsuleGeometry(0.035, 0.1, 3, 8),
  ring: new THREE.TorusGeometry(0.06, 0.011, 6, 18),
  smile: new THREE.TorusGeometry(0.032, 0.008, 6, 12, Math.PI),
  marker: new THREE.TorusGeometry(0.48, 0.03, 8, 48),
  plane: new THREE.PlaneGeometry(1, 1),
  blaze: blazeGeometry(),
};

function blazeGeometry() {
  const sh = new THREE.Shape();
  sh.moveTo(0, 0);
  sh.bezierCurveTo(-0.58, 0, -0.66, 0.46, -0.46, 0.78);
  sh.bezierCurveTo(-0.4, 0.9, -0.44, 1.02, -0.54, 1.14);
  sh.bezierCurveTo(-0.28, 1.06, -0.22, 0.94, -0.19, 0.86);
  sh.bezierCurveTo(-0.15, 1.12, -0.04, 1.32, 0.14, 1.58);
  sh.bezierCurveTo(0.13, 1.32, 0.25, 1.16, 0.32, 1.06);
  sh.bezierCurveTo(0.37, 1.16, 0.44, 1.22, 0.54, 1.27);
  sh.bezierCurveTo(0.64, 0.9, 0.66, 0.4, 0.42, 0.12);
  sh.bezierCurveTo(0.31, 0.02, 0.16, 0, 0, 0);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.09, bevelSize: 0.07, bevelSegments: 5, curveSegments: 28 });
  g.translate(0, 0, -0.05);
  g.computeVertexNormals();
  return g;
}

const toonRamp = new THREE.DataTexture(new Uint8Array([105, 165, 220, 255]), 4, 1, THREE.RedFormat);
toonRamp.minFilter = toonRamp.magFilter = THREE.NearestFilter;
toonRamp.needsUpdate = true;
const outlineMaterial = new THREE.MeshBasicMaterial({ color: 0x24160f, side: THREE.BackSide });
const SCARF_COLORS = [0xc0392b, 0x2e86ab, 0xf4a259, 0x5b8e7d, 0x8e5572, 0xe9c46a, 0x3d5a80, 0xbc4b51];
const toons = new Map();
function toon(color, options = {}) {
  const key = `${color}|${JSON.stringify(options)}`;
  if (!toons.has(key)) {
    const material = new THREE.MeshToonMaterial({ color, gradientMap: toonRamp, ...options });
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        float rim = smoothstep(0.55, 1.0, 1.0 - saturate(dot(normal, normalize(vViewPosition))));
        outgoingLight += diffuseColor.rgb * rim * 0.42 + vec3(1.0, 0.92, 0.8) * rim * 0.06;
        #include <opaque_fragment>`);
    };
    toons.set(key, material);
  }
  return toons.get(key);
}

function outlined(parent, geo, material, p, s, width = 0.035) {
  const mesh = add(parent, geo, material, p, s);
  add(parent, geo, outlineMaterial, p, s.map((v) => v + width));
  return mesh;
}

const materials = new Map();
function mat(color, options = {}) {
  const key = `${color}|${JSON.stringify(options)}`;
  if (!materials.has(key)) materials.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...options }));
  return materials.get(key);
}

function add(parent, geo, material, p = [0, 0, 0], s = 1, r = [0, 0, 0]) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(p[0], p[1], p[2]);
  if (typeof s === 'number') m.scale.setScalar(s);
  else m.scale.set(s[0], s[1], s[2]);
  m.rotation.set(r[0], r[1], r[2]);
  parent.add(m);
  return m;
}

function canvasTexture(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

const shadowTexture = canvasTexture(64, 64, (g) => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(0,0,0,0.55)');
  r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
});
const shadowMaterial = new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false });

function blob(parent, w, d, y = 0.012) {
  return add(parent, GEO.plane, shadowMaterial, [0, y, 0], [w, d, 1], [-Math.PI / 2, 0, 0]);
}

function buildCharacter(kind, coverColor, scarfSeed) {
  const sp = SPECIES[kind] || SPECIES.flame;
  const fur = toon(sp.fur, sp.glow ? { emissive: sp.glow, emissiveIntensity: 0.55 } : {});
  const belly = toon(sp.belly);
  const limb = toon(sp.limb);
  const dark = new THREE.MeshBasicMaterial({ color: 0x1a120e });
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const root = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.y = STAND_Y;
  root.add(hips);
  const body = outlined(hips, GEO.sphere, fur, [0, 0.23, 0], [0.25, 0.27, 0.22]);
  add(hips, GEO.sphere, belly, [0, 0.19, 0.085], [0.175, 0.19, 0.15]);
  const head = new THREE.Group();
  head.position.set(0, 0.69, 0.02);
  head.scale.setScalar(1.17);
  hips.add(head);
  outlined(head, GEO.sphere, fur, [0, 0, 0], [0.28, 0.26, 0.25], 0.028);
  const eyes = new THREE.Group();
  eyes.position.set(0, 0.015, 0.2);
  head.add(eyes);
  const iris = new THREE.MeshBasicMaterial({ color: sp.eye || 0x4a3020 });
  const brows = [];
  for (const s of [-1, 1]) {
    add(eyes, GEO.sphere, dark, [s * 0.098, 0, 0.022], [0.052, 0.066, 0.032]);
    add(eyes, GEO.sphere, iris, [s * 0.098, -0.014, 0.034], [0.04, 0.046, 0.026]);
    add(eyes, GEO.sphere, dark, [s * 0.098, -0.006, 0.045], [0.025, 0.031, 0.02]);
    add(eyes, GEO.low, white, [s * 0.098 + 0.018, 0.026, 0.058], 0.018);
    add(eyes, GEO.low, white, [s * 0.098 - 0.014, -0.026, 0.058], 0.009);
    add(head, GEO.low, toon(0xff7f86, { transparent: true, opacity: 0.6 }), [s * 0.16, -0.065, 0.185], [0.052, 0.028, 0.02]);
    if (kind !== 'owl') brows.push(add(head, GEO.sphere, dark, [s * 0.1, 0.112, 0.205], [0.04, 0.009, 0.012], [0, 0, -s * 0.2]));
  }
  add(head, GEO.smile, dark, [0, -0.072, 0.242], 1, [0, 0, Math.PI]);
  if (scarfSeed !== undefined && kind !== 'bear') {
    const scarf = toon(SCARF_COLORS[scarfSeed % SCARF_COLORS.length]);
    add(hips, new THREE.TorusGeometry(0.17, 0.05, 10, 28), scarf, [0, 0.47, 0.005], 1, [Math.PI / 2 + 0.12, 0, 0]);
    add(hips, GEO.box, scarf, [0.09, 0.34, 0.19], [0.07, 0.2, 0.035], [0.25, 0, 0.12]);
  }
  const pad = toon(sp.pad || 0xf3b2a8);
  const legs = [-1, 1].map((s) => {
    const g = new THREE.Group();
    g.position.set(s * 0.12, 0.05, 0);
    hips.add(g);
    add(g, GEO.leg, limb, [0, -0.15, 0]);
    add(g, GEO.sphere, limb, [0, -0.29, 0.04], [0.08, 0.05, 0.11]);
    if (kind !== 'flame' && kind !== 'leaf') {
      for (const x of [-0.035, 0, 0.035]) add(g, GEO.low, pad, [x, -0.3, 0.145], [0.019, 0.016, 0.012]);
      add(g, GEO.low, pad, [0, -0.335, 0.05], [0.04, 0.012, 0.05]);
    }
    return g;
  });
  const arms = [-1, 1].map((s) => {
    const g = new THREE.Group();
    g.position.set(s * 0.25, 0.4, 0);
    hips.add(g);
    add(g, GEO.arm, kind === 'owl' ? fur : limb, [0, -0.11, 0], kind === 'owl' ? [1.3, 1.1, 0.7] : 1);
    add(g, GEO.low, fur, [0, -0.22, 0], 0.06);
    if (kind !== 'owl') for (const x of [-0.028, 0, 0.028]) add(g, GEO.low, fur, [x, -0.265, 0.025], 0.019);
    return g;
  });
  for (const s of [-1, 1]) add(head, GEO.low, white, [s * 0.05, -0.06, 0.248], [0.012, 0.008, 0.006]);
  const book = new THREE.Group();
  book.position.set(0, 0.36, 0.3);
  book.rotation.x = -0.95;
  book.visible = false;
  hips.add(book);
  const cover = mat(new THREE.Color(coverColor || '#8c2f39').getHex());
  const paper = mat(0xf6efdf);
  for (const s of [-1, 1]) {
    const half = new THREE.Group();
    half.rotation.z = s * 0.18;
    book.add(half);
    add(half, GEO.box, cover, [s * 0.1, -0.006, 0], [0.2, 0.012, 0.27]);
    add(half, GEO.box, paper, [s * 0.095, 0.008, 0], [0.18, 0.02, 0.25]);
  }
  const page = new THREE.Group();
  book.add(page);
  add(page, GEO.box, paper, [0.09, 0.02, 0], [0.18, 0.004, 0.25]);
  const c = { kind, root, hips, body, head, eyes, legs, arms, book, page, brows, ears: [], flames: [], sway: [], tail: null };
  decorate(c, sp, { fur, belly, limb, dark, white });
  accessorize(c, { fur, belly, limb, dark, white });
  blob(root, 0.75, 0.6);
  return c;
}

function accessorize(c, m) {
  const { head, hips, kind } = c;
  const gold = toon(0xe8b84a, { emissive: 0x6a4a10, emissiveIntensity: 0.25 });
  if (kind === 'owl') {
    const frame = toon(0x3a2a1c);
    const lens = new THREE.MeshBasicMaterial({ color: 0xdff1ff, transparent: true, opacity: 0.22 });
    for (const s of [-1, 1]) {
      add(c.eyes, new THREE.TorusGeometry(0.066, 0.009, 8, 24), frame, [s * 0.098, -0.004, 0.06]);
      add(c.eyes, new THREE.CircleGeometry(0.062, 20), lens, [s * 0.098, -0.004, 0.062]);
      add(c.eyes, GEO.box, frame, [s * 0.2, 0.004, 0.0], [0.07, 0.008, 0.008], [0, s * 0.5, 0]);
    }
    add(c.eyes, GEO.box, frame, [0, 0.012, 0.064], [0.06, 0.008, 0.008]);
  } else if (kind === 'cat') {
    add(hips, GEO.low, gold, [0, 0.4, 0.215], 0.038);
    add(hips, GEO.box, m.dark, [0, 0.39, 0.25], [0.03, 0.004, 0.004]);
    for (const s of [-1, 1]) add(head, GEO.cone, m.fur, [s * 0.03, 0.27, 0.04], [0.03, 0.07, 0.03], [0, 0, -s * 0.4]);
  } else if (kind === 'fox') {
    add(hips, GEO.cone, m.belly, [0, 0.36, 0.17], [0.1, 0.14, 0.06], [Math.PI + 0.3, 0, 0]);
    for (const s of [-1, 1]) add(head, GEO.cone, m.fur, [s * 0.04, 0.26, 0.05], [0.035, 0.08, 0.03], [0.3, 0, -s * 0.5]);
  } else if (kind === 'leopard') {
    add(head, GEO.low, m.dark, [0, -0.04, 0.265], [0.024, 0.016, 0.012]);
    const band = toon(0x2f6f8f);
    add(head, new THREE.TorusGeometry(0.255, 0.022, 8, 32, Math.PI), band, [0, 0.03, -0.01], 1, [0, 0, 0]);
  } else if (kind === 'leaf') {
    const leaf = toon(0x6dbb52);
    add(c.arms[0], GEO.sphere, leaf, [-0.04, -0.12, 0.03], [0.05, 0.012, 0.03], [0, 0, 0.6]);
    add(hips, GEO.sphere, toon(0x86cc5f), [0.12, 0.3, 0.17], [0.05, 0.012, 0.03], [0.4, 0, -0.4]);
  } else if (kind === 'flame') {
    add(head, GEO.low, toon(0xfff2b0, { emissive: 0xffc040, emissiveIntensity: 0.6 }), [0.12, 0.12, 0.2], 0.022);
  } else if (kind === 'bear') {
    const frame = toon(0x2b2118);
    add(c.eyes, GEO.box, frame, [0, 0.012, 0.064], [0.05, 0.008, 0.008]);
    add(hips, GEO.box, toon(0xf4ead2), [0.14, 0.33, 0.21], [0.05, 0.07, 0.01], [0, 0, -0.1]);
  }
}

function ear(c, parent, p, rz, size, outer, inner, tip) {
  const g = new THREE.Group();
  g.position.set(p[0], p[1], p[2]);
  g.rotation.z = rz;
  parent.add(g);
  add(g, GEO.cone, outer, [0, size[1] / 2, 0], [size[0], size[1], size[2]]);
  add(g, GEO.cone, inner, [0, size[1] * 0.42, size[2] * 0.5], [size[0] * 0.55, size[1] * 0.62, size[2] * 0.5]);
  if (tip) add(g, GEO.cone, tip, [0, size[1] * 0.84, 0], [size[0] * 0.36, size[1] * 0.32, size[2] * 1.08]);
  g.userData.rx = 0;
  c.ears.push(g);
  return g;
}

function decorate(c, sp, m) {
  const { head, hips } = c;
  if (c.kind === 'flame') {
    const hot = toon(0xff4d14, { emissive: 0xa81e00, emissiveIntensity: 0.4 });
    const warm = toon(0xff7418, { emissive: 0xb03a00, emissiveIntensity: 0.4 });
    const core = toon(0xffc22e, { emissive: 0xd88400, emissiveIntensity: 0.5 });
    const parts = [
      [GEO.blaze, hot, [0, -0.06, -0.09], [0.5, 0.52, 0.5], 0],
      [GEO.blaze, hot, [0, -0.04, -0.06], [0.3, 0.4, 0.34], Math.PI / 2],
      [GEO.blaze, warm, [0, -0.03, -0.01], [0.4, 0.42, 0.42], 0],
      [GEO.blaze, core, [0.01, 0.02, 0.05], [0.3, 0.34, 0.3], 0],
    ];
    for (const [g, mt, pos, sc, ry] of parts) {
      const f = add(head, g, mt, pos, sc, [0, ry, 0]);
      f.userData.base = sc[1];
      f.userData.rz = 0;
      c.flames.push(f);
    }
    for (const [x, y, z, k] of [[-0.3, 0.3, -0.04, 0.04], [0.29, 0.38, -0.06, 0.03], [0.05, 0.58, -0.1, 0.028]]) {
      const ember = add(head, GEO.low, core, [x, y, z], k);
      ember.userData.base = k;
      ember.userData.ember = true;
      c.flames.push(ember);
    }
    add(hips, GEO.sphere, toon(0xffe08a, { emissive: 0xffa020, emissiveIntensity: 0.5 }), [0, 0.2, 0.1], [0.14, 0.15, 0.13]);
  } else if (c.kind === 'owl') {
    for (const s of [-1, 1]) {
      add(head, GEO.sphere, m.belly, [s * 0.095, 0.012, 0.17], [0.115, 0.118, 0.06]);
      const tuft = new THREE.Group();
      tuft.position.set(s * 0.16, 0.2, -0.02);
      tuft.rotation.z = -s * 0.5;
      head.add(tuft);
      add(tuft, GEO.cone, m.fur, [0, 0.08, 0], [0.055, 0.17, 0.05]);
      add(tuft, GEO.cone, m.fur, [s * 0.035, 0.05, 0], [0.04, 0.11, 0.04], [0, 0, -s * 0.35]);
      tuft.userData.rx = 0;
      c.ears.push(tuft);
      add(head, GEO.sphere, toon(sp.mark), [s * 0.1, 0.13, 0.17], [0.07, 0.016, 0.03], [0, 0, s * 0.35]);
    }
    add(head, GEO.cone, toon(0xf0a13a), [0, -0.055, 0.245], [0.034, 0.075, 0.03], [Math.PI, 0, 0]);
    const mark = toon(sp.mark);
    for (const [x, y] of [[-0.055, 0.25], [0.055, 0.25], [0, 0.205], [-0.06, 0.16], [0.06, 0.16], [0, 0.115]]) {
      const zz = 0.085 + 0.15 * Math.sqrt(Math.max(0, 1 - (x / 0.175) ** 2 - ((y - 0.19) / 0.19) ** 2));
      add(hips, GEO.sphere, mark, [x, y, zz - 0.004], [0.03, 0.011, 0.012], [0, 0, 0]);
    }
  } else if (c.kind === 'fox') {
    for (const s of [-1, 1]) {
      ear(c, head, [s * 0.15, 0.17, -0.01], -s * 0.3, [0.1, 0.22, 0.065], m.fur, m.belly, m.limb);
      add(head, GEO.cone, m.belly, [s * 0.235, -0.085, 0.07], [0.075, 0.13, 0.06], [0, 0, s * 2.1]);
    }
    add(head, GEO.sphere, m.belly, [0, -0.075, 0.19], [0.13, 0.085, 0.16]);
    add(head, GEO.low, m.dark, [0, -0.045, 0.345], 0.03);
    add(head, GEO.smile, m.dark, [0, -0.1, 0.325], 0.8, [0.3, 0, Math.PI]);
    const tail = new THREE.Group();
    tail.position.set(0, 0.12, -0.2);
    hips.add(tail);
    outlined(tail, GEO.sphere, m.fur, [0, 0.1, -0.16], [0.12, 0.12, 0.2], 0.025);
    outlined(tail, GEO.sphere, m.fur, [0, 0.25, -0.3], [0.14, 0.14, 0.16], 0.025);
    add(tail, GEO.sphere, m.belly, [0, 0.38, -0.37], [0.105, 0.11, 0.1]);
    c.tail = tail;
  } else if (c.kind === 'cat') {
    const pink = toon(0xf2a7a7);
    for (const s of [-1, 1]) {
      ear(c, head, [s * 0.15, 0.16, 0], -s * 0.3, [0.09, 0.16, 0.06], m.fur, pink);
      add(head, GEO.low, m.belly, [s * 0.042, -0.08, 0.222], [0.052, 0.042, 0.04]);
      for (let k = -1; k <= 1; k++) add(head, GEO.box, m.dark, [s * 0.17, -0.072 + k * 0.016, 0.205], [0.11, 0.0045, 0.0045], [0, -s * 0.25, s * k * 0.16]);
    }
    add(head, GEO.cone, pink, [0, -0.048, 0.258], [0.022, 0.02, 0.016], [Math.PI, 0, 0]);
    const stripe = toon(sp.mark);
    for (const x of [-0.055, 0, 0.055]) add(head, GEO.sphere, stripe, [x, 0.19, 0.15], [0.016, 0.05, 0.02], [-0.55, 0, x * -3]);
    const tail = new THREE.Group();
    tail.position.set(0, 0.12, -0.2);
    hips.add(tail);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.02, -0.16),
      new THREE.Vector3(0, 0.18, -0.26), new THREE.Vector3(0.05, 0.36, -0.22),
    ]);
    add(tail, new THREE.TubeGeometry(curve, 16, 0.045, 8), m.fur);
    add(tail, GEO.low, stripe, [0.05, 0.36, -0.22], 0.05);
    c.tail = tail;
  } else if (c.kind === 'leopard') {
    const pink = toon(0xeaa1a0);
    const spot = toon(sp.mark);
    for (const s of [-1, 1]) {
      const e = new THREE.Group();
      e.position.set(s * 0.165, 0.165, -0.01);
      e.rotation.z = -s * 0.45;
      head.add(e);
      outlined(e, GEO.sphere, m.fur, [0, 0.03, 0], [0.072, 0.066, 0.036], 0.02);
      add(e, GEO.sphere, pink, [0, 0.025, 0.026], [0.042, 0.04, 0.014]);
      add(e, GEO.sphere, spot, [0, 0.03, -0.022], [0.06, 0.055, 0.018]);
      e.userData.rx = 0;
      c.ears.push(e);
      add(head, GEO.sphere, m.belly, [s * 0.05, -0.085, 0.205], [0.068, 0.055, 0.055]);
      for (let k = -1; k <= 1; k++) add(head, GEO.box, m.dark, [s * 0.18, -0.08 + k * 0.016, 0.2], [0.12, 0.004, 0.004], [0, -s * 0.25, s * k * 0.14]);
    }
    add(head, GEO.sphere, pink, [0, -0.052, 0.255], [0.03, 0.02, 0.018]);
    rosettes(head, [0, 0, 0], [0.28, 0.26, 0.25], [[0, 0.75, 0.66], [-0.28, 0.62, 0.72], [0.28, 0.62, 0.72], [-0.88, 0.2, 0.4], [0.88, 0.2, 0.4], [0, 0.98, 0.1], [-0.45, 0.85, 0.2], [0.45, 0.85, 0.2], [-0.75, 0.45, 0.1], [0.75, 0.45, 0.1], [-0.25, 0.85, -0.45], [0.3, 0.7, -0.6], [-0.6, 0.2, -0.75], [0.65, 0.1, -0.7], [0, 0.4, -0.9]], spot, 1.25, true);
    rosettes(hips, [0, 0.23, 0], [0.25, 0.27, 0.22], [[-0.85, 0.25, 0.2], [0.85, 0.3, 0.15], [-0.7, -0.25, -0.4], [0.75, -0.2, -0.35], [-0.3, 0.5, -0.8], [0.35, 0.1, -0.9], [0, -0.35, -0.95], [-0.9, -0.1, -0.2], [0.9, 0.55, -0.3], [-0.15, 0.85, -0.5], [-0.55, 0.55, 0.6], [0.6, 0.45, 0.62]], spot, 1.5, false);
    const tail = new THREE.Group();
    tail.position.set(0, 0.12, -0.18);
    hips.add(tail);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.04, -0.03, -0.2),
      new THREE.Vector3(0.1, 0.12, -0.36), new THREE.Vector3(0.06, 0.36, -0.38), new THREE.Vector3(-0.04, 0.48, -0.28),
    ]);
    outlined(tail, new THREE.TubeGeometry(curve, 32, 0.068, 10), m.fur, [0, 0, 0], [1, 1, 1], 0.03);
    for (const u of [0.3, 0.48, 0.64, 0.78, 0.9]) {
      const ring = add(tail, new THREE.TorusGeometry(0.07, 0.016, 6, 20), spot, curve.getPoint(u).toArray());
      ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), curve.getTangent(u));
    }
    add(tail, GEO.sphere, spot, curve.getPoint(1).toArray(), 0.072);
    c.tail = tail;
  } else if (c.kind === 'leaf') {
    add(head, GEO.cyl, m.limb, [0, 0.27, 0], [0.015, 0.09, 0.015]);
    const sprout = new THREE.Group();
    sprout.position.set(0, 0.31, 0);
    head.add(sprout);
    add(sprout, GEO.sphere, toon(0x5aa846), [0.09, 0.03, 0], [0.12, 0.022, 0.065], [0, 0, 0.45]);
    add(sprout, GEO.sphere, toon(0x86cc5f), [-0.07, 0.02, 0], [0.09, 0.02, 0.05], [0, 0, -0.55]);
    c.sway.push(sprout);
    for (const s of [-1, 1]) {
      const leafEar = new THREE.Group();
      leafEar.position.set(s * 0.25, 0.08, 0);
      leafEar.rotation.z = -s * 0.5;
      head.add(leafEar);
      add(leafEar, GEO.sphere, toon(s < 0 ? 0x5aa846 : 0x6dbb52), [s * 0.07, 0, 0], [0.1, 0.02, 0.06]);
      add(leafEar, GEO.box, toon(0x3f7d32), [s * 0.07, 0.012, 0], [0.12, 0.004, 0.006]);
      leafEar.userData.rx = 0;
      c.ears.push(leafEar);
    }
    const flower = new THREE.Group();
    flower.position.set(0.15, 0.19, 0.13);
    flower.rotation.set(0.5, 0, -0.3);
    head.add(flower);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      add(flower, GEO.low, toon(0xfff6ee), [Math.cos(a) * 0.03, Math.sin(a) * 0.03, 0], [0.024, 0.024, 0.01]);
    }
    add(flower, GEO.low, toon(0xf5c542), [0, 0, 0.008], 0.018);
  } else if (c.kind === 'bear') {
    for (const s of [-1, 1]) {
      const e = new THREE.Group();
      e.position.set(s * 0.18, 0.19, 0);
      head.add(e);
      add(e, GEO.low, m.fur, [0, 0, 0], 0.08);
      add(e, GEO.low, m.belly, [0, 0, 0.04], 0.045);
      e.userData.rx = 0;
      c.ears.push(e);
      add(head, GEO.ring, toon(0x2b2118), [s * 0.098, 0.006, 0.26]);
    }
    add(head, GEO.box, toon(0x2b2118), [0, 0.012, 0.265], [0.07, 0.012, 0.012]);
    add(head, GEO.sphere, m.belly, [0, -0.07, 0.2], [0.11, 0.08, 0.08]);
    add(head, GEO.low, m.dark, [0, -0.04, 0.275], 0.03);
    add(hips, new THREE.TorusGeometry(0.2, 0.05, 8, 24), toon(0xb8423a), [0, 0.5, 0], 1, [Math.PI / 2, 0, 0]);
    const stack = new THREE.Group();
    stack.position.set(0, 0.3, 0.3);
    hips.add(stack);
    [0x355070, 0xa44a3f, 0xe0a458].forEach((col, i) => add(stack, GEO.box, toon(col), [0, i * 0.055, 0], [0.24 - i * 0.02, 0.05, 0.18], [0, i * 0.2, 0]));
    c.stack = stack;
    c.root.scale.setScalar(1.15);
  }
}

function rosettes(parent, center, radius, dirs, material, size, solid) {
  const z = new THREE.Vector3(0, 0, 1);
  dirs.forEach((d, i) => {
    const n = new THREE.Vector3(d[0], d[1], d[2]).normalize();
    const p = new THREE.Vector3(center[0] + n.x * radius[0], center[1] + n.y * radius[1], center[2] + n.z * radius[2]);
    const dir = new THREE.Vector3(n.x / radius[0], n.y / radius[1], n.z / radius[2]).normalize();
    const k = size * (0.8 + 0.4 * ((i * 7) % 5) / 4);
    const m = solid && i % 2 === 0
      ? add(parent, GEO.low, material, p.toArray(), [0.028 * k, 0.024 * k, 0.008])
      : add(parent, GEO.ring, material, p.toArray(), [0.55 * k, 0.48 * k, 0.6]);
    m.quaternion.setFromUnitVectors(z, dir);
    m.rotateZ(i * 1.3);
  });
}

function buildCat() {
  const fur = toon(0xe59a4a);
  const light = toon(0xfbe9d2);
  const dark = new THREE.MeshBasicMaterial({ color: 0x1a120e });
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.2;
  root.add(body);
  outlined(body, GEO.sphere, fur, [0, 0, 0], [0.15, 0.13, 0.26], 0.025);
  add(body, GEO.sphere, light, [0, -0.03, 0.05], [0.11, 0.09, 0.18]);
  const head = new THREE.Group();
  head.position.set(0, 0.14, 0.24);
  body.add(head);
  outlined(head, GEO.sphere, fur, [0, 0, 0], [0.13, 0.12, 0.12], 0.02);
  add(head, GEO.sphere, light, [0, -0.04, 0.08], [0.07, 0.045, 0.05]);
  const eyes = new THREE.Group();
  eyes.position.set(0, 0.02, 0.1);
  head.add(eyes);
  for (const s of [-1, 1]) {
    add(head, GEO.cone, fur, [s * 0.075, 0.11, 0], [0.045, 0.08, 0.035], [0, 0, -s * 0.3]);
    add(eyes, GEO.low, dark, [s * 0.05, 0, 0.01], [0.022, 0.028, 0.015]);
  }
  const tail = new THREE.Group();
  tail.position.set(0, 0.04, -0.24);
  body.add(tail);
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.08, -0.12),
    new THREE.Vector3(0, 0.24, -0.16), new THREE.Vector3(0.04, 0.34, -0.1),
  ]);
  add(tail, new THREE.TubeGeometry(curve, 14, 0.03, 7), fur);
  const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => {
    const g = new THREE.Group();
    g.position.set(sx * 0.08, -0.06, sz * 0.15);
    body.add(g);
    add(g, GEO.catLeg, fur, [0, -0.07, 0]);
    return g;
  });
  blob(root, 0.45, 0.6);
  return { kind: 'pet', root, body, head, eyes, tail, legs };
}

class Walker {
  constructor(character, speed) {
    this.c = character;
    this.root = character.root;
    this.speed = speed;
    this.yaw = 0;
    this.path = [];
    this.then = null;
    this.tween = null;
    this.st = { sit: 0, walk: 0, phase: 0, read: 0, sleep: 0, reach: 0 };
    this.seed = Math.random() * 100;
    this.blinkAt = rand(1, 4);
    this.flipAt = rand(2, 6);
    this.flip = 1;
    this.lookAt = rand(1, 5);
    this.look = 0;
    this.lookTarget = 0;
    this.glance = 0;
    this.glanceTarget = 0;
    this.twitchAt = rand(2, 6);
    this.twitch = 0;
    this.twitchEar = 0;
  }

  place(x, z, yaw) {
    this.root.position.set(x, 0, z);
    this.yaw = yaw;
  }

  walkTo(points, then) {
    this.tween = null;
    this.path = points.map(([x, z]) => new THREE.Vector3(x, 0, z));
    this.then = then || null;
  }

  tweenTo(to, duration, then) {
    this.path = [];
    this.tween = {
      t: 0, duration, then,
      from: { x: this.root.position.x, z: this.root.position.z, yaw: this.yaw, sit: this.st.sit },
      to: { x: to.x ?? this.root.position.x, z: to.z ?? this.root.position.z, yaw: to.yaw ?? this.yaw, sit: to.sit ?? this.st.sit },
    };
  }

  update(dt, t) {
    const pos = this.root.position;
    let moving = false;
    if (this.tween) {
      const tw = this.tween;
      tw.t += dt;
      const k = ease(Math.min(1, tw.t / tw.duration));
      pos.x = lerp(tw.from.x, tw.to.x, k);
      pos.z = lerp(tw.from.z, tw.to.z, k);
      this.yaw = turn(tw.from.yaw, tw.to.yaw, k);
      this.st.sit = lerp(tw.from.sit, tw.to.sit, k);
      if (tw.t >= tw.duration) {
        this.tween = null;
        tw.then?.();
      }
    } else if (this.path.length) {
      const target = this.path[0];
      const dx = target.x - pos.x, dz = target.z - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.03) {
        this.path.shift();
        if (!this.path.length) {
          const then = this.then;
          this.then = null;
          then?.();
        }
      } else {
        const step = Math.min(dist, this.speed * dt);
        pos.x += (dx / dist) * step;
        pos.z += (dz / dist) * step;
        this.yaw = turn(this.yaw, Math.atan2(dx, dz), Math.min(1, dt * 10));
        moving = true;
      }
    }
    this.st.walk = approach(this.st.walk, moving ? 1 : 0, dt * 5);
    if (moving) this.st.phase += dt * this.speed * 6.5;
    this.root.rotation.y = this.yaw;
    this.pose(dt, t);
    if (this.joy > 0) {
      this.joy = Math.max(0, this.joy - dt * 1.4);
      const k = 1 - this.joy;
      this.root.position.y = Math.sin(Math.min(1, k * 2) * Math.PI) * 0.22 * (1 - this.st.sit * 0.7);
      if (this.c.arms) this.c.arms[1].rotation.z -= Math.sin(k * Math.PI * 6) * 0.5 * this.joy + this.joy * 1.6;
    } else if (this.root.position.y) {
      this.root.position.y = 0;
    }
  }

  poke() {
    this.joy = 1;
  }

  pose(dt, t) {
    const c = this.c, st = this.st;
    const swing = Math.sin(st.phase) * 0.65 * st.walk;
    const breathe = Math.sin(t * 2.1 + this.seed) * (st.sleep ? 0.012 : 0.006);
    c.hips.position.y = lerp(STAND_Y, SIT_Y, st.sit) + Math.abs(Math.sin(st.phase)) * 0.035 * st.walk + breathe;
    c.hips.position.z = -0.1 * st.sit;
    c.legs[0].rotation.x = lerp(swing, -1.45, st.sit);
    c.legs[1].rotation.x = lerp(-swing, -1.45, st.sit);
    const hold = Math.max(st.read, c.stack ? 1 : 0);
    const reach = Math.sin(st.reach * Math.PI) * 2.3;
    c.arms[0].rotation.set(lerp(-swing * 0.8, -1.2, hold), 0, lerp(-0.12, 0.42, hold));
    c.arms[1].rotation.set(lerp(swing * 0.8, -1.2, hold) - reach, 0, lerp(0.12, -0.42, hold));
    this.lookAt -= dt;
    if (this.lookAt <= 0) {
      this.lookAt = rand(2.5, 7);
      this.lookTarget = Math.random() < 0.4 ? 0 : rand(-0.6, 0.6);
      this.glanceTarget = st.read > 0.5 && Math.random() < 0.35 ? 1 : 0;
    }
    const awake = 1 - st.sleep;
    this.look = approach(this.look, this.lookTarget * awake * (1 - st.walk * 0.6), dt * 1.4);
    this.glance = approach(this.glance, this.glanceTarget * awake, dt * 1.8);
    const reading = st.read * (1 - this.glance * 0.85);
    c.head.rotation.x = 0.22 * reading * awake - 0.08 * this.glance + 0.35 * st.sleep;
    c.head.rotation.y = this.look * (0.35 + 0.65 * (1 - reading));
    c.head.rotation.z = 0.25 * st.sleep + Math.sin(t * 0.7 + this.seed) * 0.04 * awake;
    for (const b of c.brows) b.position.y = 0.112 + this.glance * 0.012;
    this.twitchAt -= dt;
    if (this.twitchAt <= 0) {
      this.twitchAt = rand(2.5, 7);
      this.twitch = 1;
      this.twitchEar = Math.floor(Math.random() * Math.max(1, c.ears.length));
    }
    this.twitch = Math.max(0, this.twitch - dt * 3.5);
    c.ears.forEach((e, i) => { e.rotation.x = e.userData.rx + (i === this.twitchEar ? Math.sin(this.twitch * Math.PI * 3) * 0.35 * this.twitch : 0); });
    c.body.scale.y = 0.27 * (1 + breathe * 2);
    this.blinkAt -= dt;
    if (this.blinkAt < -0.12) this.blinkAt = rand(2, 5);
    c.eyes.scale.y = st.sleep > 0.5 || this.blinkAt < 0 ? 0.12 : 1;
    c.book.visible = st.read > 0.35;
    c.book.scale.setScalar(clamp((st.read - 0.35) / 0.65, 0.01, 1));
    if (st.read > 0.9 && st.sleep < 0.5) {
      this.flipAt -= dt;
      if (this.flipAt <= 0) {
        this.flip = 0;
        this.flipAt = rand(3, 7);
      }
    }
    this.flip = Math.min(1, this.flip + dt * 1.6);
    c.page.rotation.z = 0.18 + (Math.PI - 0.36) * ease(this.flip);
    if (this.flip >= 1) c.page.rotation.z = 0.18;
    for (let i = 0; i < c.flames.length; i++) {
      const f = c.flames[i];
      if (f.userData.ember) {
        f.scale.setScalar(f.userData.base * (0.75 + 0.25 * Math.sin(t * 5 + i * 2.3)));
        continue;
      }
      f.scale.y = f.userData.base * (1 + 0.12 * Math.sin(t * 9 + i * 1.7) + 0.06 * Math.sin(t * 23 + i));
      f.rotation.z = f.userData.rz + 0.07 * Math.sin(t * 6 + i * 2.1);
    }
    for (const s of c.sway) s.rotation.z = Math.sin(t * 1.6 + this.seed) * 0.18;
    if (c.tail) c.tail.rotation.y = Math.sin(t * 2.2 + this.seed) * 0.35;
  }

  headPosition(out) {
    return this.c.head.getWorldPosition(out);
  }
}

function lanePath(from, to) {
  const key = (p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
  const nodes = new Map();
  for (const l of H_LANES) for (const x of V_LANES) if (Math.abs(x) <= l.span + 0.01) nodes.set(key([x, l.z]), [x, l.z]);
  nodes.set(key(from), from);
  nodes.set(key(to), to);
  const list = [...nodes.values()];
  const onH = (p, l) => Math.abs(p[1] - l.z) < 0.01 && Math.abs(p[0]) <= l.span + 0.01;
  const onV = (p, x) => Math.abs(p[0] - x) < 0.01 && p[1] <= SOUTH_LANE + 0.01 && p[1] >= BACK_LANE - 0.01;
  const linked = (a, b) => H_LANES.some((l) => onH(a, l) && onH(b, l)) || V_LANES.some((x) => onV(a, x) && onV(b, x));
  const dist = new Map(list.map((p) => [p, Infinity]));
  const prev = new Map();
  dist.set(from, 0);
  const open = new Set(list);
  while (open.size) {
    let cur = null;
    for (const p of open) if (!cur || dist.get(p) < dist.get(cur)) cur = p;
    open.delete(cur);
    if (cur === to || dist.get(cur) === Infinity) break;
    for (const p of open) {
      if (!linked(cur, p)) continue;
      const d = dist.get(cur) + Math.hypot(p[0] - cur[0], p[1] - cur[1]);
      if (d < dist.get(p)) {
        dist.set(p, d);
        prev.set(p, cur);
      }
    }
  }
  const out = [];
  for (let p = to; p && p !== from; p = prev.get(p)) out.unshift(p);
  return out.length ? out : [to];
}

class Wanderer extends Walker {
  constructor(character, speed, spots, start) {
    super(character, speed);
    this.spots = spots;
    this.spot = start;
    const s = spots[start];
    this.place(s.p[0], s.p[1], s.face);
    this.wait = rand(1, 4);
    this.act = null;
  }

  update(dt, t) {
    if (this.act) this.act(dt);
    else if (!this.path.length && !this.tween) {
      this.wait -= dt;
      if (this.wait <= 0) this.go();
    }
    super.update(dt, t);
  }

  go() {
    let next = this.spot;
    while (next === this.spot) next = Math.floor(Math.random() * this.spots.length);
    this.moveTo(next);
  }

  moveTo(next) {
    const current = this.spots[this.spot];
    this.spot = next;
    const target = this.spots[next];
    const start = current.via || current.p;
    const end = target.via || target.p;
    const route = [];
    if (current.via) route.push(current.via);
    route.push(...lanePath(start, end));
    if (target.via) route.push(target.p);
    this.leaveSpot();
    this.walkTo(route, () => this.tweenTo({ yaw: target.face }, 0.5, () => this.arrive(target)));
  }

  leaveSpot() {}

  arrive() {
    this.wait = rand(4, 9);
  }
}

class Librarian extends Wanderer {
  arrive(spot) {
    if (spot.act !== 'shelf') {
      this.wait = rand(6, 12);
      return;
    }
    let time = 0;
    const total = 2.4;
    this.act = (dt) => {
      time += dt;
      const k = (time % 1.2) / 1.2;
      this.st.reach = k;
      if (time >= total) {
        this.st.reach = 0;
        this.act = null;
        this.wait = rand(1.5, 4);
      }
    };
  }
}

class Visitor extends Librarian {
  constructor(kind, seed, spots, taken) {
    const start = pick(spots.map((_, i) => i).filter((i) => spots[i].act !== 'sit' && !taken.has(i)));
    super(buildCharacter(kind, BOOK_COLORS[seed % BOOK_COLORS.length], seed), rand(0.85, 1.15), spots, start);
    taken.add(start);
    this.taken = taken;
    this.reading = false;
    this.seatedAt = null;
    this.wait = rand(0.5, 6);
  }

  go() {
    if (this.seatedAt) {
      const s = this.seatedAt;
      this.seatedAt = null;
      this.reading = false;
      this.tweenTo({ x: s.p[0], z: s.p[1], sit: 0 }, 0.9, () => this.go());
      return;
    }
    const free = this.spots.map((_, i) => i).filter((i) => i !== this.spot && !this.taken.has(i));
    if (!free.length) {
      this.wait = rand(2, 4);
      return;
    }
    const next = pick(free);
    this.taken.delete(this.spot);
    this.taken.add(next);
    this.moveTo(next);
  }

  arrive(spot) {
    if (spot.act === 'sit') {
      this.tweenTo({ x: spot.seat[0], z: spot.seat[1], sit: 1 }, 0.9, () => {
        this.seatedAt = spot;
        this.reading = true;
        this.wait = rand(20, 45);
      });
    } else if (spot.act === 'look') {
      this.wait = rand(5, 10);
    } else {
      super.arrive(spot);
    }
  }

  update(dt, t) {
    this.st.read = approach(this.st.read, this.reading ? 1 : 0, dt * 1.5);
    super.update(dt, t);
  }
}

class Pet extends Wanderer {
  constructor(spots) {
    super(buildCat(), 0.9, spots, 0);
    this.rest = 1;
    this.sleeping = 1;
  }

  arrive(spot) {
    this.wait = spot.act === 'sleep' ? rand(18, 34) : rand(5, 11);
    this.restTarget = 1;
    this.sleepTarget = spot.act === 'sleep' ? 1 : 0;
  }

  leaveSpot() {
    this.restTarget = 0;
    this.sleepTarget = 0;
  }

  pose(dt, t) {
    const c = this.c, st = this.st;
    this.rest = approach(this.rest, this.restTarget ?? 1, dt * 2.5);
    this.sleeping = approach(this.sleeping, this.sleepTarget ?? 1, dt * 1.2);
    const swing = Math.sin(st.phase * 1.4) * 0.7 * st.walk;
    c.legs.forEach((g, i) => {
      g.rotation.x = (i === 0 || i === 3 ? swing : -swing);
      g.scale.y = lerp(1, 0.25, this.sleeping);
    });
    c.body.position.y = 0.2 - 0.09 * this.sleeping - 0.02 * this.rest * (1 - this.sleeping) + Math.abs(Math.sin(st.phase * 1.4)) * 0.02 * st.walk;
    c.body.rotation.x = -0.35 * this.rest * (1 - this.sleeping);
    c.head.rotation.x = 0.45 * this.sleeping + 0.35 * this.rest * (1 - this.sleeping);
    c.head.rotation.z = Math.sin(t * 0.6 + this.seed) * 0.08 * (1 - this.sleeping);
    c.tail.rotation.y = Math.sin(t * (this.sleeping > 0.5 ? 0.8 : 2.4)) * (this.sleeping > 0.5 ? 0.15 : 0.5);
    c.body.scale.y = 1 + Math.sin(t * 1.8) * 0.02 * this.sleeping;
    this.blinkAt -= dt;
    if (this.blinkAt < -0.12) this.blinkAt = rand(2, 6);
    c.eyes.scale.y = this.sleeping > 0.5 || this.blinkAt < 0 ? 0.12 : 1;
  }

  headPosition(out) {
    return this.c.head.getWorldPosition(out);
  }
}

class Reader extends Walker {
  constructor(info) {
    super(buildCharacter(info.character, BOOK_COLORS[hash(info.book || '') % BOOK_COLORS.length], hash(info.name || info.id)), READER_SPEED);
    this.id = info.id;
    this.seatIndex = info.seat;
    this.leaving = false;
    this.seated = false;
    this.online = info.online;
  }

  get seat() {
    return SEATS[this.seatIndex] || SEATS[0];
  }

  seatNow() {
    const s = this.seat;
    this.place(s.x, s.z, s.yaw);
    this.st.sit = 1;
    this.st.read = 1;
    this.seated = true;
  }

  enter() {
    const s = this.seat;
    this.place(OUTSIDE[0], OUTSIDE[1], Math.PI / 2);
    this.walkTo([INSIDE, [s.aisle, FRONT_LANE], [s.aisle, s.lane], [s.x, s.lane]], () => {
      this.tweenTo({ yaw: s.yaw }, 0.35, () => {
        this.tweenTo({ x: s.x, z: s.z, sit: 1 }, 0.85, () => { this.seated = true; });
      });
    });
  }

  leave(done) {
    if (this.leaving) return;
    this.leaving = true;
    const s = this.seat;
    const out = () => this.walkTo([[s.aisle, s.lane], [s.aisle, FRONT_LANE], INSIDE, OUTSIDE], done);
    if (this.st.sit > 0.05 || Math.abs(this.root.position.z - s.lane) > 0.05) {
      this.tweenTo({ x: s.x, z: s.lane, sit: 0 }, 0.8, out);
    } else {
      out();
    }
  }

  update(dt, t) {
    const reading = this.seated && !this.leaving;
    this.st.read = approach(this.st.read, reading ? 1 : 0, dt * (reading ? 1.2 : 3));
    this.st.sleep = approach(this.st.sleep, reading && !this.online ? 1 : 0, dt * 0.8);
    super.update(dt, t);
    this.root.visible = this.root.position.x > DOOR.x - 0.05;
  }
}

function buildRoom(scene, refs) {
  const room = new THREE.Group();
  const walls = { back: new THREE.Group(), front: new THREE.Group(), left: new THREE.Group(), right: new THREE.Group() };
  scene.add(room);
  room.add(walls.back, walls.front, walls.left, walls.right);
  refs.walls = walls;
  const H = 5.4;
  const D = FRONT_Z - BACK_Z;
  const CZ = (FRONT_Z + BACK_Z) / 2;

  const floorTex = canvasTexture(512, 512, (g, w, h) => {
    const row = 32;
    for (let y = 0; y < h; y += row) {
      let x = -Math.random() * 200;
      while (x < w) {
        const len = rand(140, 280);
        g.fillStyle = `hsl(${rand(20, 28)}, ${rand(38, 50)}%, ${rand(22, 32)}%)`;
        g.fillRect(x, y, len, row);
        g.save();
        g.beginPath();
        g.rect(x, y, len, row);
        g.clip();
        for (let k = 0; k < 9; k++) {
          const y0 = y + rand(0, row), amp = rand(0.5, 3), f = rand(0.01, 0.04), ph = rand(0, 6);
          g.strokeStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,220,180'},${rand(0.04, 0.12)})`;
          g.lineWidth = rand(0.6, 2);
          g.beginPath();
          for (let px = x; px <= x + len; px += 6) g.lineTo(px, y0 + Math.sin(px * f + ph) * amp);
          g.stroke();
        }
        g.restore();
        g.fillStyle = 'rgba(0,0,0,0.45)';
        g.fillRect(x, y, 2, row);
        x += len;
      }
      g.fillStyle = 'rgba(0,0,0,0.4)';
      g.fillRect(0, y, w, 2);
    }
  }, [8, 5]);
  refs.floor = mat(0xffffff, { map: floorTex, roughness: 0.38, envMapIntensity: 1.2 });
  add(room, GEO.plane, refs.floor, [0, 0, CZ], [HALF_W * 2, D, 1], [-Math.PI / 2, 0, 0]);

  const rugTex = canvasTexture(512, 288, (g, w, h) => {
    g.fillStyle = '#7b2f35';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d9a54a';
    g.lineWidth = 8;
    g.strokeRect(14, 14, w - 28, h - 28);
    g.lineWidth = 3;
    g.strokeRect(30, 30, w - 60, h - 60);
    g.fillStyle = '#5f2229';
    g.fillRect(40, 40, w - 80, h - 80);
    g.strokeStyle = 'rgba(217,165,74,0.55)';
    g.lineWidth = 2;
    for (let x = 60; x < w - 40; x += 40) {
      for (let y = 60; y < h - 40; y += 40) {
        g.beginPath();
        g.moveTo(x, y - 12); g.lineTo(x + 12, y); g.lineTo(x, y + 12); g.lineTo(x - 12, y); g.closePath();
        g.stroke();
      }
    }
    g.fillStyle = '#d9a54a';
    g.beginPath();
    g.ellipse(w / 2, h / 2, 60, 36, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#7b2f35';
    g.beginPath();
    g.ellipse(w / 2, h / 2, 44, 24, 0, 0, Math.PI * 2);
    g.fill();
  });
  add(room, GEO.plane, mat(0xffffff, { map: rugTex }), [0, 0.006, -0.4], [13.5, 6.2, 1], [-Math.PI / 2, 0, 0]);
  add(room, new THREE.CircleGeometry(1, 40), mat(0x2f4f4a), [0, 0.007, -4.9], [2.4, 1.1, 1], [-Math.PI / 2, 0, 0]);

  const wallTex = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) {
      g.fillStyle = 'rgba(0,0,0,0.07)';
      g.fillRect(x, 0, 14, h);
      g.fillStyle = 'rgba(255,255,255,0.5)';
      g.fillRect(x + 14, 0, 1, h);
    }
    g.fillStyle = 'rgba(0,0,0,0.08)';
    for (let y = 16; y < h; y += 32) {
      for (let x = 23; x < w; x += 32) {
        g.beginPath();
        g.moveTo(x, y - 6); g.lineTo(x + 4, y); g.lineTo(x, y + 6); g.lineTo(x - 4, y); g.closePath();
        g.fill();
      }
    }
  }, [10, 3]);
  refs.wall = mat(THEMES.dark.wall, { map: wallTex, roughness: 0.92 });
  refs.outside = new THREE.MeshBasicMaterial({ color: THEMES.dark.outside });
  add(room, GEO.box, mat(0x2a1a10, { roughness: 0.8 }), [0, -0.33, CZ], [HALF_W * 2 + 0.5, 0.6, FRONT_Z - BACK_Z + 0.5]);
  const ground = add(room, new THREE.CircleGeometry(120, 48), refs.outside, [0, -0.75, CZ], 1, [-Math.PI / 2, 0, 0]);
  ground.userData.receive = false;
  refs.wainscot = mat(THEMES.dark.wainscot);
  const woodTex = grainTexture();
  const wood = mat(0x8a5634, { map: woodTex, roughness: 0.5 });
  const darkWood = mat(0x5a3520, { map: woodTex, roughness: 0.55 });
  const walnut = mat(0x6e4127, { map: woodTex, roughness: 0.32, envMapIntensity: 1.3 });
  const brass = mat(0xd4a94f, { metalness: 0.95, roughness: 0.28 });
  const marble = mat(0xe2d9c8, { roughness: 0.35 });
  const W = HALF_W * 2;
  const WH = 9;
  add(walls.back, GEO.plane, refs.wall, [0, WH / 2, BACK_Z], [W, WH, 1]);
  add(walls.front, GEO.plane, refs.wall, [0, WH / 2, FRONT_Z], [W, WH, 1], [0, Math.PI, 0]);
  add(walls.left, GEO.plane, refs.wall, [-HALF_W, WH / 2, CZ], [D, WH, 1], [0, Math.PI / 2, 0]);
  add(walls.right, GEO.plane, refs.wall, [HALF_W, WH / 2, CZ], [D, WH, 1], [0, -Math.PI / 2, 0]);
  add(room, GEO.plane, mat(0x3b2a1f, { map: woodTex, roughness: 0.8 }), [0, WH, CZ], [W, D, 1], [Math.PI / 2, 0, 0]);
  add(walls.back, GEO.box, refs.wainscot, [0, 0.45, BACK_Z + 0.03], [W, 0.9, 0.06]);
  add(walls.front, GEO.box, refs.wainscot, [0, 0.45, FRONT_Z - 0.03], [W, 0.9, 0.06]);
  add(walls.left, GEO.box, refs.wainscot, [-HALF_W + 0.03, 0.45, CZ], [0.06, 0.9, D]);
  add(walls.right, GEO.box, refs.wainscot, [HALF_W - 0.03, 0.45, CZ], [0.06, 0.9, D]);
  add(walls.back, GEO.box, wood, [0, H - 0.1, BACK_Z + 0.1], [W, 0.2, 0.2]);
  add(walls.front, GEO.box, wood, [0, H - 0.1, FRONT_Z - 0.1], [W, 0.2, 0.2]);
  add(walls.left, GEO.box, wood, [-HALF_W + 0.1, H - 0.1, CZ], [0.2, 0.2, D]);
  add(walls.right, GEO.box, wood, [HALF_W - 0.1, H - 0.1, CZ], [0.2, 0.2, D]);

  const bookSets = { back: [], front: [], left: [], right: [] };
  const bookcase = (parent, set, x, z, yaw, width, height, y0 = 0) => {
    const unit = new THREE.Group();
    unit.position.set(x, y0, z);
    unit.rotation.y = yaw;
    parent.add(unit);
    const d = 0.45;
    add(unit, GEO.box, darkWood, [0, height / 2, -d / 2 + 0.02], [width, height, 0.04]);
    for (const s of [-1, 1]) add(unit, GEO.box, wood, [s * (width / 2 - 0.04), height / 2, 0], [0.08, height, d]);
    add(unit, GEO.box, wood, [0, height - 0.05, 0.03], [width + 0.14, 0.12, d + 0.08]);
    add(unit, GEO.box, wood, [0, 0.06, 0], [width, 0.12, d]);
    unit.updateMatrixWorld(true);
    const shelves = Math.max(3, Math.round(height / 0.52));
    for (let i = 0; i < shelves; i++) {
      const y = 0.12 + i * ((height - 0.2) / shelves);
      if (i) add(unit, GEO.box, wood, [0, y - 0.02, 0], [width - 0.08, 0.04, d]);
      let bx = -width / 2 + 0.1;
      while (bx < width / 2 - 0.14) {
        const bw = rand(0.045, 0.09);
        const bh = rand(0.26, 0.4);
        if (Math.random() < 0.06) {
          bx += rand(0.08, 0.2);
          continue;
        }
        const lean = Math.random() < 0.05 ? rand(-0.25, 0.25) : 0;
        const m = new THREE.Matrix4().compose(
          new THREE.Vector3(bx + bw / 2, y + bh / 2, rand(-0.04, 0.02)),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, lean)),
          new THREE.Vector3(bw, bh, rand(0.24, 0.32)),
        );
        bookSets[set].push(m.premultiply(unit.matrixWorld));
        bx += bw + 0.006;
      }
    }
  };

  for (const s of [-1, 1]) for (const x of [3.6, 6.4, 9.2]) bookcase(walls.back, 'back', s * x, -6.75, 0, 2.7, 2.75);
  for (const s of [-1, 1]) for (const x of [2.85, 4.75, 8.95]) bookcase(walls.back, 'back', s * x, -6.75, 0, 1.75, 2.25, 3.06);
  for (const s of [-1, 1]) for (const x of [11.75, 13.8]) bookcase(walls.back, 'back', s * x, -6.75, 0, 1.95, 4.9);
  for (const s of [-1, 1]) for (const x of [1.4, 4.2, 7.0, 9.8, 12.6]) bookcase(walls.front, 'front', s * x, FRONT_Z - 0.25, Math.PI, 2.7, 2.75);
  for (const z of [-5.4, -2.5, 0.4, 3.3, 6.2, 9.1]) bookcase(walls.right, 'right', HALF_W - 0.25, z, -Math.PI / 2, 2.8, 4.9);
  for (const z of [-5.4, -2.5, 0.4, 6.0, 8.9]) bookcase(walls.left, 'left', -HALF_W + 0.25, z, Math.PI / 2, 2.8, 4.9);

  const color = new THREE.Color();
  for (const [key, list] of Object.entries(bookSets)) {
    const mesh = new THREE.InstancedMesh(GEO.box, new THREE.MeshStandardMaterial({ roughness: 0.75 }), list.length);
    list.forEach((m, i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, color.set(pick(BOOK_COLORS)));
    });
    walls[key].add(mesh);
  }

  for (const s of [-1, 1]) {
    const cx = s * 6.25;
    add(walls.back, GEO.box, wood, [cx, 2.95, -6.35], [9.5, 0.2, 1.3]);
    add(walls.back, GEO.box, darkWood, [cx, 2.82, -5.72], [9.5, 0.22, 0.08]);
    add(walls.back, GEO.box, brass, [cx, 3.95, -5.74], [9.5, 0.05, 0.06]);
    add(walls.back, GEO.box, wood, [cx, 3.5, -5.74], [9.5, 0.04, 0.04]);
    for (let x = -4.6; x <= 4.6; x += 0.46) add(walls.back, GEO.box, darkWood, [cx + x, 3.5, -5.74], [0.035, 0.9, 0.035]);
    for (let x = -4.2; x <= 4.2; x += 2.1) add(walls.back, GEO.box, darkWood, [cx + x, 2.6, -6.55], [0.12, 0.5, 0.7], [0.5, 0, 0]);
  }

  refs.glass = mat(THEMES.dark.glass, { emissive: THEMES.dark.glass, emissiveIntensity: 0.9 });
  const halfDisc = new THREE.CylinderGeometry(1, 1, 1, 28, 1, false, -Math.PI / 2, Math.PI);
  const windowAt = (parent, x, z, yaw) => {
    const w = new THREE.Group();
    w.position.set(x, 0, z);
    w.rotation.y = yaw;
    parent.add(w);
    add(w, GEO.box, refs.glass, [0, 3.85, 0.03], [1.5, 1.3, 0.02]);
    add(w, halfDisc, refs.glass, [0, 4.5, 0.03], [0.75, 0.02, 0.75], [Math.PI / 2, 0, 0]);
    add(w, halfDisc, wood, [0, 4.5, 0.01], [0.85, 0.03, 0.85], [Math.PI / 2, 0, 0]);
    add(w, GEO.box, wood, [0, 3.85, 0.05], [1.66, 1.4, 0.03]);
    add(w, GEO.box, refs.glass, [0, 3.85, 0.07], [1.44, 1.26, 0.02]);
    add(w, GEO.box, wood, [0, 3.85, 0.09], [0.05, 1.3, 0.04]);
    add(w, GEO.box, wood, [0, 3.9, 0.09], [1.44, 0.05, 0.04]);
    add(w, GEO.box, wood, [0, 3.17, 0.12], [1.8, 0.08, 0.16]);
  };
  for (const x of [-6.8, 6.8]) windowAt(walls.back, x, BACK_Z, 0);
  for (const x of [-11.2, -5.6, 0, 5.6, 11.2]) windowAt(walls.front, x, FRONT_Z, Math.PI);

  const stone = mat(0x7d7068, { roughness: 0.95 });
  add(walls.back, GEO.box, stone, [0, 1.2, -6.55], [3.9, 2.4, 0.9]);
  add(walls.back, GEO.box, stone, [0, 3.9, -6.75], [2.7, 3.0, 0.5]);
  add(walls.back, GEO.box, mat(0x0d0806), [0, 0.7, -6.08], [1.9, 1.3, 0.04]);
  for (const s of [-1, 1]) add(walls.back, GEO.box, stone, [s * 1.03, 0.72, -5.9], [0.18, 1.44, 0.4]);
  add(walls.back, GEO.box, stone, [0, 1.42, -5.9], [2.24, 0.16, 0.4]);
  add(walls.back, GEO.box, wood, [0, 2.48, -6.35], [4.3, 0.18, 1.1]);
  add(walls.back, GEO.box, stone, [0, 0.06, -5.75], [4.4, 0.12, 0.75]);
  for (const s of [-1, 1]) add(walls.back, GEO.cyl, darkWood, [s * 0.16, 0.19, -5.92], [0.08, 0.8, 0.08], [0, 0.35 * s, Math.PI / 2]);
  refs.fire = [];
  [[0, 0.62, 0.26, 0xff5a10], [-0.24, 0.46, 0.17, 0xff6a14], [0.25, 0.5, 0.18, 0xff6a14], [0.02, 0.4, 0.15, 0xffa020], [0, 0.24, 0.09, 0xffd040]].forEach(([x, h, r, col], i) => {
    const f = add(walls.back, GEO.cone, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9 }), [x, 0.24 + h / 2, -5.95 + i * 0.012], [r, h, r * 0.7]);
    f.userData.base = h;
    refs.fire.push(f);
  });
  const paintingTex = canvasTexture(256, 160, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#1f3561');
    sky.addColorStop(1, '#d98c5f');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#f6e7b0';
    g.beginPath();
    g.arc(190, 46, 18, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#2d3b2f';
    g.beginPath();
    g.moveTo(0, h); g.lineTo(0, 110); g.quadraticCurveTo(70, 70, 130, 112); g.quadraticCurveTo(190, 90, w, 120); g.lineTo(w, h);
    g.fill();
    g.fillStyle = '#1b2620';
    g.beginPath();
    g.moveTo(0, h); g.lineTo(0, 135); g.quadraticCurveTo(120, 110, w, 140); g.lineTo(w, h);
    g.fill();
  });
  add(walls.back, GEO.box, mat(0xb8893f, { metalness: 0.3, roughness: 0.5 }), [0, 3.75, -6.48], [1.8, 1.15, 0.06]);
  add(walls.back, GEO.plane, mat(0xffffff, { map: paintingTex }), [0, 3.75, -6.44], [1.6, 0.97, 1]);
  add(walls.back, GEO.cyl, brass, [0, 5.1, -6.48], [0.3, 0.04, 0.3], [Math.PI / 2, 0, 0]);

  const door = new THREE.Group();
  door.position.set(DOOR.x + 0.04, 0, DOOR.z - 0.6);
  walls.left.add(door);
  add(door, GEO.box, mat(0x5a3820), [0, 1.15, 0.6], [0.08, 2.3, 1.2]);
  add(door, GEO.low, brass, [0.07, 1.1, 1.05], 0.05);
  add(walls.left, GEO.box, wood, [DOOR.x + 0.05, 2.4, DOOR.z], [0.16, 0.16, 1.5]);
  for (const s of [-1, 1]) add(walls.left, GEO.box, wood, [DOOR.x + 0.05, 1.2, DOOR.z + s * 0.7], [0.16, 2.4, 0.12]);
  add(walls.left, GEO.plane, mat(0x3a2b4a), [DOOR.x + 0.005, 1.15, DOOR.z], [1.2, 2.3, 1], [0, Math.PI / 2, 0]);
  refs.door = door;

  const ladder = new THREE.Group();
  ladder.position.set(HALF_W - 0.7, 0, -4.0);
  ladder.rotation.z = 0.12;
  walls.right.add(ladder);
  for (const s of [-1, 1]) add(ladder, GEO.box, wood, [0, 2.3, s * 0.25], [0.06, 4.6, 0.06]);
  for (let y = 0.35; y < 4.5; y += 0.38) add(ladder, GEO.box, wood, [0, y, 0], [0.04, 0.04, 0.5]);
  add(walls.right, GEO.cyl, brass, [HALF_W - 0.58, 4.7, CZ], [0.02, D - 0.4, 0.02], [Math.PI / 2, 0, 0]);

  const desk = new THREE.Group();
  desk.position.set(DESK.x, 0, DESK.z);
  room.add(desk);
  add(desk, GEO.box, wood, [0, 0.42, 0], [1.7, 0.84, 0.7]);
  add(desk, GEO.box, darkWood, [0, 0.86, 0], [1.85, 0.06, 0.8]);
  add(desk, GEO.cyl, mat(0x2f5d50), [-0.55, 0.92, -0.1], [0.08, 0.06, 0.08]);
  add(desk, GEO.cyl, mat(0x2f5d50), [-0.55, 1.1, -0.1], [0.015, 0.34, 0.015]);
  add(desk, GEO.cone, mat(0x2f5d50, { emissive: 0xffc070, emissiveIntensity: 0.25 }), [-0.5, 1.28, -0.05], [0.15, 0.13, 0.15]);
  [0xa44a3f, 0x355070, 0xe0a458].forEach((col, i) => add(desk, GEO.box, mat(col), [0.45, 0.92 + i * 0.05, 0], [0.32 - i * 0.03, 0.045, 0.24], [0, i * 0.25, 0]));
  blob(desk, 2.2, 1.1);

  refs.lamps = [];
  const candle = mat(0xfff3da, { emissive: 0xffd9a0, emissiveIntensity: 0.6 });
  const flame = new THREE.MeshBasicMaterial({ color: 0xffc860 });
  for (const x of [-4.2, 4.2]) {
    const ch = new THREE.Group();
    ch.position.set(x, 4.3, -2.6);
    room.add(ch);
    add(ch, GEO.cyl, mat(0x2b2118), [0, 0.55, 0], [0.015, 1.1, 0.015]);
    add(ch, new THREE.TorusGeometry(0.55, 0.035, 8, 40), brass, [0, 0, 0], 1, [Math.PI / 2, 0, 0]);
    add(ch, GEO.cyl, brass, [0, -0.05, 0], [0.12, 0.18, 0.12]);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      add(ch, GEO.cyl, candle, [Math.cos(a) * 0.55, 0.1, Math.sin(a) * 0.55], [0.03, 0.18, 0.03]);
      add(ch, GEO.cone, flame, [Math.cos(a) * 0.55, 0.23, Math.sin(a) * 0.55], [0.022, 0.07, 0.022]);
    }
    const light = new THREE.PointLight(0xffc27a, THEMES.dark.lamp, 10, 1.4);
    light.position.set(0, -0.2, 0);
    ch.add(light);
    refs.lamps.push(light);
  }

  for (const [x, z, parent] of [[-14.2, 10.2, room], [-1.6, -5.9, walls.back], [14.2, -6.3, room], [14.2, 10.2, room], [-14.2, -6.3, room]]) {
    const p = new THREE.Group();
    p.position.set(x, 0, z);
    parent.add(p);
    add(p, GEO.cyl, mat(0xb5653a), [0, 0.25, 0], [0.24, 0.5, 0.24]);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      add(p, GEO.sphere, mat(i % 2 ? 0x4f8f3e : 0x3f7a35), [Math.cos(a) * 0.12, 0.75 + (i % 3) * 0.12, Math.sin(a) * 0.12], [0.1, 0.32, 0.1], [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]);
    }
    blob(p, 0.9, 0.9);
  }

  buildReadingRoom(room, refs, { wood, darkWood, walnut, brass, marble, walls });
  buildLounge(room, refs, { wood, darkWood, walnut, brass });

  const count = 40;
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = rand(-0.5, 0.5);
    positions[i * 3 + 1] = rand(0.3, 2);
    positions[i * 3 + 2] = -5.95 + rand(-0.1, 0.1);
    speeds[i] = rand(0.3, 0.8);
  }
  const embersGeo = new THREE.BufferGeometry();
  embersGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const embers = new THREE.Points(embersGeo, new THREE.PointsMaterial({
    color: 0xffb050, size: 0.05, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  walls.back.add(embers);
  refs.embers = { geo: embersGeo, positions, speeds };

  room.traverse((o) => {
    if (o.isMesh && o.userData.cast) o.castShadow = true;
    if (o.isMesh && o.userData.receive !== false) o.receiveShadow = true;
    if (o !== door && o.parent !== door) {
      o.updateMatrix();
      o.matrixAutoUpdate = false;
    }
  });
  for (const f of refs.fire) f.matrixAutoUpdate = true;
  door.matrixAutoUpdate = true;
}

function grainTexture() {
  return canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#c8c8c8';
    g.fillRect(0, 0, w, h);
    for (let k = 0; k < 140; k++) {
      const y0 = rand(0, h), amp = rand(1, 6), f = rand(0.004, 0.02), ph = rand(0, 6);
      g.strokeStyle = `rgba(${Math.random() < 0.6 ? '40,25,15' : '255,240,220'},${rand(0.05, 0.18)})`;
      g.lineWidth = rand(0.5, 2.5);
      g.beginPath();
      for (let x = 0; x <= w; x += 8) g.lineTo(x, y0 + Math.sin(x * f + ph) * amp + Math.sin(x * f * 3.1) * amp * 0.3);
      g.stroke();
    }
  }, [1, 1]);
}

function roundedBox(w, h, d, r) {
  const shape = new THREE.Shape();
  const x = -w / 2 + r, y = -d / 2 + r, iw = w - r * 2, id = d - r * 2;
  shape.moveTo(x, y - r);
  shape.lineTo(x + iw, y - r);
  shape.quadraticCurveTo(x + iw + r, y - r, x + iw + r, y);
  shape.lineTo(x + iw + r, y + id);
  shape.quadraticCurveTo(x + iw + r, y + id + r, x + iw, y + id + r);
  shape.lineTo(x, y + id + r);
  shape.quadraticCurveTo(x - r, y + id + r, x - r, y + id);
  shape.lineTo(x - r, y);
  shape.quadraticCurveTo(x - r, y - r, x, y - r);
  const bevel = Math.min(r, h / 2) * 0.6;
  const geo = new THREE.ExtrudeGeometry(shape, { depth: h - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 6 });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -h / 2 + bevel, 0);
  geo.computeVertexNormals();
  return geo;
}

function glowTexture(inner, outer) {
  return canvasTexture(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, inner);
    r.addColorStop(1, outer);
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
  });
}

function cast(obj) {
  obj.traverse((o) => { if (o.isMesh) o.userData.cast = true; });
  return obj;
}

function buildReadingRoom(room, refs, m) {
  const leather = mat(0x6e2a22, { roughness: 0.48 });
  const baize = mat(0x2d4a3a, { roughness: 0.85 });
  const shade = mat(0x1f6b45, { emissive: 0x2d8a55, emissiveIntensity: 0.35, roughness: 0.25, transparent: true, opacity: 0.92 });
  const bulb = new THREE.MeshBasicMaterial({ color: 0xfff1c8 });
  const poolTex = glowTexture('rgba(255,190,110,0.8)', 'rgba(255,190,110,0)');
  refs.pools = [];
  const topGeo = roundedBox(7.7, 0.08, 1.15, 0.06);
  const seatGeo = roundedBox(0.48, 0.07, 0.46, 0.05);
  const cushionGeo = roundedBox(0.42, 0.05, 0.4, 0.04);
  const backGeo = roundedBox(0.46, 0.2, 0.05, 0.02);
  for (const t of TABLES) {
    const table = new THREE.Group();
    table.position.set(0, 0, t.z);
    room.add(table);
    add(table, topGeo, m.walnut, [0, 0.74, 0]);
    add(table, GEO.box, baize, [0, 0.782, 0], [7.1, 0.004, 0.7]);
    add(table, GEO.box, m.darkWood, [0, 0.64, 0], [7.3, 0.12, 0.95]);
    for (const x of [-3.55, -1.2, 1.2, 3.55]) {
      for (const z of [-0.42, 0.42]) {
        add(table, GEO.cyl, m.darkWood, [x, 0.32, z], [0.055, 0.64, 0.055]);
        add(table, GEO.sphere, m.darkWood, [x, 0.42, z], [0.075, 0.06, 0.075]);
        add(table, GEO.sphere, m.darkWood, [x, 0.18, z], [0.07, 0.05, 0.07]);
      }
    }
    for (const z of [-0.42, 0.42]) add(table, GEO.box, m.darkWood, [0, 0.18, z], [7.1, 0.045, 0.045]);
    for (const x of [-3.55, 3.55]) add(table, GEO.box, m.darkWood, [x, 0.18, 0], [0.045, 0.045, 0.84]);
    for (const x of [-2.4, 0, 2.4]) {
      const lamp = new THREE.Group();
      lamp.position.set(x, 0.785, 0.05);
      table.add(lamp);
      add(lamp, GEO.cyl, m.brass, [0, 0.015, 0], [0.11, 0.03, 0.08]);
      add(lamp, GEO.cyl, m.brass, [0, 0.2, 0], [0.012, 0.36, 0.012]);
      add(lamp, GEO.cyl, m.brass, [0, 0.36, 0], [0.012, 0.1, 0.012], [0, 0, Math.PI / 2]);
      add(lamp, new THREE.CylinderGeometry(0.09, 0.13, 0.42, 24, 1, true, 0, Math.PI), shade, [0, 0.4, 0], 1, [0, 0, Math.PI / 2]);
      add(lamp, GEO.low, bulb, [0, 0.37, 0], 0.035);
      const pool = add(lamp, GEO.plane, new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 }), [0, 0.004, 0], [1.4, 0.95, 1], [-Math.PI / 2, 0, 0]);
      pool.userData.receive = false;
      refs.pools.push(pool.material);
      cast(lamp);
    }
    [[-3.2, 0.15, 3], [3.25, -0.1, 2]].forEach(([x, rot, n]) => {
      for (let i = 0; i < n; i++) add(table, GEO.box, mat(new THREE.Color(pick(BOOK_COLORS)).getHex()), [x, 0.8 + i * 0.045, 0.12], [0.26 - i * 0.02, 0.04, 0.19], [0, rot + i * 0.2, 0]);
    });
    cast(table);
  }
  for (const s of SEATS) {
    const chair = new THREE.Group();
    chair.position.set(s.x, 0, s.z);
    room.add(chair);
    add(chair, seatGeo, m.wood, [0, 0.43, 0]);
    add(chair, cushionGeo, leather, [0, 0.48, 0.01]);
    for (const x of [-0.2, 0.2]) {
      for (const z of [-0.19, 0.19]) add(chair, GEO.cyl, m.darkWood, [x, 0.2, z], [0.022, 0.4, 0.022]);
      add(chair, GEO.cyl, m.darkWood, [x, 0.72, -0.2], [0.022, 0.62, 0.022]);
    }
    add(chair, backGeo, m.wood, [0, 0.92, -0.21]);
    add(chair, GEO.box, m.wood, [0, 0.7, -0.21], [0.38, 0.05, 0.03]);
    for (const x of [-0.2, 0.2]) add(chair, GEO.box, m.darkWood, [x, 0.13, 0], [0.025, 0.025, 0.38]);
    add(chair, GEO.box, m.darkWood, [0, 0.13, 0.19], [0.4, 0.025, 0.025]);
    cast(chair);
  }
  for (const s of [-1, 1]) {
    for (const x of [3.2, 8.4]) {
      const col = new THREE.Group();
      col.position.set(s * x, 0, -5.78);
      room.add(col);
      add(col, GEO.box, m.marble, [0, 0.12, 0], [0.62, 0.24, 0.62]);
      add(col, new THREE.CylinderGeometry(0.2, 0.24, 2.4, 28), m.marble, [0, 1.44, 0]);
      add(col, GEO.cyl, m.marble, [0, 2.7, 0], [0.28, 0.1, 0.28]);
      add(col, GEO.box, m.marble, [0, 2.8, 0], [0.62, 0.1, 0.62]);
      cast(col);
    }
  }
  const globe = new THREE.Group();
  globe.position.set(8.3, 0, 5.4);
  room.add(globe);
  const mapTex = canvasTexture(256, 128, (g, w, h) => {
    g.fillStyle = '#2f5d73';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#c9b27a';
    for (let i = 0; i < 18; i++) {
      g.beginPath();
      g.ellipse(rand(0, w), rand(20, h - 20), rand(8, 30), rand(6, 20), rand(0, 3), 0, Math.PI * 2);
      g.fill();
    }
  });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    add(globe, GEO.cyl, m.darkWood, [Math.cos(a) * 0.22, 0.3, Math.sin(a) * 0.22], [0.025, 0.62, 0.025], [Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3]);
  }
  add(globe, GEO.sphere, mat(0xffffff, { map: mapTex, roughness: 0.4 }), [0, 0.95, 0], 0.3, [0.4, 0, 0.3]);
  add(globe, new THREE.TorusGeometry(0.33, 0.012, 6, 40), m.brass, [0, 0.95, 0], 1, [0, Math.PI / 2, 0.4]);
  add(globe, new THREE.TorusGeometry(0.31, 0.02, 6, 40), m.darkWood, [0, 0.75, 0], 1, [Math.PI / 2, 0, 0]);
  cast(globe);

  const beamTex = canvasTexture(64, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(255,236,200,0.75)');
    grad.addColorStop(1, 'rgba(255,236,200,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    const side = g.createLinearGradient(0, 0, w, 0);
    side.addColorStop(0, 'rgba(0,0,0,1)');
    side.addColorStop(0.25, 'rgba(0,0,0,0)');
    side.addColorStop(0.75, 'rgba(0,0,0,0)');
    side.addColorStop(1, 'rgba(0,0,0,1)');
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = side;
    g.fillRect(0, 0, w, h);
  });
  refs.beams = new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, opacity: 0.3 });
  const up = new THREE.Vector3(0, 1, 0);
  for (const x of [-6.8, 6.8]) {
    const start = new THREE.Vector3(x, 4.1, -6.9), end = new THREE.Vector3(x * 0.8, 0, -1.2);
    const dir = end.clone().sub(start);
    const len = dir.length();
    dir.normalize();
    for (const spin of [0, Math.PI / 2]) {
      const beam = new THREE.Mesh(GEO.plane, refs.beams);
      beam.scale.set(1.05, len, 1);
      beam.position.copy(start).addScaledVector(dir, len / 2);
      beam.quaternion.setFromUnitVectors(up, dir.clone().negate());
      beam.rotateY(spin);
      beam.userData.receive = false;
      m.walls.back.add(beam);
    }
  }
  refs.sunFrom = new THREE.Vector3(-4, 14, -16);
}

function sofa(parent, x, z, yaw, width, m) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = yaw;
  parent.add(g);
  add(g, roundedBox(width, 0.3, 0.86, 0.06), m.leather, [0, 0.27, 0]);
  const n = Math.max(1, Math.round(width / 1.2));
  const cw = (width - 0.36) / n;
  for (let i = 0; i < n; i++) add(g, roundedBox(cw - 0.03, 0.13, 0.66, 0.05), m.cushion, [-width / 2 + 0.18 + cw * (i + 0.5), 0.47, 0.05]);
  add(g, roundedBox(width, 0.6, 0.2, 0.07), m.leather, [0, 0.66, -0.33]);
  for (const s of [-1, 1]) add(g, roundedBox(0.2, 0.52, 0.86, 0.07), m.leather, [s * (width / 2 - 0.1), 0.42, 0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, GEO.cyl, m.darkWood, [sx * (width / 2 - 0.12), 0.06, sz * 0.34], [0.04, 0.12, 0.04]);
  blob(g, width + 0.4, 1.2);
  cast(g);
  return g;
}

function floorLamp(parent, x, z, refs, m, poolTex) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  parent.add(g);
  add(g, GEO.cyl, m.brass, [0, 0.02, 0], [0.18, 0.04, 0.18]);
  add(g, GEO.cyl, m.brass, [0, 0.8, 0], [0.018, 1.6, 0.018]);
  add(g, new THREE.CylinderGeometry(0.18, 0.28, 0.32, 24, 1, true), m.shade, [0, 1.62, 0]);
  add(g, GEO.low, new THREE.MeshBasicMaterial({ color: 0xfff1c8 }), [0, 1.56, 0], 0.05);
  const pool = add(g, GEO.plane, new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 }), [0, 0.01, 0], [2.4, 2.4, 1], [-Math.PI / 2, 0, 0]);
  pool.userData.receive = false;
  refs.pools.push(pool.material);
  cast(g);
}

function buildLounge(room, refs, m) {
  const leather = mat(0x7a3b26, { roughness: 0.5 });
  const green = mat(0x2f5a48, { roughness: 0.6 });
  const shade = mat(0xe9d2a6, { emissive: 0xffc27a, emissiveIntensity: 0.55, roughness: 0.6, side: THREE.DoubleSide });
  const poolTex = glowTexture('rgba(255,190,110,0.7)', 'rgba(255,190,110,0)');
  const rugTex = canvasTexture(384, 288, (g, w, h) => {
    g.fillStyle = '#23463b';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d9a54a';
    g.lineWidth = 6;
    g.strokeRect(12, 12, w - 24, h - 24);
    g.strokeStyle = 'rgba(217,165,74,0.5)';
    g.lineWidth = 2;
    for (let r = 30; r < 140; r += 22) {
      g.beginPath();
      g.ellipse(w / 2, h / 2, r * 1.3, r, 0, 0, Math.PI * 2);
      g.stroke();
    }
  });
  add(room, GEO.plane, mat(0xffffff, { map: rugTex }), [0, 0.006, 6.3], [6.2, 4.6, 1], [-Math.PI / 2, 0, 0]);
  sofa(room, 0, 4.85, 0, 2.6, { leather, cushion: leather, darkWood: m.darkWood });
  sofa(room, 0, 7.75, Math.PI, 2.6, { leather, cushion: leather, darkWood: m.darkWood });
  const table = new THREE.Group();
  table.position.set(0, 0, 6.3);
  room.add(table);
  add(table, roundedBox(1.8, 0.07, 0.72, 0.05), m.walnut, [0, 0.42, 0]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(table, GEO.cyl, m.darkWood, [sx * 0.78, 0.2, sz * 0.28], [0.035, 0.4, 0.035]);
  [0x355070, 0xa44a3f, 0xe0a458].forEach((col, i) => add(table, GEO.box, mat(col), [-0.5, 0.48 + i * 0.045, 0], [0.3 - i * 0.03, 0.04, 0.22], [0, i * 0.3, 0]));
  add(table, GEO.cyl, mat(0xf3ede2, { roughness: 0.3 }), [0.45, 0.5, 0.05], [0.05, 0.09, 0.05]);
  add(table, GEO.cyl, mat(0x3b2416), [0.45, 0.545, 0.05], [0.042, 0.005, 0.042]);
  blob(table, 2.2, 1.1);
  cast(table);

  for (const s of [-1, 1]) {
    const x = s * 11.6;
    add(room, GEO.plane, mat(0xffffff, { map: rugTex }), [x, 0.006, -0.1], [3.4, 5.0, 1], [-Math.PI / 2, 0, Math.PI / 2]);
    for (const z of [-1.6, 1.4]) sofa(room, s * 11.4, z, -s * Math.PI / 2, 0.95, { leather: green, cushion: green, darkWood: m.darkWood });
    const side = new THREE.Group();
    side.position.set(s * 11.55, 0, -0.1);
    room.add(side);
    add(side, GEO.cyl, m.walnut, [0, 0.55, 0], [0.32, 0.04, 0.32]);
    add(side, GEO.cyl, m.darkWood, [0, 0.27, 0], [0.04, 0.54, 0.04]);
    add(side, GEO.cyl, m.darkWood, [0, 0.02, 0], [0.2, 0.04, 0.2]);
    add(side, GEO.box, mat(0x588157), [0.05, 0.6, 0], [0.24, 0.05, 0.18], [0, 0.4, 0]);
    cast(side);
    floorLamp(room, s * 12.2, -0.1, refs, { brass: m.brass, shade }, poolTex);
  }

  for (const [x, z] of [[-1.85, 4.7], [1.85, 7.9]]) floorLamp(room, x, z, refs, { brass: m.brass, shade }, poolTex);
}

const tr = (text, vars) => (typeof window.t === 'function' ? window.t(text, vars) : text);

export function mount(container, labels, { onSelect } = {}) {
  const canvas = document.createElement('canvas');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  if (!renderer.getContext()) return null;
  const small = Math.min(screen.width, screen.height) < 700;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.5 : 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.prepend(canvas);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x000000, 30, 60);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 120);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1);
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  const fireLight = new THREE.PointLight(0xff9a4a, 26, 16, 1.5);
  fireLight.position.set(0, 0.8, -5.3);
  scene.add(hemi, sun, sun.target, fireLight);
  const refs = {};
  buildRoom(scene, refs);
  sun.position.copy(refs.sunFrom);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 14, bottom: -14, near: 1, far: 60 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.BoxGeometry(34, 12, 34), new THREE.MeshBasicMaterial({ color: 0x3a2a1e, side: THREE.BackSide })));
  for (const [x, y, z, w, h, c] of [[-7, 4, -14, 3, 3, 0xfff2dc], [7, 4, -14, 3, 3, 0xfff2dc], [0, 5.9, 0, 10, 10, 0x5a4636], [0, 1, -14.9, 4, 2, 0xffa050]]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
    p.position.set(x, y, z);
    if (y > 5) p.rotation.x = Math.PI / 2;
    envScene.add(p);
  }
  scene.environment = pmrem.fromScene(envScene, 0.04).texture;
  pmrem.dispose();

  const shadowed = (root) => root.traverse((o) => {
    if (o.isMesh && o.material !== outlineMaterial && o.material !== shadowMaterial) o.castShadow = true;
  });
  const librarian = new Librarian(buildCharacter('bear'), 1.0, LIBRARIAN_SPOTS, 0);
  shadowed(librarian.root);
  const pet = new Pet(CAT_SPOTS);
  shadowed(pet.root);
  scene.add(librarian.root, pet.root);
  const taken = new Set();
  const visitors = VISITORS.map((kind, i) => {
    const v = new Visitor(kind, i * 3 + 1, VISITOR_SPOTS, taken);
    shadowed(v.root);
    scene.add(v.root);
    return v;
  });
  const npcs = [librarian, pet, ...visitors];
  const SAYINGS = {
    librarian: ['Тише, здесь читают 🤫', 'Новые книги — у окна', 'Хороший выбор!', 'Не забудьте закладку 📑'],
    pet: ['Мур-мур 💛', 'Мяу!', 'Почешите за ушком', '…zzz'],
    visitor: ['Какая глава! 📖', 'Ещё пять минуточек', 'Советую эту книгу', 'Уже на середине'],
  };
  const bubbles = new Set();
  let flare = 0;
  function say(actor, kind) {
    for (const b of bubbles) if (b.actor === actor) { b.el.remove(); bubbles.delete(b); }
    const el = document.createElement('div');
    el.className = 'h3-bubble';
    el.textContent = tr(pick(SAYINGS[kind]));
    labels.append(el);
    bubbles.add({ el, actor, until: elapsed + 2.8 });
  }
  const actors = () => [...readers.values()];

  const readers = new Map();
  const labelFor = new Map();
  let room = null;
  let synced = false;
  let mineId = null;

  const view = { yaw: 0, pitch: 0.62, dist: 18, target: new THREE.Vector3(0, 0.6, -0.4) };
  const goal = { yaw: 0, pitch: 0.62, dist: 18, target: new THREE.Vector3(0, 0.6, -0.4) };
  let baseDist = 18;
  let fogBase = [16, 50];
  const home = { pitch: 0.62, target: new THREE.Vector3(0, 0.6, -0.4) };
  let focus = null;
  let width = 1, height = 1;

  function resize() {
    width = Math.max(1, container.clientWidth);
    height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const portrait = camera.aspect < 1;
    const fit = portrait ? 8.6 : 20;
    home.pitch = portrait ? 0.74 : 0.46;
    home.target.set(0, portrait ? 0.7 : 1.2, portrait ? -0.6 : -0.9);
    const half = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
    baseDist = clamp(fit / 2 / Math.tan(half), 9, 34);
    scene.fog.near = baseDist + fogBase[0];
    scene.fog.far = baseDist + fogBase[1];
    if (!focus) {
      goal.dist = baseDist;
      goal.pitch = home.pitch;
      goal.target.copy(home.target);
    }
  }

  function applyTheme() {
    const th = THEMES[document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'];
    scene.background = new THREE.Color(th.bg);
    scene.fog.color.set(th.bg);
    fogBase = th.fog;
    scene.fog.near = baseDist + fogBase[0];
    scene.fog.far = baseDist + fogBase[1];
    scene.environmentIntensity = th.env;
    renderer.toneMappingExposure = th.exposure;
    refs.beams.opacity = th.beam;
    for (const p of refs.pools) p.opacity = th.pool;
    hemi.color.set(th.sky);
    hemi.groundColor.set(th.ground);
    hemi.intensity = th.hemi;
    sun.color.set(th.sun);
    sun.intensity = th.sunI;
    refs.fireBase = th.fire;
    for (const l of refs.lamps) l.intensity = th.lamp;
    refs.wall.color.set(th.wall);
    refs.outside.color.set(th.outside);
    refs.wainscot.color.set(th.wainscot);
    refs.glass.color.set(th.glass);
    refs.glass.emissive.set(th.glass);
    refs.glass.emissiveIntensity = th.glassI;
    refs.floor.color.set(th.floor);
  }

  function makeLabel(id) {
    const el = document.createElement('div');
    el.className = 'h3-label';
    el.append(document.createElement('b'), document.createElement('span'), document.createElement('time'));
    labels.append(el);
    labelFor.set(id, el);
    return el;
  }

  function fillLabel(el, info) {
    el.querySelector('b').textContent = info.mine ? tr('Вы') : info.name;
    el.querySelector('span').textContent = tr(info.book);
    el.dataset.away = tr('дремлет');
    el.querySelector('time').dataset.ends = String(+info.ends_at);
    el.classList.toggle('mine', !!info.mine);
    el.classList.toggle('away', !info.online);
  }

  function removeReader(id) {
    const r = readers.get(id);
    if (!r) return;
    scene.remove(r.root);
    readers.delete(id);
    labelFor.get(id)?.remove();
    labelFor.delete(id);
    if (focus === r) setFocus(null);
  }

  function addMarker(r) {
    const ring = add(r.root, GEO.marker, new THREE.MeshBasicMaterial({ color: 0xf2b85b, transparent: true, opacity: 0.85 }), [0, 0.03, 0], 1, [Math.PI / 2, 0, 0]);
    r.marker = ring;
  }

  function sync(list, roomIndex) {
    const instant = !synced || roomIndex !== room;
    if (roomIndex !== room) for (const id of [...readers.keys()]) removeReader(id);
    room = roomIndex;
    synced = true;
    const ids = new Set(list.map((r) => r.id));
    for (const [id, r] of readers) {
      if (!ids.has(id) && !r.leaving) {
        labelFor.get(id)?.classList.add('gone');
        r.leave(() => removeReader(id));
      }
    }
    for (const info of list) {
      let r = readers.get(info.id);
      if (!r) {
        r = new Reader(info);
        shadowed(r.root);
        readers.set(info.id, r);
        scene.add(r.root);
        if (instant) r.seatNow();
        else r.enter();
        fillLabel(makeLabel(info.id), info);
        if (info.mine) {
          addMarker(r);
          if (!instant && mineId !== info.id) setFocus(r);
        }
      }
      r.online = info.online;
      fillLabel(labelFor.get(info.id), info);
      if (info.mine) mineId = info.id;
    }
  }

  function setFocus(actor) {
    focus = actor;
    for (const [id, el] of labelFor) el.classList.toggle('open', !!actor && readers.get(id) === actor);
    if (!actor) {
      goal.dist = baseDist;
      goal.target.copy(home.target);
    } else {
      goal.dist = Math.min(baseDist, 6.5);
    }
  }

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  function pickActor(x, y) {
    const rect = canvas.getBoundingClientRect();
    pointer.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const list = [...actors(), ...npcs];
    const hits = raycaster.intersectObjects(list.map((a) => a.root), true);
    if (!hits.length) {
      if (raycaster.intersectObjects(refs.fire, true).length) flare = 1;
      return null;
    }
    let o = hits[0].object;
    while (o && !list.some((a) => a.root === o)) o = o.parent;
    return list.find((a) => a.root === o) || null;
  }

  const maxDist = () => Math.max(baseDist * 1.3, 30);
  const pointers = new Map();
  let moved = 0;
  let pinch = 0;
  canvas.style.touchAction = 'pan-y';
  canvas.addEventListener('pointerdown', (e) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = 0;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = Math.hypot(a.x - b.x, a.y - b.y);
    }
    container.classList.add('touched');
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (pointers.size === 1) {
      moved += Math.abs(dx) + Math.abs(dy);
      goal.yaw -= dx * 0.006;
      if (e.pointerType === 'mouse' || container.closest('.is-full')) goal.pitch = clamp(goal.pitch + dy * 0.004, 0.32, 1.2);
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) goal.dist = clamp(goal.dist * (pinch / d), 4, maxDist());
      pinch = d;
      moved = 99;
    }
  });
  const release = (e) => {
    if (!pointers.has(e.pointerId)) return;
    const single = pointers.size === 1;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = 0;
    if (single && moved < 8 && e.type === 'pointerup') {
      const actor = pickActor(e.clientX, e.clientY);
      const id = actor && [...readers].find(([, r]) => r === actor)?.[0];
      if (actor && !id) {
        actor.poke();
        say(actor, actor === librarian ? 'librarian' : actor === pet ? 'pet' : 'visitor');
        return;
      }
      setFocus(actor);
      if (id) {
        if (id === mineId) actor.poke();
        onSelect?.(id);
      }
    }
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    goal.dist = clamp(goal.dist * (1 + e.deltaY * 0.0012), 4, maxDist());
  }, { passive: false });

  const tmp = new THREE.Vector3();
  const head = new THREE.Vector3();
  function placeLabel(el, actor) {
    actor.headPosition(head);
    head.y += actor === pet ? 0.35 : 0.55;
    tmp.copy(head).project(camera);
    const hidden = tmp.z > 1 || !actor.root.visible || Math.abs(tmp.x) > 1.2 || Math.abs(tmp.y) > 1.2;
    el.style.visibility = hidden ? 'hidden' : '';
    if (hidden) return;
    const x = ((tmp.x + 1) / 2) * width;
    const y = ((1 - tmp.y) / 2) * height;
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    el.style.zIndex = String(1000 - Math.round(tmp.z * 1000));
  }

  let active = false;
  let visible = true;
  let frame = 0;
  let last = 0;
  let elapsed = 0;
  function loop(now) {
    frame = 0;
    if (!running()) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    elapsed += dt;
    step(dt, elapsed);
    renderer.render(scene, camera);
    frame = requestAnimationFrame(loop);
  }

  function step(dt, t) {
    for (const n of npcs) n.update(dt, t);
    for (const r of readers.values()) {
      r.update(dt, t);
      if (r.marker) r.marker.scale.setScalar(1 + Math.sin(t * 3) * 0.05);
    }
    const near = actors().some((a) => Math.hypot(a.root.position.x - DOOR.x, a.root.position.z - DOOR.z) < 1.7);
    refs.door.rotation.y = approach(refs.door.rotation.y, near ? -1.35 : 0, dt * 3);
    const flick = 0.82 + Math.sin(t * 7.3) * 0.08 + Math.sin(t * 13.7) * 0.06 + Math.sin(t * 2.1) * 0.04;
    flare = Math.max(0, flare - dt * 0.6);
    fireLight.intensity = (refs.fireBase ?? 26) * flick * (1 + flare * 1.4);
    refs.fire.forEach((f, i) => { f.scale.y = f.userData.base * (0.85 + Math.sin(t * (8 + i * 2.3) + i) * 0.15) * (1 + flare * 0.8); });
    const em = refs.embers;
    for (let i = 0; i < em.speeds.length; i++) {
      em.positions[i * 3 + 1] += em.speeds[i] * dt * (1 + flare * 3);
      em.positions[i * 3] += Math.sin(t * 2 + i) * dt * 0.08;
      if (em.positions[i * 3 + 1] > 2.1) {
        em.positions[i * 3] = rand(-0.5, 0.5);
        em.positions[i * 3 + 1] = 0.3;
      }
    }
    em.geo.attributes.position.needsUpdate = true;
    if (focus) {
      focus.headPosition(tmp);
      goal.target.set(tmp.x, Math.max(0.6, tmp.y - 0.3), tmp.z);
    }
    const k = 1 - Math.exp(-dt * 4);
    view.yaw = lerp(view.yaw, goal.yaw, k);
    view.pitch = lerp(view.pitch, goal.pitch, k);
    view.dist = lerp(view.dist, goal.dist, k);
    view.target.lerp(goal.target, k);
    const cp = Math.cos(view.pitch);
    camera.position.set(
      view.target.x + Math.sin(view.yaw) * cp * view.dist,
      view.target.y + Math.sin(view.pitch) * view.dist,
      view.target.z + Math.cos(view.yaw) * cp * view.dist,
    );
    camera.lookAt(view.target);
    const cam = camera.position;
    refs.walls.left.visible = cam.x > -HALF_W + 0.4;
    refs.walls.right.visible = cam.x < HALF_W - 0.4;
    refs.walls.back.visible = cam.z > BACK_Z + 0.4;
    refs.walls.front.visible = cam.z < FRONT_Z - 0.4;
    camera.updateMatrixWorld();
    for (const [id, el] of labelFor) {
      const actor = readers.get(id);
      if (actor) placeLabel(el, actor);
    }
    for (const b of bubbles) {
      if (t > b.until) {
        b.el.remove();
        bubbles.delete(b);
      } else placeLabel(b.el, b.actor);
    }
  }

  const running = () => active && visible && !document.hidden;
  function kick() {
    if (running() && !frame) {
      last = 0;
      frame = requestAnimationFrame(loop);
    }
  }

  const io = new IntersectionObserver((entries) => {
    visible = entries.some((e) => e.isIntersecting);
    kick();
  });
  io.observe(container);
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  const mo = new MutationObserver(applyTheme);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  document.addEventListener('visibilitychange', kick);
  resize();
  applyTheme();
  view.dist = goal.dist = baseDist;
  view.pitch = goal.pitch;
  view.target.copy(goal.target);

  return {
    sync,
    setActive(on) {
      active = on;
      if (on) resize();
      kick();
    },
    react(id, emoji) {
      const label = labelFor.get(id);
      if (!label || label.childElementCount > 12) return;
      const el = document.createElement('i');
      el.className = 'h3-react';
      el.textContent = emoji;
      el.style.setProperty('--dx', `${Math.round(Math.random() * 40 - 20)}px`);
      el.addEventListener('animationend', () => el.remove(), { once: true });
      label.append(el);
    },
    focusMine() {
      const r = mineId && readers.get(mineId);
      if (r) setFocus(r);
    },
    reset() {
      setFocus(null);
      goal.yaw = Math.round(view.yaw / (Math.PI * 2)) * Math.PI * 2;
      goal.pitch = home.pitch;
    },
  };
}
