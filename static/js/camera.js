'use strict';

let flow = null;
let stream = null;
const flowKind = () => flow.order[flow.idx];

function startAdd(shelfId) {
  if (view !== 'shelf') showView('shelf');
  if (arranging) setArranging(false);
  flow = { bookId: null, order: ['spine', 'cover', 'back'], idx: 0, shelfId: typeof shelfId === 'string' ? shelfId : null };
  openCamera();
  warmDetector();
}

function startSingle(book, kind) {
  closeViewer();
  flow = { bookId: book.id, order: [kind], idx: 0, single: true };
  openCamera();
  warmDetector();
}

async function openCamera() {
  renderCamUI();
  show($('#camera'));
  if (stream) return;
  if (!navigator.mediaDevices?.getUserMedia) return camFallback(t('Камера в браузере недоступна. Воспользуйтесь системной камерой.'));
  try {
    const s = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false,
    });
    if ($('#camera').hidden) return s.getTracks().forEach((t) => t.stop());
    stream = s;
    $('#video').srcObject = s;
    await $('#video').play().catch(() => {});
    hide($('#camFallback'));
    $('#shutter').disabled = false;
  } catch (err) {
    camFallback(err.name === 'NotAllowedError'
      ? t('Нет доступа к камере. Разрешите доступ в настройках браузера или воспользуйтесь системной камерой.')
      : t('Не удалось включить камеру. Воспользуйтесь системной камерой или выберите фото.'));
  }
}

function camFallback(text) {
  $('#camFallbackText').textContent = text;
  show($('#camFallback'));
  $('#shutter').disabled = true;
}

function stopCamera() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  $('#video').srcObject = null;
}

function renderCamUI() {
  const kind = flowKind();
  $('#camFrame').className = 'cam-frame ' + kind;
  $('#camHint').textContent = t(`Поместите ${KIND_ACC[kind]} в рамку`);
  $('#camSteps').innerHTML = flow.order.map((k, i) => {
    const cls = i < flow.idx ? 'done' : i === flow.idx ? 'on' : '';
    return `<button data-i="${i}" class="${cls}">${i < flow.idx ? icon('check') : ''}${t(KIND[k])}</button>`;
  }).join('');
  $('#camAlt').innerHTML = flow.idx > 0 ? `<span class="cam-btn-ic">${icon('skip')}</span><small>${t('Пропустить')}</small>` : '';
  $('#camAlt').setAttribute('aria-label', flow.idx > 0 ? t(`Пропустить ${KIND_ACC[kind]}`) : '');
}

$('#camSteps').onclick = (e) => {
  const b = e.target.closest('button');
  const i = b ? +b.dataset.i : -1;
  if (!b || flow.bookId || i === flow.idx) return;
  [flow.order[flow.idx], flow.order[i]] = [flow.order[i], flow.order[flow.idx]];
  renderCamUI();
};
$('#camAlt').onclick = () => {
  if (!(flow?.idx > 0)) return;
  if (flow.idx < flow.order.length - 1) {
    flow.idx++;
    renderCamUI();
  } else finishFlow();
};
$('#camClose').onclick = () => { if (flow?.bookId && !flow.single) finishFlow(); else closeFlow(); };

$('#shutter').onclick = () => {
  const v = $('#video');
  if (!v.videoWidth) return;
  const s = Math.min(1, MAX_SOURCE / Math.max(v.videoWidth, v.videoHeight));
  const c = Object.assign(document.createElement('canvas'), {
    width: Math.round(v.videoWidth * s), height: Math.round(v.videoHeight * s),
  });
  c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);

  const vr = v.getBoundingClientRect(), fr = $('#camFrame').getBoundingClientRect();
  const k = Math.max(vr.width / v.videoWidth, vr.height / v.videoHeight);
  const ox = (vr.width - v.videoWidth * k) / 2, oy = (vr.height - v.videoHeight * k) / 2;
  const map = (x, y) => [
    clamp(((x - vr.left - ox) / k) * s, 0, c.width),
    clamp(((y - vr.top - oy) / k) * s, 0, c.height),
  ];
  const framePts = [map(fr.left, fr.top), map(fr.right, fr.top), map(fr.right, fr.bottom), map(fr.left, fr.bottom)];

  haptic();
  const flash = $('#flash');
  hide(flash); void flash.offsetWidth; show(flash);
  stopCamera();
  setTimeout(() => { hide($('#camera')); hide(flash); openEditor(c, framePts); }, 160);
};

