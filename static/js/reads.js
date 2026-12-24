'use strict';

// Reading one book together in a club: who is where, and a talk that hides what is further than you have read.
const cr = { list: [], id: null, data: null, timer: 0, seq: 0, sending: false, draft: '' };
Object.assign(api, {
  reads: () => request('/clubs/reads'),
  newRead: (club, d) => request(`/clubs/${club}/reads`, json('POST', d)),
  read: (id) => request('/clubs/reads/' + id),
  joinRead: (id, d) => request(`/clubs/reads/${id}/me`, json('PUT', d)),
  leaveRead: (id) => request(`/clubs/reads/${id}/me`, { method: 'DELETE' }),
  deleteRead: (id) => request('/clubs/reads/' + id, { method: 'DELETE' }),
  addPost: (id, text) => request(`/clubs/reads/${id}/posts`, json('POST', { text })),
  deletePost: (id, post) => request(`/clubs/reads/${id}/posts/${post}`, { method: 'DELETE' }),
});
const coreadSheet = makeSheet('#coreadSheet', () => {
  clearInterval(cr.timer);
  Object.assign(cr, { id: null, data: null, seq: cr.seq + 1, draft: '' });
  loadReads();
});
const myPart = (r) => r.readers.find((x) => x.mine);
const face = (r) => `<i class="avatar mini" data-char="${charOf(r.character)}">${portrait(r.character)}</i>`;

async function loadReads() {
  try { cr.list = await api.reads(); } catch { return; }
  if (!me) return;
  renderTodayReads();
  if (clubOpen) renderClubReads();
}

const readRow = (r) => {
  const mine = myPart(r);
  return `<button type="button" class="cell coread-row" data-read="${esc(r.id)}"><span class="tile green">${icon('users')}</span>
    <span class="cell-label"><b>${esc(r.title)}</b><small>${esc([r.club, mine ? t('вы на {n}%', { n: Math.round(mine.percent) }) : t('вы ещё не присоединились')].join(' · '))}</small></span>
    <span class="faces" aria-hidden="true">${r.readers.slice(0, 3).map(face).join('')}${r.readers.length > 3 ? `<em>+${r.readers.length - 3}</em>` : ''}</span>${icon('chev')}</button>`;
};
function renderTodayReads() {
  const box = $('#todayReads');
  box.hidden = !cr.list.length;
  if (cr.list.length) box.innerHTML = `<h3 class="group-title">${esc(t('Читаем вместе'))}</h3><div class="group">${cr.list.slice(0, 4).map(readRow).join('')}</div>`;
}
function renderClubReads() {
  const list = cr.list.filter((r) => r.club_id === clubOpen);
  $('#clubReads').innerHTML = list.map(readRow).join('') + `<button type="button" class="cell" data-new-read><span class="tile teal">${icon('plus')}</span><span class="cell-label"><b>${esc(t('Начать общую книгу'))}</b><small>${esc(t('Видно, кто на какой странице. Обсуждение без спойлеров'))}</small></span></button>`;
}
$('#todayReads').onclick = $('#clubReads').onclick = (e) => {
  const id = e.target.closest('[data-read]')?.dataset.read;
  if (id) { haptic(); return openCoread(id); }
  if (e.target.closest('[data-new-read]')) newCoread(clubOpen);
};

function pickOwnBook(title, extra = []) {
  return choose(title, [...extra, ...books.slice(0, 60).map((b) => ({ value: b.id, label: b.title || t('Без названия'), sub: b.author || (b.pdf ? fileKind(b) : ''), icon: b.pdf ? 'file' : 'book-open', tone: b.pdf ? 'red' : 'amber' }))]);
}
async function newCoread(club) {
  const pick = await pickOwnBook(t('Какую книгу читаете?'), [{ value: 'other', icon: 'edit', tone: 'indigo', label: t('Другая книга'), sub: t('Написать название') }]);
  if (!pick) return;
  const book = books.find((b) => b.id === pick);
  let title = book?.title;
  if (!title) title = await promptText(t('Название книги'), '', t('Начать'), { placeholder: t('Например, Абай жолы'), max: 200 });
  if (!title) return;
  try {
    const data = await api.newRead(club, { title, author: book?.author || '', book_id: book?.id || null });
    closeClub();
    openCoread(data.id, data);
  } catch (err) { toast(err.message, { ok: false }); }
}

