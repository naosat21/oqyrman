import * as THREE from '/vendor/three.module.min.js';
import { STAND_Y } from './layout.js';
import { GEO, add, blob, mat, outlined, toon } from './kit.js';

export const SPECIES = {
  flame: { fur: 0xff7a35, belly: 0xffcf72, limb: 0xe75d24, glow: 0x8a2c00, eye: 0x9a3b12 },
  owl: { fur: 0x8d6449, belly: 0xedd9b6, limb: 0xe0a043, eye: 0xf2a51a, mark: 0x6a4630 },
  cat: { fur: 0x9ba4b0, belly: 0xf3efe8, limb: 0x7f8894, eye: 0x63a85a, mark: 0x6f7885 },
  fox: { fur: 0xe8772f, belly: 0xfbf2e6, limb: 0x3a2a22, eye: 0xc0702a },
  leopard: { fur: 0xd8d9d6, belly: 0xfbf8f1, limb: 0xc6c7c3, eye: 0x6fb3a4, mark: 0x3d3f48 },
  leaf: { fur: 0x72b85c, belly: 0xdcf0bb, limb: 0x4e8c3e, eye: 0x3f6b2f },
  bear: { fur: 0x8a5a3c, belly: 0xdcb88f, limb: 0x6e4630, eye: 0x5a3a28 },
};
export const SCARF_COLORS = [0xc0392b, 0x2e86ab, 0xf4a259, 0x5b8e7d, 0x8e5572, 0xe9c46a, 0x3d5a80, 0xbc4b51];
export function buildCharacter(kind, coverColor, scarfSeed) {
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

export function accessorize(c, m) {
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

export function ear(c, parent, p, rz, size, outer, inner, tip) {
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

export function decorate(c, sp, m) {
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

export function rosettes(parent, center, radius, dirs, material, size, solid) {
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

export const CATS = [
  { fur: 0xe0913f, light: 0xfbeedd, stripe: 0xb3601f, eye: 0x86c24a, collar: 0x3d5a80 },
  { fur: 0x2b2a31, light: 0xf4f1ea, eye: 0xf0c43c, collar: 0xc0392b, nose: 0x3a2f33 },
];

export function buildCat(look) {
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
