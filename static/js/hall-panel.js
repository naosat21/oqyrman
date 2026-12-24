'use strict';

const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement;
const hallFull = () => $('#hallView .room').classList.contains('is-full');
function setHallFull(on) {
  if (hallFull() === on) return;
  const room = $('#hallView .room');
  room.classList.toggle('is-full', on);
  document.documentElement.classList.toggle('hall-full', on);
  const label = t(on ? 'Свернуть' : 'На весь экран');
  $('#hallFull').setAttribute('aria-label', label);
  $('#hallFull').title = label;
  $('#hallFull span').textContent = t(on ? 'Свернуть' : 'Экран');
  $('#hallFull use').setAttribute('href', on ? '#i-shrink' : '#i-expand');
  if (on) {
    const page = document.documentElement;
    const request = page.requestFullscreen || page.webkitRequestFullscreen;
    if (request && !fsElement()) Promise.resolve(request.call(page, { navigationUI: 'hide' })).catch(() => {});
  } else if (fsElement()) {
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    Promise.resolve(exit.call(document)).catch(() => {});
  }
}
$('#hallFull').onclick = () => { haptic(); setHallFull(!hallFull()); };
for (const type of ['fullscreenchange', 'webkitfullscreenchange']) {
  document.addEventListener(type, () => { if (!fsElement()) setHallFull(false); });
}

function renderRoom() {
  if (view === 'today') renderNowIn();
  if (atHome()) return syncHome();
  if (hall3d) {
    const list = [...hall.readers.values()]
      .filter((r) => r.seat >= 0 && r.seat < hall.seats)
      .map((r) => {
        const mine = isMine(r);
        return { ...r, mine, strolling: !!r.strolling || (mine && walking) };
      });
    hall3d.sync(list, hall.room);
    hall3d.walkers([...hall.walkers.values()]);
    syncSeatMarks();
  }
  renderRoomTabs();
  renderSeatZones();
  tickHall();
}

const isMine = (r) => !!r && (r.mine || hall.me?.id === r.id);

function leaveSeat(id) {
  hall.readers.delete(id);
  renderRoom();
}

