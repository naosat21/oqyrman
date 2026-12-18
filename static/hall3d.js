import * as THREE from '/vendor/three.module.min.js';

const HALF_W = 15;
const BACK_Z = -7;
const FRONT_Z = 19;
const ARCADE_Z = 10.75;
const GARDEN_N = 12.0;
const GARDEN_S = 17.9;
const FOUNTAIN = { x: 0, z: 15, r: 1.5 };
const BOUNDS = { x: 14.4, z0: -6.3, z1: 18.35 };
const FRONT_LANE = 3.4;
const MID_LANE = -0.45;
const REAR_LANE = -3.15;
const BACK_LANE = -4.6;
const SOUTH_LANE = 9.2;
const SIDE_LANE = 9.4;
const WING_LANE = 13.4;
const AISLE = 5.0;
const EAST_X = 29;
const WING_FRONT = ARCADE_Z;
const WING = { x0: HALF_W + 0.6, x1: EAST_X - 0.6, z0: BACK_Z + 0.7, z1: WING_FRONT - 0.6 };
const GATE = { z: FRONT_LANE, half: 1.2, h: 2.9 };
const WING_LANES = [17.0, 22.5, 27.6];
const WING_MID = -1.45;
const WING_SOUTH = 8.6;
const PARTITION = { z: 0.9, gap: [21.7, 23.3] };
const BENCHES = [{ z: -3.15, lane: BACK_LANE }, { z: 0, lane: WING_MID }];
const BENCH_X = [19.8, 25.2];
const H_LANES = [
  ...[[GARDEN_S, WING_LANE], [GARDEN_N, WING_LANE], [SOUTH_LANE, WING_LANE], [MID_LANE, SIDE_LANE], [REAR_LANE, SIDE_LANE], [BACK_LANE, WING_LANE]]
    .map(([z, span]) => ({ z, x0: -span, x1: span })),
  { z: FRONT_LANE, x0: -WING_LANE, x1: WING_LANES[2] },
  ...[BACK_LANE, WING_MID, WING_SOUTH].map((z) => ({ z, x0: WING_LANES[0], x1: WING_LANES[2] })),
];
const V_LANES = [
  ...[-WING_LANE, -SIDE_LANE, -AISLE, AISLE, SIDE_LANE, WING_LANE].map((x) => ({ x, z0: BACK_LANE, z1: GARDEN_S })),
  { x: WING_LANES[1], z0: BACK_LANE, z1: WING_SOUTH },
  ...[WING_LANES[0], WING_LANES[2]].flatMap((x) => [{ x, z0: BACK_LANE, z1: WING_MID }, { x, z0: FRONT_LANE, z1: WING_SOUTH }]),
];
const wingLane = (x) => WING_LANES.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
const DOOR = { x: -HALF_W, z: FRONT_LANE };
const OUTSIDE = [-HALF_W - 0.9, FRONT_LANE];
const INSIDE = [-HALF_W + 0.8, FRONT_LANE];
const DESK = { x: -8.2, z: 5.7 };
const STAND_Y = 0.29;
const SIT_Y = 0.54;
const READER_SPEED = 1.6;
const TABLES = [{ z: 1.0, lane: MID_LANE }, { z: -1.75, lane: REAR_LANE }];
const BOOK_COLORS = ['#8c2f39', '#2f5d62', '#d4a373', '#3d405b', '#6b705c', '#b56576', '#e0a458', '#355070', '#a44a3f', '#588157', '#c9b79c', '#264653'];
const THEMES = {
  dark: {
    bg: 0x0b0d11, outside: 0x0d0f13, wall: 0x31443d, wainscot: 0x4a2f1d, sky: 0x9c8a78, ground: 0x2e2016, hemi: 0.95,
    sun: 0xffc890, sunI: 0.7, fire: 34, lamp: 11, glass: 0x1a2c52, glassI: 0.8, floor: 0xd8c6b2,
    env: 0.45, beam: 0.05, pool: 0.38, exposure: 1.15, fog: [14, 46],
    modern: { wall: 0x59616b, wainscot: 0x2f3338, floor: 0xa9a59e },
  },
  light: {
    bg: 0xcfc4b1, outside: 0xbfb29b, wall: 0xa7b59e, wainscot: 0x7c5434, sky: 0xfbf8f0, ground: 0x8f7a66, hemi: 1.25,
    sun: 0xfff1d6, sunI: 2.6, fire: 8, lamp: 1.2, glass: 0x9cc8e6, glassI: 0.55, floor: 0xffffff,
    env: 0.7, beam: 0.2, pool: 0.12, exposure: 1.0, fog: [18, 60],
    modern: { wall: 0xe9e7e2, wainscot: 0xcfcbc4, floor: 0xffffff },
  },
};
const ARCADE_CASES = [[0, 2.6], [2.65, 2.5], [7.4, 2.4], [11.4, 2.4]];
const ARCADE_COLUMNS = [1.35, 3.95, 6.15, 8.65, 10.15, 12.65];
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
  { p: [-7.4, SOUTH_LANE + 0.9], via: [-7.4, SOUTH_LANE], face: 0, act: 'shelf' },
  { p: [7.4, SOUTH_LANE + 0.9], via: [7.4, SOUTH_LANE], face: 0, act: 'shelf' },
  { p: [-12.6, 16.4], via: [-WING_LANE, 16.4], face: Math.PI / 2, act: 'shelf' },
  { p: [10.4, GARDEN_S + 0.42], via: [10.4, GARDEN_S], face: 0, act: 'shelf' },
  { p: [-2.6, 11.42], via: [-2.6, GARDEN_N], face: Math.PI, act: 'shelf' },
  { p: [-6.4, BACK_LANE], face: Math.PI, act: 'shelf' },
  { p: [6.4, BACK_LANE], face: Math.PI, act: 'shelf' },
  { p: [WING_LANE, -2.5], face: Math.PI / 2, act: 'shelf' },
  { p: [WING_LANE, 6.2], face: Math.PI / 2, act: 'shelf' },
  { p: [-2.4, BACK_LANE], face: Math.PI, act: 'shelf' },
  { p: [2.4, BACK_LANE], face: Math.PI, act: 'shelf' },
  { p: [21.0, 9.7], via: [21.0, WING_SOUTH], face: 0, act: 'shelf' },
  { p: [16.2, 6.6], via: [WING_LANES[0], 6.6], face: -Math.PI / 2, act: 'shelf' },
  { p: [27.4, -5.6], via: [27.4, BACK_LANE], face: Math.PI, act: 'shelf' },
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
  { p: [3.2, GARDEN_N], face: Math.PI, act: 'sit' },
  { p: [-6.2, GARDEN_S], face: 0, act: 'sit' },
];
const GARDEN_CAT_SPOTS = [
  { p: [-8.4, 18.15], via: [-8.4, GARDEN_S], face: 0, act: 'sleep' },
  { p: [AISLE, 15.0], face: -Math.PI / 2, act: 'sit' },
  { p: [-AISLE, 13.6], face: Math.PI / 2, act: 'sit' },
  { p: [8.6, GARDEN_N], face: 0, act: 'sit' },
  { p: [-1.2, GARDEN_S], face: Math.PI, act: 'sit' },
  { p: [12.2, 15.0], via: [WING_LANE, 15.0], face: -Math.PI / 2, act: 'sleep' },
  { p: [-4.2, FRONT_LANE], face: 0, act: 'sit' },
  { p: [7.2, 5.2], via: [7.2, FRONT_LANE], face: 0, act: 'sleep' },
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
  { p: [-2.6, SOUTH_LANE + 0.9], via: [-2.6, SOUTH_LANE], face: 0, act: 'shelf' },
  { p: [2.6, SOUTH_LANE + 0.9], via: [2.6, SOUTH_LANE], face: 0, act: 'shelf' },
  { p: [11.8, SOUTH_LANE + 0.9], via: [11.8, SOUTH_LANE], face: 0, act: 'shelf' },
  { p: [-4.0, GARDEN_S + 0.42], via: [-4.0, GARDEN_S], face: 0, act: 'shelf' },
  { p: [6.6, GARDEN_S + 0.42], via: [6.6, GARDEN_S], face: 0, act: 'shelf' },
  { p: [10.2, 14.2], via: [SIDE_LANE, 14.2], face: Math.PI / 2, act: 'shelf' },
  { p: [-10.2, 15.8], via: [-SIDE_LANE, 15.8], face: -Math.PI / 2, act: 'shelf' },
  { p: [12.6, 15.6], via: [WING_LANE, 15.6], face: -Math.PI / 2, act: 'shelf' },
  { p: [22.5, -5.7], via: [22.5, BACK_LANE], face: Math.PI, act: 'look' },
  { p: [19.4, 9.7], via: [19.4, WING_SOUTH], face: 0, act: 'shelf' },
  { p: [25.6, 9.7], via: [25.6, WING_SOUTH], face: 0, act: 'shelf' },
  { p: [16.2, -2.4], via: [WING_LANES[0], -2.4], face: -Math.PI / 2, act: 'shelf' },
  { p: [WING_LANES[2], 5.0], face: Math.PI / 2, act: 'look' },
  { p: [19.8, BACK_LANE], face: 0, act: 'sit', seat: [19.8, BENCHES[0].z - 0.74] },
  { p: [25.2, WING_MID], face: 0, act: 'sit', seat: [25.2, BENCHES[1].z - 0.74] },
  { p: [-12.6, 14.0], via: [-WING_LANE, 14.0], face: Math.PI / 2, act: 'shelf' },
  { p: [1.0, GARDEN_N], face: 0, act: 'coin' },
  { p: [-1.0, GARDEN_S], face: Math.PI, act: 'coin' },
  sitSpot(-2.9, 15, Math.PI / 2, [-2.28, GARDEN_N]),
  sitSpot(2.9, 15, -Math.PI / 2, [2.28, GARDEN_S]),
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
const VISITORS = ['owl', 'fox', 'leaf', 'cat', 'leopard', 'flame'];
const POUF_Y = 0.45;
const spotSeat = (kind, x, z, reach = 0) => {
  const spot = VISITOR_SPOTS.findIndex((v) => v.seat && v.seat[0] === x && v.seat[1] === z);
  const v = VISITOR_SPOTS[spot];
  const stand = reach ? [x + Math.sin(v.face) * reach, z + Math.cos(v.face) * reach] : v.p;
  return { kind, x, z, yaw: v.face, stand, via: v.via || v.p, spot };
};
const SEATS = [
  ...TABLES.flatMap((t) => [-0.6, 0.6, -1.8, 1.8, -3, 3].map((x) => ({
    kind: 'table', x, z: t.z - 0.74, yaw: 0, stand: [x, t.lane], via: [x, t.lane], exit: x < 0 ? -AISLE : AISLE,
  }))),
  spotSeat('sofa', -0.6, 4.95), spotSeat('sofa', 0.6, 4.95), spotSeat('sofa', -0.6, 7.65), spotSeat('sofa', 0.6, 7.65),
  ...[-1, 1].map((k) => ({ kind: 'pouf', x: k * 2.25, z: 6.3, yaw: -k * Math.PI / 2, stand: [k * 2.95, 6.3], via: [k * AISLE, 6.3], sitY: POUF_Y })),
  spotSeat('sofa', -11.35, -1.6), spotSeat('sofa', -11.35, 1.4), spotSeat('sofa', 11.35, -1.6), spotSeat('sofa', 11.35, 1.4),
  ...[-1, 1].map((k) => ({ kind: 'pouf', x: k * 10.3, z: -0.1, yaw: k * Math.PI / 2, stand: [k * SIDE_LANE, -0.1], via: [k * SIDE_LANE, -0.1], sitY: POUF_Y })),
  ...[-6.8, -3.6, 3.6, 6.8].map((x) => ({ kind: 'armchair', x, z: 8.35, yaw: 0, stand: [x, SOUTH_LANE], via: [x, SOUTH_LANE] })),
  spotSeat('garden', -2.9, 15, 0.8), spotSeat('garden', 2.9, 15, 0.8),
  ...BENCHES.flatMap((b) => [18.6, 19.8, 21.0, 24.0, 25.2, 26.4].map((x) => ({
    kind: 'desk', x, z: b.z - 0.74, yaw: 0, stand: [x, b.lane], via: [x, b.lane], exit: wingLane(x), wing: true,
  }))),
  ...[[19.0, 1], [21.0, -1], [24.0, 1], [26.0, -1]].map(([x, k]) => ({
    kind: 'pouf', x, z: 6.0, yaw: k * Math.PI / 2, stand: [x - k * 0.7, 6.0], via: [wingLane(x - k * 0.7), 6.0], sitY: POUF_Y, wing: true,
  })),
  ...[18.6, 26.4].map((x) => ({ kind: 'armchair', x, z: 1.75, yaw: 0, stand: [x, 2.6], via: [x, FRONT_LANE], wing: true })),
];
for (const seat of SEATS) {
  if (seat.spot !== undefined) continue;
  const i = VISITOR_SPOTS.findIndex((v) => v.seat && Math.abs(v.seat[0] - seat.x) < 0.01 && Math.abs(v.seat[1] - seat.z) < 0.01);
  if (i >= 0) seat.spot = i;
}
export const SEAT_KINDS = SEATS.map((seat) => seat.kind);
const samePoint = (a, b) => Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01;
const approachSeat = (seat, from) => [...lanePath(from, seat.via), ...(samePoint(seat.via, seat.stand) ? [] : [seat.stand])];
const departSeat = (seat, to) => [...(samePoint(seat.via, seat.stand) ? [] : [seat.via]), ...lanePath(seat.via, to)];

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

const CATS = [
  { fur: 0xe0913f, light: 0xfbeedd, stripe: 0xb3601f, eye: 0x86c24a, collar: 0x3d5a80 },
  { fur: 0x2b2a31, light: 0xf4f1ea, eye: 0xf0c43c, collar: 0xc0392b, nose: 0x3a2f33 },
];

function buildCat(look) {
  const fur = toon(look.fur);
  const light = toon(look.light);
  const pink = toon(look.nose || 0xf09aa4);
  const inner = toon(0xf2a7ae);
  const stripe = look.stripe ? toon(look.stripe) : null;
  const dark = new THREE.MeshBasicMaterial({ color: 0x15100d });
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const iris = new THREE.MeshBasicMaterial({ color: look.eye });
  const whisker = new THREE.MeshBasicMaterial({ color: 0xf6f1e8 });
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.225;
  root.add(body);
  const c = { kind: 'pet', root, body, ears: [], legs: [], tail: [] };
  outlined(body, GEO.sphere, fur, [0, 0, -0.03], [0.125, 0.118, 0.23], 0.022);
  outlined(body, GEO.sphere, fur, [0, 0.012, 0.11], [0.12, 0.122, 0.125], 0.022);
  add(body, GEO.sphere, light, [0, -0.02, 0.165], [0.08, 0.095, 0.075]);
  add(body, GEO.sphere, light, [0, -0.062, 0], [0.085, 0.055, 0.16]);
  for (const sx of [-1, 1]) outlined(body, GEO.sphere, fur, [sx * 0.068, -0.01, -0.15], [0.068, 0.098, 0.1], 0.02);
  if (stripe) {
    for (const z of [-0.18, -0.1, -0.02, 0.06]) {
      const y = 0.118 * Math.sqrt(Math.max(0, 1 - ((z + 0.03) / 0.23) ** 2)) - 0.004;
      add(body, GEO.sphere, stripe, [0, y, z], [0.1, 0.016, 0.022]);
    }
  }
  const neck = new THREE.Group();
  neck.position.set(0, 0.07, 0.19);
  body.add(neck);
  const head = new THREE.Group();
  head.position.set(0, 0.075, 0.05);
  neck.add(head);
  outlined(head, GEO.sphere, fur, [0, 0, 0], [0.112, 0.098, 0.102], 0.02);
  for (const sx of [-1, 1]) {
    add(head, GEO.sphere, fur, [sx * 0.064, -0.034, 0.025], [0.058, 0.048, 0.058]);
    add(head, GEO.sphere, light, [sx * 0.024, -0.042, 0.086], [0.032, 0.026, 0.028]);
    add(head, GEO.smile, dark, [sx * 0.012, -0.054, 0.108], 0.42, [0, 0, Math.PI]);
    ear(c, head, [sx * 0.064, 0.072, -0.012], -sx * 0.32, [0.046, 0.088, 0.032], fur, inner);
    for (let k = -1; k <= 1; k++) add(head, GEO.box, whisker, [sx * 0.088, -0.04 + k * 0.009, 0.08], [0.095, 0.0028, 0.0028], [0, -sx * 0.3, sx * k * 0.18]);
  }
  add(head, GEO.sphere, light, [0, -0.064, 0.07], [0.03, 0.018, 0.026]);
  add(head, GEO.sphere, pink, [0, -0.022, 0.104], [0.017, 0.011, 0.01]);
  if (stripe) for (const x of [-0.03, 0, 0.03]) add(head, GEO.sphere, stripe, [x, 0.07, 0.068], [0.01, 0.028, 0.012], [-0.65, 0, x * -4]);
  const eyes = new THREE.Group();
  eyes.position.set(0, 0.012, 0.082);
  head.add(eyes);
  for (const sx of [-1, 1]) {
    add(eyes, GEO.sphere, iris, [sx * 0.045, 0, 0], [0.026, 0.03, 0.014]);
    add(eyes, GEO.sphere, dark, [sx * 0.045, 0, 0.009], [0.007, 0.024, 0.008]);
    add(eyes, GEO.low, white, [sx * 0.045 + 0.009, 0.011, 0.015], 0.007);
  }
  add(neck, new THREE.TorusGeometry(0.068, 0.012, 6, 24), toon(look.collar), [0, -0.012, 0.005], 1, [Math.PI / 2 + 0.35, 0, 0]);
  add(neck, GEO.low, toon(0xe8b84a, { emissive: 0x6a4a10, emissiveIntensity: 0.3 }), [0, -0.066, 0.05], 0.019);
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const g = new THREE.Group();
    g.position.set(sx * 0.064, -0.045, sz > 0 ? 0.13 : -0.15);
    body.add(g);
    add(g, GEO.catLeg, fur, [0, -0.07, 0], sz < 0 ? [1.15, 1, 1.15] : 1);
    add(g, GEO.sphere, look.stripe ? fur : light, [0, -0.152, 0.012], [0.034, 0.024, 0.044]);
    c.legs.push(g);
  }
  let parent = body;
  for (let i = 0; i < 7; i++) {
    const g = new THREE.Group();
    if (i === 0) g.position.set(0, 0.04, -0.25);
    else g.position.z = -0.052;
    parent.add(g);
    const r = 0.029 - i * 0.0017;
    const tip = i === 6 && (stripe || look.light);
    add(g, GEO.sphere, tip ? (stripe || light) : (stripe && i % 2 ? stripe : fur), [0, 0, -0.028], [r, r, 0.036]);
    c.tail.push(g);
    parent = g;
  }
  Object.assign(c, { neck, head, eyes });
  blob(root, 0.45, 0.62);
  return c;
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

  move(dt) {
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
        if (this.crowd) this.avoid(dx / dist, dz / dist, dt);
        this.yaw = turn(this.yaw, Math.atan2(dx, dz), Math.min(1, dt * 10));
        moving = true;
      }
    }
    return moving;
  }

  avoid(fx, fz, dt) {
    const pos = this.root.position;
    for (const other of this.crowd()) {
      if (other === this || !other.root.visible) continue;
      const ox = pos.x - other.root.position.x, oz = pos.z - other.root.position.z;
      const d = Math.hypot(ox, oz);
      if (d > 0.62 || d < 1e-4 || ox * -fx + oz * -fz < -0.1 * d) continue;
      const side = fx * oz - fz * ox >= 0 ? 1 : -1;
      const push = (0.62 - d) * dt * 2.4;
      pos.x += -fz * side * push;
      pos.z += fx * side * push;
    }
  }

  update(dt, t) {
    const moving = this.move(dt);
    this.st.walk = approach(this.st.walk, moving ? 1 : 0, dt * 5);
    if (moving) this.st.phase += dt * (this.gait || this.speed) * 6.5;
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
    c.hips.position.y = lerp(STAND_Y, this.sitY ?? SIT_Y, st.sit) + Math.abs(Math.sin(st.phase)) * 0.035 * st.walk + breathe;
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
    if (this.attend) {
      const p = this.root.position;
      this.lookTarget = clamp(turn(0, Math.atan2(this.attend.x - p.x, this.attend.z - p.z) - this.yaw, 1), -1.1, 1.1);
      this.glanceTarget = 1;
    }
    c.hips.rotation.x = 0.07 * st.walk * (this.run ? 1.8 : 1);
    const awake = 1 - st.sleep;
    this.look = approach(this.look, this.lookTarget * awake * (1 - st.walk * (this.attend ? 0.2 : 0.6)), dt * (this.attend ? 3 : 1.4));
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

const onH = (p, l) => Math.abs(p[1] - l.z) < 0.01 && p[0] >= l.x0 - 0.01 && p[0] <= l.x1 + 0.01;
const onV = (p, v) => Math.abs(p[0] - v.x) < 0.01 && p[1] >= v.z0 - 0.01 && p[1] <= v.z1 + 0.01;

function lanePath(from, to) {
  const key = (p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
  const nodes = new Map();
  for (const l of H_LANES) {
    for (const v of V_LANES) if (onH([v.x, l.z], l) && onV([v.x, l.z], v)) nodes.set(key([v.x, l.z]), [v.x, l.z]);
  }
  nodes.set(key(from), from);
  nodes.set(key(to), to);
  const list = [...nodes.values()];
  const linked = (a, b) => H_LANES.some((l) => onH(a, l) && onH(b, l)) || V_LANES.some((v) => onV(a, v) && onV(b, v));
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
    const current = this.at || this.spots[this.spot];
    const target = typeof next === 'number' ? this.spots[next] : next;
    if (typeof next === 'number') this.spot = next;
    this.at = target;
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
  go() {
    const visit = this.visits > 0 && Math.random() < 0.3 && this.pickVisit?.();
    if (!visit) return super.go();
    this.visits -= 1;
    this.moveTo(visit);
  }

  arrive(spot) {
    if (spot.act === 'care') {
      this.onCare?.();
      this.wait = rand(2, 4);
      return;
    }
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
    this.stays = Math.floor(rand(3, 8));
    this.away = 0;
  }

  go() {
    if (this.away) return;
    if (this.seatedAt) {
      const s = this.seatedAt;
      this.seatedAt = null;
      this.reading = false;
      this.tweenTo({ x: s.p[0], z: s.p[1], sit: 0 }, 0.9, () => this.go());
      return;
    }
    if (--this.stays <= 0) return this.exit();
    const free = this.spots.map((_, i) => i).filter((i) => i !== this.spot && !this.taken.has(i) && !this.reserved?.has(i));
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
    } else if (spot.act === 'coin') {
      let time = 0;
      this.act = (dt) => {
        time += dt;
        this.st.reach = Math.min(1, time / 1.1);
        if (time >= 1.1) {
          this.st.reach = 0;
          this.act = null;
          this.onCoin?.();
          this.wait = rand(3, 6);
        }
      };
    } else {
      super.arrive(spot);
    }
  }

  exit() {
    const from = this.at || this.spots[this.spot];
    this.taken.delete(this.spot);
    this.leaveSpot();
    this.walkTo([...(from.via ? [from.via] : []), ...lanePath(from.via || from.p, INSIDE), OUTSIDE], () => {
      this.root.visible = false;
      this.away = rand(18, 55);
    });
  }

  comeBack() {
    const free = this.spots.map((_, i) => i).filter((i) => this.spots[i].act !== 'sit' && !this.taken.has(i) && !this.reserved?.has(i));
    if (!free.length) {
      this.away = rand(5, 12);
      return;
    }
    const next = pick(free);
    this.taken.add(next);
    this.stays = Math.floor(rand(3, 8));
    this.place(OUTSIDE[0], OUTSIDE[1], Math.PI / 2);
    this.root.visible = true;
    this.spot = next;
    const target = this.spots[next];
    this.at = target;
    this.walkTo([INSIDE, ...lanePath(INSIDE, target.via || target.p), ...(target.via ? [target.p] : [])],
      () => this.tweenTo({ yaw: target.face }, 0.5, () => this.arrive(target)));
  }

  update(dt, t) {
    if (this.away) {
      this.away = Math.max(0, this.away - dt);
      if (this.away) return;
      this.comeBack();
    }
    this.st.read = approach(this.st.read, this.reading ? 1 : 0, dt * 1.5);
    super.update(dt, t);
  }
}

class Pet extends Wanderer {
  constructor(spots, look, start = 0) {
    super(buildCat(look), 0.9, spots, start);
    this.rest = 1;
    this.sleeping = 1;
    this.groom = 0;
    this.groomAt = rand(6, 14);
    this.stretch = 0;
    this.purr = 0;
    this.following = null;
  }

  get idle() {
    return !this.following && !this.path.length && !this.tween;
  }

  poke() {
    super.poke();
    this.purr = 1;
  }

  go() {
    if (this.sleeping > 0.5) {
      this.sleepTarget = 0;
      this.restTarget = 1;
      this.stretch = 1;
      this.wait = 1.7;
      return;
    }
    super.go();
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

  follow(leader, t) {
    if (this.following === leader) {
      this.until = t + 25;
      return true;
    }
    if (!this.idle) return false;
    this.following = leader;
    this.until = t + 25;
    this.queue = [];
    this.trail = [[this.root.position.x, this.root.position.z]];
    leader.followers.add(this);
    this.leaveSpot();
    return true;
  }

  unfollow() {
    const leader = this.following;
    if (!leader) return;
    leader.followers.delete(this);
    this.following = null;
    this.attend = null;
    this.speed = 0.9;
    const back = this.trail.reverse();
    this.trail = this.queue = null;
    const spot = this.spots[this.spot];
    this.walkTo(back, () => this.tweenTo({ yaw: spot.face }, 0.5, () => this.arrive(spot)));
  }

  update(dt, t) {
    const leader = this.following;
    if (!leader) return super.update(dt, t);
    if (t > this.until || !leader.root.parent) {
      this.unfollow();
      return super.update(dt, t);
    }
    const p = this.root.position, lp = leader.root.position;
    const far = Math.hypot(lp.x - p.x, lp.z - p.z);
    if (!this.path.length && this.queue.length && far > 1.0) {
      const next = this.queue.shift();
      this.trail.push(next);
      this.walkTo([next]);
    }
    this.speed = far > 2.6 ? 2.8 : 1.7;
    this.restTarget = far < 1.2 && !this.path.length ? 1 : 0;
    this.attend = lp;
    Walker.prototype.update.call(this, dt, t);
  }

  pose(dt, t) {
    const c = this.c, st = this.st;
    this.rest = approach(this.rest, this.restTarget ?? 1, dt * 2.5);
    this.sleeping = approach(this.sleeping, this.sleepTarget ?? 1, dt * 1.2);
    const sl = this.sleeping, sit = this.rest * (1 - sl) * (1 - st.walk), walk = st.walk;
    this.groomAt -= dt;
    if (sit > 0.9 && !this.attend && this.groomAt <= 0) {
      this.groom = 1;
      this.groomAt = rand(9, 18);
    }
    this.groom = Math.max(0, this.groom - dt * 0.33);
    this.stretch = Math.max(0, this.stretch - dt * 0.62);
    this.purr = Math.max(0, this.purr - dt * 0.4);
    const gr = Math.sin(this.groom * Math.PI) * sit;
    const str = Math.sin(this.stretch * Math.PI);
    const sw = Math.sin(st.phase * 1.4) * 0.62 * walk;
    const tilt = -0.42 * sit + 0.32 * str;
    c.body.rotation.x = tilt;
    c.body.position.y = 0.225 - 0.105 * sl + 0.018 * sit - 0.05 * str + Math.abs(Math.sin(st.phase * 1.4)) * 0.018 * walk;
    c.body.position.x = Math.sin(t * 70) * 0.0018 * this.purr;
    const fold = Math.max(sl, 0);
    c.legs.forEach((g, i) => {
      const front = i < 2;
      const step = (i === 0 || i === 3 ? sw : -sw);
      let rx = step;
      if (front) rx += -tilt - 0.9 * str - (i === 0 ? gr * 1.5 : 0) - 1.2 * fold;
      else rx += -1.25 * sit - 1.3 * fold - tilt * 0.3;
      g.rotation.x = rx;
      g.scale.y = lerp(1, front ? 0.5 : 0.62, Math.max(fold, front ? 0 : sit * 0.4));
    });
    const awake = 1 - sl;
    if (this.attend) {
      const p = this.root.position;
      this.lookTarget = clamp(turn(0, Math.atan2(this.attend.x - p.x, this.attend.z - p.z) - this.yaw, 1), -1.2, 1.2);
    } else {
      this.lookAt -= dt;
      if (this.lookAt <= 0) {
        this.lookAt = rand(2, 6);
        this.lookTarget = Math.random() < 0.4 ? 0 : rand(-0.7, 0.7);
      }
    }
    this.look = approach(this.look, this.lookTarget * awake * (1 - gr), dt * 2.4);
    c.neck.rotation.x = 0.55 * sl - tilt * 0.6 + 0.7 * gr - 0.35 * str + Math.sin(st.phase * 2.8) * 0.05 * walk;
    c.neck.rotation.y = this.look * 0.6 + gr * 0.35;
    c.head.rotation.y = this.look * 0.5;
    c.head.rotation.z = Math.sin(t * 0.6 + this.seed) * 0.08 * awake * (1 - walk) + gr * 0.3 + this.purr * Math.sin(t * 3) * 0.12;
    this.twitchAt -= dt;
    if (this.twitchAt <= 0) {
      this.twitchAt = rand(2, 6);
      this.twitch = 1;
      this.twitchEar = Math.floor(Math.random() * c.ears.length);
    }
    this.twitch = Math.max(0, this.twitch - dt * 3.5);
    c.ears.forEach((e, i) => { e.rotation.x = (i === this.twitchEar ? Math.sin(this.twitch * Math.PI * 3) * 0.45 * this.twitch : 0) - 0.25 * sl; });
    const seg = c.tail.length;
    c.tail.forEach((g, i) => {
      const k = i / (seg - 1);
      const lift = walk * (i === 0 ? -0.75 : 0.05 + k * 0.22) + sit * (i === 0 ? 0.95 : 0.04) + sl * (i === 0 ? 1.2 : 0);
      const curl = sl * 0.42 + sit * 0.3 * k;
      const wave = Math.sin(t * (sl > 0.5 ? 0.9 : 2.3) - i * 0.6 + this.seed) * (sl > 0.5 ? 0.04 : 0.14) * (0.4 + k);
      g.rotation.set(lift, curl + wave, 0);
    });
    c.body.scale.y = 1 + Math.sin(t * 1.8) * 0.025 * sl;
    this.blinkAt -= dt;
    if (this.blinkAt < -0.12) this.blinkAt = rand(2, 6);
    const happy = this.purr > 0.2 || gr > 0.3;
    c.eyes.scale.y = sl > 0.5 || this.blinkAt < 0 ? 0.12 : happy ? 0.35 : 1;
  }

  headPosition(out) {
    return this.c.head.getWorldPosition(out);
  }
}

class Avatar extends Walker {
  constructor(kind, name, solids) {
    super(buildCharacter(kind, BOOK_COLORS[hash(name) % BOOK_COLORS.length], hash(name)), 2.3);
    this.solids = solids;
    this.input = { x: 0, z: 0 };
    this.dest = null;
    this.route = [];
    this.run = false;
    this.followers = new Set();
  }

  go(points) {
    const [first, ...rest] = points.map(([x, z]) => new THREE.Vector3(x, 0, z));
    this.dest = first || null;
    this.route = rest;
  }

  move(dt) {
    const pos = this.root.position;
    let vx = this.input.x, vz = this.input.z;
    if (vx || vz) {
      this.dest = null;
      this.route = [];
    } else if (this.dest) {
      const dx = this.dest.x - pos.x, dz = this.dest.z - pos.z, d = Math.hypot(dx, dz);
      if (d < 0.1) this.dest = this.route.shift() || null;
      else {
        vx = dx / d;
        vz = dz / d;
      }
    }
    const mag = Math.min(1, Math.hypot(vx, vz));
    if (mag < 0.08) return false;
    const nx = vx / Math.hypot(vx, vz), nz = vz / Math.hypot(vx, vz);
    this.gait = this.speed * (this.run ? 1.75 : 1) * mag;
    const step = this.gait * dt;
    const ox = pos.x, oz = pos.z;
    if (!blocked(this.solids, ox + nx * step, oz, 0.26)) pos.x += nx * step;
    if (!blocked(this.solids, pos.x, oz + nz * step, 0.26)) pos.z += nz * step;
    this.yaw = turn(this.yaw, Math.atan2(nx, nz), Math.min(1, dt * 12));
    if (Math.hypot(pos.x - ox, pos.z - oz) < step * 0.2) {
      this.dest = null;
      this.route = [];
      return false;
    }
    const last = this.crumb;
    if (!last || Math.hypot(pos.x - last[0], pos.z - last[1]) > 0.3) {
      this.crumb = [pos.x, pos.z];
      for (const f of this.followers) f.queue.push(this.crumb);
    }
    return true;
  }
}

class Remote extends Walker {
  constructor(info) {
    super(buildCharacter(info.character, BOOK_COLORS[hash(info.name || '') % BOOK_COLORS.length], hash(info.name || info.id)), 2.3);
    this.id = info.id;
    this.reader = info.reader || null;
    this.place(info.x, info.z, info.yaw);
    this.goal = { x: info.x, z: info.z, yaw: info.yaw };
  }

  target(info) {
    this.reader = info.reader || null;
    this.goal = { x: info.x, z: info.z, yaw: info.yaw };
    const p = this.root.position;
    if (Math.hypot(info.x - p.x, info.z - p.z) > 5) this.place(info.x, info.z, info.yaw);
  }

  move(dt) {
    const pos = this.root.position, g = this.goal;
    const dx = g.x - pos.x, dz = g.z - pos.z, d = Math.hypot(dx, dz);
    if (d < 0.03) {
      this.yaw = turn(this.yaw, g.yaw, Math.min(1, dt * 6));
      return false;
    }
    this.gait = clamp(d * 5, 1.2, 4.5);
    const step = Math.min(d, this.gait * dt);
    pos.x += (dx / d) * step;
    pos.z += (dz / d) * step;
    this.yaw = turn(this.yaw, d > 0.15 ? Math.atan2(dx, dz) : g.yaw, Math.min(1, dt * 10));
    return d > 0.06;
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
    this.strolling = !!info.strolling;
  }

  get seat() {
    return SEATS[this.seatIndex] || SEATS[0];
  }

  seatNow() {
    const s = this.seat;
    this.place(s.x, s.z, s.yaw);
    this.sitY = s.sitY;
    this.st.sit = 1;
    this.st.read = 1;
    this.seated = true;
  }

  sitDown() {
    const s = this.seat;
    this.sitY = s.sitY;
    this.tweenTo({ yaw: s.yaw }, 0.35, () => {
      this.tweenTo({ x: s.x, z: s.z, sit: 1 }, 0.85, () => { this.seated = true; });
    });
  }

  enter() {
    this.place(OUTSIDE[0], OUTSIDE[1], Math.PI / 2);
    this.walkTo([INSIDE, ...approachSeat(this.seat, INSIDE)], () => this.sitDown());
  }

  standUp(then) {
    const s = this.seat;
    const p = this.root.position;
    this.seated = false;
    if (this.st.sit > 0.05 || Math.hypot(p.x - s.stand[0], p.z - s.stand[1]) > 0.05) this.tweenTo({ x: s.stand[0], z: s.stand[1], sit: 0 }, 0.8, then);
    else then();
  }

  moveSeat(index) {
    if (this.leaving || index === this.seatIndex || !SEATS[index]) return;
    const from = this.seat;
    const arrived = this.seated;
    this.standUp(() => {
      this.seatIndex = index;
      const route = arrived ? [...departSeat(from, this.seat.via), ...approachSeat(this.seat, this.seat.via)] : [INSIDE, ...approachSeat(this.seat, INSIDE)];
      this.walkTo(route, () => this.sitDown());
    });
    if (!arrived) this.seatIndex = index;
  }

  leave(done) {
    if (this.leaving) return;
    this.leaving = true;
    const s = this.seat;
    this.standUp(() => this.walkTo([...departSeat(s, INSIDE), OUTSIDE], done));
  }

  update(dt, t) {
    const reading = this.seated && !this.leaving;
    this.st.read = approach(this.st.read, reading ? 1 : 0, dt * (reading ? 1.2 : 3));
    this.st.sleep = approach(this.st.sleep, reading && !this.online ? 1 : 0, dt * 0.8);
    super.update(dt, t);
    this.root.visible = !this.strolling && this.root.position.x > DOOR.x - 0.05;
  }
}

function buildRoom(scene, refs) {
  const room = new THREE.Group();
  const walls = Object.fromEntries(['back', 'front', 'left', 'right', 'wingBack', 'wingFront', 'wingEast', 'wingWest'].map((k) => [k, new THREE.Group()]));
  scene.add(room);
  room.add(...Object.values(walls));
  refs.walls = walls;
  refs.live = [];
  refs.sway = [];
  refs.lamps = [];
  refs.pools = [];
  refs.trees = [];
  refs.solid = baseSolids();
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
  }, [8, Math.round((5 * D) / 18)]);
  const look = refs.look = { swaps: [], only: { classic: [], modern: [] } };
  const swap = (material, modern) => restyle(look, material, modern);
  const show = (style, obj) => only(look, style, obj);
  const kit = modernKit();
  refs.floor = swap(mat(0xffffff, { map: floorTex, roughness: 0.38, envMapIntensity: 1.2 }), { map: concreteTexture([HALF_W / 2, D / 4]), roughness: 0.3 });
  refs.floors = [refs.floor];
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
  add(room, GEO.plane, swap(mat(0xffffff, { map: rugTex }), { map: stripeRugTexture() }), [0, 0.006, -0.4], [13.5, 6.2, 1], [-Math.PI / 2, 0, 0]);
  add(room, new THREE.CircleGeometry(1, 40), swap(mat(0x2f4f4a), { color: 0x9aa3a6 }), [0, 0.007, -4.9], [2.4, 1.1, 1], [-Math.PI / 2, 0, 0]);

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
  const wood = swap(mat(0x8a5634, { map: woodTex, roughness: 0.5 }), { color: 0xe9e3d9, roughness: 0.6 });
  const darkWood = swap(mat(0x5a3520, { map: woodTex, roughness: 0.55 }), { color: 0x2f3338, map: null, metalness: 0.55, roughness: 0.4 });
  const walnut = swap(mat(0x6e4127, { map: woodTex, roughness: 0.32, envMapIntensity: 1.3 }), { color: 0xdcc39f, roughness: 0.4 });
  const brass = swap(mat(0xd4a94f, { metalness: 0.95, roughness: 0.28 }), { color: 0xb9bec5, roughness: 0.32 });
  const ceiling = swap(mat(0x3b2a1f, { map: woodTex, roughness: 0.8 }), { color: 0xe6e3dd, map: null, roughness: 0.95 });
  const frame = swap(mat(0xb8893f, { metalness: 0.3, roughness: 0.5 }), { color: 0x22262b, metalness: 0.6 });
  const paintingMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
  const upholstery = {
    velvet: { cloth: swap(mat(0x8a3a2e, { roughness: 0.7 }), { color: 0x6c757d, roughness: 0.85 }), cushion: swap(mat(0x9c4636, { roughness: 0.75 }), { color: 0x7d8792, roughness: 0.85 }), darkWood },
    moss: { cloth: swap(mat(0x3d5c45, { roughness: 0.7 }), { color: 0x3a7d7f, roughness: 0.85 }), cushion: swap(mat(0x4a6b52, { roughness: 0.75 }), { color: 0x4a8f91, roughness: 0.85 }), darkWood },
  };
  const lampKit = {
    brass,
    shade: mat(0x1f6b45, { emissive: 0x2d8a55, emissiveIntensity: 0.35, roughness: 0.25, transparent: true, opacity: 0.92 }),
    bulb: new THREE.MeshBasicMaterial({ color: 0xfff1c8 }),
    shadeGeo: new THREE.CylinderGeometry(0.09, 0.13, 0.42, 24, 1, true, 0, Math.PI),
    pool: new THREE.MeshBasicMaterial({ map: glowTexture('rgba(255,190,110,0.8)', 'rgba(255,190,110,0)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 }),
  };
  refs.pools.push(lampKit.pool);
  const chairKit = {
    wood, darkWood,
    leather: swap(mat(0x6e2a22, { roughness: 0.48 }), { color: 0x2f6f73, roughness: 0.8 }),
    seatGeo: roundedBox(0.48, 0.07, 0.46, 0.05),
    cushionGeo: roundedBox(0.42, 0.05, 0.4, 0.04),
    backGeo: roundedBox(0.46, 0.2, 0.05, 0.02),
  };
  const lights = {
    brass, rod: mat(0x2b2118), ringGeo: new THREE.TorusGeometry(0.55, 0.035, 8, 40),
    candle: mat(0xfff3da, { emissive: 0xffd9a0, emissiveIntensity: 0.6 }), flame: new THREE.MeshBasicMaterial({ color: 0xffc860 }),
  };
  const shared = { wood, darkWood, walnut, brass, frame, ceiling, swap, show, kit, upholstery, lampKit, chairKit, lights, paintingMat };
  const marble = mat(0xe2d9c8, { roughness: 0.35 });
  const W = HALF_W * 2;
  const WH = 9;
  add(walls.back, GEO.plane, refs.wall, [0, WH / 2, BACK_Z], [W, WH, 1]);
  add(walls.front, GEO.plane, refs.wall, [0, WH / 2, FRONT_Z], [W, WH, 1], [0, Math.PI, 0]);
  add(walls.left, GEO.plane, refs.wall, [-HALF_W, WH / 2, CZ], [D, WH, 1], [0, Math.PI / 2, 0]);
  const g0 = GATE.z - GATE.half, g1 = GATE.z + GATE.half;
  add(walls.right, GEO.plane, refs.wall, [HALF_W, WH / 2, (BACK_Z + g0) / 2], [g0 - BACK_Z, WH, 1], [0, -Math.PI / 2, 0]);
  add(walls.right, GEO.plane, refs.wall, [HALF_W, WH / 2, (g1 + FRONT_Z) / 2], [FRONT_Z - g1, WH, 1], [0, -Math.PI / 2, 0]);
  add(walls.right, GEO.plane, refs.wall, [HALF_W, (WH + GATE.h) / 2, GATE.z], [g1 - g0, WH - GATE.h, 1], [0, -Math.PI / 2, 0]);
  add(room, GEO.plane, ceiling, [0, WH, CZ], [W, D, 1], [Math.PI / 2, 0, 0]);
  add(walls.back, GEO.box, refs.wainscot, [0, 0.45, BACK_Z + 0.03], [W, 0.9, 0.06]);
  add(walls.front, GEO.box, refs.wainscot, [0, 0.45, FRONT_Z - 0.03], [W, 0.9, 0.06]);
  add(walls.left, GEO.box, refs.wainscot, [-HALF_W + 0.03, 0.45, CZ], [0.06, 0.9, D]);
  add(walls.right, GEO.box, refs.wainscot, [HALF_W - 0.03, 0.45, (BACK_Z + g0) / 2], [0.06, 0.9, g0 - BACK_Z]);
  add(walls.right, GEO.box, refs.wainscot, [HALF_W - 0.03, 0.45, (g1 + FRONT_Z) / 2], [0.06, 0.9, FRONT_Z - g1]);
  add(walls.back, GEO.box, wood, [0, H - 0.1, BACK_Z + 0.1], [W, 0.2, 0.2]);
  add(walls.front, GEO.box, wood, [0, H - 0.1, FRONT_Z - 0.1], [W, 0.2, 0.2]);
  add(walls.left, GEO.box, wood, [-HALF_W + 0.1, H - 0.1, CZ], [0.2, 0.2, D]);
  add(walls.right, GEO.box, wood, [HALF_W - 0.1, H - 0.1, CZ], [0.2, 0.2, D]);

  const bookSets = Object.fromEntries([...Object.keys(walls), 'room'].map((k) => [k, []]));
  const timber = { back: darkWood, side: wood };
  const bookcase = (parent, set, x, z, yaw, width, height, y0 = 0, frame = timber) => {
    const unit = new THREE.Group();
    unit.position.set(x, y0, z);
    unit.rotation.y = yaw;
    parent.add(unit);
    const d = 0.45;
    add(unit, GEO.box, frame.back, [0, height / 2, -d / 2 + 0.02], [width, height, 0.04]);
    for (const s of [-1, 1]) add(unit, GEO.box, frame.side, [s * (width / 2 - 0.04), height / 2, 0], [0.08, height, d]);
    add(unit, GEO.box, frame.side, [0, height - 0.05, 0.03], [width + 0.14, 0.12, d + 0.08]);
    add(unit, GEO.box, frame.side, [0, 0.06, 0], [width, 0.12, d]);
    unit.updateMatrixWorld(true);
    const shelves = Math.max(3, Math.round(height / 0.52));
    for (let i = 0; i < shelves; i++) {
      const y = 0.12 + i * ((height - 0.2) / shelves);
      if (i) add(unit, GEO.box, frame.side, [0, y - 0.02, 0], [width - 0.08, 0.04, d]);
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
  for (const z of [-5.4, -2.5, 0.4, 6.2, 9.1, 12.0, 14.9, 17.8]) bookcase(walls.right, 'right', HALF_W - 0.25, z, -Math.PI / 2, 2.8, 4.9);
  for (const z of [-5.4, -2.5, 0.4, 6.0, 8.9, 12.0, 14.9, 17.8]) bookcase(walls.left, 'left', -HALF_W + 0.25, z, Math.PI / 2, 2.8, 4.9);
  buildArcade(room, refs, { wood, darkWood, marble, brass }, bookcase);
  buildGarden(room, refs, { wood, darkWood, walnut, brass, marble }, bookcase);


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

  const stone = swap(mat(0x7d7068, { roughness: 0.95 }), { color: 0x3a3d42, roughness: 0.7 });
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
  paintingMat.map = paintingTex;
  swap(paintingMat, { map: catalogTexture() });
  add(walls.back, GEO.box, frame, [0, 3.75, -6.48], [1.8, 1.15, 0.06]);
  add(walls.back, GEO.plane, paintingMat, [0, 3.75, -6.44], [1.6, 0.97, 1]);
  add(walls.back, GEO.cyl, brass, [0, 5.1, -6.48], [0.3, 0.04, 0.3], [Math.PI / 2, 0, 0]);

  const door = new THREE.Group();
  door.position.set(DOOR.x + 0.04, 0, DOOR.z - 0.6);
  walls.left.add(door);
  add(door, GEO.box, swap(mat(0x5a3820), { color: 0x2f3338 }), [0, 1.15, 0.6], [0.08, 2.3, 1.2]);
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

  for (const x of [-4.2, 4.2]) {
    show('classic', chandelier(room, x, 4.3, -2.6, lights));
    const light = new THREE.PointLight(0xffc27a, THEMES.dark.lamp, 10, 1.4);
    light.position.set(x, 4.1, -2.6);
    room.add(light);
    refs.lamps.push(light);
  }
  for (const t of TABLES) for (const x of [-1.85, 1.85]) show('modern', ledBar(room, x, 3.3, t.z, 3.5, kit));
  const monitor = show('modern', new THREE.Group());
  monitor.position.set(DESK.x + 0.1, 0.89, DESK.z + 0.05);
  room.add(monitor);
  add(monitor, GEO.box, kit.metal, [0, 0.01, 0], [0.2, 0.02, 0.16]);
  add(monitor, GEO.box, kit.metal, [0, 0.16, 0.03], [0.04, 0.3, 0.02]);
  add(monitor, GEO.box, kit.metal, [0, 0.34, 0], [0.56, 0.34, 0.03]);
  add(monitor, GEO.plane, kit.screen, [0, 0.34, -0.016], [0.52, 0.3, 1], [0, Math.PI, 0]);
  cast(monitor);

  for (const [x, z, parent] of [[-14.2, 10.2, room], [-1.6, -5.9, walls.back], [14.2, -6.3, room], [14.2, 10.2, room], [-14.2, -6.3, room]]) {
    const p = new THREE.Group();
    p.position.set(x, 0, z);
    parent.add(p);
    add(p, GEO.cyl, swap(mat(0xb5653a), { color: 0xf1efea }), [0, 0.25, 0], [0.24, 0.5, 0.24]);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      add(p, GEO.sphere, mat(i % 2 ? 0x4f8f3e : 0x3f7a35), [Math.cos(a) * 0.12, 0.75 + (i % 3) * 0.12, Math.sin(a) * 0.12], [0.1, 0.32, 0.1], [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]);
    }
    blob(p, 0.9, 0.9);
  }

  buildWing(room, refs, walls, bookcase, { ...shared, floorTex });
  const color = new THREE.Color();
  for (const [key, list] of Object.entries(bookSets)) {
    const mesh = new THREE.InstancedMesh(GEO.box, new THREE.MeshStandardMaterial({ roughness: 0.75 }), list.length);
    list.forEach((m, i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, color.set(pick(BOOK_COLORS)));
    });
    (walls[key] || room).add(mesh);
  }
  buildReadingRoom(room, refs, { ...shared, marble, walls });
  buildLounge(room, refs, shared);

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
  for (const o of refs.live) o.traverse((x) => { x.matrixAutoUpdate = true; });
  door.matrixAutoUpdate = true;
}

function baseSolids() {
  const list = [];
  const box = (x, z, w, d) => list.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
  const disc = (x, z, r) => list.push({ x, z, r });
  for (const t of TABLES) box(0, t.z - 0.2, 7.9, 1.57);
  box(0, -5.9, 4.5, 1.2);
  for (const s of [-1, 1]) {
    for (const x of [3.2, 8.4]) disc(s * x, -5.78, 0.34);
    for (const z of [-1.6, 1.4]) box(s * 11.4, z, 0.9, 1.0);
    disc(s * 11.55, -0.1, 0.34);
    disc(s * 12.2, -0.1, 0.22);
    disc(s * 14.2, 10.2, 0.32);
    for (const [x, w] of ARCADE_CASES) box(s * x, ARCADE_Z, w, 0.95);
    for (const x of ARCADE_COLUMNS) disc(s * x, ARCADE_Z, 0.25);
    for (const z of [13.6, 16.6]) disc(s * 6.8, z, 0.62);
    box(s * 11.4, 15, 1.0, 3.5);
    box(s * 2.9, 15, 0.9, 1.0);
    disc(s * 2.9, 13.9, 0.3);
    disc(s * 4.0, 16.8, 0.22);
  }
  box(DESK.x, DESK.z, 1.9, 0.85);
  box(0, 4.85, 2.7, 0.9);
  box(0, 7.75, 2.7, 0.9);
  box(0, 6.3, 1.85, 0.75);
  disc(-1.85, 4.7, 0.22);
  disc(1.85, 7.9, 0.22);
  disc(8.3, 5.4, 0.4);
  disc(FOUNTAIN.x, FOUNTAIN.z, FOUNTAIN.r + 0.1);
  for (const b of BENCHES) for (const x of BENCH_X) box(x, b.z - 0.2, 3.8, 1.57);
  const [g0, g1] = PARTITION.gap;
  box((HALF_W + g0) / 2, PARTITION.z, g0 - HALF_W, 0.16);
  box((g1 + EAST_X) / 2, PARTITION.z, EAST_X - g1, 0.16);
  for (const x of [20, 25]) disc(x, 6.0, 0.45);
  for (const [x, z] of WING_PLANTS) disc(x, z, 0.22);
  box(22.5, BACK_Z + 0.35, 4.8, 0.5);
  for (const seat of SEATS) {
    if (seat.kind === 'armchair') box(seat.x, seat.z, 0.92, 0.86);
    else if (seat.kind === 'pouf') disc(seat.x, seat.z, 0.3);
  }
  for (const k of [-1, 1]) {
    disc(k * 7.95, 8.5, 0.3);
    disc(k * 7.95, 7.75, 0.2);
  }
  return list;
}

function clearLine(solids, a, b) {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2);
  for (let i = 1; i <= n; i++) {
    const k = i / n;
    if (blocked(solids, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, 0.27)) return false;
  }
  return true;
}

function lanePoint(solids, p) {
  let best = null, bestD = Infinity;
  for (const q of [
    ...H_LANES.map((l) => [clamp(p[0], l.x0, l.x1), l.z]),
    ...V_LANES.map((v) => [v.x, clamp(p[1], v.z0, v.z1)]),
  ]) {
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d < bestD && clearLine(solids, p, q)) {
      best = q;
      bestD = d;
    }
  }
  return best;
}

function routeTo(solids, from, to, via = lanePoint(solids, to)) {
  if (clearLine(solids, from, to)) return [to];
  const entry = lanePoint(solids, from);
  if (!entry || !via) return [to];
  return [entry, ...lanePath(entry, via), ...(samePoint(via, to) ? [] : [to])];
}

const WING_PLANTS = [[16.1, 9.65], [28.1, 9.65], [16.1, 1.45], [28.1, 1.45]];

function inside(x, z) {
  if (Math.abs(x) <= BOUNDS.x && z >= BOUNDS.z0 && z <= BOUNDS.z1) return true;
  if (x >= WING.x0 && x <= WING.x1 && z >= WING.z0 && z <= WING.z1) return true;
  return x > 0 && x < WING.x0 && Math.abs(z - GATE.z) <= GATE.half - 0.3;
}

function blocked(solids, x, z, r) {
  if (!inside(x, z)) return true;
  for (const o of solids) {
    if (o.r !== undefined) {
      if (Math.hypot(x - o.x, z - o.z) < o.r + r) return true;
    } else if (x > o.x0 - r && x < o.x1 + r && z > o.z0 - r && z < o.z1 + r) return true;
  }
  return false;
}

function column(parent, x, z, h, m) {
  const col = new THREE.Group();
  col.position.set(x, 0, z);
  parent.add(col);
  add(col, GEO.box, m.marble, [0, 0.12, 0], [0.5, 0.24, 0.5]);
  add(col, new THREE.CylinderGeometry(0.17, 0.21, h, 24), m.marble, [0, 0.24 + h / 2, 0]);
  add(col, GEO.cyl, m.marble, [0, h + 0.3, 0], [0.25, 0.1, 0.25]);
  add(col, GEO.box, m.marble, [0, h + 0.4, 0], [0.52, 0.1, 0.52]);
  cast(col);
}

function pottedPlant(parent, x, y, z, scale, tone) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(scale);
  parent.add(g);
  add(g, new THREE.CylinderGeometry(0.2, 0.15, 0.32, 16), mat(tone), [0, 0.16, 0]);
  add(g, GEO.cyl, mat(0x3a2718), [0, 0.31, 0], [0.18, 0.02, 0.18]);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    add(g, GEO.sphere, mat(i % 2 ? 0x4f8f3e : 0x3f7a35), [Math.cos(a) * 0.08, 0.5 + (i % 3) * 0.07, Math.sin(a) * 0.08], [0.07, 0.24, 0.07], [Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6]);
  }
  return g;
}

