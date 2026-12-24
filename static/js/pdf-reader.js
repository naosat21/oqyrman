'use strict';

const pr = { book: null, doc: null, page: 1, zoom: 1, seq: 0, job: null, layer: null, saveTimer: 0, saved: 0, clock: 0, lock: null, outline: [], drag: null, resize: 0 };
const prBox = $('#pdfReader'), prStage = $('#prStage'), prSheet = $('#prSheet'), prCanvas = $('#prCanvas'), prText = $('#prText');
const PAPERS = ['white', 'sepia', 'night'];
const ZOOM_MIN = 1, ZOOM_MAX = 4;
const readerIsOpen = () => !prBox.hidden;

async function openPdfReader(book) {
  if (!book?.pdf || (readerIsOpen() && pr.book === book)) return;
  await closePdfReader();
  const seq = ++pr.seq;
  Object.assign(pr, { book, page: book.page || 1, saved: book.page || 0, zoom: 1, outline: [] });
  hide($('#toast'));
  $('#prTitle').textContent = book.title || t('Без названия');
  const inHall = view === 'hall' && Boolean(hall3d) && matchMedia('(min-width: 900px)').matches;
  prBox.classList.toggle('in-hall', inHall);
  document.documentElement.classList.toggle('reading-in-hall', inHall);
  if (inHall && hall.me && here(hall.me) && !walking) hall3d.lookAtSeat(hall.me.seat);
  prBox.classList.add('loading');
  applyPaper();
  prCanvas.width = prCanvas.height = 0;
  prText.replaceChildren();
  show(prBox);
  if (!inHall) hall3d?.setActive(false);
  $('#prClose').focus({ preventScroll: true });
  tickPdfReader();
  pr.clock = setInterval(tickPdfReader, 1000);
  keepAwake();
  renderPrBar();
  try {
    const doc = await openPdf({ url: `/books/${book.id}/file` });
    if (seq !== pr.seq) return doc.loadingTask.destroy();
    pr.doc = doc;
    pr.page = clamp(pr.page, 1, doc.numPages);
    book.pages = doc.numPages;
    renderPrBar();
    await renderPdfPage();
    loadOutline(doc, seq);
  } catch (err) {
    if (seq !== pr.seq) return;
    const gone = err?.status === 404;
    if (err?.status === 401) showAuth();
    toast(gone ? t('Нет такого файла') : pdfError(err), { ok: false });
    closePdfReader();
  }
}

async function closePdfReader() {
  if (!readerIsOpen()) return;
  saveProgress();
  pr.seq++;
  clearInterval(pr.clock);
  pr.job?.cancel();
  pr.layer?.cancel();
  pr.lock?.release().catch(() => {});
  const { doc, book } = pr;
  Object.assign(pr, { book: null, doc: null, job: null, layer: null, lock: null, drag: null });
  hide(prBox);
  document.documentElement.classList.remove('reading-in-hall');
  hide($('#prQuote'));
  prText.replaceChildren();
  prCanvas.width = prCanvas.height = 0;
  hall3d?.setActive(view === 'hall');
  if (vw.book === book) { renderPdfBox(); loadNotes(); }
  if (view === 'hall') renderHallPanel();
  await doc?.loadingTask.destroy();
}

async function keepAwake() {
  if (document.hidden || !readerIsOpen()) return;
  try {
    const lock = await navigator.wakeLock?.request('screen');
    if (readerIsOpen()) pr.lock = lock; else lock?.release();
  } catch {}
}

async function renderPdfPage(turn = 0) {
  const { doc, seq, page: number } = pr;
  if (!doc) return;
  const stale = () => seq !== pr.seq || number !== pr.page || token !== pr.token;
  const token = pr.token = Symbol('page');
  pr.job?.cancel();
  pr.layer?.cancel();
  prBox.classList.add('loading');
  try {
    const page = await doc.getPage(number);
    if (stale()) return;
    const base = page.getViewport({ scale: 1 });
    const pad = innerWidth < 720 ? 12 : 48;
    const fit = Math.min((prStage.clientWidth - pad) / base.width, innerWidth < 720 ? Infinity : (prStage.clientHeight - 24) / base.height);
    const scale = Math.max(0.1, fit) * pr.zoom;
    const viewport = page.getViewport({ scale });
    const density = Math.min(devicePixelRatio || 1, 2, Math.sqrt(16e6 / (viewport.width * viewport.height)));
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.floor(viewport.width * density), height: Math.floor(viewport.height * density) });
    pr.job = page.render({ canvas, viewport, transform: density === 1 ? null : [density, 0, 0, density, 0, 0], background: '#fff' });
    await pr.job.promise;
    if (stale()) return;
    prCanvas.width = canvas.width;
    prCanvas.height = canvas.height;
    prCanvas.getContext('2d').drawImage(canvas, 0, 0);
    canvas.width = canvas.height = 0;
    prSheet.style.width = `${viewport.width}px`;
    prSheet.style.height = `${viewport.height}px`;
    prSheet.style.setProperty('--total-scale-factor', scale);
    prText.replaceChildren();
    hide($('#prQuote'));
    if (turn) {
      prStage.scrollTo(prStage.scrollLeft, 0);
      if (!reduceMotion.matches) prSheet.animate([{ transform: `translateX(${turn * 26}px)`, opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'ease-out' });
    }
    prBox.classList.remove('loading');
    const lib = await loadPdfLib();
    if (stale()) return;
    pr.layer = new lib.TextLayer({ textContentSource: page.streamTextContent(), container: prText, viewport });
    await pr.layer.render();
    page.cleanup();
  } catch (err) {
    if (err?.name === 'RenderingCancelledException' || err?.name === 'AbortException' || stale()) return;
    prBox.classList.remove('loading');
    toast(t('Не удалось показать страницу'), { ok: false });
  }
}

