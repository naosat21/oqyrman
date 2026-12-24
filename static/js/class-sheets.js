'use strict';

// Windows of a class: a task, a pupil, joining with consent; forms open above them.
const cs = { kind: null, id: null, data: null, seq: 0, drafts: {} };
const classSheet = makeSheet('#classSheet', () => { Object.assign(cs, { kind: null, id: null, data: null, seq: cs.seq + 1, drafts: {} }); loadTasks(); });
const classForm = makeSheet('#classForm', () => { $('#classFormBody').onsubmit = $('#classFormBody').onclick = $('#classFormBody').oninput = null; });

async function openClassSheet(kind, id, data = null) {
  Object.assign(cs, { kind, id, data, drafts: {} });
  $('#classSheetTitle').textContent = '';
  $('#classSheetSub').textContent = '';
  $('#classSheetBody').innerHTML = '<div class="coread-wait"><i></i></div>';
  classSheet.open();
  if (data) renderClassSheet(); else await refreshClassSheet();
}
async function openTask(id, data = null) {
  if (pr.book) await saveProgress();
  return openClassSheet('task', id, data);
}
const openPupil = (id) => openClassSheet('pupil', id);
async function refreshClassSheet() {
  const { kind, id } = cs, seq = ++cs.seq;
  if (!kind) return;
  try {
    const data = await (kind === 'task' ? api.task(id) : api.classPupil(cl.id, id));
    if (seq !== cs.seq || cs.id !== id) return;
    cs.data = data;
    renderClassSheet();
  } catch (err) {
    if (seq !== cs.seq || cs.id !== id) return;
    classSheet.close();
    toast(err.message, { ok: false });
  }
}
function renderClassSheet() {
  const d = cs.data;
  if (!d) return;
  if (cs.kind === 'pupil') return renderPupil(d);
  $('#classSheetTitle').textContent = d.title;
  $('#classSheetSub').textContent = [d.author, dueText(d.due_on)].filter(Boolean).join(' · ');
  $('#classSheetBody').innerHTML = d.pupils ? teacherTaskHTML(d) : pupilTaskHTML(d);
}
const questionPlace = (q) => [q.chapter, q.percent ? partText(q.percent) : t('с начала книги')].filter(Boolean).join(' · ');

// A pupil's own task
function pupilTaskHTML(d) {
  const book = books.find((b) => b.id === d.book_id), done = isDone(d.percent);
  return `<div class="task-part"><b>${partText(d.percent)}</b>${bar(d.percent, isLate(d.percent, d.due_on))}<small>${esc(done ? t('Книга дочитана') : d.page && d.pages ? t('Страница {a} из {b}', { a: d.page, b: d.pages }) : '')}</small></div>
    <div class="coread-mine">
      ${book?.pdf ? `<button type="button" class="btn primary" data-act="read">${icon('book-open')}${esc(t(book.page ? 'Продолжить' : 'Читать'))}</button>` : ''}
      <button type="button" class="btn${book ? '' : ' primary'}" data-act="link">${icon('link')}${esc(book ? t('Моя книга: {name}', { name: book.title || t('Без названия') }) : t('Связать с моей книгой'))}</button>
      ${d.counted || book?.status === 'read' ? '' : `<label class="coread-part"><span>${esc(t('Сколько прочитано'))}</span><input data-percent type="range" min="0" max="100" step="1" value="${Math.round(d.percent)}"><output>${Math.round(d.percent)}%</output></label>`}
    </div>
    ${d.questions.length ? `<h3 class="group-title">${esc(t('Вопросы учителя'))}</h3><ol class="questions">${d.questions.map(pupilQuestion).join('')}</ol>` : ''}`;
}
function pupilQuestion(q) {
  if (!q.open) return `<li class="question locked">${icon('lock')}<span>${esc(t('Вопрос откроется, когда вы дочитаете до {n}%', { n: Math.ceil(q.percent) }))}${q.chapter ? `<small>${esc(q.chapter)}</small>` : ''}</span></li>`;
  const a = q.answer, again = a && !q.options && a.correct === false;
  const head = `<small>${esc(questionPlace(q))}</small><p>${esc(q.text)}</p>`;
  if (a && !again) {
    const mark = a.correct === null ? ['clock', 'Учитель ещё не проверил', ''] : a.correct ? ['check', q.options ? 'Верно' : 'Ответ принят', ' good'] : ['close', 'Неверно', ' bad'];
    return `<li class="question">${head}${q.options ? optionList(q, a.choice) : `<blockquote>${esc(a.text)}</blockquote>`}<span class="mark${mark[2]}">${icon(mark[0])}${esc(t(mark[1]))}</span>${a.comment ? `<em>${esc(a.comment)}</em>` : ''}</li>`;
  }
  return `<li class="question"><form data-question="${esc(q.id)}">${head}
    ${again ? `<span class="mark bad">${icon('retake')}${esc(t('Учитель просит доработать'))}</span><em>${esc(a.comment)}</em>` : ''}
    ${q.options ? `<div class="options">${q.options.map((o, i) => `<label class="option"><input type="radio" name="choice" value="${i}" required><span>${esc(o)}</span></label>`).join('')}</div>`
    : `<textarea name="text" rows="3" maxlength="1500" required placeholder="${esc(t('Ваш ответ'))}">${esc(cs.drafts[q.id] ?? a?.text ?? '')}</textarea>`}
    <button class="btn primary">${esc(t('Ответить'))}</button></form></li>`;
}
const optionList = (q, choice) => `<ul class="options">${q.options.map((o, i) => `<li class="option${i === q.correct ? ' right' : i === choice ? ' wrong' : ''}">${i === q.correct ? icon('check') : i === choice ? icon('close') : '<i></i>'}<span>${esc(o)}</span></li>`).join('')}</ul>`;

