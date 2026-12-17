'use strict';

const MAX_OUT = 800;
const DETECT_SIZE = 640;

function orderCorners(pts) {
  const cx = pts.reduce((a, p) => a + p[0], 0) / 4;
  const cy = pts.reduce((a, p) => a + p[1], 0) / 4;
  const sorted = [...pts].sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
  const tl = sorted.reduce((best, p, i) => (p[0] + p[1] < sorted[best][0] + sorted[best][1] ? i : best), 0);
  return [0, 1, 2, 3].map((k) => sorted[(tl + k) % 4]);
}

function warpQuad(srcCanvas, quad, upright) {
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let [tl, tr, br, bl] = quad;
  let w = Math.max(dist(tl, tr), dist(bl, br));
  let h = Math.max(dist(tl, bl), dist(tr, br));
  if (upright && w > h) { [tl, tr, br, bl] = [bl, tl, tr, br]; [w, h] = [h, w]; }

  const k = Math.min(1, MAX_OUT / Math.max(w, h));
  const W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k));
  const m = homography([[0, 0], [W, 0], [W, H], [0, H]], [tl, tr, br, bl]);

  const sw = srcCanvas.width, sh = srcCanvas.height;
  const src = srcCanvas.getContext('2d').getImageData(0, 0, sw, sh).data;
  const out = new ImageData(W, H);
  const d = out.data;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const X = x + 0.5, Y = y + 0.5;
      const z = m[6] * X + m[7] * Y + 1;
      const u = Math.min(sw - 1, Math.max(0, (m[0] * X + m[1] * Y + m[2]) / z - 0.5));
      const v = Math.min(sh - 1, Math.max(0, (m[3] * X + m[4] * Y + m[5]) / z - 0.5));
      const x0 = u | 0, y0 = v | 0;
      const x1 = Math.min(x0 + 1, sw - 1), y1 = Math.min(y0 + 1, sh - 1);
      const fx = u - x0, fy = v - y0;
      const i00 = (y0 * sw + x0) * 4, i10 = (y0 * sw + x1) * 4;
      const i01 = (y1 * sw + x0) * 4, i11 = (y1 * sw + x1) * 4;
      const o = (y * W + x) * 4;
      for (let c = 0; c < 3; c++) {
        const top = src[i00 + c] + (src[i10 + c] - src[i00 + c]) * fx;
        const bot = src[i01 + c] + (src[i11 + c] - src[i01 + c]) * fx;
        d[o + c] = top + (bot - top) * fy;
      }
      d[o + 3] = 255;
    }
  }
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  canvas.getContext('2d').putImageData(out, 0, 0);
  return canvas;
}

function homography(from, to) {
  const A = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = from[i], [u, v] = to[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k];
    }
  }
  return A.map((row, i) => row[8] / row[i]);
}

function encode(canvas) {
  const toBlob = (type, q) => new Promise((res) => canvas.toBlob(res, type, q));
  return toBlob('image/webp', 0.85).then((b) => (b && b.type === 'image/webp' ? b : toBlob('image/jpeg', 0.9)));
}

let cvWorker = null, cvReq = 0;

function getWorker() {
  if (!cvWorker) {
    cvWorker = new Worker('/cv-worker.js');
    cvWorker.onerror = () => { cvWorker = null; };
  }
  return cvWorker;
}

function warmDetector() { try { getWorker().postMessage({ type: 'warm' }); } catch {} }

function detectCorners(source, kind, onStatus = () => {}) {
  return new Promise((resolve) => {
    let w;
    try { w = getWorker(); } catch { return resolve(null); }
    const s = Math.min(1, DETECT_SIZE / Math.max(source.width, source.height));
    const c = Object.assign(document.createElement('canvas'), {
      width: Math.round(source.width * s), height: Math.round(source.height * s),
    });
    const g = c.getContext('2d');
    g.drawImage(source, 0, 0, c.width, c.height);
    const image = g.getImageData(0, 0, c.width, c.height);
    const id = ++cvReq;
    const timer = setTimeout(() => done(null), 45000);
    function done(pts) {
      clearTimeout(timer);
      w.removeEventListener('message', onMsg);
      resolve(pts && pts.map(([x, y]) => [x / s, y / s]));
    }
    function onMsg({ data }) {
      if (data.type === 'loading') onStatus('Загрузка модуля поиска краёв (~8 МБ)…');
      if (data.type === 'ready') onStatus('Поиск краёв книги…');
      if (data.id === id) done(data.pts);
    }
    w.addEventListener('message', onMsg);
    w.postMessage({ id, kind, image }, [image.data.buffer]);
  });
}
