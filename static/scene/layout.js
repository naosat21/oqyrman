import { clamp } from './kit.js';

export const HALF_W = 15;
export const BACK_Z = -7;
export const FRONT_Z = 19;
export const ARCADE_Z = 10.75;
export const GARDEN_N = 12.0;
export const GARDEN_S = 17.9;
export const FOUNTAIN = { x: 0, z: 15, r: 1.5 };
export const BOUNDS = { x: 14.4, z0: -6.3, z1: 18.35 };
export const FRONT_LANE = 3.4;
export const MID_LANE = -0.45;
export const REAR_LANE = -3.15;
export const BACK_LANE = -4.6;
export const SOUTH_LANE = 9.2;
export const SIDE_LANE = 9.4;
export const WING_LANE = 13.4;
export const AISLE = 5.0;
export const EAST_X = 29;
export const WING_FRONT = ARCADE_Z;
export const WING = { x0: HALF_W + 0.6, x1: EAST_X - 0.6, z0: BACK_Z + 0.7, z1: WING_FRONT - 0.6 };
export const GATE = { z: FRONT_LANE, half: 1.2, h: 2.9 };
export const WING_LANES = [17.0, 22.5, 27.6];
export const WING_MID = -1.45;
export const WING_SOUTH = 8.6;
export const PARTITION = { z: 0.9, gap: [21.7, 23.3] };
export const BENCHES = [{ z: -3.15, lane: BACK_LANE }, { z: 0, lane: WING_MID }];
export const BENCH_X = [19.8, 25.2];
export const H_LANES = [
  ...[[GARDEN_S, WING_LANE], [GARDEN_N, WING_LANE], [SOUTH_LANE, WING_LANE], [MID_LANE, SIDE_LANE], [REAR_LANE, SIDE_LANE], [BACK_LANE, WING_LANE]]
    .map(([z, span]) => ({ z, x0: -span, x1: span })),
  { z: FRONT_LANE, x0: -WING_LANE, x1: WING_LANES[2] },
  ...[BACK_LANE, WING_MID, WING_SOUTH].map((z) => ({ z, x0: WING_LANES[0], x1: WING_LANES[2] })),
];
export const V_LANES = [
  ...[-WING_LANE, -SIDE_LANE, -AISLE, AISLE, SIDE_LANE, WING_LANE].map((x) => ({ x, z0: BACK_LANE, z1: GARDEN_S })),
  { x: WING_LANES[1], z0: BACK_LANE, z1: WING_SOUTH },
  ...[WING_LANES[0], WING_LANES[2]].flatMap((x) => [{ x, z0: BACK_LANE, z1: WING_MID }, { x, z0: FRONT_LANE, z1: WING_SOUTH }]),
];
export const wingLane = (x) => WING_LANES.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
export const DOOR = { x: -HALF_W, z: FRONT_LANE };
export const OUTSIDE = [-HALF_W - 0.9, FRONT_LANE];
export const INSIDE = [-HALF_W + 0.8, FRONT_LANE];
export const DESK = { x: -8.2, z: 5.7 };
export const MY_SHELF = { x: 11.4, z: 5.6, w: 2.1, d: 0.42 };
export const STAND_Y = 0.29;
export const SIT_Y = 0.54;
export const READER_SPEED = 1.6;
export const TABLES = [{ z: 1.0, lane: MID_LANE }, { z: -1.75, lane: REAR_LANE }];
export const ARCADE_CASES = [[0, 2.6], [2.65, 2.5], [7.4, 2.4], [11.4, 2.4]];
export const ARCADE_COLUMNS = [1.35, 3.95, 6.15, 8.65, 10.15, 12.65];
export const LIBRARIAN_SPOTS = [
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
export const CAT_SPOTS = [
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
export const GARDEN_CAT_SPOTS = [
  { p: [-8.4, 18.15], via: [-8.4, GARDEN_S], face: 0, act: 'sleep' },
  { p: [AISLE, 15.0], face: -Math.PI / 2, act: 'sit' },
  { p: [-AISLE, 13.6], face: Math.PI / 2, act: 'sit' },
  { p: [8.6, GARDEN_N], face: 0, act: 'sit' },
  { p: [-1.2, GARDEN_S], face: Math.PI, act: 'sit' },
  { p: [12.2, 15.0], via: [WING_LANE, 15.0], face: -Math.PI / 2, act: 'sleep' },
  { p: [-4.2, FRONT_LANE], face: 0, act: 'sit' },
  { p: [7.2, 5.2], via: [7.2, FRONT_LANE], face: 0, act: 'sleep' },
];
export const sitSpot = (x, z, face, via) => ({ p: [x + Math.sin(face) * 0.62, z + Math.cos(face) * 0.62], via, face, act: 'sit', seat: [x, z] });
export const VISITOR_SPOTS = [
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
export const VISITORS = ['owl', 'fox', 'leaf', 'cat', 'leopard', 'flame'];
export const POUF_Y = 0.45;
export const spotSeat = (kind, x, z, reach = 0) => {
  const spot = VISITOR_SPOTS.findIndex((v) => v.seat && v.seat[0] === x && v.seat[1] === z);
  const v = VISITOR_SPOTS[spot];
  const stand = reach ? [x + Math.sin(v.face) * reach, z + Math.cos(v.face) * reach] : v.p;
  return { kind, x, z, yaw: v.face, stand, via: v.via || v.p, spot };
};
export const SEATS = [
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
export const samePoint = (a, b) => Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01;
export const approachSeat = (seat, from) => [...lanePath(from, seat.via), ...(samePoint(seat.via, seat.stand) ? [] : [seat.stand])];
export const departSeat = (seat, to) => [...(samePoint(seat.via, seat.stand) ? [] : [seat.via]), ...lanePath(seat.via, to)];

export const onH = (p, l) => Math.abs(p[1] - l.z) < 0.01 && p[0] >= l.x0 - 0.01 && p[0] <= l.x1 + 0.01;
export const onV = (p, v) => Math.abs(p[0] - v.x) < 0.01 && p[1] >= v.z0 - 0.01 && p[1] <= v.z1 + 0.01;

export function lanePath(from, to) {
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

export function baseSolids() {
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
  box(MY_SHELF.x, MY_SHELF.z, MY_SHELF.w, MY_SHELF.d);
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

export function clearLine(solids, a, b) {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2);
  for (let i = 1; i <= n; i++) {
    const k = i / n;
    if (blocked(solids, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, 0.27)) return false;
  }
  return true;
}

export function lanePoint(solids, p) {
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

export function routeTo(solids, from, to, via = lanePoint(solids, to)) {
  if (clearLine(solids, from, to)) return [to];
  const entry = lanePoint(solids, from);
  if (!entry || !via) return [to];
  return [entry, ...lanePath(entry, via), ...(samePoint(via, to) ? [] : [to])];
}

export const WING_PLANTS = [[16.1, 9.65], [28.1, 9.65], [16.1, 1.45], [28.1, 1.45]];

export function inside(x, z) {
  if (Math.abs(x) <= BOUNDS.x && z >= BOUNDS.z0 && z <= BOUNDS.z1) return true;
  if (x >= WING.x0 && x <= WING.x1 && z >= WING.z0 && z <= WING.z1) return true;
  return x > 0 && x < WING.x0 && Math.abs(z - GATE.z) <= GATE.half - 0.3;
}

export function blocked(solids, x, z, r) {
  if (!inside(x, z)) return true;
  for (const o of solids) {
    if (o.r !== undefined) {
      if (Math.hypot(x - o.x, z - o.z) < o.r + r) return true;
    } else if (x > o.x0 - r && x < o.x1 + r && z > o.z0 - r && z < o.z1 + r) return true;
  }
  return false;
}
