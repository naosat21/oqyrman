'use strict';

const pr = { book: null, doc: null, page: 1, zoom: 1, seq: 0, layers: [], saveTimer: 0, saved: 0, clock: 0, lock: null, outline: [], drag: null, resize: 0, pages: new Map(), geo: '', shown: [0, 0], flip: null, find: '' };
const prBox = $('#pdfReader'), prStage = $('#prStage'), prSheet = $('#prSheet'), prSlots = [$('#prLeft'), $('#prRight')];
const PAPERS = ['white', 'sepia', 'night'];
const ZOOM_MIN = 1, ZOOM_MAX = 4;
const readerIsOpen = () => !prBox.hidden;

async function openPdfReader(book) {
  if (!book?.pdf || (readerIsOpen() && pr.book === book)) return;
  await closePdfReader();
  const seq = ++pr.seq;
  Object.assign(pr, { book, page: book.page || 1, saved: book.page || 0, zoom: 1, outline: [], shown: [0, 0], find: '' });
  hide($('#toast'));
  book.opened_at = new Date().toISOString();
  delete $('#prTalk').dataset.n;
  renderTalk();
  $('#prTitle').textContent = book.title || t('Без названия');
  const inHall = view === 'hall' && Boolean(hall3d) && matchMedia('(min-width: 900px)').matches;
  prBox.classList.toggle('in-hall', inHall);
  document.documentElement.classList.toggle('reading-in-hall', inHall);
  if (inHall) hall3d?.calm(true);
  if (inHall && hall.me && here(hall.me) && !walking) hall3d.lookAtSeat(hall.me.seat);
  prBox.classList.add('loading');
  applyPaper();
  show(prBox);
  if (!inHall) hall3d?.setActive(false);
  $('#prClose').focus({ preventScroll: true });
  tickPdfReader();
  pr.clock = setInterval(tickPdfReader, 1000);
  keepAwake();
  renderPrBar();
  try {
    const text = book.pdf.format !== 'pdf' && await parseBook(await loadBookFile(book), book.pdf.format);
    const doc = text ? { numPages: text.pages } : await openPdf({ url: `/books/${book.id}/file` });
    if (seq !== pr.seq) return text ? text.close() : doc.loadingTask.destroy();
    Object.assign(pr, { doc, text: Boolean(text) });
    pr.page = clamp(pr.page, 1, doc.numPages);
    book.pages = doc.numPages;
    if (text) {
      openTextBook(text, book.id, pr.page);
      pr.outline = text.toc;
      renderPrBar();
      return await layoutText();
    }
    renderPrBar();
    await showPages();
    loadOutline(doc, seq);
  } catch (err) {
    if (seq !== pr.seq) return;
    const gone = err?.status === 404;
    if (err?.status === 401) showAuth();
    toast(gone ? t('Нет такого файла') : pdfError(err), { ok: false });
    closePdfReader();
  }
}

async function loadBookFile(book) {
  const r = await fetch(`/books/${book.id}/file`, { credentials: 'same-origin' });
  if (!r.ok) throw new ApiError(t('Ошибка сервера'), r.status);
  return r.arrayBuffer();
}

async function closePdfReader() {
  if (!readerIsOpen()) return;
  saveProgress();
  pr.seq++;
  clearInterval(pr.clock);
  pr.token = pr.landing = null;
  pr.flip?.end(false);
  dropPages();
  closeTextBook();
  pr.lock?.release().catch(() => {});
  const { doc, book } = pr;
  Object.assign(pr, { book: null, doc: null, layers: [], lock: null, drag: null, flip: null, text: false });
  hide(prBox);
  document.documentElement.classList.remove('reading-in-hall');
  hall3d?.calm(false);
  hide($('#prQuote'));
  hall3d?.setActive(view === 'hall');
  if (vw.book === book) { renderPdfBox(); loadNotes(); }
  if (view === 'hall') renderHallPanel();
  if (view === 'today') { renderTodayView(); loadReads(); }
  await doc?.loadingTask?.destroy();
}