function buildWing(room, refs, walls, bookcase, m) {
  const W0 = HALF_W, W1 = EAST_X, cx = (W0 + W1) / 2, w = W1 - W0;
  const z0 = BACK_Z, z1 = WING_FRONT, cz = (z0 + z1) / 2, d = z1 - z0;
  const WH = 6;
  const g0 = GATE.z - GATE.half, g1 = GATE.z + GATE.half;
  const { kit, swap, show } = m;
  const planks = m.floorTex.clone();
  planks.repeat.set(w * (8 / (HALF_W * 2)), d * (5 / 18));
  planks.needsUpdate = true;
  const floor = swap(mat(0xffffff, { map: planks, roughness: 0.38, envMapIntensity: 1.2 }), { map: concreteTexture([w / 4, d / 4]), roughness: 0.3 });
  refs.floors.push(floor);
  add(room, GEO.plane, floor, [cx, 0, cz], [w, d, 1], [-Math.PI / 2, 0, 0]);
  add(room, GEO.box, mat(0x2a1a10, { roughness: 0.8 }), [cx + 0.25, -0.33, cz], [w + 0.5, 0.6, d + 0.5]);
  add(room, GEO.plane, m.ceiling, [cx, WH, cz], [w, d, 1], [Math.PI / 2, 0, 0]);
  add(walls.wingBack, GEO.plane, refs.wall, [cx, WH / 2, z0], [w, WH, 1]);
  add(walls.wingFront, GEO.plane, refs.wall, [cx, WH / 2, z1], [w, WH, 1], [0, Math.PI, 0]);
  add(walls.wingEast, GEO.plane, refs.wall, [W1, WH / 2, cz], [d, WH, 1], [0, -Math.PI / 2, 0]);
  const west = [[(z0 + g0) / 2, g0 - z0, WH / 2, WH], [(g1 + z1) / 2, z1 - g1, WH / 2, WH], [GATE.z, g1 - g0, (WH + GATE.h) / 2, WH - GATE.h]];
  for (const [z, len, y, h] of west) add(walls.wingWest, GEO.plane, refs.wall, [W0 + 0.01, y, z], [len, h, 1], [0, Math.PI / 2, 0]);
  add(walls.wingBack, GEO.box, refs.wainscot, [cx, 0.45, z0 + 0.03], [w, 0.9, 0.06]);
  add(walls.wingFront, GEO.box, refs.wainscot, [cx, 0.45, z1 - 0.03], [w, 0.9, 0.06]);
  for (const [z, len] of [[(z0 + g0) / 2, g0 - z0], [(g1 + z1) / 2, z1 - g1]]) add(walls.wingWest, GEO.box, refs.wainscot, [W0 + 0.03, 0.45, z], [0.06, 0.9, len]);
  add(walls.wingBack, GEO.box, m.wood, [cx, WH - 0.1, z0 + 0.1], [w, 0.2, 0.2]);
  add(walls.wingFront, GEO.box, m.wood, [cx, WH - 0.1, z1 - 0.1], [w, 0.2, 0.2]);

  const strip = swap(mat(0xd4a94f, { metalness: 0.9, roughness: 0.3 }), { color: 0x7fe0c4, emissive: 0x7fe0c4, metalness: 0 });
  for (const [parent, x] of [[walls.right, W0 - 0.06], [walls.wingWest, W0 + 0.06]]) {
    for (const z of [g0, g1]) add(parent, GEO.box, m.darkWood, [x, GATE.h / 2, z], [0.12, GATE.h, 0.1]);
    add(parent, GEO.box, m.darkWood, [x, GATE.h + 0.05, GATE.z], [0.12, 0.12, g1 - g0 + 0.1]);
    add(parent, GEO.box, strip, [x + Math.sign(x - W0) * 0.065, GATE.h + 0.05, GATE.z], [0.01, 0.03, g1 - g0 - 0.3]);
  }

  add(walls.wingEast, GEO.box, refs.glass, [W1 - 0.02, 2.7, cz], [0.02, 4.2, d - 0.6]);
  for (let i = 0; i <= 8; i++) add(walls.wingEast, GEO.box, m.darkWood, [W1 - 0.06, 2.7, z0 + 0.3 + i * ((d - 0.6) / 8)], [0.08, 4.2, 0.07]);
  for (const y of [0.6, 1.05, 4.8]) add(walls.wingEast, GEO.box, m.darkWood, [W1 - 0.06, y, cz], [0.08, 0.07, d - 0.6]);
  add(walls.wingEast, GEO.box, m.wood, [W1 - 0.18, 0.62, cz], [0.3, 0.05, d - 0.6]);

  add(walls.wingBack, GEO.box, m.frame, [22.5, 2.75, z0 + 0.06], [4.7, 2.75, 0.1]);
  add(walls.wingBack, GEO.plane, m.paintingMat, [22.5, 2.75, z0 + 0.115], [4.5, 2.53, 1]);
  add(walls.wingBack, GEO.box, m.wood, [22.5, 0.35, z0 + 0.35], [4.8, 0.7, 0.5]);
  for (const x of [17.6, 27.4]) bookcase(walls.wingBack, 'wingBack', x, z0 + 0.25, 0, 2.6, 2.4);
  for (const x of [17.0, 19.4, 21.8, 24.2, 26.6]) bookcase(walls.wingFront, 'wingFront', x, z1 - 0.25, Math.PI, 2.3, 2.6);
  for (const z of [-5.0, -2.4, 6.6, 9.0]) bookcase(walls.wingWest, 'wingWest', W0 + 0.25, z, Math.PI / 2, 2.3, 2.6);

  const deskTop = roundedBox(3.6, 0.05, 1.1, 0.03);
  for (const b of BENCHES) {
    for (const bx of BENCH_X) {
      const g = new THREE.Group();
      g.position.set(bx, 0, b.z);
      room.add(g);
      add(g, deskTop, m.walnut, [0, 0.745, 0]);
      for (const sx of [-1.7, 1.7]) {
        for (const sz of [-0.45, 0.45]) add(g, GEO.box, m.darkWood, [sx, 0.36, sz], [0.05, 0.72, 0.05]);
        add(g, GEO.box, m.darkWood, [sx, 0.03, 0], [0.06, 0.04, 1.0]);
        add(g, GEO.box, m.darkWood, [sx, 0.69, 0], [0.05, 0.04, 0.95]);
      }
      add(g, GEO.box, m.darkWood, [0, 0.6, 0.3], [3.3, 0.06, 0.14]);
      for (const x of [-0.6, 0.6]) show('classic', bankerLamp(g, x, 0.77, 0.15, refs, m.lampKit));
      show('modern', ledLamp(g, 0, 0.77, 0.4, kit));
      add(g, GEO.box, mat(pick(BOOK_COLORS)), [1.45, 0.79, 0.3], [0.24, 0.04, 0.18], [0, 0.3, 0]);
      blob(g, 4.2, 1.5);
      cast(g);
      show('modern', ledBar(room, bx, 3.05, b.z, 3.4, kit));
    }
  }
  show('classic', chandelier(room, 22.5, 3.9, -1.6, m.lights));
  show('classic', chandelier(room, 22.5, 3.9, 6.0, m.lights));
  SEATS.forEach((s, i) => {
    if (!s.wing) return;
    if (s.kind === 'desk') {
      show('classic', woodChair(room, s.x, s.z, s.yaw, m.chairKit));
      show('modern', officeChair(room, s.x, s.z, s.yaw, kit.fabrics[i % kit.fabrics.length], kit));
      show('modern', laptop(room, s.x, 0.77, s.z + 0.5, kit, i % 3 === 0));
    } else if (s.kind === 'pouf') {
      pouf(room, s.x, s.z, [0xc98f2e, 0x2f6f73, 0x8a3a2e, 0x3d5c45][i % 4], m, [0xe07a5f, 0x81b29a, 0x6c757d, 0xf2cc8f][i % 4]);
    } else if (s.kind === 'armchair') {
      armchair(room, s.x, s.z, s.yaw, s.x < 22.5 ? m.upholstery.velvet : m.upholstery.moss);
    }
  });

  const glass = new THREE.MeshStandardMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.14, roughness: 0.05, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide });
  const frost = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, roughness: 0.6, depthWrite: false, side: THREE.DoubleSide });
  for (const [a, b] of [[W0, PARTITION.gap[0]], [PARTITION.gap[1], W1]]) {
    const pw = b - a, px = (a + b) / 2;
    add(room, GEO.plane, glass, [px, 1.5, PARTITION.z], [pw, 3.0, 1]).userData.receive = false;
    show('modern', add(room, GEO.plane, frost, [px, 1.15, PARTITION.z + 0.003], [pw, 0.14, 1])).userData.receive = false;
    add(room, GEO.box, m.darkWood, [px, 3.0, PARTITION.z], [pw, 0.06, 0.08]);
    add(room, GEO.box, m.darkWood, [px, 0.04, PARTITION.z], [pw, 0.08, 0.08]);
    const n = Math.max(1, Math.round(pw / 1.6));
    for (let k = 0; k <= n; k++) add(room, GEO.box, m.darkWood, [a + (pw * k) / n, 1.5, PARTITION.z], [0.05, 3.0, 0.07]);
  }

  const rug = swap(mat(0xffffff, { map: plainRugTexture('#6b2a2f', '#d9a54a'), roughness: 0.95 }), { map: stripeRugTexture() });
  add(room, GEO.plane, rug, [22.5, 0.006, 6.0], [9.6, 3.6, 1], [-Math.PI / 2, 0, 0]);
  for (const x of [20, 25]) {
    const g = new THREE.Group();
    g.position.set(x, 0, 6.0);
    room.add(g);
    add(g, GEO.cyl, m.walnut, [0, 0.4, 0], [0.42, 0.03, 0.42]);
    add(g, GEO.cyl, m.darkWood, [0, 0.2, 0], [0.03, 0.4, 0.03]);
    add(g, GEO.cyl, m.darkWood, [0, 0.01, 0], [0.25, 0.02, 0.25]);
    show('modern', add(g, GEO.box, kit.keys, [0.1, 0.425, -0.05], [0.24, 0.012, 0.17], [0, 0.4, 0]));
    add(g, GEO.box, mat(pick(BOOK_COLORS)), [-0.15, 0.43, 0.1], [0.22, 0.03, 0.16], [0, -0.3, 0]);
    blob(g, 1.1, 1.1);
    cast(g);
    show('modern', add(room, new THREE.TorusGeometry(0.42, 0.018, 8, 48), kit.led, [x, 3.2, 6.0], 1, [Math.PI / 2, 0, 0]));
  }
  for (const [x, z] of WING_PLANTS) swap(pottedPlant(room, x, 0, z, 1.4, 0xb5653a).children[0].material, { color: 0xf1efea });

  for (const z of [-1.6, 6.0]) {
    const light = new THREE.PointLight(0xffc27a, THEMES.dark.lamp, 13, 1.4);
    light.position.set(22.5, 3.6, z);
    room.add(light);
    refs.lamps.push(light);
  }
}

