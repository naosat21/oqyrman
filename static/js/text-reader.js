'use strict';

// Reader for EPUB and FB2. The book is laid out in columns piece by piece, so only a small part is in the page at once.
const tx = { book: null, el: $('#prText'), view: $('#prText .tx-view'), chunks: [], ready: new Map(), at: 0, chunk: 0, screen: 0, geo: null, find: '', busy: false };
const TEXT_SIZES = [14, 16, 18, 20, 22, 25, 28, 32];
const textSize = () => (TEXT_SIZES.includes(+localStorage.getItem('textSize')) ? +localStorage.getItem('textSize') : 18);
const pageOfOffset = (at) => clamp(Math.floor(at / TEXT_PAGE) + 1, 1, tx.book.pages);

function openTextBook(parsed, bookId, page) {
  const chunks = [];
  let chunk = null;
  parsed.blocks.forEach((block, i) => {
    if (!chunk || block.start || block.at - chunk.at > CHUNK_CHARS) chunks.push(chunk = { at: block.at, first: i, last: i });
    chunk.last = i;
  });
  let at = (page - 1) * TEXT_PAGE;
  try { const [id, exact] = JSON.parse(localStorage.getItem('textPlace')) || []; if (id === bookId && Math.floor(exact / TEXT_PAGE) + 1 === page) at = exact; } catch {}
  Object.assign(tx, { book: parsed, id: bookId, chunks, ready: new Map(), at, chunk: 0, screen: 0, find: '', geo: null });
  show(tx.el);
  hide(prSheet);
}

function closeTextBook() {
  if (!tx.book) return;
  tx.book.close();
  Object.assign(tx, { book: null, chunks: [], ready: new Map(), geo: null });
  tx.view.replaceChildren();
  CSS.highlights?.delete('found');
  hide(tx.el);
  show(prSheet);
}

function textGeometry() {
  const w = prStage.clientWidth, h = prStage.clientHeight, narrow = innerWidth < 720, spread = spreadPref() && spreadFits();
  const paper = Math.floor(spread ? Math.min(w - 48, 1240, h * 1.6) : Math.min(w - (narrow ? 0 : 48), 760)), tall = h - (narrow ? 0 : 32);
  const pad = narrow ? 22 : Math.round(paper * (spread ? 0.045 : 0.08)), top = narrow ? 22 : 44, gap = pad * 2;
  const col = Math.floor(spread ? (paper - gap * 2) / 2 : paper - gap);
  return { key: [paper, tall, spread, textSize()].join(), paper, tall, pad: (paper - (spread ? col * 2 + gap : col)) / 2, top, col, gap, step: col + gap, per: spread ? 2 : 1, high: tall - top * 2, spread };
}

function columns(el, g) {
  el.style.cssText = `width:${g.col}px;height:${g.high}px;column-width:${g.col}px;column-gap:${g.gap}px`;
}

// Lays out one piece of the book and remembers where every paragraph went.
function prepareChunk(i) {
  if (!tx.chunks[i]) return Promise.resolve(null);
  if (tx.ready.has(i)) return tx.ready.get(i).promise;
  const { book, geo: g } = tx, { first, last } = tx.chunks[i], it = { i, first, last, done: false };
  tx.ready.set(i, it);
  it.promise = (async () => {
    const el = it.el = document.createElement('div');
    el.className = 'tx-chunk';
    columns(el, g);
    for (let b = first; b <= last; b++) el.append(book.blocks[b].el);
    await Promise.all($$('img[data-key]:not([src])', el).map(async (img) => {
      const url = await book.imageUrl(img.dataset.key);
      if (!url) return img.remove();
      img.src = url;
      await img.decode().catch(() => {});
    }));
    if (tx.ready.get(i) !== it) return null;
    tx.view.append(el);
    const box = el.getBoundingClientRect();
    it.parts = [];
    it.cols = 1;
    for (let b = first; b <= last; b++) {
      const rects = [...book.blocks[b].el.getClientRects()].map((r) => ({ col: Math.max(0, Math.floor((r.left - box.left) / g.step + 0.02)), top: r.top - box.top, h: r.height }));
      it.parts.push(rects);
      if (rects.length) it.cols = Math.max(it.cols, rects.at(-1).col + 1);
    }
    it.screens = Math.ceil(it.cols / g.per);
    it.done = true;
    return it;
  })();
  return it.promise;
}
const readyChunk = (i) => (tx.ready.get(i)?.done ? tx.ready.get(i) : null);

