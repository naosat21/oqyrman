'use strict';

async function enterApp() {
  authError('');
  document.activeElement?.blur?.();
  if (!authConfig) authConfig = await api.config().catch(() => null);
  if (authConfig?.idle_minutes > 0) idle.limit = authConfig.idle_minutes * 60000;
  startIdleWatch();
  hide($('#auth'));
  show($('#app'));
  renderAvatars();
  applyCase(me?.shelf_style);
  await loadOutbox();
  await loadLibrary();
  hallConnect();
  loadClubs();
  loadRewards();
  syncPush();
  scheduleFlush(500);
  showView('today');
  routeHash();
  if (me?.welcomed === false) openWelcome();
}

function takeRoute() {
  const m = location.hash.match(/^#(hall|club|join|home|read|class|task)(?:=([^&]*))?$/);
  if (!m) return null;
  history.replaceState(null, '', location.pathname + location.search);
  return { kind: m[1], value: m[2] || '' };
}

function routeHash(route = takeRoute()) {
  if (!route && me) {
    try { route = JSON.parse(sessionStorage.getItem('route')); } catch {}
    sessionStorage.removeItem('route');
  }
  if (!route || typeof route.kind !== 'string' || typeof route.value !== 'string') return;
  if (!me) {
    sessionStorage.setItem('route', JSON.stringify(route));
    return;
  }
  if (route.kind === 'join') return INVITE_RE.test(route.value) ? joinFlow(route.value) : toast(t('Ссылка-приглашение недействительна'), { ok: false });
  if (route.kind === 'home') return INVITE_RE.test(route.value) || !route.value ? openHome(route.value || null) : toast(t('Комната закрыта или ссылка устарела'), { ok: false });
  if (route.kind === 'read') return CLUB_RE.test(route.value) ? openCoread(route.value) : undefined;
  if (route.kind === 'task') return CLUB_RE.test(route.value) ? openTask(route.value) : undefined;
  if (route.kind === 'class') {
    if (CLUB_RE.test(route.value)) loadClubs().then(() => (clubs.some((c) => c.id === route.value) ? openClassroom(route.value) : toast(t('Класс не найден'), { ok: false })));
    return;
  }
  showView('hall');
  if (route.kind === 'club' && CLUB_RE.test(route.value)) {
    if (clubs.some((c) => c.id === route.value)) enterSpace(route.value);
    else loadClubs().then(() => enterSpace(route.value));
  }
}

navigator.serviceWorker?.addEventListener('message', (e) => {
  if (e.data?.type !== 'open' || typeof e.data.url !== 'string') return;
  const url = new URL(e.data.url, location.origin);
  if (url.origin !== location.origin) return;
  location.hash = url.hash;
});

async function openResetLink(token) {
  await showAuth();
  setAuthStep('form');
  if (token) openReset('reset', token);
  else authError(t('Ссылка для сброса пароля недействительна или устарела'));
}
window.addEventListener('hashchange', () => {
  const token = takeResetToken();
  if (token !== null) openResetLink(token);
  else routeHash();
});
const resetToken = takeResetToken();
if (resetToken === null) {
  routeHash();
  api.me().then((user) => { me = user; enterApp(); }).catch(() => showAuth());
}
else openResetLink(resetToken);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');
