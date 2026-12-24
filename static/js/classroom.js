'use strict';

// A class: the teacher gives books with deadlines and sees who has read how much, pupils see their own tasks.
const cl = { id: null, data: null, seq: 0, tasks: [], waiting: [], questions: 0 };
Object.assign(api, {
  classData: (id) => request(`/clubs/${id}/class`),
  classPupil: (id, pupil) => request(`/clubs/${id}/pupils/${pupil}`),
  myTasks: () => request('/clubs/tasks'),
  myWaiting: () => request('/clubs/waiting'),
  newTask: (id, d) => request(`/clubs/${id}/tasks`, json('POST', d)),
  task: (id) => request('/clubs/tasks/' + id),
  editTask: (id, d) => request('/clubs/tasks/' + id, json('PUT', d)),
  deleteTask: (id) => request('/clubs/tasks/' + id, { method: 'DELETE' }),
  myTask: (id, d) => request(`/clubs/tasks/${id}/me`, json('PUT', d)),
  newQuestion: (task, d) => request(`/clubs/tasks/${task}/questions`, json('POST', d)),
  editQuestion: (id, d) => request('/clubs/questions/' + id, json('PUT', d)),
  deleteQuestion: (id) => request('/clubs/questions/' + id, { method: 'DELETE' }),
  answer: (id, d) => request(`/clubs/questions/${id}/answer`, json('PUT', d)),
  checkAnswer: (id, pupil, d) => request(`/clubs/questions/${id}/answers/${pupil}`, json('PUT', d)),
});

const isClass = (c) => c?.kind === 'class';
const teaches = (id) => clubs.some((c) => c.id === id && isClass(c) && c.role === 'owner');
const partText = (n) => `${Math.floor(n)}%`;
const isDone = (percent) => percent >= 99.5;
const dayOf = (due) => { const [y, m, d] = due.split('-').map(Number); return new Date(y, m - 1, d); };
const daysLeft = (due) => Math.round((dayOf(due) - new Date().setHours(0, 0, 0, 0)) / 86400000);
const isLate = (percent, due) => !isDone(percent) && Boolean(due) && daysLeft(due) < 0;
function dueText(due) {
  if (!due) return t('Без срока');
  const n = daysLeft(due);
  if (n === 0) return t('Срок сегодня');
  if (n === 1) return t('Срок завтра');
  return n < 0 ? t('Срок был {date}', { date: fmtDate(dayOf(due).toISOString()) }) : t('До {date}', { date: fmtDate(dayOf(due).toISOString()) });
}
const lastText = (iso) => {
  if (!iso) return t('ещё не читал(а)');
  const n = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / 86400000);
  return n <= 0 ? t('сегодня') : n === 1 ? t('вчера') : fmtDate(iso);
};
const bar = (percent, late = false) => `<i class="part${late ? ' late' : isDone(percent) ? ' done' : ''}"><i style="width:${Math.min(100, percent)}%"></i></i>`;
const openQuestions = (task) => task.questions.filter((q) => q.open && (!q.answer || (q.answer.correct === false && !q.options)));

async function loadTasks() {
  try { [cl.tasks, cl.waiting] = await Promise.all([api.myTasks(), api.myWaiting()]); } catch { return; }
  if (!me) return;
  renderTodayClass();
  renderTalk();
}

// The first screen: a pupil's tasks, a teacher's classes and what still waits for a parent.
function renderTodayClass() {
  const box = $('#todayClass'), teach = clubs.filter((c) => isClass(c) && c.role === 'owner');
  const tasks = cl.tasks.filter((x) => !isDone(x.percent) || openQuestions(x).length).slice(0, 6);
  box.hidden = !tasks.length && !teach.length && !cl.waiting.length;
  box.innerHTML = [
    ...cl.waiting.map((w) => `<button type="button" class="class-card" data-wait="${esc(w.code)}"><span class="tile amber">${icon('clock')}</span><span><b>${esc(w.name)}</b><small>${esc(t('Ждём согласия родителя. Отправить ссылку ещё раз'))}</small></span></button>`),
    ...tasks.map(taskCard),
    ...teach.map((c) => `<button type="button" class="class-card" data-class="${esc(c.id)}"><span class="tile violet">${icon('cap')}</span><span><b>${esc(c.name)}</b><small>${esc(t('Кабинет учителя'))} · ${esc(t('Учеников: {n}', { n: c.members - 1 }))}</small></span>${icon('chev')}</button>`),
  ].join('');
}
function taskCard(x) {
  const late = isLate(x.percent, x.due_on), n = openQuestions(x).length;
  return `<button type="button" class="class-card" data-task="${esc(x.id)}"><span class="tile ${isDone(x.percent) ? 'green' : late ? 'red' : 'teal'}">${icon(isDone(x.percent) ? 'check' : 'bookmark')}</span>
    <span><b>${esc(x.title)}</b><small${late ? ' class="late"' : ''}>${esc([dueText(x.due_on), view !== 'class' && x.club].filter(Boolean).join(' · '))}</small>${bar(x.percent, late)}</span>
    <span class="class-card-side"><b>${partText(x.percent)}</b>${n ? `<em>${esc(t('Вопросов: {n}', { n }))}</em>` : ''}</span></button>`;
}
function classClick(e) {
  const hit = (name) => e.target.closest(`[data-${name}]`)?.dataset[name];
  if (hit('wait')) { haptic(); return openParentLink(hit('wait')); }
  if (hit('task')) { haptic(); return openTask(hit('task')); }
  if (hit('class')) { haptic(); openClassroom(hit('class')); }
}
$('#todayClass').onclick = classClick;

