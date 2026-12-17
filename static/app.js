'use strict';

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const MAX_SOURCE = 1600;
const KIND = { spine: 'Корешок', cover: 'Обложка', back: 'Задняя обложка' };
const KIND_ACC = { spine: 'корешок', cover: 'обложку', back: 'заднюю обложку' };
const icon = (name) => `<svg class="ic"><use href="#i-${name}"/></svg>`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const show = (el) => { el.hidden = false; };
const hide = (el) => { el.hidden = true; };
const haptic = () => navigator.vibrate?.(8);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

let me = null;
const idle = { limit: 30 * 60000, lastInput: Date.now(), lastPing: Date.now(), timer: 0 };
const IDLE_PING = 5 * 60000;
let books = [];
let shelves = [];
let arranging = false;
let view = 'shelf';

class ApiError extends Error {
  constructor(message, status = 0, extra = {}) {
    super(message);
    this.status = status;
    this.errors = extra.errors || [];
    this.retryAfter = extra.retryAfter || 0;
  }
}

async function request(url, opts = {}) {
  let r;
  try {
    r = await fetch(url, { credentials: 'same-origin', ...opts });
    if (r.ok) idle.lastPing = Date.now();
  } catch {
    throw new ApiError(t(navigator.onLine === false ? 'Нет подключения к интернету' : 'Сервер недоступен. Попробуйте ещё раз'));
  }
  if (r.status === 401 && !url.startsWith('/auth/')) {
    showAuth();
    throw new ApiError(t('Нужно войти'), 401);
  }
  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    const retryAfter = Math.max(0, parseInt(r.headers.get('Retry-After'), 10) || 0);
    let message = typeof body.detail === 'string' ? translateServer(body.detail) : t('Ошибка сервера');
    if (r.status === 429 && retryAfter) message = t('Слишком много попыток. Попробуйте через {n} мин', { n: Math.ceil(retryAfter / 60) });
    if (r.status >= 500 && r.status !== 503) message = t('Ошибка сервера');
    throw new ApiError(message, r.status, { errors: Array.isArray(body.errors) ? body.errors : [], retryAfter });
  }
  return r.status === 204 ? null : r.json();
}
const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
function imageForm(blob, kind) {
  const fd = new FormData();
  if (kind) fd.append('type', kind);
  fd.append('image', blob, 'image.' + blob.type.split('/')[1]);
  return fd;
}
const api = {
  config: () => request('/auth/config'),
  me: () => request('/auth/me'),
  login: (d) => request('/auth/login', json('POST', d)),
  register: (d) => request('/auth/register', json('POST', d)),
  google: (credential) => request('/auth/google', json('POST', { credential })),
  logout: () => request('/auth/logout', { method: 'POST' }),
  list: () => request('/books'),
  create: (kind, blob, shelfId) => {
    const fd = imageForm(blob, kind);
    if (shelfId) fd.append('shelf_id', shelfId);
    return request('/books', { method: 'POST', body: fd });
  },
  putImage: (id, kind, blob) => request(`/books/${id}/images/${kind}`, { method: 'PUT', body: imageForm(blob) }),
  patch: (id, d) => request('/books/' + id, json('PATCH', d)),
  shelves: () => request('/shelves'),
  addShelf: (name) => request('/shelves', json('POST', { name })),
  renameShelf: (id, name) => request('/shelves/' + id, json('PATCH', { name })),
  deleteShelf: (id) => request('/shelves/' + id, { method: 'DELETE' }),
  layout: (d) => request('/shelves/layout', json('PUT', d)),
  remove: (id) => request('/books/' + id, { method: 'DELETE' }),
  notes: (id) => request(`/books/${id}/notes`),
  allNotes: () => request('/notes'),
  addNote: (id, d) => request(`/books/${id}/notes`, json('POST', d)),
  patchNote: (id, d) => request('/notes/' + id, json('PATCH', d)),
  deleteNote: (id) => request('/notes/' + id, { method: 'DELETE' }),
  updateMe: (d) => request('/auth/me', json('PATCH', d)),
  hallStats: () => request('/hall/stats?tz=' + new Date().getTimezoneOffset()),
  changePassword: (d) => request('/auth/password', json('POST', d)),
  forgotPassword: (d) => request('/auth/password/forgot', json('POST', d)),
  resetPassword: (d) => request('/auth/password/reset', json('POST', d)),
  sessions: () => request('/auth/sessions'),
  revokeSessions: () => request('/auth/sessions/revoke', { method: 'POST' }),
};

function upsertBook(data) {
  const b = books.find((x) => x.id === data.id);
  if (b) return Object.assign(b, data);
  books.push(data);
  return data;
}

const THEME_LABELS = { light: 'Светлая', dark: 'Тёмная', auto: 'Как в системе' };
const THEME_ICONS = { light: 'sun', dark: 'moon', auto: 'magic' };

function applyTheme(pref) {
  localStorage.setItem('theme', pref);
  const mode = pref === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : pref;
  document.documentElement.dataset.theme = mode;
  $('meta[name="theme-color"]').content = mode === 'light' ? '#f5f3ee' : '#111318';
  $('#themeValue').textContent = t(THEME_LABELS[pref] || THEME_LABELS.auto);
  $$('.theme-toggle').forEach((b) => {
    b.querySelector('use').setAttribute('href', mode === 'light' ? '#i-moon' : '#i-sun');
    b.setAttribute('aria-label', t(mode === 'light' ? 'Тёмная тема' : 'Светлая тема'));
  });
}
$$('.theme-toggle').forEach((b) => {
  b.onclick = () => {
    const root = document.documentElement;
    root.classList.add('theme-anim');
    applyTheme(root.dataset.theme === 'light' ? 'dark' : 'light');
    setTimeout(() => root.classList.remove('theme-anim'), 450);
  };
});
matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
  if ((localStorage.getItem('theme') || 'auto') === 'auto') applyTheme('auto');
});
$('#themeRow').onclick = async () => {
  const pref = localStorage.getItem('theme') || 'auto';
  const mode = await choose(t('Тема'), Object.entries(THEME_LABELS).map(([value, label]) => ({ value, label: t(label), icon: THEME_ICONS[value], tone: 'indigo', on: value === pref })));
  if (mode) applyTheme(mode);
};

function renderLangSeg() {
  $('#langValue').textContent = LANGS[LANG];
  $$('#authLang button').forEach((b) => {
    b.classList.toggle('on', b.dataset.lang === LANG);
    b.setAttribute('aria-pressed', String(b.dataset.lang === LANG));
  });
  $$('.lang-code').forEach((el) => { el.textContent = LANG === 'kk' ? 'ҚАЗ' : 'РУС'; });
  $$('.lang-btn').forEach((b) => b.setAttribute('aria-label', t('Сменить язык') + ': ' + LANGS[LANG]));
}
$('#authLang').onclick = (e) => {
  const b = e.target.closest('button[data-lang]');
  if (b) setLang(b.dataset.lang);
};
async function pickLang() {
  const lang = await choose(t('Язык'), Object.entries(LANGS).map(([value, label]) => ({ value, label, icon: 'globe', tone: 'sky', on: value === LANG })));
  if (lang) setLang(lang);
}
$$('.lang-btn, #langRow').forEach((b) => { b.onclick = pickLang; });
window.addEventListener('langchange', () => {
  renderLangSeg();
  applyTheme(localStorage.getItem('theme') || 'auto');
  renderAuthMode();
  if (!me) return;
  renderAll();
  if (view === 'profile') renderProfile();
  if (vw.book) {
    $('#viewerMeta').textContent = t('Добавлена {date}', { date: fmtDate(vw.book.created_at, true) });
    renderActions();
    renderNotes();
  }
  if (view === 'notes') renderAllNotes();
  renderHall();
  renderRoom();
  renderToday();
  renderWalkUI();
  if (readerOpen) renderReader();
  if (!$('#stickerTray').hidden) renderStickers();
});
renderLangSeg();

let authMode = 'login', authConfig = null;

async function showAuth() {
  me = null;
  clearInterval(idle.timer);
  hallDisconnect();
  closeOverlays();
  closeFlow();
  hide($('#app'));
  show($('#auth'));
  setAuthStep(localStorage.getItem('welcomed') ? 'form' : 'welcome');
  if (!authConfig) authConfig = await api.config().catch(() => ({ password_login: true }));
  $('#passwordBox').hidden = !authConfig.password_login;
  renderAuthMode();
  if (authConfig.google_client_id) setupGoogle(authConfig.google_client_id);
}

function authError(msg) {
  $('#authError').textContent = msg;
  $('#authError').hidden = !msg;
}

const authForm = $('#authForm');
const pwInput = $('#authPassword');
const confirmInput = $('#authConfirm');
const EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;
const COMMON_PW = new Set([
  '12345678', '123456789', '1234567890', '12345678910', '123123123', '11111111', '00000000', '87654321',
  'password', 'password1', 'password123', 'passw0rd', 'qwertyui', 'qwerty123', 'qwertyuiop', '1q2w3e4r',
  '1q2w3e4r5t', 'asdfghjk', 'zxcvbnm1', 'iloveyou', 'sunshine', 'princess', 'football', 'baseball',
  'abc12345', 'aa123456', 'admin123', 'welcome1', 'letmein1', '11223344', '12341234', 'qazwsxedc',
  'йцукенгш', 'пароль123', 'qwerty12', '123qweasd', 'q1w2e3r4', '1qaz2wsx', 'superman', 'starwars',
  'qwerty', 'pass', 'admin', 'welcome', 'letmein', 'monkey', 'dragon', 'master', 'shadow', 'michael',
  'пароль', 'привет', 'любовь', 'солнышко', 'qazwsx', 'zaq12wsx', 'trustno1', 'freedom', 'whatever',
]);
const PW_SEQ = ['01234567890', 'abcdefghijklmnopqrstuvwxyz', 'qwertyuiopasdfghjklzxcvbnm', 'qazwsxedcrfvtgbyhnujmikolp', 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя', 'йцукенгшщзхъфывапролджэячсмитьбю']
  .flatMap((q) => [q, [...q].reverse().join('')]);

function weakPart(s) {
  if (COMMON_PW.has(s) || new Set(s).size < 4 || PW_SEQ.some((q) => q.includes(s))) return true;
  for (let k = 1; k <= s.length / 2; k++) if (s.length % k === 0 && s.slice(0, k).repeat(s.length / k) === s) return true;
  return false;
}

function trivialPw(p) {
  const low = p.toLowerCase();
  const core = low.replace(/[^\p{L}]+$/u, '');
  return weakPart(low) || (core.length >= 4 && weakPart(core) && low.length - core.length <= 6);
}

function hasIdentity(p, email, name) {
  const low = p.toLowerCase();
  return [email.split('@')[0], ...name.toLowerCase().split(/\s+/)].some((part) => part.length >= 4 && low.includes(part));
}

function fieldError(name, msg) {
  const el = $('#' + name + 'Err'), input = authForm.elements[name];
  el.textContent = msg || '';
  el.hidden = !msg;
  if (msg) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
}

function clearAuthErrors() {
  for (const n of ['name', 'email', 'password', 'confirm']) fieldError(n, '');
  authError('');
}

function pwScore(p) {
  if (!p) return 0;
  const kinds = [/\p{Ll}/u, /\p{Lu}/u, /\d/, /[^\p{L}\d]/u].filter((r) => r.test(p)).length;
  let s = (p.length >= 8) + (p.length >= 12) + (kinds >= 2) + (kinds >= 3 || p.length >= 16);
  if (trivialPw(p)) s = Math.min(s, 1);
  return Math.max(1, s);
}

const PW_LEVELS = [null, ['Слабый пароль', 'var(--danger)'], ['Средний пароль', '#e0a23a'], ['Хороший пароль', 'var(--ok)'], ['Надёжный пароль', 'var(--ok)']];

function paintMeter(meter, p) {
  meter.hidden = !p;
  if (!p) return;
  const s = pwScore(p);
  meter.style.setProperty('--w', s * 25 + '%');
  meter.style.setProperty('--c', PW_LEVELS[s][1]);
  $('span', meter).textContent = t(PW_LEVELS[s][0]);
}

function renderPwMeter() {
  const reg = authMode === 'register', p = pwInput.value, c = confirmInput.value;
  paintMeter($('#pwMeter'), reg ? p : '');
  const rules = $('#pwRules');
  rules.hidden = !reg || (!p && !c);
  const email = authForm.elements.email.value.trim().toLowerCase();
  const name = authForm.elements.name.value.trim();
  const state = {
    length: p.length >= 8,
    simple: p.length >= 8 && !trivialPw(p),
    identity: !!p && !hasIdentity(p, email, name),
    match: !!c && c === p,
  };
  for (const li of $$('li', rules)) li.classList.toggle('ok', state[li.dataset.rule]);
  $('#confirmMark').hidden = !state.match;
}

function setPwVisible(on) {
  const start = pwInput.selectionStart, end = pwInput.selectionEnd;
  pwInput.type = confirmInput.type = on ? 'text' : 'password';
  const btn = $('#pwToggle');
  btn.setAttribute('aria-pressed', String(on));
  btn.setAttribute('aria-label', t(on ? 'Скрыть пароль' : 'Показать пароль'));
  btn.title = btn.getAttribute('aria-label');
  $('use', btn).setAttribute('href', on ? '#i-eye-off' : '#i-eye');
  if (document.activeElement === pwInput && start !== null) pwInput.setSelectionRange(start, end);
}

const AUTH_TEXT = {
  login: ['С возвращением', 'Войдите, чтобы открыть свои полки'],
  register: ['Новый аккаунт', 'Пара секунд — и полки готовы'],
};

function setAuthStep(step) {
  const form = step === 'form';
  $('#authWelcome').hidden = form;
  $('#authFormStep').hidden = !form;
  $('#authBack').hidden = !form;
  $('#auth').dataset.step = step;
}

$$('[data-auth]').forEach((b) => {
  b.onclick = () => {
    authMode = b.dataset.auth;
    localStorage.setItem('welcomed', '1');
    clearAuthErrors();
    renderAuthMode();
    setAuthStep('form');
    if (authConfig?.password_login !== false) (authMode === 'register' ? authForm.elements.name : authForm.elements.email).focus();
  };
});
$('#authBack').onclick = () => { clearAuthErrors(); setAuthStep('welcome'); };

function renderAuthMode() {
  const reg = authMode === 'register';
  const [title, lead] = authConfig && !authConfig.password_login ? ['С возвращением', 'Войдите через Google'] : AUTH_TEXT[authMode];
  $('#authTitle').textContent = t(title);
  $('#authLead').textContent = t(lead);
  $$('#authSeg button').forEach((x) => {
    x.classList.toggle('on', x.dataset.mode === authMode);
    x.setAttribute('aria-pressed', String(x.dataset.mode === authMode));
  });
  $('#nameField').hidden = !reg;
  $('#confirmField').hidden = !reg;
  $('#pwSafe').hidden = !reg;
  $('#pwHint').hidden = !reg;
  $('#authSubmitText').textContent = t(reg ? 'Создать аккаунт' : 'Войти');
  $('#forgotBtn').hidden = reg || !authConfig?.password_reset;
  pwInput.autocomplete = reg ? 'new-password' : 'current-password';
  pwInput.enterKeyHint = reg ? 'next' : 'go';
  setPwVisible(pwInput.type === 'text');
  renderPwMeter();
}

function setAuthBusy(busy) {
  const btn = $('#authSubmit');
  btn.disabled = busy;
  btn.setAttribute('aria-busy', String(busy));
  btn.classList.toggle('loading', busy);
}

function validateAuth(d) {
  const errs = {};
  if (!d.email) errs.email = t('Введите email');
  else if (d.email.length > 254 || !EMAIL_RE.test(d.email)) errs.email = t('Неверный формат email');
  if (!d.password) errs.password = t('Введите пароль');
  else if (authMode === 'register' && d.password.length < 8) errs.password = t('Пароль должен быть не короче 8 символов');
  else if (authMode === 'register' && trivialPw(d.password)) errs.password = t('Пароль слишком простой, придумайте другой');
  else if (authMode === 'register' && hasIdentity(d.password, d.email, d.name)) errs.password = t('Пароль не должен содержать email или имя');
  if (authMode === 'register') {
    if (!d.confirm) errs.confirm = t('Повторите пароль');
    else if (d.confirm !== d.password) errs.confirm = t('Пароли не совпадают');
    if (d.name.length > 40) errs.name = t('Имя: слишком длинное значение');
  }
  return errs;
}

function showServerAuthError(err) {
  const fields = err.errors.filter((e) => ['name', 'email', 'password'].includes(e.field));
  if (err.status === 422 && fields.length) {
    for (const e of fields) {
      const m = translateServer(e.message);
      fieldError(e.field, m[0].toUpperCase() + m.slice(1));
    }
    authForm.elements[fields[0].field].focus();
  } else if (err.status === 409) {
    fieldError('email', err.message);
    authForm.elements.email.focus();
  } else if (err.status === 401) {
    authError(err.message);
    pwInput.value = '';
    renderPwMeter();
    pwInput.focus();
  } else {
    authError(err.message || t('Ошибка'));
  }
}

$('#pwToggle').onclick = () => {
  setPwVisible(pwInput.type === 'password');
  pwInput.focus();
};
pwInput.addEventListener('input', () => { renderPwMeter(); fieldError('password', ''); if (confirmInput.value) fieldError('confirm', ''); });
confirmInput.addEventListener('input', () => { renderPwMeter(); fieldError('confirm', ''); });
pwInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && authMode === 'register' && !confirmInput.value) {
    e.preventDefault();
    confirmInput.focus();
  }
});
for (const type of ['keydown', 'keyup']) {
  pwInput.addEventListener(type, (e) => { if (e.getModifierState) $('#capsHint').hidden = !e.getModifierState('CapsLock'); });
}
pwInput.addEventListener('blur', () => { $('#capsHint').hidden = true; });
for (const n of ['name', 'email']) authForm.elements[n].addEventListener('input', () => { fieldError(n, ''); renderPwMeter(); });

