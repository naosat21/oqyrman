import * as THREE from '/vendor/three.module.min.js';
import { DOOR, INSIDE, OUTSIDE, READER_SPEED, SEATS, SIT_Y, STAND_Y, approachSeat, blocked, departSeat, lanePath, lanePoint, routeTo } from './layout.js';
import { BOOK_COLORS, approach, clamp, ease, hash, lerp, pick, rand, turn } from './kit.js';
import { buildCat, buildCharacter } from './characters.js';
import { dress } from './gear.js';
import { canStand, clearFor, sidestep, straighten } from './motion.js';

export class Walker {
  constructor(character, speed) {
    this.c = character;
    this.root = character.root;
    this.speed = speed;
    this.yaw = 0;
    this.path = [];
    this.then = null;
    this.tween = null;
    this.st = { sit: 0, walk: 0, phase: 0, read: 0, sleep: 0, reach: 0, run: 0, carry: 0, talk: 0 };
    this.v = 0;
    this.pace = 0;
    this.heading = null;
    this.spin = 0;
    this.stride = 9;
    this.stuck = 0;
    this.ghost = 0;
    this.seed = Math.random() * 100;
    this.blinkAt = rand(1, 4);
    this.flipAt = rand(2, 6);
    this.flip = 1;
    this.lookAt = rand(1, 5);
    this.look = 0;
    this.lookTarget = 0;
    this.glance = 0;
    this.glanceTarget = 0;
    this.twitchAt = rand(2, 6);
    this.twitch = 0;
    this.twitchEar = 0;
  }

  place(x, z, yaw) {
    this.root.position.set(x, 0, z);
    this.yaw = yaw;
  }

  walkTo(points, then) {
    this.tween = null;
    const p = this.root.position;
    this.path = straighten(this.solids, [p.x, p.z], points).map(([x, z]) => new THREE.Vector3(x, 0, z));
    this.then = then || null;
    this.stuck = 0;
  }

  tweenTo(to, duration, then) {
    this.path = [];
    this.tween = {
      t: 0, duration, then,
      from: { x: this.root.position.x, z: this.root.position.z, yaw: this.yaw, sit: this.st.sit },
      to: { x: to.x ?? this.root.position.x, z: to.z ?? this.root.position.z, yaw: to.yaw ?? this.yaw, sit: to.sit ?? this.st.sit },
    };
  }

  move(dt) {
    const pos = this.root.position;
    let moving = false;
    if (this.tween) {
      const tw = this.tween;
      tw.t += dt;
      const k = ease(Math.min(1, tw.t / tw.duration));
      pos.x = lerp(tw.from.x, tw.to.x, k);
      pos.z = lerp(tw.from.z, tw.to.z, k);
      this.yaw = turn(tw.from.yaw, tw.to.yaw, k);
      this.st.sit = lerp(tw.from.sit, tw.to.sit, k);
      if (tw.t >= tw.duration) {
        this.tween = null;
        tw.then?.();
      }
    } else if (this.path.length) {
      moving = this.followPath(dt);
    }
    if (!moving) this.pace = 0;
    return moving;
  }