function offsetOf(it, screen) {
  const col = screen * tx.geo.per;
  for (let k = 0; k < it.parts.length; k++) {
    const parts = it.parts[k];
    if (!parts.length || parts.at(-1).col < col) continue;
    const block = tx.book.blocks[it.first + k];
    if (parts[0].col >= col) return block.at;
    const total = parts.reduce((n, p) => n + p.h, 0) || 1, before = parts.filter((p) => p.col < col).reduce((n, p) => n + p.h, 0);
    return block.at + Math.min(block.len - 1, Math.ceil((block.len * before) / total) + 1);
  }
  return tx.book.blocks[it.last].at;
}
const chunkOf = (at) => Math.max(0, tx.chunks.findLastIndex((c) => c.at <= at));
function screenOf(it, at) {
  let k = 0;
  while (k < it.last - it.first && tx.book.blocks[it.first + k + 1].at <= at) k++;
  const parts = it.parts[k], block = tx.book.blocks[it.first + k];
  if (!parts.length) return 0;
  let rest = ((at - block.at) / block.len) * parts.reduce((n, p) => n + p.h, 0);
  for (const p of parts) { if (rest <= p.h) return Math.floor(p.col / tx.geo.per); rest -= p.h; }
  return Math.floor(parts.at(-1).col / tx.geo.per);
}

function placeText(it, screen) {
  for (const el of tx.view.children) el.classList.toggle('on', el === it.el);
  it.el.style.transform = `translateX(${-screen * tx.geo.per * tx.geo.step}px)`;
  Object.assign(tx, { chunk: it.i, screen });
}
const textAtStart = () => !tx.chunk && !tx.screen;
const textAtEnd = () => tx.chunk === tx.chunks.length - 1 && tx.screen >= (readyChunk(tx.chunk)?.screens || 1) - 1;

function textArrived(moved = true) {
  tx.at = offsetOf(readyChunk(tx.chunk), tx.screen);
  pr.page = textAtEnd() ? tx.book.pages : pageOfOffset(tx.at);
  localStorage.setItem('textPlace', JSON.stringify([tx.id, tx.at]));
  hide($('#prQuote'));
  markText();
  renderPrBar();
  if (moved) pageTurned(pr.page);
  keepChunks();
}

async function keepChunks() {
  const { chunk, geo } = tx;
  for (const [i, it] of tx.ready) if (Math.abs(i - chunk) > 1) { it.el?.remove(); tx.ready.delete(i); }
  for (const i of [chunk + 1, chunk - 1]) {
    await new Promise((resolve) => { (window.requestIdleCallback || setTimeout)(resolve); });
    if (!tx.book || tx.chunk !== chunk || tx.geo !== geo) return;
    await prepareChunk(i).catch(() => {});
  }
}

async function layoutText() {
  if (!tx.book) return;
  pr.flip?.end(true);
  const g = textGeometry(), { at } = tx;
  if (g.key !== tx.geo?.key) {
    tx.geo = g;
    tx.ready = new Map();
    tx.view.replaceChildren();
    tx.el.classList.toggle('spread', g.spread);
    tx.el.style.cssText = `width:${g.paper}px;height:${g.tall}px;--text-size:${textSize()}px`;
    tx.view.style.cssText = `left:${g.pad}px;top:${g.top}px;width:${g.per * g.step - g.gap}px;height:${g.high}px`;
    await document.fonts.load(`${textSize()}px Literata`, 'Аa').catch(() => {});
  }
  await goToOffset(at, false);
}

