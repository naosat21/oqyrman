'use strict';

const shelvesEl = $('#shelves');
const searchInput = $('#shelfSearch');
const fold = (s) => (s || '').toLocaleLowerCase().normalize('NFKD').replace(/\p{M}/gu, '');

function renderSearch() {
  const q = fold(searchInput.value.trim());
  $('#searchClear').hidden = !searchInput.value;
  $('#shelfView').classList.toggle('searching', Boolean(q));
  const list = $('#searchResults');
  list.hidden = !q;
  if (!q) return;
  const names = new Map(shelves.map((sh) => [sh.id, shelfTitle(sh)]));
  const hits = books.filter((b) => fold(`${b.title} ${b.author}`).includes(q));
  list.innerHTML = hits.length
    ? hits.map((b) => `<li><button type="button" class="cell result" data-id="${esc(b.id)}">
        <img src="${esc(thumbOf(b).url)}" alt="" loading="lazy">
        <span class="cell-label"><b>${esc(b.title || t('Без названия'))}</b><small>${esc([b.author, names.get(b.shelf_id), STATUS[b.status] && t(STATUS[b.status].label)].filter(Boolean).join(' · '))}</small></span>
        ${icon('chev')}</button></li>`).join('')
    : `<li class="search-empty">${icon('search')}<b>${esc(t('Ничего не найдено'))}</b><small>${esc(t('Попробуйте другое название или имя автора'))}</small></li>`;
}

function cancelSearch() {
  searchInput.value = '';
  searchInput.blur();
  $('#searchCancel').hidden = true;
  renderSearch();
}

searchInput.addEventListener('input', renderSearch);
searchInput.addEventListener('focus', () => { $('#searchCancel').hidden = false; });
searchInput.addEventListener('blur', () => { if (!searchInput.value) $('#searchCancel').hidden = true; });
searchInput.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); cancelSearch(); } });
$('#searchCancel').onclick = cancelSearch;
$('#searchClear').onclick = () => { searchInput.value = ''; renderSearch(); searchInput.focus(); };
$('#searchResults').onclick = (e) => {
  const b = e.target.closest('.result');
  const book = b && books.find((x) => x.id === b.dataset.id);
  if (book) openViewer(book);
};
const faceOf = (book) => (book.facing && book.images[book.facing] ? book.facing : book.images.spine ? 'spine' : 'cover');
const STATUS = {
  want: { label: 'Хочу прочитать', icon: 'bookmark' },
  reading: { label: 'Читаю', icon: 'book-open' },
  read: { label: 'Прочитано', icon: 'check' },
};
let statusFilter = '';
const filtered = (book) => arranging || !statusFilter || book.status === statusFilter;
const statusMark = (st) => (st === 'reading' ? '<span class="mark reading" aria-hidden="true"></span>'
  : STATUS[st] ? `<span class="mark ${st}" aria-hidden="true">${icon(STATUS[st].icon)}</span>` : '');

function renderStatusNav() {
  const nav = $('#statusNav');
  nav.hidden = !books.length;
  if (statusFilter && !books.some((b) => b.status === statusFilter)) statusFilter = '';
  const count = (st) => books.filter((b) => b.status === st).length;
  nav.innerHTML = `<button class="chip${statusFilter ? '' : ' on'}" data-status="" aria-pressed="${!statusFilter}">${esc(t('Все'))}<b>${books.length}</b></button>`
    + Object.entries(STATUS).map(([k, s]) => {
      const n = count(k);
      return `<button class="chip st-${k}${statusFilter === k ? ' on' : ''}" data-status="${k}" aria-pressed="${statusFilter === k}"${n ? '' : ' disabled'}>${icon(s.icon)}${esc(t(s.label))}<b>${n}</b></button>`;
    }).join('');
}
$('#statusNav').onclick = (e) => {
  const b = e.target.closest('[data-status]');
  if (!b || b.disabled) return;
  statusFilter = statusFilter === b.dataset.status ? '' : b.dataset.status;
  haptic();
  renderShelves();
};

function renderStatus() {
  const st = vw.book?.status || '';
  for (const b of $$('#statusSeg button')) {
    const on = b.dataset.status === st;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  }
}
$('#statusSeg').onclick = (e) => {
  const b = e.target.closest('[data-status]');
  const book = vw.book;
  if (!b || !book) return;
  setBookStatus(book, book.status === b.dataset.status ? null : b.dataset.status);
};