  followPath(dt) {
    const pos = this.root.position;
    const target = this.path[0], after = this.path[1];
    const dx = target.x - pos.x, dz = target.z - pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.03 || (after && dist < 0.4 && clearFor(this.solids || [], [pos.x, pos.z], [after.x, after.z]))) {
      this.path.shift();
      if (!this.path.length) {
        const then = this.then;
        this.then = null;
        this.heading = null;
        then?.();
      }
      return true;
    }
    const fx = dx / dist, fz = dz / dist;
    this.ghost = Math.max(0, this.ghost - dt);
    const others = this.crowd && !this.ghost && dist > 0.45 ? this.crowd() : null;
    const { side, slow } = others ? sidestep(this, others, fx, fz) : { side: 0, slow: 1 };
    // Ease the heading instead of snapping to it, but aim straight at a point that is about to be reached.
    const h = this.heading ||= { x: Math.sin(this.yaw), z: Math.cos(this.yaw) };
    const k = dist < 0.4 ? 1 : 1 - Math.exp(-dt * 8);
    h.x += (fx - fz * side - h.x) * k;
    h.z += (fz + fx * side - h.z) * k;
    const len = Math.hypot(h.x, h.z) || 1;
    const facing = Math.max(0.3, (h.x * fx + h.z * fz) / len);
    const brake = after || this.flow ? Infinity : Math.sqrt(2 * 2.2 * dist) + 0.12;
    const wish = Math.min(this.speed * slow * facing, brake);
    this.pace = approach(this.pace, wish, dt * (wish > this.pace ? 3.2 : 6));
    const step = Math.min(dist, this.pace * dt);
    let nx = pos.x + (h.x / len) * step, nz = pos.z + (h.z / len) * step;
    if (!canStand(this.solids, nx, nz)) {
      nx = pos.x + fx * step;
      nz = pos.z + fz * step;
      const docking = !after && dist < 1.2;
      if (!docking && !canStand(this.solids, nx, nz) && canStand(this.solids, pos.x, pos.z) && this.detour(target)) return true;
    }
    pos.x = nx;
    pos.z = nz;
    this.yaw = turn(this.yaw, Math.atan2(h.x, h.z), 1 - Math.exp(-dt * 10));
    this.watchProgress(dt, dist);
    return true;
  }

  // Stepping aside may leave furniture between the walker and the next point: plan the way around it again.
  detour(target) {
    const p = this.root.position;
    const route = routeTo(this.solids, [p.x, p.z], [target.x, target.z]);
    if (route.length < 2 || target.detoured) return false;
    const points = route.map(([x, z]) => new THREE.Vector3(x, 0, z));
    points[points.length - 1] = target;
    target.detoured = true;
    this.path.splice(0, 1, ...points);
    this.heading = null;
    return true;
  }

  // Two people blocking each other in a narrow aisle would wait forever: after a moment one just squeezes past.
  watchProgress(dt, dist) {
    this.stuck += dt;
    if (this.stuck < 1.4) return;
    if (this.stuckAt === this.path[0] && this.stuckDist - dist < 0.3) this.ghost = 1.6;
    this.stuckAt = this.path[0];
    this.stuckDist = dist;
    this.stuck = 0;
  }

  update(dt, t) {
    const p = this.root.position, x = p.x, z = p.z, yaw = this.yaw, st = this.st;
    this.move(dt);
    // Steps follow the ground actually covered, so feet do not slide at any speed.
    const went = Math.min(0.5, Math.hypot(p.x - x, p.z - z));
    const smooth = 1 - Math.exp(-dt * 12);
    this.v = lerp(this.v, Math.min(6, went / Math.max(dt, 1e-3)), smooth);
    this.spin = lerp(this.spin, clamp(turn(0, this.yaw - yaw, 1) / Math.max(dt, 1e-3), -6, 6), smooth);
    const shuffle = clamp(Math.abs(this.spin) / 5, 0, 0.4) * (1 - st.sit);
    st.walk = approach(st.walk, Math.max(shuffle, clamp(this.v / 0.75, 0, 1)) * (1 - st.sit), dt * 6);
    st.run = approach(st.run, clamp((this.v - 2.5) / 1.2, 0, 1), dt * 4);
    st.phase += went * this.stride * (1 - st.run * 0.25) + Math.abs(this.spin) * shuffle * dt * 2;
    this.root.rotation.y = this.yaw;
    this.pose(dt, t);
    if (this.joy > 0) {
      this.joy = Math.max(0, this.joy - dt * 1.4);
      const k = 1 - this.joy;
      this.root.position.y = Math.sin(Math.min(1, k * 2) * Math.PI) * 0.22 * (1 - this.st.sit * 0.7);
      if (this.c.arms) this.c.arms[1].rotation.z -= Math.sin(k * Math.PI * 6) * 0.5 * this.joy + this.joy * 1.6;
    } else if (this.root.position.y) {
      this.root.position.y = 0;
    }
  }

  poke() {
    this.joy = 1;
  }

  pose(dt, t) {
    const c = this.c, st = this.st;
    const swing = Math.sin(st.phase) * (0.6 + 0.35 * st.run) * st.walk;
    const breathe = Math.sin(t * 2.1 + this.seed) * (st.sleep ? 0.012 : 0.006);
    c.hips.position.y = lerp(STAND_Y, this.sitY ?? SIT_Y, st.sit) + Math.abs(Math.cos(st.phase)) * (0.03 + 0.05 * st.run) * st.walk + breathe;
    c.hips.position.x = Math.sin(st.phase) * 0.014 * st.walk * (1 - st.run);
    c.hips.position.z = -0.1 * st.sit;
    c.legs[0].rotation.x = lerp(swing, -1.45, st.sit);
    c.legs[1].rotation.x = lerp(-swing, -1.45, st.sit);
    const hold = Math.max(st.read, st.carry * 0.8, c.stack ? 1 : 0);
    const chat = st.talk * (1 - hold);
    const reach = Math.sin(st.reach * Math.PI) * 2.3;
    c.arms[0].rotation.set(lerp(-swing * 0.8, -1.2, hold), 0, lerp(-0.12 - 0.3 * st.run, 0.42, hold));
    c.arms[1].rotation.set(lerp(swing * 0.8, -1.2, hold) - reach - chat * (0.9 + Math.sin(t * 5 + this.seed) * 0.35), 0, lerp(0.12 + 0.3 * st.run, -0.42, hold) + chat * Math.sin(t * 3.1) * 0.25);
    this.lookAt -= dt;
    if (this.lookAt <= 0) {
      this.lookAt = rand(2.5, 7);
      this.lookTarget = Math.random() < 0.4 ? 0 : rand(-0.6, 0.6);
      this.glanceTarget = st.read > 0.5 && Math.random() < 0.35 ? 1 : 0;
    }
    if (this.attend) {
      const p = this.root.position;
      this.lookTarget = clamp(turn(0, Math.atan2(this.attend.x - p.x, this.attend.z - p.z) - this.yaw, 1), -1.1, 1.1);
      this.glanceTarget = 1;
    }
    c.hips.rotation.x = 0.06 * st.walk + 0.13 * st.run;
    c.hips.rotation.y = Math.sin(st.phase) * 0.07 * st.walk;
    c.hips.rotation.z = -clamp(this.spin * 0.035, -0.14, 0.14) * st.walk * (0.5 + st.run);
    const awake = 1 - st.sleep;
    this.look = approach(this.look, this.lookTarget * awake * (1 - st.walk * (this.attend ? 0.2 : 0.6)), dt * (this.attend ? 3 : 1.4));
    this.glance = approach(this.glance, this.glanceTarget * awake, dt * 1.8);
    const reading = st.read * (1 - this.glance * 0.85);
    c.head.rotation.x = 0.22 * reading * awake - 0.08 * this.glance + 0.35 * st.sleep;
    c.head.rotation.y = this.look * (0.35 + 0.65 * (1 - reading)) + clamp(this.spin * 0.09, -0.4, 0.4) * st.walk - Math.sin(st.phase) * 0.05 * st.walk;
    c.head.rotation.z = 0.25 * st.sleep + Math.sin(t * 0.7 + this.seed) * 0.04 * awake;
    for (const b of c.brows) b.position.y = 0.112 + this.glance * 0.012;
    this.twitchAt -= dt;
    if (this.twitchAt <= 0) {
      this.twitchAt = rand(2.5, 7);
      this.twitch = 1;
      this.twitchEar = Math.floor(Math.random() * Math.max(1, c.ears.length));
    }
    this.twitch = Math.max(0, this.twitch - dt * 3.5);
    c.ears.forEach((e, i) => { e.rotation.x = e.userData.rx + (i === this.twitchEar ? Math.sin(this.twitch * Math.PI * 3) * 0.35 * this.twitch : 0); });
    c.body.scale.y = 0.27 * (1 + breathe * 2);
    this.blinkAt -= dt;
    if (this.blinkAt < -0.12) this.blinkAt = rand(2, 5);
    c.eyes.scale.y = st.sleep > 0.5 || this.blinkAt < 0 ? 0.12 : 1;
    const shown = Math.max(st.read, st.carry);
    c.book.visible = shown > 0.35;
    c.book.scale.setScalar(clamp((shown - 0.35) / 0.65, 0.01, 1));
    const hug = st.carry * (1 - st.read);
    c.book.position.set(0, lerp(0.36, 0.24, hug), lerp(0.3, 0.27, hug));
    c.book.rotation.x = lerp(-0.95, -1.75, hug);
    if (st.read > 0.9 && st.sleep < 0.5) {
      this.flipAt -= dt;
      if (this.flipAt <= 0) {
        this.flip = 0;
        this.flipAt = rand(3, 7);
      }
    }
    this.flip = Math.min(1, this.flip + dt * 1.6);
    c.page.rotation.z = 0.18 + (Math.PI - 0.36) * ease(this.flip);
    if (this.flip >= 1) c.page.rotation.z = 0.18;
    for (let i = 0; i < c.flames.length; i++) {
      const f = c.flames[i];
      if (f.userData.ember) {
        f.scale.setScalar(f.userData.base * (0.75 + 0.25 * Math.sin(t * 5 + i * 2.3)));
        continue;
      }
      f.scale.y = f.userData.base * (1 + 0.12 * Math.sin(t * 9 + i * 1.7) + 0.06 * Math.sin(t * 23 + i));
      f.rotation.z = f.userData.rz + 0.07 * Math.sin(t * 6 + i * 2.1);
    }
    for (const s of c.sway) s.rotation.z = Math.sin(t * 1.6 + this.seed) * 0.18;
    if (c.tail) c.tail.rotation.y = Math.sin(t * 2.2 + this.seed) * 0.35;
  }

  wear(gear) {
    dress(this.c, gear);
  }

  headPosition(out) {
    return this.c.head.getWorldPosition(out);
  }
}