async function fileToCanvas(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const s = Math.min(1, MAX_SOURCE / Math.max(img.naturalWidth, img.naturalHeight));
    const c = Object.assign(document.createElement('canvas'), {
      width: Math.round(img.naturalWidth * s), height: Math.round(img.naturalHeight * s),
    });
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(url); }
}

for (const input of [$('#fileCamera'), $('#fileGallery')]) {
  input.onchange = async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return toast(t('Файл не является изображением'), { ok: false });
    try {
      const c = await fileToCanvas(file);
      stopCamera();
      hide($('#camera'));
      openEditor(c, null);
    } catch { toast(t('Не удалось открыть фото'), { ok: false }); }
  };
}

function closeFlow() {
  stopCamera();
  hide($('#camera'));
  hide($('#editor'));
  hide($('#loupe'));
  setPill(null);
  const f = flow;
  flow = null;
  return f;
}

function finishFlow() {
  const f = closeFlow();
  const book = f && books.find((b) => b.id === f.bookId);
  if (!book) return;
  if (f.single) return openViewer(book);
  renderAll(book.id);
  setTimeout(() => toast(t('Книга на полке'), { label: t('Назвать'), action: () => openViewer(book, true) }), 900);
}

const ed = { pts: [], drag: -1, touched: false, session: 0, anim: 0 };
const photo = $('#photo');
const stage = $('#stage');
const handles = [0, 1, 2, 3].map(() =>
  stage.appendChild(Object.assign(document.createElement('div'), { className: 'handle' })));

function openEditor(source, framePts) {
  const kind = flowKind();
  photo.width = source.width;
  photo.height = source.height;
  photo.getContext('2d').drawImage(source, 0, 0);
  ed.pts = (framePts || defaultPts(kind, photo.width, photo.height)).map((p) => [...p]);
  $('#edTitle').textContent = t(KIND[kind]);
  $('#edStep').textContent = flow.single ? t('Отметьте углы') : t('Шаг {a} из {b}', { a: flow.idx + 1, b: flow.order.length });
  $('#noCrop').hidden = kind === 'spine';
  setBusy(false);
  show($('#editor'));
  requestAnimationFrame(drawQuad);
  runDetect();
}

function defaultPts(kind, W, H) {
  if (kind !== 'spine') return [[W * .12, H * .12], [W * .88, H * .12], [W * .88, H * .88], [W * .12, H * .88]];
  return W < H
    ? [[W * .4, H * .08], [W * .6, H * .08], [W * .6, H * .92], [W * .4, H * .92]]
    : [[W * .08, H * .4], [W * .92, H * .4], [W * .92, H * .6], [W * .08, H * .6]];
}

function backToCamera() {
  ed.session++;
  hide($('#editor'));
  hide($('#loupe'));
  setPill(null);
  openCamera();
}
$('#editorBack').onclick = backToCamera;
$('#autoBtn').onclick = () => { haptic(); runDetect(); };

function drawQuad() {
  if ($('#editor').hidden) return;
  const s = photo.clientWidth / photo.width;
  const ox = photo.offsetLeft, oy = photo.offsetTop, w = photo.clientWidth, h = photo.clientHeight;
  const svg = $('#quad');
  Object.assign(svg.style, { left: ox + 'px', top: oy + 'px', width: w + 'px', height: h + 'px' });
  const pts = ed.pts.map(([x, y]) => [x * s, y * s]);
  $('.edge', svg).setAttribute('points', pts.map((p) => p.join(',')).join(' '));
  $('.dim', svg).setAttribute('d', `M0 0H${w}V${h}H0Z M${pts.map((p) => p.join(' ')).join(' L')}Z`);
  pts.forEach(([x, y], i) => {
    handles[i].style.left = ox + x + 'px';
    handles[i].style.top = oy + y + 'px';
    handles[i].classList.toggle('active', i === ed.drag);
  });
}

function toSource(e) {
  const r = photo.getBoundingClientRect();
  const s = photo.width / r.width;
  return [clamp((e.clientX - r.left) * s, 0, photo.width), clamp((e.clientY - r.top) * s, 0, photo.height)];
}