function buildArcade(room, refs, m, bookcase) {
  for (const s of [-1, 1]) {
    for (const [x, w] of ARCADE_CASES) {
      if (s < 0 && x === 0) continue;
      bookcase(room, 'room', s * x, ARCADE_Z + 0.23, 0, w, 1.55);
      bookcase(room, 'room', s * x, ARCADE_Z - 0.23, Math.PI, w, 1.55);
    }
    for (const x of ARCADE_COLUMNS) column(room, s * x, ARCADE_Z, 4.1, m);
    for (const x of [7.4, 11.4]) pottedPlant(room, s * x, 1.6, ARCADE_Z, 0.9, 0xb5653a);
  }
  pottedPlant(room, 0, 1.6, ARCADE_Z, 1, 0x3d6b7a);
  add(room, GEO.box, m.wood, [0, 4.85, ARCADE_Z], [HALF_W * 2, 0.36, 0.5]);
  add(room, GEO.box, m.darkWood, [0, 4.62, ARCADE_Z], [HALF_W * 2, 0.08, 0.56]);
  for (let x = -13.5; x <= 13.5; x += 1.5) add(room, GEO.box, m.brass, [x, 4.85, ARCADE_Z + 0.26], [0.18, 0.18, 0.02]);
}

function buildGarden(room, refs, m, bookcase) {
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

const SEASONS = {
  classic: { crowns: null, particles: null },
  winter: {
    crowns: null, fir: true,
    particles: { kind: 'snow', color: 0xffffff, size: 0.16, fall: 0.55, sway: 0.35, count: 520 },
    outside: { dark: 0x1a2330, light: 0xe8eef3 }, sun: { dark: 0xc9dcff, light: 0xf2f6ff },
  },
  spring: {
    crowns: [0xf6b3cb, 0xf090b4, 0xfbd3e1, 0x93c873], blossom: true,
    particles: { kind: 'petal', color: 0xffc6d9, size: 0.15, fall: 0.32, sway: 0.9, count: 300 },
    outside: { dark: 0x142019, light: 0xcfe2bd }, sun: { dark: 0xffd6c0, light: 0xfff4e8 },
  },
  summer: {
    crowns: [0x5cb944, 0x48a536, 0x72c955, 0x3c9a31],
    particles: { kind: 'firefly', color: 0xfff07a, size: 0.17, fall: 0, sway: 0.5, count: 160 },
    outside: { dark: 0x0e1a11, light: 0xd7e9ad }, sun: { dark: 0xffe0a0, light: 0xfff6d8 },
  },
  autumn: {
    crowns: [0xe2762c, 0xc85428, 0xf0a438, 0xa8452a], leaves: true,
    particles: { kind: 'leaf', color: 0xffffff, size: 0.19, fall: 0.42, sway: 1.25, count: 260 },
    outside: { dark: 0x1c140d, light: 0xd8bd95 }, sun: { dark: 0xffb070, light: 0xffe6c4 },
  },
};
const SEASON_ORDER = ['classic', 'winter', 'spring', 'summer', 'autumn'];
const SEASON_BOX = { x: 14.2, z0: -6.3, z1: 18.6, y: 6.2 };
const TABLE_SPOTS = TABLES.flatMap((t) => [-1.2, 1.2].map((x) => [x, 0.79, t.z + 0.05]));
const MANTEL_SPOTS = [-1.7, -0.95, 0.95, 1.7].map((x) => [x, 2.57, -6.05]);

function seasonOf(date = new Date()) {
  const m = date.getMonth();
  return m === 11 || m < 2 ? 'winter' : m < 5 ? 'spring' : m < 8 ? 'summer' : 'autumn';
}

function particleTexture(kind) {
  return canvasTexture(64, 64, (g, w, h) => {
    g.translate(w / 2, h / 2);
    if (kind === 'snow' || kind === 'firefly') {
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, w / 2);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(kind === 'snow' ? 0.45 : 0.2, 'rgba(255,255,255,0.9)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.fillRect(-w / 2, -h / 2, w, h);
    } else if (kind === 'petal') {
      g.rotate(0.6);
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(0, 0, w * 0.2, h * 0.36, 0, 0, Math.PI * 2);
      g.fill();
    } else {
      g.rotate(-0.4);
      const tones = ['#e8742c', '#c94f26', '#f2a83a'];
      g.fillStyle = tones[Math.floor(Math.random() * tones.length)];
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const r = (i % 2 ? 0.18 : 0.4) * w;
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.9);
      }
      g.closePath();
      g.fill();
      g.strokeStyle = '#7a3412';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, h * 0.42);
      g.lineTo(0, -h * 0.2);
      g.stroke();
    }
  });
}