function goToPage(n) {
  if (!pr.doc) return;
  const next = clamp(Math.round(n) || 1, 1, pr.doc.numPages);
  if (next === pr.page) return renderPrBar();
  const turn = Math.sign(next - pr.page);
  pr.page = next;
  rustle();
  renderPrBar();
  renderPdfPage(turn);
  clearTimeout(pr.saveTimer);
  pr.saveTimer = setTimeout(saveProgress, 1500);
}

function saveProgress() {
  clearTimeout(pr.saveTimer);
  const { book, doc, page } = pr;
  if (!book || !doc || !me || page === pr.saved) return;
  pr.saved = page;
  const data = { page, pages: doc.numPages };
  if (!book.status) data.status = 'reading';
  Object.assign(book, data);
  if (data.status) { renderShelves(); if (vw.book === book) renderStatus(); }
  api.patch(book.id, data).catch(() => { if (pr.book === book) pr.saved = 0; });
}

function renderPrBar() {
  const total = pr.doc?.numPages || pr.book?.pages || 1;
  const range = $('#prRange'), input = $('#prPage');
  range.max = input.max = total;
  range.value = pr.page;
  input.value = pr.page;
  range.setAttribute('aria-valuetext', t('Страница {a} из {b}', { a: pr.page, b: total }));
  $('#prTotal').textContent = `/ ${total}`;
  $('#prPrev').disabled = pr.page <= 1;
  $('#prNext').disabled = pr.page >= total;
  $('#prZoomOut').disabled = pr.zoom <= ZOOM_MIN;
  $('#prZoomIn').disabled = pr.zoom >= ZOOM_MAX;
  prBox.classList.toggle('zoomed', pr.zoom > 1);
  $('#prToc').hidden = !pr.outline.length;
  $('#prDone').hidden = !pr.doc || pr.page < total || pr.book?.status === 'read';
}

function tickPdfReader() {
  const r = hall.me, el = $('#prTimer');
  el.hidden = !r;
  if (!r) return;
  el.classList.toggle('paused', Boolean(r.paused_at));
  $('span', el).textContent = leftText(clamp(leftOf(r, nowServer()), 0, r.minutes * 60000), true);
}

function setZoom(z) {
  const next = clamp(Math.round(z * 4) / 4, ZOOM_MIN, ZOOM_MAX);
  if (next === pr.zoom) return;
  pr.zoom = next;
  renderPrBar();
  renderPdfPage();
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
  const page = await pageOfDest(pr.outline[pick - 1].dest).catch(() => 0);
  if (page) goToPage(page); else toast(t('Не удалось найти эту главу'), { ok: false });
};
$('#prPaper').onclick = () => {
  localStorage.setItem('pdfPaper', PAPERS[(PAPERS.indexOf(paperPref()) + 1) % PAPERS.length]);
  haptic();
  applyPaper();
};
$('#prClose').onclick = () => closePdfReader();
$('#prPrev').onclick = () => goToPage(pr.page - 1);
$('#prNext').onclick = () => goToPage(pr.page + 1);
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

function selectedQuote() {
  const sel = getSelection();
  if (!sel || sel.isCollapsed || !prText.contains(sel.anchorNode)) return '';
  return sel.toString().replace(/-\n(?=\p{Ll})/gu, '').replace(/\s+/g, ' ').trim().slice(0, 5000);
}
document.addEventListener('selectionchange', () => {
  if (readerIsOpen()) $('#prQuote').hidden = !selectedQuote();
});
$('#prQuote').addEventListener('pointerdown', (e) => e.preventDefault());
$('#prQuote').onclick = async () => {
  const text = selectedQuote(), { book, page } = pr;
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

prStage.addEventListener('pointerdown', (e) => {
  pr.drag = e.pointerType === 'touch' && e.isPrimary ? { x: e.clientX, y: e.clientY, at: performance.now() } : null;
});
prStage.addEventListener('touchend', (e) => {
  const d = pr.drag, p = e.changedTouches[0];
  pr.drag = null;
  if (!d || e.touches.length || selectedQuote() || performance.now() - d.at > 700) return;
  if (prStage.scrollWidth > prStage.clientWidth + 4) return;
  const dx = p.clientX - d.x, dy = p.clientY - d.y;
  if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.6) goToPage(pr.page - Math.sign(dx));
}, { passive: true });

const PR_KEYS = {
  ArrowLeft: () => goToPage(pr.page - 1), PageUp: () => goToPage(pr.page - 1),
  ArrowRight: () => goToPage(pr.page + 1), PageDown: () => goToPage(pr.page + 1), ' ': () => goToPage(pr.page + 1),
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
  pr.resize = setTimeout(() => { if (pr.doc) renderPdfPage(); }, 180);
}).observe(prStage);
document.addEventListener('visibilitychange', () => {
  if (!readerIsOpen()) return;
  if (document.hidden) saveProgress(); else keepAwake();
});
addEventListener('pagehide', () => { if (readerIsOpen()) saveProgress(); });