// The same task for the teacher
function teacherTaskHTML(d) {
  const sorted = [...d.pupils].sort((a, b) => b.percent - a.percent || a.name.localeCompare(b.name));
  return `<div class="coread-mine"><button type="button" class="btn primary" data-act="question">${icon('plus')}${esc(t('Добавить вопрос'))}</button><button type="button" class="btn" data-act="edit">${icon('edit')}${esc(t('Книга и срок'))}</button></div>
    <h3 class="group-title">${esc(t('Вопросы'))}</h3>
    ${d.questions.length ? `<ol class="questions">${d.questions.map((q) => teacherQuestion(q, d.pupils.length)).join('')}</ol>` : `<p class="posts-empty">${esc(t('Короткий вопрос после главы покажет, кто читал внимательно'))}</p>`}
    ${sorted.length ? `<h3 class="group-title">${esc(t('Кто сколько прочитал'))}</h3><ul class="ranks">${sorted.map((p) => `<li>${face(p)}<span>${esc(p.name)}</span>${bar(p.percent, isLate(p.percent, d.due_on))}<b>${!p.counted && p.percent > 0 && !isDone(p.percent) ? '≈' : ''}${partText(p.percent)}</b></li>`).join('')}</ul>` : ''}
    <div class="coread-foot"><button type="button" class="btn plain danger-text" data-act="delete">${esc(t('Удалить задание'))}</button></div>`;
}
function teacherQuestion(q, total) {
  const n = q.answers.length, tools = `<span class="question-tools">${n ? '' : `<button type="button" class="icon-btn" data-edit="${esc(q.id)}" aria-label="${esc(t('Изменить'))}">${icon('edit')}</button>`}<button type="button" class="icon-btn" data-remove="${esc(q.id)}" aria-label="${esc(t('Удалить'))}">${icon('trash')}</button></span>`;
  const head = `${tools}<small>${esc(questionPlace(q))} · ${esc(t('ответили {a} из {b}', { a: n, b: total }))}</small><p>${esc(q.text)}</p>`;
  if (!q.options) {
    const place = { true: 'Принято', false: 'Возвращено' };
    return `<li class="question">${head}${n ? `<ul class="checks">${q.answers.map((a) => (a.correct === null ? checkItem({ ...a, question_id: q.id }, '', '')
      : `<li class="check">${face(a)}<div><small><b>${esc(a.name)}</b> · ${esc(t(place[a.correct]))}</small><p>${esc(a.text)}</p>${a.comment ? `<em>${esc(a.comment)}</em>` : ''}</div></li>`)).join('')}</ul>` : ''}</li>`;
  }
  return `<li class="question">${head}<ul class="options votes">${q.options.map((o, i) => {
    const who = q.answers.filter((a) => a.choice === i);
    return `<li class="option${i === q.correct ? ' right' : ''}" title="${esc(who.map((a) => a.name).join(', '))}"><i class="vote" style="width:${n ? (100 * who.length) / n : 0}%"></i>${i === q.correct ? icon('check') : '<i></i>'}<span>${esc(o)}${who.length ? `<small>${esc(who.map((a) => a.name).join(', '))}</small>` : ''}</span><b>${who.length}</b></li>`;
  }).join('')}</ul></li>`;
}