function buildSeasons(scene, refs) {
  const decor = {};
  const crownMats = {};
  const original = refs.trees.map(({ crown }) => crown.children.map((c) => c.material));
  const group = (key) => {
    const g = new THREE.Group();
    g.visible = false;
    scene.add(g);
    decor[key] = g;
    return g;
  };

  const winter = group('winter');
  const needles = [0x2f6b45, 0x285e3c, 0x3a7a4f].map((c) => mat(c, { roughness: 0.85, flatShading: true }));
  const snowCap = mat(0xf4f8fb, { roughness: 0.9 });
  const bulbs = [0xffd23f, 0xff6b6b, 0x6bc8ff, 0xb98bff].map((c) => new THREE.MeshBasicMaterial({ color: c }));
  const cone = new THREE.ConeGeometry(1, 1, 9);
  const bulb = new THREE.SphereGeometry(0.06, 8, 6);
  const star = new THREE.OctahedronGeometry(0.16);
  const lights = [];
  for (const { tree } of refs.trees) {
    const fir = new THREE.Group();
    fir.position.copy(tree.position);
    winter.add(fir);
    [[0.95, 1.1, 1.35], [0.75, 0.95, 2.05], [0.5, 0.8, 2.7]].forEach(([r, h, y], i) => {
      add(fir, cone, needles[i % needles.length], [0, y, 0], [r, h, r]);
      add(fir, cone, snowCap, [0, y + h * 0.32, 0], [r * 0.42, h * 0.3, r * 0.42]);
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2 + i;
        const b = add(fir, bulb, bulbs[(k + i) % bulbs.length], [Math.cos(a) * r * 0.82, y - h * 0.32, Math.sin(a) * r * 0.82]);
        b.userData.phase = k + i * 3;
        lights.push(b);
      }
    });
    add(fir, star, new THREE.MeshBasicMaterial({ color: 0xffe066 }), [0, 3.2, 0]);
    add(fir, new THREE.CylinderGeometry(0.62, 0.7, 0.05, 18), snowCap, [0, 0.58, 0]);
  }

  const spring = group('spring');
  const stem = mat(0x4f8a3a, { roughness: 0.8 });
  const tulips = [0xff5c8a, 0xffd23f, 0xff8a3d, 0xc77dff].map((c) => mat(c, { roughness: 0.5, side: THREE.DoubleSide }));
  const cup = new THREE.LatheGeometry([[0, 0], [0.042, 0.012], [0.06, 0.045], [0.058, 0.085], [0.042, 0.118]].map(([x, y]) => new THREE.Vector2(x, y)), 9);
  const stalk = new THREE.CylinderGeometry(0.012, 0.012, 0.26, 5);
  for (const { tree } of refs.trees) {
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2, r = 0.24 + (k % 3) * 0.09;
      const x = tree.position.x + Math.cos(a) * r, z = tree.position.z + Math.sin(a) * r;
      add(spring, stalk, stem, [x, 0.7, z]);
      add(spring, cup, tulips[k % tulips.length], [x, 0.815, z]);
    }
  }

  const autumn = group('autumn');
  const pumpkin = mat(0xe27a24, { roughness: 0.6 });
  const pumpkinStem = mat(0x5a3d1e, { roughness: 0.8 });
  const pile = [0xd9682a, 0xb64b22, 0xeaa13a].map((c) => mat(c, { roughness: 0.9, flatShading: true }));
  const pileGeo = new THREE.SphereGeometry(1, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
  for (const { tree } of refs.trees) {
    const side = Math.sign(tree.position.x);
    const px = tree.position.x - side * 0.9, pz = tree.position.z + 0.55;
    const p = add(autumn, new THREE.SphereGeometry(0.22, 12, 8), pumpkin, [px, 0.18, pz], [1, 0.78, 1]);
    add(autumn, new THREE.CylinderGeometry(0.02, 0.03, 0.1, 6), pumpkinStem, [px, 0.39, pz]);
    p.castShadow = true;
    for (let k = 0; k < 3; k++) {
      add(autumn, pileGeo, pile[k], [tree.position.x + side * (0.62 + k * 0.08), 0.0, tree.position.z - 0.3 + k * 0.32], [0.26, 0.07, 0.2]);
    }
  }

  const flame = new THREE.MeshBasicMaterial({ color: 0xffc04a });
  const wax = mat(0xf6efe2, { roughness: 0.6 });
  const clay = mat(0xb5653a, { roughness: 0.8 });
  const glassVase = mat(0x9fd3d8, { roughness: 0.15, transparent: true, opacity: 0.75 });
  const petals = mat(0xffc93c, { roughness: 0.55, side: THREE.DoubleSide, emissive: 0x3a2400 });
  const bloom = new THREE.Shape();
  for (let i = 0; i <= 112; i++) {
    const a = (i / 112) * Math.PI * 2, r = 0.03 + 0.045 * Math.abs(Math.cos(a * 7)) ** 0.7;
    if (i) bloom.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else bloom.moveTo(r, 0);
  }
  const bloomGeo = new THREE.ShapeGeometry(bloom, 1);
  const seeds = mat(0x5a3a1c, { roughness: 0.9 });
  const leafMat = mat(0x4f8a3a, { roughness: 0.8, side: THREE.DoubleSide });
  const disc = new THREE.CylinderGeometry(1, 1, 1, 14);
  const ball = new THREE.SphereGeometry(1, 12, 8);
  const flames = [];
  const piece = {
    winter(g, [x, y, z], big) {
      const k = big ? 1.25 : 1;
      add(g, cone, needles[0], [x - 0.12 * k, y + 0.16 * k, z], [0.11 * k, 0.32 * k, 0.11 * k]);
      add(g, cone, snowCap, [x - 0.12 * k, y + 0.29 * k, z], [0.05 * k, 0.08 * k, 0.05 * k]);
      add(g, disc, wax, [x + 0.1, y + 0.07, z], [0.035, 0.14, 0.035]);
      const f = add(g, ball, flame, [x + 0.1, y + 0.17, z], [0.018, 0.035, 0.018]);
      f.userData.phase = flames.length * 1.7;
      flames.push(f);
    },
    spring(g, [x, y, z]) {
      add(g, disc, glassVase, [x, y + 0.08, z], [0.06, 0.16, 0.06]);
      for (let i = 0; i < 4; i++) {
        const a = i * 1.7;
        add(g, stalk, stem, [x + Math.cos(a) * 0.03, y + 0.24, z + Math.sin(a) * 0.03], [1, 0.9, 1], [Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15]);
        add(g, cup, tulips[i % tulips.length], [x + Math.cos(a) * 0.05, y + 0.345, z + Math.sin(a) * 0.05], 0.75, [Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15]);
      }
    },
    summer(g, [x, y, z]) {
      add(g, disc, clay, [x, y + 0.06, z], [0.06, 0.12, 0.06]);
      add(g, stalk, stem, [x, y + 0.24, z], [1, 1.2, 1]);
      add(g, GEO.box, leafMat, [x + 0.04, y + 0.22, z], [0.07, 0.003, 0.035], [0, 0, 0.5]);
      const head = new THREE.Group();
      head.position.set(x, y + 0.4, z + 0.01);
      head.rotation.x = -0.35;
      g.add(head);
      add(head, bloomGeo, petals);
      add(head, disc, seeds, [0, 0, 0.006], [0.03, 0.012, 0.03], [Math.PI / 2, 0, 0]);
    },
    autumn(g, [x, y, z], big) {
      const k = big ? 1.3 : 1;
      add(g, ball, pumpkin, [x, y + 0.07 * k, z], [0.09 * k, 0.07 * k, 0.09 * k]);
      add(g, disc, pumpkinStem, [x, y + 0.15 * k, z], [0.01, 0.04 * k, 0.01]);
      add(g, pileGeo, pile[0], [x + 0.16, y, z + 0.02], [0.07, 0.015, 0.05]);
      add(g, pileGeo, pile[2], [x - 0.15, y, z - 0.03], [0.06, 0.012, 0.045]);
    },
  };
  for (const key of ['winter', 'spring', 'summer', 'autumn']) {
    const g = decor[key] || group(key);
    for (const [spots, k] of [[TABLE_SPOTS, 1.6], [MANTEL_SPOTS, 1.9]]) {
      for (const spot of spots) {
        const holder = new THREE.Group();
        holder.position.set(...spot);
        holder.scale.setScalar(k);
        g.add(holder);
        piece[key](holder, [0, 0, 0], false);
      }
    }
  }
  for (let i = 0; i < 9; i++) {
    const b = add(winter, bulb, bulbs[i % bulbs.length], [-2 + i * 0.5, 2.58 - Math.sin((i / 8) * Math.PI) * 0.12, -5.78]);
    b.userData.phase = i * 1.3;
    lights.push(b);
  }

  let points = null, active = 'classic', dark = true, ready = false;
  const particlesFor = (spec) => {
    const p = spec.particles;
    if (!p || p.kind !== 'firefly' || dark) return p;
    return { ...p, color: 0xfff7c2, size: 0.07, count: 40 };
  };
  let base = null, speed = null, phase = null;

  function makeParticles(spec) {
    if (points) {
      scene.remove(points);
      points.geometry.dispose();
      points.material.map?.dispose();
      points.material.dispose();
      points = null;
    }
    if (!spec) return;
    const n = spec.count;
    base = new Float32Array(n * 3);
    speed = new Float32Array(n);
    phase = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      base[i * 3] = rand(-SEASON_BOX.x, SEASON_BOX.x);
      base[i * 3 + 1] = rand(0.2, SEASON_BOX.y);
      base[i * 3 + 2] = rand(SEASON_BOX.z0, SEASON_BOX.z1);
      speed[i] = spec.fall * rand(0.7, 1.3);
      phase[i] = rand(0, Math.PI * 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(base.slice(), 3));
    const firefly = spec.kind === 'firefly';
    points = new THREE.Points(geo, new THREE.PointsMaterial({
      color: spec.color, size: spec.size, map: particleTexture(spec.kind), transparent: true, depthWrite: false,
      opacity: firefly ? 0.95 : 0.92, blending: firefly ? THREE.AdditiveBlending : THREE.NormalBlending, sizeAttenuation: true,
    }));
    points.frustumCulled = false;
    points.userData.spec = spec;
    scene.add(points);
  }

  function crownsFor(key) {
    const colors = SEASONS[key].crowns;
    if (!colors) return null;
    return (crownMats[key] ||= colors.map((c) => mat(c, { roughness: 0.8, flatShading: true })));
  }

  return {
    set(key) {
      const next = SEASONS[key] ? key : 'classic';
      if (next === active && ready) return;
      ready = true;
      active = next;
      const spec = SEASONS[active];
      for (const [k, g] of Object.entries(decor)) g.visible = k === active;
      const mats = crownsFor(active);
      refs.trees.forEach(({ crown }, i) => {
        crown.visible = !spec.fir;
        crown.children.forEach((c, j) => { c.material = mats ? mats[j % mats.length] : original[i][j]; });
      });
      makeParticles(particlesFor(spec));
    },
    theme(isDark) {
      const spec = SEASONS[active];
      if (isDark !== dark && spec.particles?.kind === 'firefly') {
        dark = isDark;
        makeParticles(particlesFor(spec));
      }
      dark = isDark;
      if (spec.outside) refs.outside.color.set(spec.outside[dark ? 'dark' : 'light']);
      return spec.sun ? spec.sun[dark ? 'dark' : 'light'] : null;
    },
    get key() { return active; },
    update(dt, t) {
      if (decor.winter.visible) {
        for (const b of lights) b.visible = Math.sin(t * 2.4 + b.userData.phase) > -0.55;
        for (const f of flames) f.scale.y = 0.035 * (0.85 + Math.sin(t * 9 + f.userData.phase) * 0.15);
      }
      if (!points) return;
      const spec = points.userData.spec;
      const pos = points.geometry.attributes.position.array;
      const n = speed.length;
      for (let i = 0; i < n; i++) {
        const j = i * 3;
        if (spec.fall > 0) {
          base[j + 1] -= speed[i] * dt;
          if (base[j + 1] < 0.05) {
            base[j + 1] = SEASON_BOX.y;
            base[j] = rand(-SEASON_BOX.x, SEASON_BOX.x);
            base[j + 2] = rand(SEASON_BOX.z0, SEASON_BOX.z1);
          }
        }
        const p = phase[i];
        pos[j] = base[j] + Math.sin(t * 0.7 + p) * spec.sway;
        pos[j + 1] = spec.fall > 0 ? base[j + 1] : base[j + 1] * 0.45 + 0.4 + Math.sin(t * 0.9 + p) * 0.3;
        pos[j + 2] = base[j + 2] + Math.cos(t * 0.5 + p * 1.3) * spec.sway * 0.6;
      }
      points.geometry.attributes.position.needsUpdate = true;
      if (spec.kind === 'firefly') points.material.opacity = 0.65 + Math.sin(t * 3) * 0.3;
    },
  };
}

