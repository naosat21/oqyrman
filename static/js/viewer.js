'use strict';

const vw = { book: null, angle: 32, drag: null, moved: false, notes: [], noteKind: 'note', editing: null };
const book3d = $('#book3d');
const vStage = $('#vStage');
const vWrap = $('#viewerWrap');

function openViewer(book, focusTitle = false) {
  vw.book = book;
  cancelPress();
  hide($('#toast'));
  show($('#viewer'));
  vWrap.classList.remove('snap');
  vWrap.style.transform = '';
  $('#viewerBackdrop').style.opacity = '';
  vWrap.style.animation = 'none'; void vWrap.offsetWidth; vWrap.style.animation = '';
  $('#vPanel').scrollTop = 0;

  $('#bTitle').value = book.title;
  $('#bAuthor').value = book.author;
  vw.saved = { title: book.title, author: book.author };
  renderInfoState();
  renderStatus();
  renderFacing();
  renderSize();
  renderShelfPick();
  $('#viewerMeta').textContent = t('Добавлена {date}', { date: fmtDate(book.created_at, true) });
  resetNoteForm();
  renderViewer(hasBoth(book));
  renderActions();
  renderPdfBox();
  loadNotes();
  if (focusTitle) setTimeout(() => $('#bTitle').focus(), 450);
}

function closeViewer() {
  if ($('#viewer').hidden) return;
  saveInfo();
  hide($('#viewer'));
  vw.book = null;
  if (view === 'notes') loadAllNotes();
}

const hasBoth = (book) => !!(book.images.spine && book.images.cover);

function renderViewer(intro) {
  const book = vw.book;
  const sw = vStage.clientWidth, sh = vStage.clientHeight;
  book3d.classList.remove('animate');
  if (hasBoth(book)) {
    const sp = book.images.spine, cv = book.images.cover;
    const rc = cv.height / cv.width, rs = sp.height / sp.width;
    const H = Math.min(sh * 0.78, sw * 0.55 * rc);
    const W = H / rc, T = Math.min(W * 0.5, H / rs);
    book3d.className = 'book3d';
    Object.assign(book3d.style, { width: W + 'px', height: H + 'px' });
    const face = (cls, w, h, tf, inner = '') =>
      `<div class="face ${cls}" style="width:${w}px;height:${h}px;left:${(W - w) / 2}px;top:${(H - h) / 2}px;transform:${tf}">${inner}</div>`;
    book3d.innerHTML =
      face('front', W, H, `translateZ(${T / 2}px)`, `<img src="${cv.url}" alt="${t('Обложка')}">`) +
      face('back', W, H, `rotateY(180deg) translateZ(${T / 2}px)`, book.images.back ? `<img src="${book.images.back.url}" alt="${t('Задняя обложка')}">` : '') +
      face('spine', T, H, `rotateY(-90deg) translateZ(${W / 2}px)`, `<img src="${sp.url}" alt="${t('Корешок')}">`) +
      face('pages', T, H, `rotateY(90deg) translateZ(${W / 2 - 1}px)`) +
      face('pages-h', W - 2, T, `rotateX(90deg) translateZ(${H / 2 - 1}px)`) +
      face('pages-h', W - 2, T, `rotateX(-90deg) translateZ(${H / 2 - 1}px)`);
    tintBack(cv.url);
    if (intro) {
      setAngle(90, false);
      requestAnimationFrame(() => requestAnimationFrame(() => setAngle(32, true)));
    } else setAngle(vw.angle, false);
  } else {
    const kind = faceOf(book), img = book.images[kind], r = img.height / img.width;
    const H = Math.min(sh * 0.78, sw * (kind === 'spine' ? 0.5 : 0.75) * r);
    book3d.className = 'book3d flat';
    Object.assign(book3d.style, { width: H / r + 'px', height: H + 'px', transform: '' });
    book3d.innerHTML = `<img src="${img.url}" alt="${t(KIND[kind])}">`;
  }
  $('#faceSeg').hidden = !hasBoth(book);
  $('#faceSeg [data-angle="180"]').hidden = !book.images.back;
}

function tintBack(url) {
  const img = new Image();
  img.onload = () => {
    const c = Object.assign(document.createElement('canvas'), { width: 1, height: 1 });
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, 1, 1);
    const [r, gr, b] = g.getImageData(0, 0, 1, 1).data;
    $('.back', book3d)?.style.setProperty('--back', `rgb(${r * .7 | 0},${gr * .7 | 0},${b * .7 | 0})`);
  };
  img.src = url;
}

