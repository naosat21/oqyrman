'use strict';

let authMode = 'login', authConfig = null;

async function showAuth() {
  me = null;
  leaveHome(false);
  Object.assign(cl, { id: null, data: null, tasks: [], waiting: [] });
  clearInterval(idle.timer);
  closePdfReader();
  closeSheets();
  resetRewards();
  hallDisconnect();
  closeOverlays();
  syncSound();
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