$('#classRow').onclick = async () => {
  haptic();
  const mine = clubs.filter(isClass);
  if (!mine.length) return openNewClass();
  if (mine.length === 1) return openClassroom(mine[0].id);
  const pick = await choose(t('Классы'), [...mine.map((c) => ({ value: c.id, icon: 'cap', tone: 'violet', label: c.name, sub: t(c.role === 'owner' ? 'Вы учитель' : 'Вы ученик') })),
    { value: 'new', icon: 'plus', tone: 'green', label: t('Создать класс') }]);
  if (pick) (pick === 'new' ? openNewClass() : openClassroom(pick));
};

function openClassroom(id) {
  if (cl.id !== id) cl.data = null;
  cl.id = id;
  showView('class');
}
async function loadClassroom() {
  const id = cl.id, seq = ++cl.seq;
  renderClassroom();
  try {
    const data = await api.classData(id);
    if (seq !== cl.seq || cl.id !== id) return;
    cl.data = data;
    renderClassroom();
  } catch (err) {
    if (seq !== cl.seq || cl.id !== id) return;
    toast(err.message, { ok: false });
    if (err.status === 404) { cl.id = null; loadClubs(); showView('today'); }
  }
}

function renderClassroom() {
  const club = clubs.find((c) => c.id === cl.id), box = $('#classBody'), teacher = teaches(cl.id);
  if (view !== 'class' || !club) return;
  $('#classTitle').textContent = club.name;
  $('#classSub').textContent = t(teacher ? 'Кабинет учителя' : 'Вы ученик');
  $('#classAdd').hidden = !teacher;
  if (!cl.data) { box.innerHTML = '<div class="coread-wait"><i></i></div>'; return; }
  box.className = 'class-body' + (teacher ? ' teacher' : '');
  box.innerHTML = teacher ? teacherHTML(club, cl.data) : pupilHTML(cl.data);
}

function pupilHTML(d) {
  if (!d.tasks.length) return `<div class="class-empty"><span class="tile teal">${icon('bookmark')}</span><b>${esc(t('Заданий пока нет'))}</b><p>${esc(t('Когда учитель добавит книгу, она появится здесь и на экране «Сегодня»'))}</p></div>`;
  const now = d.tasks.filter((x) => !isDone(x.percent) || openQuestions(x).length), done = d.tasks.filter((x) => !now.includes(x));
  const part = (title, list) => (list.length ? `<section><h2>${esc(t(title))}</h2><div class="class-cards">${list.map(taskCard).join('')}</div></section>` : '');
  return part('Читаем сейчас', now) + part('Прочитано', done);
}