function renderPupil(d) {
  $('#classSheetTitle').textContent = d.name;
  $('#classSheetSub').textContent = [t('Минут за неделю: {n}', { n: d.minutes }), t('в классе с {date}', { date: fmtDate(d.joined_at) })].join(' · ');
  $('#classSheetBody').innerHTML = `
    <p class="consent-line">${icon('shield')}${esc(d.child ? t('Согласие дал(а) {name}, {date}. Если вы не знаете этого человека, уточните у родителей', { name: d.parent, date: fmtDate(d.given_at) }) : t('Ученик подтвердил, что ему есть 18 лет'))}</p>
    ${d.tasks.map((x) => `<section class="pupil-task"><header><b>${esc(x.title)}</b><small>${esc(dueText(x.due_on))}</small><strong>${partText(x.percent)}</strong></header>${bar(x.percent, isLate(x.percent, x.due_on))}
      ${x.questions.length ? `<ol class="questions">${x.questions.map((q) => `<li class="question"><small>${esc(questionPlace(q))}</small><p>${esc(q.text)}</p>${!q.answer ? `<span class="mark">${esc(t(x.percent >= q.percent ? 'Ещё не ответил(а)' : 'Ещё не дочитал(а) до вопроса'))}</span>`
    : q.options ? `<span class="mark ${q.answer.correct ? 'good' : 'bad'}">${icon(q.answer.correct ? 'check' : 'close')}${esc(q.options[q.answer.choice])}</span>` : `<blockquote>${esc(q.answer.text)}</blockquote>`}</li>`).join('')}</ol>` : ''}</section>`).join('') || `<p class="posts-empty">${esc(t('Заданий пока нет'))}</p>`}
    <div class="coread-foot"><button type="button" class="btn plain danger-text" data-act="remove">${esc(t('Убрать из класса'))}</button></div>`;
}

async function sheetDo(job) {
  const id = cs.id;
  cs.seq++;
  try {
    const data = await job(id);
    if (cs.id === id && data) { cs.data = data; renderClassSheet(); }
    refreshClassroom();
    return true;
  } catch (err) { toast(err.message, { ok: false }); return false; }
}
$('#classSheetBody').onclick = async (e) => {
  if (await checkClick(e)) return;
  const d = cs.data, act = e.target.closest('[data-act]')?.dataset.act;
  const edit = e.target.closest('[data-edit]')?.dataset.edit, remove = e.target.closest('[data-remove]')?.dataset.remove;
  if (edit) return openQuestionForm(d, d.questions.find((q) => q.id === edit));
  if (remove) {
    if (await ask(t('Удалить вопрос?'), t('Ответы учеников на него тоже удалятся.'), t('Удалить'))) await sheetDo(() => api.deleteQuestion(remove));
    return;
  }
  if (!act) return;
  haptic();
  if (act === 'question') return openQuestionForm(d);
  if (act === 'edit') return openTaskForm(d);
  if (act === 'remove') { if (await removePupil(d.id, d.name)) classSheet.close(); return; }
  if (act === 'read') {
    const book = books.find((b) => b.id === d.book_id);
    classSheet.close();
    return openPdfReader(book);
  }
  if (act === 'link') {
    const same = !d.book_id && books.find((b) => b.title && fold(b.title) === fold(d.title));
    const pick = same?.id || await pickOwnBook(t('Ваш экземпляр книги'), [{ value: 'none', icon: 'bookmark', tone: 'indigo', label: t('Бумажная книга'), sub: t('Отмечать прочитанное самостоятельно') }]);
    if (pick && cs.id === d.id) await sheetDo((id) => api.myTask(id, { book_id: pick === 'none' ? null : pick }));
    return;
  }
  if (act === 'delete' && await ask(t('Удалить задание?'), t('Прогресс и ответы учеников по этой книге исчезнут.'), t('Удалить')) && await sheetDo((id) => api.deleteTask(id))) classSheet.close();
};
$('#classSheetBody').oninput = (e) => {
  if ('percent' in e.target.dataset) e.target.nextElementSibling.textContent = e.target.value + '%';
  if (e.target.name === 'text') cs.drafts[e.target.form.dataset.question] = e.target.value;
};
$('#classSheetBody').onchange = (e) => { if ('percent' in e.target.dataset) sheetDo((id) => api.myTask(id, { percent: +e.target.value })); };
$('#classSheetBody').onsubmit = async (e) => {
  e.preventDefault();
  const form = e.target, id = form.dataset.question, text = form.elements.text?.value.trim();
  if (form.elements.text && !text) return form.elements.text.focus();
  $('.btn', form).disabled = true;
  const sent = await sheetDo(() => api.answer(id, text ? { text } : { choice: +form.elements.choice.value }));
  if (sent) delete cs.drafts[id]; else $('.btn', form).disabled = false;
};

