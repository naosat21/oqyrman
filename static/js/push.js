'use strict';

const push = { key: undefined };
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const iosBrowser = () => /iP(hone|ad|od)/.test(navigator.userAgent) && !matchMedia('(display-mode: standalone)').matches && !navigator.standalone;

function b64ToBytes(b64) {
  const raw = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function pushKey() {
  if (push.key === undefined) push.key = (await api.pushConfig().catch(() => ({ key: null }))).key;
  return push.key;
}

async function sendSubscription(sub) {
  const { endpoint, keys } = sub.toJSON();
  await api.pushSubscribe({ endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth }, lang: LANG, tz_offset: new Date().getTimezoneOffset() });
}

async function ensurePush() {
  if (!pushSupported()) {
    toast(t(iosBrowser() ? 'На iPhone уведомления работают в приложении на экране «Домой»' : 'Этот браузер не поддерживает уведомления'), { ok: false });
    return false;
  }
  const key = await pushKey();
  if (!key) {
    toast(t('Уведомления пока не настроены'), { ok: false });
    return false;
  }
  if (await Notification.requestPermission() !== 'granted') {
    toast(t('Уведомления запрещены. Разрешите их в настройках браузера.'), { ok: false });
    renderPushRows();
    return false;
  }
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
    await sendSubscription(sub);
    return true;
  } catch (err) {
    toast(err instanceof ApiError ? err.message : t('Не удалось включить уведомления'), { ok: false });
    return false;
  }
}

async function syncPush() {
  if (!pushSupported() || Notification.permission !== 'granted') return;
  try {
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    if (sub && await pushKey()) await sendSubscription(sub);
  } catch {}
}

async function dropPush() {
  if (!pushSupported()) return;
  try {
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    if (!sub) return;
    await api.pushUnsubscribe(sub.endpoint).catch(() => {});
    await sub.unsubscribe();
  } catch {}
}

const REMIND_TIMES = [7, 8, 9, 12, 15, 18, 19, 20, 21, 22].map((h) => h * 60);
const clock = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const blocked = () => pushSupported() && Notification.permission === 'denied';

function renderPushRows() {
  if (!me) return;
  const on = me.reminder_minute != null;
  $('#remindValue').textContent = on ? clock(me.reminder_minute) : t('Выкл.');
  $('#clubPushValue').textContent = t(me.notify_clubs ? 'Вкл.' : 'Выкл.');
  const note = !pushSupported()
    ? t(iosBrowser() ? 'На iPhone уведомления работают в приложении на экране «Домой»' : 'Этот браузер не поддерживает уведомления')
    : blocked() ? t('Уведомления запрещены. Разрешите их в настройках браузера.') : '';
  $('#pushNote').textContent = note;
  $('#pushNote').hidden = !note;
}

$('#remindRow').onclick = async () => {
  const current = me.reminder_minute;
  const v = await choose(t('Напоминание о цели'), [
    ...REMIND_TIMES.map((m) => ({ value: m, icon: 'clock', tone: 'amber', label: clock(m), on: m === current })),
    current != null && { value: 'off', icon: 'close', tone: 'red', label: t('Выключить напоминание'), danger: true },
  ], t('Пришлём уведомление, если к этому времени дневная цель не выполнена'));
  if (v === null || v === current) return;
  if (v === 'off') return saveProfile({ reminder_minute: null });
  if (await ensurePush() && await saveProfile({ reminder_minute: v, tz_offset: new Date().getTimezoneOffset() })) {
    toast(t('Напоминание в {time}', { time: clock(v) }));
  }
};

$('#clubPushRow').onclick = async () => {
  const v = await choose(t('Чтение в клубах'), [
    { value: true, icon: 'check', tone: 'green', label: t('Сообщать'), on: me.notify_clubs },
    { value: false, icon: 'close', tone: 'red', label: t('Не сообщать'), on: !me.notify_clubs },
  ], t('Уведомление, когда участник вашего клуба садится читать'));
  if (v === null || v === me.notify_clubs) return;
  if (v && !await ensurePush()) return;
  saveProfile({ notify_clubs: v });
};

addEventListener('langchange', () => { if (me) syncPush(); });