async function goToOffset(at, moved = true) {
  const { book, geo } = tx, i = chunkOf(at);
  pr.flip?.end(true);
  prBox.classList.add('loading');
  const it = await prepareChunk(i).catch(() => null);
  if (tx.book !== book || tx.geo !== geo || !it) return;
  prBox.classList.remove('loading');
  placeText(it, clamp(screenOf(it, at), 0, it.screens - 1));
  textArrived(moved);
}
const goToTextPage = (n) => { if (n === tx.book.pages) return goToOffset(tx.book.length - 1); return n === pr.page ? renderPrBar() : goToOffset((n - 1) * TEXT_PAGE); };

function nextScreen(dir) {
  const it = readyChunk(tx.chunk);
  if (!it) return null;
  if (tx.screen + dir >= 0 && tx.screen + dir < it.screens) return { i: tx.chunk, screen: () => tx.screen + dir };
  return tx.chunks[tx.chunk + dir] ? { i: tx.chunk + dir, screen: (to) => (dir > 0 ? 0 : to.screens - 1) } : null;
}

async function turnText(dir) {
  if (tx.busy) return;
  pr.flip?.end(true);
  const next = nextScreen(dir), { book, geo } = tx;
  if (!next) return;
  tx.busy = true;
  try {
    if (!await prepareChunk(next.i) || tx.book !== book || tx.geo !== geo) return;
    const flip = reduceMotion.matches ? null : grabText(dir);
    if (!flip) {
      const to = readyChunk(next.i);
      placeText(to, next.screen(to));
    } else flip.run(true);
    textArrived();
  } finally { tx.busy = false; }
}

// One page as a light copy: only the paragraphs that are on it, broken at the same places.
function copyPage(it, col) {
  const g = tx.geo, page = document.createElement('div');
  page.className = 'tx-page';
  page.style.cssText = `width:${g.spread ? g.paper / 2 : g.paper}px`;
  const hits = it?.parts.map((p, k) => k).filter((k) => it.parts[k].some((p) => p.col === col)) || [];
  if (!hits.length) return page;
  const start = it.parts[hits[0]][0], el = document.createElement('div'), space = document.createElement('div');
  el.className = 'tx-chunk on';
  columns(el, g);
  space.style.height = `${start.top}px`;
  el.append(space, ...hits.map((k) => tx.book.blocks[it.first + k].el.cloneNode(true)));
  el.children[1].style.marginTop = 0;
  const right = g.spread && col % 2;
  el.style.left = `${right ? g.gap / 2 : g.pad}px`;
  el.style.top = `${g.top}px`;
  el.style.transform = `translateX(${-(col - start.col) * g.step}px)`;
  const clip = document.createElement('div');
  clip.className = 'tx-clip';
  clip.style.cssText = `left:${right ? g.gap / 2 : g.pad}px;top:${g.top}px;width:${g.col}px;height:${g.high}px`;
  el.style.left = el.style.top = 0;
  clip.append(el);
  page.append(clip);
  return page;
}

