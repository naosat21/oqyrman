'use strict';

// The first screen: what to read now, the day goal, a quote, people in the hall and shared books.
const greeting = () => t(['Доброй ночи', 'Доброе утро', 'Добрый день', 'Добрый вечер'][Math.floor(new Date().getHours() / 6)]);
function lastBook() {
  const open = books.filter((b) => b.status !== 'read');
  const by = (list) => [...list].sort((a, b) => String(b.opened_at || '').localeCompare(String(a.opened_at || '')))[0];
  return by(open.filter((b) => b.opened_at)) || open.find((b) => b.status === 'reading') || open.find((b) => b.pdf) || open[0] || null;
}

function openToday() {
  if (!me) return;
  const tz = new Date().getTimezoneOffset();
  if (me.tz_offset !== tz) api.updateMe({ tz_offset: tz }).then((user) => { me = user; }).catch(() => {});
  renderTodayView();
  loadHallStats();
  loadReads();
  loadTasks();
  loadAllNotes();
}

function renderTodayView() {
  if (!me || view !== 'today') return;
  $('#todayHello').textContent = greeting() + (me.name ? `, ${me.name}` : '');
  $('#todayDate').textContent = fmtDate(new Date().toISOString(), true);
  renderContinue();
  renderNowIn();
  renderCovers();
  renderDailyQuote();
  renderTodayReads();
  renderTodayClass();
  renderToday();
}

function renderContinue() {
  const book = lastBook(), box = $('#todayBook');
  if (!book) {
    box.innerHTML = `<div class="hero-empty"><span class="tile amber">${icon('shelf')}</span><b>${esc(t('Начните с первой книги'))}</b>
      <p>${esc(t(books.length ? 'Все книги на полке прочитаны. Самое время выбрать следующую' : 'Загрузите файл или сфотографируйте бумажную книгу'))}</p>
      <button type="button" class="btn primary" data-act="add">${icon('plus')}${esc(t('Добавить книгу'))}</button></div>`;
    return;
  }
  const part = book.page && book.pages ? Math.round((book.page / book.pages) * 100) : 0;
  box.innerHTML = `<button type="button" class="hero-cover" data-act="view" aria-label="${esc(bookLabel(book))}"><img src="${esc(thumbOf(book).url)}" alt=""></button>
    <div class="hero-info"><small>${esc(t(book.page || book.status === 'reading' ? 'Продолжить чтение' : 'Следующая книга'))}</small>
      <b>${esc(book.title || t('Без названия'))}</b>${book.author ? `<span>${esc(book.author)}</span>` : ''}
      ${part ? `<div class="hero-part"><div class="pdf-part"><i style="width:${part}%"></i></div><small>${esc(t('Страница {a} из {b}', { a: book.page, b: book.pages }))} · ${part}%</small></div>` : ''}
      <div class="hero-go">${book.pdf ? `<button type="button" class="btn primary" data-act="read">${icon('book-open')}${esc(t(book.page ? 'Продолжить' : 'Читать'))}</button>` : ''}
        <button type="button" class="btn${book.pdf ? '' : ' primary'}" data-act="hall">${icon('hall')}${esc(t('В зал'))}</button></div></div>`;
}
// A row of covers for wide screens; phones have the shelf tab for that.
function renderCovers() {
  const now = lastBook(), rank = { reading: 0, want: 1, read: 2 }, box = $('#todayShelf');
  const list = books.filter((b) => b !== now).sort((a, b) => (rank[a.status] ?? 1) - (rank[b.status] ?? 1) || String(b.opened_at || '').localeCompare(String(a.opened_at || ''))).slice(0, 16);
  box.hidden = !list.length;
  box.innerHTML = `<header><h2>${esc(t('Мои книги'))}</h2><button type="button" data-all>${esc(t('Все книги'))}</button></header>
    <div class="today-covers">${list.map((b) => `<button type="button" data-book="${esc(b.id)}"><img src="${esc(thumbOf(b).url)}" alt="" loading="lazy"><b>${esc(b.title || t('Без названия'))}</b><small>${esc(b.author || '')}</small></button>`).join('')}</div>`;
}
// Wide screens also show numbers and the closest reward on the cards.
function renderFacts() {
  const facts = [[books.length, 'Книг'], [books.filter((b) => b.status === 'read').length, 'Прочитано'], [allNotes.filter((n) => n.kind === 'quote').length, 'Цитаты'], [hallStatsData?.minutes || 0, 'Минут']];
  $('#todayStats').innerHTML = facts.map(([n, label]) => `<span><b>${n}</b><small>${esc(t(label))}</small></span>`).join('');
  const have = (it) => (it.metric === 'streak' ? rewards.best : rewards.books) || 0;
  const next = rewards.items.filter((it) => !it.earned && REWARDS[it.id]).sort((a, b) => have(b) / b.need - have(a) / a.need || a.need - b.need).slice(0, 3);
  $('#todayNext').innerHTML = next.map((it) => `<span class="hero-goal"><span class="tile ${REWARDS[it.id].tone}">${icon(REWARDS[it.id].icon)}</span><span><b>${esc(t(REWARDS[it.id].label))}</b><small>${esc(rewardGoal(it))}</small>
    <i class="reward-bar"><i style="width:${Math.min(100, (have(it) / it.need) * 100)}%"></i></i></span></span>`).join('');
}
$('#todayShelf').onclick = (e) => {
  if (e.target.closest('[data-all]')) return showView('shelf');
  const book = books.find((b) => String(b.id) === e.target.closest('[data-book]')?.dataset.book);
  if (book) openViewer(book);
};
$('#todayBook').onclick = (e) => {
  const act = e.target.closest('[data-act]')?.dataset.act, book = lastBook();
  if (!act) return;
  haptic();
  if (act === 'add') return addBook();
  if (act === 'view') return openViewer(book);
  if (act === 'read') return openPdfReader(book);
  hall.bookId = book.id;
  showView('hall');
};

function renderNowIn() {
  const box = $('#todayHall'), mine = hall.me, list = [...hall.readers.values()].filter((r) => !isMine(r));
  const total = hall.rooms.reduce((a, n) => a + n, 0), others = Math.max(0, total - (mine ? 1 : 0));
  const text = mine ? t('Вы читаете: {book}', { book: t(mine.book) })
    : others ? t('Сейчас в зале: {n} {readers}', { n: others, readers: plural(others, 'читатель', 'читателя', 'читателей') }) : t('Сейчас в зале свободно. Самое тихое время');
  box.innerHTML = `<span class="tile violet">${icon('hall')}</span><span class="now-text"><b>${esc(t('Читальный зал'))}</b><small>${esc(text)}</small></span>
    <span class="faces" aria-hidden="true">${list.slice(0, 4).map((r) => `<i class="avatar mini" data-char="${charOf(r.character)}">${portrait(r.character)}</i>`).join('')}${list.length > 4 ? `<em>+${list.length - 4}</em>` : ''}</span>${icon('chev')}`;
}
$('#todayHall').onclick = () => { haptic(); showView('hall'); };
$('#todayLinks').onclick = (e) => {
  const to = e.target.closest('[data-go]')?.dataset.go;
  if (!to) return;
  haptic();
  if (to === 'home') openHome();
  if (to === 'recap') openRecap();
  if (to === 'rewards') openRewards();
};
setInterval(() => { if (me && view === 'today' && !document.hidden) renderNowIn(); }, 30000);