async function keepAwake() {
  if (document.hidden || !readerIsOpen()) return;
  try {
    const lock = await navigator.wakeLock?.request('screen');
    if (readerIsOpen()) pr.lock = lock; else lock?.release();
  } catch {}
}

const spreadPref = () => localStorage.getItem('pdfSpread') !== 'off';
const spreadFits = () => prStage.clientWidth >= 860 && prStage.clientWidth > prStage.clientHeight * 1.2;
const isSpread = () => spreadPref() && spreadFits() && pr.zoom === 1 && (pr.doc?.numPages || 0) > 1;

// Left and right page of the open book; 0 is an empty side.
function pagesAt(n) {
  if (!isSpread()) return [0, n];
  const left = n - (n % 2);
  return [left, left + 1 <= pr.doc.numPages ? left + 1 : 0];
}
const lastShown = () => (pr.text ? (textAtEnd() ? pr.doc.numPages : Math.min(pr.page, pr.doc.numPages - 1)) : Math.max(...pagesAt(pr.page)));
const pageBox = () => (pr.text ? tx.el : prSheet);
function neighbour(dir) {
  const total = pr.doc?.numPages || 1;
  if (!isSpread()) return clamp(pr.page + dir, 1, total);
  const next = pr.page - (pr.page % 2) + dir * 2;
  return next > total ? pr.page : Math.max(1, next);
}

function dropPages(keep = []) {
  for (const [n, it] of pr.pages) {
    if (keep.includes(n)) continue;
    pr.pages.delete(n);
    it.dropped = true;
    it.task?.cancel();
    if (!prSheet.contains(it.canvas)) it.canvas.width = it.canvas.height = 0;
  }
  if (keep.length) return;
  for (const layer of pr.layers) layer.cancel();
  pr.layers = [];
  for (const slot of prSlots) slot.replaceChildren();
}

function preparePage(n) {
  const known = pr.pages.get(n);
  if (known) return known.ready;
  const it = { canvas: document.createElement('canvas'), done: false };
  const { doc } = pr;
  pr.pages.set(n, it);
  it.ready = (async () => {
    it.page = await doc.getPage(n);
    if (it.dropped) return it;
    const base = it.page.getViewport({ scale: 1 }), narrow = innerWidth < 720;
    const room = (prStage.clientWidth - (narrow ? 12 : 48)) / (isSpread() ? 2 : 1);
    const fit = Math.min(room / base.width, narrow ? Infinity : (prStage.clientHeight - 32) / base.height);
    it.scale = Math.max(0.1, fit) * pr.zoom;
    it.viewport = it.page.getViewport({ scale: it.scale });
    const { width, height } = it.viewport;
    const density = Math.min(devicePixelRatio || 1, 2, Math.sqrt((pr.zoom > 1 ? 16e6 : 6e6) / (width * height)));
    it.canvas.width = Math.floor(width * density);
    it.canvas.height = Math.floor(height * density);
    it.task = it.page.render({ canvas: it.canvas, viewport: it.viewport, transform: density === 1 ? null : [density, 0, 0, density, 0, 0], background: '#fff' });
    await it.task.promise;
    it.done = true;
    return it;
  })();
  it.ready.catch(() => { if (pr.pages.get(n) === it) pr.pages.delete(n); });
  return it.ready;
}
const readyPage = (n) => (n && pr.pages.get(n)?.done ? pr.pages.get(n) : null);

function placeSheet([left, right]) {
  const size = (it) => (it ? [it.viewport.width, it.viewport.height] : [0, 0]);
  const [lw, lh] = size(left), [rw, rh] = size(right);
  const w = Math.max(lw, rw), h = Math.max(lh, rh);
  const spread = isSpread();
  prSheet.classList.toggle('spread', spread);
  prSheet.style.width = `${spread ? w * 2 : w}px`;
  prSheet.style.height = `${h}px`;
}

