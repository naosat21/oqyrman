'use strict';

let hall3d = null, hall3dLoading = false, seatKinds = [];
const ZONES = {
  table: 'За столом',
  sofa: 'Диван',
  armchair: 'Кресло',
  pouf: 'Пуф',
  garden: 'Сад',
  desk: 'Восточный зал',
};
const seatTaken = () => new Set([...hall.readers.values()].map((r) => r.seat));
function freeSeats(zone = '') {
  const taken = seatTaken();
  const out = [];
  for (let i = 0; i < Math.min(hall.seats || 0, seatKinds.length); i++) {
    if (!taken.has(i) && (!zone || seatKinds[i] === zone)) out.push(i);
  }
  return out;
}
const seatLabel = (room, i) => t('Зал {room} · место {seat}', { room: room + 1, seat: i + 1 }) + (ZONES[seatKinds[i]] ? ' · ' + t(ZONES[seatKinds[i]]) : '');
const seatName = (i) => seatLabel(hall.room, i);

function syncSeatMarks() {
  if (!hall3d) return;
  const roaming = walking && hall.me && here(hall.me);
  const choosing = view === 'hall' && hall.ready && (!hall.me || roaming || (hall.moving && here(hall.me)));
  if (!choosing) return hall3d.seats(null);
  const free = freeSeats(hall.moving || walking ? '' : hall.zone);
  if (roaming) free.push(hall.me.seat);
  if (hall.seat != null && !free.includes(hall.seat)) {
    hall.seat = null;
    renderSeatNote();
  }
  hall3d.seats(free, hall.seat);
}

function nearSeat(i) {
  hall.near = i;
  renderSitHere();
}

function renderSitHere() {
  const b = $('#sitHere');
  const i = hall.near;
  b.hidden = !walking || i == null;
  if (b.hidden) return;
  const own = hall.me && hall.me.seat === i;
  b.querySelector('span').textContent = own ? t('Вернуться на место') : t('Сесть: {place}', { place: t(ZONES[seatKinds[i]] || 'Место') });
}

function sitAt(i) {
  if (i == null) return;
  haptic();
  if (hall.me) {
    hall.moving = false;
    if (i !== hall.me.seat) hallSend({ type: 'move', seat: i });
    setWalking(false);
    return;
  }
  if (!books.length) return toast(t('Сначала добавьте книгу на полку, потом выберите её здесь.'), { ok: false });
  if (!books.some((b) => b.id === hall.bookId)) hall.bookId = books[0].id;
  hall.seat = i;
  if (hallSend({ type: 'sit', book_id: hall.bookId, minutes: hall.minutes, seat: i })) hall.seat = null;
}

$('#sitHere').onclick = () => sitAt(hall.near);
addEventListener('keydown', (e) => {
  if (e.code !== 'KeyE' || !walking || hall.near == null || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (document.activeElement?.matches?.('input, textarea, select, [contenteditable="true"]')) return;
  e.preventDefault();
  sitAt(hall.near);
});

function pickSeat(i) {
  haptic();
  if (walking && hall3d?.walkToSeat(i)) {
    if (!hall.me) {
      hall.seat = i;
      renderSeatZones();
      syncSeatMarks();
    }
    return;
  }
  if (hall.moving && hall.me) {
    hall.moving = false;
    if (i !== hall.me.seat) hallSend({ type: 'move', seat: i });
    renderHallPanel();
    return syncSeatMarks();
  }
  if (hall.me) return;
  hall.seat = hall.seat === i ? null : i;
  if (hall.seat != null) hall.zone = seatKinds[i] || '';
  renderSeatZones();
  syncSeatMarks();
}

function renderSeatNote() {
  const note = $('#seatNote');
  if (!note) return;
  note.textContent = hall.seat != null
    ? t('Выбрано: {seat}', { seat: seatName(hall.seat) })
    : t(hall3d ? 'Нажмите на подсвеченное место в зале или сядьте на любое свободное' : 'Сядем на любое свободное место');
}

function renderSeatZones() {
  const box = $('#seatZones');
  if (!box) return;
  const zones = Object.keys(ZONES).filter((k) => seatKinds.includes(k));
  box.hidden = !zones.length;
  box.innerHTML = `<button type="button" class="chip${hall.zone ? '' : ' on'}" data-zone="" aria-pressed="${!hall.zone}">${esc(t('Любое'))}<b>${freeSeats().length}</b></button>`
    + zones.map((k) => {
      const n = freeSeats(k).length;
      return `<button type="button" class="chip${hall.zone === k ? ' on' : ''}" data-zone="${k}" aria-pressed="${hall.zone === k}"${n ? '' : ' disabled'}>${esc(t(ZONES[k]))}<b>${n}</b></button>`;
    }).join('');
  renderSeatNote();
}
