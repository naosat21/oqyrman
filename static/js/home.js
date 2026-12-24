'use strict';

// A personal room: furniture earned by reading, guests come by a link.
const hm = { on: false, code: null, data: null, room3d: null, editing: false, timer: 0, saving: null, seq: 0, back: null, tab: 'things' };
Object.assign(api, {
  home: () => request('/home?tz=' + new Date().getTimezoneOffset()),
  saveHome: (d) => request('/home', { ...json('PUT', d), keepalive: true }),
  homeInvite: () => request('/home/invite', { method: 'POST' }),
  closeHome: () => request('/home/invite', { method: 'DELETE' }),
  visitHome: (code) => request('/home/visit/' + code),
});
const HOME_ITEMS = {
  rug: ['Ковёр', '🟥'], desk: ['Письменный стол', '🪵'], chair: ['Стул', '🪑'], lamp: ['Торшер', '💡'], shelf: ['Полка', '📚'], plant: ['Растение', '🪴'],
  bed: ['Кровать', '🛏️'], armchair: ['Кресло', '🛋️'], picture: ['Картина', '🖼️'], bookcase: ['Книжный шкаф', '📚'], globe: ['Глобус', '🌍'],
  telescope: ['Телескоп', '🔭'], piano: ['Пианино', '🎹'], fireplace: ['Камин', '🔥'], candles: ['Свечи', '🕯️'], garland: ['Гирлянда', '✨'],
  cat: ['Кот', '🐈'], aquarium: ['Аквариум', '🐠'], dombra: ['Домбра', '🪕'], table: ['Чайный столик', '🫖'], clock: ['Часы', '🕰️'], tent: ['Палатка для чтения', '⛺'],
};
const HOME_WALLS = { sage: ['Шалфей', '#a9b99c'], cream: ['Сливки', '#eadfca'], sky: ['Небо', '#a9c4d4'], rose: ['Роза', '#dcb4aa'], graphite: ['Графит', '#545b66'] };
const HOME_FLOORS = { oak: ['Дуб', '#c79a68'], walnut: ['Орех', '#6e4a32'], ash: ['Ясень', '#d9cfc0'], carpet: ['Ковролин', '#8b93a5'], tile: ['Плитка', '#9fb4b5'] };
const homeGoal = (it) => (!it.metric ? t('Есть у всех') : it.metric === 'books' ? t('Прочитано книг: {n}', { n: it.need })
  : it.metric === 'streak' ? t('Серия {n} {days} подряд', { n: it.need, days: plural(it.need, 'день', 'дня', 'дней') }) : t('Читать в зале: {n} мин', { n: it.need }));
const atHome = () => hm.on && String(hall.club).startsWith('home:');
const stage3d = () => (hm.on ? hm.room3d : hall3d);
const homeLink = () => `${location.origin}/#home=${hm.data?.code}`;

function openHome(code = null) {
  if (hm.on) leaveHome(false);
  hm.code = code;
  showView('home');
}

async function enterHome() {
  hm.on = true;
  hm.back ??= hall.me?.club ?? (String(hall.club).startsWith('home:') ? null : hall.club);
  const seq = ++hm.seq;
  hm.data = null;
  renderHome();
  $('#homeRoom').className = 'room home-room is-loading';
  hide($('#home3d'));
  try {
    const [m, data] = await Promise.all([import('/room3d.js'), loadHome()]);
    if (seq !== hm.seq || !hm.on) return;
    hm.data = data;
    show($('#home3d'));
    hm.room3d = window.WebGLRenderingContext ? m.mount($('#home3d'), $('#homeLabels'), { onMove: queueWalk, onChange: saveHome, onSelect: renderHomeTools, onTap: homeTap }) : null;
    $('#homeRoom').className = `room home-room ${hm.room3d ? 'is-3d' : 'is-failed'}`;
    if (!hm.room3d) return hide($('#home3d'));
    hm.room3d.set(data);
    hm.room3d.enter({ character: charOf(me.character), name: me.name || t('Читатель'), label: t('Вы'), gear: rewards.gear });
    viewHome();
    renderHome();
  } catch (err) {
    if (seq !== hm.seq) return;
    toast(err.message, { ok: false });
    showView('hall');
  }
}

async function loadHome() {
  if (hm.code) {
    const data = await api.visitHome(hm.code);
    if (!data.mine) return data;
    hm.code = null;
  }
  return { ...await api.home(), mine: true };
}

function viewHome() {
  if (hall.ws?.readyState === WebSocket.OPEN) hall.ws.send(JSON.stringify({ type: 'view', room: 0, home: hm.code || 'me' }));
}