function fillSlot(slot, it) {
  if (it && slot.firstChild === it.canvas) return;
  slot.replaceChildren();
  slot.classList.toggle('empty', !it);
  if (!it) {
    slot.style.width = isSpread() ? `${prSheet.clientWidth / 2}px` : '0';
    return;
  }
  const text = Object.assign(document.createElement('div'), { className: 'textLayer' });
  slot.style.width = `${it.viewport.width}px`;
  slot.style.height = `${it.viewport.height}px`;
  slot.style.setProperty('--total-scale-factor', it.scale);
  slot.append(it.canvas, text);
}

// Puts both sides of the turn in place and returns the leaf, still at rest.
function startFlip(dir, from, to) {
  const spread = isSpread(), [oldLeft, oldRight] = from, [newLeft, newRight] = to;
  const front = dir > 0 ? oldRight : newRight, back = spread ? (dir > 0 ? newLeft : oldLeft) : null;
  if (!front) return null;
  if (spread || dir > 0) fillSlot(prSlots[dir > 0 ? 1 : 0], dir > 0 ? newRight : newLeft);
  const { width: w, height: h } = front.viewport;
  prBox.classList.add('flipping');
  hide($('#prQuote'));
  const flip = makeFlip({ holder: prSheet, left: spread ? prSheet.clientWidth / 2 : 0, top: (prSheet.clientHeight - h) / 2, w, h, front: front.canvas, back: back?.canvas, fade: !spread, forward: dir > 0 });
  flip.done.then(() => {
    if (pr.flip === flip) pr.flip = null;
    if (!pr.flip) prBox.classList.remove('flipping');
  });
  return pr.flip = flip;
}

async function showPages(dir = 0) {
  if (pr.text) return layoutText();
  const { doc, seq } = pr;
  if (!doc) return;
  const token = pr.token = Symbol('pages');
  const stale = () => seq !== pr.seq || token !== pr.token;
  pr.landing?.();
  pr.landing = null;
  pr.flip?.end(true);
  const geo = [prStage.clientWidth, prStage.clientHeight, pr.zoom, isSpread()].join();
  if (geo !== pr.geo) {
    for (const it of pr.pages.values()) { it.dropped = true; it.task?.cancel(); }
    pr.pages = new Map();
    pr.geo = geo;
    dir = 0;
  }
  const want = pagesAt(pr.page);
  prBox.classList.add('loading');
  try {
    const old = pr.shown.map(readyPage);
    const next = await Promise.all(want.map((n) => (n ? preparePage(n) : null)));
    if (stale()) return;
    prBox.classList.remove('loading');
    if (dir && !reduceMotion.matches && old.some(Boolean)) {
      const flip = startFlip(dir, old, next);
      if (flip) {
        pr.landing = () => settlePages(next, want);
        await flip.run(true);
      }
      if (stale()) return;
      pr.landing = null;
    }
    settlePages(next, want);
    if (dir) prStage.scrollTo(prStage.scrollLeft, 0);
    await addText(next, stale);
    if (!stale()) keepNeighbours();
  } catch (err) {
    if (err?.name === 'RenderingCancelledException' || err?.name === 'AbortException' || stale()) return;
    prBox.classList.remove('loading');
    toast(t('Не удалось показать страницу'), { ok: false });
  }
}

function settlePages(next, want) {
  if (!pr.doc) return;
  placeSheet(next);
  next.forEach((it, i) => fillSlot(prSlots[i], it));
  pr.shown = want;
  hide($('#prQuote'));
}

