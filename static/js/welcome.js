'use strict';

// A short introduction for new people: who you are, the day goal, the first book, what else is here.
const wl = { step: 0, goal: 20 };
const welcomeSheet = makeSheet('#welcomeSheet', () => {
  keepName();
  if (me && !me.welcomed) { me.welcomed = true; api.updateMe({ welcomed: true }).catch(() => {}); }
  renderTodayView();
});
const WELCOME = [
  { title: 'Добро пожаловать в Oqyrman', text: 'Как вас называть и каким персонажем вы будете в зале?', body: () => `
      <label class="form-line"><span>${esc(t('Имя'))}</span><input id="welcomeName" maxlength="40" autocomplete="nickname" value="${esc(me.name || '')}" placeholder="${esc(t('Ваше имя'))}"></label>
      <div class="char-picker" id="welcomeChars">${Object.entries(CHARACTER_NAMES).map(([k, name]) => `<button type="button" data-char="${k}" class="${charOf(me.character) === k ? 'on' : ''}" aria-pressed="${charOf(me.character) === k}"><i class="av" data-char="${k}">${portrait(k)}</i><b>${esc(name)}</b><small>${esc(t(CHARACTER_KINDS[k]))}</small></button>`).join('')}</div>` },
  { title: 'Сколько минут в день?', text: 'Небольшая цель помогает читать каждый день. Её можно поменять.', body: () => `
      <div class="welcome-goals">${GOALS.map((n) => `<button type="button" data-goal="${n}" class="${n === wl.goal ? 'on' : ''}" aria-pressed="${n === wl.goal}"><b>${n}</b><small>${esc(t('мин'))}</small></button>`).join('')}</div>` },
  { title: 'Ваша первая книга', text: 'Файл видите только вы. Бумажную книгу можно сфотографировать.', body: () => `
      <div class="group"><button type="button" class="cell" data-first="file"><span class="tile red">${icon('file')}</span><span class="cell-label"><b>${esc(t('Загрузить файл'))}</b><small>${esc(t('PDF, EPUB или FB2 · до {n} МБ', { n: pdfLimit() }))}</small></span>${icon('chev')}</button>
        <button type="button" class="cell" data-first="photo"><span class="tile amber">${icon('camera')}</span><span class="cell-label"><b>${esc(t('Сфотографировать'))}</b><small>${esc(t('Корешок и обложка бумажной книги'))}</small></span>${icon('chev')}</button></div>
      ${books.length ? `<p class="welcome-done">${icon('check')}${esc(t('Книг на полке: {n}', { n: books.length }))}</p>` : ''}` },
  { title: 'Что ещё здесь есть', text: '', body: () => `<ul class="features">${[
    ['hall', 'violet', 'Читальный зал', 'Займите место, и время чтения пойдёт в зачёт'], ['home', 'teal', 'Своя комната', 'Мебель и декор за прочитанное, можно звать гостей'],
    ['users', 'green', 'Клубы', 'Читайте одну книгу с друзьями и обсуждайте без спойлеров'], ['quote', 'rose', 'Цитаты', 'Выделите текст в книге, и он сохранится. Из цитаты получится картинка'],
  ].map(([ic, tone, name, text]) => `<li><span class="tile ${tone}">${icon(ic)}</span><div><b>${esc(t(name))}</b><small>${esc(t(text))}</small></div></li>`).join('')}</ul>` },
];
function openWelcome() {
  Object.assign(wl, { step: 0, goal: me.daily_goal || 20 });
  welcomeSheet.open();
  renderWelcome();
}
function renderWelcome() {
  const step = WELCOME[wl.step];
  $('#welcomeTitle').textContent = t(step.title);
  $('#welcomeText').textContent = step.text ? t(step.text) : '';
  $('#welcomeText').hidden = !step.text;
  $('#welcomeBody').innerHTML = step.body();
  $('#welcomeDots').innerHTML = WELCOME.map((_, i) => `<i class="${i === wl.step ? 'on' : ''}"></i>`).join('');
  $('#welcomeBackBtn').hidden = !wl.step;
  $('#welcomeNext').textContent = t(wl.step === WELCOME.length - 1 ? 'Начать читать' : wl.step === 2 && !books.length ? 'Позже' : 'Дальше');
}
function keepName() {
  const name = $('#welcomeName')?.value.trim();
  if (me && name !== undefined && name !== (me.name || '')) saveProfile({ name });
}
$('#welcomeNext').onclick = () => {
  haptic();
  keepName();
  if (wl.step === 1 && wl.goal !== me.daily_goal) api.updateMe({ daily_goal: wl.goal }).then((user) => { me = { ...user, welcomed: me.welcomed }; loadHallStats(); }).catch((err) => toast(err.message, { ok: false }));
  if (wl.step === WELCOME.length - 1) return welcomeSheet.close();
  wl.step++;
  renderWelcome();
};
$('#welcomeBackBtn').onclick = () => { wl.step--; renderWelcome(); };
$('#welcomeBody').onclick = async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  haptic();
  if (b.dataset.goal) { wl.goal = +b.dataset.goal; return renderWelcome(); }
  if (b.dataset.char) {
    keepName();
    for (const x of $$('#welcomeChars button')) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); }
    return saveProfile({ character: b.dataset.char });
  }
  if (b.dataset.first === 'photo') { welcomeSheet.close(); return startAdd(null); }
  if (b.dataset.first === 'file') pickPdf({});
};
$('#welcomeRow').onclick = () => { haptic(); openWelcome(); };