export class Wanderer extends Walker {
  constructor(character, speed, spots, start) {
    super(character, speed);
    this.spots = spots;
    this.spot = start;
    const s = spots[start];
    this.place(s.p[0], s.p[1], s.face);
    this.wait = rand(1, 4);
    this.act = null;
  }

  update(dt, t) {
    if (this.act) this.act(dt);
    else if (!this.path.length && !this.tween) {
      this.wait -= dt;
      if (this.wait <= 0) this.go();
    }
    super.update(dt, t);
  }

  go() {
    this.moveTo(this.choose(this.spots.map((_, i) => i)));
  }

  // Nearby places are likelier than ones across the hall, and recently visited ones are skipped.
  choose(options, liking = () => 1) {
    const recent = this.recent ||= [];
    const fresh = options.filter((i) => i !== this.spot && !recent.includes(i));
    const list = fresh.length ? fresh : options.filter((i) => i !== this.spot);
    const p = this.root.position;
    const weights = list.map((i) => {
      const [x, z] = this.spots[i].p;
      return liking(this.spots[i]) / (1.5 + Math.hypot(x - p.x, z - p.z) * 0.35);
    });
    let left = Math.random() * weights.reduce((a, b) => a + b, 0);
    const next = list[weights.findIndex((w) => (left -= w) <= 0)] ?? list[list.length - 1];
    recent.push(next);
    if (recent.length > 4) recent.shift();
    return next;
  }