async function addText(items, stale) {
  const lib = await loadPdfLib();
  for (const layer of pr.layers) layer.cancel();
  pr.layers = [];
  for (const [i, it] of items.entries()) {
    if (!it || stale()) continue;
    const container = $('.textLayer', prSlots[i]);
    if (!container || container.childElementCount) continue;
    const layer = new lib.TextLayer({ textContentSource: it.page.streamTextContent(), container, viewport: it.viewport });
    pr.layers.push(layer);
    await layer.render();
  }
  if (!stale()) markFound();
}

// The pages around are drawn ahead, so a turn starts at once and can follow the finger.
async function keepNeighbours() {
  const near = [pr.page, neighbour(1), neighbour(-1)].flatMap(pagesAt).filter(Boolean);
  dropPages(near);
  if (pr.zoom > 1) return;
  for (const n of near) await preparePage(n).catch(() => {});
}

function goToPage(n) {
  if (!pr.doc) return;
  const next = clamp(Math.round(n) || 1, 1, pr.doc.numPages);
  if (pr.text) return goToTextPage(next);
  if (next === pr.page) return renderPrBar();
  const same = String(pagesAt(next)) === String(pagesAt(pr.page));
  const dir = Math.sign(next - pr.page);
  pageTurned(next);
  if (!same) showPages(dir);
}

function pageTurned(next) {
  pr.page = next;
  rustle();
  renderPrBar();
  clearTimeout(pr.saveTimer);
  pr.saveTimer = setTimeout(saveProgress, 1500);
}
const turnPage = (dir) => (pr.text ? turnText(dir) : goToPage(neighbour(dir)));

function saveProgress() {
  clearTimeout(pr.saveTimer);
  const { book, doc } = pr;
  if (!book || !doc || !me) return;
  const page = lastShown() === doc.numPages ? doc.numPages : pr.page;
  if (page === pr.saved) return;
  pr.saved = page;
  const data = { page, pages: doc.numPages };
  if (!book.status) data.status = 'reading';
  Object.assign(book, data);
  if (data.status) { renderShelves(); if (vw.book === book) renderStatus(); }
  return api.patch(book.id, data).then(() => { if (pr.book === book) renderTalk(); }).catch(() => { if (pr.book === book) pr.saved = 0; });
}

function renderPrBar() {
  const total = pr.doc?.numPages || pr.book?.pages || 1;
  const range = $('#prRange'), input = $('#prPage');
  range.max = input.max = total;
  range.value = pr.page;
  input.value = pr.page;
  range.setAttribute('aria-valuetext', t('Страница {a} из {b}', { a: pr.page, b: total }));
  $('#prTotal').textContent = `/ ${total}`;
  $('#prPrev').disabled = pr.text ? textAtStart() : pr.page <= 1;
  const last = pr.doc ? lastShown() : pr.page;
  $('#prNext').disabled = last >= total;
  $('#prSpread').hidden = !spreadFits() || total < 2;
  $('#prSpread').setAttribute('aria-pressed', String(spreadPref()));
  $('#prSpread').title = t(spreadPref() ? 'Одна страница' : 'Две страницы');
  $('#prZoomOut').disabled = pr.text ? textSize() === TEXT_SIZES[0] : pr.zoom <= ZOOM_MIN;
  $('#prZoomIn').disabled = pr.text ? textSize() === TEXT_SIZES.at(-1) : pr.zoom >= ZOOM_MAX;
  for (const [id, label] of [['#prZoomOut', pr.text ? 'Мельче шрифт' : 'Уменьшить'], ['#prZoomIn', pr.text ? 'Крупнее шрифт' : 'Увеличить']]) { $(id).title = t(label); $(id).setAttribute('aria-label', t(label)); }
  prBox.classList.toggle('zoomed', pr.zoom > 1);
  $('#prToc').hidden = !pr.outline.length;
  $('#prDone').hidden = !pr.doc || last < total || pr.book?.status === 'read';
}

function tickPdfReader() {
  const r = hall.me, el = $('#prTimer');
  el.hidden = !r;
  if (!r) return;
  el.classList.toggle('paused', Boolean(r.paused_at));
  $('span', el).textContent = leftText(clamp(leftOf(r, nowServer()), 0, r.minutes * 60000), true);
}