function setupGoogle(clientId) {
  show($('#googleBox'));
  const init = () => {
    google.accounts.id.initialize({
      client_id: clientId,
      callback: async ({ credential }) => {
        try { me = await api.google(credential); enterApp(); } catch (err) { authError(err.message); }
      },
    });
    google.accounts.id.renderButton($('#googleBox'), {
      theme: document.documentElement.dataset.theme === 'dark' ? 'filled_black' : 'outline',
      size: 'large', shape: 'pill', text: 'signin_with', locale: LANG === 'kk' ? 'kk' : 'ru', width: 300,
    });
  };
  if (window.google?.accounts) return init();
  const s = document.createElement('script');
  s.src = 'https://accounts.google.com/gsi/client';
  s.async = true;
  s.onload = init;
  s.onerror = () => authError(t('Не удалось загрузить вход через Google'));
  document.head.appendChild(s);
}

$('#authSeg').onclick = (e) => {
  const b = e.target.closest('button[data-mode]');
  if (!b || b.dataset.mode === authMode) return;
  authMode = b.dataset.mode;
  clearAuthErrors();
  renderAuthMode();
  (authMode === 'register' ? authForm.elements.name : authForm.elements.email).focus();
};

authForm.onsubmit = async (e) => {
  e.preventDefault();
  if ($('#authSubmit').disabled) return;
  clearAuthErrors();
  const d = {
    name: authForm.elements.name.value.replace(/\s+/g, ' ').trim(),
    email: authForm.elements.email.value.trim().toLowerCase(),
    password: pwInput.value,
    confirm: confirmInput.value,
  };
  authForm.elements.email.value = d.email;
  const errs = validateAuth(d);
  const bad = Object.keys(errs);
  if (bad.length) {
    for (const k of bad) fieldError(k, errs[k]);
    authForm.elements[bad[0]].focus();
    return;
  }
  setAuthBusy(true);
  try {
    me = authMode === 'register'
      ? await api.register({ email: d.email, password: d.password, name: d.name })
      : await api.login({ email: d.email, password: d.password });
    localStorage.setItem('welcomed', '1');
    setPwVisible(false);
    authForm.reset();
    renderPwMeter();
    enterApp();
  } catch (err) {
    showServerAuthError(err);
  } finally {
    setAuthBusy(false);
  }
};
renderAuthMode();

const RESET_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
const reset = { token: '', step: '' };
function resetFieldError(id, msg) {
  const el = $('#' + id + 'Err'), input = $('#' + id);
  el.textContent = msg || '';
  el.hidden = !msg;
  if (msg) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
}
function resetError(msg) {
  $('#resetError').textContent = msg || '';
  $('#resetError').hidden = !msg;
}
function setResetStep(step) {
  reset.step = step;
  $('#forgotForm').hidden = step !== 'forgot';
  $('#forgotDone').hidden = step !== 'sent';
  $('#resetForm').hidden = step !== 'reset';
  $('#resetTitle').textContent = t(step === 'reset' ? 'Новый пароль' : 'Восстановление пароля');
  resetError('');
}
function openReset(step, token = '') {
  reset.token = token;
  $('#forgotForm').reset();
  $('#resetForm').reset();
  for (const id of ['forgotEmail', 'resetNew', 'resetNew2']) resetFieldError(id, '');
  paintMeter($('#resetMeter'), '');
  if (step === 'forgot') $('#forgotEmail').value = authForm.elements.email.value.trim().toLowerCase();
  setResetStep(step);
  show($('#resetSheet'));
  setTimeout(() => $(step === 'reset' ? '#resetNew' : '#forgotEmail').focus(), 80);
}
function closeReset() {
  hide($('#resetSheet'));
  reset.token = '';
  $('#resetForm').reset();
}
function setBtnBusy(btn, busy) {
  btn.disabled = busy;
  btn.setAttribute('aria-busy', String(busy));
  btn.classList.toggle('loading', busy);
}
$('#forgotBtn').onclick = () => openReset('forgot');
$('#resetClose').onclick = closeReset;
$('#forgotOk').onclick = closeReset;
$('#resetSheet').addEventListener('click', (e) => { if (e.target.id === 'resetSheet') closeReset(); });
swipeToClose($('.reset-sheet'), closeReset);
for (const id of ['forgotEmail', 'resetNew', 'resetNew2']) $('#' + id).addEventListener('input', () => { resetFieldError(id, ''); resetError(''); });
$('#resetNew').addEventListener('input', () => paintMeter($('#resetMeter'), $('#resetNew').value));

$('#forgotForm').onsubmit = async (e) => {
  e.preventDefault();
  const btn = $('#forgotSubmit');
  if (btn.disabled) return;
  const email = $('#forgotEmail').value.trim().toLowerCase();
  $('#forgotEmail').value = email;
  const err = !email ? t('Введите email') : email.length > 254 || !EMAIL_RE.test(email) ? t('Неверный формат email') : '';
  resetFieldError('forgotEmail', err);
  if (err) return $('#forgotEmail').focus();
  setBtnBusy(btn, true);
  try {
    await api.forgotPassword({ email, lang: LANG });
    $('#forgotDoneText').textContent = t('Если аккаунт {email} существует, мы отправили на него ссылку. Она действует 30 минут.', { email });
    setResetStep('sent');
    $('#forgotOk').focus();
  } catch (err) {
    if (err.status === 422) resetFieldError('forgotEmail', err.message);
    else resetError(err.message);
  } finally {
    setBtnBusy(btn, false);
  }
};

$('#resetForm').onsubmit = async (e) => {
  e.preventDefault();
  const btn = $('#resetSubmit');
  if (btn.disabled) return;
  const password = $('#resetNew').value, again = $('#resetNew2').value;
  const errs = {};
  if (password.length < 8) errs.resetNew = t('Пароль должен быть не короче 8 символов');
  else if (trivialPw(password)) errs.resetNew = t('Пароль слишком простой, придумайте другой');
  else if (again !== password) errs.resetNew2 = t('Пароли не совпадают');
  for (const id of ['resetNew', 'resetNew2']) resetFieldError(id, errs[id] || '');
  const bad = Object.keys(errs);
  if (bad.length) return $('#' + bad[0]).focus();
  setBtnBusy(btn, true);
  try {
    me = await api.resetPassword({ token: reset.token, password });
    closeReset();
    localStorage.setItem('welcomed', '1');
    enterApp();
    toast(t('Пароль изменён, вы вошли в аккаунт'));
  } catch (err) {
    if (err.status === 422) resetFieldError('resetNew', err.message);
    else if (err.status === 400) {
      setResetStep('forgot');
      resetError(err.message);
    } else resetError(err.message);
  } finally {
    setBtnBusy(btn, false);
  }
};

function takeResetToken() {
  if (!location.hash.startsWith('#reset=')) return null;
  const token = location.hash.slice(7);
  history.replaceState(null, '', location.pathname + location.search);
  return RESET_TOKEN_RE.test(token) ? token : '';
}

async function enterApp() {
  authError('');
  document.activeElement?.blur?.();
  if (!authConfig) authConfig = await api.config().catch(() => null);
  if (authConfig?.idle_minutes > 0) idle.limit = authConfig.idle_minutes * 60000;
  startIdleWatch();
  hide($('#auth'));
  show($('#app'));
  renderAvatars();
  await loadLibrary();
  hallConnect();
}

const CHARACTER_NAMES = { flame: 'Жалын', owl: 'Үкі', cat: 'Тоқаш', fox: 'Алтын', leopard: 'Барыс', leaf: 'Бүршік' };
const CHARACTER_KINDS = { flame: 'огонёк', owl: 'сова', cat: 'кот', fox: 'лис', leopard: 'барс', leaf: 'росток' };
const charOf = (k) => (k in CHARACTER_NAMES ? k : 'flame');
const portrait = (k) => `<img src="/avatars/${charOf(k)}.webp" alt="" draggable="false">`;

function renderAvatar(el) {
  const k = charOf(me?.character);
  el.dataset.char = k;
  el.innerHTML = portrait(k);
}
function renderAvatars() {
  for (const el of $$('#profileAvatar, #tabAvatar')) renderAvatar(el);
}

const shelvesEl = $('#shelves');
const searchInput = $('#shelfSearch');
const fold = (s) => (s || '').toLocaleLowerCase().normalize('NFKD').replace(/\p{M}/gu, '');

function renderSearch() {
  const q = fold(searchInput.value.trim());
  $('#searchClear').hidden = !searchInput.value;
  $('#shelfView').classList.toggle('searching', Boolean(q));
  const list = $('#searchResults');
  list.hidden = !q;
  if (!q) return;
  const names = new Map(shelves.map((sh) => [sh.id, shelfTitle(sh)]));
  const hits = books.filter((b) => fold(`${b.title} ${b.author}`).includes(q));
  list.innerHTML = hits.length
    ? hits.map((b) => `<li><button type="button" class="cell result" data-id="${esc(b.id)}">
        <img src="${esc(thumbOf(b).url)}" alt="" loading="lazy">
        <span class="cell-label"><b>${esc(b.title || t('Без названия'))}</b><small>${esc([b.author, names.get(b.shelf_id)].filter(Boolean).join(' · '))}</small></span>
        ${icon('chev')}</button></li>`).join('')
    : `<li class="search-empty">${icon('search')}<b>${esc(t('Ничего не найдено'))}</b><small>${esc(t('Попробуйте другое название или автора'))}</small></li>`;
}

function cancelSearch() {
  searchInput.value = '';
  searchInput.blur();
  $('#searchCancel').hidden = true;
  renderSearch();
}

searchInput.addEventListener('input', renderSearch);
searchInput.addEventListener('focus', () => { $('#searchCancel').hidden = false; });
searchInput.addEventListener('blur', () => { if (!searchInput.value) $('#searchCancel').hidden = true; });
searchInput.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); cancelSearch(); } });
$('#searchCancel').onclick = cancelSearch;
$('#searchClear').onclick = () => { searchInput.value = ''; renderSearch(); searchInput.focus(); };
$('#searchResults').onclick = (e) => {
  const b = e.target.closest('.result');
  const book = b && books.find((x) => x.id === b.dataset.id);
  if (book) openViewer(book);
};
const faceOf = (book) => (book.facing && book.images[book.facing] ? book.facing : book.images.spine ? 'spine' : 'cover');
const thumbOf = (book) => book.images.cover || book.images.spine;
const bookLabel = (b) => (b.title ? b.title + (b.author ? ', ' + b.author : '') : t('Книга без названия'));

function shelfHeight() {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--shelf-h'));
}

const SCALE_MIN = 0.6, SCALE_MAX = 1.4;
const pct = (s) => Math.round((s || 1) * 100) + '%';

function bookSize(book, H, maxW = Infinity) {
  const face = faceOf(book), img = book.images[face], r = img.height / img.width;
  const base = face === 'spine' ? H * 0.82 * Math.sqrt(r / 8) : H * 0.7 * Math.sqrt(r / 1.5);
  const minW = H * 0.025;
  let h = Math.min(H * 0.98, base * (book.scale || 1));
  if (h / r < minW) h = Math.min(H * 0.98, minW * r);
  if (maxW > 0 && h / r > maxW) h = maxW * r;
  return { face, img, h, w: h / r };
}

function renderAll(dropId) {
  renderShelves(dropId);
}

async function loadLibrary() {
  try {
    [books, shelves] = await Promise.all([api.list(), api.shelves()]);
  } catch (err) {
    toast(err.message, { ok: false });
  }
  renderAll();
}

