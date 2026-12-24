'use strict';

function noteHTML(n, withBook) {
  const book = withBook && books.find((b) => b.id === n.book_id);
  const head = book
    ? `<button class="note-book" data-book="${book.id}"><img src="${thumbOf(book).url}" alt="">`
      + `<span><b>${esc(book.title || t('Без названия'))}</b><small>${esc(book.author)}</small></span></button>`
    : '';
  const meta = `${t(n.kind === 'quote' ? 'Цитата' : 'Заметка')}${n.page ? t(' · стр. {n}', { n: n.page }) : ''} · ${fmtDate(n.created_at)}`;
  return `<li class="note ${n.kind}" data-id="${n.id}">${head}<p>${esc(n.text)}</p>
    <div class="note-meta"><span>${meta}</span>
      ${withBook ? '' : `<button data-act="edit" aria-label="${t('Изменить')}">${icon('edit')}</button>`}
      <button data-act="delete" aria-label="${t('Удалить')}">${icon('trash')}</button></div></li>`;
}

async function loadNotes() {
  const id = vw.book.id;
  vw.notes = [];
  renderNotes();
  try {
    const list = overlayNotes(await api.notes(id), id);
    if (vw.book?.id !== id) return;
    vw.notes = list;
    renderNotes();
  } catch {}
}

function renderNotes() {
  $('#notesList').innerHTML = vw.notes.map((n) => noteHTML(n, false)).join('');
  $('#notesCount').textContent = vw.notes.length || '';
  $('#notesEmpty').hidden = vw.notes.length > 0 || !$('#noteForm').hidden;
  if (vw.book) vw.book.notes_count = vw.notes.length;
}

const NOTE_FORM_TITLES = {
  note: ['Новая заметка', 'Изменить заметку'],
  quote: ['Новая цитата', 'Изменить цитату'],
};
function openNoteForm(kind, note = null) {
  vw.editing = note?.id || null;
  vw.noteKind = kind;
  $('#noteForm').dataset.kind = kind;
  $('#noteFormTitle').textContent = t(NOTE_FORM_TITLES[kind][note ? 1 : 0]);
  $('#noteText').placeholder = t(kind === 'quote' ? 'Текст цитаты…' : 'Мысль, впечатление, что запомнилось…');
  $('#noteText').value = note?.text || '';
  $('#notePage').value = note?.page || '';
  hide($('#noteAdd'));
  hide($('#notesEmpty'));
  show($('#noteForm'));
  $('#noteForm').scrollIntoView({ block: 'center', behavior: 'smooth' });
  $('#noteText').focus({ preventScroll: true });
}
function resetNoteForm() {
  vw.editing = null;
  $('#noteForm').reset();
  hide($('#noteForm'));
  show($('#noteAdd'));
  $('#notesEmpty').hidden = vw.notes.length > 0;
}
$('#noteAdd').onclick = (e) => { const b = e.target.closest('[data-new]'); if (b) openNoteForm(b.dataset.new); };
$('#noteCancel').onclick = resetNoteForm;

$('#noteForm').onsubmit = async (e) => {
  e.preventDefault();
  const text = $('#noteText').value.trim();
  if (!text) return $('#noteText').focus();
  const page = parseInt($('#notePage').value, 10);
  const data = { kind: vw.noteKind, text, page: page > 0 ? page : null };
  const btn = $('#noteSubmit');
  btn.disabled = true;
  try {
    if (vw.editing) {
      const n = await api.patchNote(vw.editing, data);
      vw.notes = vw.notes.map((x) => (x.id === n.id ? n : x));
    } else {
      vw.notes.unshift(await api.addNote(vw.book.id, data));
      haptic();
    }
    resetNoteForm();
    renderNotes();
  } catch (err) { toast(err.message, { ok: false }); } finally { btn.disabled = false; }
};

async function onNoteClick(e, list, refresh) {
  const li = e.target.closest('.note');
  if (!li) return;
  const bookBtn = e.target.closest('[data-book]');
  if (bookBtn) {
    const book = books.find((b) => b.id === bookBtn.dataset.book);
    if (book) openViewer(book);
    return;
  }
  const act = e.target.closest('[data-act]')?.dataset.act;
  const note = list().find((n) => n.id === li.dataset.id);
  if (!note || !act) return;
  if (act === 'edit') {
    openNoteForm(note.kind, note);
  }
  if (act === 'delete') {
    const ok = await ask(t(note.kind === 'quote' ? 'Удалить цитату?' : 'Удалить заметку?'), t('Её нельзя будет восстановить.'), t('Удалить'));
    if (!ok) return;
    try {
      await api.deleteNote(note.id);
      refresh(note.id);
    } catch (err) { toast(err.message, { ok: false }); }
  }
}
$('#notesList').onclick = (e) => onNoteClick(e, () => vw.notes, (id) => {
  vw.notes = vw.notes.filter((n) => n.id !== id);
  if (vw.editing === id) resetNoteForm();
  renderNotes();
});

let allNotes = [], allKind = 'quote';

let notesLoaded = false;
async function loadAllNotes() {
  if (!notesLoaded) $('#allNotes').innerHTML = `<li class="notes-empty">${t('Загрузка…')}</li>`;
  try {
    allNotes = overlayNotes(await api.allNotes());
    renderFacts();
    notesLoaded = true;
  } catch (err) {
    toast(err.message, { ok: false });
  }
  if (view === 'notes') renderAllNotes();
  if (view === 'today') renderDailyQuote();
}

function renderAllNotes() {
  const quotes = allNotes.filter((n) => n.kind === 'quote').length;
  $('#notesSub').textContent = allNotes.length
    ? `${t('Цитаты')}: ${quotes} · ${t('Заметки')}: ${allNotes.length - quotes}`
    : t('Пока пусто');
  renderDailyQuote();
  if (!notesLoaded) return;
  const table = allKind === 'quote';
  $('#quoteBlock').hidden = !table;
  $('#allNotes').hidden = table;
  if (table) return renderQuoteTable();
  const list = allNotes.filter((n) => n.kind === 'note');
  $('#allNotes').innerHTML = list.length
    ? list.map((n) => noteHTML(n, true)).join('')
    : `<li class="notes-empty"><span class="tile rose">${icon('edit')}</span><b>${esc(t('Пока пусто'))}</b>`
      + `<small>${esc(t('Здесь появятся ваши заметки. Откройте книгу на полке и запишите первую мысль.'))}</small>`
      + `<button type="button" class="btn primary" data-go-shelf>${icon('shelf')}${esc(t('К полкам'))}</button></li>`;
}

$('#allNotesSeg').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  allKind = b.dataset.kind;
  $$('#allNotesSeg button').forEach((x) => x.classList.toggle('on', x === b));
  renderAllNotes();
};
$('#allNotes').addEventListener('click', (e) => {
  if (e.target.closest('[data-go-shelf]')) showView('shelf');
}, true);
$('#allNotes').onclick = (e) => onNoteClick(e, () => allNotes, (id) => {
  allNotes = allNotes.filter((n) => n.id !== id);
  renderAllNotes();
});