function setZoom(z) {
  if (pr.text) return setTextSize(Math.sign(z - pr.zoom));
  const next = clamp(Math.round(z * 4) / 4, ZOOM_MIN, ZOOM_MAX);
  if (next === pr.zoom) return;
  pr.zoom = next;
  renderPrBar();
  showPages();
}

const paperPref = () => (PAPERS.includes(localStorage.getItem('pdfPaper')) ? localStorage.getItem('pdfPaper') : 'white');
const applyPaper = () => { prBox.dataset.paper = paperPref(); };

async function loadOutline(doc, seq) {
  const flat = [];
  const walk = (items, depth) => {
    for (const it of items || []) {
      if (flat.length >= 300) return;
      if (it.dest) flat.push({ title: pdfText(it.title), dest: it.dest, depth });
      if (depth < 2) walk(it.items, depth + 1);
    }
  };
  walk(await doc.getOutline().catch(() => null), 0);
  if (seq !== pr.seq) return;
  pr.outline = flat.filter((it) => it.title);
  renderPrBar();
}

async function pageOfDest(dest) {
  const target = typeof dest === 'string' ? await pr.doc.getDestination(dest) : dest;
  const ref = target?.[0];
  if (typeof ref === 'number') return ref + 1;
  return ref ? await pr.doc.getPageIndex(ref) + 1 : 0;
}

$('#prToc').onclick = async () => {
  const pick = await choose(t('Содержание'), pr.outline.map((it, i) => ({ value: i + 1, icon: it.depth ? 'chev' : 'bookmark', label: it.title })));
  if (!pick || !pr.doc) return;
  if (pr.text) return goToOffset(tx.book.blocks[pr.outline[pick - 1].block].at);
  const page = await pageOfDest(pr.outline[pick - 1].dest).catch(() => 0);
  if (page) goToPage(page); else toast(t('Не удалось найти эту главу'), { ok: false });
};
$('#prPaper').onclick = () => {
  localStorage.setItem('pdfPaper', PAPERS[(PAPERS.indexOf(paperPref()) + 1) % PAPERS.length]);
  haptic();
  applyPaper();
};
$('#prClose').onclick = () => closePdfReader();
$('#prPrev').onclick = () => turnPage(-1);
$('#prNext').onclick = () => turnPage(1);
$('#prSpread').onclick = () => {
  localStorage.setItem('pdfSpread', spreadPref() ? 'off' : 'on');
  haptic();
  if (pr.zoom > 1) pr.zoom = 1;
  renderPrBar();
  showPages();
};
$('#prZoomIn').onclick = () => setZoom(pr.zoom + 0.25);
$('#prZoomOut').onclick = () => setZoom(pr.zoom - 0.25);
$('#prRange').oninput = () => { $('#prPage').value = $('#prRange').value; };
$('#prRange').onchange = () => goToPage(+$('#prRange').value);
$('#prPage').onchange = () => goToPage(+$('#prPage').value);
$('#prDone').onclick = () => {
  const { book } = pr;
  closePdfReader();
  setBookStatus(book, 'read');
};

const selectedSlot = () => {
  const node = getSelection()?.anchorNode;
  if (pr.text) return tx.view.contains(node) ? 0 : -1;
  return node ? prSlots.findIndex((slot) => slot.contains(node)) : -1;
};
function selectedQuote() {
  const sel = getSelection();
  if (!sel || sel.isCollapsed || selectedSlot() < 0) return '';
  return sel.toString().replace(/-\n(?=\p{Ll})/gu, '').replace(/\s+/g, ' ').trim().slice(0, 5000);
}
document.addEventListener('selectionchange', () => {
  if (readerIsOpen()) $('#prQuote').hidden = !selectedQuote();
});
$('#prQuote').addEventListener('pointerdown', (e) => e.preventDefault());
$('#prQuote').onclick = async () => {
  const text = selectedQuote(), { book } = pr, page = pr.text ? textSelectionPage() : pr.shown[selectedSlot()] || pr.page;
  if (!text || !book) return;
  getSelection().removeAllRanges();
  hide($('#prQuote'));
  haptic();
  try {
    await api.addNote(book.id, { kind: 'quote', text, page });
    book.notes_count = (book.notes_count || 0) + 1;
    toast(t('Цитата сохранена'));
  } catch (err) { toast(err.message, { ok: false }); }
};