const shelfTitle = (s) => s.name || t('Основная полка');
const shelfBooks = (id) => books.filter((b) => b.shelf_id === id);
const layoutPayload = () => ({ shelves: shelves.map((s) => ({ id: s.id, books: shelfBooks(s.id).map((b) => b.id) })) });

function saveLayout() {
  api.layout(layoutPayload()).catch((err) => { toast(err.message, { ok: false }); loadLibrary(); });
}

let shelvesStale = false;
let shelvesWidth = 0;

function renderShelves(dropId) {
  $('#searchBar').hidden = !books.length;
  if (!books.length && searchInput.value) cancelSearch();
  renderSearch();
  shelvesWidth = shelvesEl.clientWidth;
  shelvesStale = !shelvesWidth;
  if (shelvesStale) return;
  shelvesEl.textContent = '';
  shelvesEl.classList.toggle('arranging', arranging);
  const untitled = books.filter((b) => !b.title).length;
  $('#count').textContent = books.length
    ? t('{n} {books}', { n: books.length, books: plural(books.length, 'книга', 'книги', 'книг') })
      + ' · ' + t('{n} {shelves}', { n: shelves.length, shelves: plural(shelves.length, 'полка', 'полки', 'полок') })
      + (untitled ? t(' · без названия {n}', { n: untitled }) : '')
    : t('Начните собирать библиотеку');
  renderShelfNav();

  const H = shelfHeight();
  let dropped = null;
  for (const s of shelves) {
    const list = shelfBooks(s.id);
    const sec = shelvesEl.appendChild(Object.assign(document.createElement('section'), { className: 'shelf-sec', id: 'shelf-' + s.id }));
    sec.dataset.shelf = s.id;
    sec.innerHTML = `<header class="shelf-head"><span class="plaque"><b>${esc(shelfTitle(s))}</b><i>${list.length}</i></span>`
      + `<button class="shelf-more" data-menu="${s.id}" aria-label="${esc(t('Меню полки'))}">${icon('more')}</button></header>`;
    const newBoard = () => {
      const el = sec.appendChild(Object.assign(document.createElement('div'), { className: 'shelf' }));
      el.dataset.shelf = s.id;
      return el;
    };
    let shelf = newBoard();
    const rowWidth = Math.max(H * 0.6, shelf.clientWidth - 28);
    let used = 0;
    if (!list.length) {
      shelf.classList.add('is-empty');
      shelf.insertAdjacentHTML('beforeend', `<button class="shelf-hint" data-add="${s.id}">${icon(books.length ? 'arrange' : 'camera')}<span>${esc(t(books.length ? 'Перетащите сюда книгу или добавьте новую' : 'Нажмите «+», сфотографируйте корешок, потом обложку.'))}</span></button>`);
    }
    for (const book of list) {
      const { face, img, w, h } = bookSize(book, H, rowWidth - (faceOf(book) === 'cover' ? 16 : 0));
      const outer = w + 2 + (face === 'cover' ? 16 : 0);
      if (used > 0 && used + outer > rowWidth) { shelf = newBoard(); used = 0; }
      used += outer;

      const held = drag?.type === 'move' && drag.id === book.id ? drag.el : null;
      const btn = held || document.createElement('button');
      btn.className = 'book ' + face;
      btn.dataset.id = book.id;
      btn.style.width = w + 'px';
      btn.style.height = h + 'px';
      btn.title = bookLabel(book);
      btn.setAttribute('aria-label', bookLabel(book));
      if (!held) {
        btn.innerHTML = `<img src="${img.url}" alt="" loading="lazy" draggable="false">`
          + '<span class="foot" aria-hidden="true"></span><span class="grip" aria-hidden="true"></span>';
      }
      if (drag?.type === 'move' && drag.id === book.id) btn.classList.add('placeholder');
      if (book.id === dropId) { btn.classList.add('drop-in'); dropped = btn; }
      shelf.appendChild(btn);
    }
  }
  fillBookcase();
  if (dropped) {
    dropped.scrollIntoView({ block: 'center', behavior: 'instant' });
    setTimeout(haptic, 380);
  }
}

function fillBookcase() {
  for (const el of $$('.shelf.filler, .cabinet', shelvesEl)) el.remove();
  if ($('#shelfView').hidden || !shelves.length) return;
  const root = getComputedStyle(document.documentElement);
  const step = shelfHeight() + parseFloat(root.getPropertyValue('--board-h')) + 26;
  const bar = $('.tabbar').getBoundingClientRect().top;
  const end = shelvesEl.getBoundingClientRect().bottom + scrollY;
  const free = bar - 20 - end;
  const n = Math.min(2, Math.max(0, Math.floor(free / step)));
  for (let i = 0; i < n; i++) {
    const el = shelvesEl.appendChild(Object.assign(document.createElement('div'), { className: 'shelf filler' }));
    el.setAttribute('aria-hidden', 'true');
  }
  const rest = free - n * step - 26;
  if (rest >= 64) {
    const cab = shelvesEl.appendChild(Object.assign(document.createElement('div'), { className: 'cabinet', innerHTML: '<i></i><i></i>' }));
    cab.setAttribute('aria-hidden', 'true');
    cab.style.height = Math.min(rest, 420) + 'px';
  }
}

let press = null;
let drag = null;

shelvesEl.addEventListener('contextmenu', (e) => { if (e.target.closest('.book')) e.preventDefault(); });

document.addEventListener('touchmove', (e) => { if (drag) e.preventDefault(); }, { passive: false });

shelvesEl.addEventListener('pointerdown', (e) => {
  const btn = e.target.closest('.book');
  if (!btn || e.button > 0 || drag) return;
  if (arranging && e.target.closest('.grip')) { e.preventDefault(); return startResize(e, btn); }
  btn.classList.add('pressed');
  press = { btn, id: btn.dataset.id, x: e.clientX, y: e.clientY, pointerId: e.pointerId };
  if (!arranging) press.timer = setTimeout(() => press && startMove(press, press.x, press.y), 420);
});

window.addEventListener('pointermove', (e) => {
  if (drag) return dragMove(e);
  if (!press || e.pointerId !== press.pointerId) return;
  const d = Math.hypot(e.clientX - press.x, e.clientY - press.y);
  if (arranging && d > 6) startMove(press, e.clientX, e.clientY);
  else if (!arranging && d > 10) cancelPress();
});

function swallowNextClick() {
  const stop = (ev) => { ev.preventDefault(); ev.stopPropagation(); };
  window.addEventListener('click', stop, { capture: true, once: true });
  setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 500);
}

window.addEventListener('pointerup', (e) => {
  if (drag) return dragEnd();
  if (!press || e.pointerId !== press.pointerId) return;
  const id = press.id;
  cancelPress();
  if (!arranging) {
    const book = books.find((b) => b.id === id);
    if (!book) return;
    swallowNextClick();
    openViewer(book);
  }
});
window.addEventListener('pointercancel', () => { if (drag) dragEnd(); else cancelPress(); });

function cancelPress() {
  if (!press) return;
  clearTimeout(press.timer);
  press.btn.classList.remove('pressed');
  press = null;
}

