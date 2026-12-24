'use strict';

const deleteSheet = makeSheet('#deleteSheet', () => $('#deleteForm').reset());

$('#exportRow').onclick = async () => {
  const row = $('#exportRow');
  if (row.disabled) return;
  row.disabled = true;
  $('#exportValue').textContent = t('Готовим…');
  try {
    const r = await fetch('/account/export', { method: 'POST', credentials: 'same-origin' });
    if (r.status === 401) { showAuth(); throw new ApiError(t('Нужно войти'), 401); }
    if (!r.ok) {
      const body = await r.json().catch(() => ({}));
      const wait = parseInt(r.headers.get('Retry-After'), 10);
      throw new ApiError(r.status === 429 && wait ? t('Слишком много попыток. Попробуйте через {n} мин', { n: Math.ceil(wait / 60) })
        : typeof body.detail === 'string' ? translateServer(body.detail) : t('Ошибка сервера'), r.status);
    }
    const url = URL.createObjectURL(await r.blob());
    Object.assign(document.createElement('a'), { href: url, download: `oqyrman-${new Date().toISOString().slice(0, 10)}.zip` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    toast(t('Архив с вашими данными готов'));
  } catch (err) {
    toast(err instanceof ApiError ? err.message : t('Сервер недоступен. Попробуйте ещё раз'), { ok: false });
  } finally {
    row.disabled = false;
    $('#exportValue').textContent = 'ZIP';
  }
};

const deleteError = (msg) => { $('#deleteErr').textContent = msg; $('#deleteErr').hidden = !msg; };
$('#deleteRow').onclick = () => {
  const byPassword = me.delete_with === 'password', input = $('#deleteInput');
  $('#deleteForm').reset();
  deleteError('');
  $('#deleteLabel').textContent = t(byPassword ? 'Пароль' : 'Введите свой email: {email}', { email: me.email });
  Object.assign(input, { type: byPassword ? 'password' : 'email', autocomplete: byPassword ? 'current-password' : 'off', maxLength: byPassword ? 200 : 254 });
  deleteSheet.open();
  setTimeout(() => input.focus(), 80);
};
$('#deleteInput').oninput = () => deleteError('');
$('#deleteForm').onsubmit = async (e) => {
  e.preventDefault();
  const value = $('#deleteInput').value, btn = $('#deleteSubmit'), byPassword = me.delete_with === 'password';
  if (btn.disabled) return;
  if (!value.trim()) return deleteError(t(byPassword ? 'Введите пароль' : 'Введите email'));
  if (!await ask(t('Удалить аккаунт навсегда?'), t('Восстановить книги, заметки и файлы будет нельзя.'), t('Удалить'))) return;
  setBtnBusy(btn, true);
  try {
    await request('/account/delete', json('POST', byPassword ? { password: value } : { email: value.trim().toLowerCase() }));
  } catch (err) { return deleteError(err.message); } finally { setBtnBusy(btn, false); }
  deleteSheet.close();
  navigator.serviceWorker?.getRegistration().then((reg) => reg?.pushManager?.getSubscription()).then((sub) => sub?.unsubscribe()).catch(() => {});
  await leaveApp(true);
  toast(t('Аккаунт удалён'));
};