  moveTo(next) {
    const current = this.at || this.spots[this.spot];
    const target = typeof next === 'number' ? this.spots[next] : next;
    if (typeof next === 'number') this.spot = next;
    this.at = target;
    const start = current.via || current.p;
    const end = target.via || target.p;
    const route = [];
    if (current.via) route.push(current.via);
    route.push(...lanePath(start, end));
    if (target.via) route.push(target.p);
    this.leaveSpot();
    this.walkTo(route, () => this.tweenTo({ yaw: target.face }, 0.5, () => this.arrive(target)));
  }

  leaveSpot() {}

  arrive() {
    this.wait = rand(4, 9);
  }
}

export class Librarian extends Wanderer {
  go() {
    const visit = this.visits > 0 && Math.random() < 0.3 && this.pickVisit?.();
    if (!visit) return super.go();
    this.visits -= 1;
    this.moveTo(visit);
  }

  arrive(spot) {
    if (spot.act === 'care') {
      this.onCare?.();
      this.wait = rand(2, 4);
      return;
    }
    if (spot.act !== 'shelf') {
      this.wait = rand(6, 12);
      return;
    }
    let time = 0;
    const total = 2.4;
    this.act = (dt) => {
      time += dt;
      const k = (time % 1.2) / 1.2;
      this.st.reach = k;
      if (time >= total) {
        this.st.reach = 0;
        this.act = null;
        this.wait = rand(1.5, 4);
      }
    };
  }
}

const TRAITS = {
  owl: { read: 1.7, pace: 0.85, social: 0.3 },
  fox: { read: 0.7, pace: 1.2, social: 0.75 },
  leaf: { read: 1, pace: 0.95, social: 0.3 },
  cat: { read: 1.3, pace: 0.9, social: 0.35 },
  leopard: { read: 0.9, pace: 1.1, social: 0.5 },
  flame: { read: 0.8, pace: 1.15, social: 0.8 },
};

export class Visitor extends Librarian {
  constructor(kind, seed, spots, taken) {
    const start = pick(spots.map((_, i) => i).filter((i) => spots[i].act !== 'sit' && !taken.has(i)));
    super(buildCharacter(kind, BOOK_COLORS[seed % BOOK_COLORS.length], seed), rand(0.95, 1.1) * (TRAITS[kind]?.pace ?? 1), spots, start);
    this.traits = TRAITS[kind] || TRAITS.leaf;
    this.carrying = false;
    this.finished = false;
    this.partner = null;
    taken.add(start);
    this.taken = taken;
    this.reading = false;
    this.seatedAt = null;
    this.wait = rand(0.5, 6);
    this.stays = Math.floor(rand(3, 8));
    this.away = 0;
  }

  go() {
    if (this.away) return;
    if (this.seatedAt) {
      const s = this.seatedAt;
      this.seatedAt = null;
      this.reading = false;
      this.finished = true;
      this.tweenTo({ x: s.p[0], z: s.p[1], sit: 0 }, 0.9, () => this.go());
      return;
    }
    this.endChat();
    if (--this.stays <= 0 && !this.carrying) return this.exit();
    if (!this.carrying && Math.random() < this.traits.social && this.startChat()) return;
    const free = this.spots.map((_, i) => i).filter((i) => i !== this.spot && !this.taken.has(i) && !this.reserved?.has(i));
    if (!free.length) {
      this.wait = rand(2, 4);
      return;
    }
    const next = this.choose(free, (s) => this.liking(s));
    this.taken.delete(this.spot);
    this.taken.add(next);
    this.moveTo(next);
  }

  // A visit has a point: find a book at a shelf, sit down with it, then put it back.
  liking(spot) {
    if (this.carrying) return this.finished ? (spot.act === 'shelf' ? 1 : 0.001) : (spot.act === 'sit' ? 1 : 0.02);
    return { shelf: 1, look: 0.7, coin: 0.7, sit: 0.05 }[spot.act] ?? 0.3;
  }

