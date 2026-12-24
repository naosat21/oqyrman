'use strict';

// A page for a parent without an account: the rules, the consent and taking it back. The link is the key.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const box = document.getElementById('consentBody'), langButton = document.getElementById('consentLang');
const code = location.hash.slice(1);
let data = null, error = '', withdrawn = false;

async function call(method = 'GET', body) {
  let r;
  try {
    r = await fetch('/consent/' + code, { method, credentials: 'same-origin', ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
  } catch { throw new Error(t('Нет подключения к интернету')); }
  const out = r.status === 204 ? null : await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(typeof out.detail === 'string' ? translateServer(out.detail) : t('Ошибка сервера'));
  return out;
}

function render() {
  langButton.textContent = LANG === 'kk' ? 'Русский' : 'Қазақша';
  if (withdrawn) { box.innerHTML = `<h1>${esc(t('Согласие отозвано'))}</h1><p>${esc(t('Ребёнок больше не состоит в классе, его прогресс и ответы удалены.'))}</p>`; return; }
  if (!data) { box.innerHTML = error ? `<p class="error">${esc(translateServer(error))}</p>` : '<div class="coread-wait"><i></i></div>'; return; }
  if (data.given_at) {
    const day = new Date(data.given_at).toLocaleDateString('ru-RU');
    box.innerHTML = `<h1>${esc(t('Согласие дано'))}</h1>
      <p>${esc(t('{pupil} — в классе «{class}». Согласие дал(а) {parent}, {date}.', { ...data, date: day }))}</p>
      <p class="class-lead">${esc(t('Сохраните эту ссылку: по ней можно в любой момент отозвать согласие.'))}</p>
      ${classRulesHTML(data.operator)}<p class="error" id="consentError"></p>
      <button type="button" class="btn danger" id="withdraw">${esc(t('Отозвать согласие'))}</button>`;
    return;
  }
  box.innerHTML = `<h1>${esc(t('Согласие на участие ребёнка в классе'))}</h1>
    <p>${esc(t('{pupil} хочет вступить в класс «{class}». Учитель: {teacher}. Oqyrman — сайт для чтения книг.', data))}</p>
    ${classRulesHTML(data.operator)}
    <form><label class="form-line"><span>${esc(t('Ваше имя и фамилия'))}</span><input name="parent" minlength="3" maxlength="80" required autocomplete="name"></label>
      <label class="agree"><input type="checkbox" required><span>${esc(t('Я родитель или законный представитель ребёнка'))}</span></label>
      <label class="agree"><input type="checkbox" required><span>${esc(t('Я прочитал(а) правила и согласен(на) на обработку данных ребёнка на этих условиях'))}</span></label>
      <p class="error" id="consentError"></p><button class="btn primary big">${esc(t('Дать согласие'))}</button></form>
    <p class="class-lead">${esc(t('Если вы не согласны, просто закройте страницу: ребёнок в класс не попадёт.'))}</p>`;
}
async function act(button, job) {
  button.disabled = true;
  document.getElementById('consentError').textContent = '';
  try { await job(); render(); scrollTo(0, 0); } catch (err) {
    button.disabled = false;
    document.getElementById('consentError').textContent = err.message;
  }
}
box.onsubmit = (e) => {
  e.preventDefault();
  const parent = e.target.elements.parent.value.trim();
  act(e.target.querySelector('.btn'), async () => { data = await call('POST', { parent, rules: CLASS_RULES.version }); });
};
box.onclick = (e) => {
  if (e.target.id === 'withdraw' && confirm(t('Отозвать согласие? Прогресс и ответы ребёнка в этом классе удалятся.'))) act(e.target, async () => { await call('DELETE'); withdrawn = true; });
};
langButton.onclick = () => setLang(LANG === 'kk' ? 'ru' : 'kk');
addEventListener('langchange', render);
render();
if (!/^[A-Za-z0-9_-]{32}$/.test(code)) { error = 'Ссылка не действует: согласие отозвано или класс закрыт'; render(); }
else call().then((d) => { data = d; }, (err) => { error = err.message; }).then(render);
