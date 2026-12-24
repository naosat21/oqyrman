'use strict';

const REACTIONS = REACTION_ART;
const REACTION_LABELS = { clap: 'Аплодисменты', fire: 'Огонь', book: 'Отличная книга', heart: 'С любовью' };
const REACT_COOLDOWN = 1500;
let readerOpen = null, reactedAt = 0;

function openReader(id) {
  if (!hall.readers.has(id)) return;
  readerOpen = id;
  renderReader();
  show($('#readerSheet'));
}

function closeReader() {
  readerOpen = null;
  hide($('#readerSheet'));
}

function cheersText(r, mine) {
  if (r.supported) return r.cheers > 1 ? t('Вы и ещё {n} поддержали читателя', { n: r.cheers - 1 }) : t('Вы поддержали читателя');
  if (r.cheers) return t('Поддержали: {n}', { n: r.cheers });
  return t(mine ? 'Здесь появятся реакции других читателей' : 'Поддержите читателя — он увидит реакцию');
}

function renderReader() {
  const r = readerOpen && hall.readers.get(readerOpen);
  if (!r) return closeReader();
  const mine = isMine(r);
  $('#readerName').textContent = mine ? t('Вы') : r.name;
  $('#readerBody').innerHTML = `
    <div class="reader-hero">
      <i class="av" data-char="${charOf(r.character)}">${portrait(r.character)}</i>
      <div>
        <span class="status${r.online ? ' on' : ''}">${esc(t(r.strolling ? 'Разминается' : r.online ? 'Читает сейчас' : 'Дремлет'))}</span>
        <small>${esc(seatLabel(r.room, r.seat))}</small>
      </div>
    </div>
    <div class="group">
      <div class="cell"><span class="tile violet">${icon('shelf')}</span>
        <span class="cell-label"><b>${esc(t(r.book))}</b><small>${esc(r.author || t('Автор не указан'))}</small></span></div>
    </div>
    <div class="reader-progress">
      <div class="bar"><i id="readerBar"></i></div>
      <div class="reader-times"><span>${esc(t('Осталось'))} <time id="readerLeft"></time></span><span>${esc(t('Сессия {n} мин', { n: r.minutes }))}</span></div>
    </div>
    ${mine ? '' : `<div class="reactions">${Object.entries(REACTIONS).map(([k, e]) =>
      `<button type="button" class="react" data-emoji="${k}" aria-label="${esc(t(REACTION_LABELS[k]))}" title="${esc(t(REACTION_LABELS[k]))}">${e}</button>`).join('')}</div>`}
    <p id="readerCheers" class="reader-cheers">${esc(cheersText(r, mine))}</p>`;
  tickReader(nowServer());
}

function tickReader(now) {
  const r = readerOpen && hall.readers.get(readerOpen);
  if (!r || !$('#readerLeft')) return;
  const left = Math.max(0, leftOf(r, now));
  $('#readerLeft').textContent = leftText(left, true);
  $('#readerBar').style.width = `${Math.round((1 - left / (r.minutes * 60000)) * 100)}%`;
}

$('#readerBody').onclick = (e) => {
  const b = e.target.closest('.react');
  const r = readerOpen && hall.readers.get(readerOpen);
  if (!b || !r || isMine(r) || Date.now() - reactedAt < REACT_COOLDOWN) return;
  if (!hallSend({ type: 'react', to: r.id, emoji: b.dataset.emoji })) return;
  reactedAt = Date.now();
  if (!r.supported) {
    r.supported = true;
    r.cheers = (r.cheers || 0) + 1;
    $('#readerCheers').textContent = cheersText(r, false);
  }
  haptic();
  b.classList.remove('sent');
  void b.offsetWidth;
  b.classList.add('sent');
  const box = $('.reactions');
  box.classList.add('cooling');
  setTimeout(() => box?.classList.remove('cooling'), REACT_COOLDOWN);
};
$('#readerSheet').onclick = (e) => {
  if (e.target.closest('#readerX')) return closeReader();
  if (e.target.id !== 'readerSheet') return;
  closeReader();
  document.elementFromPoint(e.clientX, e.clientY)?.closest('.h3-dock button, .tabbar button, #roomTabs button, .top-actions button')?.click();
};
swipeToClose($('.reader-sheet'), closeReader);

function onReaction(m) {
  if (!here(m)) return;
  const r = hall.readers.get(m.id);
  if (r) r.cheers = m.cheers;
  if (hall.me?.id === m.id) {
    hall.me.cheers = m.cheers;
    const mine = $('#myCheers');
    if (mine) mine.textContent = t('Поддержали: {n}', { n: m.cheers });
  }
  hall3d?.react(m.id, REACTIONS[m.emoji] || '');
  if (readerOpen === m.id && r) $('#readerCheers').textContent = cheersText(r, isMine(r));
}
