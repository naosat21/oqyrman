'use strict';

const qt = { sort: 'date', dir: -1, book: '', q: '', editing: null };
const quoteSheet = makeSheet('#quoteSheet');
const localDay = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
const bookOf = (n) => books.find((b) => b.id === n.book_id);
const myQuotes = () => allNotes.filter((n) => n.kind === 'quote');

// Own quotes and the built-in collection take turns, one new quote every day.
function quoteOfDay() {
  const day = localDay(), own = myQuotes().sort((a, b) => (a.id < b.id ? -1 : 1));
  if (own.length && day % 2 === 0) {
    const n = own[Math.floor(day / 2) % own.length], book = bookOf(n);
    const by = book ? [book.title || t('Без названия'), book.author].filter(Boolean).join(' · ') + (n.page ? t(' · стр. {n}', { n: n.page }) : '') : '';
    return { text: n.text, by, book: book?.id, card: { text: n.text, title: book?.title || t('Без названия'), author: book?.author || '', cover: book ? thumbOf(book).url : null } };
  }
  const list = DAILY_QUOTES[LANG] || DAILY_QUOTES.ru;
  const [text, by] = list[(own.length ? Math.floor(day / 2) : day) % list.length];
  const from = by || t('Народная мудрость');
  return { text, by: from, card: { text, title: from, author: '', cover: null } };
}

function renderDailyQuote() {
  const q = quoteOfDay();
  const html = `<div class="quote-hero"><span class="quote-hero-label">${icon('magic')}${esc(t('Цитата дня'))}<time>${esc(fmtDate(new Date().toISOString()))}</time></span>
    <blockquote>${esc(q.text)}</blockquote>
    <div class="quote-hero-foot">${q.book ? `<button type="button" class="quote-hero-book" data-book="${esc(q.book)}">${esc(q.by)}</button>` : `<span>${esc(q.by)}</span>`}
      <button type="button" class="quote-hero-copy" data-copy aria-label="${esc(t('Копировать'))}" title="${esc(t('Копировать'))}">${icon('copy')}</button>
      <button type="button" class="quote-hero-copy" data-card aria-label="${esc(t('Сделать картинку'))}" title="${esc(t('Сделать картинку'))}">${icon('image')}</button></div></div>`;
  $('#dailyQuote').innerHTML = $('#todayQuote').innerHTML = html;
}
$('#dailyQuote').onclick = $('#todayQuote').onclick = (e) => {
  const book = books.find((b) => b.id === e.target.closest('[data-book]')?.dataset.book);
  if (book) return openViewer(book);
  const q = quoteOfDay();
  if (e.target.closest('[data-copy]')) copyQuote(q);
  if (e.target.closest('[data-card]')) openCard(q.card);
};

async function copyQuote({ text, by }) {
  try {
    await navigator.clipboard.writeText(`«${text}»${by ? `\n— ${by}` : ''}`);
    haptic();
    toast(t('Цитата скопирована'));
  } catch { toast(t('Не удалось скопировать'), { ok: false }); }
}

const QUOTE_SORT = {
  text: (n) => fold(n.text),
  book: (n) => fold(bookOf(n)?.title || '\uffff'),
  page: (n) => n.page || 0,
  date: (n) => n.created_at,
};
function shownQuotes() {
  const q = fold(qt.q.trim()), key = QUOTE_SORT[qt.sort];
  return myQuotes()
    .filter((n) => (!qt.book || n.book_id === qt.book) && (!q || fold(`${n.text} ${bookOf(n)?.title} ${bookOf(n)?.author}`).includes(q)))
    .map((n) => [key(n), n])
    .sort(([a], [b]) => qt.dir * (typeof a === 'number' ? a - b : a.localeCompare(b)))
    .map(([, n]) => n);
}

function renderQuoteTools() {
  const used = new Set(myQuotes().map((n) => n.book_id));
  if (qt.book && !used.has(qt.book)) qt.book = '';
  $('#quoteBook').innerHTML = `<option value="">${esc(t('Все книги'))}</option>` + books.filter((b) => used.has(b.id))
    .map((b) => `<option value="${esc(b.id)}"${b.id === qt.book ? ' selected' : ''}>${esc(b.title || t('Без названия'))}</option>`).join('');
  $('#quoteSort').value = `${qt.sort}:${qt.dir}`;
}

