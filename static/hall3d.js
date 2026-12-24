import * as THREE from '/vendor/three.module.min.js';
import { BACK_Z, CAT_SPOTS, DOOR, EAST_X, FRONT_LANE, FRONT_Z, GARDEN_CAT_SPOTS, HALF_W, INSIDE, LIBRARIAN_SPOTS, SEATS, VISITORS, VISITOR_SPOTS, WING_FRONT, blocked, lanePoint, routeTo } from './scene/layout.js';
import { GEO, THEMES, add, applyLook, approach, clamp, lerp, outlineMaterial, pick, rand, shadowMaterial, tr, turn } from './scene/kit.js';
import { CATS, buildCharacter } from './scene/characters.js';
import { Avatar, Librarian, Pet, Reader, Remote, Visitor, Walker } from './scene/actors.js';
import { buildRoom } from './scene/room.js';
import { watchQuality } from './scene/quality.js';
import { MY_SHELF_BOOKS, buildMyShelf } from './scene/myshelf.js';
import { buildSeasons, seasonOf } from './scene/seasons.js';
export { MY_SHELF_BOOKS };
export { SEAT_KINDS } from './scene/layout.js';

export function mount(container, labels, { onSelect, onMove, onSeat, onNear, onArrive, onShelf } = {}) {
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
  renderer.shadowMap.autoUpdate = false;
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
  Walker.prototype.solids = refs.solid;
  const seasons = buildSeasons(scene, refs);
  const myShelf = buildMyShelf(scene, refs, () => kick());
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
    v.mates = visitors;
    v.onSay = (who, kind) => say(who, kind);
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
  for (const cat of pets) {
    cat.pickVisit = () => {
      const seated = [...readers.values()].filter((r) => r.seated && !r.leaving && !r.strolling && r.root.position.distanceTo(cat.root.position) < 14);
      if (!seated.length) return null;
      const s = pick(seated).seat;
      const p = [s.stand[0] + rand(-0.35, 0.35), s.stand[1] + rand(-0.2, 0.2)];
      const via = !blocked(refs.solid, p[0], p[1], 0.15) && lanePoint(refs.solid, p);
      return via ? { p, via, face: Math.atan2(s.x - p[0], s.z - p[1]), act: 'cuddle' } : null;
    };
  }
  // People notice someone walking past: they look up, and now and then say hello.
  let noticeAt = 0;
  function lookAround(t) {
    if (t < noticeAt) return;
    noticeAt = t + 0.25;
    const movers = [...readers.values(), ...remotes.values()].filter((a) => a.root.visible && a.v > 0.4);
    for (const n of [librarian, ...visitors]) {
      if (n.partner || n.away || (n.glimpse && t < n.glimpse.until)) continue;
      if (n.glimpse) {
        if (n.attend === n.glimpse.at) n.attend = null;
        n.glimpse = null;
      }
      if (n.attend || t < (n.glimpsed ?? 0)) continue;
      const m = movers.find((a) => a.root.position.distanceTo(n.root.position) < 1.9);
      if (!m) continue;
      n.attend = m.root.position;
      n.glimpse = { at: m.root.position, until: t + 1.6 };
      n.glimpsed = t + rand(6, 14);
      if (Math.random() < 0.25) say(n, `${kindOf(n)}Hi`);
    }
  }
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
        r.crowd = walkersNearby;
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
      r.wear(info.gear);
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
      if (raycaster.intersectObject(myShelf.group, true).length) onShelf?.();
      else if (raycaster.intersectObjects(refs.fire, true).length) flare = 1;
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
  let cost = 0;
  let calm = false;
  let shadowAt = 0;
  const still = () => !avatar && !pointers.size && !keys.size && Math.abs(goal.yaw - view.yaw) + Math.abs(goal.dist - view.dist) < 0.02;
  // Behind an open book the hall needs few frames; a phone also rests while nobody moves the camera.
  const frameGap = () => (calm ? 60 : small && still() ? 30 : 14);
  const quality = watchQuality(renderer, resize);
  function loop(now) {
    frame = 0;
    if (!running()) return;
    if (last && now - last < frameGap()) {
      frame = requestAnimationFrame(loop);
      return;
    }
    const gap = last ? now - last : 0;
    const dt = Math.min(calm ? 0.1 : 0.05, gap ? gap / 1000 : 0.016);
    last = now;
    if (now - shadowAt > 60) {
      shadowAt = now;
      renderer.shadowMap.needsUpdate = true;
    }
    elapsed += dt;
    // A new resolution clears the canvas, so it is set before drawing.
    if (!calm && gap) quality.frame(gap, frameGap());
    const began = performance.now();
    step(dt, elapsed);
    renderer.render(scene, camera);
    cost += (performance.now() - began - cost) * 0.1;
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
      if (d < 2 && !n.partner) n.attend = ap;
      else if (n.attend === ap) n.attend = null;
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
    lookAround(t);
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
  const ro = new ResizeObserver(() => {
    resize();
    if (running()) renderer.render(scene, camera);
  });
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
    if (r) {
      r.wear(info.gear);
      return r.target(info);
    }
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
    stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, ratio: renderer.getPixelRatio(), ms: +cost.toFixed(1) }),
    sync,
    walk(info) {
      if (!info) return stopWalk();
      if (avatar) return;
      avatar = new Avatar(info.character, info.name, refs.solid);
      avatar.crowd = walkersNearby;
      avatar.wear(info.gear);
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
      shadowAt = 0;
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
    myShelf: myShelf.fill,
    wear(id, gear) {
      const actor = id === 'me' ? avatar : readers.get(id) || remotes.get(id);
      actor?.wear(gear);
      kick();
    },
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
    calm(on) {
      calm = on;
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