function renderHallPanel() {
  const panel = $('#hallPanel');
  if (hall.me) {
    const r = hall.me;
    const book = books.find((x) => x.id === r.book_id);
    const cover = book && thumbOf(book);
    panel.innerHTML = `
      <div class="session${r.paused_at ? ' paused' : ''}">
        <div class="session-top">
          ${cover ? `<img class="session-cover" src="${esc(cover.url)}" alt="">` : `<span class="session-cover blank">${icon('shelf')}</span>`}
          <div class="session-info">
            <small>${esc(t('Вы читаете'))}</small>
            <b class="title">${esc(t(r.book))}</b>
            <span>${esc(seatLabel(r.room, r.seat))}</span>
          </div>
        </div>
        <div class="session-clock">
          <div class="session-time"><b id="myLeft"></b><small>${esc(t('осталось'))}</small></div>
          <span id="myPhase" class="session-phase"><i></i><span></span></span>
        </div>
        <div id="myBar" class="session-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${r.minutes}" aria-label="${esc(t('Прогресс чтения'))}"><i></i></div>
        <div class="session-meta"><span id="myDone"></span><span id="myCheers" class="my-cheers">${r.cheers ? esc(t('Поддержали: {n}', { n: r.cheers })) : ''}</span></div>
        ${walking ? `<p class="my-stroll">${icon('walk')}${esc(t('Вы разминаетесь — таймер на паузе до 10 минут, место ждёт вас'))}</p>` : ''}
        ${hall.moving ? `<p class="my-stroll">${icon('hall')}${esc(t('Выберите подсвеченное свободное место в зале'))}</p>` : ''}
        ${book ? `<div class="session-actions">${book.pdf
    ? `<button id="openPdf" type="button" class="btn primary">${icon('book-open')}${esc(t(book.page ? 'Продолжить' : 'Открыть книгу'))}${book.page ? ` · ${book.page}` : ''}</button>`
    : `<button id="attachPdf" type="button" class="btn soft">${icon('file')}${esc(t('Загрузить файл этой книги'))}</button>`}</div>` : ''}
        <div class="session-actions">
          ${walking ? `<button id="backSeat" type="button" class="btn primary">${icon('hall')}${esc(t('Вернуться на место'))}</button>` : ''}
          ${!walking && seatKinds.length && here(r) ? `<button id="moveSeat" type="button" class="btn">${icon('arrange')}${esc(t(hall.moving ? 'Отмена' : 'Пересесть'))}</button>` : ''}
          <button id="standBtn" type="button" class="btn danger-ghost">${esc(t('Встать с места'))}</button>
        </div>
      </div>`;
    $('#openPdf')?.addEventListener('click', () => { haptic(); openPdfReader(book); });
    $('#attachPdf')?.addEventListener('click', () => pickPdf({ book }));
    if (walking) $('#backSeat').onclick = () => { haptic(); setWalking(false); };
    $('#moveSeat')?.addEventListener('click', () => {
      haptic();
      hall.moving = !hall.moving;
      if (hall.moving && !freeSeats().length) {
        hall.moving = false;
        toast(t('Свободных мест нет'), { ok: false });
      }
      renderHallPanel();
      syncSeatMarks();
    });
    $('#standBtn').onclick = async () => {
      if (await ask(t('Встать с места?'), t('Сессия закончится раньше времени и не будет засчитана.'), t('Встать'))) hallSend({ type: 'leave' });
    };
    return tickHall();
  }
  if (!books.length) {
    panel.innerHTML = `<h3>${t('Сесть читать')}</h3><p class="hall-empty">${t('Сначала добавьте книгу на полку, потом выберите её здесь.')}</p>
      <button id="hallAdd" class="btn primary">${icon('camera')}${t('Добавить книгу')}</button>`;
    $('#hallAdd').onclick = () => addBook();
    return;
  }
  if (!books.some((b) => b.id === hall.bookId)) {
    hall.bookId = books[0].id;
  }
  const order = books;
  panel.innerHTML = `
    <h3>${t('Сесть читать')}</h3>
    <div class="pick-books" id="pickBooks">${order.map((b) => `
      <button class="pick${b.id === hall.bookId ? ' on' : ''}" data-id="${b.id}">
        <img src="${thumbOf(b).url}" alt="" loading="lazy"><span>${esc(b.title || t('Без названия'))}</span>${b.pdf ? `<em class="pick-pdf">${fileKind(b)}</em>` : ''}
      </button>`).join('')}<button class="pick pick-add" type="button" data-upload>${icon('file')}<span>${esc(t('Загрузить файл'))}</span></button></div>
    <div class="seat-pick">
      <div class="seat-head"><b>${esc(t('Место'))}</b><small id="seatNote"></small></div>
      <div class="chips seat-zones" id="seatZones"></div>
    </div>
    <div class="hall-go">
      <div class="seg" id="durSeg">${hall.durations.map((d) =>
        `<button data-min="${d}" class="${d === hall.minutes ? 'on' : ''}">${t('{n} мин', { n: d })}</button>`).join('')}</div>
      <button id="readBtn" class="btn primary"${hall.ready ? '' : ' disabled'}>${icon('flame')}${t(hall.ready ? 'Читать' : 'Подключение…')}</button>
    </div>`;
  $('#pickBooks').onclick = (e) => {
    const b = e.target.closest('.pick');
    if (!b) return;
    if ('upload' in b.dataset) return pickPdf({});
    hall.bookId = b.dataset.id;
    $$('.pick', panel).forEach((x) => x.classList.toggle('on', x === b));
  };
  $('#durSeg').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    hall.minutes = +b.dataset.min;
    $$('#durSeg button').forEach((x) => x.classList.toggle('on', x === b));
  };
  $('#seatZones').onclick = (e) => {
    const b = e.target.closest('[data-zone]');
    if (!b || b.disabled) return;
    haptic();
    hall.zone = b.dataset.zone;
    hall.seat = null;
    const first = freeSeats(hall.zone)[0];
    if (hall.zone && first != null) hall3d?.lookAtSeat(first);
    else hall3d?.reset();
    renderSeatZones();
    syncSeatMarks();
  };
  renderSeatZones();
  syncSeatMarks();
  $('#readBtn').onclick = () => {
    const pool = freeSeats(hall.zone);
    const seat = hall.seat ?? (hall.zone && pool.length ? pool[Math.floor(Math.random() * pool.length)] : null);
    const msg = { type: 'sit', book_id: hall.bookId, minutes: hall.minutes };
    if (seat != null) msg.seat = seat;
    if (hallSend(msg)) {
      hall.openBook = true;
      haptic();
      hall.seat = null;
    }
  };
}

const PAUSE_LIMIT = 600000;
const leftOf = (r, now) => (r.paused_at ? r.ends_at + Math.min(now - r.paused_at, PAUSE_LIMIT) : r.ends_at) - now;

function tickHall() {
  const now = nowServer();
  for (const t of $$('#hallLabels time')) t.textContent = leftText(+t.dataset.ends - now);
  if (hall.me && $('#myLeft')) {
    const r = hall.me, total = r.minutes * 60000, left = clamp(leftOf(r, now), 0, total);
    const done = Math.floor((total - left) / 60000);
    $('#myLeft').textContent = leftText(left, true);
    $('#myBar').style.setProperty('--p', String(1 - left / total));
    $('#myBar').setAttribute('aria-valuenow', String(done));
    $('#myDone').textContent = t('{done} из {total} мин', { done, total: r.minutes });
    $('#myPhase span').textContent = r.paused_at
      ? t('Пауза · ещё {time}', { time: leftText(Math.max(0, PAUSE_LIMIT - (now - r.paused_at)), true) })
      : t('Идёт чтение');
    $('.session').classList.toggle('paused', Boolean(r.paused_at));
  }
  tickReader(now);
}