  startChat() {
    const mates = (this.mates || []).filter((v) => v !== this && !v.away && !v.partner && !v.path.length && !v.tween && !v.act
      && !v.seatedAt && v.at && v.st.sit < 0.1 && this.root.position.distanceTo(v.root.position) < 14);
    if (!mates.length) return false;
    const mate = pick(mates), m = mate.root.position;
    for (const a of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, 3.14]) {
      const angle = mate.yaw + Math.PI / 2 + a;
      const p = [m.x + Math.sin(angle) * 0.95, m.z + Math.cos(angle) * 0.95];
      if (!clearFor(this.solids, [m.x, m.z], p, 0.28)) continue;
      const via = lanePoint(this.solids, p);
      if (!via) continue;
      this.partner = mate;
      mate.partner = this;
      mate.wait = Math.max(mate.wait, 14);
      this.moveTo({ p, via, face: angle + Math.PI, act: 'chat' });
      return true;
    }
    return false;
  }

  endChat() {
    const mate = this.partner;
    if (!mate) return;
    for (const v of [this, mate]) {
      v.partner = null;
      v.attend = null;
      v.talking = false;
    }
    mate.wait = Math.min(mate.wait, rand(1, 3));
  }

  chatScene() {
    const mate = this.partner;
    if (!mate || mate.partner !== this || mate.path.length) {
      this.endChat();
      this.wait = 1;
      return;
    }
    const me = this.root.position, other = mate.root.position;
    mate.tweenTo({ yaw: Math.atan2(me.x - other.x, me.z - other.z) }, 0.6);
    this.attend = other;
    mate.attend = me;
    let time = 0, line = -1;
    const lines = 2 + Math.floor(rand(0, 3));
    mate.wait = lines * 2.6 + 2;
    this.act = (dt) => {
      time += dt;
      const now = Math.floor(time / 2.6);
      if (now !== line && now < lines) {
        line = now;
        const speaker = now % 2 ? mate : this;
        this.talking = speaker === this;
        mate.talking = speaker === mate;
        this.onSay?.(speaker, now ? 'whisperBack' : 'whisper');
      }
      if (now < lines && this.partner === mate) return;
      this.act = null;
      this.endChat();
      this.wait = rand(0.5, 2);
    };
  }

  arrive(spot) {
    if (spot.act === 'chat') return this.chatScene();
    if (spot.act === 'shelf') {
      super.arrive(spot);
      const browse = this.act;
      this.act = (dt) => {
        browse(dt);
        if (this.act) return;
        this.carrying = !this.carrying;
        this.finished = false;
        this.wait = this.carrying ? rand(3, 8) : rand(3, 7);
        if (this.carrying) this.peek = this.wait - 0.8;
      };
      return;
    }
    if (spot.act === 'sit') {
      this.tweenTo({ x: spot.seat[0], z: spot.seat[1], sit: 1 }, 0.9, () => {
        this.seatedAt = spot;
        this.reading = true;
        this.wait = rand(20, 45) * this.traits.read;
      });
    } else if (spot.act === 'look') {
      this.wait = rand(5, 10);
    } else if (spot.act === 'coin') {
      let time = 0;
      this.act = (dt) => {
        time += dt;
        this.st.reach = Math.min(1, time / 1.1);
        if (time >= 1.1) {
          this.st.reach = 0;
          this.act = null;
          this.onCoin?.();
          this.wait = rand(3, 6);
        }
      };
    } else {
      super.arrive(spot);
    }
  }

  exit() {
    this.endChat();
    const from = this.at || this.spots[this.spot];
    this.taken.delete(this.spot);
    this.leaveSpot();
    this.walkTo([...(from.via ? [from.via] : []), ...lanePath(from.via || from.p, INSIDE), OUTSIDE], () => {
      this.root.visible = false;
      this.away = rand(18, 55);
    });
  }

  comeBack() {
    const free = this.spots.map((_, i) => i).filter((i) => this.spots[i].act !== 'sit' && !this.taken.has(i) && !this.reserved?.has(i));
    if (!free.length) {
      this.away = rand(5, 12);
      return;
    }
    const next = this.choose(free, (s) => (s.act === 'shelf' ? 1 : 0.2));
    this.taken.add(next);
    this.stays = Math.floor(rand(3, 8));
    this.place(OUTSIDE[0], OUTSIDE[1], Math.PI / 2);
    this.root.visible = true;
    this.spot = next;
    const target = this.spots[next];
    this.at = target;
    this.walkTo([INSIDE, ...lanePath(INSIDE, target.via || target.p), ...(target.via ? [target.p] : [])],
      () => this.tweenTo({ yaw: target.face }, 0.5, () => this.arrive(target)));
  }

  update(dt, t) {
    if (this.away) {
      this.away = Math.max(0, this.away - dt);
      if (this.away) return;
      this.comeBack();
    }
    // Leaf through the new book right at the shelf before taking it to a seat.
    this.peek = Math.max(0, (this.peek || 0) - dt);
    const open = this.reading || (this.peek > 0 && !this.path.length);
    this.st.read = approach(this.st.read, open ? 1 : 0, dt * 1.5);
    this.st.carry = approach(this.st.carry, this.carrying && !open ? 1 : 0, dt * 2.5);
    this.st.talk = approach(this.st.talk, this.talking ? 1 : 0, dt * 3);
    super.update(dt, t);
  }
}

export class Pet extends Wanderer {
  constructor(spots, look, start = 0) {
    super(buildCat(look), 0.9, spots, start);
    this.rest = 1;
    this.sleeping = 1;
    this.groom = 0;
    this.groomAt = rand(6, 14);
    this.stretch = 0;
    this.purr = 0;
    this.following = null;
    this.stride = 6.5;
  }