function startMove(p, x, y) {
  clearTimeout(p.timer);
  press = null;
  p.btn.classList.remove('pressed');
  const r = p.btn.getBoundingClientRect();
  const ghost = p.btn.cloneNode(true);
  ghost.classList.remove('pressed', 'drop-in');
  ghost.classList.add('drag-ghost');
  Object.assign(ghost.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  document.body.appendChild(ghost);
  drag = { type: 'move', id: p.id, el: p.btn, ghost, ox: x - r.left, oy: y - r.top, changed: false };
  haptic();
  renderShelves();
}

function startResize(e, btn) {
  const book = books.find((b) => b.id === btn.dataset.id);
  const tag = btn.appendChild(Object.assign(document.createElement('span'), { className: 'size-tag' }));
  tag.textContent = pct(book.scale);
  drag = { type: 'size', book, btn, tag, y: e.clientY, s0: book.scale || 1, h0: btn.offsetHeight };
  haptic();
}

function dragMove(e) {
  if (drag.type === 'size') {
    const k = (drag.h0 - (e.clientY - drag.y)) / drag.h0;
    const s = clamp(Math.round(drag.s0 * k * 20) / 20, SCALE_MIN, SCALE_MAX);
    if (s === drag.book.scale) return;
    drag.book.scale = s;
    const { w, h } = bookSize(drag.book, shelfHeight(), drag.btn.parentElement.clientWidth - 28);
    Object.assign(drag.btn.style, { width: w + 'px', height: h + 'px' });
    drag.tag.textContent = pct(s);
    return haptic();
  }
  drag.ghost.style.left = e.clientX - drag.ox + 'px';
  drag.ghost.style.top = e.clientY - drag.oy + 'px';
  if (e.clientY < 90) scrollBy(0, -14);
  else if (e.clientY > innerHeight - 130) scrollBy(0, 14);

  const under = document.elementFromPoint(e.clientX, e.clientY);
  const target = under?.closest('.book');
  const sec = under?.closest('.shelf-sec');
  $$('.shelf-sec.drop-target').forEach((el) => el.classList.toggle('drop-target', el === sec));
  sec?.classList.add('drop-target');
  let ref = null, after = false, shelfId = sec?.dataset.shelf;
  if (target && target.dataset.id !== drag.id) {
    const r = target.getBoundingClientRect();
    ref = target.dataset.id;
    after = e.clientX > r.left + r.width / 2;
  } else if (!target && sec) {
    const board = under.closest('.shelf');
    const row = board ? $$('.book', board).filter((b) => b.dataset.id !== drag.id) : [];
    if (!row.length) ref = 'end';
    else if (e.clientX > row[row.length - 1].getBoundingClientRect().right) { ref = row[row.length - 1].dataset.id; after = true; }
    else if (e.clientX < row[0].getBoundingClientRect().left) ref = row[0].dataset.id;
  }
  if (ref && shelfId) moveBook(drag.id, ref, after, shelfId);
}

function moveBook(id, refId, after, shelfId) {
  const from = books.findIndex((b) => b.id === id);
  const [book] = books.splice(from, 1);
  const prev = book.shelf_id;
  let to;
  if (refId === 'end') {
    const last = books.map((b) => b.shelf_id).lastIndexOf(shelfId);
    to = last < 0 ? books.length : last + 1;
  } else {
    to = books.findIndex((b) => b.id === refId) + (after ? 1 : 0);
  }
  book.shelf_id = shelfId;
  books.splice(to, 0, book);
  if (to !== from || prev !== shelfId) {
    drag.changed = true;
    haptic();
    renderShelves();
  }
}

function dragEnd() {
  const d = drag;
  drag = null;
  if (d.type === 'size') {
    renderShelves();
    api.patch(d.book.id, { scale: d.book.scale }).catch((err) => toast(err.message, { ok: false }));
    return;
  }
  d.ghost.remove();
  $$('.shelf-sec.drop-target').forEach((el) => el.classList.remove('drop-target'));
  renderShelves();
  if (d.changed) saveLayout();
}

function renderShelfNav() {
  const nav = $('#shelfNav');
  nav.hidden = false;
  nav.innerHTML = shelves.map((s) =>
    `<button class="chip" data-jump="${s.id}">${esc(shelfTitle(s))}<b>${shelfBooks(s.id).length}</b></button>`).join('')
    + `<button class="chip add" data-new-shelf>${icon('plus')}${esc(t('Новая полка'))}</button>`;
}
$('#shelfNav').onclick = (e) => {
  if (e.target.closest('[data-new-shelf]')) return newShelf();
  const b = e.target.closest('[data-jump]');
  if (b) document.getElementById('shelf-' + b.dataset.jump)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

shelvesEl.addEventListener('click', async (e) => {
  const more = e.target.closest('[data-menu]');
  if (more) return shelfMenu(shelves.find((s) => s.id === more.dataset.menu));
  const add = e.target.closest('[data-add]');
  if (add && !arranging) return startAdd(add.dataset.add);
});

async function newShelf() {
  const name = await promptText(t('Новая полка'), '', t('Создать'));
  if (!name) return null;
  try {
    const s = await api.addShelf(name);
    shelves.push(s);
    renderShelves();
    document.getElementById('shelf-' + s.id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    toast(t('Полка создана'));
    return s;
  } catch (err) { toast(err.message, { ok: false }); return null; }
}

async function shelfMenu(s) {
  if (!s) return;
  const i = shelves.indexOf(s);
  const n = shelfBooks(s.id).length;
  const act = await choose(shelfTitle(s), [
    { value: 'add', icon: 'camera', tone: 'teal', label: t('Добавить книгу сюда'), sub: t('Камера или галерея') },
    { value: 'rename', icon: 'edit', tone: 'blue', label: t('Переименовать') },
    i > 0 && { value: 'up', icon: 'up', tone: 'indigo', label: t('Поднять выше') },
    i < shelves.length - 1 && { value: 'down', icon: 'down', tone: 'indigo', label: t('Опустить ниже') },
    shelves.length > 1 && { value: 'delete', icon: 'trash', tone: 'red', label: t('Удалить полку'), danger: true },
  ], t('{n} {books}', { n, books: plural(n, 'книга', 'книги', 'книг') }));
  if (act === 'add') startAdd(s.id);
  if (act === 'rename') {
    const name = await promptText(t('Название полки'), s.name, t('Сохранить'));
    if (!name || name === s.name) return;
    try {
      Object.assign(s, await api.renameShelf(s.id, name));
      renderShelves();
    } catch (err) { toast(err.message, { ok: false }); }
  }
  if (act === 'up' || act === 'down') {
    const j = act === 'up' ? i - 1 : i + 1;
    [shelves[i], shelves[j]] = [shelves[j], shelves[i]];
    renderShelves();
    document.getElementById('shelf-' + s.id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    saveLayout();
  }
  if (act === 'delete') {
    const target = shelves.find((x) => x !== s);
    const n = shelfBooks(s.id).length;
    const ok = await ask(t('Удалить полку?'), n
      ? t('Книги с неё переедут на полку «{name}».', { name: shelfTitle(target) })
      : t('Полка пустая, книги не пострадают.'), t('Удалить'));
    if (!ok) return;
    try {
      await api.deleteShelf(s.id);
      toast(t('Полка удалена'));
    } catch (err) { toast(err.message, { ok: false }); }
    await loadLibrary();
  }
}

function menuItemHTML(it, k) {
  const mark = it.tone ? `<span class="tile ${it.tone}">${icon(it.icon)}</span>` : icon(it.icon);
  const text = it.sub ? `<span><b>${esc(it.label)}</b><small>${esc(it.sub)}</small></span>` : `<span>${esc(it.label)}</span>`;
  return `<button class="menu-item${it.danger ? ' danger' : ''}${it.on ? ' on' : ''}" data-k="${k}">${mark}${text}${it.on ? icon('check') : ''}</button>`;
}

function choose(title, items, sub = '') {
  const menu = $('#menu');
  const list = items.filter(Boolean);
  $('#menuTitle').textContent = title;
  $('#menuSub').textContent = sub;
  $('#menuSub').hidden = !sub;
  const groups = [list.map((it, k) => [it, k]).filter(([it]) => !it.danger), list.map((it, k) => [it, k]).filter(([it]) => it.danger)];
  $('#menuList').innerHTML = groups.filter((g) => g.length)
    .map((g) => `<div class="menu-group">${g.map(([it, k]) => menuItemHTML(it, k)).join('')}</div>`).join('');
  show(menu);
  return new Promise((resolve) => {
    const done = (v) => { hide(menu); menu.onclick = null; menuClose = null; resolve(v); };
    menuClose = () => done(null);
    menu.onclick = (e) => {
      const b = e.target.closest('.menu-item');
      if (b) done(list[+b.dataset.k].value);
      else if (e.target === menu || e.target.closest('#menuX')) done(null);
    };
  });
}
let menuClose = null;

function promptText(title, value, okLabel) {
  const dlg = $('#promptDlg'), input = $('#promptInput');
  $('#promptTitle').textContent = title;
  $('#promptOk').textContent = okLabel;
  input.value = value || '';
  input.placeholder = t('Например, «Прочитанное»');
  const count = () => { $('#promptCount').textContent = `${input.value.length} / ${input.maxLength}`; };
  input.oninput = count;
  count();
  show(dlg);
  setTimeout(() => { input.focus(); input.select(); }, 60);
  return new Promise((resolve) => {
    const done = (v) => { hide(dlg); dlg.onclick = null; $('#promptForm').onsubmit = null; promptClose = null; resolve(v); };
    promptClose = () => done(null);
    $('#promptForm').onsubmit = (e) => {
      e.preventDefault();
      const v = input.value.replace(/\s+/g, ' ').trim();
      if (v) done(v.slice(0, 40)); else input.focus();
    };
    dlg.onclick = (e) => { if (e.target === dlg || e.target.closest('#promptCancel')) done(null); };
  });
}
let promptClose = null;

if (window.visualViewport) {
  const vv = window.visualViewport;
  const syncKeyboard = () => {
    const kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    document.documentElement.style.setProperty('--kb', `${kb}px`);
  };
  vv.addEventListener('resize', syncKeyboard, { passive: true });
  vv.addEventListener('scroll', syncKeyboard, { passive: true });
}

async function moveToShelf(book) {
  const act = await choose(t('Переместить на полку'), [
    ...shelves.map((s) => {
      const n = shelfBooks(s.id).length;
      return { value: s.id, icon: 'shelf', tone: 'amber', label: shelfTitle(s), sub: t('{n} {books}', { n, books: plural(n, 'книга', 'книги', 'книг') }), on: s.id === book.shelf_id };
    }),
    { value: '+', icon: 'plus', tone: 'green', label: t('Новая полка') },
  ]);
  if (!act) return;
  const target = act === '+' ? await newShelf() : shelves.find((s) => s.id === act);
  if (!target || target.id === book.shelf_id) return;
  try {
    upsertBook(await api.patch(book.id, { shelf_id: target.id }));
    books = [...books.filter((b) => b !== book), book];
    renderShelves();
    renderShelfPick();
    toast(t('Книга на полке «{name}»', { name: shelfTitle(target) }));
  } catch (err) { toast(err.message, { ok: false }); }
}

function renderShelfPick() {
  const s = vw.book && shelves.find((x) => x.id === vw.book.shelf_id);
  $('#shelfPickName').textContent = s ? shelfTitle(s) : '';
}
$('#shelfPick').onclick = () => vw.book && moveToShelf(vw.book);

function setArranging(on) {
  arranging = on;
  if (on) cancelSearch();
  $('#arrangeBar').hidden = !on;
  $('#arrangeBtn').classList.toggle('on', on);
  renderShelves();
}
$('#arrangeDone').onclick = () => setArranging(false);
$('#arrangeBtn').onclick = () => setArranging(!arranging);

function showView(name) {
  if (arranging) setArranging(false);
  view = name;
  $('#shelfView').hidden = name !== 'shelf';
  $('#hallView').hidden = name !== 'hall';
  $('#notesView').hidden = name !== 'notes';
  $('#profileView').hidden = name !== 'profile';
  if (name === 'notes') { renderAllNotes(); loadAllNotes(); }
  if (name === 'profile') renderProfile();
  setTab(name);
  requestAnimationFrame(syncNavbar);
  if (name === 'hall') { ensureHall3D(); renderHall(); loadHallStats(); } else { setHallFull(false); closeReader(); closeStickers(); setWalking(false); }
  if (name === 'shelf') requestAnimationFrame(fillBookcase);
  hall3d?.setActive(name === 'hall');
  scrollTo({ top: 0 });
}

function setTab(name) {
  $$('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === name));
  placeLens();
}

const lens = $('.tab-lens');
function placeLens() {
  const on = $('.tab.on');
  lens.classList.toggle('show', Boolean(on?.offsetWidth));
  if (!on?.offsetWidth) return;
  lens.style.width = on.offsetWidth + 'px';
  lens.style.transform = `translateX(${on.offsetLeft}px)`;
}
const lensObserver = new ResizeObserver(placeLens);
$$('.tabbar .tab').forEach((el) => lensObserver.observe(el));

const VIEW_IDS = { shelf: 'shelfView', hall: 'hallView', notes: 'notesView', profile: 'profileView' };
const navbar = $('#navbar');
let navFrame = 0;
function syncNavbar() {
  navFrame = 0;
  const h1 = $(`#${VIEW_IDS[view]} .top h1`);
  const on = Boolean(h1?.offsetParent) && h1.getBoundingClientRect().bottom < navbar.offsetHeight;
  navbar.classList.toggle('on', on);
  if (on) $('#navTitle').textContent = h1.textContent;
}
addEventListener('scroll', () => { if (!navFrame) navFrame = requestAnimationFrame(syncNavbar); }, { passive: true });

function swipeToClose(sheet, close) {
  let drag = null;
  sheet.addEventListener('pointerdown', (e) => {
    if (e.button || !e.target.closest('.grabber, .sheet-head') || e.target.closest('button')) return;
    drag = { y: e.clientY, t: performance.now(), id: e.pointerId, dy: 0 };
    sheet.setPointerCapture(e.pointerId);
    sheet.classList.add('dragging');
  });
  sheet.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    drag.dy = Math.max(0, e.clientY - drag.y);
    sheet.style.transform = `translateY(${drag.dy}px)`;
  });
  const end = (e) => {
    if (drag?.id !== e.pointerId) return;
    const { dy, t: t0 } = drag;
    drag = null;
    sheet.classList.remove('dragging');
    if (dy > 90 || dy / Math.max(1, performance.now() - t0) > 0.6) {
      sheet.style.transform = 'translateY(110%)';
      setTimeout(() => { close(); sheet.style.transform = ''; }, 220);
    } else sheet.style.transform = '';
  };
  sheet.addEventListener('pointerup', end);
  sheet.addEventListener('pointercancel', end);
}
swipeToClose($('.menu-sheet'), () => menuClose?.());

$$('.tab').forEach((t) => {
  t.onclick = () => {
    const tab = t.dataset.tab;
    closeOverlays();
    if (tab === 'shelf' || tab === 'hall' || tab === 'notes' || tab === 'profile') showView(tab);
  };
});
$('#addBtn').onclick = () => startAdd();

function closeOverlays() {
  closeViewer();
  setTab(view);
}

document.addEventListener('click', (e) => {
  const backdrop = e.target.classList.contains('overlay') && !['dialog', 'finishDlg', 'menu', 'promptDlg', 'pwSheet', 'readerSheet', 'resetSheet'].includes(e.target.id);
  if (e.target.closest('[data-close]') || backdrop) closeOverlays();
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (promptClose) return promptClose();
  if (menuClose) return menuClose();
  if (!$('#dialog').hidden) return $('#dlgCancel').click();
  if (!$('#pwSheet').hidden) return closePwSheet();
  if (!$('#resetSheet').hidden) return closeReset();
  if (!$('#stickerTray').hidden) return closeStickers();
  if (readerOpen) return closeReader();
  if (hallFull()) return setHallFull(false);
  if (!$('#finishDlg').hidden) return $('#finishKeep').click();
  if (!$('#editor').hidden) return backToCamera();
  if (!$('#camera').hidden) return $('#camClose').click();
  if (arranging) return setArranging(false);
  closeOverlays();
});

let toastTimer;
function toast(msg, { ok = true, label, action } = {}) {
  const t = $('#toast');
  t.innerHTML = (ok ? icon('check') : '') + '<span></span>' + (label ? `<button>${esc(label)}</button>` : '');
  $('span', t).textContent = msg;
  if (label) $('button', t).onclick = () => { hide(t); action(); };
  hide(t); void t.offsetWidth; show(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => hide(t), label ? 5000 : 2600);
}

function ask(title, text, okLabel) {
  $('#dlgTitle').textContent = title;
  $('#dlgText').textContent = text;
  $('#dlgOk').textContent = okLabel;
  show($('#dialog'));
  $('#dlgOk').focus();
  return new Promise((resolve) => {
    const done = (v) => () => { hide($('#dialog')); $('#dialog').onclick = null; resolve(v); };
    $('#dlgOk').onclick = done(true);
    $('#dlgCancel').onclick = done(false);
    $('#dialog').onclick = (e) => { if (e.target.id === 'dialog') done(false)(); };
  });
}

const KK_MONTHS = ['қаңтар', 'ақпан', 'наурыз', 'сәуір', 'мамыр', 'маусым', 'шілде', 'тамыз', 'қыркүйек', 'қазан', 'қараша', 'желтоқсан'];

function fmtDate(iso, long = false) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  if (LANG === 'kk') {
    const m = KK_MONTHS[d.getMonth()];
    return long ? `${d.getFullYear()} жылғы ${d.getDate()} ${m}` : `${d.getDate()} ${m.slice(0, 3)}.`;
  }
  return d.toLocaleDateString(locale(), long
    ? { day: 'numeric', month: 'long', year: 'numeric' }
    : { day: 'numeric', month: 'short' });
}

let flow = null;
let stream = null;
const flowKind = () => flow.order[flow.idx];

function startAdd(shelfId) {
  if (view !== 'shelf') showView('shelf');
  if (arranging) setArranging(false);
  flow = { bookId: null, order: ['spine', 'cover', 'back'], idx: 0, shelfId: typeof shelfId === 'string' ? shelfId : null };
  openCamera();
  warmDetector();
}

function startSingle(book, kind) {
  closeViewer();
  flow = { bookId: book.id, order: [kind], idx: 0, single: true };
  openCamera();
  warmDetector();
}

async function openCamera() {
  renderCamUI();
  show($('#camera'));
  if (stream) return;
  if (!navigator.mediaDevices?.getUserMedia) return camFallback(t('Камера в браузере недоступна. Снимите системной камерой.'));
  try {
    const s = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false,
    });
    if ($('#camera').hidden) return s.getTracks().forEach((t) => t.stop());
    stream = s;
    $('#video').srcObject = s;
    await $('#video').play().catch(() => {});
    hide($('#camFallback'));
    $('#shutter').disabled = false;
  } catch (err) {
    camFallback(err.name === 'NotAllowedError'
      ? t('Нет доступа к камере. Разрешите его в настройках браузера или снимите системной камерой.')
      : t('Не удалось включить камеру. Снимите системной камерой или выберите фото.'));
  }
}

function camFallback(text) {
  $('#camFallbackText').textContent = text;
  show($('#camFallback'));
  $('#shutter').disabled = true;
}

function stopCamera() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  $('#video').srcObject = null;
}

function renderCamUI() {
  const kind = flowKind();
  $('#camFrame').className = 'cam-frame ' + kind;
  $('#camHint').textContent = t(`Поместите ${KIND_ACC[kind]} в рамку`);
  $('#camSteps').innerHTML = flow.order.map((k, i) => {
    const cls = i < flow.idx ? 'done' : i === flow.idx ? 'on' : '';
    return `<button data-i="${i}" class="${cls}">${i < flow.idx ? icon('check') : ''}${t(KIND[k])}</button>`;
  }).join('');
  $('#camAlt').innerHTML = flow.idx > 0 ? `<span class="cam-btn-ic">${icon('skip')}</span><small>${t('Пропустить')}</small>` : '';
  $('#camAlt').setAttribute('aria-label', flow.idx > 0 ? t(`Пропустить ${KIND_ACC[kind]}`) : '');
}

$('#camSteps').onclick = (e) => {
  const b = e.target.closest('button');
  const i = b ? +b.dataset.i : -1;
  if (!b || flow.bookId || i === flow.idx) return;
  [flow.order[flow.idx], flow.order[i]] = [flow.order[i], flow.order[flow.idx]];
  renderCamUI();
};
$('#camAlt').onclick = () => {
  if (!(flow?.idx > 0)) return;
  if (flow.idx < flow.order.length - 1) {
    flow.idx++;
    renderCamUI();
  } else finishFlow();
};
$('#camClose').onclick = () => { if (flow?.bookId && !flow.single) finishFlow(); else closeFlow(); };

$('#shutter').onclick = () => {
  const v = $('#video');
  if (!v.videoWidth) return;
  const s = Math.min(1, MAX_SOURCE / Math.max(v.videoWidth, v.videoHeight));
  const c = Object.assign(document.createElement('canvas'), {
    width: Math.round(v.videoWidth * s), height: Math.round(v.videoHeight * s),
  });
  c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);

  const vr = v.getBoundingClientRect(), fr = $('#camFrame').getBoundingClientRect();
  const k = Math.max(vr.width / v.videoWidth, vr.height / v.videoHeight);
  const ox = (vr.width - v.videoWidth * k) / 2, oy = (vr.height - v.videoHeight * k) / 2;
  const map = (x, y) => [
    clamp(((x - vr.left - ox) / k) * s, 0, c.width),
    clamp(((y - vr.top - oy) / k) * s, 0, c.height),
  ];
  const framePts = [map(fr.left, fr.top), map(fr.right, fr.top), map(fr.right, fr.bottom), map(fr.left, fr.bottom)];

  haptic();
  const flash = $('#flash');
  hide(flash); void flash.offsetWidth; show(flash);
  stopCamera();
  setTimeout(() => { hide($('#camera')); hide(flash); openEditor(c, framePts); }, 160);
};

async function fileToCanvas(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const s = Math.min(1, MAX_SOURCE / Math.max(img.naturalWidth, img.naturalHeight));
    const c = Object.assign(document.createElement('canvas'), {
      width: Math.round(img.naturalWidth * s), height: Math.round(img.naturalHeight * s),
    });
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(url); }
}

