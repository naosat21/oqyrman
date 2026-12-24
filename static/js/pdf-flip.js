'use strict';

// A page turn painted on canvas: the sheet is a bent profile seen from above, cut into thin columns.
const FLIP_COLUMNS = 180, FLIP_TIME = 820, FLIP_EYE = 12;

// Shape of the sheet at moment k (0 lies on the right, 1 on the left): x, height and slope along it, in page widths.
function flipShape(k) {
  const base = Math.PI * (1 - Math.cos(Math.PI * k)) / 2;
  const bend = 1.4 * Math.sin(2 * Math.PI * k) + 0.6 * Math.sin(Math.PI * k);
  const points = [];
  let x = 0, z = 0;
  for (let i = 0; i <= FLIP_COLUMNS; i++) {
    const slope = base + bend * (i / FLIP_COLUMNS), scale = FLIP_EYE / (FLIP_EYE - z);
    points.push({ x: x * scale, z, scale, slope });
    x += Math.cos(slope) / FLIP_COLUMNS;
    z += Math.max(0, Math.sin(slope)) / FLIP_COLUMNS;
  }
  return points;
}

const flipEdge = (k) => flipShape(k)[FLIP_COLUMNS].x;

// The moment when the free edge is over the given place (1 right, 0 spine, -1 left).
function flipMoment(edge) {
  let low = 0, high = 1;
  for (let i = 0; i < 14; i++) {
    const mid = (low + high) / 2;
    if (flipEdge(mid) > edge) low = mid; else high = mid;
  }
  return (low + high) / 2;
}

// The same shadow by the spine as on the lying pages, so nothing blinks when the sheet lands.
function spineShade(s, back) {
  const [deep, soft] = back ? [0.3, 0.07] : [0.24, 0.05];
  if (s < 0.05) return deep + (soft - deep) * (s / 0.05);
  return s < 0.12 ? soft * (1 - (s - 0.05) / 0.07) : 0;
}

// front is the page seen before the leaf turns, back is the one on its reverse (null: blank paper).
function makeFlip({ holder, left, top, w, h, front, back, fade, forward }) {
  const density = Math.min(2, front.width / w), rise = Math.ceil(h * 0.06), side = Math.ceil(w * 1.12);
  const layer = (name) => {
    const canvas = document.createElement('canvas');
    canvas.className = name;
    canvas.width = Math.round(side * 2 * density);
    canvas.height = Math.round((h + rise * 2) * density);
    canvas.style.cssText = `left:${left - side}px;top:${top - rise}px;width:${side * 2}px;height:${h + rise * 2}px`;
    return canvas;
  };
  // Shadows are a separate layer: the night and sepia filters must not touch them.
  const paper = layer('flip-paper'), shade = layer('flip-shade');
  const ink = paper.getContext('2d'), dark = shade.getContext('2d');
  const middle = paper.height / 2, spine = paper.width / 2, wide = w * density, tall = h * density;
  holder.append(paper, shade);

  let settle, frame = 0, at = forward ? 0 : 1;
  const done = new Promise((resolve) => { settle = resolve; });

  function castShadow(points) {
    const xs = points.map((p) => p.x), lift = Math.max(...points.map((p) => p.z));
    if (lift < 0.01) return;
    const from = spine + Math.min(0, ...xs) * wide, to = spine + Math.max(0, ...xs) * wide, blur = wide * (0.04 + lift * 0.16);
    for (const [edge, dir] of [[to, 1], [from, -1]]) {
      const glow = dark.createLinearGradient(edge, 0, edge + dir * blur, 0);
      glow.addColorStop(0, `rgba(20,12,4,${0.3 * Math.min(1, lift * 3)})`);
      glow.addColorStop(0.4, `rgba(20,12,4,${0.1 * Math.min(1, lift * 3)})`);
      glow.addColorStop(1, 'rgba(20,12,4,0)');
      dark.fillStyle = glow;
      dark.fillRect(Math.min(edge, edge + dir * blur), middle - tall / 2, blur, tall);
    }
  }

  function draw() {
    const points = flipShape(at), columns = [];
    ink.clearRect(0, 0, paper.width, paper.height);
    dark.clearRect(0, 0, shade.width, shade.height);
    castShadow(points);
    for (let i = 0; i < FLIP_COLUMNS; i++) {
      const a = points[i], b = points[i + 1], x0 = Math.round(spine + a.x * wide), x1 = Math.round(spine + b.x * wide);
      if (x0 !== x1) columns.push({ i, a, x0, x1, tall: tall * (a.scale + b.scale) / 2 });
    }
    columns.sort((p, q) => p.a.z - q.a.z);
    for (const { i, a, x0, x1, tall: high } of columns) {
      const reverse = x1 < x0, x = Math.min(x0, x1), size = Math.abs(x1 - x0), y = middle - high / 2, source = reverse ? back : front;
      if (source) {
        const part = source.width / FLIP_COLUMNS;
        ink.drawImage(source, (reverse ? FLIP_COLUMNS - 1 - i : i) * part, 0, part, source.height, x, y, size, high);
      } else {
        ink.fillStyle = '#fbf8f1';
        ink.fillRect(x, y, size, high);
      }
      const s = (i + 0.5) / FLIP_COLUMNS, spread = fade ? 0 : spineShade(s, reverse);
      const amount = Math.min(0.6, Math.sin(clamp(a.slope, 0, Math.PI)) * (reverse ? 0.26 : 0.36) + spread);
      dark.clearRect(x, y, size, high);
      dark.fillStyle = `rgba(26,18,10,${amount.toFixed(3)})`;
      dark.fillRect(x, y, size, high);
    }
    if (fade) paper.style.opacity = shade.style.opacity = clamp((1 - at) / 0.4, 0, 1);
  }

  const seek = (k) => {
    at = clamp(k, 0, 1);
    draw();
  };
  const end = (turned) => {
    cancelAnimationFrame(frame);
    paper.remove();
    shade.remove();
    settle(turned);
  };
  draw();
  return {
    done,
    seek,
    // Keeps the free edge of the sheet under the finger.
    follow: (edge) => seek(flipMoment(edge)),
    // Runs from the current angle to either side with a soft start and stop.
    run(turned) {
      const from = at, to = turned === forward ? 1 : 0, time = Math.max(180, FLIP_TIME * Math.abs(to - from)), start = performance.now();
      const step = (now) => {
        const k = clamp((now - start) / time, 0, 1);
        seek(from + (to - from) * (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2));
        if (k < 1) frame = requestAnimationFrame(step); else end(turned);
      };
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(step);
      return done;
    },
    end,
  };
}