// Forms
function openForm(title, html, submit) {
  const body = $('#classFormBody');
  $('#classFormTitle').textContent = title;
  body.innerHTML = html;
  classForm.open();
  body.onsubmit = async (e) => {
    e.preventDefault();
    const button = $('button.primary', body);
    if (button.disabled) return;
    button.disabled = true;
    try { await submit(new FormData(body)); } catch (err) { toast(err.message, { ok: false }); }
    button.disabled = false;
  };
  return body;
}
const field = (label, html, cls = '') => `<label class="form-line ${cls}"><span>${esc(t(label))}</span>${html}</label>`;

function openTaskForm(task = null) {
  const soon = new Date(Date.now() + 14 * 86400000), week = `${soon.getFullYear()}-${String(soon.getMonth() + 1).padStart(2, '0')}-${String(soon.getDate()).padStart(2, '0')}`;
  const titles = [...new Set(books.map((b) => b.title).filter(Boolean))].slice(0, 200);
  const body = openForm(t(task ? 'Книга и срок' : 'Новая книга для класса'), `
    ${field('Название книги', `<input name="title" maxlength="200" required list="classTitles" autocomplete="off" placeholder="${esc(t('Например, Абай жолы'))}" value="${esc(task?.title || '')}"><datalist id="classTitles">${titles.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`)}
    ${field('Автор', `<input name="author" maxlength="200" autocomplete="off" value="${esc(task?.author || '')}">`)}
    ${field('Прочитать до', `<input name="due_on" type="date" min="2020-01-01" max="2099-12-31" value="${esc(task ? task.due_on || '' : week)}">`, 'short')}
    <p class="group-foot">${esc(t('Без даты у задания не будет срока. Накануне срока ученик получит напоминание, если включил уведомления'))}</p>
    <button class="btn primary big">${esc(t(task ? 'Сохранить' : 'Дать классу'))}</button>`, async (f) => {
    const data = { title: f.get('title').trim(), author: f.get('author').trim(), due_on: f.get('due_on') || null };
    const saved = await (task ? api.editTask(task.id, data) : api.newTask(cl.id, data));
    classForm.close();
    refreshClassroom();
    openTask(saved.id, saved);
  });
  const title = $('[name="title"]', body);
  title.onchange = () => { const b = books.find((x) => x.title === title.value), author = $('[name="author"]', body); if (b?.author && !author.value) author.value = b.author; };
  if (!task) title.focus();
}

function openQuestionForm(task, q = null) {
  const own = books.find((b) => b.pages && b.title && fold(b.title) === fold(task.title));
  const at = (v) => `${v}%` + (own ? ` · ${t('Страница {a} из {b}', { a: Math.max(1, Math.round((own.pages * v) / 100)), b: own.pages })}` : '');
  const last = task.questions.at(-1), percent = Math.round(q?.percent ?? Math.min(100, (last?.percent ?? 0) + 10));
  let choice = q ? Boolean(q.options) : true;
  const option = (value = '', on = false) => `<div class="option-edit"><input type="radio" name="right"${on ? ' checked' : ''} aria-label="${esc(t('Правильный ответ'))}"><input class="option-text" maxlength="200" placeholder="${esc(t('Вариант ответа'))}" value="${esc(value)}"><button type="button" class="icon-btn" data-less aria-label="${esc(t('Убрать'))}">${icon('close')}</button></div>`;
  const body = openForm(t(q ? 'Изменить вопрос' : 'Новый вопрос'), `
    <div class="seg small"><button type="button" data-kind="choice">${esc(t('С вариантами'))}</button><button type="button" data-kind="text">${esc(t('Свой ответ'))}</button></div>
    ${field('Вопрос', `<textarea name="text" rows="3" maxlength="600" required>${esc(q?.text || '')}</textarea>`)}
    <fieldset id="optionBox"><legend>${esc(t('Отметьте правильный ответ'))}</legend><div id="optionList">${(q?.options || ['', '', '']).map((o, i) => option(o, i === (q?.correct ?? 0))).join('')}</div>
      <button type="button" class="btn plain" data-more>${icon('plus')}${esc(t('Ещё вариант'))}</button></fieldset>
    ${field('Глава', `<input name="chapter" maxlength="200" autocomplete="off" placeholder="${esc(t('Например, Глава 3'))}" value="${esc(q?.chapter || '')}">`)}
    <label class="coread-part"><span>${esc(t('Открыть после'))}</span><input name="percent" type="range" min="0" max="100" value="${percent}"><output>${esc(at(percent))}</output></label>
    <p class="group-foot">${esc(t('Ученик увидит вопрос, когда дочитает до этого места'))}</p>
    <button class="btn primary big">${esc(t(q ? 'Сохранить' : 'Добавить вопрос'))}</button>`, async (f) => {
    const data = { text: f.get('text').trim(), chapter: f.get('chapter').trim(), percent: +f.get('percent') };
    if (choice) {
      const rows = $$('.option-edit', body).map((row) => ({ text: $('.option-text', row).value.trim(), right: $('[type="radio"]', row).checked })).filter((o) => o.text);
      if (rows.length < 2) return toast(t('Нужно хотя бы два варианта'), { ok: false });
      if (!rows.some((o) => o.right)) return toast(t('Отметьте правильный ответ'), { ok: false });
      Object.assign(data, { options: rows.map((o) => o.text), correct: rows.findIndex((o) => o.right) });
    }
    const saved = await (q ? api.editQuestion(q.id, data) : api.newQuestion(task.id, data));
    classForm.close();
    refreshClassroom();
    if (cs.id === saved.id) { cs.data = saved; renderClassSheet(); }
  });
  const sync = () => {
    $$('[data-kind]', body).forEach((b) => { b.classList.toggle('on', (b.dataset.kind === 'choice') === choice); b.setAttribute('aria-pressed', (b.dataset.kind === 'choice') === choice); });
    $('#optionBox').hidden = !choice;
    const n = $$('.option-edit', body).length;
    $('[data-more]', body).hidden = n >= 6;
    $$('[data-less]', body).forEach((b) => { b.hidden = n <= 2; });
  };
  body.onclick = (e) => {
    const kind = e.target.closest('[data-kind]')?.dataset.kind;
    if (kind) choice = kind === 'choice';
    if (e.target.closest('[data-more]')) { $('#optionList').insertAdjacentHTML('beforeend', option()); $('.option-edit:last-child .option-text', body).focus(); }
    if (e.target.closest('[data-less]')) e.target.closest('.option-edit').remove();
    sync();
  };
  body.oninput = (e) => { if (e.target.name === 'percent') e.target.nextElementSibling.textContent = at(+e.target.value); };
  sync();
  if (!q) $('[name="text"]', body).focus();
}

// Creating, joining and the parent's link
const openRules = () => openForm(t('Правила класса'), classRulesHTML(authConfig?.operator) + `<button class="btn primary big">${esc(t('Понятно'))}</button>`, () => classForm.close());

function openNewClass() {
  openForm(t('Новый класс'), `
    <ul class="class-perks"><li>${icon('bookmark')}${esc(t('Книги со сроками и напоминаниями'))}</li><li>${icon('chart')}${esc(t('Видно, кто сколько прочитал'))}</li><li>${icon('edit')}${esc(t('Короткие вопросы открываются по мере чтения'))}</li></ul>
    ${field('Название класса', `<input name="name" maxlength="40" required autocomplete="off" placeholder="${esc(t('Например, Литература 7 «Б»'))}">`)}
    <details><summary>${esc(t('Правила класса'))}</summary>${classRulesHTML(authConfig?.operator)}</details>
    <label class="agree"><input type="checkbox" name="ok" required><span>${esc(t('Я учитель. Данные учеников нужны мне только для уроков, и я не передаю их другим'))}</span></label>
    <button class="btn primary big">${esc(t('Создать класс'))}</button>`, async (f) => {
    const club = await request('/clubs', json('POST', { name: f.get('name').trim(), kind: 'class', rules: CLASS_RULES.version }));
    clubs.push(club);
    renderRoomTabs();
    classForm.close();
    openClassroom(club.id);
    toast(t('Класс создан'));
  });
}

function openJoinClass(club, code) {
  openForm(t('Вступить в класс «{name}»?', { name: club.name }), `
    <p class="class-lead">${esc(t('Учитель: {name}', { name: club.owner || t('Читатель') }))}</p>
    ${classRulesHTML(authConfig?.operator)}
    ${field('Имя и фамилия, как в журнале', `<input name="name" minlength="3" maxlength="80" required autocomplete="name" value="${esc(me.name || '')}">`)}
    <fieldset class="ages"><legend>${esc(t('Сколько вам лет?'))}</legend>
      <label class="option"><input type="radio" name="age" value="child" required><span>${esc(t('Меньше 18'))}<small>${esc(t('Понадобится согласие мамы, папы или опекуна'))}</small></span></label>
      <label class="option"><input type="radio" name="age" value="adult"><span>${esc(t('18 или больше'))}<small>${esc(t('Соглашаюсь с правилами сам(а)'))}</small></span></label></fieldset>
    <label class="agree"><input type="checkbox" name="ok" required><span>${esc(t('Я прочитал(а) правила класса'))}</span></label>
    <button class="btn primary big">${esc(t('Продолжить'))}</button>`, async (f) => {
    const data = await request('/clubs/join', json('POST', { code, consent: { name: f.get('name').trim(), child: f.get('age') === 'child', rules: CLASS_RULES.version } }));
    classForm.close();
    if (data.waiting) { loadTasks(); return openParentLink(data.code); }
    await loadClubs();
    loadTasks();
    openClassroom(data.id);
    toast(t('Вы в классе «{name}»', { name: club.name }));
  });
}

function openParentLink(code) {
  const link = `${location.origin}/consent.html#${code}`;
  const body = openForm(t('Согласие родителя'), `
    <p class="class-lead">${esc(t('Отправьте ссылку маме, папе или опекуну. Они прочитают правила и дадут согласие на своём телефоне, входить в Oqyrman не нужно. После этого класс откроется сам.'))}</p>
    <input id="parentLink" class="link-field" readonly value="${esc(link)}" aria-label="${esc(t('Ссылка для родителя'))}">
    <button class="btn primary big">${icon('share')}${esc(t('Отправить ссылку'))}</button>
    <button type="button" class="btn" data-copy>${icon('copy')}${esc(t('Скопировать'))}</button>
    <button type="button" class="btn plain danger-text" data-cancel>${esc(t('Отменить вступление'))}</button>`,
  () => offerLink(t('Согласие родителя'), t('Пожалуйста, прочитайте правила класса и дайте согласие'), link));
  body.onclick = async (e) => {
    if (e.target.closest('[data-copy]') && await copyText(link, $('#parentLink'))) toast(t('Ссылка скопирована'));
    const wait = e.target.closest('[data-cancel]') && cl.waiting.find((w) => w.code === code);
    if (!wait || !await ask(t('Отменить вступление?'), t('Ссылка для родителя перестанет работать.'), t('Отменить вступление'))) return;
    try { await api.removeMember(wait.id, me.id); classForm.close(); loadTasks(); } catch (err) { toast(err.message, { ok: false }); }
  };
}