async function openCoread(id, data = null) {
  if (typeof pr !== 'undefined' && pr.book) saveProgress();
  clearInterval(cr.timer);
  Object.assign(cr, { id, data, draft: '' });
  $('#coreadBody').innerHTML = `<div class="coread-wait"><i></i></div>`;
  $('#coreadTitle').textContent = data?.title || t('Читаем вместе');
  $('#coreadSub').textContent = '';
  coreadSheet.open();
  if (data) renderCoread(); else await refreshCoread(true);
  cr.timer = setInterval(() => { if (!document.hidden) refreshCoread(); }, 30000);
}
async function refreshCoread(first = false) {
  const id = cr.id, seq = ++cr.seq;
  try {
    const data = await api.read(id);
    if (seq !== cr.seq || cr.id !== id) return;
    if (!first && JSON.stringify(data) === JSON.stringify(cr.data)) return;
    cr.data = data;
    renderCoread();
  } catch (err) {
    if (seq !== cr.seq || cr.id !== id || (!first && err.status !== 404)) return;
    coreadSheet.close();
    toast(err.message, { ok: false });
  }
}

function placeOnTrack(readers) {
  // Neighbours closer than a face apart go to the next row.
  const rows = [];
  return [...readers].sort((a, b) => a.percent - b.percent).map((r) => {
    let row = rows.findIndex((last) => r.percent - last >= 11);
    if (row < 0) row = Math.min(rows.length, 2);
    rows[row] = r.percent;
    return { ...r, row };
  });
}
const readPlace = (r) => (r.percent >= 100 ? t('Книга дочитана') : r.page && r.pages ? t('Страница {a} из {b}', { a: r.page, b: r.pages }) : `${Math.round(r.percent)}%`);

function renderCoread() {
  const d = cr.data, mine = myPart(d), book = mine && books.find((b) => b.id === mine.book_id), box = $('#coreadBody');
  const track = placeOnTrack(d.readers), writing = document.activeElement?.id === 'coreadText';
  $('#coreadTitle').textContent = d.title;
  $('#coreadSub').textContent = [d.author, d.club].filter(Boolean).join(' · ');
  const counted = Boolean(book && (book.status === 'read' || (book.page && book.pages)));
  box.innerHTML = `
    ${d.readers.length ? `<div class="track" style="--rows:${Math.max(1, ...track.map((r) => r.row + 1))}"><div class="track-line"><i style="width:${mine?.percent ?? 0}%"></i></div>
      ${track.map((r) => `<span class="track-face${r.mine ? ' mine' : ''}" style="--p:${r.percent};--row:${r.row}" title="${esc(`${r.mine ? t('Вы') : r.name}: ${readPlace(r)}`)}">${face(r)}</span>`).join('')}</div>
    <ul class="group coread-readers">${d.readers.map((r) => `<li class="cell">${face(r)}<span class="cell-label">${esc(r.mine ? t('Вы') : r.name)}</span><span class="cell-value">${esc(readPlace(r))}</span></li>`).join('')}</ul>` : ''}
    ${mine ? `<div class="coread-mine">
        ${book?.pdf ? `<button type="button" class="btn primary" data-act="read">${icon('book-open')}${esc(t(book.page ? 'Продолжить' : 'Читать'))}</button>` : ''}
        <button type="button" class="btn" data-act="link">${icon('link')}${esc(book ? t('Моя книга: {name}', { name: book.title || t('Без названия') }) : t('Связать с моей книгой'))}</button>
        ${counted ? '' : `<label class="coread-part"><span>${esc(t('Сколько прочитано'))}</span><input id="coreadPercent" type="range" min="0" max="100" step="1" value="${Math.round(mine.percent)}"><output>${Math.round(mine.percent)}%</output></label>`}
      </div>` : `<button type="button" class="btn primary big" data-act="join">${icon('plus')}${esc(t('Читать вместе со всеми'))}</button>`}
    <h3 class="group-title">${esc(t('Обсуждение'))}</h3>
    <ul class="posts">${d.posts.map((p) => (p.hidden
    ? `<li class="post locked">${face(p)}<p>${icon('lock')}${esc(t('{name}: сообщение откроется, когда вы дочитаете до {n}%', { name: p.name, n: Math.ceil(p.percent) }))}</p></li>`
    : `<li class="post${p.mine ? ' mine' : ''}">${face(p)}<div><small><b>${esc(p.mine ? t('Вы') : p.name)}</b> · ${Math.round(p.percent)}% · ${esc(fmtDate(p.created_at))}</small><p>${esc(p.text)}</p></div>
        ${p.can_delete ? `<button type="button" class="icon-btn plain" data-delete="${esc(p.id)}" aria-label="${esc(t('Удалить'))}">${icon('trash')}</button>` : ''}</li>`)).join('')
    || `<li class="posts-empty">${esc(t('Пока тихо. Поделитесь мыслью о прочитанном'))}</li>`}</ul>
    ${mine ? `<form id="coreadForm" class="coread-form"><textarea id="coreadText" rows="2" maxlength="1000" placeholder="${esc(t('Что думаете о прочитанном?'))}"></textarea>
      <button class="btn primary" aria-label="${esc(t('Отправить'))}"${cr.sending ? ' disabled' : ''}>${icon('send')}</button></form>
      <p class="group-foot">${esc(t('Сообщение увидят те, кто дочитал до {n}% и дальше', { n: Math.round(mine.percent) }))}</p>` : ''}
    <div class="coread-foot">${mine ? `<button type="button" class="btn plain" data-act="leave">${esc(t('Не участвовать'))}</button>` : ''}${d.can_delete ? `<button type="button" class="btn plain danger-text" data-act="delete">${esc(t('Удалить общую книгу'))}</button>` : ''}</div>`;
  if (!mine) return;
  $('#coreadText').value = cr.draft;
  if (writing) $('#coreadText').focus({ preventScroll: true });
}