  get idle() {
    return !this.following && !this.path.length && !this.tween;
  }

  poke() {
    super.poke();
    this.purr = 1;
  }

  go() {
    if (this.sleeping > 0.5) {
      this.sleepTarget = 0;
      this.restTarget = 1;
      this.stretch = 1;
      this.wait = 1.7;
      return;
    }
    const visit = Math.random() < 0.3 && this.pickVisit?.();
    if (visit) return this.moveTo(visit);
    super.go();
  }

  arrive(spot) {
    if (spot.act === 'cuddle') this.purr = 1;
    this.wait = spot.act === 'sleep' ? rand(18, 34) : spot.act === 'cuddle' ? rand(12, 24) : rand(5, 11);
    this.restTarget = 1;
    this.sleepTarget = spot.act === 'sleep' ? 1 : 0;
  }

  leaveSpot() {
    this.restTarget = 0;
    this.sleepTarget = 0;
  }

  follow(leader, t) {
    if (this.following === leader) {
      this.until = t + 25;
      return true;
    }
    if (!this.idle) return false;
    this.following = leader;
    this.flow = true;
    this.until = t + 25;
    this.queue = [];
    this.trail = [[this.root.position.x, this.root.position.z]];
    leader.followers.add(this);
    this.leaveSpot();
    return true;
  }

  unfollow() {
    const leader = this.following;
    if (!leader) return;
    leader.followers.delete(this);
    this.following = null;
    this.flow = false;
    this.attend = null;
    this.speed = 0.9;
    const back = this.trail.reverse();
    this.trail = this.queue = null;
    const spot = this.spots[this.spot];
    this.walkTo(back, () => this.tweenTo({ yaw: spot.face }, 0.5, () => this.arrive(spot)));
  }

  update(dt, t) {
    const leader = this.following;
    if (!leader) return super.update(dt, t);
    if (t > this.until || !leader.root.parent) {
      this.unfollow();
      return super.update(dt, t);
    }
    const p = this.root.position, lp = leader.root.position;
    const far = Math.hypot(lp.x - p.x, lp.z - p.z);
    if (!this.path.length && this.queue.length && far > 1.0) {
      const next = this.queue.shift();
      this.trail.push(next);
      this.walkTo([next]);
    }
    this.speed = far > 2.6 ? 2.8 : 1.7;
    this.restTarget = far < 1.2 && !this.path.length ? 1 : 0;
    this.attend = lp;
    Walker.prototype.update.call(this, dt, t);
  }

  pose(dt, t) {
    const c = this.c, st = this.st;
    this.rest = approach(this.rest, this.restTarget ?? 1, dt * 2.5);
    this.sleeping = approach(this.sleeping, this.sleepTarget ?? 1, dt * 1.2);
    const sl = this.sleeping, sit = this.rest * (1 - sl) * (1 - st.walk), walk = st.walk;
    this.groomAt -= dt;
    if (sit > 0.9 && !this.attend && this.groomAt <= 0) {
      this.groom = 1;
      this.groomAt = rand(9, 18);
    }
    this.groom = Math.max(0, this.groom - dt * 0.33);
    this.stretch = Math.max(0, this.stretch - dt * 0.62);
    this.purr = Math.max(0, this.purr - dt * 0.4);
    const gr = Math.sin(this.groom * Math.PI) * sit;
    const str = Math.sin(this.stretch * Math.PI);
    const sw = Math.sin(st.phase * 1.4) * 0.62 * walk;
    const tilt = -0.42 * sit + 0.32 * str;
    c.body.rotation.x = tilt;
    c.body.position.y = 0.225 - 0.105 * sl + 0.018 * sit - 0.05 * str + Math.abs(Math.sin(st.phase * 1.4)) * 0.018 * walk;
    c.body.position.x = Math.sin(t * 70) * 0.0018 * this.purr;
    const fold = Math.max(sl, 0);
    c.legs.forEach((g, i) => {
      const front = i < 2;
      const step = (i === 0 || i === 3 ? sw : -sw);
      let rx = step;
      if (front) rx += -tilt - 0.9 * str - (i === 0 ? gr * 1.5 : 0) - 1.2 * fold;
      else rx += -1.25 * sit - 1.3 * fold - tilt * 0.3;
      g.rotation.x = rx;
      g.scale.y = lerp(1, front ? 0.5 : 0.62, Math.max(fold, front ? 0 : sit * 0.4));
    });
    const awake = 1 - sl;
    if (this.attend) {
      const p = this.root.position;
      this.lookTarget = clamp(turn(0, Math.atan2(this.attend.x - p.x, this.attend.z - p.z) - this.yaw, 1), -1.2, 1.2);
    } else {
      this.lookAt -= dt;
      if (this.lookAt <= 0) {
        this.lookAt = rand(2, 6);
        this.lookTarget = Math.random() < 0.4 ? 0 : rand(-0.7, 0.7);
      }
    }
    this.look = approach(this.look, this.lookTarget * awake * (1 - gr), dt * 2.4);
    c.neck.rotation.x = 0.55 * sl - tilt * 0.6 + 0.7 * gr - 0.35 * str + Math.sin(st.phase * 2.8) * 0.05 * walk;
    c.neck.rotation.y = this.look * 0.6 + gr * 0.35;
    c.head.rotation.y = this.look * 0.5;
    c.head.rotation.z = Math.sin(t * 0.6 + this.seed) * 0.08 * awake * (1 - walk) + gr * 0.3 + this.purr * Math.sin(t * 3) * 0.12;
    this.twitchAt -= dt;
    if (this.twitchAt <= 0) {
      this.twitchAt = rand(2, 6);
      this.twitch = 1;
      this.twitchEar = Math.floor(Math.random() * c.ears.length);
    }
    this.twitch = Math.max(0, this.twitch - dt * 3.5);
    c.ears.forEach((e, i) => { e.rotation.x = (i === this.twitchEar ? Math.sin(this.twitch * Math.PI * 3) * 0.45 * this.twitch : 0) - 0.25 * sl; });
    const seg = c.tail.length;
    c.tail.forEach((g, i) => {
      const k = i / (seg - 1);
      const lift = walk * (i === 0 ? -0.75 : 0.05 + k * 0.22) + sit * (i === 0 ? 0.95 : 0.04) + sl * (i === 0 ? 1.2 : 0);
      const curl = sl * 0.42 + sit * 0.3 * k;
      const wave = Math.sin(t * (sl > 0.5 ? 0.9 : 2.3) - i * 0.6 + this.seed) * (sl > 0.5 ? 0.04 : 0.14) * (0.4 + k);
      g.rotation.set(lift, curl + wave, 0);
    });
    c.body.scale.y = 1 + Math.sin(t * 1.8) * 0.025 * sl;
    this.blinkAt -= dt;
    if (this.blinkAt < -0.12) this.blinkAt = rand(2, 6);
    const happy = this.purr > 0.2 || gr > 0.3;
    c.eyes.scale.y = sl > 0.5 || this.blinkAt < 0 ? 0.12 : happy ? 0.35 : 1;
  }