function drawLoupe([x, y]) {
  const L = $('#loupe'), size = 120, dpr = devicePixelRatio || 1, zoom = 2.5;
  if (L.width !== size * dpr) L.width = L.height = size * dpr;
  const disp = photo.clientWidth / photo.width;
  const f = disp * zoom * dpr;
  const g = L.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#000';
  g.fillRect(0, 0, L.width, L.height);
  g.setTransform(f, 0, 0, f, L.width / 2 - x * f, L.height / 2 - y * f);
  g.drawImage(photo, 0, 0);
  g.strokeStyle = '#f2b85b';
  g.lineWidth = (2 * dpr) / f;
  g.beginPath();
  ed.pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
  g.closePath();
  g.stroke();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.strokeStyle = 'rgba(255,255,255,.9)';
  g.lineWidth = 1.5 * dpr;
  const c = L.width / 2, a = 10 * dpr;
  g.beginPath(); g.moveTo(c - a, c); g.lineTo(c + a, c); g.moveTo(c, c - a); g.lineTo(c, c + a); g.stroke();
  const px = photo.offsetLeft + x * disp, py = photo.offsetTop + y * disp;
  L.style.left = px + 'px';
  L.style.top = (py < 150 ? py + 100 : py - 100) + 'px';
  show(L);
}

stage.addEventListener('pointerdown', (e) => {
  const p = toSource(e);
  const s = photo.width / photo.getBoundingClientRect().width;
  let best = -1, bestD = 64 * s;
  ed.pts.forEach(([px, py], i) => {
    const d = Math.hypot(px - p[0], py - p[1]);
    if (d < bestD) { best = i; bestD = d; }
  });
  if (best < 0) return;
  cancelAnimationFrame(ed.anim);
  ed.drag = best;
  ed.touched = true;
  stage.setPointerCapture(e.pointerId);
  e.preventDefault();
  haptic();
  drawQuad();
  drawLoupe(ed.pts[best]);
});
stage.addEventListener('pointermove', (e) => {
  if (ed.drag < 0) return;
  ed.pts[ed.drag] = toSource(e);
  drawQuad();
  drawLoupe(ed.pts[ed.drag]);
});
const endCornerDrag = () => { ed.drag = -1; hide($('#loupe')); drawQuad(); };
stage.addEventListener('pointerup', endCornerDrag);
stage.addEventListener('pointercancel', endCornerDrag);

function animatePts(target) {
  const from = ed.pts.map((p) => [...p]), t0 = performance.now(), dur = 420;
  cancelAnimationFrame(ed.anim);
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    ed.pts = from.map(([x, y], i) => [x + (target[i][0] - x) * e, y + (target[i][1] - y) * e]);
    drawQuad();
    if (k < 1) ed.anim = requestAnimationFrame(step);
  };
  ed.anim = requestAnimationFrame(step);
}

let pillTimer;
function setPill(state, text, hideAfter) {
  const p = $('#pill');
  clearTimeout(pillTimer);
  if (!state) return hide(p);
  p.className = 'pill ' + state;
  p.innerHTML = (state === 'busy' ? '<i class="spinner"></i>' : icon(state === 'ok' ? 'check' : 'magic')) + '<span></span>';
  $('span', p).textContent = text;
  show(p);
  if (hideAfter) pillTimer = setTimeout(() => hide(p), hideAfter);
}

async function runDetect() {
  const session = ++ed.session;
  ed.touched = false;
  setPill('busy', t('Поиск краёв книги…'));
  const pts = await detectCorners(photo, flowKind(), (msg) => session === ed.session && setPill('busy', t(msg)));
  if (session !== ed.session || $('#editor').hidden) return;
  if (!pts) return setPill('warn', t('Края не найдены — поправьте рамку'), 3500);
  if (ed.touched) return setPill(null);
  haptic();
  animatePts(orderCorners(pts));
  setPill('ok', t('Края найдены'), 2500);
}

$('#confirm').onclick = () => finishStep(orderCorners(ed.pts));
$('#noCrop').onclick = () => finishStep([[0, 0], [photo.width, 0], [photo.width, photo.height], [0, photo.height]]);

function setBusy(busy) {
  $('#confirm').disabled = $('#noCrop').disabled = busy;
  $('small', $('#confirm')).textContent = t(busy ? 'Сохранение…' : 'Готово');
}

async function finishStep(quad) {
  const kind = flowKind();
  setBusy(true);
  try {
    const blob = await encode(warpQuad(photo, quad, kind === 'spine'));
    const data = flow.bookId ? await api.putImage(flow.bookId, kind, blob) : await api.create(kind, blob, flow.shelfId);
    flow.bookId = data.id;
    upsertBook(data);
    renderAll();
    hide($('#editor'));
    setPill(null);
    if (flow.idx < flow.order.length - 1) { flow.idx++; openCamera(); } else finishFlow();
  } catch (err) {
    toast(err.message || t('Ошибка'), { ok: false });
    setBusy(false);
  }
}