// Every change answers with the whole state, so the sheet is drawn from the answer.
async function coreadDo(job) {
  const id = cr.id;
  cr.seq++;
  try {
    const data = await job(id);
    if (cr.id === id && data) { cr.data = data; renderCoread(); }
    return true;
  } catch (err) { toast(err.message, { ok: false }); return false; }
}
$('#coreadBody').onclick = async (e) => {
  const act = e.target.closest('[data-act]')?.dataset.act, post = e.target.closest('[data-delete]')?.dataset.delete, d = cr.data;
  if (post) {
    if (await ask(t('Удалить сообщение?'), t('Его нельзя будет восстановить.'), t('Удалить'))) await coreadDo(async (id) => { await api.deletePost(id, post); return api.read(id); });
    return;
  }
  if (!act) return;
  haptic();
  if (act === 'read') {
    const book = books.find((b) => b.id === myPart(d).book_id);
    coreadSheet.close();
    return openPdfReader(book);
  }
  if (act === 'join' || act === 'link') {
    const same = act === 'join' && books.find((b) => b.title && fold(b.title) === fold(d.title));
    const pick = same?.id || await pickOwnBook(t('Ваш экземпляр книги'), [{ value: 'none', icon: 'bookmark', tone: 'indigo', label: t('Бумажная книга'), sub: t('Отмечать прочитанное самостоятельно') }]);
    if (!pick || cr.id !== d.id) return;
    return coreadDo((id) => api.joinRead(id, { book_id: pick === 'none' ? null : pick }));
  }
  if (act === 'leave') {
    if (!await ask(t('Выйти из общего чтения?'), t('Ваши сообщения останутся в обсуждении.'), t('Выйти'))) return;
    return coreadDo(async (id) => { await api.leaveRead(id); return api.read(id); });
  }
  if (!await ask(t('Удалить общую книгу?'), t('Прогресс и обсуждение исчезнут у всех участников.'), t('Удалить'))) return;
  if (await coreadDo((id) => api.deleteRead(id))) coreadSheet.close();
};
$('#coreadBody').oninput = (e) => {
  if (e.target.id === 'coreadText') cr.draft = e.target.value;
  if (e.target.id === 'coreadPercent') e.target.nextElementSibling.textContent = e.target.value + '%';
};
$('#coreadBody').onchange = (e) => { if (e.target.id === 'coreadPercent') coreadDo((id) => api.joinRead(id, { percent: +e.target.value })); };
$('#coreadBody').onsubmit = async (e) => {
  e.preventDefault();
  const text = cr.draft.trim();
  if (!text || cr.sending) return $('#coreadText').focus();
  cr.sending = true;
  $('.btn', e.target).disabled = true;
  const sent = await coreadDo(async (id) => { const data = await api.addPost(id, text); cr.draft = ''; return data; });
  cr.sending = false;
  if (cr.id && sent) { renderCoread(); $('.post.mine:last-of-type')?.scrollIntoView({ block: 'nearest' }); } else if (cr.id) $('#coreadForm .btn').disabled = false;
};
$('#coreadBody').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('#coreadForm')?.requestSubmit(); });

function onClubPost(m) {
  if (cr.id === m.read) return refreshCoread();
  if (readerIsOpen()) return;
  toast(t('Новое сообщение: «{title}»', { title: m.title }), { label: t('Открыть'), action: () => openCoread(m.read) });
}
// The talk button in the reader is there when the open book is read together with someone or has questions from a teacher.
function renderTalk() {
  const read = pr.book && cr.list.find((r) => myPart(r)?.book_id === pr.book.id), task = pr.book && readerTask(), button = $('#prTalk');
  const label = t(task ? 'Вопросы учителя' : 'Обсуждение'), fresh = task && button.dataset.n !== undefined && task.n > +button.dataset.n;
  button.hidden = !read && !task;
  button.title = label;
  button.setAttribute('aria-label', task?.n ? `${label}: ${task.n}` : label);
  if (task) button.dataset.n = task.n; else delete button.dataset.n;
  button.onclick = () => { haptic(); if (task) openTask(task.id); else openCoread(read.id); };
  if (fresh) toast(t('Открылся вопрос по прочитанному'), { label: t('Ответить'), action: () => openTask(task.id) });
}