function buildFountain(room, refs, m) {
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

function restyle(look, material, modern) {
  const classic = {};
  for (const k of Object.keys(modern)) classic[k] = material[k]?.isColor ? material[k].getHex() : material[k];
  look.swaps.push({ material, classic, modern });
  return material;
}

function only(look, style, obj) {
  look.only[style].push(obj);
  obj.visible = style === 'classic';
  return obj;
}

function applyLook(look, style) {
  for (const { material, classic, modern } of look.swaps) {
    for (const [k, v] of Object.entries(style === 'modern' ? modern : classic)) {
      if (material[k]?.isColor) material[k].set(v);
      else material[k] = v;
    }
    material.needsUpdate = true;
  }
  for (const [k, list] of Object.entries(look.only)) for (const o of list) o.visible = k === style;
}

function concreteTexture(repeat) {
  return canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#dedad3';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2400; i++) {
      g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${rand(0.02, 0.07)})`;
      g.fillRect(rand(0, w), rand(0, h), rand(1, 3), rand(1, 3));
    }
    g.fillStyle = 'rgba(0,0,0,0.1)';
    for (let k = 0; k < w; k += 256) {
      g.fillRect(k, 0, 2, h);
      g.fillRect(0, k, w, 2);
    }
  }, repeat);
}

function stripeRugTexture() {
  return canvasTexture(384, 192, (g, w, h) => {
    g.fillStyle = '#c9ccc8';
    g.fillRect(0, 0, w, h);
    const tones = ['#2f6f73', '#e07a5f', '#f2cc8f', '#81b29a'];
    g.globalAlpha = 0.55;
    for (let k = 0; k < 9; k++) {
      g.fillStyle = tones[k % tones.length];
      g.fillRect(24 + k * 38, 22, 18, h - 44);
    }
    g.globalAlpha = 1;
  });
}

function plainRugTexture(base, line) {
  return canvasTexture(384, 288, (g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = line;
    g.lineWidth = 6;
    g.strokeRect(16, 16, w - 32, h - 32);
    g.fillStyle = 'rgba(255,255,255,0.05)';
    for (let i = 0; i < 1600; i++) g.fillRect(rand(0, w), rand(0, h), 2, 2);
  });
}

function catalogTexture() {
  return canvasTexture(512, 288, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#0f1f3a');
    bg.addColorStop(1, '#1c4d73');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(127,224,196,0.9)';
    g.fillRect(28, 26, 120, 10);
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.fillRect(28, 44, 200, 6);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 6; c++) {
        const x = 28 + c * 78, y = 74 + r * 104;
        g.fillStyle = BOOK_COLORS[(r * 6 + c * 5) % BOOK_COLORS.length];
        g.fillRect(x, y, 60, 84);
        g.fillStyle = 'rgba(255,255,255,0.75)';
        g.fillRect(x + 8, y + 12, 44, 5);
        g.fillStyle = 'rgba(0,0,0,0.25)';
        g.fillRect(x, y, 5, 84);
      }
    }
  });
}

function modernKit() {
  const page = canvasTexture(128, 80, (g, w, h) => {
    g.fillStyle = '#eef4ff';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#2f6fd6';
    g.fillRect(0, 0, w, 10);
    g.fillStyle = 'rgba(30,40,60,0.45)';
    for (let y = 20; y < h - 6; y += 8) g.fillRect(10, y, rand(60, 105), 3);
  });
  return {
    metal: mat(0x2b2f35, { metalness: 0.7, roughness: 0.35 }),
    alu: mat(0xc9ccd1, { metalness: 0.8, roughness: 0.3 }),
    keys: mat(0x2a2d31, { roughness: 0.6 }),
    white: mat(0xf1efea, { roughness: 0.5 }),
    led: new THREE.MeshBasicMaterial({ color: 0xf4f8ff }),
    mint: new THREE.MeshBasicMaterial({ color: 0x7fe0c4 }),
    screen: new THREE.MeshBasicMaterial({ map: page }),
    fabrics: [0x2f6f73, 0x3d405b, 0xe07a5f, 0x81b29a, 0x6c757d, 0xf2cc8f].map((c) => mat(c, { roughness: 0.8 })),
    seat: roundedBox(0.48, 0.08, 0.46, 0.04),
    back: roundedBox(0.46, 0.42, 0.05, 0.03),
  };
}

function laptop(parent, x, y, z, kit, mug) {
  const l = new THREE.Group();
  l.position.set(x, y, z);
  parent.add(l);
  add(l, GEO.box, kit.alu, [0, 0.008, 0], [0.34, 0.016, 0.24]);
  add(l, GEO.box, kit.keys, [0, 0.017, -0.02], [0.3, 0.002, 0.12]);
  const lid = new THREE.Group();
  lid.position.set(0, 0.016, 0.12);
  lid.rotation.x = 0.28;
  l.add(lid);
  add(lid, GEO.box, kit.alu, [0, 0.115, 0.004], [0.34, 0.23, 0.008]);
  add(lid, GEO.plane, kit.screen, [0, 0.115, -0.001], [0.31, 0.2, 1], [0, Math.PI, 0]);
  add(lid, GEO.low, kit.mint, [0, 0.12, 0.009], [0.014, 0.014, 0.004]);
  if (mug) add(l, GEO.cyl, kit.white, [0.3, 0.05, 0.02], [0.04, 0.1, 0.04]);
  return cast(l);
}

function officeChair(parent, x, z, yaw, fabric, kit) {
  const c = new THREE.Group();
  c.position.set(x, 0, z);
  c.rotation.y = yaw;
  parent.add(c);
  add(c, kit.seat, fabric, [0, 0.46, 0]);
  add(c, kit.back, fabric, [0, 0.8, -0.24], 1, [-0.1, 0, 0]);
  add(c, GEO.box, kit.metal, [0, 0.6, -0.235], [0.05, 0.3, 0.03]);
  add(c, GEO.cyl, kit.metal, [0, 0.26, 0], [0.03, 0.36, 0.03]);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    add(c, GEO.box, kit.metal, [Math.cos(a) * 0.14, 0.05, Math.sin(a) * 0.14], [0.28, 0.03, 0.04], [0, -a, 0]);
    add(c, GEO.low, kit.metal, [Math.cos(a) * 0.27, 0.03, Math.sin(a) * 0.27], 0.03);
  }
  blob(c, 0.8, 0.8);
  return cast(c);
}

function woodChair(parent, x, z, yaw, m) {
  const chair = new THREE.Group();
  chair.position.set(x, 0, z);
  chair.rotation.y = yaw;
  parent.add(chair);
  add(chair, m.seatGeo, m.wood, [0, 0.43, 0]);
  add(chair, m.cushionGeo, m.leather, [0, 0.48, 0.01]);
  for (const sx of [-0.2, 0.2]) {
    for (const sz of [-0.19, 0.19]) add(chair, GEO.cyl, m.darkWood, [sx, 0.2, sz], [0.022, 0.4, 0.022]);
    add(chair, GEO.cyl, m.darkWood, [sx, 0.72, -0.2], [0.022, 0.62, 0.022]);
  }
  add(chair, m.backGeo, m.wood, [0, 0.92, -0.21]);
  add(chair, GEO.box, m.wood, [0, 0.7, -0.21], [0.38, 0.05, 0.03]);
  for (const sx of [-0.2, 0.2]) add(chair, GEO.box, m.darkWood, [sx, 0.13, 0], [0.025, 0.025, 0.38]);
  add(chair, GEO.box, m.darkWood, [0, 0.13, 0.19], [0.4, 0.025, 0.025]);
  return cast(chair);
}

function bankerLamp(parent, x, y, z, refs, m) {
  const lamp = new THREE.Group();
  lamp.position.set(x, y, z);
  parent.add(lamp);
  add(lamp, GEO.cyl, m.brass, [0, 0.015, 0], [0.11, 0.03, 0.08]);
  add(lamp, GEO.cyl, m.brass, [0, 0.2, 0], [0.012, 0.36, 0.012]);
  add(lamp, GEO.cyl, m.brass, [0, 0.36, 0], [0.012, 0.1, 0.012], [0, 0, Math.PI / 2]);
  add(lamp, m.shadeGeo, m.shade, [0, 0.4, 0], 1, [0, 0, Math.PI / 2]);
  add(lamp, GEO.low, m.bulb, [0, 0.37, 0], 0.035);
  const pool = add(lamp, GEO.plane, m.pool, [0, 0.004, 0], [1.4, 0.95, 1], [-Math.PI / 2, 0, 0]);
  pool.userData.receive = false;
  return cast(lamp);
}

function ledLamp(parent, x, y, z, kit) {
  const lamp = new THREE.Group();
  lamp.position.set(x, y, z);
  parent.add(lamp);
  add(lamp, GEO.box, kit.metal, [0, 0.01, 0], [0.16, 0.02, 0.12]);
  add(lamp, GEO.cyl, kit.metal, [0, 0.27, 0], [0.012, 0.52, 0.012]);
  add(lamp, GEO.box, kit.metal, [0, 0.54, -0.12], [0.62, 0.03, 0.06]);
  add(lamp, GEO.box, kit.led, [0, 0.523, -0.12], [0.56, 0.006, 0.04]);
  return cast(lamp);
}

function chandelier(parent, x, y, z, m) {
  const ch = new THREE.Group();
  ch.position.set(x, y, z);
  parent.add(ch);
  add(ch, GEO.cyl, m.rod, [0, 0.55, 0], [0.015, 1.1, 0.015]);
  add(ch, m.ringGeo, m.brass, [0, 0, 0], 1, [Math.PI / 2, 0, 0]);
  add(ch, GEO.cyl, m.brass, [0, -0.05, 0], [0.12, 0.18, 0.12]);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    add(ch, GEO.cyl, m.candle, [Math.cos(a) * 0.55, 0.1, Math.sin(a) * 0.55], [0.03, 0.18, 0.03]);
    add(ch, GEO.cone, m.flame, [Math.cos(a) * 0.55, 0.23, Math.sin(a) * 0.55], [0.022, 0.07, 0.022]);
  }
  return ch;
}

function ledBar(parent, x, y, z, length, kit) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  add(g, GEO.box, kit.metal, [0, 0, 0], [length, 0.06, 0.16]);
  add(g, GEO.box, kit.led, [0, -0.035, 0], [length - 0.1, 0.012, 0.1]);
  return g;
}

function buildReadingRoom(room, refs, m) {
  const baize = m.swap(mat(0x2d4a3a, { roughness: 0.85 }), { color: 0xcfd3d6, roughness: 0.9 });
  const topGeo = roundedBox(7.7, 0.08, 1.15, 0.06);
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
      m.show('classic', bankerLamp(table, x, 0.785, 0.05, refs, m.lampKit));
      m.show('modern', ledLamp(table, x, 0.785, 0.3, m.kit));
    }
    [[-3.2, 0.15, 3], [3.25, -0.1, 2]].forEach(([x, rot, n]) => {
      for (let i = 0; i < n; i++) add(table, GEO.box, mat(new THREE.Color(pick(BOOK_COLORS)).getHex()), [x, 0.8 + i * 0.045, 0.12], [0.26 - i * 0.02, 0.04, 0.19], [0, rot + i * 0.2, 0]);
    });
    cast(table);
  }
  SEATS.forEach((s, i) => {
    if (s.kind !== 'table') return;
    m.show('classic', woodChair(room, s.x, s.z, s.yaw, m.chairKit));
    m.show('modern', officeChair(room, s.x, s.z, s.yaw, m.kit.fabrics[i % m.kit.fabrics.length], m.kit));
    m.show('modern', laptop(room, s.x, 0.785, s.z + 0.5, m.kit, i % 4 === 1));
  });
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

function pouf(parent, x, z, color, m, felt = color) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  parent.add(g);
  const velvet = m.swap(mat(color, { roughness: 0.75 }), { color: felt, roughness: 0.9 });
  add(g, new THREE.CylinderGeometry(0.3, 0.27, 0.34, 28), velvet, [0, 0.2, 0]);
  add(g, new THREE.SphereGeometry(0.3, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), velvet, [0, 0.37, 0], [1, 0.16, 1]);
  add(g, new THREE.TorusGeometry(0.285, 0.022, 8, 32), m.swap(mat(new THREE.Color(color).multiplyScalar(0.7).getHex(), { roughness: 0.7 }), { color: new THREE.Color(felt).multiplyScalar(0.7).getHex() }), [0, 0.37, 0], 1, [Math.PI / 2, 0, 0]);
  add(g, GEO.low, m.brass, [0, 0.418, 0], [0.028, 0.012, 0.028]);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    add(g, GEO.cyl, m.darkWood, [Math.cos(a) * 0.19, 0.02, Math.sin(a) * 0.19], [0.025, 0.04, 0.025]);
  }
  blob(g, 0.8, 0.8);
  cast(g);
  return g;
}

function armchair(parent, x, z, yaw, m) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = yaw;
  parent.add(g);
  add(g, roundedBox(0.92, 0.3, 0.84, 0.07), m.cloth, [0, 0.26, 0]);
  add(g, roundedBox(0.62, 0.11, 0.66, 0.05), m.cushion, [0, 0.46, 0.06]);
  add(g, roundedBox(0.92, 0.82, 0.2, 0.08), m.cloth, [0, 0.74, -0.33]);
  add(g, roundedBox(0.66, 0.34, 0.1, 0.05), m.cushion, [0, 0.72, -0.2]);
  for (const k of [-1, 1]) {
    add(g, roundedBox(0.17, 0.36, 0.82, 0.07), m.cloth, [k * 0.385, 0.5, 0.01]);
    add(g, roundedBox(0.2, 0.42, 0.24, 0.08), m.cloth, [k * 0.37, 0.98, -0.3]);
    for (const zz of [-0.32, 0.32]) add(g, GEO.cyl, m.darkWood, [k * 0.36, 0.05, zz], [0.035, 0.1, 0.035]);
  }
  blob(g, 1.2, 1.1);
  cast(g);
  return g;
}

function sideTable(parent, x, z, m, color) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  parent.add(g);
  add(g, GEO.cyl, m.walnut, [0, 0.55, 0], [0.28, 0.04, 0.28]);
  add(g, GEO.cyl, m.darkWood, [0, 0.27, 0], [0.04, 0.54, 0.04]);
  add(g, GEO.cyl, m.darkWood, [0, 0.02, 0], [0.18, 0.04, 0.18]);
  add(g, GEO.box, mat(color), [0.04, 0.6, 0], [0.22, 0.05, 0.16], [0, 0.5, 0]);
  add(g, GEO.cyl, mat(0xf3ede2, { roughness: 0.3 }), [-0.12, 0.62, 0.06], [0.04, 0.08, 0.04]);
  cast(g);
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
  const leather = m.swap(mat(0x7a3b26, { roughness: 0.5 }), { color: 0x59636e, roughness: 0.75 });
  const green = m.swap(mat(0x2f5a48, { roughness: 0.6 }), { color: 0x2f6f73, roughness: 0.75 });
  const shade = m.swap(mat(0xe9d2a6, { emissive: 0xffc27a, emissiveIntensity: 0.55, roughness: 0.6, side: THREE.DoubleSide }), { color: 0xf4f4f2, emissive: 0xdfe9ff });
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
  const rug = m.swap(mat(0xffffff, { map: rugTex }), { map: plainRugTexture('#8f989c', '#2f6f73') });
  add(room, GEO.plane, rug, [0, 0.006, 6.3], [6.2, 4.6, 1], [-Math.PI / 2, 0, 0]);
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
    add(room, GEO.plane, rug, [x, 0.006, -0.1], [3.4, 5.0, 1], [-Math.PI / 2, 0, Math.PI / 2]);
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

  const { velvet, moss } = m.upholstery;
  for (const seat of SEATS) {
    if (seat.wing) continue;
    if (seat.kind === 'armchair') armchair(room, seat.x, seat.z, seat.yaw, Math.abs(seat.x) > 5 ? moss : velvet);
    else if (seat.kind === 'pouf') pouf(room, seat.x, seat.z, Math.abs(seat.x) > 5 ? 0x2f6f73 : 0xc98f2e, m, Math.abs(seat.x) > 5 ? 0x81b29a : 0xe07a5f);
  }
  for (const k of [-1, 1]) {
    sideTable(room, k * 7.95, 8.5, m, k < 0 ? 0xa44a3f : 0x355070);
    floorLamp(room, k * 7.95, 7.75, refs, { brass: m.brass, shade }, poolTex);
  }
}

const tr = (text, vars) => (typeof window.t === 'function' ? window.t(text, vars) : text);

export function mount(container, labels, { onSelect, onMove, onSeat, onNear, onArrive } = {}) {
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
  const FOV = 38, INDOOR_DIST = 13.5, INDOOR_PITCH = 0.58;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 120);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1);
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  const fireLight = new THREE.PointLight(0xff9a4a, 26, 16, 1.5);
  fireLight.position.set(0, 0.8, -5.3);
  scene.add(hemi, sun, sun.target, fireLight);
  const refs = {};
  buildRoom(scene, refs);
  const seasons = buildSeasons(scene, refs);
  sun.position.copy(refs.sunFrom).add(new THREE.Vector3(0, 0, 6));
  sun.target.position.set(0, 0, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -21, right: 21, top: 20, bottom: -20, near: 1, far: 70 });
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
  const pets = [new Pet(CAT_SPOTS, CATS[0]), new Pet(GARDEN_CAT_SPOTS, CATS[1])];
  for (const cat of pets) shadowed(cat.root);
  scene.add(librarian.root, ...pets.map((cat) => cat.root));
  const taken = new Set();
  const visitors = VISITORS.map((kind, i) => {
    const v = new Visitor(kind, i * 3 + 1, VISITOR_SPOTS, taken);
    v.onCoin = () => splash();
    shadowed(v.root);
    scene.add(v.root);
    return v;
  });
  const npcs = [librarian, ...pets, ...visitors];
  const reserved = new Set();
  const walkersNearby = () => [librarian, ...visitors, ...readers.values(), ...remotes.values(), ...(avatar ? [avatar] : [])];
  for (const v of visitors) {
    v.reserved = reserved;
    v.crowd = walkersNearby;
  }
  librarian.crowd = walkersNearby;
  librarian.visits = 0;
  librarian.pickVisit = () => {
    const seated = [...readers.values()].filter((r) => r.seated && !r.leaving && !r.strolling);
    if (!seated.length) return null;
    const s = pick(seated).seat;
    const face = Math.atan2(s.x - s.stand[0], s.z - s.stand[1]);
    const p = [s.stand[0] - Math.sin(face) * 0.35, s.stand[1] - Math.cos(face) * 0.35];
    return { p, via: s.via, face, act: 'care' };
  };
  librarian.onCare = () => say(librarian, 'care');
  function reserveSpots() {
    reserved.clear();
    for (const r of readers.values()) if (!r.leaving && r.seat.spot >= 0) reserved.add(r.seat.spot);
    for (const v of visitors) {
      if (!v.away && reserved.has(v.spot) && v.at === VISITOR_SPOTS[v.spot]) {
        v.wait = 0;
        v.stays = Math.max(v.stays, 2);
        v.go();
      }
    }
  }
  let chatAt = 20;
  function chatter(t) {
    if (t < chatAt) return;
    chatAt = t + rand(18, 34);
    const sitting = visitors.filter((v) => v.seatedAt && !v.away);
    for (const a of sitting) {
      const b = sitting.find((o) => o !== a && Math.hypot(o.root.position.x - a.root.position.x, o.root.position.z - a.root.position.z) < 3.4);
      if (!b) continue;
      say(a, 'whisper');
      setTimeout(() => { if (b.seatedAt) say(b, 'whisperBack'); }, 1900);
      return;
    }
    if (sitting.length && Math.random() < 0.5) say(pick(sitting), 'visitor');
  }
  const seatMarks = new THREE.Group();
  scene.add(seatMarks);
  const markGeo = new THREE.SphereGeometry(0.07, 16, 10);
  const pinGeo = new THREE.ConeGeometry(0.05, 0.11, 12);
  const floorGeo = new THREE.RingGeometry(0.2, 0.25, 32);
  const hitGeo = new THREE.CylinderGeometry(0.45, 0.45, 1.4, 10);
  const markMats = {
    free: new THREE.MeshBasicMaterial({ color: 0x7fe0c4, transparent: true, opacity: 0.9, depthWrite: false }),
    chosen: new THREE.MeshBasicMaterial({ color: 0xf2b85b, transparent: true, opacity: 1, depthWrite: false }),
    floor: new THREE.MeshBasicMaterial({ color: 0x7fe0c4, transparent: true, opacity: 0.45, depthWrite: false }),
    floorChosen: new THREE.MeshBasicMaterial({ color: 0xf2b85b, transparent: true, opacity: 0.7, depthWrite: false }),
  };
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const MARK_Y = 1.08;
  let freeSeats = new Set();
  let nearSeat = null;
  let pendingSeat = null;
  const seatSpot = (s) => (blocked(refs.solid, s.stand[0], s.stand[1], 0.26) ? s.via : s.stand);
  function trackSeats() {
    if (!avatar) {
      if (nearSeat !== null) onNear?.(nearSeat = null);
      return;
    }
    const p = avatar.root.position;
    if (pendingSeat !== null) {
      const [x, z] = seatSpot(SEATS[pendingSeat]);
      if (Math.hypot(p.x - x, p.z - z) < 0.45) {
        const i = pendingSeat;
        pendingSeat = null;
        avatar.go([]);
        onArrive?.(i);
      } else if (!avatar.dest) {
        pendingSeat = null;
      }
    }
    let best = null, bestD = 1.35;
    for (const i of freeSeats) {
      const s = SEATS[i];
      const d = Math.min(Math.hypot(p.x - s.stand[0], p.z - s.stand[1]), Math.hypot(p.x - s.x, p.z - s.z));
      if (d < bestD) {
        best = i;
        bestD = d;
      }
    }
    if (best !== nearSeat) onNear?.(nearSeat = best);
  }
  function showSeats(list, chosen) {
    freeSeats = new Set(list || []);
    seatMarks.clear();
    for (const i of list || []) {
      const s = SEATS[i];
      if (!s) continue;
      const g = new THREE.Group();
      g.position.set(s.x, 0, s.z);
      g.userData.seat = i;
      const m = i === chosen ? markMats.chosen : markMats.free;
      const head = add(g, markGeo, m, [0, MARK_Y, 0]);
      head.renderOrder = 5;
      const pin = add(g, pinGeo, m, [0, MARK_Y - 0.09, 0], 1, [Math.PI, 0, 0]);
      pin.renderOrder = 5;
      const ring = add(g, floorGeo, i === chosen ? markMats.floorChosen : markMats.floor, [0, 0.015, 0], 1, [-Math.PI / 2, 0, 0]);
      ring.userData.receive = false;
      add(g, hitGeo, hitMat, [0, 0.7, 0]);
      g.userData.chosen = i === chosen;
      seatMarks.add(g);
    }
    kick();
  }
  function pickSeat(x, y) {
    if (!seatMarks.children.length) return null;
    const rect = canvas.getBoundingClientRect();
    pointer.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(seatMarks.children, true)[0];
    let o = hit?.object;
    while (o && o.parent !== seatMarks) o = o.parent;
    return o ? o.userData.seat : null;
  }
  const SAYINGS = {
    librarian: ['Тише, здесь читают 🤫', 'Новые книги — у окна', 'Хороший выбор!', 'Не забудьте закладку 📑'],
    pet: ['Мур-мур 💛', 'Мяу!', 'Почешите за ушком', '…zzz'],
    visitor: ['Какая глава! 📖', 'Ещё пять минуточек', 'Советую эту книгу', 'Уже на середине'],
    librarianHi: ['Добро пожаловать в зал!', 'Загляните в атриум — там фонтан', 'Ищете что-то почитать?'],
    petHi: ['Мяу? 🐾', 'Мрр…', 'Мяу! Погладишь?'],
    visitorHi: ['Привет! 👋', 'О, привет!', 'Тоже любите читать?'],
    care: ['Приятного чтения 📖', 'Как вам книга?', 'Если нужна закладка — подходите', 'Не забывайте делать перерывы'],
    whisper: ['Смотри, какая цитата', 'Посоветуешь что-нибудь?', 'Здесь так уютно', 'Я почти дочитал главу'],
    whisperBack: ['Тсс… 🤫', 'Запиши её!', 'Потом расскажу', 'Ага, очень'],
    follow: ['Мяу! Пойду с тобой 🐾', 'Мрр, веди!'],
    shush: ['Тише, не бегайте 🤫'],
    fountain: ['Загадайте желание ✨'],
  };
  const bubbles = new Set();
  let flare = 0;
  function popup(actor, el, life) {
    for (const b of bubbles) if (b.actor === actor && b.kind === el.className) { b.el.remove(); bubbles.delete(b); }
    labels.append(el);
    bubbles.add({ el, actor, kind: el.className, until: elapsed + life });
  }
  function say(actor, kind) {
    const el = document.createElement('div');
    el.className = 'h3-bubble';
    el.textContent = tr(pick(SAYINGS[kind]));
    popup(actor, el, 2.8);
  }
  const kindOf = (n) => (n === librarian ? 'librarian' : n instanceof Pet ? 'pet' : 'visitor');
  const remotes = new Map();
  let avatar = null;
  const actors = () => [...readers.values(), ...remotes.values(), ...(avatar ? [avatar] : [])];
  const fountain = refs.fountain;
  function splash() {
    fountain.burst = 1;
    for (let i = 0; i < fountain.count; i++) {
      fountain.pos.set([rand(-0.08, 0.08), 1.7, rand(-0.08, 0.08)], i * 3);
      const a = rand(0, Math.PI * 2), v = rand(0.4, 1.3);
      fountain.vel.set([Math.cos(a) * v, rand(1.8, 3.4), Math.sin(a) * v], i * 3);
    }
  }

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
    resizedAt = performance.now();
    width = Math.max(1, container.clientWidth);
    height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const portrait = camera.aspect < 1;
    const fit = portrait ? 8.6 : 20;
    home.pitch = portrait ? 0.74 : 0.46;
    home.target.set(0, portrait ? 0.7 : 1.2, portrait ? -0.6 : -0.9);
    camera.fov = FOV;
    const half = Math.atan(Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * camera.aspect);
    baseDist = clamp(fit / 2 / Math.tan(half), 9, 34);
    if (!portrait && baseDist > INDOOR_DIST) {
      baseDist = INDOOR_DIST;
      home.pitch = INDOOR_PITCH;
      camera.fov = Math.min(64, THREE.MathUtils.radToDeg(2 * Math.atan(fit / 2 / INDOOR_DIST / camera.aspect)));
    }
    camera.updateProjectionMatrix();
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
    sun.intensity = th.sunI;
    refs.fireBase = th.fire;
    for (const l of refs.lamps) l.intensity = th.lamp;
    const tone = refs.style === 'modern' ? th.modern : th;
    refs.wall.color.set(tone.wall);
    refs.outside.color.set(th.outside);
    sun.color.set(seasons.theme(th === THEMES.dark) ?? th.sun);
    refs.wainscot.color.set(tone.wainscot);
    refs.glass.color.set(th.glass);
    refs.glass.emissive.set(th.glass);
    refs.glass.emissiveIntensity = th.glassI;
    for (const f of refs.floors) f.color.set(tone.floor);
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
    el.classList.toggle('strolling', !!info.strolling);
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
        else if (info.mine && avatar) {
          const p = avatar.root.position;
          r.place(p.x, p.z, avatar.yaw);
          r.walkTo([seatSpot(r.seat), r.seat.stand], () => r.sitDown());
        } else r.enter();
        fillLabel(makeLabel(info.id), info);
        if (info.mine) {
          addMarker(r);
          if (!instant && mineId !== info.id) setFocus(r);
        }
      }
      if (info.seat !== r.seatIndex) {
        if (r.strolling || info.strolling) {
          r.seatIndex = info.seat;
          r.seatNow();
        } else r.moveSeat(info.seat);
      }
      r.online = info.online;
      r.strolling = !!info.strolling;
      fillLabel(labelFor.get(info.id), info);
      if (info.mine) mineId = info.id;
    }
    librarian.visits = Math.min(3, readers.size);
    reserveSpots();
  }

  function setFocus(actor) {
    focus = actor;
    for (const [id, el] of labelFor) el.classList.toggle('open', !!actor && readers.get(id) === actor);
    if (actor && actor === avatar) {
      goal.dist = Math.min(baseDist, 7);
    } else if (!actor) {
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
    const list = [...actors(), ...npcs].filter((a) => a.root.visible);
    const hits = raycaster.intersectObjects(list.map((a) => a.root), true);
    if (!hits.length) {
      if (raycaster.intersectObjects(refs.fire, true).length) flare = 1;
      else if (raycaster.intersectObject(fountain.group, true).length) {
        splash();
        if (avatar) say(avatar, 'fountain');
      }
      return null;
    }
    let o = hits[0].object;
    while (o && !list.some((a) => a.root === o)) o = o.parent;
    return list.find((a) => a.root === o) || null;
  }

  const maxDist = () => Math.max(baseDist * 1.3, 30);
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const groundHit = new THREE.Vector3();
  const destMark = add(scene, GEO.marker, new THREE.MeshBasicMaterial({ color: 0xf2b85b, transparent: true, opacity: 0, depthWrite: false }), [0, 0.03, 0], 0.5, [Math.PI / 2, 0, 0]);
  let resizedAt = -1;
  const pointers = new Map();
  let moved = 0;
  let pinch = 0;
  canvas.style.touchAction = 'pan-y';
  const looking = () => pointers.size > 0;
  canvas.addEventListener('pointerdown', (e) => {
    container.classList.add('touched');
    if (stickZone(e)) return startStick(e);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = 0;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId === pad.id) return moveStick(e);
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (pointers.size === 1) {
      moved += Math.abs(dx) + Math.abs(dy);
      goal.yaw -= dx * 0.006;
      if (avatar || e.pointerType === 'mouse' || container.closest('.is-full')) goal.pitch = clamp(goal.pitch + dy * 0.004, avatar ? 0.18 : 0.32, 1.2);
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) goal.dist = clamp(goal.dist * (pinch / d), 4, maxDist());
      pinch = d;
      moved = 99;
    }
  });
  function tap(x, y) {
    const seat = pickSeat(x, y);
    if (seat !== null) {
      onSeat?.(seat);
      return;
    }
    const actor = pickActor(x, y);
    const id = actor && [...readers].find(([, r]) => r === actor)?.[0];
    if (actor === avatar && avatar) return avatar.poke();
    if (actor instanceof Remote) {
      actor.poke();
      if (actor.reader && readers.has(actor.reader)) onSelect?.(actor.reader);
      return;
    }
    if (actor && !id) {
      actor.poke();
      if (avatar && actor instanceof Pet && actor.follow(avatar, elapsed)) return say(actor, 'follow');
      say(actor, kindOf(actor));
      return;
    }
    if (id === mineId && id) {
      actor.poke();
      return;
    }
    if (id) {
      if (!avatar) setFocus(actor);
      onSelect?.(id);
      return;
    }
    if (avatar && raycaster.ray.intersectPlane(ground, groundHit) && !blocked(refs.solid, groundHit.x, groundHit.z, 0.26)) {
      const p = avatar.root.position;
      avatar.go(routeTo(refs.solid, [p.x, p.z], [groundHit.x, groundHit.z]));
      destMark.position.set(groundHit.x, 0.03, groundHit.z);
      destMark.material.opacity = 0.9;
      return;
    }
    if (!avatar) setFocus(null);
  }
  const release = (e) => {
    if (e.pointerId === pad.id) {
      const quick = e.type === 'pointerup' && Math.hypot(e.clientX - pad.x0, e.clientY - pad.y0) < 8 && performance.now() - pad.at < 350;
      endStick();
      if (quick) tap(e.clientX, e.clientY);
      return;
    }
    if (!pointers.has(e.pointerId)) return;
    const single = pointers.size === 1;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = 0;
    if (single && moved < 8 && e.type === 'pointerup' && performance.now() - resizedAt > 500) tap(e.clientX, e.clientY);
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
    head.y += actor instanceof Pet ? 0.3 : 0.55;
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

  const keys = new Set();
  const joy = { x: 0, y: 0 };
  const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);
  const typing = () => {
    const el = document.activeElement;
    return !!el?.matches?.('input, textarea, select, [contenteditable="true"]') && el.offsetParent !== null;
  };
  window.addEventListener('keydown', (e) => {
    if (!avatar || !running() || typing() || !MOVE_KEYS.has(e.code) || e.metaKey || e.ctrlKey || e.altKey) return;
    keys.add(e.code);
    e.preventDefault();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());
  const stick = document.createElement('div');
  stick.className = 'h3-stick';
  stick.setAttribute('aria-hidden', 'true');
  stick.innerHTML = '<i></i>';
  container.append(stick);
  const knob = stick.firstChild;
  const STICK_R = 58;
  const pad = { id: null, x: 0, y: 0, x0: 0, y0: 0, at: 0 };
  let runLock = false;
  function moveStick(e) {
    const max = STICK_R * 0.62;
    let dx = e.clientX - pad.x, dy = e.clientY - pad.y;
    const d = Math.hypot(dx, dy);
    if (d > max) {
      dx *= max / d;
      dy *= max / d;
    }
    joy.x = dx / max;
    joy.y = dy / max;
    knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
  }
  function startStick(e) {
    const r = container.getBoundingClientRect();
    pad.id = e.pointerId;
    pad.x0 = e.clientX;
    pad.y0 = e.clientY;
    pad.at = performance.now();
    pad.x = clamp(e.clientX, r.left + STICK_R + 6, r.right - STICK_R - 6);
    pad.y = clamp(e.clientY, r.top + STICK_R + 6, r.bottom - STICK_R - 6);
    stick.style.left = `${(pad.x - r.left - STICK_R).toFixed(1)}px`;
    stick.style.top = `${(pad.y - r.top - STICK_R).toFixed(1)}px`;
    stick.style.bottom = 'auto';
    stick.classList.add('on');
    container.classList.add('steered');
    canvas.setPointerCapture?.(e.pointerId);
    moveStick(e);
  }
  function endStick() {
    pad.id = null;
    joy.x = joy.y = 0;
    knob.style.transform = '';
    stick.classList.remove('on');
  }
  const stickZone = (e) => {
    if (!avatar || e.pointerType === 'mouse' || pad.id !== null) return false;
    const r = container.getBoundingClientRect();
    return e.clientX < r.left + r.width * 0.5 && e.clientY > r.top + r.height * 0.3;
  };
  const sent = { x: Infinity, z: Infinity, yaw: Infinity };

  function steer() {
    let f = -joy.y, r = joy.x;
    if (keys.has('KeyW') || keys.has('ArrowUp')) f += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) f -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) r += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) r -= 1;
    const len = Math.hypot(f, r);
    if (len > 1) {
      f /= len;
      r /= len;
    }
    if (len > 0.05) pendingSeat = null;
    const sy = Math.sin(view.yaw), cy = Math.cos(view.yaw);
    avatar.input.x = -sy * f + cy * r;
    avatar.input.z = -cy * f - sy * r;
    avatar.run = runLock || keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(joy.x, joy.y) > 0.96;
    const lead = clamp(f, 0, 1);
    if (lead > 0.05 && !looking()) {
      const behind = Math.atan2(-avatar.input.x, -avatar.input.z);
      goal.yaw = turn(goal.yaw, behind, Math.min(1, 0.022 * lead * (avatar.run ? 1.5 : 1)));
    }
  }

  function notice(t) {
    const ap = avatar.root.position;
    for (const n of npcs) {
      const d = Math.hypot(n.root.position.x - ap.x, n.root.position.z - ap.z);
      if (n.following) continue;
      n.attend = d < 2 ? ap : null;
      if (d < 1.8 && t - (n.greeted ?? -99) > 45) {
        n.greeted = t;
        say(n, `${kindOf(n)}Hi`);
      }
    }
    const dl = Math.hypot(librarian.root.position.x - ap.x, librarian.root.position.z - ap.z);
    if (avatar.run && avatar.st.walk > 0.5 && dl < 3.2 && t - (librarian.shushed ?? -99) > 20) {
      librarian.shushed = t;
      say(librarian, 'shush');
    }
  }

  function animateGarden(dt, t) {
    fountain.waterTex.offset.set(t * 0.02, t * 0.013);
    fountain.fallTex.offset.y = -t * 0.9;
    fountain.jet.scale.y = 1 + Math.sin(t * 6) * 0.08 + fountain.burst * 1.4;
    for (const r of fountain.ripples) {
      const k = (t * 0.32 + r.userData.phase) % 1;
      const sc = 0.3 + k * 1.0;
      r.scale.set(sc, sc, 1);
      r.material.opacity = 0.45 * (1 - k) * (1 + fountain.burst);
    }
    if (fountain.burst > 0) {
      fountain.burst = Math.max(0, fountain.burst - dt * 0.7);
      const { pos, vel } = fountain;
      for (let i = 0; i < fountain.count; i++) {
        const j = i * 3;
        if (pos[j + 1] <= 0.41) continue;
        vel[j + 1] -= 9.8 * dt;
        pos[j] += vel[j] * dt;
        pos[j + 1] = Math.max(0.41, pos[j + 1] + vel[j + 1] * dt);
        pos[j + 2] += vel[j + 2] * dt;
      }
      fountain.splash.geometry.attributes.position.needsUpdate = true;
    }
    fountain.splash.material.opacity = Math.min(1, fountain.burst * 2.2);
    seasons.update(dt, t);
    for (const crown of refs.sway) {
      const k = crown.userData.seed;
      crown.rotation.z = Math.sin(t * 0.6 + k) * 0.03;
      crown.rotation.x = Math.cos(t * 0.45 + k) * 0.025;
    }
    destMark.material.opacity = Math.max(0, destMark.material.opacity - dt * (avatar?.dest ? 0.3 : 2.5));
    destMark.scale.setScalar(0.45 + Math.sin(t * 5) * 0.04);
  }

  function step(dt, t) {
    if (avatar) {
      steer();
      avatar.update(dt, t);
      const p = avatar.root.position;
      if (Math.abs(p.x - sent.x) > 0.02 || Math.abs(p.z - sent.z) > 0.02 || Math.abs(avatar.yaw - sent.yaw) > 0.06) {
        sent.x = p.x;
        sent.z = p.z;
        sent.yaw = avatar.yaw;
        onMove?.({ x: p.x, z: p.z, yaw: avatar.yaw });
      }
      notice(t);
    }
    for (const r of remotes.values()) r.update(dt, t);
    animateGarden(dt, t);
    chatter(t);
    trackSeats();
    seatMarks.children.forEach((g, k) => {
      const bob = Math.sin(t * 3 + k) * 0.03;
      g.children[0].position.y = MARK_Y + bob;
      g.children[1].position.y = MARK_Y - 0.09 + bob;
      const pulse = g.userData.chosen ? 1.2 + Math.sin(t * 5) * 0.1 : 1;
      g.children[0].scale.setScalar(pulse);
      g.children[2].scale.setScalar(pulse);
    });
    for (const n of npcs) n.update(dt, t);
    for (const r of readers.values()) {
      r.update(dt, t);
      if (r.marker) r.marker.scale.setScalar(1 + Math.sin(t * 3) * 0.05);
    }
    const near = actors().some((a) => Math.hypot(a.root.position.x - DOOR.x, a.root.position.z - DOOR.z) < 1.9);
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
    const wing = view.target.x > HALF_W;
    refs.walls.right.visible = cam.x < HALF_W - 0.4 && !wing;
    refs.walls.wingWest.visible = cam.x > HALF_W + 0.4;
    refs.walls.wingEast.visible = cam.x < EAST_X - 0.4;
    refs.walls.wingBack.visible = cam.z > BACK_Z + 0.4;
    refs.walls.wingFront.visible = cam.z < WING_FRONT - 0.4;
    refs.walls.back.visible = cam.z > BACK_Z + 0.4;
    refs.walls.front.visible = cam.z < FRONT_Z - 0.4;
    camera.updateMatrixWorld();
    for (const [id, el] of labelFor) {
      const actor = readers.get(id) || remotes.get(id);
      if (actor) placeLabel(el, actor);
    }
    for (const b of bubbles) {
      if (t > b.until) {
        b.el.remove();
        bubbles.delete(b);
      } else placeLabel(b.el, b.actor);
    }
    declutter(t);
  }

  let declutterAt = 0;
  function declutter(t) {
    if (t < declutterAt) return;
    declutterAt = t + 0.2;
    const list = [];
    for (const el of labelFor.values()) {
      if (el.style.visibility === 'hidden' || el.classList.contains('strolling')) continue;
      list.push({ el, key: el.classList.contains('mine') || el.classList.contains('open'), z: +el.style.zIndex || 0 });
    }
    list.sort((a, b) => b.key - a.key || b.z - a.z);
    const kept = [];
    for (const item of list) {
      const r = item.el.getBoundingClientRect();
      const hit = !item.key && kept.some((k) => r.left < k.right - 4 && r.right > k.left + 4 && r.top < k.bottom - 2 && r.bottom > k.top + 2);
      item.el.classList.toggle('crowd', hit);
      if (!hit) kept.push(r);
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

  function addRemote(info) {
    let r = remotes.get(info.id);
    if (r) return r.target(info);
    r = new Remote(info);
    shadowed(r.root);
    remotes.set(info.id, r);
    scene.add(r.root);
    const el = document.createElement('div');
    el.className = 'h3-label walker';
    el.append(document.createElement('b'));
    el.firstChild.textContent = info.name;
    labels.append(el);
    labelFor.set(info.id, el);
  }

  function dropRemote(id) {
    const r = remotes.get(id);
    if (!r) return;
    scene.remove(r.root);
    remotes.delete(id);
    labelFor.get(id)?.remove();
    labelFor.delete(id);
    for (const b of bubbles) if (b.actor === r) { b.el.remove(); bubbles.delete(b); }
  }

  function stopWalk() {
    if (!avatar) return;
    for (const f of [...avatar.followers]) f.unfollow();
    for (const b of bubbles) if (b.actor === avatar) { b.el.remove(); bubbles.delete(b); }
    scene.remove(avatar.root);
    avatar = null;
    keys.clear();
    endStick();
    runLock = false;
    container.classList.remove('steered');
    for (const n of npcs) if (!n.following) n.attend = null;
    container.classList.remove('walking');
    canvas.style.touchAction = 'pan-y';
    const mine = mineId && readers.get(mineId);
    setFocus(mine && !mine.leaving ? mine : null);
    goal.pitch = home.pitch;
  }

  return {
    sync,
    walk(info) {
      if (!info) return stopWalk();
      if (avatar) return;
      avatar = new Avatar(info.character, info.name, refs.solid);
      shadowed(avatar.root);
      const seat = info.fromSeat && readers.get(mineId)?.seat;
      if (seat) {
        const [sx, sz] = blocked(refs.solid, seat.stand[0], seat.stand[1], 0.26) ? seat.via : seat.stand;
        avatar.place(sx, sz, seat.yaw + Math.PI);
        if (seat.exit !== undefined) {
          avatar.go([[seat.exit, sz]]);
          avatar.yaw = Math.atan2(seat.exit - sx, 0);
        }
      } else avatar.place(INSIDE[0] + 0.6, FRONT_LANE, Math.PI / 2);
      scene.add(avatar.root);
      sent.x = sent.z = sent.yaw = Infinity;
      container.classList.add('walking');
      canvas.style.touchAction = 'none';
      setFocus(avatar);
      goal.pitch = 0.42;
      goal.yaw = view.yaw + turn(0, -Math.PI / 2 - view.yaw, 1);
      kick();
    },
    walkers(list) {
      const ids = new Set(list.map((w) => w.id));
      for (const id of [...remotes.keys()]) if (!ids.has(id)) dropRemote(id);
      for (const w of list) addRemote(w);
    },
    walker: addRemote,
    setStyle(key) {
      refs.style = key === 'modern' ? 'modern' : 'classic';
      applyLook(refs.look, refs.style);
      for (const l of refs.lamps) l.color.set(refs.style === 'modern' ? 0xf1f4ff : 0xffc27a);
      applyTheme();
      kick();
      return refs.style;
    },
    setSeason(key) {
      seasons.set(key === 'auto' ? seasonOf() : key);
      applyTheme();
      kick();
      return seasons.key;
    },
    unwalk: dropRemote,
    seats: showSeats,
    walkToSeat(i) {
      const s = SEATS[i];
      if (!avatar || !s) return false;
      const [x, z] = seatSpot(s);
      const p = avatar.root.position;
      avatar.go(routeTo(refs.solid, [p.x, p.z], [x, z], s.via));
      destMark.position.set(x, 0.03, z);
      destMark.material.opacity = 0.9;
      pendingSeat = i;
      kick();
      return true;
    },
    lookAtSeat(i) {
      const s = SEATS[i];
      if (!s || avatar) return;
      setFocus(null);
      goal.target.set(s.x, 0.6, s.z);
      goal.dist = Math.min(baseDist, 11);
      kick();
    },
    setRun(on) {
      runLock = !!on;
      return runLock;
    },
    anchor(id) {
      const actor = id === 'me' ? avatar || readers.get(mineId) : readers.get(id) || remotes.get(id);
      if (!actor || !actor.root.visible) return null;
      actor.headPosition(head);
      head.y += 0.55;
      tmp.copy(head).project(camera);
      if (tmp.z > 1 || Math.abs(tmp.x) > 1 || Math.abs(tmp.y) > 1) return null;
      return { x: ((tmp.x + 1) / 2) * width, y: ((1 - tmp.y) / 2) * height };
    },
    sticker(id, html, landed = false) {
      const actor = id === 'me' ? avatar || readers.get(mineId) : readers.get(id) || remotes.get(id);
      if (!actor) return false;
      const el = document.createElement('div');
      el.className = landed ? 'h3-sticker landed' : 'h3-sticker';
      el.innerHTML = html;
      popup(actor, el, 3.4);
      actor.poke();
      kick();
      return true;
    },
    setActive(on) {
      active = on;
      if (on) resize();
      kick();
    },
    react(id, html) {
      const stroll = readers.get(id)?.strolling && [...remotes.values()].find((r) => r.reader === id);
      const label = labelFor.get(stroll ? stroll.id : id);
      if (!label || label.childElementCount > 12) return;
      const el = document.createElement('i');
      el.className = 'h3-react';
      el.innerHTML = html;
      el.style.setProperty('--dx', `${Math.round(Math.random() * 40 - 20)}px`);
      el.addEventListener('animationend', () => el.remove(), { once: true });
      label.append(el);
    },
    focusMine() {
      const r = mineId && readers.get(mineId);
      if (r) setFocus(r);
    },
    reset() {
      setFocus(avatar);
      goal.yaw = Math.round(view.yaw / (Math.PI * 2)) * Math.PI * 2;
      goal.pitch = home.pitch;
    },
  };
}