function teacherHTML(club, d) {
  const cells = d.pupils.flatMap((p) => d.tasks.map((x) => ({ ...p.tasks[x.id], due: x.due_on, pupil: p.id })));
  const late = new Set(cells.filter((c) => isLate(c.percent, c.due)).map((c) => c.pupil)).size;
  const active = d.pupils.filter((p) => p.last && Date.now() - new Date(p.last) < 7 * 86400000).length;
  const kpi = (n, label, ic, tone, to = '') => `<${to ? `button type="button" data-to="${to}"` : 'div'} class="class-kpi"><span class="tile ${tone}">${icon(ic)}</span><b>${n}</b><small>${esc(t(label))}</small></${to ? 'button' : 'div'}>`;
  return `<div class="class-kpis">${kpi(d.pupils.length, 'учеников', 'users', 'blue')}${kpi(active, 'читали за неделю', 'flame', 'amber')}${kpi(late, 'не успевают', 'clock', late ? 'red' : 'green')}${kpi(d.unchecked.length, 'ответов на проверку', 'edit', 'violet', d.unchecked.length ? 'classCheck' : '')}</div>
    <div class="class-main">
      <section><h2>${esc(t('Книги класса'))}</h2>${d.tasks.length ? `<div class="class-cards">${d.tasks.map((x) => teacherCard(x, d.pupils)).join('')}</div>`
    : `<div class="class-empty"><span class="tile teal">${icon('book-open')}</span><b>${esc(t('Дайте классу первую книгу'))}</b><p>${esc(t('Назначьте срок и добавьте вопросы. Ученики увидят задание сразу'))}</p><button type="button" class="btn primary" data-act="task">${icon('plus')}${esc(t('Добавить книгу'))}</button></div>`}</section>
      ${d.tasks.length ? `<section><h2>${esc(t('Кто сколько прочитал'))}</h2>${d.pupils.length ? pupilTable(d) : `<div class="class-empty small"><p>${esc(t('Учеников пока нет. Отправьте им ссылку-приглашение'))}</p></div>`}</section>` : ''}
    </div>
    <aside class="class-side">
      ${d.unchecked.length ? `<section id="classCheck"><h2>${esc(t('На проверке'))}</h2><ul class="checks">${d.unchecked.map((a) => checkItem(a, [a.title, a.chapter].filter(Boolean).join(' · '))).join('')}</ul></section>` : ''}
      <section class="class-invite"><h2>${esc(t('Пригласить учеников'))}</h2><p>${esc(t('Ученик открывает ссылку, пишет имя и, если ему нет 18 лет, отправляет родителю ссылку на согласие'))}</p>
        <input id="classLink" readonly value="${esc(inviteLink(club))}" aria-label="${esc(t('Ссылка-приглашение'))}">
        <div><button type="button" class="btn primary" data-act="copy">${icon('copy')}${esc(t('Скопировать'))}</button><button type="button" class="btn" data-act="share">${icon('share')}${esc(t('Поделиться'))}</button></div></section>
      ${d.waiting.length ? `<section><h2>${esc(t('Ждём согласия родителей'))}</h2><ul class="group">${d.waiting.map((w) => `<li class="cell"><span class="cell-label">${esc(w.name)}</span><span class="cell-value">${esc(fmtDate(w.at))}</span>
        <button type="button" class="icon-btn" data-drop="${esc(w.id)}" data-name="${esc(w.name)}" aria-label="${esc(t('Убрать'))}">${icon('close')}</button></li>`).join('')}</ul></section>` : ''}
      ${!d.pupils.length && d.tasks.length ? '' : `<section class="group">
        <button type="button" class="cell" data-act="report"><span class="tile green">${icon('download')}</span><span class="cell-label">${esc(t('Скачать таблицу'))}</span></button>
        <button type="button" class="cell" data-act="rules"><span class="tile blue">${icon('shield')}</span><span class="cell-label">${esc(t('Правила класса'))}</span></button></section>`}
    </aside>`;
}
function teacherCard(x, pupils) {
  const done = pupils.filter((p) => isDone(p.tasks[x.id].percent)).length;
  const mean = pupils.length ? pupils.reduce((a, p) => a + p.tasks[x.id].percent, 0) / pupils.length : 0;
  return `<button type="button" class="class-card" data-task="${esc(x.id)}"><span class="tile teal">${icon('book-open')}</span>
    <span><b>${esc(x.title)}</b><small>${esc([dueText(x.due_on), t('Вопросов: {n}', { n: x.questions })].join(' · '))}</small>${bar(mean)}<small>${esc(t('Дочитали: {a} из {b}', { a: done, b: pupils.length }))} · ${esc(t('в среднем {n}%', { n: Math.floor(mean) }))}</small></span>${icon('chev')}</button>`;
}
function pupilTable(d) {
  return `<div class="class-table"><table><thead><tr><th>${esc(t('Ученик'))}</th>${d.tasks.map((x) => `<th><button type="button" data-task="${esc(x.id)}" title="${esc(x.title)}"><span>${esc(x.title)}</span><small>${esc(dueText(x.due_on))}</small></button></th>`).join('')}<th class="num">${esc(t('Минут за неделю'))}</th><th>${esc(t('Был(а)'))}</th></tr></thead>
    <tbody>${d.pupils.map((p) => `<tr><th><button type="button" data-pupil="${esc(p.id)}">${face(p)}<span>${esc(p.name)}</span></button></th>${d.tasks.map((x) => progressCell(p.tasks[x.id], x)).join('')}<td class="num">${p.minutes}</td><td class="when">${esc(lastText(p.last))}</td></tr>`).join('')}</tbody></table></div>
    <p class="group-foot">${esc(t('Знак ≈ — ученик отмечает прочитанное сам: книга бумажная или открыта не в Oqyrman'))}</p>`;
}
function progressCell(c, task) {
  const late = isLate(c.percent, task.due_on);
  const own = !c.counted && c.percent > 0 && !isDone(c.percent);
  return `<td class="progress${late ? ' late' : ''}"><span>${late ? icon('clock') : isDone(c.percent) ? icon('check') : ''}<b>${own ? '≈' : ''}${partText(c.percent)}</b>${task.questions ? `<small title="${esc(t('Ответов: {a} из {b}, верных: {n}', { a: c.answered, b: task.questions, n: c.right }))}">${c.answered}/${task.questions}${c.unchecked ? ' •' : ''}</small>` : ''}</span>${bar(c.percent, late)}</td>`;
}
// A written answer with two decisions, used on the class page and in the task.
const checkItem = (a, place, question = a.question) => `<li class="check">${face(a)}<div><small><b>${esc(a.name)}</b>${place ? ` · ${esc(place)}` : ''}</small>${question ? `<q>${esc(question)}</q>` : ''}<p>${esc(a.text)}</p>
  <span class="check-acts"><button type="button" class="btn soft" data-ok="${esc(a.question_id)}" data-who="${esc(a.user_id)}">${icon('check')}${esc(t('Принять'))}</button><button type="button" class="btn plain" data-back="${esc(a.question_id)}" data-who="${esc(a.user_id)}">${esc(t('Вернуть'))}</button></span></div></li>`;