function setBookStatus(book, next) {
  const prev = book.status ?? null;
  const apply = (status) => {
    book.status = status;
    if (vw.book === book) renderStatus();
    renderAll();
  };
  apply(next);
  haptic();
  api.patch(book.id, { status: next }).then(() => {
    if (next === 'read' || prev === 'read') loadRewards();
  }).catch((err) => {
    apply(prev);
    toast(err.message, { ok: false });
  });
}

const thumbOf = (book) => book.images.cover || book.images.spine;
const bookLabel = (b) => (b.title ? b.title + (b.author ? ', ' + b.author : '') : t('Книга без названия'));

function shelfHeight() {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--shelf-h'));
}

const SCALE_MIN = 0.6, SCALE_MAX = 1.4;
const pct = (s) => Math.round((s || 1) * 100) + '%';

function bookSize(book, H, maxW = Infinity) {
  const face = faceOf(book), img = book.images[face], r = img.height / img.width;
  const base = face === 'spine' ? H * 0.82 * Math.sqrt(r / 8) : H * 0.7 * Math.sqrt(r / 1.5);
  const minW = H * 0.025;
  let h = Math.min(H * 0.98, base * (book.scale || 1));
  if (h / r < minW) h = Math.min(H * 0.98, minW * r);
  if (maxW > 0 && h / r > maxW) h = maxW * r;
  return { face, img, h, w: h / r };
}

function renderAll(dropId) {
  renderShelves(dropId);
  fillMyShelf();
  renderTodayView();
}

async function loadLibrary() {
  try {
    [books, shelves] = await Promise.all([api.list(), api.shelves()]);
    overlayLibrary();
  } catch (err) {
    toast(err.message, { ok: false });
  }
  renderAll();
}

const shelfTitle = (s) => s.name || t('Основная полка');
const shelfBooks = (id) => books.filter((b) => b.shelf_id === id);
const layoutPayload = () => ({ shelves: shelves.map((s) => ({ id: s.id, books: shelfBooks(s.id).map((b) => b.id) })) });

function saveLayout() {
  api.layout(layoutPayload()).catch((err) => { toast(err.message, { ok: false }); loadLibrary(); });
}

let shelvesStale = false;
let shelvesWidth = 0;

function renderShelves(dropId) {
  $('#searchBar').hidden = !books.length;
  if (!books.length && searchInput.value) cancelSearch();
  renderSearch();
  shelvesWidth = shelvesEl.clientWidth;
  shelvesStale = !shelvesWidth;
  if (shelvesStale) return;
  shelvesEl.textContent = '';
  shelvesEl.classList.toggle('arranging', arranging);
  const untitled = books.filter((b) => !b.title).length;
  $('#count').textContent = books.length
    ? t('{n} {books}', { n: books.length, books: plural(books.length, 'книга', 'книги', 'книг') })
      + ' · ' + t('{n} {shelves}', { n: shelves.length, shelves: plural(shelves.length, 'полка', 'полки', 'полок') })
      + (untitled ? t(' · без названия {n}', { n: untitled }) : '')
    : t('Начните собирать библиотеку');
  renderShelfNav();
  renderStatusNav();

  const H = shelfHeight();
  let dropped = null;
  for (const s of shelves) {
    const list = shelfBooks(s.id);
    const sec = shelvesEl.appendChild(Object.assign(document.createElement('section'), { className: 'shelf-sec', id: 'shelf-' + s.id }));
    sec.dataset.shelf = s.id;
    sec.innerHTML = `<header class="shelf-head"><span class="plaque"><b>${esc(shelfTitle(s))}</b><i>${list.length}</i></span>`
      + `<button class="shelf-more" data-menu="${s.id}" aria-label="${esc(t('Меню полки'))}">${icon('more')}</button></header>`;
    const newBoard = () => {
      const el = sec.appendChild(Object.assign(document.createElement('div'), { className: 'shelf' }));
      el.dataset.shelf = s.id;
      return el;
    };
    let shelf = newBoard();
    const rowWidth = Math.max(H * 0.6, shelf.clientWidth - 28);
    let used = 0;
    if (!list.length) {
      shelf.classList.add('is-empty');
      shelf.insertAdjacentHTML('beforeend', `<button class="shelf-hint" data-add="${s.id}">${icon(books.length ? 'arrange' : 'camera')}<span>${esc(t(books.length ? 'Перетащите сюда книгу или добавьте новую' : 'Нажмите «+» и сфотографируйте корешок, затем обложку.'))}</span></button>`);
    }
    for (const book of list) {
      const { face, img, w, h } = bookSize(book, H, rowWidth - (faceOf(book) === 'cover' ? 12 : 0));
      const outer = w + 2 + (face === 'cover' ? 10 : 0);
      if (used > 0 && used + outer > rowWidth) { shelf = newBoard(); used = 0; }
      used += outer;

      const held = drag?.type === 'move' && drag.id === book.id ? drag.el : null;
      const btn = held || document.createElement('button');
      btn.className = 'book ' + face + (filtered(book) ? '' : ' dim');
      btn.dataset.id = book.id;
      btn.style.width = w + 'px';
      btn.style.height = h + 'px';
      const label = bookLabel(book) + (book.status ? ' · ' + t(STATUS[book.status].label) : '');
      btn.title = label;
      btn.setAttribute('aria-label', label);
      if (!held) {
        btn.innerHTML = `<img src="${img.url}" alt="" loading="lazy" draggable="false">`
          + statusMark(book.status)
          + '<span class="foot" aria-hidden="true"></span><span class="grip" aria-hidden="true"></span>';
      }
      if (drag?.type === 'move' && drag.id === book.id) btn.classList.add('placeholder');
      if (book.id === dropId) { btn.classList.add('drop-in'); dropped = btn; }
      shelf.appendChild(btn);
    }
  }
  fillBookcase();
  if (dropped) {
    dropped.scrollIntoView({ block: 'center', behavior: 'instant' });
    setTimeout(haptic, 380);
  }
}

