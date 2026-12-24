import * as THREE from '/vendor/three.module.min.js';
import { GEO, add, outlined, toon } from './kit.js';

const gold = () => toon(0xe8b84a, { emissive: 0x6a4a10, emissiveIntensity: 0.3 });
const tube = (r, w) => new THREE.TorusGeometry(r, w, 8, 28);
const flat = [Math.PI / 2, 0, 0];

// Each piece is built inside its own group, already placed on the part of the body it belongs to.
const PIECES = {
  takiya: ['head', (g) => {
    g.position.set(0, 0.17, -0.01);
    outlined(g, new THREE.CylinderGeometry(0.17, 0.215, 0.13, 24), toon(0x1f6f63), [0, 0.05, 0], [1, 1, 1], 0.02);
    add(g, tube(0.212, 0.018), gold(), [0, -0.01, 0], 1, flat);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      add(g, GEO.low, gold(), [Math.sin(a) * 0.195, 0.055, Math.cos(a) * 0.195], 0.019);
    }
  }],
  crown: ['head', (g) => {
    g.position.set(0, 0.2, -0.01);
    add(g, new THREE.CylinderGeometry(0.17, 0.165, 0.07, 24, 1, true), toon(0xe8b84a, { emissive: 0x6a4a10, emissiveIntensity: 0.3, side: THREE.DoubleSide }), [0, 0.02, 0]);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2, x = Math.sin(a) * 0.165, z = Math.cos(a) * 0.165;
      add(g, GEO.cone, gold(), [x, 0.09, z], [0.04, 0.09, 0.04]);
      add(g, GEO.low, toon(i % 2 ? 0xc0392b : 0x2e86ab), [x * 1.04, 0.025, z * 1.04], 0.018);
    }
  }],
  cap: ['head', (g) => {
    g.position.set(0, 0.2, -0.01);
    const cloth = toon(0x27304a);
    add(g, new THREE.CylinderGeometry(0.17, 0.19, 0.1, 20), cloth);
    add(g, GEO.box, cloth, [0, 0.065, 0], [0.42, 0.025, 0.42], [0, Math.PI / 4, 0]);
    add(g, GEO.low, gold(), [0, 0.085, 0], 0.022);
    add(g, GEO.box, gold(), [0.12, 0.082, 0.1], [0.3, 0.008, 0.012], [0, -0.7, 0]);
    add(g, GEO.box, gold(), [0.235, 0.015, 0.195], [0.03, 0.13, 0.03]);
  }],
  pin: ['hips', (g) => {
    g.position.set(-0.11, 0.33, 0.2);
    g.rotation.set(-0.15, -0.4, 0);
    for (const s of [-1, 1]) add(g, GEO.box, toon(0xf6efdf), [s * 0.026, 0, 0], [0.05, 0.065, 0.01], [0, -s * 0.3, 0]);
    add(g, GEO.box, toon(0xc0392b), [0, 0, 0.004], [0.01, 0.07, 0.014]);
  }],
  medal: ['hips', (g) => {
    g.position.set(0.02, 0.27, 0.245);
    g.rotation.x = -0.1;
    for (const s of [-1, 1]) add(g, GEO.box, toon(s < 0 ? 0x2e86ab : 0xf4ead2), [s * 0.028, 0.085, -0.012], [0.03, 0.11, 0.008], [0, 0, s * 0.4]);
    add(g, new THREE.CylinderGeometry(0.052, 0.052, 0.016, 20), gold(), [0, 0, 0], 1, flat);
    add(g, GEO.low, toon(0xfff2b0), [0, 0, 0.01], [0.024, 0.024, 0.008]);
  }],
  backpack: ['hips', (g) => {
    g.position.set(0, 0.25, -0.27);
    outlined(g, GEO.sphere, toon(0x3d6b8f), [0, 0, 0], [0.17, 0.2, 0.11], 0.02);
    add(g, GEO.sphere, toon(0x2c506d), [0, -0.05, -0.08], [0.11, 0.09, 0.05]);
    add(g, GEO.low, gold(), [0, -0.01, -0.125], 0.018);
    for (const s of [-1, 1]) add(g, new THREE.TorusGeometry(0.15, 0.018, 6, 16, Math.PI), toon(0x2c506d), [s * 0.12, 0.08, 0.2], [1, 0.9, 1], [0, Math.PI / 2, 0]);
  }],
  wings: ['hips', (g) => {
    g.position.set(0, 0.32, -0.2);
    const down = toon(0xfdf8ea), tip = toon(0xf2d38a);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        add(g, GEO.sphere, i < 3 ? down : tip, [s * (0.13 + i * 0.075), 0.12 - i * 0.055, -0.03 - i * 0.012],
          [0.07, 0.17 - i * 0.022, 0.025], [0.15, 0, -s * (0.55 + i * 0.25)]);
      }
    }
  }],
  lantern: ['hips', (g) => {
    g.position.set(0.44, 0.72, 0.05);
    const frame = toon(0x6a4a2a);
    add(g, GEO.sphere, new THREE.MeshBasicMaterial({ color: 0xffd27a }), [0, 0, 0], [0.055, 0.07, 0.055]);
    add(g, GEO.sphere, new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.22, depthWrite: false }), [0, 0, 0], 0.13);
    for (const y of [-0.085, 0.085]) add(g, new THREE.CylinderGeometry(0.055, 0.065, 0.02, 12), frame, [0, y, 0]);
    add(g, tube(0.035, 0.007), frame, [0, 0.125, 0]);
  }],
};

export function dress(c, gear) {
  const wanted = (Array.isArray(gear) ? gear : []).filter((k) => PIECES[k]);
  const key = wanted.join();
  if ((c.wearing || '') === key) return;
  c.wearing = key;
  for (const g of c.gear || []) {
    g.removeFromParent();
    c.sway = c.sway.filter((s) => s !== g);
  }
  c.gear = wanted.map((k) => {
    const [part, build] = PIECES[k];
    const g = new THREE.Group();
    build(g);
    c[part].add(g);
    if (k === 'lantern') c.sway.push(g);
    return g;
  });
}