async function checkClick(e) {
  const b = e.target.closest('[data-ok], [data-back]');
  if (!b) return false;
  const ok = 'ok' in b.dataset;
  const comment = ok ? '' : await promptText(t('Что доработать?'), '', t('Вернуть'), { placeholder: t('Например, приведи пример из главы'), max: 200 });
  if (!ok && !comment) return true;
  try {
    await api.checkAnswer(ok ? b.dataset.ok : b.dataset.back, b.dataset.who, { correct: ok, comment });
    toast(t(ok ? 'Ответ принят' : 'Ответ возвращён ученику'));
    refreshClassroom();
    refreshClassSheet();
  } catch (err) { toast(err.message, { ok: false }); }
  return true;
}
const refreshClassroom = () => { if (view === 'class' && cl.id) loadClassroom(); };

$('#classBody').onclick = async (e) => {
  if (await checkClick(e)) return;
  const act = e.target.closest('[data-act]')?.dataset.act, club = clubs.find((c) => c.id === cl.id);
  const pupil = e.target.closest('[data-pupil]')?.dataset.pupil, to = e.target.closest('[data-to]')?.dataset.to, drop = e.target.closest('[data-drop]');
  if (pupil) return openPupil(pupil);
  if (to) return $('#' + to)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  if (drop) return removePupil(drop.dataset.drop, drop.dataset.name);
  if (act === 'task') return openTaskForm();
  if (act === 'copy' && await copyText(inviteLink(club), $('#classLink'))) return toast(t('Ссылка скопирована'));
  if (act === 'share') return offerLink(club.name, t('Вступайте в класс «{name}» в Oqyrman', { name: club.name }), inviteLink(club));
  if (act === 'report') { location.href = `/clubs/${cl.id}/report?lang=${LANG}&tz=${new Date().getTimezoneOffset()}`; return; }
  if (act === 'rules') return openRules();
  classClick(e);
};
$('#classBack').onclick = () => { haptic(); showView('today'); };
$('#classAdd').onclick = () => { haptic(); openTaskForm(); };
$('#classHall').onclick = () => { haptic(); const id = cl.id; showView('hall'); enterSpace(id); };
$('#classMore').onclick = () => { if (cl.id) openClub(cl.id); };

function leaveClassroom(club) {
  if (!isClass(club)) return;
  loadTasks();
  if (cl.id === club.id) cl.id = null;
  if (view === 'class' && !cl.id) showView('today');
}
async function removePupil(id, name) {
  if (!await ask(t('Убрать из класса?'), t('{name}: прогресс и ответы в этом классе удалятся. Вернуться можно по ссылке-приглашению.', { name }), t('Убрать'))) return false;
  try {
    await api.removeMember(cl.id, id);
    loadClubs();
    refreshClassroom();
    return true;
  } catch (err) { toast(err.message, { ok: false }); return false; }
}

// Something changed on the other side: a new book, a checked answer, a parent's consent.
async function onClassEvent(m) {
  await loadClubs();
  loadTasks();
  refreshClassroom();
  if (m.joined === me?.id) return toast(t('Родитель дал согласие. Вы в классе!'), { label: t('Открыть'), action: () => openClassroom(m.club) });
  if (cs.kind === 'task' && !$('#classSheetBody').contains(document.activeElement)) refreshClassSheet();
}
// In the reader: questions about the part that has been read.
function readerTask() {
  const book = pr.book, task = book && cl.tasks.find((x) => x.book_id === book.id);
  if (!task) return null;
  const at = book.pages ? (100 * book.page) / book.pages : 0;
  return { id: task.id, n: task.questions.filter((q) => !q.answer && at >= q.percent).length };
}