for (const input of [$('#fileCamera'), $('#fileGallery')]) {
  input.onchange = async () => {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return toast(t('Это не изображение'), { ok: false });
    try {
      const c = await fileToCanvas(file);
      stopCamera();
      hide($('#camera'));
      openEditor(c, null);
    } catch { toast(t('Не удалось открыть фото'), { ok: false }); }
  };
}

function closeFlow() {
  stopCamera();
  hide($('#camera'));
  hide($('#editor'));
  hide($('#loupe'));
  setPill(null);
  const f = flow;
  flow = null;
  return f;
}

function finishFlow() {
  const f = closeFlow();
  const book = f && books.find((b) => b.id === f.bookId);
  if (!book) return;
  if (f.single) return openViewer(book);
  renderAll(book.id);
  setTimeout(() => toast(t('Книга на полке'), { label: t('Назвать'), action: () => openViewer(book, true) }), 900);
}

const ed = { pts: [], drag: -1, touched: false, session: 0, anim: 0 };
const photo = $('#photo');
const stage = $('#stage');
const handles = [0, 1, 2, 3].map(() =>
  stage.appendChild(Object.assign(document.createElement('div'), { className: 'handle' })));

function openEditor(source, framePts) {
  const kind = flowKind();
  photo.width = source.width;
  photo.height = source.height;
  photo.getContext('2d').drawImage(source, 0, 0);
  ed.pts = (framePts || defaultPts(kind, photo.width, photo.height)).map((p) => [...p]);
  $('#edTitle').textContent = t(KIND[kind]);
  $('#edStep').textContent = flow.single ? t('Отметьте углы') : t('Шаг {a} из {b}', { a: flow.idx + 1, b: flow.order.length });
  $('#noCrop').hidden = kind === 'spine';
  setBusy(false);
  show($('#editor'));
  requestAnimationFrame(drawQuad);
  runDetect();
}

function defaultPts(kind, W, H) {
  if (kind !== 'spine') return [[W * .12, H * .12], [W * .88, H * .12], [W * .88, H * .88], [W * .12, H * .88]];
  return W < H
    ? [[W * .4, H * .08], [W * .6, H * .08], [W * .6, H * .92], [W * .4, H * .92]]
    : [[W * .08, H * .4], [W * .92, H * .4], [W * .92, H * .6], [W * .08, H * .6]];
}

function backToCamera() {
  ed.session++;
  hide($('#editor'));
  hide($('#loupe'));
  setPill(null);
  openCamera();
}
$('#editorBack').onclick = backToCamera;
$('#autoBtn').onclick = () => { haptic(); runDetect(); };

function drawQuad() {
  if ($('#editor').hidden) return;
  const s = photo.clientWidth / photo.width;
  const ox = photo.offsetLeft, oy = photo.offsetTop, w = photo.clientWidth, h = photo.clientHeight;
  const svg = $('#quad');
  Object.assign(svg.style, { left: ox + 'px', top: oy + 'px', width: w + 'px', height: h + 'px' });
  const pts = ed.pts.map(([x, y]) => [x * s, y * s]);
  $('.edge', svg).setAttribute('points', pts.map((p) => p.join(',')).join(' '));
  $('.dim', svg).setAttribute('d', `M0 0H${w}V${h}H0Z M${pts.map((p) => p.join(' ')).join(' L')}Z`);
  pts.forEach(([x, y], i) => {
    handles[i].style.left = ox + x + 'px';
    handles[i].style.top = oy + y + 'px';
    handles[i].classList.toggle('active', i === ed.drag);
  });
}

function toSource(e) {
  const r = photo.getBoundingClientRect();
  const s = photo.width / r.width;
  return [clamp((e.clientX - r.left) * s, 0, photo.width), clamp((e.clientY - r.top) * s, 0, photo.height)];
}

function drawLoupe([x, y]) {
  const L = $('#loupe'), size = 120, dpr = devicePixelRatio || 1, zoom = 2.5;
  if (L.width !== size * dpr) L.width = L.height = size * dpr;
  const disp = photo.clientWidth / photo.width;
  const f = disp * zoom * dpr;
  const g = L.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = '#000';
  g.fillRect(0, 0, L.width, L.height);
  g.setTransform(f, 0, 0, f, L.width / 2 - x * f, L.height / 2 - y * f);
  g.drawImage(photo, 0, 0);
  g.strokeStyle = '#f2b85b';
  g.lineWidth = (2 * dpr) / f;
  g.beginPath();
  ed.pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
  g.closePath();
  g.stroke();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.strokeStyle = 'rgba(255,255,255,.9)';
  g.lineWidth = 1.5 * dpr;
  const c = L.width / 2, a = 10 * dpr;
  g.beginPath(); g.moveTo(c - a, c); g.lineTo(c + a, c); g.moveTo(c, c - a); g.lineTo(c, c + a); g.stroke();
  const px = photo.offsetLeft + x * disp, py = photo.offsetTop + y * disp;
  L.style.left = px + 'px';
  L.style.top = (py < 150 ? py + 100 : py - 100) + 'px';
  show(L);
}

stage.addEventListener('pointerdown', (e) => {
  const p = toSource(e);
  const s = photo.width / photo.getBoundingClientRect().width;
  let best = -1, bestD = 64 * s;
  ed.pts.forEach(([px, py], i) => {
    const d = Math.hypot(px - p[0], py - p[1]);
    if (d < bestD) { best = i; bestD = d; }
  });
  if (best < 0) return;
  cancelAnimationFrame(ed.anim);
  ed.drag = best;
  ed.touched = true;
  stage.setPointerCapture(e.pointerId);
  e.preventDefault();
  haptic();
  drawQuad();
  drawLoupe(ed.pts[best]);
});
stage.addEventListener('pointermove', (e) => {
  if (ed.drag < 0) return;
  ed.pts[ed.drag] = toSource(e);
  drawQuad();
  drawLoupe(ed.pts[ed.drag]);
});
const endCornerDrag = () => { ed.drag = -1; hide($('#loupe')); drawQuad(); };
stage.addEventListener('pointerup', endCornerDrag);
stage.addEventListener('pointercancel', endCornerDrag);

function animatePts(target) {
  const from = ed.pts.map((p) => [...p]), t0 = performance.now(), dur = 420;
  cancelAnimationFrame(ed.anim);
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    ed.pts = from.map(([x, y], i) => [x + (target[i][0] - x) * e, y + (target[i][1] - y) * e]);
    drawQuad();
    if (k < 1) ed.anim = requestAnimationFrame(step);
  };
  ed.anim = requestAnimationFrame(step);
}

let pillTimer;
function setPill(state, text, hideAfter) {
  const p = $('#pill');
  clearTimeout(pillTimer);
  if (!state) return hide(p);
  p.className = 'pill ' + state;
  p.innerHTML = (state === 'busy' ? '<i class="spinner"></i>' : icon(state === 'ok' ? 'check' : 'magic')) + '<span></span>';
  $('span', p).textContent = text;
  show(p);
  if (hideAfter) pillTimer = setTimeout(() => hide(p), hideAfter);
}

async function runDetect() {
  const session = ++ed.session;
  ed.touched = false;
  setPill('busy', t('Ищу края книги…'));
  const pts = await detectCorners(photo, flowKind(), (msg) => session === ed.session && setPill('busy', t(msg)));
  if (session !== ed.session || $('#editor').hidden) return;
  if (!pts) return setPill('warn', t('Не нашёл края, поправьте рамку'), 3500);
  if (ed.touched) return setPill(null);
  haptic();
  animatePts(orderCorners(pts));
  setPill('ok', t('Края найдены'), 2500);
}

$('#confirm').onclick = () => finishStep(orderCorners(ed.pts));
$('#noCrop').onclick = () => finishStep([[0, 0], [photo.width, 0], [photo.width, photo.height], [0, photo.height]]);

function setBusy(busy) {
  $('#confirm').disabled = $('#noCrop').disabled = busy;
  $('small', $('#confirm')).textContent = t(busy ? 'Сохраняю…' : 'Готово');
}

async function finishStep(quad) {
  const kind = flowKind();
  setBusy(true);
  try {
    const blob = await encode(warpQuad(photo, quad, kind === 'spine'));
    const data = flow.bookId ? await api.putImage(flow.bookId, kind, blob) : await api.create(kind, blob, flow.shelfId);
    flow.bookId = data.id;
    upsertBook(data);
    renderAll();
    hide($('#editor'));
    setPill(null);
    if (flow.idx < flow.order.length - 1) { flow.idx++; openCamera(); } else finishFlow();
  } catch (err) {
    toast(err.message || t('Ошибка'), { ok: false });
    setBusy(false);
  }
}

const vw = { book: null, angle: 32, drag: null, moved: false, notes: [], noteKind: 'note', editing: null };
const book3d = $('#book3d');
const vStage = $('#vStage');
const vWrap = $('#viewerWrap');

function openViewer(book, focusTitle = false) {
  vw.book = book;
  cancelPress();
  hide($('#toast'));
  show($('#viewer'));
  vWrap.classList.remove('snap');
  vWrap.style.transform = '';
  $('#viewerBackdrop').style.opacity = '';
  vWrap.style.animation = 'none'; void vWrap.offsetWidth; vWrap.style.animation = '';
  $('#vPanel').scrollTop = 0;

  $('#bTitle').value = book.title;
  $('#bAuthor').value = book.author;
  vw.saved = { title: book.title, author: book.author };
  renderInfoState();
  renderFacing();
  renderSize();
  renderShelfPick();
  $('#viewerMeta').textContent = t('Добавлена {date}', { date: fmtDate(book.created_at, true) });
  resetNoteForm();
  renderViewer(hasBoth(book));
  renderActions();
  loadNotes();
  if (focusTitle) setTimeout(() => $('#bTitle').focus(), 450);
}

function closeViewer() {
  if ($('#viewer').hidden) return;
  saveInfo();
  hide($('#viewer'));
  vw.book = null;
  if (view === 'notes') loadAllNotes();
}

const hasBoth = (book) => !!(book.images.spine && book.images.cover);

function renderViewer(intro) {
  const book = vw.book;
  const sw = vStage.clientWidth, sh = vStage.clientHeight;
  book3d.classList.remove('animate');
  if (hasBoth(book)) {
    const sp = book.images.spine, cv = book.images.cover;
    const rc = cv.height / cv.width, rs = sp.height / sp.width;
    const H = Math.min(sh * 0.78, sw * 0.55 * rc);
    const W = H / rc, T = Math.min(W * 0.5, H / rs);
    book3d.className = 'book3d';
    Object.assign(book3d.style, { width: W + 'px', height: H + 'px' });
    const face = (cls, w, h, tf, inner = '') =>
      `<div class="face ${cls}" style="width:${w}px;height:${h}px;left:${(W - w) / 2}px;top:${(H - h) / 2}px;transform:${tf}">${inner}</div>`;
    book3d.innerHTML =
      face('front', W, H, `translateZ(${T / 2}px)`, `<img src="${cv.url}" alt="${t('Обложка')}">`) +
      face('back', W, H, `rotateY(180deg) translateZ(${T / 2}px)`, book.images.back ? `<img src="${book.images.back.url}" alt="${t('Задняя обложка')}">` : '') +
      face('spine', T, H, `rotateY(-90deg) translateZ(${W / 2}px)`, `<img src="${sp.url}" alt="${t('Корешок')}">`) +
      face('pages', T, H, `rotateY(90deg) translateZ(${W / 2 - 1}px)`) +
      face('pages-h', W - 2, T, `rotateX(90deg) translateZ(${H / 2 - 1}px)`) +
      face('pages-h', W - 2, T, `rotateX(-90deg) translateZ(${H / 2 - 1}px)`);
    tintBack(cv.url);
    if (intro) {
      setAngle(90, false);
      requestAnimationFrame(() => requestAnimationFrame(() => setAngle(32, true)));
    } else setAngle(vw.angle, false);
  } else {
    const kind = faceOf(book), img = book.images[kind], r = img.height / img.width;
    const H = Math.min(sh * 0.78, sw * (kind === 'spine' ? 0.5 : 0.75) * r);
    book3d.className = 'book3d flat';
    Object.assign(book3d.style, { width: H / r + 'px', height: H + 'px', transform: '' });
    book3d.innerHTML = `<img src="${img.url}" alt="${t(KIND[kind])}">`;
  }
  $('#faceSeg').hidden = !hasBoth(book);
  $('#faceSeg [data-angle="180"]').hidden = !book.images.back;
}

function tintBack(url) {
  const img = new Image();
  img.onload = () => {
    const c = Object.assign(document.createElement('canvas'), { width: 1, height: 1 });
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, 1, 1);
    const [r, gr, b] = g.getImageData(0, 0, 1, 1).data;
    $('.back', book3d)?.style.setProperty('--back', `rgb(${r * .7 | 0},${gr * .7 | 0},${b * .7 | 0})`);
  };
  img.src = url;
}

function setAngle(a, animate) {
  vw.angle = a;
  book3d.classList.toggle('animate', animate);
  book3d.style.transform = `rotateX(-9deg) rotateY(${a}deg)`;
  const norm = ((a % 360) + 360) % 360;
  const near = [0, 32, 90, 180].reduce((best, v) => (Math.abs(norm - v) < Math.abs(norm - best) ? v : best), 0);
  const exact = Math.abs(norm - near) < 14 || (near === 0 && norm > 346);
  $$('#faceSeg button').forEach((b) => b.classList.toggle('on', exact && +b.dataset.angle === near));
}

function visibleFace() {
  const book = vw.book;
  if (!hasBoth(book)) return faceOf(book);
  const norm = ((vw.angle % 360) + 360) % 360;
  if (norm > 60 && norm < 120) return 'spine';
  return norm >= 120 && norm <= 240 ? 'back' : 'cover';
}

$('#faceSeg').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const target = +b.dataset.angle;
  setAngle(target + Math.round((vw.angle - target) / 360) * 360, true);
};

vStage.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button')) return;
  vw.drag = { x: e.clientX, y: e.clientY, angle: vw.angle, axis: null, t: performance.now() };
  vw.moved = false;
  vStage.setPointerCapture(e.pointerId);
});
vStage.addEventListener('pointermove', (e) => {
  const d = vw.drag;
  if (!d) return;
  const dx = e.clientX - d.x, dy = e.clientY - d.y;
  if (!d.axis && Math.hypot(dx, dy) > 8) d.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
  vw.moved = !!d.axis;
  if (d.axis === 'x' && hasBoth(vw.book)) setAngle(d.angle + dx * 0.6, false);
  if (d.axis === 'y') {
    const off = Math.max(0, dy);
    vWrap.style.transform = `translateY(${off}px)`;
    $('#viewerBackdrop').style.opacity = String(1 - Math.min(1, off / 500));
  }
});
function endStageDrag(e) {
  const d = vw.drag;
  vw.drag = null;
  if (!d || d.axis !== 'y') return;
  const dy = (e?.clientY ?? d.y) - d.y;
  const fast = dy / (performance.now() - d.t) > 0.6;
  vWrap.classList.add('snap');
  if (dy > 110 || (fast && dy > 40)) {
    vWrap.style.transform = 'translateY(100%)';
    $('#viewerBackdrop').style.opacity = '0';
    setTimeout(closeOverlays, 260);
  } else {
    vWrap.style.transform = '';
    $('#viewerBackdrop').style.opacity = '';
  }
}
vStage.addEventListener('pointerup', endStageDrag);
vStage.addEventListener('pointercancel', endStageDrag);
vStage.addEventListener('click', (e) => { if (e.target === vStage && !vw.moved) closeOverlays(); vw.moved = false; });