// Pull the page: a finger anywhere on it, a mouse by its outer edge.
function grabSide(e) {
  const box = pageBox().getBoundingClientRect(), edge = Math.max(28, box.width * 0.07);
  if (e.clientY < box.top || e.clientY > box.bottom) return 0;
  if (Math.abs(e.clientX - box.right) < edge) return 1;
  return Math.abs(e.clientX - box.left) < edge ? -1 : 0;
}
prStage.addEventListener('pointerdown', (e) => {
  pr.drag = null;
  if (!e.isPrimary || e.button || pr.zoom > 1 || !pr.doc) return;
  const touch = e.pointerType === 'touch', side = touch ? 0 : grabSide(e);
  if (!touch && !side) return;
  if (!touch) e.preventDefault();
  pr.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now(), side, touch, dx: 0, flip: null, dir: 0 };
});
prStage.addEventListener('pointermove', (e) => {
  const d = pr.drag;
  if (!d) {
    if (e.pointerType === 'mouse') prStage.classList.toggle('grab', pr.zoom === 1 && Boolean(grabSide(e)));
    return;
  }
  if (d.id !== e.pointerId) return;
  d.dx = e.clientX - d.x;
  if (!d.dir) {
    const dy = Math.abs(e.clientY - d.y);
    if (Math.abs(d.dx) < 10 && dy < 10) return;
    if (Math.abs(d.dx) < dy || selectedQuote()) { pr.drag = null; return; }
    d.dir = d.dx < 0 ? 1 : -1;
    prStage.setPointerCapture(e.pointerId);
    if (pr.text) {
      d.next = nextScreen(d.dir) ? pr.page + d.dir : pr.page;
      if (!pr.flip && !reduceMotion.matches) d.flip = grabText(d.dir);
      return;
    }
    d.next = neighbour(d.dir);
    const from = pr.shown.map(readyPage), want = pagesAt(d.next), to = want.map(readyPage);
    const able = d.next !== pr.page && !pr.flip && !reduceMotion.matches && want.every((n, i) => !n || to[i]) && pr.shown.every((n, i) => !n || from[i]);
    if (able) {
      d.from = from;
      d.flip = startFlip(d.dir, from, to);
    }
  }
  if (!d.flip) return;
  const spread = pr.text ? tx.geo.spread : isSpread(), moved = d.dx / (pageBox().clientWidth / (spread ? 2 : 1));
  d.flip.follow(clamp((d.dir > 0 ? 1 : spread ? -1 : 0) + moved, -1, 1));
});
async function releasePage(e) {
  const d = pr.drag;
  if (!d || d.id !== e.pointerId) return;
  pr.drag = null;
  const cancelled = e.type === 'pointercancel', pull = -d.dx * d.dir, quick = performance.now() - d.at < 350 && pull > 30;
  if (!d.dir) {
    if (d.side && !cancelled) turnPage(d.side);
    return;
  }
  const turned = !cancelled && d.next !== pr.page && (quick || pull > pageBox().clientWidth * 0.25);
  if (!d.flip) return turned && (pr.text ? turnText(d.dir) : goToPage(d.next));
  if (pr.flip !== d.flip) return;
  const before = pr.shown, token = pr.token;
  await d.flip.run(turned);
  if (pr.text) return turned && textArrived();
  if (!pr.doc || token !== pr.token) return;
  if (turned) {
    pageTurned(d.next);
    showPages();
  } else settlePages(d.from, before);
  if (!turned) addText(d.from, () => token !== pr.token);
}
prStage.addEventListener('pointerup', releasePage);
prStage.addEventListener('pointercancel', releasePage);

