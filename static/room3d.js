import * as THREE from '/vendor/three.module.min.js';
import { GEO, THEMES, add, canvasTexture, clamp, lerp, mat, outlineMaterial, rand, shadowMaterial } from './scene/kit.js';
import { blocked } from './scene/layout.js';
import { Avatar, Remote } from './scene/actors.js';
import { ROOM, WARES, buildWare } from './scene/homeware.js';
import { watchQuality } from './scene/quality.js';
export { WARES };

const WALLS = { sage: 0xa9b99c, cream: 0xeadfca, sky: 0xa9c4d4, rose: 0xdcb4aa, graphite: 0x545b66 };
const PLANKS = { oak: ['#c79a68', '#b98a58', '#d1a675'], walnut: ['#6e4a32', '#7b5439', '#62412b'], ash: ['#d9cfc0', '#cec2b1', '#e2d9cc'] };
const DOOR = { z0: 1.7, z1: 2.7, h: 2.1 };
const WINDOW = { z0: -1, z1: 0.9, y0: 0.95, y1: 2.3 };
const HALF_TURN = Math.PI / 2;
const EPS = 0.02;
const LOOK = 0.5;

function floorTexture(kind) {
  return canvasTexture(512, 512, (g, w, h) => {
    if (PLANKS[kind]) {
      for (let y = 0; y < h; y += 64) for (let x = (y / 64) % 2 ? -110 : 0; x < w; x += 220) {
        g.fillStyle = PLANKS[kind][((x + 110) / 110 + y / 64) % 3 | 0];
        g.fillRect(x, y, 220, 64);
        g.strokeStyle = 'rgba(0,0,0,.05)';
        for (let k = 0; k < 7; k++) { const a = y + rand(4, 60); g.beginPath(); g.moveTo(x, a); g.quadraticCurveTo(x + 110, a + rand(-6, 6), x + 220, a); g.stroke(); }
        g.strokeStyle = 'rgba(0,0,0,.28)';
        g.strokeRect(x, y, 220, 64);
      }
    } else if (kind === 'tile') {
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
        g.fillStyle = (x + y) % 2 ? '#e9e6df' : '#9fb4b5';
        g.fillRect(x * 128, y * 128, 128, 128);
        g.strokeStyle = 'rgba(0,0,0,.15)'; g.lineWidth = 3; g.strokeRect(x * 128, y * 128, 128, 128);
      }
    } else {
      g.fillStyle = '#8b93a5'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '0,0,0'},.05)`; g.fillRect(rand(0, w), rand(0, h), 3, 3); }
    }
  }, [2.4, 2]);
}

// Shortest way around the furniture on a small grid.
function findWay(solids, from, to) {
  const S = 0.2, key = (i, j) => i * 100 + j, cell = (v) => Math.round(v / S);
  const start = [cell(from[0]), cell(from[1])], goal = [cell(to[0]), cell(to[1])];
  const prev = new Map([[key(...start), null]]);
  let line = [start];
  while (line.length && !prev.has(key(...goal))) {
    const next = [];
    for (const [i, j] of line) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = [i + a, j + b], k = key(...n);
      if (prev.has(k) || blocked(solids, n[0] * S, n[1] * S, 0.27)) continue;
      prev.set(k, [i, j]);
      next.push(n);
    }
    line = next;
  }
  if (!prev.has(key(...goal))) return null;
  const out = [to];
  for (let p = prev.get(key(...goal)); p && prev.get(key(...p)); p = prev.get(key(...p))) out.unshift([p[0] * S, p[1] * S]);
  return out;
}

export function mount(container, labels, { onMove, onSelect, onChange, onTap } = {}) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); } catch { return null; }
  const canvas = renderer.domElement;
  const small = Math.min(screen.width, screen.height) < 700;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.75 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  container.prepend(canvas);
  canvas.style.touchAction = 'none';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x8f7a66, 1.4);
  const sun = new THREE.DirectionalLight(0xfff1d6, 2);
  sun.position.set(-7, 8, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -6.5, right: 6.5, top: 6.5, bottom: -6.5, near: 1, far: 24 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(hemi, sun);
  // The number of lights never changes: a change would make every material compile again.
  const lights = [0, 1, 2].map(() => new THREE.PointLight(0xffc27a, 0, 7, 1.4));
  scene.add(...lights);

  const wallMat = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  const floorMat = new THREE.MeshStandardMaterial({ roughness: 0.6 });
  const trim = mat(0xf4efe6, { roughness: 0.6 }), wood = mat(0x7a5236, { roughness: 0.6 });
  const pane = new THREE.MeshBasicMaterial();
  const { w: W, d: D, h: H } = ROOM;
  const base = new THREE.Group();
  scene.add(base);
  add(base, GEO.box, floorMat, [0, -0.1, 0], [W * 2 + 0.24, 0.2, D * 2 + 0.24]).receiveShadow = true;
  const walls = [0, 1, 2, 3].map((turn) => {
    const g = new THREE.Group(), side = turn % 2, half = side ? D : W, away = side ? W : D;
    g.rotation.y = turn * HALF_TURN;
    base.add(g);
    // Each wall looks along +z of its own group, `x` runs along it.
    const piece = (x0, x1, y0, y1) => { add(g, GEO.box, wallMat, [(x0 + x1) / 2, (y0 + y1) / 2, -away - 0.06], [x1 - x0, y1 - y0, 0.12]).receiveShadow = true; };
    const skirt = (x0, x1) => add(g, GEO.box, trim, [(x0 + x1) / 2, 0.06, -away + 0.012], [x1 - x0, 0.12, 0.024]);
    if (turn === 1) {
      const a = -WINDOW.z1, b = -WINDOW.z0, cx = (a + b) / 2, cy = (WINDOW.y0 + WINDOW.y1) / 2, ww = b - a, hh = WINDOW.y1 - WINDOW.y0;
      piece(-half, a, 0, H); piece(b, half, 0, H); piece(a, b, 0, WINDOW.y0); piece(a, b, WINDOW.y1, H); skirt(-half, half);
      add(g, GEO.plane, pane, [cx, cy, -away - 0.05], [ww, hh, 1]);
      for (const y of [WINDOW.y0, WINDOW.y1]) add(g, GEO.box, trim, [cx, y, -away + 0.01], [ww + 0.14, 0.07, 0.1]);
      for (const x of [a, cx, b]) add(g, GEO.box, trim, [x, cy, -away - (x === cx ? 0.03 : -0.01)], [0.06, hh, 0.08]);
      add(g, GEO.box, trim, [cx, WINDOW.y0 - 0.05, -away + 0.07], [ww + 0.24, 0.04, 0.2]);
    } else if (turn === 3) {
      const a = DOOR.z0, b = DOOR.z1, cx = (a + b) / 2;
      piece(-half, a, 0, H); piece(b, half, 0, H); piece(a, b, DOOR.h, H); skirt(-half, a); skirt(b, half);
      add(g, GEO.box, wood, [cx, DOOR.h / 2, -away - 0.04], [b - a, DOOR.h, 0.06]);
      for (const y of [0.55, 1.45]) add(g, GEO.box, mat(0x6a452c, { roughness: 0.6 }), [cx, y, -away - 0.008], [b - a - 0.26, 0.72, 0.012]);
      add(g, GEO.low, mat(0xd4a94f, { metalness: 0.9, roughness: 0.3 }), [a + 0.12, 1, -away + 0.03], 0.035);
      for (const x of [a, b]) add(g, GEO.box, trim, [x, DOOR.h / 2, -away + 0.01], [0.08, DOOR.h + 0.04, 0.06]);
      add(g, GEO.box, trim, [cx, DOOR.h, -away + 0.01], [b - a + 0.16, 0.08, 0.06]);
    } else { piece(-half - 0.12, half + 0.12, 0, H); skirt(-half, half); }
    g.traverse((o) => { o.updateMatrix(); o.matrixAutoUpdate = false; });
    return g;
  });

  let night = true;
  function applyTheme() {
    night = document.documentElement.dataset.theme !== 'light';
    const th = THEMES[night ? 'dark' : 'light'];
    scene.background = new THREE.Color(night ? 0x14161c : 0xe4dccd);
    hemi.color.set(night ? 0xcdbfae : 0xffffff);
    hemi.groundColor.set(th.ground);
    hemi.intensity = night ? 0.85 : 1.7;
    sun.color.set(night ? 0xaebfe8 : 0xfff1d6);
    sun.intensity = night ? 0.7 : 2.3;
    renderer.toneMappingExposure = night ? 1.12 : 1;
    pane.color.set(night ? 0x24365f : 0xcfe8f7);
    dirty = true;
    kick();
  }

  // --- Furniture ---
  let things = [], chosen = null, editing = false, booksRead = 0, solids = [], dirty = true;
  const isWall = (i) => WARES[i.item].kind === 'wall';
  const along = (i) => (i.turn % 2 ? D : W);
  const area = (i) => {
    const [w, d] = WARES[i.item].size, side = i.turn % 2;
    const hw = (side ? d : w) / 2, hd = (side ? w : d) / 2;
    return { x0: i.x - hw, x1: i.x + hw, z0: i.z - hd, z1: i.z + hd };
  };
  // Position along the wall in the wall's own direction, see `walls`.
  const onWall = (i) => [i.x, -i.z, -i.x, i.z][i.turn];
  const fromWall = (turn, u) => [[u, -3.2], [-4, -u], [-u, 3.2], [4, u]][turn];
  const cross = (a, b) => a.x0 < b.x1 - EPS && a.x1 > b.x0 + EPS && a.z0 < b.z1 - EPS && a.z1 > b.z0 + EPS;
  const seatNear = new Set(['desk', 'table', 'piano']);

  function fits(i, others = things.filter((o) => o !== i)) {
    const ware = WARES[i.item];
    if (ware.kind === 'wall') {
      const box = (o) => { const [w, h] = WARES[o.item].size, u = onWall(o); return { x0: u - w / 2, x1: u + w / 2, z0: WARES[o.item].y - h / 2, z1: WARES[o.item].y + h / 2 }; };
      const mine = box(i);
      if (Math.max(-mine.x0, mine.x1) > along(i) + EPS) return false;
      if (i.turn === 1 && cross(mine, { x0: -WINDOW.z1 - 0.08, x1: -WINDOW.z0 + 0.08, z0: WINDOW.y0, z1: WINDOW.y1 + 0.06 })) return false;
      if (i.turn === 3 && cross(mine, { x0: DOOR.z0 - 0.08, x1: DOOR.z1 + 0.08, z0: 0, z1: DOOR.h + 0.06 })) return false;
      return !others.some((o) => isWall(o) && o.turn === i.turn && cross(mine, box(o)));
    }
    const mine = area(i);
    if (mine.x0 < -W - EPS || mine.x1 > W + EPS || mine.z0 < -D - EPS || mine.z1 > D + EPS) return false;
    if (ware.kind === 'floor') return true;
    if (ware.kind === 'solid' && cross(mine, { x0: W - 0.7, x1: W, z0: DOOR.z0, z1: DOOR.z1 })) return false;
    return !others.some((o) => {
      const other = WARES[o.item];
      if (other.kind === 'floor' || other.kind === 'wall') return false;
      if ((ware.kind === 'top') !== (other.kind === 'top')) {
        const [top, under] = ware.kind === 'top' ? [ware, other] : [other, ware];
        if (top && under.high) return false;
      }
      if ((i.item === 'chair' && seatNear.has(o.item)) || (o.item === 'chair' && seatNear.has(i.item))) return Math.hypot(i.x - o.x, i.z - o.z) < 0.4;
      return cross(mine, area(o));
    });
  }

  function place(i) {
    const g = i.ware.group;
    g.rotation.y = i.turn * HALF_TURN;
    if (isWall(i)) {
      const u = onWall(i), away = i.turn % 2 ? W : D;
      g.position.set(...[[u, 0, -away], [-away, 0, -u], [-u, 0, away], [away, 0, u]][i.turn]);
      g.position.y = WARES[i.item].y;
    } else {
      const under = WARES[i.item].kind === 'top' && things.find((o) => WARES[o.item].high && cross(area(i), area(o)));
      g.position.set(i.x, under ? WARES[under.item].high : 0, i.z);
    }
    dirty = true;
  }

  const edge = (x, z, w, d) => ({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
  const outer = [edge(-W - 2, 0, 4, 20), edge(W + 2, 0, 4, 20), edge(0, -D - 2, 20, 4), edge(0, D + 2, 20, 4)];
  function settle() {
    for (const i of things) if (WARES[i.item].kind === 'top') place(i);
    solids = [...outer, ...things.filter((i) => WARES[i.item].kind === 'solid').map(area)];
    let n = 0;
    const lit = things.filter((i) => i.ware.light);
    for (const light of lights) {
      const i = lit[n++];
      light.userData = i ? i.ware.light : {};
      light.intensity = i ? i.ware.light.k * (night ? 9 : 2) : 0;
      if (!i) continue;
      light.color.set(i.ware.light.color);
      light.position.set(0, i.ware.light.y, i.ware.light.z || 0).applyAxisAngle(up, i.turn * HALF_TURN).add(i.ware.group.position);
    }
    for (const a of [avatar, ...remotes.values()]) if (a) a.solids = solids;
    if (avatar && blocked(solids, avatar.root.position.x, avatar.root.position.z, 0.26)) avatar.place(...freeSpot(), avatar.yaw);
    dirty = true;
  }
  const up = new THREE.Vector3(0, 1, 0);

  function freeSpot() {
    for (const [x, z] of [[2.7, 1.8], [3.5, 2.2], [0, 1.6], [0, 0]]) if (!blocked(solids, x, z, 0.28)) return [x, z];
    for (let x = -3.8; x <= 3.8; x += 0.4) for (let z = -3; z <= 3; z += 0.4) if (!blocked(solids, x, z, 0.28)) return [x, z];
    return [3.5, 2.2];
  }

  function discard(i) {
    scene.remove(i.ware.group);
    i.ware.group.traverse((o) => { if (o.isMesh && !Object.values(GEO).includes(o.geometry)) o.geometry.dispose(); });
  }
  function make({ item, x, z, turn }) {
    const taken = new Set(things.filter((o) => o.item === item).map((o) => o.n));
    let n = 0;
    while (taken.has(n)) n++;
    const i = { item, x, z, turn, n, ware: buildWare(item, { n, books: booksRead }) };
    i.ware.group.userData.thing = i;
    scene.add(i.ware.group);
    things.push(i);
    place(i);
    return i;
  }
  const round = (v) => Math.round(v * 20) / 20;
  function reach(i) {
    if (isWall(i)) {
      const lim = along(i) - WARES[i.item].size[0] / 2, u = clamp(round(onWall(i)), -lim, lim);
      [i.x, i.z] = fromWall(i.turn, u);
    } else {
      const a = area(i), hw = (a.x1 - a.x0) / 2, hd = (a.z1 - a.z0) / 2;
      i.x = clamp(round(i.x), -W + hw, W - hw);
      i.z = clamp(round(i.z), -D + hd, D - hd);
    }
    i.x = clamp(i.x, -4, 4);
    i.z = clamp(i.z, -3.2, 3.2);
  }

  function emptyPlace(item) {
    const i = { item, x: 0, z: 0, turn: 0 };
    if (isWall(i)) {
      for (const turn of [0, 1, 3, 2]) for (let k = 0; k < 40; k++) {
        const u = (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.2;
        i.turn = turn;
        [i.x, i.z] = fromWall(turn, u);
        if (fits(i, things)) return i;
      }
      return null;
    }
    const spots = [];
    for (let x = -4; x <= 4; x += 0.25) for (let z = -3.2; z <= 3.2; z += 0.25) spots.push([x, z]);
    // Furniture likes the back wall, small things the middle of the room.
    const far = ([x, z]) => (WARES[item].kind === 'solid' && item !== 'table' ? (z + 3.2) * 2 + Math.abs(x) * 0.4 : Math.hypot(x, z));
    if (WARES[item].kind === 'top') for (const o of things) if (WARES[o.item].high) spots.push([o.x - 0.2, o.z], [o.x + 0.3, o.z]);
    const onTop = ([x, z]) => (WARES[item].kind === 'top' && things.some((o) => WARES[o.item].high && cross(area({ item, x, z, turn: 0 }), area(o))) ? -50 : 0);
    for (const [x, z] of spots.sort((a, b) => far(a) + onTop(a) - far(b) - onTop(b))) {
      Object.assign(i, { x, z });
      reach(i);
      if (fits(i, things)) return i;
    }
    return null;
  }

  const frameMat = new THREE.LineBasicMaterial({ color: 0x6ee7b7, depthTest: false, transparent: true });
  const frame = new THREE.LineSegments(new THREE.EdgesGeometry(GEO.box), frameMat);
  frame.visible = false;
  frame.renderOrder = 9;
  scene.add(frame);
  function outline() {
    frame.visible = Boolean(chosen);
    if (!chosen) return;
    const [w, d] = WARES[chosen.item].size, wall = isWall(chosen), g = chosen.ware.group;
    const tall = wall ? d : { rug: 0.05, chair: 1, lamp: 1.8, shelf: 1.05, bookcase: 2.15, plant: 1.3, tent: 1.9, telescope: 1.5, piano: 1.25, fireplace: 1.3, candles: 0.3, cat: 0.4, aquarium: 1.15, armchair: 1.2, bed: 0.95, globe: 1.1 }[chosen.item] || 0.85;
    frame.scale.set(w + 0.05, tall, wall ? 0.16 : d + 0.05);
    frame.rotation.y = g.rotation.y;
    frame.position.set(0, wall ? 0 : tall / 2, wall ? 0.07 : 0).applyAxisAngle(up, g.rotation.y).add(g.position);
    frameMat.color.set(fits(chosen) ? 0x6ee7b7 : 0xff5a5a);
  }
  function choose(i) {
    if (chosen === i) return;
    if (chosen && !fits(chosen)) back();
    chosen = i;
    if (i) i.good = { x: i.x, z: i.z, turn: i.turn };
    outline();
    onSelect?.(i ? i.item : null);
  }
  function back() {
    Object.assign(chosen, chosen.good);
    place(chosen);
    settle();
    outline();
  }

  // --- People ---
  const remotes = new Map(), names = new Map(), bubbles = new Set();
  let avatar = null;
  const people = () => [...remotes.values(), ...(avatar ? [avatar] : [])];
  const shadowed = (root) => root.traverse((o) => { if (o.isMesh && o.material !== outlineMaterial && o.material !== shadowMaterial) o.castShadow = true; });
  function nameTag(id, text, mine) {
    const el = document.createElement('div');
    el.className = `h3-label ${mine ? 'mine' : 'walker'}`;
    el.append(Object.assign(document.createElement('b'), { textContent: text }));
    labels.append(el);
    names.set(id, el);
  }
  function walker(info) {
    let r = remotes.get(info.id);
    if (r) { r.wear(info.gear); return r.target(info); }
    r = new Remote(info);
    r.solids = solids;
    shadowed(r.root);
    remotes.set(info.id, r);
    scene.add(r.root);
    nameTag(info.id, info.name);
  }
  function unwalk(id) {
    const r = remotes.get(id);
    if (!r) return;
    scene.remove(r.root);
    remotes.delete(id);
    names.get(id)?.remove();
    names.delete(id);
    for (const b of bubbles) if (b.actor === r) { b.el.remove(); bubbles.delete(b); }
  }

  // --- Camera and touch ---
  const view = { yaw: 0.62, pitch: 0.62, dist: 13 }, goal = { ...view };
  let fit = 13, width = 1, height = 1;
  // How far the camera must stand for every corner of the room to be in the picture.
  const from = new THREE.Vector3(Math.sin(view.yaw) * Math.cos(view.pitch), Math.sin(view.pitch), Math.cos(view.yaw) * Math.cos(view.pitch));
  const across = new THREE.Vector3(Math.cos(view.yaw), 0, -Math.sin(view.yaw)), above = new THREE.Vector3().crossVectors(from, across);
  function wholeRoom(halfW, halfH) {
    let far = 0;
    for (const [x, y, z] of [[-W, 0, D], [W, 0, D], [W, 0, -D], [-W, 2.4, -D], [-W, 2.2, D], [W, 2.2, -D]]) {
      const p = new THREE.Vector3(x, y - LOOK, z);
      far = Math.max(far, p.dot(from) + Math.max(Math.abs(p.dot(across)) / halfW, Math.abs(p.dot(above)) / halfH));
    }
    return far;
  }
  function resize() {
    width = Math.max(1, container.clientWidth);
    height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const next = clamp(wholeRoom(half * Math.max(camera.aspect, 0.86), half) * 0.94, 9, 26);
    goal.dist = clamp(goal.dist * (next / fit), 5, next * 1.25);
    fit = next;
  }
  const ray = new THREE.Raycaster(), point = new THREE.Vector2(), hit = new THREE.Vector3();
  const ground = new THREE.Plane(up, 0);
  const aim = (e) => {
    const r = canvas.getBoundingClientRect();
    point.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(point, camera);
  };
  function thingAt(e) {
    aim(e);
    const list = things.filter((i) => !isWall(i) || walls[i.turn].visible).map((i) => i.ware.group);
    let o = ray.intersectObjects(list, true)[0]?.object;
    while (o && !o.userData.thing) o = o.parent;
    return o?.userData.thing || null;
  }
  const wallPlanes = [0, 1, 2, 3].map((turn) => new THREE.Plane(new THREE.Vector3(0, 0, 1).applyAxisAngle(up, turn * HALF_TURN), turn % 2 ? W : D));
  // The visible wall under the finger and the position along it.
  function wallAt() {
    for (let turn = 0; turn < 4; turn++) {
      if (!walls[turn].visible || !ray.ray.intersectPlane(wallPlanes[turn], hit)) continue;
      const u = onWall({ x: hit.x, z: hit.z, turn });
      if (Math.abs(u) <= (turn % 2 ? D : W) + 0.3 && hit.y > -0.5 && hit.y < H + 1) return { turn, u };
    }
    return null;
  }
  const fingers = new Map();
  let moved = 0, pinch = 0, drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = 0;
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()];
      pinch = Math.hypot(a.x - b.x, a.y - b.y);
      drag = null;
      return;
    }
    if (!editing) return;
    const i = thingAt(e);
    if (!i) return;
    choose(i);
    if (isWall(i)) { const at = wallAt(); drag = { du: at && at.turn === i.turn ? onWall(i) - at.u : 0 }; }
    else if (ray.ray.intersectPlane(ground, hit)) drag = { dx: i.x - hit.x, dz: i.z - hit.z };
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = fingers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) goal.dist = clamp(goal.dist * (pinch / d), 4.5, fit * 1.25);
      pinch = d;
      moved = 99;
      return;
    }
    moved += Math.abs(dx) + Math.abs(dy);
    if (!drag) {
      goal.yaw -= dx * 0.007;
      goal.pitch = clamp(goal.pitch + dy * 0.005, 0.2, 1.35);
      return;
    }
    if (moved < 6) return;
    aim(e);
    if (isWall(chosen)) {
      const at = wallAt();
      if (!at) return;
      chosen.turn = at.turn;
      [chosen.x, chosen.z] = fromWall(at.turn, at.u + drag.du);
    } else if (ray.ray.intersectPlane(ground, hit)) Object.assign(chosen, { x: hit.x + drag.dx, z: hit.z + drag.dz });
    reach(chosen);
    place(chosen);
    outline();
  });
  function drop() {
    if (!drag) return;
    drag = null;
    if (!fits(chosen)) return back();
    if (chosen.x === chosen.good.x && chosen.z === chosen.good.z && chosen.turn === chosen.good.turn) return;
    chosen.good = { x: chosen.x, z: chosen.z, turn: chosen.turn };
    settle();
    outline();
    onChange?.();
  }
  const release = (e) => {
    if (!fingers.delete(e.pointerId)) return;
    if (fingers.size < 2) pinch = 0;
    drop();
    if (moved < 8 && e.type === 'pointerup' && !fingers.size) tap(e);
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); goal.dist = clamp(goal.dist * (1 + e.deltaY * 0.0012), 4.5, fit * 1.25); }, { passive: false });
  const mark = add(scene, GEO.marker, new THREE.MeshBasicMaterial({ color: 0xf2b85b, transparent: true, opacity: 0, depthWrite: false }), [0, 0.03, 0], 0.45, [HALF_TURN, 0, 0]);
  function tap(e) {
    if (editing) { if (!thingAt(e)) choose(null); return; }
    const i = thingAt(e);
    aim(e);
    const who = people().find((a) => ray.intersectObject(a.root, true).length);
    if (who) return who.poke();
    if (i?.ware.poke) i.ware.poke();
    else if (i) onTap?.(i.item);
    if (!avatar || !ray.ray.intersectPlane(ground, hit)) return;
    const p = avatar.root.position, x = clamp(hit.x, -W + 0.3, W - 0.3), z = clamp(hit.z, -D + 0.3, D - 0.3);
    if (blocked(solids, x, z, 0.27)) return;
    const way = findWay(solids, [p.x, p.z], [x, z]);
    if (!way) return;
    avatar.go(way);
    mark.position.set(x, 0.03, z);
    mark.material.opacity = 0.9;
  }
  const keys = new Set();
  const typing = () => document.activeElement?.matches?.('input, textarea, select');
  const keydown = (e) => {
    if (typing() || e.ctrlKey || e.metaKey || e.altKey || !document.querySelector('#menu').hidden) return;
    if (/^(Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(e.code)) { keys.add(e.code); e.preventDefault(); }
  };
  const keyup = (e) => keys.delete(e.code);
  const blur = () => keys.clear();
  addEventListener('keydown', keydown);
  addEventListener('keyup', keyup);
  addEventListener('blur', blur);

  // --- Drawing ---
  const spot = new THREE.Vector3(), sent = {};
  function tag(el, actor, lift = 0.5) {
    actor.headPosition(spot);
    spot.y += lift;
    spot.project(camera);
    el.style.transform = `translate(${(((spot.x + 1) / 2) * width).toFixed(1)}px, ${(((1 - spot.y) / 2) * height).toFixed(1)}px) translate(-50%, -100%)`;
  }
  function step(dt, t) {
    if (avatar) {
      const down = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0);
      const f = editing ? 0 : down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown'), r = editing ? 0 : down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft');
      const k = Math.hypot(f, r) || 1, sy = Math.sin(view.yaw), cy = Math.cos(view.yaw);
      avatar.input.x = (-sy * f + cy * r) / k;
      avatar.input.z = (-cy * f - sy * r) / k;
      avatar.update(dt, t);
      const p = avatar.root.position;
      if (Math.abs(p.x - sent.x) > 0.02 || Math.abs(p.z - sent.z) > 0.02 || Math.abs(avatar.yaw - sent.yaw) > 0.06 || sent.x === undefined) {
        Object.assign(sent, { x: p.x, z: p.z, yaw: avatar.yaw });
        onMove?.({ ...sent });
      }
    }
    for (const r of remotes.values()) r.update(dt, t);
    for (const i of things) i.ware.tick?.(t, dt);
    for (const l of lights) if (l.userData.flicker) l.intensity = l.userData.k * (night ? 9 : 2) * (0.85 + Math.sin(t * 7.3) * 0.08 + Math.sin(t * 13.7) * 0.06);
    mark.material.opacity = Math.max(0, mark.material.opacity - dt * (avatar?.dest ? 0.3 : 2.5));
    const k = 1 - Math.exp(-dt * 7);
    for (const n of ['yaw', 'pitch', 'dist']) view[n] = lerp(view[n], goal[n], k);
    const cp = Math.cos(view.pitch);
    camera.position.set(Math.sin(view.yaw) * cp * view.dist, LOOK + Math.sin(view.pitch) * view.dist, Math.cos(view.yaw) * cp * view.dist);
    camera.lookAt(0, LOOK, 0);
    const { x, z } = camera.position;
    [z > -D, x > -W, z < D, x < W].forEach((on, turn) => {
      if (walls[turn].visible === on) return;
      walls[turn].visible = on;
      dirty = true;
    });
    for (const i of things) if (isWall(i)) i.ware.group.visible = walls[i.turn].visible;
    camera.updateMatrixWorld();
    for (const [id, el] of names) tag(el, id === 'me' ? avatar : remotes.get(id));
    for (const b of bubbles) if (t > b.until) { b.el.remove(); bubbles.delete(b); } else tag(b.el, b.actor);
  }

  let raf = 0, last = 0, clock = 0, shadowAt = 0, gone = false;
  const awake = () => !gone && !document.hidden;
  const quality = watchQuality(renderer, resize);
  const resting = () => small && !fingers.size && !keys.size && !avatar?.dest && ![...remotes.values()].some((r) => r.v > 0.1);
  function loop(now) {
    raf = 0;
    if (!awake()) return;
    raf = requestAnimationFrame(loop);
    const gap = last ? now - last : 16, least = resting() ? 30 : 14;
    if (last && gap < least) return;
    last = now;
    quality.frame(gap, least);
    const dt = Math.min(0.05, gap / 1000);
    clock += dt;
    step(dt, clock);
    if (dirty || (now - shadowAt > 60 && people().some((a) => a.v > 0.05 || a.joy > 0))) {
      dirty = false;
      shadowAt = now;
      renderer.shadowMap.needsUpdate = true;
    }
    renderer.render(scene, camera);
  }
  function kick() {
    if (awake() && !raf) { last = 0; raf = requestAnimationFrame(loop); }
  }
  const sizes = new ResizeObserver(() => { resize(); if (awake()) renderer.render(scene, camera); });
  sizes.observe(container);
  const themes = new MutationObserver(() => { applyTheme(); settle(); });
  themes.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  document.addEventListener('visibilitychange', kick);
  resize();
  view.dist = goal.dist = fit;
  applyTheme();

  return {
    stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, step: quality.step }),
    set({ wall, floor, items, books }) {
      choose(null);
      if (items) {
        for (const i of things) discard(i);
        things = [];
        booksRead = books ?? booksRead;
        for (const i of items) if (WARES[i.item]) make(i);
        settle();
      }
      if (wall) wallMat.color.set(WALLS[wall] ?? WALLS.cream);
      if (floor) {
        floorMat.map?.dispose();
        floorMat.map = floorTexture(floor);
        floorMat.needsUpdate = true;
      }
      kick();
    },
    items: () => things.map(({ item, x, z, turn }) => ({ item, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, turn })),
    edit(on) {
      editing = on;
      choose(null);
      container.classList.toggle('editing', on);
      if (on) avatar?.go([]);
    },
    add(item) {
      const at = emptyPlace(item);
      if (!at) return false;
      const i = make(at);
      settle();
      choose(i);
      outline();
      onChange?.();
      return true;
    },
    rotate() {
      if (!chosen) return false;
      const was = { x: chosen.x, z: chosen.z, turn: chosen.turn };
      for (let k = 1; k < 4; k++) {
        const turn = (was.turn + k) % 4;
        if (isWall(chosen)) { const u = onWall(chosen); chosen.turn = turn; [chosen.x, chosen.z] = fromWall(turn, u); } else Object.assign(chosen, { ...was, turn });
        reach(chosen);
        if (!fits(chosen)) continue;
        chosen.good = { x: chosen.x, z: chosen.z, turn };
        place(chosen);
        settle();
        outline();
        onChange?.();
        return true;
      }
      Object.assign(chosen, was);
      return false;
    },
    remove() {
      if (!chosen) return;
      const i = chosen;
      chosen = null;
      discard(i);
      things = things.filter((o) => o !== i);
      settle();
      outline();
      onSelect?.(null);
      onChange?.();
    },
    enter(info) {
      if (avatar) return;
      avatar = new Avatar(info.character, info.name, solids);
      avatar.crowd = people;
      avatar.wear(info.gear);
      avatar.place(...freeSpot(), -HALF_TURN);
      shadowed(avatar.root);
      scene.add(avatar.root);
      nameTag('me', info.label, true);
      kick();
    },
    walker, unwalk,
    walkers(list) {
      const ids = new Set(list.map((w) => w.id));
      for (const id of [...remotes.keys()]) if (!ids.has(id)) unwalk(id);
      for (const w of list) walker(w);
    },
    resend() { sent.x = undefined; },
    wear(id, gear) { (id === 'me' ? avatar : remotes.get(id))?.wear(gear); },
    sticker(id, html) {
      const actor = id === 'me' ? avatar : remotes.get(id);
      if (!actor) return false;
      for (const b of bubbles) if (b.actor === actor) { b.el.remove(); bubbles.delete(b); }
      const el = document.createElement('div');
      el.className = 'h3-sticker';
      el.innerHTML = html;
      labels.append(el);
      bubbles.add({ el, actor, until: clock + 3.4 });
      actor.poke();
      return true;
    },
    dispose() {
      gone = true;
      cancelAnimationFrame(raf);
      sizes.disconnect();
      themes.disconnect();
      document.removeEventListener('visibilitychange', kick);
      removeEventListener('keydown', keydown);
      removeEventListener('keyup', keyup);
      removeEventListener('blur', blur);
      for (const i of things) discard(i);
      labels.replaceChildren();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