const infoValue = () => ({ title: $('#bTitle').value.trim(), author: $('#bAuthor').value.trim() });
const infoDirty = () => !!vw.book && !!vw.saved && (infoValue().title !== vw.saved.title.trim() || infoValue().author !== vw.saved.author.trim());
let infoStateTimer = null;
function renderInfoState(saved = false) {
  const dirty = infoDirty();
  $('#infoSave').hidden = !dirty;
  $('#infoState').hidden = dirty || !saved;
  clearTimeout(infoStateTimer);
  if (saved) infoStateTimer = setTimeout(() => hide($('#infoState')), 2200);
}
async function saveInfo() {
  if (!infoDirty()) return;
  const b = vw.book;
  const data = infoValue();
  const btn = $('#infoSave');
  btn.disabled = true;
  try {
    const fresh = await api.patch(b.id, data);
    b.title = fresh?.title ?? data.title;
    b.author = fresh?.author ?? data.author;
    const el = $(`.book[data-id="${b.id}"]`);
    if (el) el.title = bookLabel(b);
    if (vw.book === b) {
      vw.saved = { title: b.title, author: b.author };
      renderInfoState(true);
      haptic();
    }
  } catch (err) { toast(err.message, { ok: false }); } finally { btn.disabled = false; }
}
for (const id of ['#bTitle', '#bAuthor']) $(id).addEventListener('input', () => renderInfoState());
$('#infoSave').onclick = saveInfo;
$('#bTitle').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#bAuthor').focus(); });
$('#bAuthor').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.target.blur(); saveInfo(); } });

function renderSize() {
  const book = vw.book, s = book.scale || 1;
  $('#sizeRange').value = s;
  $('#sizeOut').textContent = pct(s);
  $('#sizeDown').disabled = s <= SCALE_MIN;
  $('#sizeUp').disabled = s >= SCALE_MAX;
  $$('#sizePresets button').forEach((b) => b.classList.toggle('on', Math.abs(+b.dataset.s - s) < 0.001));
  const list = shelfBooks(book.shelf_id), i = list.indexOf(book);
  const box = $('#sizePreview'), H = box.clientHeight - 12 || 104;
  box.innerHTML = [list[i - 1], book, list[i + 1]].filter(Boolean).map((b) => {
    const { face, img, w, h } = bookSize(b, H, box.clientWidth * 0.5 || 160);
    return `<i class="pv ${face}${b === book ? ' me' : ''}" style="width:${w}px;height:${h}px"><img src="${img.url}" alt=""></i>`;
  }).join('');
}

function renderFacing() {
  const book = vw.book, face = faceOf(book);
  $('#facingBox').hidden = !(book.images.spine && book.images.cover);
  for (const b of $$('#facingSeg button')) {
    const on = b.dataset.facing === face;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  }
}

function refreshFacing() {
  renderFacing();
  renderSize();
  renderShelves();
}

$('#facingSeg').onclick = (e) => {
  const b = e.target.closest('[data-facing]');
  const book = vw.book;
  if (!b || !book || faceOf(book) === b.dataset.facing) return;
  const prev = book.facing ?? null;
  book.facing = b.dataset.facing;
  refreshFacing();
  haptic();
  api.patch(book.id, { facing: book.facing }).catch((err) => {
    book.facing = prev;
    if (vw.book === book) refreshFacing();
    else renderShelves();
    toast(err.message, { ok: false });
  });
};

let sizeSave = 0;
function setScale(v) {
  const book = vw.book;
  const s = clamp(Math.round(v * 20) / 20, SCALE_MIN, SCALE_MAX);
  if (s === (book.scale || 1)) return;
  book.scale = s;
  renderSize();
  renderShelves();
  haptic();
  clearTimeout(sizeSave);
  sizeSave = setTimeout(() => api.patch(book.id, { scale: s }).catch((err) => toast(err.message, { ok: false })), 450);
}
$('#sizeRange').oninput = () => setScale(+$('#sizeRange').value);
$('#sizeDown').onclick = () => setScale((vw.book.scale || 1) - 0.05);
$('#sizeUp').onclick = () => setScale((vw.book.scale || 1) + 0.05);
$('#sizePresets').onclick = (e) => { const b = e.target.closest('[data-s]'); if (b) setScale(+b.dataset.s); };

function renderActions() {
  const book = vw.book, parts = [];
  for (const k of ['spine', 'cover', 'back']) {
    if (!book.images[k]) parts.push(`<button class="btn ${k === 'back' ? 'soft' : 'primary'}" data-act="add" data-kind="${k}">${icon('camera')}${t(`Снять ${KIND_ACC[k]}`)}</button>`);
  }
  parts.push(`<button class="btn" data-act="retake">${icon('retake')}${t('Переснять')}</button>`);
  parts.push(`<button class="btn square danger-ghost" data-act="delete" aria-label="${t('Удалить книгу')}">${icon('trash')}</button>`);
  $('#viewerActions').innerHTML = parts.join('');
}

$('#viewerActions').onclick = async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const book = vw.book;
  if (b.dataset.act === 'add') startSingle(book, b.dataset.kind);
  if (b.dataset.act === 'retake') startSingle(book, visibleFace());
  if (b.dataset.act === 'delete') {
    const ok = await ask(t('Удалить книгу?'), t('Фото, заметки и цитаты этой книги удалятся без возможности восстановления.'), t('Удалить'));
    if (!ok) return;
    try {
      await api.remove(book.id);
      books = books.filter((x) => x.id !== book.id);
      closeOverlays();
      renderAll();
      toast(t('Книга удалена'));
    } catch (err) { toast(err.message, { ok: false }); }
  }
};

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
    const list = await api.notes(id);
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

let allNotes = [], allKind = '';

let notesLoaded = false;
async function loadAllNotes() {
  if (!notesLoaded) $('#allNotes').innerHTML = `<li class="notes-empty">${t('Загружаю…')}</li>`;
  try {
    allNotes = await api.allNotes();
    notesLoaded = true;
  } catch (err) {
    toast(err.message, { ok: false });
  }
  if (view === 'notes') renderAllNotes();
}

function renderAllNotes() {
  const quotes = allNotes.filter((n) => n.kind === 'quote').length;
  $('#notesSub').textContent = allNotes.length
    ? `${t('Цитаты')}: ${quotes} · ${t('Заметки')}: ${allNotes.length - quotes}`
    : t('Пока пусто');
  if (!notesLoaded) return;
  const list = allKind ? allNotes.filter((n) => n.kind === allKind) : allNotes;
  const quoteList = allNotes.filter((n) => n.kind === 'quote');
  const hero = allKind !== 'note' && quoteList.length ? quoteHero(quoteList) : '';
  $('#allNotes').innerHTML = list.length
    ? hero + list.map((n) => noteHTML(n, true)).join('')
    : `<li class="notes-empty"><span class="tile rose">${icon('quote')}</span><b>${esc(t(allNotes.length ? 'Здесь пока ничего нет.' : 'Пока пусто'))}</b>`
      + `<small>${esc(t('Здесь появятся ваши заметки и цитаты. Откройте книгу на полке и запишите первую мысль.'))}</small>`
      + `<button type="button" class="btn primary" data-go-shelf>${icon('shelf')}${esc(t('К полкам'))}</button></li>`;
}

function quoteHero(quotes) {
  const day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
  const q = quotes[day % quotes.length];
  const book = books.find((b) => b.id === q.book_id);
  return `<li class="quote-hero"><span class="quote-hero-label">${icon('magic')}${esc(t('Цитата дня'))}</span>
    <blockquote>${esc(q.text)}</blockquote>
    ${book ? `<button type="button" class="quote-hero-book" data-book="${esc(book.id)}">${esc(book.title || t('Без названия'))}${book.author ? ' · ' + esc(book.author) : ''}${q.page ? esc(t(' · стр. {n}', { n: q.page })) : ''}</button>` : ''}</li>`;
}
$('#allNotesSeg').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  allKind = b.dataset.kind;
  $$('#allNotesSeg button').forEach((x) => x.classList.toggle('on', x === b));
  renderAllNotes();
};
$('#allNotes').addEventListener('click', (e) => {
  if (e.target.closest('[data-go-shelf]')) return showView('shelf');
  const hero = e.target.closest('.quote-hero [data-book]');
  const book = hero && books.find((b) => b.id === hero.dataset.book);
  if (book) openViewer(book);
}, true);
$('#allNotes').onclick = (e) => onNoteClick(e, () => allNotes, (id) => {
  allNotes = allNotes.filter((n) => n.id !== id);
  renderAllNotes();
});

let profileSeq = 0;
function renderProfile() {
  renderAvatars();
  $('#profileName').textContent = me.name || t('Читатель');
  $('#profileEmail').textContent = me.email;
  const notes = books.reduce((a, b) => a + (b.notes_count || 0), 0);
  const stat = (label, v, ic, tone, id = '') => `<div><i class="tile ${tone}">${icon(ic)}</i><b${id ? ` id="${id}"` : ''}>${v}</b><span>${label}</span></div>`;
  $('#stats').innerHTML = stat(t('Книг'), books.length, 'shelf', 'amber') + stat(t('Заметок'), notes, 'quote', 'rose')
    + stat(t('Серия, дн.'), '–', 'flame', 'orange', 'statStreak') + stat(t('Минут'), '–', 'clock', 'teal', 'statMinutes');
  const idleMin = Math.round(idle.limit / 60000);
  $('#idleValue').textContent = t('{n} мин', { n: idleMin });
  $('#idleNote').textContent = t('Сессия закроется после {n} минут без активности.', { n: idleMin });
  $('#pwRow').hidden = !me.has_password;
  $('#sessionsValue').textContent = '';
  $('#profileNameInput').value = me.name || '';
  renderCharPicker();
  applyTheme(localStorage.getItem('theme') || 'auto');
  const seq = ++profileSeq;
  api.hallStats().then((st) => {
    if (seq !== profileSeq) return;
    $('#statStreak').textContent = st.streak;
    $('#statMinutes').textContent = st.minutes;
  }).catch(() => {});
  loadSessions(seq);
}

function loadSessions(seq = profileSeq) {
  api.sessions().then((r) => {
    if (seq === profileSeq) $('#sessionsValue').textContent = String(r.active);
  }).catch(() => {});
}

$('#sessionsRow').onclick = async () => {
  const n = +$('#sessionsValue').textContent || 1;
  if (n < 2) return toast(t('Других активных сеансов нет'));
  const v = await choose(t('Активные сеансы'), [
    { value: 'revoke', icon: 'logout', tone: 'red', label: t('Выйти на других устройствах'), sub: t('Этот сеанс останется'), danger: true },
  ], t('Вход выполнен на устройствах: {n}', { n }));
  if (v !== 'revoke') return;
  try {
    const r = await api.revokeSessions();
    toast(t('Завершено сеансов: {n}', { n: r.revoked }));
    loadSessions();
  } catch (err) {
    toast(err.message, { ok: false });
  }
};

const pwForm = $('#pwForm');
function pwError(name, msg) {
  const el = $('#' + name + 'Err'), input = $('#' + name);
  el.textContent = msg || '';
  el.hidden = !msg;
  if (msg) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
}
function openPwSheet() {
  pwForm.reset();
  for (const n of ['pwCurrent', 'pwNew', 'pwNew2']) pwError(n, '');
  paintMeter($('#pwNewMeter'), '');
  show($('#pwSheet'));
  setTimeout(() => $('#pwCurrent').focus(), 80);
}
function closePwSheet() {
  hide($('#pwSheet'));
  pwForm.reset();
}
$('#pwRow').onclick = openPwSheet;
$('#pwClose').onclick = closePwSheet;
$('#pwSheet').addEventListener('click', (e) => { if (e.target.id === 'pwSheet') closePwSheet(); });
swipeToClose($('.pw-sheet'), closePwSheet);
for (const n of ['pwCurrent', 'pwNew', 'pwNew2']) $('#' + n).addEventListener('input', () => pwError(n, ''));
$('#pwNew').addEventListener('input', () => paintMeter($('#pwNewMeter'), $('#pwNew').value));
pwForm.onsubmit = async (e) => {
  e.preventDefault();
  const btn = $('#pwSubmit');
  if (btn.disabled) return;
  const current = $('#pwCurrent').value, next = $('#pwNew').value, again = $('#pwNew2').value;
  const errs = {};
  if (!current) errs.pwCurrent = t('Введите текущий пароль');
  if (next.length < 8) errs.pwNew = t('Пароль должен быть не короче 8 символов');
  else if (trivialPw(next)) errs.pwNew = t('Пароль слишком простой, придумайте другой');
  else if (hasIdentity(next, me.email, me.name || '')) errs.pwNew = t('Пароль не должен содержать email или имя');
  else if (next === current) errs.pwNew = t('Новый пароль должен отличаться от текущего');
  if (!errs.pwNew && again !== next) errs.pwNew2 = t('Пароли не совпадают');
  const bad = Object.keys(errs);
  for (const n of ['pwCurrent', 'pwNew', 'pwNew2']) pwError(n, errs[n] || '');
  if (bad.length) return $('#' + bad[0]).focus();
  btn.disabled = true;
  btn.classList.add('loading');
  try {
    await api.changePassword({ current, new: next });
    closePwSheet();
    toast(t('Пароль изменён. Другие устройства вышли из аккаунта'));
    loadSessions();
  } catch (err) {
    if (err.status === 400) {
      pwError('pwCurrent', err.message);
      $('#pwCurrent').select();
    } else if (err.status === 422) {
      pwError('pwNew', err.message);
      $('#pwNew').focus();
    } else {
      toast(err.message, { ok: false });
    }
  } finally {
    btn.disabled = false;
    btn.classList.remove('loading');
  }
};

function renderCharPicker() {
  $('#charPicker').innerHTML = Object.entries(CHARACTER_NAMES).map(([k, name]) =>
    `<button data-char="${k}" class="${charOf(me.character) === k ? 'on' : ''}" aria-pressed="${charOf(me.character) === k}"><i class="av" data-char="${k}">${portrait(k)}</i><b>${esc(name)}</b><small>${esc(t(CHARACTER_KINDS[k]))}</small></button>`).join('');
}