// Starts a turn: the next page already lies below, the old one is the leaf in the hand.
function grabText(dir) {
  const next = nextScreen(dir), from = readyChunk(tx.chunk), to = next && readyChunk(next.i);
  if (!to || pr.flip) return null;
  const g = tx.geo, was = tx.screen, now = next.screen(to), a = was * g.per, b = now * g.per;
  const leaf = document.createElement('div'), back = document.createElement('div'), still = [];
  leaf.className = 'tx-leaf';
  const side = (page, cls) => { page.classList.add(cls); page.append(document.createElement('i')); return page; };
  if (g.spread) {
    leaf.style.cssText = `left:${g.paper / 2}px;width:${g.paper / 2}px`;
    still.push(dir > 0 ? copyPage(from, a) : copyPage(from, a + 1));
    if (dir < 0) still[0].style.left = `${g.paper / 2}px`;
    leaf.append(side(dir > 0 ? copyPage(from, a + 1) : copyPage(to, b + 1), 'front'), side(dir > 0 ? copyPage(to, b) : copyPage(from, a), 'back'));
  } else {
    if (dir < 0) still.push(copyPage(from, a));
    back.className = 'tx-page';
    back.style.width = `${g.paper}px`;
    leaf.append(side(dir > 0 ? copyPage(from, a) : copyPage(to, b), 'front'), side(back, 'back'));
  }
  for (const page of still) page.classList.add('still');
  tx.el.append(...still, leaf);
  placeText(to, now);
  prBox.classList.add('flipping');
  const [front, reverse] = $$('i', leaf);
  let at = dir > 0 ? 0 : 1, frame = 0, settle;
  const done = new Promise((resolve) => { settle = resolve; });
  const seek = (k) => {
    at = clamp(k, 0, 1);
    leaf.style.transform = `perspective(2600px) rotateY(${-180 * at}deg)`;
    front.style.opacity = Math.sin(Math.PI * Math.min(at, 0.5)) * 0.55;
    reverse.style.opacity = Math.sin(Math.PI * Math.max(at, 0.5)) * 0.4;
    if (!g.spread) leaf.style.opacity = clamp((1 - at) / 0.4, 0, 1);
  };
  const flip = {
    done, seek,
    follow: (edge) => seek(Math.acos(clamp(edge, -1, 1)) / Math.PI),
    end(turned) {
      cancelAnimationFrame(frame);
      if (pr.flip !== flip) return;
      pr.flip = null;
      leaf.remove();
      for (const page of still) page.remove();
      prBox.classList.remove('flipping');
      if (!turned) placeText(from, was);
      settle(turned);
    },
    run(turned) {
      const start = performance.now(), begin = at, goal = turned === dir > 0 ? 1 : 0, time = Math.max(160, 620 * Math.abs(goal - begin));
      const step = (now2) => {
        const k = clamp((now2 - start) / time, 0, 1);
        seek(begin + (goal - begin) * (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2));
        if (k < 1) frame = requestAnimationFrame(step); else flip.end(turned);
      };
      frame = requestAnimationFrame(step);
      return done;
    },
  };
  seek(at);
  return pr.flip = flip;
}

function setTextSize(dir) {
  const next = TEXT_SIZES[TEXT_SIZES.indexOf(textSize()) + dir];
  if (!next) return;
  localStorage.setItem('textSize', next);
  renderPrBar();
  layoutText();
}

function textSelectionPage() {
  const node = getSelection()?.anchorNode, chunk = readyChunk(tx.chunk);
  const k = chunk ? tx.book.blocks.slice(chunk.first, chunk.last + 1).findIndex((b) => b.el.contains(node)) : -1;
  return k < 0 ? pr.page : Math.max(pr.page, pageOfOffset(tx.book.blocks[chunk.first + k].at));
}

async function findInText(query) {
  const need = fold(query), hits = [];
  for (const block of tx.book.blocks) {
    if (hits.length >= 100) break;
    const text = block.el.textContent.replace(/\s+/g, ' '), i = fold(text).indexOf(need);
    if (i >= 0) hits.push({ at: block.at + Math.min(i, block.len - 1), n: pageOfOffset(block.at), text: text.slice(Math.max(0, i - 40), i + need.length + 60).trim() });
  }
  return hits;
}

function markText() {
  if (!CSS.highlights) return;
  CSS.highlights.delete('found');
  const it = tx.find && readyChunk(tx.chunk), need = tx.find.toLocaleLowerCase(), ranges = [];
  if (!it) return;
  const walker = document.createTreeWalker(it.el, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node && ranges.length < 300; node = walker.nextNode()) {
    const text = node.nodeValue.toLocaleLowerCase();
    for (let i = text.indexOf(need); i >= 0; i = text.indexOf(need, i + need.length)) {
      const range = new Range();
      range.setStart(node, i);
      range.setEnd(node, Math.min(node.length, i + need.length));
      ranges.push(range);
    }
  }
  CSS.highlights.set('found', new Highlight(...ranges));
}

tx.view.addEventListener('scroll', () => tx.view.scrollTo(0, 0));
tx.el.onclick = (e) => {
  const to = e.target.closest('a[data-to]')?.dataset.to, block = to && tx.book.ids.get(to);
  if (block === undefined || block === '' || !tx.book.blocks[block]) return;
  const back = tx.at;
  goToOffset(tx.book.blocks[block].at);
  toast(t('Переход по ссылке'), { label: t('Вернуться'), action: () => tx.book && goToOffset(back) });
};