  headPosition(out) {
    return this.c.head.getWorldPosition(out);
  }
}

export class Avatar extends Walker {
  constructor(kind, name, solids) {
    super(buildCharacter(kind, BOOK_COLORS[hash(name) % BOOK_COLORS.length], hash(name)), 2.3);
    this.solids = solids;
    this.input = { x: 0, z: 0 };
    this.dest = null;
    this.route = [];
    this.run = false;
    this.followers = new Set();
    this.vel = { x: 0, z: 0 };
  }

  go(points) {
    const p = this.root.position;
    const [first, ...rest] = straighten(this.solids, [p.x, p.z], points).map(([x, z]) => new THREE.Vector3(x, 0, z));
    this.dest = first || null;
    this.route = rest;
  }

  move(dt) {
    const pos = this.root.position;
    let vx = this.input.x, vz = this.input.z;
    if (vx || vz) {
      this.dest = null;
      this.route = [];
    } else if (this.dest) {
      const dx = this.dest.x - pos.x, dz = this.dest.z - pos.z, d = Math.hypot(dx, dz);
      if (d < (this.route.length ? 0.3 : 0.08)) this.dest = this.route.shift() || null;
      else {
        const ease = this.route.length ? 1 : clamp(d / 0.5, 0.3, 1);
        vx = (dx / d) * ease;
        vz = (dz / d) * ease;
      }
    }
    const mag = Math.hypot(vx, vz), top = this.speed * (this.run ? 1.75 : 1) * Math.min(1, mag);
    const vel = this.vel;
    const wx = mag > 0.08 ? (vx / mag) * top : 0, wz = mag > 0.08 ? (vz / mag) * top : 0;
    const k = 1 - Math.exp(-dt * (mag > 0.08 ? 9 : 13));
    vel.x += (wx - vel.x) * k;
    vel.z += (wz - vel.z) * k;
    const pace = Math.hypot(vel.x, vel.z);
    if (pace < 0.06) {
      vel.x = vel.z = 0;
      return false;
    }
    const ox = pos.x, oz = pos.z;
    if (blocked(this.solids, ox + vel.x * dt, oz, 0.26)) vel.x = 0;
    else pos.x += vel.x * dt;
    if (blocked(this.solids, pos.x, oz + vel.z * dt, 0.26)) vel.z = 0;
    else pos.z += vel.z * dt;
    this.keepApart();
    if (mag > 0.08) this.yaw = turn(this.yaw, Math.atan2(vx, vz), 1 - Math.exp(-dt * 11));
    if (this.dest && Math.hypot(pos.x - ox, pos.z - oz) < this.speed * dt * 0.05) {
      this.jam = (this.jam || 0) + dt;
      if (this.jam > 0.4) {
        this.dest = null;
        this.route = [];
      }
    } else this.jam = 0;
    const last = this.crumb;
    if (!last || Math.hypot(pos.x - last[0], pos.z - last[1]) > 0.3) {
      this.crumb = [pos.x, pos.z];
      for (const f of this.followers) f.queue.push(this.crumb);
    }
    return true;
  }

