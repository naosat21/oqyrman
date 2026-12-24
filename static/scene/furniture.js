import * as THREE from '/vendor/three.module.min.js';
import { GEO, add, blob, cast, mat, roundedBox } from './kit.js';

export function column(parent, x, z, h, m) {
  const col = new THREE.Group();
  col.position.set(x, 0, z);
  parent.add(col);
  add(col, GEO.box, m.marble, [0, 0.12, 0], [0.5, 0.24, 0.5]);
  add(col, new THREE.CylinderGeometry(0.17, 0.21, h, 24), m.marble, [0, 0.24 + h / 2, 0]);
  add(col, GEO.cyl, m.marble, [0, h + 0.3, 0], [0.25, 0.1, 0.25]);
  add(col, GEO.box, m.marble, [0, h + 0.4, 0], [0.52, 0.1, 0.52]);
  cast(col);
}

export function pottedPlant(parent, x, y, z, scale, tone) {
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

export function laptop(parent, x, y, z, kit, mug) {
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

export function officeChair(parent, x, z, yaw, fabric, kit) {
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

export function woodChair(parent, x, z, yaw, m) {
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

export function bankerLamp(parent, x, y, z, refs, m) {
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

export function ledLamp(parent, x, y, z, kit) {
  const lamp = new THREE.Group();
  lamp.position.set(x, y, z);
  parent.add(lamp);
  add(lamp, GEO.box, kit.metal, [0, 0.01, 0], [0.16, 0.02, 0.12]);
  add(lamp, GEO.cyl, kit.metal, [0, 0.27, 0], [0.012, 0.52, 0.012]);
  add(lamp, GEO.box, kit.metal, [0, 0.54, -0.12], [0.62, 0.03, 0.06]);
  add(lamp, GEO.box, kit.led, [0, 0.523, -0.12], [0.56, 0.006, 0.04]);
  return cast(lamp);
}

export function chandelier(parent, x, y, z, m) {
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

export function ledBar(parent, x, y, z, length, kit) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  add(g, GEO.box, kit.metal, [0, 0, 0], [length, 0.06, 0.16]);
  add(g, GEO.box, kit.led, [0, -0.035, 0], [length - 0.1, 0.012, 0.1]);
  return g;
}

export function sofa(parent, x, z, yaw, width, m) {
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

export function pouf(parent, x, z, color, m, felt = color) {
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

export function armchair(parent, x, z, yaw, m) {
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

export function sideTable(parent, x, z, m, color) {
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

export function floorLamp(parent, x, z, refs, m, poolTex) {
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