$('#prFind').onclick = async () => {
  const { doc, seq } = pr;
  if (!doc) return;
  const query = await promptText(t('Поиск в книге'), pr.find, t('Найти'), { placeholder: t('Слово или фраза'), max: 60 });
  if (!query || seq !== pr.seq) return;
  const need = fold(query), hits = [];
  prBox.classList.add('loading');
  toast(t('Ищем…'));
  if (pr.text) hits.push(...await findInText(query));
  for (let n = 1; !pr.text && n <= doc.numPages && hits.length < 100 && seq === pr.seq; n++) {
    const page = await doc.getPage(n).catch(() => null);
    const content = await page?.getTextContent().catch(() => null);
    const text = (content?.items || []).map((it) => (it.str || '') + (it.hasEOL ? ' ' : '')).join('').replace(/\s+/g, ' ');
    const at = fold(text).indexOf(need);
    if (at >= 0) hits.push({ n, text: text.slice(Math.max(0, at - 40), at + need.length + 60).trim() });
  }
  if (seq !== pr.seq) return;
  prBox.classList.remove('loading');
  hide($('#toast'));
  pr.find = hits.length ? query : '';
  if (!hits.length) return toast(t('В этой книге такого текста нет'), { ok: false });
  const pick = await choose(t('Найдено: {n}', { n: hits.length }), hits.map((h, i) => ({ value: i + 1, icon: 'search', tone: 'sky', label: `… ${h.text} …`, sub: t('Страница {a} из {b}', { a: h.n, b: doc.numPages }) })), query);
  if (pr.text) {
    tx.find = pr.find;
    if (pick) await goToOffset(hits[pick - 1].at);
    return markText();
  }
  if (pick) goToPage(hits[pick - 1].n);
  markFound();
};
function markFound() {
  const need = fold(pr.find || '');
  for (const span of $$('.textLayer span', prSheet)) span.classList.toggle('found', Boolean(need) && fold(span.textContent).includes(need));
}

const PR_KEYS = {
  ArrowLeft: () => turnPage(-1), PageUp: () => turnPage(-1),
  ArrowRight: () => turnPage(1), PageDown: () => turnPage(1), ' ': () => turnPage(1),
  f: () => $('#prFind').click(),
  Home: () => goToPage(1), End: () => goToPage(Infinity),
  '+': () => setZoom(pr.zoom + 0.25), '=': () => setZoom(pr.zoom + 0.25), '-': () => setZoom(pr.zoom - 0.25),
};
// Runs before the hall gets the key, so the avatar does not walk while its owner reads.
addEventListener('keydown', (e) => {
  if (!readerIsOpen() || !$('#menu').hidden || $$('.overlay.center').some((el) => !el.hidden)) return;
  if (e.key === 'Escape') { e.stopPropagation(); return closePdfReader(); }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.matches('input') || (e.key === ' ' && e.target.matches('button'))) return e.stopPropagation();
  e.stopPropagation();
  const act = PR_KEYS[e.key];
  if (!act) return;
  e.preventDefault();
  act();
}, { capture: true });

new ResizeObserver(() => {
  clearTimeout(pr.resize);
  pr.resize = setTimeout(() => { if (pr.doc) { renderPrBar(); showPages(); } }, 180);
}).observe(prStage);
document.addEventListener('visibilitychange', () => {
  if (!readerIsOpen()) return;
  if (document.hidden) saveProgress(); else keepAwake();
});
addEventListener('pagehide', () => { if (readerIsOpen()) saveProgress(); });
