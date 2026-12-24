import * as THREE from '/vendor/three.module.min.js';
import { TABLES } from './layout.js';
import { GEO, add, canvasTexture, mat, rand } from './kit.js';

export const SEASONS = {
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
export const SEASON_ORDER = ['classic', 'winter', 'spring', 'summer', 'autumn'];
export const SEASON_BOX = { x: 14.2, z0: -6.3, z1: 18.6, y: 6.2 };
export const TABLE_SPOTS = TABLES.flatMap((t) => [-1.2, 1.2].map((x) => [x, 0.79, t.z + 0.05]));
export const MANTEL_SPOTS = [-1.7, -0.95, 0.95, 1.7].map((x) => [x, 2.57, -6.05]);

export function seasonOf(date = new Date()) {
  const m = date.getMonth();
  return m === 11 || m < 2 ? 'winter' : m < 5 ? 'spring' : m < 8 ? 'summer' : 'autumn';
}

export function particleTexture(kind) {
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

export function buildSeasons(scene, refs) {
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
