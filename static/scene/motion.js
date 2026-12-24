import { blocked } from './layout.js';

const BODY = 0.26;
const MARGIN = 0.33;

export function clearFor(solids, a, b, r = MARGIN) {
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.15);
  for (let i = 1; i <= n; i++) {
    const k = i / n;
    if (blocked(solids, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, r)) return false;
  }
  return true;
}

// Aisles give a safe but angular route. Skip every point that can be bypassed in a straight free line.
export function straighten(solids, from, points) {
  if (!solids || points.length < 2) return points;
  const out = [];
  let at = from, i = 0;
  while (i < points.length) {
    let next = i;
    for (let j = points.length - 1; j > i; j--) {
      if (clearFor(solids, at, points[j])) {
        next = j;
        break;
      }
    }
    out.push(points[next]);
    at = points[next];
    i = next + 1;
  }
  return out;
}

// Where to step around people in the way: everyone keeps to the right, so two walkers never mirror each other.
export function sidestep(self, others, fx, fz) {
  const p = self.root.position;
  let side = 0, slow = 1;
  for (const o of others) {
    if (o === self || !o.root.visible || o.st.sit > 0.5) continue;
    const dx = o.root.position.x - p.x, dz = o.root.position.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d > 1.5 || d < 1e-3) continue;
    const ahead = (dx * fx + dz * fz) / d;
    if (ahead < 0.25) continue;
    const across = fz * dx - fx * dz;
    const near = 1 - d / 1.5;
    if (Math.abs(across) > 0.6) continue;
    const moving = o.v > 0.2;
    side += (moving || Math.abs(across) < 0.08 ? -1 : -Math.sign(across)) * near * 1.7;
    if (d < 0.75) slow = Math.min(slow, moving ? 0.55 : 0.8);
  }
  return { side: Math.max(-1.2, Math.min(1.2, side)), slow };
}

export function canStand(solids, x, z) {
  return !solids || !blocked(solids, x, z, BODY);
}