function fillBookcase() {
  for (const el of $$('.shelf.filler, .cabinet', shelvesEl)) el.remove();
  if ($('#shelfView').hidden || !shelves.length) return;
  const root = getComputedStyle(document.documentElement);
  const step = shelfHeight() + parseFloat(root.getPropertyValue('--board-h')) + 26;
  const bar = $('.tabbar').getBoundingClientRect().top || innerHeight - 28; // a side menu starts at the very top
  const end = shelvesEl.getBoundingClientRect().bottom + scrollY;
  const free = bar - 20 - end;
  const n = Math.min(2, Math.max(0, Math.floor(free / step)));
  for (let i = 0; i < n; i++) {
    const el = shelvesEl.appendChild(Object.assign(document.createElement('div'), { className: 'shelf filler' }));
    el.setAttribute('aria-hidden', 'true');
  }
  const rest = free - n * step - 26;
  if (rest >= 64) {
    const cab = shelvesEl.appendChild(Object.assign(document.createElement('div'), { className: 'cabinet', innerHTML: '<i></i><i></i>'.repeat(Math.max(1, Math.round(shelvesEl.clientWidth / 760))) }));
    cab.setAttribute('aria-hidden', 'true');
    cab.style.height = Math.min(rest, 420) + 'px';
  }
}

let press = null;
let drag = null;

shelvesEl.addEventListener('contextmenu', (e) => { if (e.target.closest('.book')) e.preventDefault(); });

document.addEventListener('touchmove', (e) => { if (drag) e.preventDefault(); }, { passive: false });

shelvesEl.addEventListener('pointerdown', (e) => {
  const btn = e.target.closest('.book');
  if (!btn || e.button > 0 || drag) return;
  if (arranging && e.target.closest('.grip')) { e.preventDefault(); return startResize(e, btn); }
  btn.classList.add('pressed');
  press = { btn, id: btn.dataset.id, x: e.clientX, y: e.clientY, pointerId: e.pointerId };
  if (!arranging) press.timer = setTimeout(() => press && startMove(press, press.x, press.y), 420);
});

window.addEventListener('pointermove', (e) => {
  if (drag) return dragMove(e);
  if (!press || e.pointerId !== press.pointerId) return;
  const d = Math.hypot(e.clientX - press.x, e.clientY - press.y);
  if (arranging && d > 6) startMove(press, e.clientX, e.clientY);
  else if (!arranging && d > 10) cancelPress();
});

function swallowNextClick() {
  const stop = (ev) => { ev.preventDefault(); ev.stopPropagation(); };
  window.addEventListener('click', stop, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 500);
}

window.addEventListener('pointerup', (e) => {
  if (drag) return dragEnd();
  if (!press || e.pointerId !== press.pointerId) return;
  const id = press.id;
  cancelPress();
  if (!arranging) {
    const book = books.find((b) => b.id === id);
    if (!book) return;
    swallowNextClick();
    openViewer(book);
  }
});
window.addEventListener('pointercancel', () => { if (drag) dragEnd(); else cancelPress(); });

function cancelPress() {
  if (!press) return;
  clearTimeout(press.timer);
  press.btn.classList.remove('pressed');
  press = null;
}

