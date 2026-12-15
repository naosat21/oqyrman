'use strict';

const SOURCES = [
  'https://docs.opencv.org/4.10.0/opencv.js',
  'https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.10.0-release.1/dist/opencv.js',
];
let ready = null;

function loadCv() {
  if (ready) return ready;
  ready = (async () => {
    self.postMessage({ type: 'loading' });
    let lastErr;
    for (const url of SOURCES) {
      try { importScripts(url); break; } catch (e) { lastErr = e; }
    }
    if (typeof cv === 'undefined') throw lastErr || new Error('OpenCV не загрузился');
    if (cv instanceof Promise) self.cv = await cv;
    else if (!cv.Mat) await new Promise((r) => { cv.onRuntimeInitialized = r; });
    self.postMessage({ type: 'ready' });
  })();
  ready.catch(() => { ready = null; });
  return ready;
}

self.onmessage = async ({ data }) => {
  if (data.type === 'warm') return loadCv().catch(() => {});
  try {
    await loadCv();
    self.postMessage({ id: data.id, pts: findBook(data.image, data.kind) });
  } catch (e) {
    self.postMessage({ id: data.id, pts: null, error: String(e) });
  }
};

function findBook(img, kind) {
  const W = img.width, H = img.height;
  const mats = [];
  const keep = (m) => (mats.push(m), m);
  try {
    const src = keep(cv.matFromImageData(img));
    const gray = keep(new cv.Mat());
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0);

    const bin = keep(new cv.Mat());
    const otsu = cv.threshold(gray, bin, 0, 255, cv.THRESH_BINARY | cv.THRESH_OTSU);
    const edges = keep(cv.Mat.zeros(H, W, cv.CV_8UC1));
    const e = keep(new cv.Mat()), ch = keep(new cv.Mat()), chBin = keep(new cv.Mat());
    const channels = keep(new cv.MatVector());
    cv.split(src, channels);
    for (let i = 0; i < 3; i++) {
      const c = channels.get(i);
      cv.GaussianBlur(c, ch, new cv.Size(5, 5), 0);
      c.delete();
      const t = cv.threshold(ch, chBin, 0, 255, cv.THRESH_BINARY | cv.THRESH_OTSU);
      cv.Canny(ch, e, t * 0.4, t);
      cv.bitwise_or(edges, e, edges);
    }
    cv.Canny(gray, e, otsu * 0.4, otsu);
    cv.bitwise_or(edges, e, edges);
    const kernel = keep(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3)));
    cv.dilate(edges, edges, kernel, new cv.Point(-1, -1), 1);

    let best = null;
    for (const mask of [edges, bin]) {
      const contours = keep(new cv.MatVector());
      const hier = keep(new cv.Mat());
      cv.findContours(mask, contours, hier, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);
      for (let i = 0; i < contours.size(); i++) {
        const c = contours.get(i);
        const cand = candidate(c, W, H, kind);
        c.delete();
        if (cand && (!best || cand.score > best.score)) best = cand;
      }
    }
    return best ? best.pts : null;
  } finally {
    mats.forEach((m) => m.delete());
  }
}

function candidate(c, W, H, kind) {
  const area = cv.contourArea(c);
  if (area < 0.01 * W * H) return null;

  let pts = null, fit = 1;
  const approx = new cv.Mat();
  cv.approxPolyDP(c, approx, 0.02 * cv.arcLength(c, true), true);
  if (approx.rows === 4 && cv.isContourConvex(approx)) {
    const d = approx.data32S;
    pts = [[d[0], d[1]], [d[2], d[3]], [d[4], d[5]], [d[6], d[7]]];
  }
  approx.delete();

  if (!pts) {
    const r = cv.minAreaRect(c);
    const rectArea = r.size.width * r.size.height;
    if (!rectArea || area / rectArea < 0.85) return null;
    pts = boxPoints(r);
    fit = 0.8;
  }

  const frac = polyArea(pts) / (W * H);
  if (frac < 0.01 || frac > 0.95) return null;

  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const s1 = (d(pts[0], pts[1]) + d(pts[2], pts[3])) / 2;
  const s2 = (d(pts[1], pts[2]) + d(pts[3], pts[0])) / 2;
  const aspect = Math.max(s1, s2) / Math.max(1, Math.min(s1, s2));
  const shape = kind === 'spine'
    ? (aspect >= 3 ? 1 : aspect >= 2 ? 0.5 : 0.1)
    : (aspect <= 2.2 ? 1 : 0.25);

  const cx = pts.reduce((a, p) => a + p[0], 0) / 4;
  const cy = pts.reduce((a, p) => a + p[1], 0) / 4;
  const off = Math.hypot(cx / W - 0.5, cy / H - 0.5) / Math.SQRT1_2;

  const center = Math.max(0.05, 1 - (kind === 'spine' ? 1.2 : 0.7) * off);
  return { pts, score: Math.sqrt(frac) * shape * center * fit };
}

function boxPoints(r) {
  const a = (r.angle * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a);
  const w = r.size.width / 2, h = r.size.height / 2;
  return [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => [
    r.center.x + x * cos - y * sin,
    r.center.y + x * sin + y * cos,
  ]);
}

function polyArea(p) {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}
