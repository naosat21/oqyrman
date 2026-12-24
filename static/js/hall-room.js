'use strict';

const nowServer = () => Date.now() + hall.skew;

function leftText(ms, clock = false) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (clock) return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  return s >= 60 ? t('{n} мин', { n: Math.ceil(s / 60) }) : t('меньше минуты');
}

function renderHall() {
  renderHallStatus();
  renderRoom();
  renderHallPanel();
}

function renderHallStatus() {
  $('#hallConn').hidden = $('#homeConn').hidden = hall.ready;
  if (view === 'hall') renderHallPanel();
}

const here = (m) => m.room === hall.room && (m.club ?? null) === hall.club;

function enterSpace(club) {
  if (club && !clubs.some((c) => c.id === club)) return;
  if ((club ?? null) === hall.club && hall.room === 0) return;
  if (!hall.ready) { hall.want = club ?? null; return; }
  hallSend({ type: 'view', room: 0, club: club ?? null });
}

function renderSpaceTabs() {
  const nav = $('#spaceTabs');
  const chip = (id, label, extra = '') => `<button class="chip${(id || null) === hall.club ? ' on' : ''}" data-space="${id}">${extra}<span>${esc(label)}</span></button>`;
  const current = clubs.find((c) => c.id === hall.club);
  nav.innerHTML = chip('', t('Общий зал'), icon('hall'))
    + `<button class="chip" data-home>${icon('home')}<span>${esc(t('Моя комната'))}</span></button>`
    + clubs.map((c) => chip(c.id, c.name, icon(isClass(c) ? 'cap' : 'users'))).join('');
  $('#clubManage').hidden = !current;
  if (current) $('#clubManage').setAttribute('aria-label', t('Клуб «{name}»', { name: current.name }));
}

$('#spaceTabs').onclick = async (e) => {
  if (e.target.closest('[data-home]')) { haptic(); return openHome(); }
  const b = e.target.closest('[data-space]');
  if (!b) return;
  haptic();
  enterSpace(b.dataset.space || null);
};
$('#clubAdd').onclick = () => { haptic(); clubMenu(); };
$('#clubManage').onclick = () => {
  const club = clubs.find((c) => c.id === hall.club);
  if (club) (isClass(club) ? openClassroom : openClub)(club.id);
};

function renderRoomTabs() {
  renderSpaceTabs();
  const total = hall.rooms.reduce((a, n) => a + n, 0);
  const strolling = hall.walkers.size + (walking ? 1 : 0);
  $('#hallSub').textContent = (total
    ? t('Сейчас в зале: {n} {readers}', { n: total, readers: plural(total, 'читатель', 'читателя', 'читателей') })
    : t('Пока никого. Займите первое место'))
    + (strolling ? ' · ' + t('гуляют: {n}', { n: strolling }) : '');
  const tabs = $('#roomTabs');
  tabs.hidden = hall.rooms.length < 2;
  tabs.innerHTML = hall.rooms.map((n, i) =>
    `<button class="chip${i === hall.room ? ' on' : ''}" data-room="${i}">${t('Зал {n}', { n: i + 1 })} <b>${n}/${hall.seats}</b></button>`).join('');
}

$('#roomTabs').onclick = (e) => {
  const b = e.target.closest('[data-room]');
  if (b && +b.dataset.room !== hall.room) hallSend({ type: 'view', room: +b.dataset.room, club: hall.club });
};
