import * as THREE from '/vendor/three.module.min.js';
import { BACK_Z, BENCHES, BENCH_X, EAST_X, GATE, HALF_W, PARTITION, SEATS, WING_FRONT, WING_PLANTS } from './layout.js';
import { BOOK_COLORS, GEO, THEMES, add, blob, cast, concreteTexture, mat, pick, plainRugTexture, roundedBox, stripeRugTexture } from './kit.js';
import { armchair, bankerLamp, chandelier, laptop, ledBar, ledLamp, officeChair, pottedPlant, pouf, woodChair } from './furniture.js';

export function buildWing(room, refs, walls, bookcase, m) {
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