  // Standing people are not ghosts: slide around them.
  keepApart() {
    const pos = this.root.position;
    for (const o of this.crowd?.() || []) {
      if (o === this || !o.root.visible || o.st.sit > 0.3) continue;
      const dx = pos.x - o.root.position.x, dz = pos.z - o.root.position.z, d = Math.hypot(dx, dz);
      if (d >= 0.46 || d < 1e-3) continue;
      const x = o.root.position.x + (dx / d) * 0.46, z = o.root.position.z + (dz / d) * 0.46;
      if (canStand(this.solids, x, z)) pos.set(x, 0, z);
    }
  }
}

export class Remote extends Walker {
  constructor(info) {
    super(buildCharacter(info.character, BOOK_COLORS[hash(info.name || '') % BOOK_COLORS.length], hash(info.name || info.id)), 2.3);
    this.id = info.id;
    this.reader = info.reader || null;
    this.wear(info.gear);
    this.place(info.x, info.z, info.yaw);
    this.goal = { x: info.x, z: info.z, yaw: info.yaw };
  }

  target(info) {
    this.reader = info.reader || null;
    this.goal = { x: info.x, z: info.z, yaw: info.yaw };
    const p = this.root.position;
    if (Math.hypot(info.x - p.x, info.z - p.z) > 5) this.place(info.x, info.z, info.yaw);
  }

  move(dt) {
    const pos = this.root.position, g = this.goal;
    const dx = g.x - pos.x, dz = g.z - pos.z, d = Math.hypot(dx, dz);
    const k = 1 - Math.exp(-dt * 8);
    const step = Math.min(d * k, 5 * dt);
    if (d > 0.004) {
      pos.x += (dx / d) * step;
      pos.z += (dz / d) * step;
    }
    this.yaw = turn(this.yaw, d > 0.25 ? Math.atan2(dx, dz) : g.yaw, 1 - Math.exp(-dt * 9));
    return d > 0.05;
  }
}

export class Reader extends Walker {
  constructor(info) {
    super(buildCharacter(info.character, BOOK_COLORS[hash(info.book || '') % BOOK_COLORS.length], hash(info.name || info.id)), READER_SPEED);
    this.id = info.id;
    this.seatIndex = info.seat;
    this.leaving = false;
    this.seated = false;
    this.online = info.online;
    this.strolling = !!info.strolling;
    this.wear(info.gear);
  }

  get seat() {
    return SEATS[this.seatIndex] || SEATS[0];
  }

  seatNow() {
    const s = this.seat;
    this.place(s.x, s.z, s.yaw);
    this.sitY = s.sitY;
    this.st.sit = 1;
    this.st.read = 1;
    this.seated = true;
  }

  sitDown() {
    const s = this.seat;
    this.sitY = s.sitY;
    this.tweenTo({ yaw: s.yaw }, 0.35, () => {
      this.tweenTo({ x: s.x, z: s.z, sit: 1 }, 0.85, () => { this.seated = true; });
    });
  }

  enter() {
    this.place(OUTSIDE[0], OUTSIDE[1], Math.PI / 2);
    this.walkTo([INSIDE, ...approachSeat(this.seat, INSIDE)], () => this.sitDown());
  }

  standUp(then) {
    const s = this.seat;
    const p = this.root.position;
    this.seated = false;
    if (this.st.sit > 0.05 || Math.hypot(p.x - s.stand[0], p.z - s.stand[1]) > 0.05) this.tweenTo({ x: s.stand[0], z: s.stand[1], sit: 0 }, 0.8, then);
    else then();
  }

  moveSeat(index) {
    if (this.leaving || index === this.seatIndex || !SEATS[index]) return;
    const from = this.seat;
    const arrived = this.seated;
    this.standUp(() => {
      this.seatIndex = index;
      const route = arrived ? [...departSeat(from, this.seat.via), ...approachSeat(this.seat, this.seat.via)] : [INSIDE, ...approachSeat(this.seat, INSIDE)];
      this.walkTo(route, () => this.sitDown());
    });
    if (!arrived) this.seatIndex = index;
  }

  leave(done) {
    if (this.leaving) return;
    this.leaving = true;
    const s = this.seat;
    this.standUp(() => this.walkTo([...departSeat(s, INSIDE), OUTSIDE], done));
  }

  update(dt, t) {
    const reading = this.seated && !this.leaving;
    this.st.read = approach(this.st.read, reading ? 1 : 0, dt * (reading ? 1.2 : 3));
    this.st.sleep = approach(this.st.sleep, reading && !this.online ? 1 : 0, dt * 0.8);
    super.update(dt, t);
    this.root.visible = !this.strolling && this.root.position.x > DOOR.x - 0.05;
  }
}