async function saveProfile(data) {
  try {
    me = await api.updateMe(data);
    renderAvatars();
    $('#profileName').textContent = me.name || t('Читатель');
    renderCharPicker();
  } catch (err) { toast(err.message, { ok: false }); }
}

$('#charPicker').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b || b.dataset.char === me.character) return;
  haptic();
  saveProfile({ character: b.dataset.char });
};

let nameTimer;
$('#profileNameInput').addEventListener('input', () => {
  clearTimeout(nameTimer);
  nameTimer = setTimeout(() => {
    const name = $('#profileNameInput').value.trim();
    if (name !== (me.name || '')) saveProfile({ name });
  }, 700);
});

async function signOut(notice) {
  if (!me) return;
  try { await api.logout(); } catch {}
  hallDisconnect();
  books = [];
  cancelSearch();
  showView('shelf');
  await clearImageCache();
  await showAuth();
  if (notice) toast(notice, { ok: false });
}

$('#logoutBtn').onclick = async () => {
  const ok = await choose(t('Выйти из аккаунта?'), [{ value: true, label: t('Выйти'), icon: 'logout', danger: true }]);
  if (ok) signOut();
};


function markActive() {
  idle.lastInput = Date.now();
}
for (const type of ['pointerdown', 'keydown', 'wheel', 'touchstart']) addEventListener(type, markActive, { passive: true, capture: true });

function checkIdle() {
  if (!me) return;
  const now = Date.now();
  const reading = Boolean(hall.me);
  if (!reading && now - idle.lastInput >= idle.limit) {
    signOut(t('Сессия завершена из-за неактивности'));
    return;
  }
  if (now - idle.lastPing >= IDLE_PING && (reading || idle.lastInput > idle.lastPing)) {
    idle.lastPing = now;
    api.me().catch((e) => { if (e.status === 401) signOut(t('Сессия завершена из-за неактивности')); });
  }
}

function startIdleWatch() {
  idle.lastInput = idle.lastPing = Date.now();
  clearInterval(idle.timer);
  idle.timer = setInterval(checkIdle, 30000);
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') checkIdle();
});

async function clearImageCache() {
  if (!('caches' in window)) return;
  for (const name of await caches.keys()) {
    if (name.startsWith('opencv')) continue;
    const cache = await caches.open(name);
    for (const req of await cache.keys()) {
      if (new URL(req.url).pathname.startsWith('/uploads/')) await cache.delete(req);
    }
  }
}

const hall = {
  ws: null, ready: false, retry: 0, timer: 0, skew: 0,
  seats: 12, durations: [15, 30, 60], rooms: [0], room: 0,
  readers: new Map(), walkers: new Map(), me: null, minutes: 30, bookId: null, finished: [],
};

function hallConnect() {
  if (hall.ws || !me) return;
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${proto}://${location.host}/ws/hall?tz=${new Date().getTimezoneOffset()}`);
  hall.ws = ws;
  ws.onopen = () => {
    hall.ready = true;
    hall.retry = 0;
    renderHallStatus();
  };
  ws.onmessage = (e) => {
    let msg;
    try { msg = JSON.parse(e.data); } catch { return; }
    if (hall.ws === ws) onHallMessage(msg);
  };
  ws.onclose = (e) => {
    if (hall.ws !== ws) return;
    hall.ws = null;
    hall.ready = false;
    renderHallStatus();
    if (!me) return;
    if (e.code === 4401) return showAuth();
    if (e.code === 4429) return;
    clearTimeout(hall.timer);
    hall.timer = setTimeout(hallConnect, Math.min(30000, 1000 * 2 ** hall.retry++));
  };
}

function hallDisconnect() {
  clearTimeout(hall.timer);
  const ws = hall.ws;
  hall.ws = null;
  hall.ready = false;
  hall.me = null;
  hall.readers.clear();
  hall.walkers.clear();
  hall.finished = [];
  setWalking(false);
  ws?.close(1000);
  $$('.tab[data-tab="hall"]').forEach((t) => t.classList.remove('live'));
}

function hallSend(msg) {
  if (hall.ws?.readyState === WebSocket.OPEN) {
    hall.ws.send(JSON.stringify(msg));
    return true;
  }
  toast(t('Нет связи с залом, переподключаюсь…'), { ok: false });
  hallConnect();
  return false;
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && me && !hall.ws) hallConnect();
});

function onHallMessage(m) {
  switch (m.type) {
    case 'hello':
      hall.skew = m.now - Date.now();
      hall.seats = m.seats;
      hall.durations = m.durations;
      hall.rooms = m.rooms;
      setHallMe(m.me);
      if (walking) flushWalk(true);
      break;
    case 'room':
      hall.skew = m.now - Date.now();
      hall.room = m.room;
      hall.rooms = m.rooms;
      hall.seats = m.seats;
      hall.readers = new Map(m.readers.map((r) => [r.id, r]));
      hall.walkers = new Map((m.walkers || []).map((w) => [w.id, w]));
      if (readerOpen && !hall.readers.has(readerOpen)) closeReader();
      renderRoom();
      break;
    case 'walk':
      if (m.room !== hall.room) break;
      hall.walkers.set(m.id, m);
      hall3d?.walker(m);
      renderRoomTabs();
      break;
    case 'unwalk':
      if (m.room !== hall.room) break;
      hall.walkers.delete(m.id);
      hall3d?.unwalk(m.id);
      renderRoomTabs();
      break;
    case 'walk_taken':
      if (walking) {
        setWalking(false, false);
        toast(t('Вы гуляете с другого устройства'));
      }
      break;
    case 'sticker':
      if (m.room === hall.room && STICKERS[m.sticker]) hall3d?.sticker(m.id, stickerHTML(m.sticker, esc(t(STICKERS[m.sticker].label))));
      break;
    case 'strolling': {
      const r = hall.readers.get(m.id);
      if (r && m.room === hall.room) {
        Object.assign(r, { strolling: m.strolling, ends_at: m.ends_at, paused_at: m.paused_at });
        renderRoom();
      }
      if (readerOpen === m.id) renderReader();
      break;
    }
    case 'join':
      if (m.room !== hall.room) break;
      hall.readers.set(m.reader.id, m.reader);
      renderRoom();
      break;
    case 'leave':
      if (m.room === hall.room) leaveSeat(m.id);
      if (readerOpen === m.id) closeReader();
      break;
    case 'presence': {
      const r = hall.readers.get(m.id);
      if (r && m.room === hall.room) { r.online = m.online; renderRoom(); }
      if (readerOpen === m.id) renderReader();
      break;
    }
    case 'rooms':
      hall.rooms = m.rooms;
      renderRoomTabs();
      break;
    case 'me':
      setHallMe(m.reader);
      break;
    case 'finished':
      if (!hall.finished.some((f) => f.session_id === m.session_id)) hall.finished.push(m);
      showFinished();
      loadHallStats();
      break;
    case 'react':
      onReaction(m);
      break;
    case 'error':
      toast(translateServer(m.message), { ok: false });
      break;
  }
}

function setHallMe(reader) {
  const seated = reader && reader.id !== hall.me?.id;
  hall.me = reader;
  if (seated && walking && !reader.strolling) setWalking(false);
  $$('.tab[data-tab="hall"]').forEach((t) => t.classList.toggle('live', !!reader));
  renderHallPanel();
  renderRoom();
}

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
  $('#hallConn').hidden = hall.ready;
  if (view === 'hall') renderHallPanel();
}

function renderRoomTabs() {
  const total = hall.rooms.reduce((a, n) => a + n, 0);
  const strolling = hall.walkers.size + (walking ? 1 : 0);
  $('#hallSub').textContent = (total
    ? t('Сейчас в зале: {n} {readers}', { n: total, readers: plural(total, 'читатель', 'читателя', 'читателей') })
    : t('Пока никого. Займите первое кресло'))
    + (strolling ? ' · ' + t('гуляют: {n}', { n: strolling }) : '');
  const tabs = $('#roomTabs');
  tabs.hidden = hall.rooms.length < 2;
  tabs.innerHTML = hall.rooms.map((n, i) =>
    `<button class="chip${i === hall.room ? ' on' : ''}" data-room="${i}">${t('Зал {n}', { n: i + 1 })} <b>${n}/${hall.seats}</b></button>`).join('');
}

$('#roomTabs').onclick = (e) => {
  const b = e.target.closest('[data-room]');
  if (b && +b.dataset.room !== hall.room) hallSend({ type: 'view', room: +b.dataset.room });
};

let hall3d = null, hall3dLoading = false;
function hallFallback() {
  $('.room').classList.remove('is-loading');
  $('.room').classList.add('is-failed');
}
function ensureHall3D() {
  if (hall3d || hall3dLoading) return;
  if (!window.WebGLRenderingContext) return hallFallback();
  hall3dLoading = true;
  import('/hall3d.js').then((m) => {
    hall3d = m.mount($('#hall3d'), $('#hallLabels'), { onSelect: openReader, onMove: queueWalk });
    if (!hall3d) return hallFallback();
    $('#hall3d').hidden = false;
    $('.room').classList.replace('is-loading', 'is-3d');
    hall3d.setActive(view === 'hall');
    applySeason();
    renderRoom();
  }).catch(hallFallback).finally(() => { hall3dLoading = false; });
}
$('#hallReset').onclick = () => { haptic(); hall3d?.reset(); };

const SEASONS = {
  auto: { label: 'По календарю', icon: 'season', tone: 'indigo' },
  classic: { label: 'Классика', icon: 'hall', tone: 'amber' },
  winter: { label: 'Зима', icon: 'snow', tone: 'sky' },
  spring: { label: 'Весна', icon: 'flower', tone: 'rose' },
  summer: { label: 'Лето', icon: 'sunny', tone: 'green' },
  autumn: { label: 'Осень', icon: 'leaf', tone: 'orange' },
};
const seasonPref = () => (SEASONS[localStorage.getItem('hallSeason')] ? localStorage.getItem('hallSeason') : 'auto');
function applySeason() {
  const shown = hall3d?.setSeason(seasonPref());
  if (!shown) return;
  const b = $('#hallSeason');
  const label = `${t('Сезон зала')}: ${t(SEASONS[shown].label)}`;
  b.title = label;
  b.setAttribute('aria-label', label);
  b.querySelector('use').setAttribute('href', `#i-${SEASONS[shown].icon}`);
}
$('#hallSeason').onclick = async () => {
  haptic();
  closeStickers();
  const pref = seasonPref();
  const pick = await choose(t('Сезон зала'), Object.entries(SEASONS).map(([value, s]) => ({
    value, label: t(s.label), icon: s.icon, tone: s.tone, on: value === pref,
    sub: value === 'auto' ? t('Меняется вместе с временем года') : '',
  })), t('Видно только вам'));
  if (!pick) return;
  localStorage.setItem('hallSeason', pick);
  applySeason();
};

let walking = false, walkPos = null, walkSentAt = 0, walkTimer = 0;
const WALK_EVERY = 120;
const touchUI = matchMedia('(pointer: coarse)').matches;

function renderWalkUI() {
  const b = $('#hallWalk');
  b.setAttribute('aria-pressed', String(walking));
  b.classList.toggle('on', walking);
  if (walking) $('#hall3d').classList.remove('touched');
  const label = t(walking ? 'Закончить прогулку' : 'Прогуляться по залу');
  b.setAttribute('aria-label', label);
  b.title = label;
  $('.h3-hint').textContent = t(walking
    ? (touchUI ? 'Джойстик — идти · нажмите на пол · погладьте кота' : 'WASD или стрелки — идти, Shift — бегом · нажмите на пол')
    : 'Потяните, чтобы осмотреться · нажмите на читателя');
}

function setWalking(on, notify = true) {
  if (on === walking) return;
  if (on && hall.me && hall.me.room !== hall.room) return toast(t('Вернитесь в свой зал, чтобы размяться'), { ok: false });
  if (on && !hall3d) return;
  walking = on;
  clearTimeout(walkTimer);
  walkTimer = 0;
  if (on) {
    hall3d.walk({ character: charOf(me.character), name: me.name || t('Читатель'), fromSeat: !!hall.me });
  } else {
    hall3d?.walk(null);
    walkPos = null;
    if (notify && hall.ws?.readyState === WebSocket.OPEN) hall.ws.send(JSON.stringify({ type: 'stop' }));
  }
  renderWalkUI();
  renderRoom();
  if (hall.me) renderHallPanel();
}

function queueWalk(p) {
  if (!walking) return;
  walkPos = p;
  if (walkTimer) return;
  const wait = WALK_EVERY - (Date.now() - walkSentAt);
  if (wait <= 0) flushWalk();
  else walkTimer = setTimeout(flushWalk, wait);
}

function flushWalk(force = false) {
  walkTimer = 0;
  if (!walking || !walkPos || hall.ws?.readyState !== WebSocket.OPEN) return;
  const r = (v, k) => Math.round(v * k) / k;
  const x = clamp(r(walkPos.x, 100), -14.6, 14.6), z = clamp(r(walkPos.z, 100), -6.4, 18.4);
  const yaw = r(Math.atan2(Math.sin(walkPos.yaw), Math.cos(walkPos.yaw)), 1000);
  hall.ws.send(JSON.stringify({ type: 'walk', x, z, yaw }));
  walkSentAt = Date.now();
  if (force) walkPos = { x, z, yaw };
}

$('#hallWalk').onclick = () => { haptic(); setWalking(!walking); };

