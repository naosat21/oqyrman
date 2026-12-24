import * as THREE from '/vendor/three.module.min.js';
import { ARCADE_CASES, ARCADE_COLUMNS, ARCADE_Z, BACK_Z, DESK, DOOR, FRONT_Z, GATE, HALF_W, SEATS, TABLES, baseSolids } from './layout.js';
import { BOOK_COLORS, GEO, THEMES, add, blob, canvasTexture, cast, catalogTexture, concreteTexture, glowTexture, grainTexture, mat, modernKit, only, pick, plainRugTexture, rand, restyle, roundedBox, stripeRugTexture } from './kit.js';
import { armchair, bankerLamp, chandelier, column, floorLamp, laptop, ledBar, ledLamp, officeChair, pottedPlant, pouf, sideTable, sofa, woodChair } from './furniture.js';
import { buildWing } from './wing.js';
import { buildGarden } from './garden.js';
import { bake } from './bake.js';

const cellOf = (p) => (p.x > HALF_W ? (p.z > 1 ? 'lounge' : 'media') : p.z > ARCADE_Z ? 'garden' : p.z > 3.4 ? 'south' : p.x < 0 ? 'west' : 'east');

export function buildRoom(scene, refs) {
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
  bake(room, { live: [...refs.fire, ...refs.live], anchors: [...Object.values(walls), door, refs.fountain.group], only: look.only, cellOf });
}

export function buildArcade(room, refs, m, bookcase) {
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

export function buildReadingRoom(room, refs, m) {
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

export function buildLounge(room, refs, m) {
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