function renderQuoteTable() {
  renderQuoteTools();
  const all = myQuotes().length, list = shownQuotes();
  const th = (key, label, cls = '') => `<th scope="col" class="${cls}" aria-sort="${qt.sort === key ? (qt.dir > 0 ? 'ascending' : 'descending') : 'none'}"><button type="button" data-sort="${key}">${esc(t(label))}${icon('chev')}</button></th>`;
  $('#quoteTools').hidden = !all;
  $('#quoteTable').innerHTML = list.length ? `<table class="quotes"><thead><tr>${th('text', 'Цитата')}${th('book', 'Книга')}${th('page', 'Стр.', 'num')}${th('date', 'Дата')}<th><span class="sr">${esc(t('Действия'))}</span></th></tr></thead>
    <tbody>${list.map((n) => {
      const book = bookOf(n);
      return `<tr data-id="${esc(n.id)}"><td class="q-text"><p>${esc(n.text)}</p></td>
        <td class="q-book">${book ? `<button type="button" data-book="${esc(book.id)}"><img src="${esc(thumbOf(book).url)}" alt="" loading="lazy"><span><b>${esc(book.title || t('Без названия'))}</b><small>${esc(book.author)}</small></span></button>` : ''}</td>
        <td class="q-page num" data-label="${esc(t('Стр.'))}">${n.page || '—'}</td><td class="q-date">${esc(fmtDate(n.created_at))}</td>
        <td class="q-acts"><button type="button" data-act="card" aria-label="${esc(t('Сделать картинку'))}" title="${esc(t('Сделать картинку'))}">${icon('image')}</button><button type="button" data-act="copy" aria-label="${esc(t('Копировать'))}">${icon('copy')}</button><button type="button" data-act="edit" aria-label="${esc(t('Изменить'))}">${icon('edit')}</button><button type="button" data-act="delete" aria-label="${esc(t('Удалить'))}">${icon('trash')}</button></td></tr>`;
    }).join('')}</tbody></table>`
    : `<div class="quotes-empty"><span class="tile rose">${icon('quote')}</span><b>${esc(t(all ? 'Ничего не найдено' : 'Цитат пока нет'))}</b>
      <small>${esc(t(all ? 'Измените поиск или выберите другую книгу' : 'Выделите текст в книге или добавьте цитату вручную'))}</small></div>`;
}

$('#quoteTable').onclick = async (e) => {
  const sort = e.target.closest('[data-sort]')?.dataset.sort;
  if (sort) {
    qt.dir = qt.sort === sort ? -qt.dir : sort === 'date' ? -1 : 1;
    qt.sort = sort;
    renderQuoteTable();
    return $(`#quoteTable [data-sort="${sort}"]`).focus();
  }
  const book = books.find((b) => b.id === e.target.closest('[data-book]')?.dataset.book);
  if (book) return openViewer(book);
  const act = e.target.closest('[data-act]')?.dataset.act;
  const note = act && allNotes.find((n) => n.id === e.target.closest('tr').dataset.id);
  if (!note) return;
  if (act === 'copy') {
    const from = bookOf(note);
    return copyQuote({ text: note.text, by: from && [from.author, from.title].filter(Boolean).join(', ') });
  }
  if (act === 'card') return cardFromNote(note);
  if (act === 'edit') return openQuoteForm(note);
  if (!await ask(t('Удалить цитату?'), t('Её нельзя будет восстановить.'), t('Удалить'))) return;
  try {
    await api.deleteNote(note.id);
    allNotes = allNotes.filter((n) => n.id !== note.id);
    renderAllNotes();
  } catch (err) { toast(err.message, { ok: false }); }
};
$('#quoteSearch').oninput = (e) => { qt.q = e.target.value; renderQuoteTable(); };
$('#quoteBook').onchange = (e) => { qt.book = e.target.value; renderQuoteTable(); };
$('#quoteSort').onchange = (e) => {
  const [sort, dir] = e.target.value.split(':');
  Object.assign(qt, { sort, dir: +dir });
  renderQuoteTable();
};

function openQuoteForm(note = null) {
  if (!books.length) return toast(t('Сначала добавьте книгу на полку'), { ok: false });
  qt.editing = note?.id || null;
  $('#quoteFormTitle').textContent = t(note ? 'Изменить цитату' : 'Новая цитата');
  const pick = $('#quoteFormBook');
  pick.innerHTML = books.map((b) => `<option value="${esc(b.id)}">${esc(bookLabel(b))}</option>`).join('');
  pick.value = note?.book_id || qt.book || books[0].id;
  pick.disabled = Boolean(note);
  $('#quoteFormText').value = note?.text || '';
  $('#quoteFormPage').value = note?.page || '';
  quoteSheet.open();
  setTimeout(() => $('#quoteFormText').focus(), 80);
}
$('#quoteAdd').onclick = () => { haptic(); openQuoteForm(); };
$('#quoteForm').onsubmit = async (e) => {
  e.preventDefault();
  const text = $('#quoteFormText').value.trim(), page = parseInt($('#quoteFormPage').value, 10);
  if (!text) return $('#quoteFormText').focus();
  const data = { kind: 'quote', text, page: page > 0 ? page : null };
  const btn = $('#quoteFormSave');
  btn.disabled = true;
  try {
    if (qt.editing) {
      const fresh = await api.patchNote(qt.editing, data);
      allNotes = allNotes.map((n) => (n.id === fresh.id ? fresh : n));
    } else {
      const book = books.find((b) => b.id === $('#quoteFormBook').value);
      allNotes.unshift(await api.addNote(book.id, data));
      book.notes_count = (book.notes_count || 0) + 1;
    }
    quoteSheet.close();
    renderAllNotes();
    toast(t('Цитата сохранена'));
  } catch (err) { toast(err.message, { ok: false }); } finally { btn.disabled = false; }
};
setInterval(() => { if (me && (view === 'notes' || view === 'today') && qt.day !== localDay()) { qt.day = localDay(); renderDailyQuote(); } }, 60000);