let stickerAt = 0;
const STICKER_COOLDOWN = 2000;
function renderStickers() {
  $('#stickerTray').innerHTML = `<div class="tray-head"><b>${esc(t('Стикеры'))}</b><small>${esc(t(walking || hall.me ? 'Все в зале увидят его над вашим персонажем' : 'Сядьте читать или прогуляйтесь, чтобы отправлять стикеры'))}</small></div>`
    + `<div class="tray-grid">${Object.keys(STICKERS).map((k, i) => `<button type="button" class="tray-item" style="--i:${i}" data-sticker="${k}" ${walking || hall.me ? '' : 'disabled'}>${stickerHTML(k, esc(t(STICKERS[k].label)))}</button>`).join('')}</div>`;
}
function openStickers() {
  renderStickers();
  show($('#stickerTray'));
  $('#hallSticker').setAttribute('aria-expanded', 'true');
}
function closeStickers() {
  hide($('#stickerTray'));
  $('#hallSticker').setAttribute('aria-expanded', 'false');
}
$('#hallSticker').onclick = () => { haptic(); $('#stickerTray').hidden ? openStickers() : closeStickers(); };
document.addEventListener('pointerdown', (e) => {
  if ($('#stickerTray').hidden || e.target.closest('#stickerTray, #hallSticker')) return;
  closeStickers();
}, { capture: true });
$('#stickerTray').onclick = (e) => {
  const b = e.target.closest('[data-sticker]');
  if (!b || b.disabled) return;
  const key = b.dataset.sticker;
  if (Date.now() - stickerAt < STICKER_COOLDOWN) return;
  if (!walking && !hall.me) return;
  if (walking) flushWalk(true);
  if (!hallSend({ type: 'sticker', sticker: key })) return;
  stickerAt = Date.now();
  haptic();
  const html = stickerHTML(key, esc(t(STICKERS[key].label)));
  launchSticker(b, html, STICKERS[key].tone);
  closeStickers();
};

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
function launchSticker(from, html, tone) {
  const target = hall3d?.anchor('me');
  if (!target || reduceMotion.matches || !from.animate) return hall3d?.sticker('me', html);
  const stage = $('#hall3d');
  const box = stage.getBoundingClientRect();
  const src = from.getBoundingClientRect();
  const fx = document.createElement('div');
  fx.className = 'stk-launch';
  fx.innerHTML = html;
  fx.style.left = `${target.x}px`;
  fx.style.top = `${target.y}px`;
  stage.append(fx);
  const dx = src.left - box.left + src.width / 2 - target.x;
  const dy = src.top - box.top + src.height / 2 - target.y;
  const lift = Math.min(90, Math.abs(dy) * 0.5 + 40);
  const fly = fx.animate([
    { transform: `translate(-50%, -100%) translate(${dx}px, ${dy}px) scale(1.15)`, opacity: 1 },
    { transform: `translate(-50%, -100%) translate(${dx * 0.45}px, ${dy * 0.45 - lift}px) scale(1.7) rotate(-8deg)`, offset: 0.45 },
    { transform: 'translate(-50%, -100%) translateY(-10px) scale(.88) rotate(4deg)', offset: 0.8 },
    { transform: 'translate(-50%, -100%) scale(1) rotate(-4deg)' },
  ], { duration: 640, easing: 'cubic-bezier(.3,.7,.2,1)' });
  fly.onfinish = () => {
    hall3d?.sticker('me', html, true);
    fx.remove();
    burst(stage, target.x, target.y - 30, tone);
  };
}

function burst(stage, x, y, tone) {
  const colors = [tone, '#ffd23f', '#ff6b8b', '#5e5ce6', '#22a55b'];
  for (let i = 0; i < 10; i++) {
    const dot = document.createElement('i');
    dot.className = 'stk-spark';
    dot.style.left = `${x}px`;
    dot.style.top = `${y}px`;
    dot.style.background = colors[i % colors.length];
    stage.append(dot);
    const a = (i / 10) * Math.PI * 2 + Math.random() * 0.5, r = 46 + Math.random() * 34;
    dot.animate([
      { transform: 'translate(-50%, -50%) scale(.5)', opacity: 1 },
      { transform: `translate(-50%, -50%) translate(${Math.cos(a) * r}px, ${Math.sin(a) * r}px) rotate(${Math.round(Math.random() * 360)}deg) scale(.4)`, opacity: 0 },
    ], { duration: 620, easing: 'cubic-bezier(.15,.7,.3,1)' }).onfinish = () => dot.remove();
  }
}

const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement;
const hallFull = () => $('.room').classList.contains('is-full');
function setHallFull(on) {
  if (hallFull() === on) return;
  const room = $('.room');
  room.classList.toggle('is-full', on);
  document.documentElement.classList.toggle('hall-full', on);
  const label = t(on ? 'Свернуть' : 'На весь экран');
  $('#hallFull').setAttribute('aria-label', label);
  $('#hallFull').title = label;
  $('#hallFull use').setAttribute('href', on ? '#i-shrink' : '#i-expand');
  if (on) {
    const request = room.requestFullscreen || room.webkitRequestFullscreen;
    if (request && !fsElement()) Promise.resolve(request.call(room, { navigationUI: 'hide' })).catch(() => {});
  } else if (fsElement()) {
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    Promise.resolve(exit.call(document)).catch(() => {});
  }
}
$('#hallFull').onclick = () => { haptic(); setHallFull(!hallFull()); };
for (const type of ['fullscreenchange', 'webkitfullscreenchange']) {
  document.addEventListener(type, () => { if (!fsElement()) setHallFull(false); });
}

function renderRoom() {
  if (hall3d) {
    const list = [...hall.readers.values()]
      .filter((r) => r.seat >= 0 && r.seat < hall.seats)
      .map((r) => {
        const mine = isMine(r);
        return { ...r, mine, strolling: !!r.strolling || (mine && walking) };
      });
    hall3d.sync(list, hall.room);
    hall3d.walkers([...hall.walkers.values()]);
  }
  renderRoomTabs();
  tickHall();
}

const isMine = (r) => !!r && (r.mine || hall.me?.id === r.id);

function leaveSeat(id) {
  hall.readers.delete(id);
  renderRoom();
}

function renderHallPanel() {
  const panel = $('#hallPanel');
  if (hall.me) {
    const r = hall.me;
    panel.innerHTML = `
      <div class="my-session">
        <div class="ring" id="myRing"><div><b id="myLeft"></b><small>${t(r.paused_at ? 'пауза' : 'осталось')}</small></div></div>
        <div>
          <small>${t('Вы читаете')}</small>
          <b class="title">${esc(r.book)}</b>
          <span>${t('Зал {room} · кресло {seat} · {min} мин', { room: r.room + 1, seat: r.seat + 1, min: r.minutes })}</span>
          <span id="myCheers" class="my-cheers">${r.cheers ? esc(t('Поддержали: {n}', { n: r.cheers })) : ''}</span>
        </div>
      </div>
      ${walking ? `<p class="my-stroll">${icon('walk')}${esc(t('Вы разминаетесь — таймер на паузе до 10 минут, кресло ждёт вас'))}</p><button id="backSeat" class="btn primary">${t('Вернуться в кресло')}</button>` : ''}
      <button id="standBtn" class="btn danger-ghost">${t('Встать из кресла')}</button>`;
    if (walking) $('#backSeat').onclick = () => { haptic(); setWalking(false); };
    $('#standBtn').onclick = async () => {
      if (await ask(t('Встать из кресла?'), t('Сессия закончится раньше времени и не будет засчитана.'), t('Встать'))) hallSend({ type: 'leave' });
    };
    return tickHall();
  }
  if (!books.length) {
    panel.innerHTML = `<h3>${t('Сесть читать')}</h3><p class="hall-empty">${t('Сначала добавьте книгу на полку, потом выберите её здесь.')}</p>
      <button id="hallAdd" class="btn primary">${icon('camera')}${t('Добавить книгу')}</button>`;
    $('#hallAdd').onclick = startAdd;
    return;
  }
  if (!books.some((b) => b.id === hall.bookId)) {
    hall.bookId = books[0].id;
  }
  const order = books;
  panel.innerHTML = `
    <h3>${t('Сесть читать')}</h3>
    <div class="pick-books" id="pickBooks">${order.map((b) => `
      <button class="pick${b.id === hall.bookId ? ' on' : ''}" data-id="${b.id}">
        <img src="${thumbOf(b).url}" alt="" loading="lazy"><span>${esc(b.title || t('Без названия'))}</span>
      </button>`).join('')}</div>
    <div class="hall-go">
      <div class="seg" id="durSeg">${hall.durations.map((d) =>
        `<button data-min="${d}" class="${d === hall.minutes ? 'on' : ''}">${t('{n} мин', { n: d })}</button>`).join('')}</div>
      <button id="readBtn" class="btn primary"${hall.ready ? '' : ' disabled'}>${icon('flame')}${t(hall.ready ? 'Читать' : 'Подключаюсь…')}</button>
    </div>`;
  $('#pickBooks').onclick = (e) => {
    const b = e.target.closest('.pick');
    if (!b) return;
    hall.bookId = b.dataset.id;
    $$('.pick', panel).forEach((x) => x.classList.toggle('on', x === b));
  };
  $('#durSeg').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    hall.minutes = +b.dataset.min;
    $$('#durSeg button').forEach((x) => x.classList.toggle('on', x === b));
  };
  $('#readBtn').onclick = () => {
    if (hallSend({ type: 'sit', book_id: hall.bookId, minutes: hall.minutes })) haptic();
  };
}

const PAUSE_LIMIT = 600000;
const leftOf = (r, now) => (r.paused_at ? r.ends_at + Math.min(now - r.paused_at, PAUSE_LIMIT) : r.ends_at) - now;

function tickHall() {
  const now = nowServer();
  for (const t of $$('#hallLabels time')) t.textContent = leftText(+t.dataset.ends - now);
  if (hall.me && $('#myLeft')) {
    const left = leftOf(hall.me, now);
    $('#myLeft').textContent = leftText(left, true);
    $('#myRing').style.setProperty('--p', String(1 - Math.max(0, left) / (hall.me.minutes * 60000)));
  }
  tickReader(now);
}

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
        <small>${esc(t('Зал {room} · кресло {seat}', { room: r.room + 1, seat: r.seat + 1 }))}</small>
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
  document.elementFromPoint(e.clientX, e.clientY)?.closest('.h3-tools button, .tabbar button, #roomTabs button, .top-actions button')?.click();
};
swipeToClose($('.reader-sheet'), closeReader);

function onReaction(m) {
  if (m.room !== hall.room) return;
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

const GOALS = [10, 15, 20, 30, 45, 60];
let hallStatsData = null, hallStatsSeq = 0;

function loadHallStats() {
  const seq = ++hallStatsSeq;
  api.hallStats().then((st) => {
    if (seq !== hallStatsSeq || !me) return;
    hallStatsData = st;
    renderToday();
  }).catch(() => {});
}

const WEEKDAYS = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

function renderToday() {
  const st = hallStatsData, el = $('#hallToday');
  if (!st) return;
  el.hidden = false;
  const p = Math.min(1, st.today / st.goal);
  const top = Math.max(st.goal, ...st.week.map((d) => d.minutes));
  el.innerHTML = `
    <div class="today-head">
      <div class="goal-ring${p >= 1 ? ' done' : ''}" role="img" aria-label="${esc(t('{a} из {b} мин', { a: st.today, b: st.goal }))}">
        <svg viewBox="0 0 44 44" aria-hidden="true"><circle class="track" cx="22" cy="22" r="18"/>${p > 0 ? `<circle class="fill" cx="22" cy="22" r="18" pathLength="100" stroke-dasharray="${(p * 100).toFixed(1)} 100"/>` : ''}</svg>
        <b>${st.today}</b>
      </div>
      <div class="today-text">
        <b>${esc(t(p >= 1 ? 'Цель на сегодня выполнена' : 'Сегодня'))}</b>
        <span>${esc(t('{a} из {b} мин', { a: st.today, b: st.goal }))}</span>
      </div>
      <button id="goalBtn" type="button" class="chip">${icon('flame')}${esc(t('Цель'))}</button>
    </div>
    <div class="week">${st.week.map((d, i) => `
      <div class="day${i === st.week.length - 1 ? ' now' : ''}${d.minutes >= st.goal ? ' hit' : ''}" title="${esc(t('{n} мин', { n: d.minutes }))}">
        <div class="bar"><i data-h="${d.minutes ? Math.max(8, Math.round((d.minutes / top) * 100)) : 0}"></i></div>
        <small>${esc(t(WEEKDAYS[new Date(d.day + 'T12:00:00').getDay()]))}</small>
      </div>`).join('')}</div>
    <div class="today-foot">
      <span>${icon('flame')}${esc(t('Серия: {n} {days}', { n: st.streak, days: plural(st.streak, 'день', 'дня', 'дней') }))}</span>
      <span>${icon('clock')}${esc(t('Всего: {n} мин', { n: st.minutes }))}</span>
    </div>`;
  for (const bar of $$('.week i', el)) bar.style.height = bar.dataset.h + '%';
  $('#goalBtn').onclick = pickGoal;
}

async function pickGoal() {
  const goal = hallStatsData?.goal || me.daily_goal || 20;
  const v = await choose(t('Цель на день'), GOALS.map((value) => ({
    value, icon: 'flame', tone: 'orange', label: t('{n} мин в день', { n: value }), on: value === goal,
  })), t('Сколько минут вы хотите читать каждый день'));
  if (!v || v === goal) return;
  try {
    me = await api.updateMe({ daily_goal: v });
    if (hallStatsData) hallStatsData.goal = v;
    renderToday();
    haptic();
  } catch (err) { toast(err.message, { ok: false }); }
}
setInterval(() => { if (view === 'hall' && !document.hidden) tickHall(); }, 1000);

function showFinished() {
  const f = hall.finished[0];
  if (!f || !$('#finishDlg').hidden) return;
  setHallFull(false);
  $('#finishChar').dataset.char = charOf(me.character);
  $('#finishChar').innerHTML = portrait(me.character);
  $('#finishText').textContent = t('{min} минут с книгой «{book}». Персонаж встал из кресла.', { min: f.minutes, book: t(f.book) });
  $('#finishStreak').innerHTML = icon('flame') + esc(t('Серия: {n} {days}', { n: f.streak, days: plural(f.streak, 'день', 'дня', 'дней') }));
  $('#finishCheers').hidden = !f.cheers;
  $('#finishCheers').textContent = f.cheers ? t('Вас поддержали {n} {times} 👏', { n: f.cheers, times: plural(f.cheers, 'раз', 'раза', 'раз') }) : '';
  show($('#finishDlg'));
  haptic();
}

function closeFinished() {
  const f = hall.finished.shift();
  hide($('#finishDlg'));
  if (!f) return;
  hallSend({ type: 'ack', session_id: f.session_id });
  setTimeout(showFinished, 300);
}
$('#finishKeep').onclick = closeFinished;
$('#finishDlg').onclick = (e) => { if (e.target.id === 'finishDlg') closeFinished(); };

new ResizeObserver(() => {
  if (shelvesStale && me && shelvesEl.clientWidth) renderShelves();
}).observe(shelvesEl);

let resizeTimer;
window.addEventListener('resize', () => {
  drawQuad();
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (!me) return;
    if (shelvesEl.clientWidth !== shelvesWidth) renderShelves();
    if (vw.book) renderViewer(false);
  }, 150);
});

applyTheme(localStorage.getItem('theme') || 'auto');
async function openResetLink(token) {
  await showAuth();
  setAuthStep('form');
  if (token) openReset('reset', token);
  else authError(t('Ссылка для сброса пароля недействительна или устарела'));
}
window.addEventListener('hashchange', () => {
  const token = takeResetToken();
  if (token !== null) openResetLink(token);
});
const resetToken = takeResetToken();
if (resetToken === null) api.me().then((user) => { me = user; enterApp(); }).catch(() => showAuth());
else openResetLink(resetToken);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');