function setAngle(a, animate) {
  vw.angle = a;
  book3d.classList.toggle('animate', animate);
  book3d.style.transform = `rotateX(-9deg) rotateY(${a}deg)`;
  const norm = ((a % 360) + 360) % 360;
  const near = [0, 32, 90, 180].reduce((best, v) => (Math.abs(norm - v) < Math.abs(norm - best) ? v : best), 0);
  const exact = Math.abs(norm - near) < 14 || (near === 0 && norm > 346);
  $$('#faceSeg button').forEach((b) => b.classList.toggle('on', exact && +b.dataset.angle === near));
}

function visibleFace() {
  const book = vw.book;
  if (!hasBoth(book)) return faceOf(book);
  const norm = ((vw.angle % 360) + 360) % 360;
  if (norm > 60 && norm < 120) return 'spine';
  return norm >= 120 && norm <= 240 ? 'back' : 'cover';
}

$('#faceSeg').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const target = +b.dataset.angle;
  setAngle(target + Math.round((vw.angle - target) / 360) * 360, true);
};

vStage.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button')) return;
  vw.drag = { x: e.clientX, y: e.clientY, angle: vw.angle, axis: null, t: performance.now() };
  vw.moved = false;
  vStage.setPointerCapture(e.pointerId);
});
vStage.addEventListener('pointermove', (e) => {
  const d = vw.drag;
  if (!d) return;
  const dx = e.clientX - d.x, dy = e.clientY - d.y;
  if (!d.axis && Math.hypot(dx, dy) > 8) d.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
  vw.moved = !!d.axis;
  if (d.axis === 'x' && hasBoth(vw.book)) setAngle(d.angle + dx * 0.6, false);
  if (d.axis === 'y') {
    const off = Math.max(0, dy);
    vWrap.style.transform = `translateY(${off}px)`;
    $('#viewerBackdrop').style.opacity = String(1 - Math.min(1, off / 500));
  }
});
function endStageDrag(e) {
  const d = vw.drag;
  vw.drag = null;
  if (!d || d.axis !== 'y') return;
  const dy = (e?.clientY ?? d.y) - d.y;
  const fast = dy / (performance.now() - d.t) > 0.6;
  vWrap.classList.add('snap');
  if (dy > 110 || (fast && dy > 40)) {
    vWrap.style.transform = 'translateY(100%)';
    $('#viewerBackdrop').style.opacity = '0';
    setTimeout(closeOverlays, 260);
  } else {
    vWrap.style.transform = '';
    $('#viewerBackdrop').style.opacity = '';
  }
}
vStage.addEventListener('pointerup', endStageDrag);
vStage.addEventListener('pointercancel', endStageDrag);
vStage.addEventListener('click', (e) => { if (e.target === vStage && !vw.moved) closeOverlays(); vw.moved = false; });

const infoValue = () => ({ title: $('#bTitle').value.trim(), author: $('#bAuthor').value.trim() });
const infoDirty = () => !!vw.book && !!vw.saved && (infoValue().title !== vw.saved.title.trim() || infoValue().author !== vw.saved.author.trim());
let infoStateTimer = null;
function renderInfoState(saved = false) {
  const dirty = infoDirty();
  $('#infoSave').hidden = !dirty;
  $('#infoState').hidden = dirty || !saved;
  clearTimeout(infoStateTimer);
  if (saved) infoStateTimer = setTimeout(() => hide($('#infoState')), 2200);
}
async function saveInfo() {
  if (!infoDirty()) return;
  const b = vw.book;
  const data = infoValue();
  const btn = $('#infoSave');
  btn.disabled = true;
  try {
    const fresh = await api.patch(b.id, data);
    b.title = fresh?.title ?? data.title;
    b.author = fresh?.author ?? data.author;
    const el = $(`.book[data-id="${b.id}"]`);
    if (el) el.title = bookLabel(b);
    if (vw.book === b) {
      vw.saved = { title: b.title, author: b.author };
      renderInfoState(true);
      haptic();
    }
  } catch (err) { toast(err.message, { ok: false }); } finally { btn.disabled = false; }
}
for (const id of ['#bTitle', '#bAuthor']) $(id).addEventListener('input', () => renderInfoState());
$('#infoSave').onclick = saveInfo;
$('#bTitle').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#bAuthor').focus(); });
$('#bAuthor').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.target.blur(); saveInfo(); } });

