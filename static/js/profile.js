'use strict';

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
  $('#idleNote').textContent = t('Сессия завершится после {n} минут бездействия.', { n: idleMin });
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

const CASES = {
  classic: { label: 'Классика', sub: 'Тёплое дерево в цвет темы' },
  oak: { label: 'Светлый дуб', sub: 'Кремовая стена и светлые полки' },
  walnut: { label: 'Орех', sub: 'Тёмное дерево и мягкий свет' },
  white: { label: 'Минимализм', sub: 'Белые полки и светлая стена' },
  loft: { label: 'Лофт', sub: 'Бетон и чёрный металл' },
  library: { label: 'Библиотека', sub: 'Зелёные обои и красное дерево' },
  brick: { label: 'Кирпичная стена', sub: 'Кирпич и сосновые доски' },
};
const caseOf = (k) => (k in CASES ? k : 'classic');
function applyCase(k) {
  $('#shelfView').dataset.case = caseOf(k);
}
$('#caseBtn').onclick = async () => {
  haptic();
  const current = caseOf(me?.shelf_style);
  const pick = await choose(t('Оформление полок'), Object.entries(CASES).map(([value, c]) => ({
    value, label: t(c.label), sub: t(c.sub), swatch: value, on: value === current,
  })), t('Сохраняется в профиле и на всех ваших устройствах'));
  if (!pick || pick === current) return;
  applyCase(pick);
  if (!(await saveProfile({ shelf_style: pick }))) applyCase(current);
};

async function saveProfile(data) {
  try {
    me = await api.updateMe(data);
    renderAvatars();
    $('#profileName').textContent = me.name || t('Читатель');
    renderCharPicker();
    renderPushRows();
    return true;
  } catch (err) {
    toast(err.message, { ok: false });
    return false;
  }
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

async function signOut(notice, { idle = false } = {}) {
  if (!me) return;
  if (!idle) await dropPush();
  try { await api.logout(idle); } catch {}
  await leaveApp(!idle);
  if (notice) toast(notice, { ok: false });
}

// Forgets everything about the user on this device and shows the login screen.
async function leaveApp(dropOutbox) {
  if (pdfJob.busy) $('#pdfJobStop').click();
  await closePdfReader();
  hallDisconnect();
  me = null;
  books = [];
  clubs = [];
  cancelSearch();
  showView('today');
  allNotes = [];
  cr.list = [];
  hallStatsData = null;
  notesLoaded = false;
  Object.assign(qt, { q: '', book: '' });
  $('#quoteSearch').value = '';
  await clearUserData(dropOutbox);
  await showAuth();
}

$('#logoutBtn').onclick = async () => {
  const pending = sync.ops.length;
  const ok = await choose(t('Выйти из аккаунта?'), [{ value: true, label: t('Выйти'), icon: 'logout', danger: true }],
    pending ? t('Не отправлено изменений: {n}. После выхода они будут потеряны.', { n: pending }) : '');
  if (ok) signOut();
};