function leaveHome(toHall = true) {
  if (!hm.on) return;
  flushHome();
  hm.on = hm.editing = false;
  hm.seq++;
  clearTimeout(walkTimer);
  walkTimer = 0;
  walkPos = null;
  hm.room3d?.dispose();
  hm.room3d = null;
  hide($('#homeStickers'));
  if (toHall) {
    if (me && hall.ws?.readyState === WebSocket.OPEN) {
      hall.ws.send(JSON.stringify({ type: 'stop' }));
      hall.ws.send(JSON.stringify({ type: 'view', room: hall.me?.room ?? 0, club: hm.back ?? null }));
    }
    hm.back = null;
    hm.code = null;
    hall.club = null;
    hall.walkers.clear();
  }
}

// The hall socket calls these while the room is open.
function syncHome() {
  hm.room3d?.walkers([...hall.walkers.values()]);
  hm.room3d?.resend();
  renderHomeGuests();
}
async function homeChanged() {
  if (!hm.on || hm.editing || hm.timer || hm.saving) return;
  const seq = hm.seq;
  try {
    const data = await loadHome();
    if (seq !== hm.seq || !hm.room3d) return;
    const look = (d) => JSON.stringify([d.wall, d.floor, d.items]);
    const same = look(data) === look(hm.data);
    hm.data = data;
    if (!same) hm.room3d.set(data);
  } catch {}
}
function homeClosed() {
  if (!hm.on) return;
  toast(t('Комната закрыта или ссылка устарела'), { ok: false });
  showView('hall');
}

function saveHome() {
  hm.data.items = hm.room3d.items();
  clearTimeout(hm.timer);
  hm.timer = setTimeout(flushHome, 700);
  renderHomePanel();
}
function flushHome() {
  if (!hm.timer) return;
  clearTimeout(hm.timer);
  hm.timer = 0;
  const { wall, floor, items } = hm.data;
  const job = hm.saving = api.saveHome({ wall, floor, items })
    .catch((err) => toast(err.message, { ok: false }))
    .finally(() => { if (hm.saving === job) hm.saving = null; });
}

function homeTap(item) {
  if (['shelf', 'bookcase'].includes(item)) hm.data.mine ? showView('shelf') : toast(t('{name}: прочитано книг — {n}', { name: hm.data.name, n: hm.data.books }));
  else if (['desk', 'bed', 'armchair', 'tent'].includes(item)) continueReading();
}
// Opens the book the reader was last in, if there is a file to read.
function continueReading() {
  const book = lastBook();
  if (book?.pdf) openPdfReader(book);
}

function renderHomeGuests() {
  const n = atHome() ? hall.walkers.size : 0;
  $('#homeSub').textContent = !hm.data ? '' : n ? t('Гостей в комнате: {n}', { n })
    : t(hm.data.mine ? 'Мебель и декор появляются за чтение' : 'Вы в гостях');
}

function renderHome() {
  const d = hm.data, mine = Boolean(d?.mine);
  $('#homeTitle').textContent = !d || mine ? t('Моя комната') : t('Комната: {name}', { name: d.name });
  renderHomeGuests();
  $('#homeEdit').hidden = $('#homeInvite').hidden = !mine;
  $('#homeEdit').classList.toggle('on', hm.editing);
  $('#homeEdit').setAttribute('aria-pressed', String(hm.editing));
  $('#homeEdit span').textContent = t(hm.editing ? 'Готово' : 'Обставить');
  $('#homeEdit use').setAttribute('href', hm.editing ? '#i-check' : '#i-sofa');
  $('#homeSticker').hidden = hm.editing;
  $('#homeHint').textContent = t(hm.editing ? 'Перетащите вещь, чтобы переставить' : touchUI ? 'Нажмите на пол, чтобы пройти · потяните, чтобы осмотреться' : 'WASD или нажатие на пол — идти · потяните, чтобы осмотреться');
  renderHomeTools(null);
  renderHomePanel();
}

function renderHomeTools(item) {
  $('#homeTools').hidden = !hm.editing || !item;
  if (item) $('#homeToolName').textContent = t(HOME_ITEMS[item][0]);
}

