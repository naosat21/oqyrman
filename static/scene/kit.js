import * as THREE from '/vendor/three.module.min.js';

export const BOOK_COLORS = ['#8c2f39', '#2f5d62', '#d4a373', '#3d405b', '#6b705c', '#b56576', '#e0a458', '#355070', '#a44a3f', '#588157', '#c9b79c', '#264653'];
export const THEMES = {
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
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const ease = (k) => k * k * (3 - 2 * k);
export const approach = (v, target, step) => v + clamp(target - v, -step, step);
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (list) => list[Math.floor(Math.random() * list.length)];

export function turn(a, b, k) {
  const d = ((((b - a + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
  return a + d * k;
}

export function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export const GEO = {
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

export function blazeGeometry() {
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

export const toonRamp = new THREE.DataTexture(new Uint8Array([105, 165, 220, 255]), 4, 1, THREE.RedFormat);
toonRamp.minFilter = toonRamp.magFilter = THREE.NearestFilter;
toonRamp.needsUpdate = true;
export const outlineMaterial = new THREE.MeshBasicMaterial({ color: 0x24160f, side: THREE.BackSide });
export const toons = new Map();
export function toon(color, options = {}) {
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

export function outlined(parent, geo, material, p, s, width = 0.035) {
  const mesh = add(parent, geo, material, p, s);
  add(parent, geo, outlineMaterial, p, s.map((v) => v + width));
  return mesh;
}

export const materials = new Map();
export function mat(color, options = {}) {
  const key = `${color}|${JSON.stringify(options)}`;
  if (!materials.has(key)) materials.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...options }));
  return materials.get(key);
}

export function add(parent, geo, material, p = [0, 0, 0], s = 1, r = [0, 0, 0]) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(p[0], p[1], p[2]);
  if (typeof s === 'number') m.scale.setScalar(s);
  else m.scale.set(s[0], s[1], s[2]);
  m.rotation.set(r[0], r[1], r[2]);
  parent.add(m);
  return m;
}

export function canvasTexture(w, h, draw, repeat) {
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

export const shadowTexture = canvasTexture(64, 64, (g) => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(0,0,0,0.55)');
  r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
});
export const shadowMaterial = new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false });

export function blob(parent, w, d, y = 0.012) {
  return add(parent, GEO.plane, shadowMaterial, [0, y, 0], [w, d, 1], [-Math.PI / 2, 0, 0]);
}

export function grainTexture() {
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

export function roundedBox(w, h, d, r) {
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

export function glowTexture(inner, outer) {
  return canvasTexture(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, inner);
    r.addColorStop(1, outer);
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
  });
}

export function cast(obj) {
  obj.traverse((o) => { if (o.isMesh) o.userData.cast = true; });
  return obj;
}

export function restyle(look, material, modern) {
  const classic = {};
  for (const k of Object.keys(modern)) classic[k] = material[k]?.isColor ? material[k].getHex() : material[k];
  look.swaps.push({ material, classic, modern });
  return material;
}

export function only(look, style, obj) {
  look.only[style].push(obj);
  obj.visible = style === 'classic';
  return obj;
}

export function applyLook(look, style) {
  for (const { material, classic, modern } of look.swaps) {
    for (const [k, v] of Object.entries(style === 'modern' ? modern : classic)) {
      if (material[k]?.isColor) material[k].set(v);
      else material[k] = v;
    }
    material.needsUpdate = true;
  }
  for (const [k, list] of Object.entries(look.only)) for (const o of list) o.visible = k === style;
}

export function concreteTexture(repeat) {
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

export function stripeRugTexture() {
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

export function plainRugTexture(base, line) {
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

export function catalogTexture() {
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

export function modernKit() {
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

export const tr = (text, vars) => (typeof window.t === 'function' ? window.t(text, vars) : text);