function startMove(p, x, y) {
  clearTimeout(p.timer);
  press = null;
  p.btn.classList.remove('pressed');
  const r = p.btn.getBoundingClientRect();
  const ghost = p.btn.cloneNode(true);
  ghost.classList.remove('pressed', 'drop-in');
  ghost.classList.add('drag-ghost');
  Object.assign(ghost.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  document.body.appendChild(ghost);
  drag = { type: 'move', id: p.id, el: p.btn, ghost, ox: x - r.left, oy: y - r.top, changed: false };
  haptic();
  renderShelves();
}

function startResize(e, btn) {
  const book = books.find((b) => b.id === btn.dataset.id);
  const tag = btn.appendChild(Object.assign(document.createElement('span'), { className: 'size-tag' }));
  tag.textContent = pct(book.scale);
  drag = { type: 'size', book, btn, tag, y: e.clientY, s0: book.scale || 1, h0: btn.offsetHeight };
  haptic();
}

function dragMove(e) {
  if (drag.type === 'size') {
    const k = (drag.h0 - (e.clientY - drag.y)) / drag.h0;
    const s = clamp(Math.round(drag.s0 * k * 20) / 20, SCALE_MIN, SCALE_MAX);
    if (s === drag.book.scale) return;
    drag.book.scale = s;
    const { w, h } = bookSize(drag.book, shelfHeight(), drag.btn.parentElement.clientWidth - 28);
    Object.assign(drag.btn.style, { width: w + 'px', height: h + 'px' });
    drag.tag.textContent = pct(s);
    return haptic();
  }
  drag.ghost.style.left = e.clientX - drag.ox + 'px';
  drag.ghost.style.top = e.clientY - drag.oy + 'px';
  if (e.clientY < 90) scrollBy(0, -14);
  else if (e.clientY > innerHeight - 130) scrollBy(0, 14);

  const under = document.elementFromPoint(e.clientX, e.clientY);
  const target = under?.closest('.book');
  const sec = under?.closest('.shelf-sec');
  $$('.shelf-sec.drop-target').forEach((el) => el.classList.toggle('drop-target', el === sec));
  sec?.classList.add('drop-target');
  let ref = null, after = false, shelfId = sec?.dataset.shelf;
  if (target && target.dataset.id !== drag.id) {
    const r = target.getBoundingClientRect();
    ref = target.dataset.id;
    after = e.clientX > r.left + r.width / 2;
  } else if (!target && sec) {
    const board = under.closest('.shelf');
    const row = board ? $$('.book', board).filter((b) => b.dataset.id !== drag.id) : [];
    if (!row.length) ref = 'end';
    else if (e.clientX > row[row.length - 1].getBoundingClientRect().right) { ref = row[row.length - 1].dataset.id; after = true; }
    else if (e.clientX < row[0].getBoundingClientRect().left) ref = row[0].dataset.id;
  }
  if (ref && shelfId) moveBook(drag.id, ref, after, shelfId);
}

function moveBook(id, refId, after, shelfId) {
  const from = books.findIndex((b) => b.id === id);
  const [book] = books.splice(from, 1);
  const prev = book.shelf_id;
  let to;
  if (refId === 'end') {
    const last = books.map((b) => b.shelf_id).lastIndexOf(shelfId);
    to = last < 0 ? books.length : last + 1;
  } else {
    to = books.findIndex((b) => b.id === refId) + (after ? 1 : 0);
  }
  book.shelf_id = shelfId;
  books.splice(to, 0, book);
  if (to !== from || prev !== shelfId) {
    drag.changed = true;
    haptic();
    renderShelves();
  }
}

function dragEnd() {
  const d = drag;
  drag = null;
  if (d.type === 'size') {
    renderShelves();
    api.patch(d.book.id, { scale: d.book.scale }).catch((err) => toast(err.message, { ok: false }));
    return;
  }
  d.ghost.remove();
  $$('.shelf-sec.drop-target').forEach((el) => el.classList.remove('drop-target'));
  renderShelves();
  if (d.changed) saveLayout();
}

function renderShelfNav() {
  const nav = $('#shelfNav');
  nav.hidden = false;
  nav.innerHTML = shelves.map((s) =>
    `<button class="chip" data-jump="${s.id}">${esc(shelfTitle(s))}<b>${shelfBooks(s.id).length}</b></button>`).join('')
    + `<button class="chip add" data-new-shelf>${icon('plus')}${esc(t('Новая полка'))}</button>`;
}
$('#shelfNav').onclick = (e) => {
  if (e.target.closest('[data-new-shelf]')) return newShelf();
  const b = e.target.closest('[data-jump]');
  if (b) document.getElementById('shelf-' + b.dataset.jump)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

shelvesEl.addEventListener('click', async (e) => {
  const more = e.target.closest('[data-menu]');
  if (more) return shelfMenu(shelves.find((s) => s.id === more.dataset.menu));
  const add = e.target.closest('[data-add]');
  if (add && !arranging) return addBook(add.dataset.add);
});

async function newShelf() {
  const name = await promptText(t('Новая полка'), '', t('Создать'));
  if (!name) return null;
  try {
    const s = await api.addShelf(name);
    shelves.push(s);
    renderShelves();
    document.getElementById('shelf-' + s.id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    toast(t('Полка создана'));
    return s;
  } catch (err) { toast(err.message, { ok: false }); return null; }
}

async function shelfMenu(s) {
  if (!s) return;
  const i = shelves.indexOf(s);
  const n = shelfBooks(s.id).length;
  const act = await choose(shelfTitle(s), [
    { value: 'add', icon: 'camera', tone: 'teal', label: t('Добавить книгу сюда'), sub: t('Камера, галерея или файл книги') },
    { value: 'rename', icon: 'edit', tone: 'blue', label: t('Переименовать') },
    i > 0 && { value: 'up', icon: 'up', tone: 'indigo', label: t('Поднять выше') },
    i < shelves.length - 1 && { value: 'down', icon: 'down', tone: 'indigo', label: t('Опустить ниже') },
    shelves.length > 1 && { value: 'delete', icon: 'trash', tone: 'red', label: t('Удалить полку'), danger: true },
  ], t('{n} {books}', { n, books: plural(n, 'книга', 'книги', 'книг') }));
  if (act === 'add') addBook(s.id);
  if (act === 'rename') {
    const name = await promptText(t('Название полки'), s.name, t('Сохранить'));
    if (!name || name === s.name) return;
    try {
      Object.assign(s, await api.renameShelf(s.id, name));
      renderShelves();
    } catch (err) { toast(err.message, { ok: false }); }
  }
  if (act === 'up' || act === 'down') {
    const j = act === 'up' ? i - 1 : i + 1;
    [shelves[i], shelves[j]] = [shelves[j], shelves[i]];
    renderShelves();
    document.getElementById('shelf-' + s.id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    saveLayout();
  }
  if (act === 'delete') {
    const target = shelves.find((x) => x !== s);
    const n = shelfBooks(s.id).length;
    const ok = await ask(t('Удалить полку?'), n
      ? t('Книги с неё переедут на полку «{name}».', { name: shelfTitle(target) })
      : t('На полке нет книг.'), t('Удалить'));
    if (!ok) return;
    try {
      await api.deleteShelf(s.id);
      toast(t('Полка удалена'));
    } catch (err) { toast(err.message, { ok: false }); }
    await loadLibrary();
  }
}

async function moveToShelf(book) {
  const act = await choose(t('Переместить на полку'), [
    ...shelves.map((s) => {
      const n = shelfBooks(s.id).length;
      return { value: s.id, icon: 'shelf', tone: 'amber', label: shelfTitle(s), sub: t('{n} {books}', { n, books: plural(n, 'книга', 'книги', 'книг') }), on: s.id === book.shelf_id };
    }),
    { value: '+', icon: 'plus', tone: 'green', label: t('Новая полка') },
  ]);
  if (!act) return;
  const target = act === '+' ? await newShelf() : shelves.find((s) => s.id === act);
  if (!target || target.id === book.shelf_id) return;
  try {
    upsertBook(await api.patch(book.id, { shelf_id: target.id }));
    books = [...books.filter((b) => b !== book), book];
    renderShelves();
    renderShelfPick();
    toast(t('Книга на полке «{name}»', { name: shelfTitle(target) }));
  } catch (err) { toast(err.message, { ok: false }); }
}

function renderShelfPick() {
  const s = vw.book && shelves.find((x) => x.id === vw.book.shelf_id);
  $('#shelfPickName').textContent = s ? shelfTitle(s) : '';
}
$('#shelfPick').onclick = () => vw.book && moveToShelf(vw.book);

function setArranging(on) {
  arranging = on;
  if (on) cancelSearch();
  $('#arrangeBar').hidden = !on;
  $('#arrangeBtn').classList.toggle('on', on);
  renderShelves();
}
$('#arrangeDone').onclick = () => setArranging(false);
$('#arrangeBtn').onclick = () => setArranging(!arranging);

new ResizeObserver(() => {
  if (shelvesStale && me && shelvesEl.clientWidth) renderShelves();
}).observe(shelvesEl);

let resizeTimer;
window.addEventListener('resize', () => {
  drawQuad();
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (!me) return;
    if (shelvesEl.clientWidth !== shelvesWidth) renderShelves();
    if (vw.book) renderViewer(false);
  }, 150);
});

applyTheme(localStorage.getItem('theme') || 'auto');