function renderSize() {
  const book = vw.book, s = book.scale || 1;
  $('#sizeRange').value = s;
  $('#sizeOut').textContent = pct(s);
  $('#sizeDown').disabled = s <= SCALE_MIN;
  $('#sizeUp').disabled = s >= SCALE_MAX;
  $$('#sizePresets button').forEach((b) => b.classList.toggle('on', Math.abs(+b.dataset.s - s) < 0.001));
  const list = shelfBooks(book.shelf_id), i = list.indexOf(book);
  const box = $('#sizePreview'), H = box.clientHeight - 12 || 104;
  box.innerHTML = [list[i - 1], book, list[i + 1]].filter(Boolean).map((b) => {
    const { face, img, w, h } = bookSize(b, H, box.clientWidth * 0.5 || 160);
    return `<i class="pv ${face}${b === book ? ' me' : ''}" style="width:${w}px;height:${h}px"><img src="${img.url}" alt=""></i>`;
  }).join('');
}

function renderFacing() {
  const book = vw.book, face = faceOf(book);
  $('#facingBox').hidden = !(book.images.spine && book.images.cover);
  for (const b of $$('#facingSeg button')) {
    const on = b.dataset.facing === face;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  }
}

function refreshFacing() {
  renderFacing();
  renderSize();
  renderShelves();
}

$('#facingSeg').onclick = (e) => {
  const b = e.target.closest('[data-facing]');
  const book = vw.book;
  if (!b || !book || faceOf(book) === b.dataset.facing) return;
  const prev = book.facing ?? null;
  book.facing = b.dataset.facing;
  refreshFacing();
  haptic();
  api.patch(book.id, { facing: book.facing }).catch((err) => {
    book.facing = prev;
    if (vw.book === book) refreshFacing();
    else renderShelves();
    toast(err.message, { ok: false });
  });
};

let sizeSave = 0;
function setScale(v) {
  const book = vw.book;
  const s = clamp(Math.round(v * 20) / 20, SCALE_MIN, SCALE_MAX);
  if (s === (book.scale || 1)) return;
  book.scale = s;
  renderSize();
  renderShelves();
  haptic();
  clearTimeout(sizeSave);
  sizeSave = setTimeout(() => api.patch(book.id, { scale: s }).catch((err) => toast(err.message, { ok: false })), 450);
}
$('#sizeRange').oninput = () => setScale(+$('#sizeRange').value);
$('#sizeDown').onclick = () => setScale((vw.book.scale || 1) - 0.05);
$('#sizeUp').onclick = () => setScale((vw.book.scale || 1) + 0.05);
$('#sizePresets').onclick = (e) => { const b = e.target.closest('[data-s]'); if (b) setScale(+b.dataset.s); };

function renderActions() {
  const book = vw.book, parts = [];
  for (const k of ['spine', 'cover', 'back']) {
    if (!book.images[k]) parts.push(`<button class="btn ${k === 'back' ? 'soft' : 'primary'}" data-act="add" data-kind="${k}">${icon('camera')}${t(`Снять ${KIND_ACC[k]}`)}</button>`);
  }
  parts.push(`<button class="btn" data-act="retake">${icon('retake')}${t('Переснять')}</button>`);
  parts.push(`<button class="btn square danger-ghost" data-act="delete" aria-label="${t('Удалить книгу')}">${icon('trash')}</button>`);
  $('#viewerActions').innerHTML = parts.join('');
}

$('#viewerActions').onclick = async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const book = vw.book;
  if (b.dataset.act === 'add') startSingle(book, b.dataset.kind);
  if (b.dataset.act === 'retake') startSingle(book, visibleFace());
  if (b.dataset.act === 'delete') {
    const ok = await ask(t('Удалить книгу?'), t('Фото, заметки и цитаты этой книги удалятся без возможности восстановления.'), t('Удалить'));
    if (!ok) return;
    try {
      await api.remove(book.id);
      loadRewards();
      books = books.filter((x) => x.id !== book.id);
      closeOverlays();
      renderAll();
      toast(t('Книга удалена'));
    } catch (err) { toast(err.message, { ok: false }); }
  }
};