function renderHomePanel() {
  const panel = $('#homePanel'), d = hm.data;
  panel.hidden = !hm.editing || !d;
  if (panel.hidden) return;
  const count = (id) => d.items.filter((i) => i.item === id).length;
  const swatch = (kind, map) => `<div class="home-swatches" role="group" aria-label="${esc(t(kind === 'wall' ? 'Стены' : 'Пол'))}">${Object.entries(map).map(([k, [name, color]]) =>
    `<button type="button" data-${kind}="${k}" class="${d[kind] === k ? 'on' : ''}" aria-pressed="${d[kind] === k}"><i style="--c:${color}"></i><span>${esc(t(name))}</span></button>`).join('')}</div>`;
  const items = [...d.catalog].sort((a, b) => b.earned - a.earned || (b.have / b.need || 0) - (a.have / a.need || 0));
  panel.innerHTML = `<div class="seg small" id="homeTabs">${[['things', 'Вещи'], ['look', 'Стены и пол']].map(([k, label]) => `<button type="button" data-tab="${k}" class="${hm.tab === k ? 'on' : ''}">${esc(t(label))}</button>`).join('')}</div>`
    + (hm.tab === 'look' ? `<h3>${esc(t('Стены'))}</h3>${swatch('wall', HOME_WALLS)}<h3>${esc(t('Пол'))}</h3>${swatch('floor', HOME_FLOORS)}`
      : `<div class="home-things">${items.map((it) => {
        const [name, mark] = HOME_ITEMS[it.id], n = count(it.id), full = n >= it.max;
        return `<button type="button" data-thing="${it.id}" class="thing${it.earned ? '' : ' locked'}"${it.earned && !full ? '' : ' disabled'}>
          <span class="thing-mark" aria-hidden="true">${mark}</span><b>${esc(t(name))}</b>
          <small>${it.earned ? `${n} / ${it.max}` : esc(homeGoal(it))}</small>
          ${it.earned ? '' : `<span class="reward-bar" role="img" aria-label="${it.have} / ${it.need}"><i data-w="${Math.round((it.have / it.need) * 100)}"></i></span>`}</button>`;
      }).join('')}</div>`);
  for (const bar of $$('[data-w]', panel)) bar.style.width = bar.dataset.w + '%';
}
$('#homePanel').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b || b.disabled || !hm.room3d) return;
  haptic();
  if (b.dataset.tab) { hm.tab = b.dataset.tab; return renderHomePanel(); }
  if (b.dataset.thing) {
    if (!hm.room3d.add(b.dataset.thing)) toast(t('Для этой вещи не осталось места'), { ok: false });
    return;
  }
  const kind = b.dataset.wall ? 'wall' : 'floor';
  hm.data[kind] = b.dataset[kind];
  hm.room3d.set({ [kind]: b.dataset[kind] });
  saveHome();
};

$('#homeEdit').onclick = () => {
  if (!hm.room3d) return;
  haptic();
  hm.editing = !hm.editing;
  hm.room3d.edit(hm.editing);
  if (!hm.editing) flushHome();
  hide($('#homeStickers'));
  renderHome();
};
$('#homeRotate').onclick = () => { haptic(); if (!hm.room3d.rotate()) toast(t('Здесь не повернуть: не хватает места'), { ok: false }); };
$('#homeRemove').onclick = () => { haptic(); hm.room3d.remove(); };
$('#homeRow').onclick = () => { haptic(); openHome(); };
$('#homeBack').onclick = () => showView('hall');

$('#homeSticker').onclick = () => {
  const tray = $('#homeStickers');
  haptic();
  tray.hidden = !tray.hidden;
  if (!tray.hidden) tray.innerHTML = `<div class="tray-grid">${Object.keys(STICKERS).map((k, i) => `<button type="button" class="tray-item" style="--i:${i}" data-sticker="${k}">${stickerHTML(k, esc(t(STICKERS[k].label)))}</button>`).join('')}</div>`;
};
$('#homeStickers').onclick = (e) => {
  const key = e.target.closest('[data-sticker]')?.dataset.sticker;
  if (!key || Date.now() - stickerAt < STICKER_COOLDOWN) return;
  flushWalk(true);
  if (!hallSend({ type: 'sticker', sticker: key })) return;
  stickerAt = Date.now();
  hm.room3d.sticker('me', stickerHTML(key, esc(t(STICKERS[key].label))));
  hide($('#homeStickers'));
};

async function shareLink(title, text, url) {
  if (navigator.share) {
    try { await navigator.share({ title, text, url }); return; } catch (err) { if (err.name === 'AbortError') return; }
  }
  if (await copyText(url)) toast(t('Ссылка скопирована'));
  else await promptText(t('Ссылка-приглашение'), url, t('Готово'), { max: 300 });
}
$('#homeInvite').onclick = async () => {
  const d = hm.data;
  haptic();
  const open = Boolean(d.code);
  const pick = await choose(t('Гости'), [
    { value: 'share', icon: 'users', tone: 'green', label: t(open ? 'Поделиться ссылкой' : 'Пригласить гостей'), sub: t('Гости ходят по комнате и отправляют стикеры, но не могут ничего менять') },
    open && { value: 'fresh', icon: 'retake', tone: 'indigo', label: t('Создать новую ссылку'), sub: t('Старая перестанет работать') },
    open && { value: 'close', icon: 'lock', tone: 'red', label: t('Закрыть комнату'), sub: t('Гости выйдут, ссылка перестанет работать'), danger: true },
  ]);
  if (!pick) return;
  try {
    if (pick === 'close') {
      await api.closeHome();
      d.code = null;
      return toast(t('Комната закрыта для гостей'));
    }
    if (!open || pick === 'fresh') d.code = (await api.homeInvite()).code;
    await shareLink(t('Моя комната'), t('Заходите ко мне в комнату в Oqyrman'), homeLink());
  } catch (err) { toast(err.message, { ok: false }); }
};
